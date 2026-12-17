"""深圳联赛导播台 • local control room and Mushao1010 scoreboard receiver."""
import argparse
import base64
import copy
import json
import math
import mimetypes
import os
import secrets
import subprocess
import sys
import threading
import time
import webbrowser
from dataclasses import asdict
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from urllib.request import urlopen

import websocket
import installer
from updates import Updater
from upstream.game_state import StatsHoldover, parse_scoreboard

WEB = Path(getattr(sys, '_MEIPASS', Path(__file__).resolve().parent)) / 'web'
ROOT = Path(sys.executable if getattr(sys, 'frozen', False) else __file__).resolve().parent
PORT = 17826
MAX_TEAMS = 32
HUD_TIMEOUT = 8500
WIPE_MS = 3400
CUT_MS = 2200
OPENING_MS = 8200 + WIPE_MS
SCENES = {'standby', 'opening', 'game', 'sponsors'}
TOKEN = secrets.token_urlsafe(24)
clock = lambda: round(time.time() * 1000)

def demo_plan():
    cn = timezone(timedelta(hours=8))
    when = datetime.fromtimestamp(math.ceil((time.time()+900)/300)*300, cn)
    teams = [('鹏城飞隼','FALCONS'),('赤湾潮汐','TIDE'),('南山脉冲','PULSE'),('蛇口星轨','ORBIT')]
    return {'demo':True, 'teams':[dict(name=n,en=e,mark=i,logo='') for i,(n,e) in enumerate(teams)],
            'matches':[dict(time=(when+timedelta(hours=i)).strftime('%Y-%m-%dT%H:%M'),a=a,b=b)
                       for i,(a,b) in enumerate([(0,1),(2,3),(0,2),(1,3)])]}

def valid_plan(p):
    teams, matches = p['teams'], p['matches']
    if not 2<=len(teams)<=MAX_TEAMS or not 1<=len(matches)<=128: raise ValueError('赛程支持 2–32 支战队和 1–128 场比赛。')
    for i,t in enumerate(teams):
        if not isinstance(t['name'],str) or not t['name'].strip() or len(t['name'])>40: raise ValueError('请填写有效队名。')
        t['en']=str(t.get('en',''))[:40];t['mark']=i%4
        logo=t.get('logo','')
        if logo and (not logo.startswith('data:image/png;base64,') or len(logo)>600000): raise ValueError('队徽需为小于 450 KB 的 PNG。')
        t['logo']=logo
    for m in matches:
        datetime.strptime(m['time'],'%Y-%m-%dT%H:%M')
        m.pop('scores',None)  # Older settings may contain scores entered on the director.
        if not all(isinstance(m.get(k),int) and 0<=m[k]<len(teams) for k in ['a','b']) or m['a']==m['b']: raise ValueError('每场需选择两支不同战队。')
    active=p.get('activeMatch')
    if active is not None and (type(active) is not int or not 0<=active<len(matches)):
        raise ValueError('请重新选择本场对阵。')
    return {'demo':bool(p.get('demo',True)), 'teams':teams, 'matches':matches, 'activeMatch':active}

class Studio:
    def __init__(self, folder):
        self.file=folder/'导播台设置.json'
        self.updates=Updater(folder)
        self.cv=threading.Condition()
        self.cfg={'url':'ws://127.0.0.1:8765','enabled':True,'skin':'','hudLayout':'original','map':'Haven','plan':demo_plan(),'stingerVolume':100}
        if self.file.exists():
            try:
                saved=json.loads(self.file.read_text(encoding='utf8'));saved['plan']=valid_plan(saved['plan'])
                self.cfg.update({k:saved[k] for k in self.cfg if k in saved})
            except (ValueError,KeyError,TypeError,OSError): pass
        self.rev=1;self.plan_rev=1;self.serial=1;self.session=secrets.token_hex(6)
        self.scene='standby';self.start=clock();self.prev=None;self.wipe=0;self.game_at=None
        self.endpoint_epoch=0;self.hstatus='connecting';self.players=[];self.spike=None;self.last=0
        self.score=None;self.score_at=0
        self.outputs=0;self.running=True
    def touch(self):
        self.serial+=1;self.cv.notify_all()
    def advance(self,now):
        if self.scene=='opening' and now>=self.start+OPENING_MS:
            self.scene='game';self.start+=OPENING_MS;self.prev=None;self.wipe=0;self.rev+=1;self.touch()
    def snap(self):
        now=clock();self.advance(now)
        stale=self.hstatus=='live' and now-self.last>HUD_TIMEOUT
        return dict(session=self.session,serial=self.serial,rev=self.rev,planRev=self.plan_rev,now=now,
                    scene=self.scene,start=self.start,prev=self.prev,wipe=self.wipe,wipeDuration=WIPE_MS,outputs=self.outputs,gameAt=self.game_at,
                    url=self.cfg['url'],map=self.cfg['map'],enabled=self.cfg['enabled'],stingerVolume=self.cfg['stingerVolume'],
                    skin=self.cfg['skin'],hudLayout=self.cfg['hudLayout'],hud='stale' if stale else self.hstatus,last=self.last,
                    roundScore=self.score if now-self.score_at<=HUD_TIMEOUT else None,
                    players=self.players if self.hstatus=='live' and not stale else [],spike=self.spike)
    def save(self,new):
        self.file.parent.mkdir(parents=True,exist_ok=True)
        tmp=self.file.with_suffix('.tmp');tmp.write_text(json.dumps(new,ensure_ascii=False),encoding='utf8');tmp.replace(self.file)
        self.cfg=new
    def action(self,body):
        with self.cv:
            now=clock();self.advance(now);cmd=body['cmd']
            if cmd=='take' or cmd=='safe':
                target='standby' if cmd=='safe' else body['scene']
                if target not in SCENES: raise ValueError('未知场景。')
                if cmd=='take' and (body.get('rev')!=self.rev or self.wipe and now<self.wipe+WIPE_MS): raise RuntimeError('节目已切换，请确认当前画面后再试。')
                use_wipe=cmd=='take' and body.get('style')=='wipe' and target!='opening'
                old_layout=self.cfg['hudLayout']
                if target in ('opening','game') and 'hudLayout' in body:
                    layout=body['hudLayout']
                    if layout not in ('league','original'):raise ValueError('请选择有效的 HUD 样式。')
                    if layout!=old_layout:self.save({**self.cfg,'hudLayout':layout})
                if target=='opening' or (target=='game' and self.game_at is None):self.game_at=now
                self.prev={'scene':self.scene,'start':self.start,'hudLayout':old_layout} if use_wipe else None
                self.scene=target;self.wipe=now if use_wipe else 0;self.start=now+(CUT_MS if use_wipe else 0);self.rev+=1
            elif cmd in {'hud','link','plan','map'}:
                new=copy.deepcopy(self.cfg)
                if cmd=='hud':new['enabled']=bool(body['enabled'])
                if cmd=='map':
                    if body['map'] not in MAPS:raise ValueError('请选择列表中的地图。')
                    new['map']=body['map']
                if cmd=='plan':
                    if ('planRev' in body and body['planRev']!=self.plan_rev) or ('session' in body and body['session']!=self.session):
                        raise RuntimeError('赛程已更新，请关闭并重新打开赛程后再编辑。')
                    new['plan']=valid_plan(body['plan'])
                if cmd=='link':
                    url=str(body['url']).strip();u=urlsplit(url)
                    if u.scheme not in ('ws','wss') or not u.hostname or u.username or u.password or u.fragment or len(url)>400:raise ValueError('请输入 HUD 显示的 ws://主机:端口 广播地址。')
                    if u.port is not None and not 1<=u.port<=65535:raise ValueError('端口无效。')
                    skin=str(body.get('skin','')).strip().strip('"')
                    if skin and not (Path(skin)/'backdrop'/'atk_l.png').is_file():raise ValueError('请选择原 HUD 包中包含 backdrop 的 images 文件夹，或留空。')
                    volume=int(body.get('stingerVolume',new['stingerVolume']))
                    if not 0<=volume<=100:raise ValueError('转场音量需在 0 到 100 之间。')
                    new.update(url=url,skin=skin,stingerVolume=volume)
                endpoint_changed=new['url']!=self.cfg['url']
                if new['map']!=self.cfg['map'] or new['plan'].get('activeMatch')!=self.cfg['plan'].get('activeMatch'):
                    self.score=None;self.score_at=0
                self.save(new)
                if endpoint_changed:
                    self.endpoint_epoch+=1;self.hstatus='connecting';self.players=[];self.spike=None;self.last=0
                    self.score=None;self.score_at=0
                if cmd=='plan':self.plan_rev+=1
            else:raise ValueError('未知操作。')
            self.touch();return self.snap()
    def receive(self):
        while self.running:
            with self.cv: url,epoch=self.cfg['url'],self.endpoint_epoch
            ws=None
            try:
                ws=websocket.create_connection(url,timeout=2,suppress_origin=True,http_no_proxy=['*'])
                ws.settimeout(.6);hold=StatsHoldover();ident={};last_id=None
                with self.cv:
                    if epoch!=self.endpoint_epoch:continue
                    self.hstatus='waiting';self.touch()
                while self.running and epoch==self.endpoint_epoch:
                    try:message=ws.recv()
                    except websocket.WebSocketTimeoutException:continue
                    if not message:break
                    try:
                        raw=json.loads(message)
                        if not isinstance(raw,dict):continue
                        has_players=isinstance(raw.get('players'),list)
                        if not has_players and 'round_bar' not in raw:continue
                        gs=parse_scoreboard(raw)
                        restart=gs.frame_id is not None and last_id is not None and gs.frame_id<last_id
                        if restart:hold.reset();ident={}
                        if gs.frame_id is not None:last_id=gs.frame_id
                        # Do not carry another player's statistics across a roster substitution.
                        for p in gs.players:
                            tag=(p.name,p.agent)
                            if p.slot in ident and all(tag) and tag!=ident[p.slot]:hold._last.pop(p.slot,None)
                            if all(tag):ident[p.slot]=tag
                        hold.apply(gs)
                        rows=[asdict(p) for p in gs.players]
                    except (ValueError,TypeError,KeyError,AttributeError,OverflowError):continue
                    with self.cv:
                        if epoch!=self.endpoint_epoch:break
                        now=clock()
                        if restart or now-self.score_at>HUD_TIMEOUT:self.score=None
                        bar=raw.get('round_bar')
                        if isinstance(bar,dict) and bar.get('found') is True:
                            self.score=read_round_score(bar)
                        if self.score is not None and (rows or isinstance(bar,dict) and bar.get('found') is True):
                            self.score_at=now
                        if has_players:
                            self.hstatus='live' if rows else 'waiting';self.players=rows;self.spike=gs.spike_carrier;self.last=now
                        self.touch()
            except (OSError,ValueError,websocket.WebSocketException):pass
            finally:
                if ws:
                    try:ws.close(timeout=.2)
                    except Exception:pass
            with self.cv:
                if epoch==self.endpoint_epoch:
                    self.score=None;self.score_at=0
                    self.hstatus='offline';self.players=[];self.spike=None;self.touch()
                    self.cv.wait_for(lambda:not self.running or epoch!=self.endpoint_epoch,timeout=2)

def read_round_score(bar):
    # beta8 identifies the teams by scoreboard row, independent of attack/defense or array order.
    rows=bar.get('rows')
    if not isinstance(rows,list):return None
    scores={}
    for item in rows:
        if not isinstance(item,dict):continue
        side,value=item.get('row'),item.get('score')
        if side not in ('top','bottom'):continue
        if side in scores or type(value) is not int or not 0<=value<=999:return None
        scores[side]=value
    return [scores['top'],scores['bottom']] if len(scores)==2 else None

class LocalServer(ThreadingHTTPServer):
    daemon_threads=True
    allow_reuse_address=False

class Handler(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*args):pass
    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            # A browser may close its keep-alive socket when a source or tab is removed.
            self.close_connection = True
    def reply(self,status,data,mime='application/json; charset=utf-8',cache='no-store',extra=None):
        if not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control',cache);self.send_header('X-Content-Type-Options','nosniff')
        for k,v in (extra or {}).items():self.send_header(k,v)
        self.end_headers()
        try:self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass
    def local(self):
        return self.headers.get('Host','') in {f'127.0.0.1:{self.server.server_port}',f'localhost:{self.server.server_port}'}
    def do_POST(self):
        if not self.local() or self.headers.get('X-Studio-Key')!=TOKEN or self.headers.get('Content-Type','').split(';')[0]!='application/json':
            return self.reply(403,{'error':'请从本机导播台操作。'})
        if self.path not in ('/api/action','/api/updates','/api/companion'):return self.reply(404,{})
        try:
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=MAX_TEAMS*600_000+256_000:raise ValueError('设置超出大小限制。')
            body=json.loads(self.rfile.read(n))
            if self.path=='/api/updates':
                operation=body['cmd']
                if operation in ('check','download','install','cancel'):
                    studio.updates.start(operation)
                elif operation=='folder' and studio.updates.folder.is_dir():
                    os.startfile(studio.updates.folder)
                else:
                    raise ValueError('更新包尚未下载。')
                return self.reply(200,studio.updates.snapshot())
            if self.path=='/api/companion':
                tool=ROOT/'无边框输出'/'深圳联赛无边框输出.exe'
                if not tool.is_file():
                    raise ValueError('请完整解压便携包，保留「无边框输出」目录。')
                subprocess.Popen([str(tool),'--port',str(self.server.server_port)],cwd=tool.parent)
                return self.reply(200,{'ok':True})
            self.reply(200,studio.action(body))
        except RuntimeError as e:self.reply(409,{'error':str(e)})
        except (KeyError,TypeError,ValueError,OSError) as e:self.reply(400,{'error':str(e)})
    def do_GET(self):
        if not self.local():return self.reply(403,{})
        u=urlsplit(self.path);path=unquote(u.path);q=parse_qs(u.query)
        if path=='/api/hello':return self.reply(200,{'app':'sz-league-director','key':TOKEN,'maps':MAPS,'maxTeams':MAX_TEAMS})
        if path=='/api/updates':return self.reply(200,studio.updates.snapshot())
        if path=='/api/state':
            with studio.cv:return self.reply(200,studio.snap())
        if path=='/api/plan':
            with studio.cv:
                data=studio.cfg['plan']
                headers={'X-Plan-Revision':str(studio.plan_rev),'X-Studio-Session':studio.session}
            return self.reply(200,data,extra=headers)
        if path=='/events':return self.events(q.get('role',[''])[0])
        if path.startswith('/skin/'):
            rel=Path(path[6:])
            if not studio.cfg['skin'] or len(rel.parts)!=2 or rel.parts[0] not in ('backdrop','icon','weapon','armor','ult','other') or rel.suffix.lower()!='.png':return self.reply(404,{})
            root=Path(studio.cfg['skin']).resolve()
            file=(root/rel).resolve()
        else:
            root=WEB.resolve();rel={'/':'control.html','/program':'program.html','/guide':'guide.html'}.get(path,path.lstrip('/'))
            file=(root/rel).resolve()
        if not file.is_relative_to(root) or not file.is_file():return self.reply(404,{})
        typ=mimetypes.guess_type(str(file))[0] or 'application/octet-stream'
        if file.suffix=='.js':typ='application/javascript'
        if typ.startswith('text/') or typ=='application/javascript':typ+='; charset=utf-8'
        data=file.read_bytes();size=len(data);rng=self.headers.get('Range')
        if rng and rng.startswith('bytes=') and ',' not in rng:
            try:
                lo,hi=rng[6:].split('-');start=int(lo) if lo else max(0,size-int(hi))
                end=min(size-1,int(hi)) if hi and lo else size-1
                if start<0 or start>end:raise ValueError
                return self.reply(206,data[start:end+1],typ,extra={'Content-Range':f'bytes {start}-{end}/{size}','Accept-Ranges':'bytes'})
            except ValueError:return self.reply(416,b'',extra={'Content-Range':f'bytes */{size}'})
        return self.reply(200,data,typ,'no-cache',{'Accept-Ranges':'bytes'})
    def events(self,role):
        self.send_response(200);self.send_header('Content-Type','text/event-stream');self.send_header('Cache-Control','no-cache')
        self.send_header('Connection','close');self.end_headers()
        last=-1
        with studio.cv:
            if role=='program':studio.outputs+=1;studio.touch()
        try:
            while studio.running:
                with studio.cv:
                    studio.cv.wait_for(lambda:studio.serial!=last or not studio.running,timeout=1)
                    s=studio.snap();last=s['serial']
                self.wfile.write(('data:'+json.dumps(s,ensure_ascii=False)+'\n\n').encode());self.wfile.flush()
                time.sleep(.06)
        except (OSError,ConnectionError):pass
        finally:
            with studio.cv:
                if role=='program':studio.outputs-=1;studio.touch()
            self.close_connection=True

def serve():
    global studio,MAPS
    args=argparse.ArgumentParser();args.add_argument('--no-browser',action='store_true');args.add_argument('--port',type=int,default=PORT);args.add_argument('--data-dir',type=Path,default=ROOT);opts=args.parse_args()
    host=f'http://127.0.0.1:{opts.port}'
    try:server=LocalServer(('127.0.0.1',opts.port),Handler)
    except OSError:
        try:
            if json.load(urlopen(host+'/api/hello',timeout=1))['app']=='sz-league-director':
                if not opts.no_browser:webbrowser.open(host)
                return
        except Exception:pass
        if not opts.no_browser:
            import tkinter.messagebox as mb
            mb.showerror('深圳联赛导播台','本机节目输出端口已被占用，请关闭占用端口的软件后重试。')
        raise
    MAPS=json.loads((WEB/'maps.json').read_text(encoding='utf8'))
    studio=Studio(opts.data_dir)
    studio.updates.can_install=bool(getattr(sys,'frozen',False) and not opts.no_browser
        and opts.data_dir.resolve()==ROOT and Path(sys.executable).name==installer.APP)
    studio.updates.start('check')
    threading.Thread(target=studio.receive,daemon=True).start()
    if opts.no_browser:server.serve_forever();return
    threading.Thread(target=server.serve_forever,daemon=True).start()
    import tkinter as tk
    from tkinter import ttk,messagebox
    root=tk.Tk();root.title('深圳联赛 · 导播服务');root.resizable(False,False)
    pane=ttk.Frame(root,padding=20);pane.pack()
    ttk.Label(pane,text='深圳联赛导播台已启动',font=('Microsoft YaHei UI',14,'bold')).pack(anchor='w')
    ttk.Label(pane,text='比赛期间请保持此窗口运行。',padding=(0,10)).pack(anchor='w')
    ttk.Button(pane,text='打开导播台',command=lambda:webbrowser.open(host)).pack(fill='x')
    ttk.Button(pane,text='？ 新手教程',command=lambda:webbrowser.open(host+'/?tutorial=1')).pack(fill='x',pady=5)
    status=ttk.Label(pane,text='',wraplength=295)
    status.pack(anchor='w')
    def update_notice():
        info=studio.updates.snapshot()
        msg=''
        if info['status']=='scheduled':
            msg=info['latest']+' 已就绪，退出后自动安装。'
        elif info['pending']:
            msg='正在下载更新 '+str(info['percent'])+'%'
        elif info['status']=='available':
            msg='发现 '+info['latest']+'，可在导播台右上角更新。'
        status.configure(text=msg)
        root.after(700,update_notice)
    update_notice()
    def quit_app():
        info=studio.updates.snapshot()
        extra='\n退出后将自动安装 '+info['latest']+'。' if info['pending'] else ''
        if not messagebox.askyesno('退出导播服务','退出将中断节目输出。确定结束本次导播？'+extra):
            return
        finish(info['pending'])
    def finish(waiting):
        info=studio.updates.snapshot()
        if info['pending'] and info['status']=='downloading':
            root.protocol('WM_DELETE_WINDOW',lambda:None)
            root.after(500,lambda:finish(True))
            return
        root.protocol('WM_DELETE_WINDOW',quit_app)
        if info['status']=='scheduled':
            while installer.companion_running(opts.port):
                if not messagebox.askretrycancel('准备更新','请先关闭「深圳联赛 · 无边框节目」，再点「重试」。取消将返回导播台。'):
                    return
            try:
                installer.launch(ROOT,studio.updates.release,opts.port)
            except (OSError,ValueError) as error:
                messagebox.showerror('更新助手启动失败',str(error)+'\n可在导播台取消自动安装后退出。')
                return
        elif waiting and info['status']=='failed':
            messagebox.showwarning('更新失败','更新下载或校验失败，已保留当前版本。')
        with studio.cv:studio.running=False;studio.touch()
        server.shutdown();server.server_close();root.destroy()
    root.protocol('WM_DELETE_WINDOW',quit_app);webbrowser.open(host);root.mainloop()

if __name__=='__main__':
    if sys.argv[1:2]==['--apply-update']:
        installer.apply_update(*sys.argv[2:])
    else:
        serve()

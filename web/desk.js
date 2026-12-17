const $=id=>document.getElementById(id);
const titles={standby:'赛事待机',opening:'比赛开场',game:'游戏实况',sponsors:'赞助商连播'};
const order=Object.keys(titles);
const hudNames={connecting:'正在连接',offline:'发送端未连接',waiting:'已连接 · 等待数据',live:'正在接收',stale:'数据更新超时'};
let key='',s=null,selected='opening',style='wipe',busy=false,online=false,draft=null,noteUntil=0;
function notice(msg){$('notice').textContent=msg;noteUntil=Date.now()+4500}
function sendPreview(){const f=$('pv');f.contentWindow?.postMessage({kind:'preview',scene:selected,hudLayout:$('hudLayout').value},location.origin)}
function pick(id){selected=id;sendPreview();paint()}
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===$('pv').contentWindow&&e.data?.kind==='ready')sendPreview()});
for(const [i,id] of order.entries()){
 const b=document.createElement('button');b.className='scene';b.dataset.scene=id;
 b.innerHTML='<img alt="" src="/assets/'+id+'.jpg"><span class="badge" hidden>正播</span><span class="sceneTitle">'+titles[id]+' <span class="sceneNum">'+(i+1)+'</span></span>';
 b.onclick=()=>pick(id);$('scenes').append(b);
}
function paint(){
 const current=s?.scene||'standby',during=!!s?.wipe&&Date.now()-s.wipe<s.wipeDuration;
 $('connection').textContent=online?'本机在线':'服务未连接';$('connection').classList.toggle('ok',online);
 $('previewTitle').textContent=titles[selected];$('liveTitle').textContent=titles[current];
 $('previewNote').textContent=['opening','game'].includes(selected)?'演练底图 · 无实时数据时展示模拟选手':'仅导播可见';
 $('liveNote').textContent=current==='game'?'透明区域由游戏采集合成':'节目叠层监看';
 document.querySelectorAll('.scene').forEach(b=>{const sel=b.dataset.scene===selected;b.classList.toggle('sel',sel);b.setAttribute('aria-pressed',sel);b.querySelector('.badge').hidden=b.dataset.scene!==current});
 $('take').firstChild.textContent=(selected===current?'重新播出 · ':'播出 · ')+titles[selected]+' ';
 $('take').disabled=!online||busy||during;$('safe').disabled=!online||busy;
 $('takeState').textContent=during?'转场中':selected==='opening'?'开场后自动进入实况':'就绪';
 document.querySelectorAll('[data-style]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.style===style)));
 if(!s)return;
 $('hudState').textContent=hudNames[s.hud]||'等待连接';
 $('hudDetail').textContent=(s.hud==='live'?s.players.length+' 名选手 · ':'')+
   (s.roundScore?'观战比分 '+s.roundScore.join(' ∶ '):'等待观战比分 · 使用游戏原分');
 $('hudToggle').setAttribute('aria-checked',s.enabled);$('hudToggle').querySelector('span').textContent=s.enabled?'随游戏显示':'已隐藏';
 $('outCount').textContent='节目输出连接 '+s.outputs;
 $('map').value=s.map;
 if(Date.now()>noteUntil)$('notice').textContent=s.outputs?'节目输出已接入':'等待节目输出连接 · 可先在导播台排练';
}
async function action(cmd,payload={}){
 const r=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Key':key},body:JSON.stringify({cmd,...payload})});
 const data=await r.json();if(!r.ok)throw Error(data.error||'操作未成功');s=data;paint();return data
}
async function take(safe=false){
 if(busy||!online||(!safe&&$('take').disabled))return;busy=true;paint();
 try{await action(safe?'safe':'take',{scene:selected,rev:s.rev,style,hudLayout:$('hudLayout').value});notice(safe?'已回到赛事待机':'已送出 '+titles[selected])}
 catch(e){notice(e.message)}finally{busy=false;paint()}
}
$('hudLayout').onchange=()=>{pick('game');notice('HUD 样式已送到待播预览，点「播出」后上屏')};
$('take').onclick=()=>take();$('safe').onclick=()=>take(true);
document.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{style=b.dataset.style;paint()});
$('hudToggle').onclick=()=>action('hud',{enabled:!s.enabled}).catch(e=>notice(e.message));
$('map').onchange=()=>action('map',{map:$('map').value}).then(()=>notice('地图已更新')).catch(e=>{notice(e.message);paint()});
$('output').onclick=()=>window.open('/program','league_output');
const programAddress = new URL('/program', location.origin).href;
$('config').onclick=()=>{if(!s)return;$('ws').value=s.url;$('skin').value=s.skin;$('stingerVolume').value=s.stingerVolume??100;$('levelValue').textContent=$('stingerVolume').value+'%';$('wireMsg').textContent='';$('programURL').value=programAddress;$('wire').showModal()};
$('stingerVolume').oninput=()=>{$('levelValue').textContent=$('stingerVolume').value+'%'};
$('windowOut').onclick=()=>window.open('/program?window=1','league_capture_output','popup,width=1280,height=720');
async function copyProgramAddress(field, status) {
 try { await navigator.clipboard.writeText(field.value); status.textContent='节目地址已复制'; }
 catch { field.focus(); field.select(); status.textContent='按 Ctrl+C 复制所选地址'; }
}
$('copy').onclick=()=>copyProgramAddress($('programURL'),$('copyStatus'));
$('saveWire').onclick=async()=>{try{await action('link',{url:$('ws').value,skin:$('skin').value,stingerVolume:Number($('stingerVolume').value)});$('wire').close();notice('接线与转场音量已保存')}catch(e){$('wireMsg').textContent=e.message}};
function input(value,label,type='text'){const e=document.createElement('input');e.value=value;e.type=type;e.setAttribute('aria-label',label);return e}
let edit=null,maxTeams=32;
function swapMatch(match){
 [match.a,match.b]=[match.b,match.a];
}
function chooseTeam(match,side,index){
 const other=side==='a'?'b':'a';
 if(match[other]===index)swapMatch(match);
 else match[side]=index;
 editMatches()
}
function selectTeam(match,side,label){
 const sel=document.createElement('select');sel.setAttribute('aria-label',label);
 draft.teams.forEach((team,i)=>sel.append(new Option(team.name,String(i))));
 sel.value=String(match[side]);sel.onchange=()=>chooseTeam(match,side,Number(sel.value));return sel
}
function updateSave(){
 $('savePlan').disabled=!edit||edit.pending>0||edit.saving;
}
function logoPicker(index,label,color){
 const team=draft.teams[index],owner=edit;
 const box=document.createElement('label');box.className='logoPicker';
 const im=new Image();im.alt=team.name+'队徽';im.src=crestPreview(team,color);
 const caption=document.createElement('span');caption.textContent=label;
 const upload=document.createElement('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp';upload.setAttribute('aria-label',label);
 upload.onchange=async()=>{
   const file=upload.files[0];if(!file)return;
   const token=Symbol();owner.uploads.set(team,token);owner.pending++;updateSave();
   let bitmap;
   try{
     bitmap=await createImageBitmap(file);
     if(edit!==owner||owner.uploads.get(team)!==token)return;
     const scale=Math.min(1,320/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');
     c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));
     c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);
     team.logo=c.toDataURL('image/png');im.src=team.logo;
     drawPair();drawTeams();$('planMsg').textContent=team.name+'队徽已载入，保存后生效。'
   }catch{if(edit===owner)$('planMsg').textContent='队徽读取失败，请选择 PNG、JPEG 或 WebP 图片。'}
   finally{bitmap?.close();owner.pending--;if(edit===owner)updateSave()}
 };
 box.append(im,caption,upload);return box
}
function drawPair(){
 const current=draft.matches[draft.activeMatch],picker=$('activeMatch');
 picker.replaceChildren(...draft.matches.map((m,i)=>new Option(m.time.replace('T',' ').slice(5)+'　'+draft.teams[m.a].name+' / '+draft.teams[m.b].name,String(i))));
 picker.value=String(draft.activeMatch);const pair=$('pair');pair.replaceChildren();
 for(const [side,title,color] of [['a','左队','#8595ff'],['b','右队','#ff6975']]){
   const team=draft.teams[current[side]],card=document.createElement('div');card.className='teamCard';card.dataset.side=side;
   const heading=document.createElement('strong');heading.textContent=title;
   const state=document.createElement('small');state.textContent=team.logo?'已上传队徽':'默认队徽';
   const head=document.createElement('div');head.className='cardHead';head.append(heading,state);
   card.append(head,logoPicker(current[side],'更换'+title+'队徽',color),selectTeam(current,side,title+'战队'));
   pair.append(card)
 }
}
function drawTeams(){
 $('teams').replaceChildren();
 $('teamCount').textContent='已登记 '+draft.teams.length+' / '+maxTeams+' 支战队';
 $('addTeam').disabled=draft.teams.length>=maxTeams;
 draft.teams.forEach((team,i)=>{
   const row=document.createElement('div');row.className='teamrow';
   const n=input(team.name,'队伍名称'),en=input(team.en,'英文简称');n.maxLength=40;en.maxLength=40;
   n.oninput=()=>{team.name=n.value;editMatches()};en.oninput=()=>team.en=en.value;
   row.append(logoPicker(i,'更换第'+(i+1)+'队队徽','#8595ff'),n,en);$('teams').append(row)
 })
}
$('newTeamName').oninput=()=>{ $('newTeamName').setCustomValidity('') };
$('newTeamForm').onsubmit=e=>{
 e.preventDefault();if(!edit||edit.saving||draft.teams.length>=maxTeams)return;
 const name=$('newTeamName').value.trim();
 if(!name){$('newTeamName').setCustomValidity('请填写战队名称。');$('newTeamName').reportValidity();return}
 draft.teams.push({name,en:$('newTeamTag').value.trim(),logo:'',mark:draft.teams.length%4});
 $('newTeamForm').reset();drawTeams();editMatches();
 $('planMsg').textContent='已加入「'+name+'」。可在本场左队或右队选择，保存后生效。';
 $('teams').lastElementChild.querySelector('input[type=file]').focus()
};
function editMatches(){
 const root=$('matches');root.replaceChildren();
 draft.matches.forEach((m,i)=>{
  const row=document.createElement('div');row.className='matchrow';
  const t=input(m.time,'第 '+(i+1)+' 场开赛时间','datetime-local');t.oninput=()=>{m.time=t.value;drawPair()};row.append(t);
  row.append(selectTeam(m,'a','第 '+(i+1)+' 场左队'),selectTeam(m,'b','第 '+(i+1)+' 场右队'));
  const del=document.createElement('button');del.textContent='移除';del.disabled=draft.matches.length===1;
  del.onclick=()=>{
    draft.matches.splice(i,1);if(i<draft.activeMatch)draft.activeMatch--;
    draft.activeMatch=Math.min(draft.activeMatch,draft.matches.length-1);editMatches()
  };row.append(del);root.append(row)
 });drawPair()
}
async function editPlan(){
 const r=await fetch('/api/plan');if(!r.ok)throw Error('无法读取赛程');
 draft=await r.json();draft.activeMatch=matchForGame(draft,s.gameAt??Date.now());
 edit={map:s.map,rev:Number(r.headers.get('X-Plan-Revision')),session:r.headers.get('X-Studio-Session'),pending:0,saving:false,uploads:new WeakMap()};
 $('newTeamForm').reset();$('newTeamName').setCustomValidity('');$('demo').checked=draft.demo;$('planMsg').textContent='';drawTeams();editMatches();updateSave();$('schedule').showModal()
}
$('activeMatch').onchange=()=>{draft.activeMatch=Number($('activeMatch').value);drawPair()};
$('swapTeams').onclick=()=>{const m=draft.matches[draft.activeMatch];swapMatch(m);editMatches()};
$('schedule').onclose=()=>{edit=null};
$('scheduleBtn').onclick=()=>editPlan().catch(e=>notice(e.message));
$('addMatch').onclick=()=>{const last=draft.matches.at(-1);draft.matches.push({time:last.time,a:0,b:1});editMatches()};
$('savePlan').onclick=async()=>{
 const owner=edit;if(!owner||owner.saving||owner.pending)return;
 if($('newTeamName').value.trim()||$('newTeamTag').value.trim()){
   $('teamLibrary').open=true;$('planMsg').textContent='请先点「新增战队」加入这支队伍，或清空新增栏。';$('newTeamName').focus();return
 }
 const invalid=$('pair').querySelector('input[type=number]:invalid');if(invalid){invalid.reportValidity();return}
 owner.saving=true;updateSave();draft.demo=$('demo').checked;
 try{await action('plan',{plan:draft,planRev:owner.rev,session:owner.session});if(edit===owner)$('schedule').close();notice('两队资料已同步到待机与游戏 HUD')}
 catch(e){if(edit===owner)$('planMsg').textContent=e.message}
 finally{owner.saving=false;if(edit===owner)updateSave()}
};
document.addEventListener('keydown',e=>{
 if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
 if(/^[1-4]$/.test(e.key)){e.preventDefault();const id=order[Number(e.key)-1];pick(id);document.querySelector('[data-scene="'+id+'"]').focus({preventScroll:true})}
 if(e.key==='Escape'){e.preventDefault();take(true)}
 if(e.key==='Enter'&&(!e.target.closest('button,a')||e.target.closest('.scene'))){e.preventDefault();take()}
});
async function hello(){
 const r=await fetch('/api/hello');const h=await r.json();key=h.key;window.dispatchEvent(new Event('studio-ready'));maxTeams=h.maxTeams??32;
 $('map').replaceChildren(...Object.entries(h.maps).map(([en,zh])=>new Option(zh+' · '+en,en)));
}
let serverSession=null;
const feed=new EventSource('/events?role=control');
feed.onmessage=async e=>{const n=JSON.parse(e.data);if(serverSession!==n.session){serverSession=n.session;$('hudLayout').value=n.hudLayout||'league';sendPreview();try{await hello()}catch{online=false;paint();return}}s=n;online=true;paint()};
feed.onerror=()=>{
 online=false;
 if(s)s={...s,hud:'offline',players:[],spike:null,roundScore:null,outputs:0};
 notice('本机服务中断，正在重连');
 paint();
};
setInterval(()=>{const d=new Date();$('clock').textContent=d.toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});const seconds=Math.max(0,Math.floor((Date.now()-(s?.start??Date.now()))/1000));$('elapsed').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');if(s)paint()},500);
paint();

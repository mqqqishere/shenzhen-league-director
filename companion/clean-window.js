(() => {
  if (window !== window.top) return;
  const notify = message => window.chrome.webview.postMessage(message);
  document.addEventListener('DOMContentLoaded', () => {
    const get = id => document.getElementById(id);
    const setup = get('setup') || document.createElement('div');
    setup.id = 'setup';
    setup.hidden = false;
    document.body.append(setup);
    const feed = document.createElement('video');
    feed.id = 'captureSource';
    feed.muted = true;
    feed.autoplay = true;
    feed.playsInline = true;
    (get('stage') || document.body).prepend(feed);
    const style = document.createElement('style');
    style.textContent = `
      html,body,#stage { background:#000 !important }
      #setup { display:block;position:fixed;inset:0;background:#10131b;padding:0;color:#f5f7ff;font:2.15vw 'Microsoft YaHei UI',sans-serif;text-align:left }
      #setup[hidden], #devicePanel[hidden], #cleanPreview[hidden] { display:none!important }
      #setup *{box-sizing:border-box}
      #titlebar {position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:1.3vw;height:8.6vw;padding:0 3.2vw;border-bottom:1px solid #303440;background:#151923;letter-spacing:.02em}
      #titlebar img{width:4.6vw;height:4.6vw;background:white;border-radius:.65vw;padding:.4vw}
      #titlebar strong{font-size:2.1vw}
      #titlebar span{font:1.55vw Consolas;color:#b0bbd1;margin-left:auto}
      #setup button,#setup select{font:600 1.72vw 'Microsoft YaHei UI',sans-serif;margin:0;padding:1.25vw 1.6vw;border-radius:.7vw;color:white;background:#292f40;border:1px solid #434b60;cursor:pointer}
      #setup button:hover{background:#373f55}
      #titlebar #closeClean{background:transparent;border:none;font-size:2.5vw;padding:0 .65vw}
      #fields{position:absolute;left:3.6vw;top:12.9vw;width:36.6vw}
      #fields h2{font-size:2.85vw;margin:0 0 1.4vw}
      #fields p,#viewbox p{font-size:1.65vw;line-height:1.6;color:#bcc5d6;margin:0 0 2.15vw}
      #actions{display:flex;gap:1vw}
      #capture,#listCards{flex:1}
      #devicePanel{margin-top:1.1vw;gap:.55vw;display:flex;flex-wrap:nowrap}
      #devicePanel select{width:20vw;min-width:0;font-weight:400}
      #devicePanel button{flex:1;padding:1.25vw .2vw}
      #setup #go{background:#435cf5;border:0;font-size:1.95vw;padding:1.35vw;width:100%;margin:0 0 1vw}
      #setup #go:disabled{opacity:.4;cursor:default}
      #bottom{position:absolute;bottom:3.5vw;left:3.6vw;width:36.6vw}
      #bottom small{font-size:1.52vw;color:#aebad1}
      #viewbox{position:absolute;left:44.1vw;top:13.6vw;width:52.1vw}
      #sample{position:relative;display:grid;place-items:center;width:100%;aspect-ratio:16/9;background:#070911;border:1px solid #303749;border-radius:.8vw;overflow:hidden;color:#a5afc5;font-size:1.7vw}
      #cleanPreview{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:black}
      #viewbox p{margin-top:1.3vw}
      #captureText{overflow-wrap:anywhere}
      #captureSource{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;pointer-events:none}
      #setup{z-index:50;overflow:auto}
      #setup p{max-width:none}
      #setup #sample{font-weight:400}
      #setup #viewbox p{margin-top:1.6vw}
      #setup select{background:#202637}
      #setup button:disabled{opacity:.5}
      #setup button{white-space:nowrap}
      #setup #captureText{font-size:1.55vw}
      #setup #devicePanel{align-items:center}
      #setup #devicePanel select{min-width:0}
      #setup #actions{margin-top:.6vw}
      body.running{cursor:none}
    `;
    document.head.append(style);
    setup.innerHTML = `
      <header id="titlebar"><img src="/assets/league.png" alt=""><strong>深圳联赛　无边框节目</strong><span>1920 × 1080</span><button id="closeClean" aria-label="关闭">×</button></header>
      <section id="fields"><h2>接入游戏画面</h2><p>选导播机上的游戏或观战预览窗口。采集卡直接接在这台电脑时，也可以选择采集卡。</p><div id="actions"><button id="pickWindow">选择游戏窗口</button><button id="pickCard">选择采集卡</button></div>
      <div id="devicePanel" hidden><select id="sourceList" aria-label="采集卡"></select><button id="connectSource" disabled>接入设备</button></div></section>
      <section id="viewbox"><div id="sample">等待游戏信号<video id="cleanPreview" autoplay muted playsinline hidden></video></div><p id="captureText">请确认预览里有游戏画面，再进入输出。</p></section>
      <div id="bottom"><button id="go" disabled>进入无边框输出</button><small>直播伴侣只添加「窗口捕获」这一个素材。</small></div>`;
    const preview = get('cleanPreview'), go = get('go'), text = get('captureText');
    const list = get('sourceList'), connect = get('connectSource');
    const pickWindow = get('pickWindow'), pickCard = get('pickCard');
    const active = () => feed.srcObject?.getVideoTracks()[0]?.readyState === 'live';
    get('closeClean').onclick = () => notify('close');
    let busy = false;
    async function choose(task){
      if (busy) return;
      busy = true;
      pickWindow.disabled = pickCard.disabled = connect.disabled = go.disabled = true;
      try { await task(); }
      catch (error) {
        text.textContent = error.name === 'NotAllowedError'
          ? '未选中窗口或设备。请重新选择并允许采集。'
          : '未取得画面。请检查窗口是否可见，或采集卡是否已被其他软件占用。';
      } finally {
        busy = false;
        pickWindow.disabled = pickCard.disabled = false;
        connect.disabled = !list.value;
        go.disabled = !active() || preview.readyState < 2;
      }
    }
    async function useVideo(stream){
      const old = feed.srcObject;
      const track = stream.getVideoTracks()[0];
      try {
        preview.srcObject = stream;
        preview.hidden = false;
        await preview.play();
        feed.srcObject = stream;
        await feed.play();
      } catch(error) {
        stream.getTracks().forEach(t => t.stop());
        feed.srcObject = preview.srcObject = old;
        preview.hidden = !old;
        throw error;
      }
      old?.getTracks().forEach(t=>t.stop());
      text.textContent = '请核对右侧画面。进入输出后，窗口会退到后台。在直播伴侣选择「深圳联赛 · 无边框节目」。';
      track.onended = async () => {
        if (feed.srcObject !== stream) return;
        feed.srcObject = preview.srcObject = null;
        preview.hidden = go.disabled = true;
        text.textContent = '信号已中断，请重新选择游戏窗口或采集卡。';
        if (!setup.hidden) return;
        try {
          const {key} = await (await fetch('/api/hello')).json();
          await fetch('/api/action', {method:'POST', headers:{'X-Studio-Key':key, 'Content-Type':'application/json'},body:JSON.stringify({cmd:'safe'})});
        } catch {}
      };
    }
    pickWindow.onclick = () => choose(async()=>{
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video:{displaySurface:'window',frameRate:{ideal:60,max:60}}, audio:false, selfBrowserSurface:'exclude'
      });
      if (stream.getVideoTracks()[0].getSettings().displaySurface === 'monitor') {
        stream.getTracks().forEach(t=>t.stop());
        text.textContent = '请选「窗口」里的游戏或观战预览。选择整块屏幕会录到导播台。';
        return;
      }
      await useVideo(stream);
    });
    pickCard.onclick = () => choose(async()=>{
      const cameras = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
      let devices = await cameras();
      if(!devices.some(d=>d.label)){
        const access = await navigator.mediaDevices.getUserMedia({video:true,audio:false});
        try { devices = await cameras(); } finally { access.getTracks().forEach(t=>t.stop()); }
      }
      list.replaceChildren(new Option('请选择设备',''), ...devices.map((d,i)=>new Option(d.label||'视频设备 '+(i+1),d.deviceId)));
      get('devicePanel').hidden = false;
      text.textContent = devices.length ? '选择采集卡名称，然后点「接入设备」。' : '未找到采集卡，请检查 USB 连接。';
    });
    list.onchange = () => connect.disabled = busy || !list.value;
    connect.onclick = () => choose(async()=>useVideo(await navigator.mediaDevices.getUserMedia({
      video:{deviceId:{exact:list.value},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:60}},audio:false
    })));
    go.onclick = () => {
      if(!active() || busy) return;
      preview.srcObject = null;
      setup.hidden = true;
      document.body.classList.add('running');
      notify('output');
    };
    addEventListener('keydown',e=>{
      if (!setup.hidden || !e.ctrlKey || !e.shiftKey || e.code!=='KeyG') return;
      e.preventDefault();
      document.body.classList.remove('running');
      setup.hidden = false;
      if(active()){
        preview.srcObject = feed.srcObject;
        preview.hidden = false;
        preview.play().catch(()=>{});
      }
      notify('setup');
    });
    notify('ready');
  },{once:true});
})();

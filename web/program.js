const qs=new URLSearchParams(location.search),preview=qs.has('preview'),monitor=qs.has('monitor'),windowMode=qs.has('window'),silent=preview||monitor;
const feed=document.getElementById('gameFeed'),fx=document.getElementById('fx'),setup=document.getElementById('setup');
let state=null,selected='opening',picked=performance.now(),planKey='',planPending='',captureActive=false,windowReady=false,captureLost=false;
let timed=null,serverAnchor=0,receivedAt=performance.now(),lastDraw=-1,pendingSound=false,audioBlocked=false;
if(silent){canvas.width=960;canvas.height=540;hudCanvas.width=960;hudCanvas.height=540;document.body.classList.add('monitor');document.documentElement.style.backgroundColor='#0b0d12'}
if(windowMode)setup.hidden=false;
function signalParent(kind,value){if(parent!==window)parent.postMessage({kind,value},location.origin)}
const events=new EventSource('/events?role='+(silent?'monitor':'program'));
events.onmessage=e=>{
 const next=JSON.parse(e.data);state=next;serverAnchor=next.now;receivedAt=performance.now();
 const key=next.session+'-'+next.planRev;
 if(planKey!==key&&planPending!==key){
   planPending=key;fetch('/api/plan').then(async r=>{
     if(!r.ok||r.headers.get('X-Studio-Session')+'-'+r.headers.get('X-Plan-Revision')!==key)return;
     const p=await r.json(),images=await prepareTeamLogos(p.teams);
     if(planPending!==key||state.session+'-'+state.planRev!==key)return;
     teamBitmaps=images;plan=p;planKey=key;hudDirty=true;
   }).catch(()=>{}).finally(()=>{if(planPending===key)planPending=''});
 }
 if(activeMap!==next.map&&Object.hasOwn(atlas,next.map))activeMap=next.map;
};
function clearLiveReadings(){
 if(!state)return;
 state={...state,hud:'offline',players:[],spike:null,roundScore:null};
 hudDirty=true;
}
events.onerror=clearLiveReadings;
addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||!preview||e.data?.kind!=='preview')return;
 if(['opening','standby','game','sponsors'].includes(e.data.scene)){selected=e.data.scene;previewLayout=e.data.hudLayout==='original'?'original':'league';picked=performance.now()}
});
function audioAt(seconds,active){
 if(silent||!active||seconds<0||seconds>=openingEnd/1000){if(!fx.paused)fx.pause();return}
 if(audioBlocked)return;
 fx.volume=seconds>=runtime.opening/1000?(state.stingerVolume??100)/100:1;
 if(fx.readyState>=1&&Math.abs(fx.currentTime-seconds)>.12)fx.currentTime=seconds;
 if(fx.paused&&!pendingSound){pendingSound=true;fx.play().catch(err=>{audioBlocked=err.name==='NotAllowedError'}).finally(()=>pendingSound=false)}
}
const capButton=document.getElementById('capture'),listCards=document.getElementById('listCards'),cardChoice=document.getElementById('cardChoice'),connectCard=document.getElementById('connectCard');
const captureText=document.getElementById('captureText'),devicePanel=document.getElementById('devicePanel');
let choosingSource=false;
async function sourceTask(fn){
 if(choosingSource)return;
 choosingSource=true;capButton.disabled=listCards.disabled=connectCard.disabled=true;
 try{await fn()}catch(error){captureText.textContent=error.name==='NotAllowedError'?'采集未获授权。请在本机 Chrome 或 Edge 中重新选择并允许访问。':'未取得视频信号。请检查窗口或采集卡是否可用，并关闭其他占用该设备的软件。'}
 finally{choosingSource=false;capButton.disabled=listCards.disabled=false;connectCard.disabled=!cardChoice.value}
}
async function attachFeed(stream){
 const old=feed.srcObject;
 try{feed.srcObject=stream;await feed.play()}catch(error){stream.getTracks().forEach(t=>t.stop());feed.srcObject=old;throw error}
 old?.getTracks().forEach(t=>t.stop());captureActive=true;captureLost=false;
 stream.getVideoTracks()[0].onended=async()=>{
     if(feed.srcObject!==stream)return;
     captureActive=false;captureLost=true;document.getElementById('go').disabled=true;
     captureText.textContent='视频源已断开。请重新选择窗口或采集卡。';
     if(!windowReady)return;
     try{
       const {key}=await (await fetch('/api/hello')).json();
       await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Key':key},body:JSON.stringify({cmd:'safe'})});
     }catch{}
 };
 document.getElementById('go').disabled=false;captureText.textContent='已取得游戏画面。点击「进入节目输出」后到直播伴侣添加这个窗口。';
}
capButton.onclick=()=>sourceTask(async()=>{
 const stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'window',frameRate:{ideal:60,max:60}},audio:false});
 await attachFeed(stream)
});
listCards.onclick=()=>sourceTask(async()=>{
 let grant;
 try{
   let devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
   if(!devices.length||devices.every(d=>!d.label)){
     captureText.textContent='请允许浏览器访问视频设备，以读取采集卡名称。';
     grant=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
     devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput')
   }
   cardChoice.replaceChildren(new Option('请选择接收观战画面的设备',''),...devices.map((d,i)=>new Option(d.label||'视频设备 '+(i+1),d.deviceId)));
   devicePanel.hidden=false;captureText.textContent=devices.length?'选中采集卡的设备名，再点「接入所选设备」。':'未找到视频设备，请检查采集卡的 USB 连接。';
 }finally{grant?.getTracks().forEach(t=>t.stop())}
});
cardChoice.onchange=()=>connectCard.disabled=choosingSource||!cardChoice.value;
connectCard.onclick=()=>sourceTask(async()=>{
 if(!cardChoice.value)return;
 const video={deviceId:{exact:cardChoice.value},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:60}};
 await attachFeed(await navigator.mediaDevices.getUserMedia({video,audio:false}))
});
document.getElementById('go').onclick=()=>{
 windowReady=captureActive;setup.hidden=windowReady;audioBlocked=false;
 fx.play().then(()=>fx.pause()).catch(()=>{});document.documentElement.requestFullscreen?.().catch(()=>{})
};
addEventListener('keydown',e=>{if(windowMode&&e.ctrlKey&&e.shiftKey&&e.code==='KeyG'){e.preventDefault();setup.hidden=false;windowReady=false}});
let previewLayout='league',demoStarted=false;
function feedMode(gameVisible){
 if(windowMode){feed.hidden=!gameVisible||!captureActive;return}
 feed.hidden=!(preview&&gameVisible);
 if(!feed.hidden&&!demoStarted){demoStarted=true;feed.src='/assets/game-preview.mp4';feed.loop=true;feed.play().catch(()=>{})}
 if(demoStarted){if(feed.hidden&&!feed.paused)feed.pause();else if(!feed.hidden&&feed.paused)feed.play().catch(()=>{})}
}
function frame(now){
 if(!state)return;
 // The service normally sends at least one update per second, even between rounds.
 if(now-receivedAt>8500 && (state.players.length||state.roundScore))clearLiveReadings();
 const serverNow=serverAnchor+now-receivedAt;
 let scene=preview?selected:state.scene,t=Math.max(0,preview?now-picked:serverNow-state.start);
 let wipeMs=preview||!state.wipe?-1:serverNow-state.wipe;
 if(wipeMs>=0&&wipeMs<stingerCut&&state.prev){scene=state.prev.scene;t=Math.max(0,serverNow-state.prev.start)}
 if(preview&&scene==='opening')t%=openingEnd+2600;
 if(scene==='opening'&&t>=openingEnd){scene='game';t-=openingEnd}
 if(windowMode&&captureLost&&scene==='game'){scene='standby';wipeMs=-1;t=Math.max(0,t)}
 const inGame=scene==='game'||scene==='opening'&&t>=runtime.opening+stingerCut;
 const limit=wipeMs>=0&&wipeMs<runtime.transition?60:scene==='standby'?12:scene==='game'?30:60;
 if(now-lastDraw<1000/(silent?Math.min(24,limit):limit)-1.5)return;lastDraw=now;
 const layout=preview?previewLayout:wipeMs>=0&&wipeMs<stingerCut&&state.prev?state.prev.hudLayout:state.hudLayout;
 feedMode(inGame);drawHUD(state,inGame,preview,layout);
 if(scene==='opening')film.render('handoff',t);
 else if(scene==='game')film.render('hud',t);
 else film.render(scene,t);
 if(wipeMs>=0&&wipeMs<runtime.transition){transition(wipeMs);audioAt((runtime.opening+wipeMs)/1000,true)}
 else audioAt(t/1000,scene==='opening');
 timed={scene,t,inGame,wipeMs};
}
film.ready.then(()=>{
 function animate(now){requestAnimationFrame(animate);frame(now)}
 requestAnimationFrame(animate);
 // A covered Chromium output window can temporarily stop receiving animation frames.
 if(!silent)setInterval(()=>{const now=performance.now();if(document.hidden||now-lastDraw>100)frame(now)},33);
 signalParent('ready',true)
});

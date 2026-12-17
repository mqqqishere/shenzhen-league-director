const cnDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const chinaInput=ms=>cnDate.format(new Date(ms)).replace(' ','T');
const matchMs=m=>Date.parse(m.time+':00+08:00');
function virtualPlan(){
 const first=Math.ceil((Date.now()+14*60000)/300000)*300000;
 return {demo:true,teams:[['鹏城飞隼','FALCONS'],['赤湾潮汐','TIDE'],['南山脉冲','PULSE'],['蛇口星轨','ORBIT']].map(([name,en],i)=>({name,en,mark:i,logo:''})),
 matches:[[0,1],[2,3],[0,2],[1,3]].map(([a,b],i)=>({time:chinaInput(first+i*3600000),a,b}))}
}
const storageKey='sz-league-broadcast-plan-v1';
let plan;
try{plan=window.embeddedPlan||JSON.parse(localStorage.getItem(storageKey))||virtualPlan()}catch{plan=virtualPlan()}
let teamBitmaps=new Map();
async function prepareTeamLogos(teams){
 const loaded=new Map();
 const urls=new Set(teams.map(team=>team.logo).filter(Boolean));
 await Promise.all([...urls].map(async url=>{
   const bitmap=teamBitmaps.get(url)||await loadImage(url).catch(()=>null);
   if(bitmap)loaded.set(url,bitmap);
 }));
 return loaded;
}
function badge(team,x,y,s,color,context=ctx){
 context.save();context.translate(x,y);context.scale(s,s);
 if(team.logo&&teamBitmaps.has(team.logo)){
   const bmp=teamBitmaps.get(team.logo),f=Math.min(165/bmp.width,130/bmp.height);context.drawImage(bmp,-bmp.width*f/2,-bmp.height*f/2,bmp.width*f,bmp.height*f)
 }else{
   const [shape,inset]=marks[team.mark%marks.length];context.fillStyle=color;context.fill(new Path2D(shape),'evenodd');
   if(inset){context.fillStyle=team.mark===0?'#15161d':'#f1f3fb';context.fill(new Path2D(inset))}
 }context.restore()
}
function fitted(str,x,y,maxW,size,c,font,align='left',weight='bold'){
 ctx.font=weight+' '+size+'px '+font;const w=ctx.measureText(str).width;txt(str,x,y,Math.min(size,size*maxW/(w||1)),c,font,align,weight)
}
let standbyBack=null,backName='';
function standby(t){
 if(!standbyBack||backName!==activeMap){
   base();ctx.save();ctx.beginPath();ctx.rect(76,157,1100,528);ctx.clip();
   mapView(0,{grid:1,tilt:1,draw:1,rise:1,route:0,pins:0},{cx:623,cy:527,scale:1.12,drift:0});
   ctx.restore();rect(0,0,W,H,'rgba(8,10,16,.86)');
   standbyBack=document.createElement('canvas');standbyBack.width=W;standbyBack.height=H;standbyBack.getContext('2d').drawImage(canvas,0,0,W,H);backName=activeMap
 }else{ctx.drawImage(standbyBack,0,0)}
 const now=window.broadcastClock??Date.now(),matches=plan.matches.slice().sort((a,b)=>matchMs(a)-matchMs(b));
 const pinned=plan.matches[plan.activeMatch],future=matches.find(m=>matchMs(m)>now),next=pinned||future||matches[matches.length-1],upcoming=matchMs(next)>now;
 const stamp=chinaInput(now),day=next.time.slice(0,10),idx=matches.indexOf(next);
 const sec=Math.max(0,Math.ceil((matchMs(next)-now)/1000)),hh=String(Math.floor(sec/3600)).padStart(2,'0'),mm=String(Math.floor(sec/60)%60).padStart(2,'0'),ss=String(sec%60).padStart(2,'0');
 rect(82,38,73,73,'#fff');img('logo',87,43,63,63);img('zh',177,40,165);img('en',178,89,163);
 txt('无畏契约',390,75,23,'#e7e8f2',sans,'left','bold');txt('VALORANT',391,101,17,'#a5abbd');
 txt('赛事待机   /   MATCH STANDBY',1842,84,23,'#d3d6e1',mono,'right');
 line(78,139,1842,139,'#484a58');rect(78,137,112,4,blue);rect(190,137,54,4,red);
 // Next match and two team crests share one uninterrupted hero area.
 txt(pinned?'本场对阵':upcoming?'下一场对阵':'最近一场对阵',84,228,46,ivory,sans,'left','bold');
 txt('MATCHUP',86,262,19,'#a0a8bd');
 txt(next.time.slice(11)+'  CST',1142,228,28,'#e4e7f1',mono,'right','bold');
 line(84,284,1142,284,'#3b4050');
 const a=plan.teams[next.a],b=plan.teams[next.b];
 for(const [team,x,c,side] of [[a,342,'#6577ff',-1],[b,884,'#ff4756',1]]){
   const glow=ctx.createRadialGradient(x,439,10,x,439,205);glow.addColorStop(0,side<0?'rgba(71,83,255,.22)':'rgba(255,42,60,.18)');glow.addColorStop(1,'transparent');
   rect(x-208,303,416,294,glow);
   badge(team,x,450,1.72,c);fitted(team.name,x,637,448,51,ivory,sans,'center');fitted(team.en||'',x,675,425,22,'#afb8d1',mono,'center');
 }
 txt('VS',612,494,78,'#bec2d0',display,'center');line(609,315,609,373,'#4a5060');line(609,545,609,602,'#4a5060');
 line(83,728,1143,728,'#454956');rect(83,726,72,4,red);
 txt(upcoming?'距开赛':'已到开赛时间',84,812,29,ivory,sans,'left','bold');txt('COUNTDOWN',86,850,17,'#a3acc0');
 fitted(hh+':'+mm+':'+ss,1135,872,704,135,ivory,mono,'right');
 // Timetable shows up to four entries around the next match.
 line(1194,191,1194,911,'#454852');
 txt('赛事时刻表',1250,235,38,ivory,sans,'left','bold');
 txt(day.replaceAll('-','.'),1840,234,24,'#cbd0de',mono,'right');
 txt(plan.demo?'模拟赛程  /  DEMO':'北京时间  /  UTC+8',1252,274,18,plan.demo?'#b2bbfa':'#a3acbd',sans);
 line(1250,297,1840,297,'#424653');
 const start=Math.max(0,Math.min(idx-1,matches.length-4));
 matches.slice(start,start+4).forEach((m,i)=>{
   const cy=331+i*80,on=m===next;
   if(on){rect(1249,cy-24,593,63,'#1b1e31');rect(1249,cy-24,5,63,blue)}
   const otherDay=m.time.slice(0,10)!==day;
   txt(m.time.slice(11),1272,cy+(otherDay?5:16),28,on?'#fff':'#a3abba',mono,'left','bold');
   if(otherDay)txt(m.time.slice(5,10),1272,cy+27,15,'#b2b9cd');
   const str=plan.teams[m.a].name+'  /  '+plan.teams[m.b].name;fitted(str,1391,cy+13,426,23,on?'#f0f2f8':'#b0b7c6',sans);
   line(1251,cy+50,1840,cy+50,'#2e313e')
 });
 const slot=Math.floor(t/6000)%partners.length,phase=(t%6000)/6000;
 txt('赛事合作伙伴',1250,726,22,'#c5cbd7',sans,'left','bold');txt(String(slot+1).padStart(2,'0')+' / '+String(partners.length).padStart(2,'0'),1840,726,18,'#aab0bf',mono,'right');
 const paintPartner=i=>{const p=partners[i];rect(1250,748,591,143,p.dark?'#121517':'#f3f4ef');fit(p.id,1545,817,i===2?498:358,77)};
 paintPartner(slot);
 if(phase>.925){ctx.save();ctx.globalAlpha=ramp(phase,.925,1);paintPartner((slot+1)%partners.length);ctx.restore()}
 rect(1250,889,591,3,'#484b58');rect(1250,889,591*phase,3,slot?red:blue);
 line(78,955,1842,955,'#464a57');txt('北京时间  /  UTC+8',82,1007,20,'#b1b8c8',sans);
 txt(stamp.slice(0,10).replaceAll('-','.')+'   '+stamp.slice(11),1840,1007,21,'#c4c8d5',mono,'right');
}

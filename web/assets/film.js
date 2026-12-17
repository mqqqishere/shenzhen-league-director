/* Shenzhen League • deterministic broadcast graphics, 1920 × 1080.
   Map contours are traced from the Ascent minimap; the nine emblem pieces
   are individual components of the supplied tournament artwork. */
const canvas = document.querySelector('#screen');
const ctx = canvas.getContext('2d', {alpha:true});
const W=1920,H=1080, TAU=Math.PI*2;
const ink='#090a0f', ivory='#f5f5f2', red='#ff202d', blue='#3641ff';
const mono='Consolas, "Courier New", monospace', sans='"Microsoft YaHei", Arial, sans-serif';
const display='Impact, "Arial Narrow", sans-serif';
const partners=[
 {id:'razer',name:'雷蛇',dark:true},
 {id:'jd',name:'京东 MALL 深圳南山',dark:false},
 {id:'wantwant',name:'旺旺集团',dark:false}
];
const runtime={opening:8200,standby:6000*partners.length,transition:1800,sponsors:7000*partners.length,hud:6000*partners.length,handoff:28000};
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=sat(x);return x*x*(3-2*x)};
const ramp=(x,a,b)=>smooth((x-a)/(b-a));
const mix=(a,b,v)=>a+(b-a)*v;
const rgba=(r,g,b,a)=>'rgba('+[r,g,b,a].join(',')+')';
const pics={};
let activeMap='Ascent';
const loadImage=src=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src});
function line(x,y,x2,y2,c,w=1){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();
}
function poly(pts,fill,stroke,width=1){
  if(!pts.length)return;
  ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
}
function txt(str,x,y,size,color=ivory,font=mono,align='left',weight='normal'){
  ctx.font=weight+' '+size+'px '+font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(str,x,y);
}
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
function cross(x,y,r,c,w=1){line(x-r,y,x+r,y,c,w);line(x,y-r,x,y+r,c,w)}
function circle(x,y,r,c,w=1,fill){
  if(r<=0)return;
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);if(fill){ctx.fillStyle=fill;ctx.fill()}if(c){ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke()}
}
function pathDraw(points,f,color,width,closed=false){
  if(f<=0||points.length<2)return;
  const p=closed?[...points,points[0]]:points;
  let lengths=[],total=0;
  for(let i=1;i<p.length;i++){let d=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);lengths.push(d);total+=d}
  let left=total*Math.min(f,1);ctx.beginPath();ctx.moveTo(...p[0]);
  for(let i=1;i<p.length && left>0;i++){
    const k=Math.min(1,left/(lengths[i-1]||1));ctx.lineTo(mix(p[i-1][0],p[i][0],k),mix(p[i-1][1],p[i][1],k));left-=lengths[i-1]
  }
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
function img(key,x,y,w,h){ctx.drawImage(pics[key],x,y,w,h??w*pics[key].height/pics[key].width)}
function fit(key,cx,cy,maxW,maxH){
 const im=pics[key],scale=Math.min(maxW/im.width,maxH/im.height);img(key,cx-im.width*scale/2,cy-im.height*scale/2,im.width*scale,im.height*scale)
}
function bracket(x,y,dx,dy,col){line(x,y,x+18*dx,y,col,2);line(x,y,x,y+18*dy,col,2)}
function slash(x,y,height,width,col){poly([[x,y],[x+width,y],[x+width-height*.56,y+height],[x-height*.56,y+height]],col)}
// The opening is staged as individually named Anime.js timeline children.
const motion={grid:0,tilt:0,draw:0,rise:0,route:0,pins:0,brand:0};
const intro=anime.createTimeline({id:'深圳联赛 / 地图展开',autoplay:false});
function stage(id,prop,at,duration,ease='inOutCubic'){
 intro.add(motion,{id,[prop]:[0,1],duration,ease},at)
}
stage('中央刻度','grid',60,1180,'outCubic');
stage('地图投影','tilt',850,2150);
stage('街区描边','draw',600,2500,'inOutQuad');
stage('地形抬升','rise',1550,1950);
stage('路线描绘','route',2650,1500);
stage('点位锁定','pins',3150,950,'outCubic');
stage('赛徽与字标','brand',2900,1200,'outCubic');
// Precompute a subtle cartographic field once. The value field is sampled
// with marching squares, so the contours curve continuously across each tile.
function makeGround(){
 const bg=document.createElement('canvas');bg.width=W;bg.height=H;const g=bg.getContext('2d');
 g.fillStyle=ink;g.fillRect(0,0,W,H);
 const glow=g.createRadialGradient(1270,540,10,1270,540,950);
 glow.addColorStop(0,'#171b2b');glow.addColorStop(.62,'#0e1019');glow.addColorStop(1,'#090a0e');g.fillStyle=glow;g.fillRect(0,0,W,H);
 const field=(x,y)=>Math.sin(x*.004+y*.0012+Math.sin(y*.007)*1.2)*.9+Math.cos(y*.007-x*.002)*.64+Math.sin(x*.012+y*.006)*.21+Math.sin(x*.023-y*.014)*.075;
 const step=14,cols=Math.ceil(W/step)+1,rows=Math.ceil(H/step)+1,vals=[];
 for(let j=0;j<rows;j++){vals[j]=[];for(let i=0;i<cols;i++)vals[j][i]=field(i*step,j*step)}
 g.lineWidth=1;
 for(let level=-1.9;level<1.9;level+=.115){
   g.beginPath();
   for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){
    let x=i*step,y=j*step;const v=[vals[j][i],vals[j][i+1],vals[j+1][i+1],vals[j+1][i]],pts=[[x,y],[x+step,y],[x+step,y+step],[x,y+step]],hits=[];
    for(let k=0;k<4;k++){let n=(k+1)%4;if((v[k]>level)===(v[n]>level))continue;let t=(level-v[k])/(v[n]-v[k]);hits.push([mix(pts[k][0],pts[n][0],t),mix(pts[k][1],pts[n][1],t)])}
    for(let k=0;k+1<hits.length;k+=2){g.moveTo(...hits[k]);g.lineTo(...hits[k+1])}
   }
   g.strokeStyle='rgba(118,132,174,.112)';g.stroke();
 }
 const shade=g.createLinearGradient(0,0,1380,0);shade.addColorStop(0,'rgba(8,9,13,.94)');shade.addColorStop(.40,'rgba(8,9,13,.76)');shade.addColorStop(1,'rgba(8,9,13,0)');g.fillStyle=shade;g.fillRect(0,0,W,H);
 return bg;
}
const ground=makeGround();
function header(section){
 line(78,110,1842,110,'#434550');rect(78,108,71,3,red);rect(149,108,47,3,blue);
 slash(92,58,23,12,blue);slash(108,58,23,12,red);
 txt('VALORANT',124,82,28,ivory,display);line(255,58,255,84,'#555661');txt('无畏契约',278,80,20,'#e6e7ed',sans,'left','bold');
 txt(section,960,79,18,'#bfc0ce',mono,'center');txt('2026  NOV. — DEC.',1842,80,22,ivory,mono,'right','bold');
}
function footer(label,sub){
 line(78,968,1842,968,'#444751');rect(78,993,9,9,red);txt(label,104,1006,19,'#e2e4eb',sans,'left','bold');txt(sub,238,1006,18,'#a3a5b5');
 for(let i=0;i<7;i++)slash(1731+i*17,989,20,8,i<3?blue:i<5?'#e5e8ea':red);
}
function base(){ctx.drawImage(ground,0,0)}
function mapView(t,s,opt={}){
 const geometry=atlas[opt.map??activeMap];
 const shift=s.tilt, cx=mix(960,opt.cx??1260,shift),cy=mix(532,opt.cy??512,shift);
 const drift=(opt.drift??1)*Math.sin(Math.max(0,t-3200)/2100)*1.9;
 const angle=(mix(0,61,shift)+drift*shift)*Math.PI/180,co=Math.cos(angle),si=Math.sin(angle);
 const scale=(opt.scale??1.10)*mix(.84,geometry.framing,shift), sy=mix(.84,.61,shift),z=s.rise*39;
 const [mx,my]=geometry.center,normalize=920/geometry.size;
 const P=(x,y,h=0)=>[cx+((x-mx)*co-(y-my)*si)*scale*normalize,cy+((x-mx)*si+(y-my)*co)*scale*normalize*sy-h];
 const G=(x,y)=>P(mx+(x-512)/normalize,my+(y-512)/normalize);
 const project=(p,h=0)=>p.map(q=>P(q[0],q[1],h));
 const extent=555*s.grid;const gridcol=rgba(94,111,164,.27*s.grid);
 ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
 for(let d=-500;d<=500;d+=100){
   if(Math.abs(d)>extent)continue;
   let len=Math.max(0,extent-Math.abs(d)*.66);
   if(len<2)continue;
   let a=G(512-len,512+d),b=G(512+len,512+d);line(...a,...b,gridcol,1);
   a=G(512+d,512-len);b=G(512+d,512+len);line(...a,...b,gridcol,1);
 }
 const span=24+s.grid*574;
 line(...G(512-span,512),...G(512+span,512),rgba(137,151,227,.48-.23*shift),1.5);
 line(...G(512,512-span*.63),...G(512,512+span*.63),rgba(155,150,185,.5-.25*shift),1.4);
 for(let k=-10;k<=10;k++){let off=k*50;if(Math.abs(off)>span)continue;let q=G(512+off,512);line(q[0],q[1]-6,q[0],q[1]+6,'#737b98',1)}
 const corners=[[31,31],[993,31],[993,993],[31,993]];
 if(s.grid>.15){
   ctx.globalAlpha=ramp(s.grid,.67,1)*.65;
   for(const [x,y] of corners){let dx=x<512?1:-1,dy=y<512?1:-1;line(...G(x,y),...G(x+dx*42,y),'#7793ba',1.1);line(...G(x,y),...G(x,y+dy*42),'#7793ba',1.1)}
   ctx.globalAlpha=1;
 }
 if(s.draw<=0){ctx.restore();return}
 const floor=geometry.floor.map(p=>project(p,z));
 // Low blue edge layers are drawn underneath the lifted wireframe.
 for(let layer=0;layer<3;layer++){
   const h=z*layer/3, col=[rgba(69,71,238,.72),rgba(64,81,205,.6),rgba(93,119,225,.6)][layer];
   for(const p of geometry.floor.slice(0,5))pathDraw(project(p,h),s.draw,col,1.5,true);
 }
 // Render the front-facing faces of the extrusion from back to front.
 if(s.rise>0){
   const sides=[];
   for(const p of geometry.floor){
    const top=project(p,z);
    for(let i=0;i<top.length;i++){
      let a=top[i],b=top[(i+1)%top.length];if(Math.abs(a[0]-b[0])<.45)continue;
      sides.push({a,b,y:(a[1]+b[1])/2})
    }
   }
   sides.sort((a,b)=>a.y-b.y);ctx.globalAlpha=s.rise*.92;
   for(const {a,b} of sides){const front=b[0]>a[0];poly([a,b,[b[0],b[1]+z],[a[0],a[1]+z]],front?'#2a345c':'#1c233f');line(a[0],a[1],a[0],a[1]+z,'#52628e',.85);
     if(Math.abs(a[0]-b[0])>16){line(a[0],a[1]+z*.78,b[0],b[1]+z*.78,'#48578e',1);line(a[0],a[1]+z,b[0],b[1]+z,'#586baf',1)}
   }
   ctx.globalAlpha=1;
 }
 const plane=new Path2D();
 for(const p of floor){plane.moveTo(...p[0]);for(const q of p.slice(1))plane.lineTo(...q);plane.closePath()}
 ctx.save();ctx.globalAlpha=s.rise;
 const surface=ctx.createLinearGradient(cx-560,cy+180,cx+540,cy-200);surface.addColorStop(0,'#333e64');surface.addColorStop(.54,'#263249');surface.addColorStop(1,'#515774');
 ctx.fillStyle=surface;ctx.fill(plane,'evenodd');ctx.clip(plane,'evenodd');
 for(let i=-1400;i<2400;i+=11)line(i+cx-500,cy-600,i+cx-1350,cy+700,'rgba(183,195,236,.09)',1);
 for(let i=-100;i<1200;i+=72){
    line(...P(i,-10,z),...P(i,1050,z),'rgba(173,184,228,.14)',1);line(...P(-10,i,z),...P(1050,i,z),'rgba(173,184,228,.14)',1);
 }
 ctx.restore();
 for(let i=0;i<floor.length;i++)pathDraw(floor[i],sat((s.draw-i*.009)*1.05),'#d4ddff',i===0?2.45:1.85,true);
 ctx.save();ctx.globalAlpha=s.rise*.94;
 for(const p of geometry.cover)poly(project(p,z+2),'#4e5875','#72819b',.8);
 for(const p of geometry.details)pathDraw(project(p,z+3),s.draw,'#c4cde3',1.1,true);
 ctx.restore();
 for(const [i,p] of geometry.sites.entries()){
   const site=geometry.siteNames[i],col=site==='A'?red:site==='B'?'#5360ff':'#d9ddf0',pp=project(p,z+4);
   ctx.save();ctx.globalAlpha=s.rise;poly(pp,col+'aa',col,2.4);
   ctx.clip();for(let i=-350;i<2300;i+=12)line(i,0,i-530,H,'rgba(255,255,255,.2)',1.5);ctx.restore();
 }
 const pts=geometry.points;
 const route=geometry.name==='Ascent'?['Attacker Side Spawn','Mid Top','Mid Courtyard','Mid Bottom','A Tree','A Site'].map(k=>P(...pts[k],z+7)):[];
 const branch=geometry.name==='Ascent'?['Mid Bottom','Mid Market','B Site'].map(k=>P(...pts[k],z+7)):[];
 ctx.setLineDash([5,8]);pathDraw(route,s.route,'#f2c1c5',2);pathDraw(branch,s.route,'#b0bcff',2);ctx.setLineDash([]);
 if(s.pins>.01){
   for(const site of Object.keys(geometry.pins)){
     const col=site==='A'?red:site==='B'?'#5565ff':'#6e768e',dir=P(...pts[site+' Site'])[0]>cx?1:-1;
     const [x,y]=P(...pts[site+' Site'],z+7);const v=s.pins,dy=63*v;
     ctx.save();ctx.globalAlpha=v;
     ctx.beginPath();ctx.ellipse(x,y,20,9,0,0,TAU);ctx.lineWidth=1.4;ctx.strokeStyle=col;ctx.stroke();circle(x,y,3.1,null,0,'#fff');
     line(x,y-2,x,y-dy,col,1.7);line(x,y-dy,x+dir*27,y-dy-17,col,1.7);
     const bx=x+dir*27+(dir<0?-34:0),by=y-dy-35;rect(bx,by,34,34,col);
     txt(site,bx+17,by+26,25,'#fff',display,'center');
     txt('SITE',bx+(dir>0?44:-10),by+23,15,'#e0e6f9',mono,dir>0?'left':'right','bold');
     ctx.restore()
   }
 }
 ctx.restore()
}
function identity(v,still){
 if(v<.001)return;ctx.save();ctx.globalAlpha=v;ctx.translate(-36*(1-v),0);
 const x=93,y=238,size=245;
 // A white die-cut field keeps the original black bands and agent artwork intact.
 poly([[x+27,y-12],[x+size+13,y-12],[x+size+13,y+size-18],[x+size-16,y+size+13],[x-12,y+size+13],[x-12,y+27]],'#fff');
 img('logo',x+12,y+12,size-24,size-24);
 slash(x+size+34,y+size-43,55,10,blue);slash(x+size+51,y+size-43,55,10,red);
 img('zh',83,537,468);img('en',86,674,456);
 line(86,777,528,777,'#424653');
 rect(87,809,9,25,still?blue:red);txt(still?'赛事待机':'比赛开场',111,834,32,'#f1f1f4',sans,'left','bold');txt(still?'STANDBY':'OPENING',279,830,22,'#bcc1d1',mono);
 ctx.restore()
}
function mapCaption(v){
 if(v<.01)return;ctx.save();ctx.globalAlpha=v;
 line(698,840,1829,840,'#555969');rect(699,838,84,4,blue);
 const geo=atlas[activeMap];txt(activeMap.toUpperCase(),699,906,57,ivory,display);const after=ctx.measureText(activeMap.toUpperCase()).width;
 txt(geo.zh,723+after,900,29,'#d5d8e4',sans,'left','bold');
 txt(geo.group,1829,896,20,'#a7adbe',sans,'right');ctx.restore()
}
function opening(t,still=false){
 base();header(still?'MATCH STANDBY':'MATCH OPENING');
 const tick=still?5700:t;intro.seek(Math.min(tick,4200));
 const fall=ramp(tick,450,1750);
 if(fall<1){
  const grow=.15+.85*ramp(tick,0,850);ctx.save();ctx.globalAlpha=1-fall;
  for(const y of [290,774]){line(960-550*grow,y,960+550*grow,y,'#6e778e',1);for(const d of [-1,1])line(960+d*(550*grow+15),y+8*d,960+d*(550*grow+22),y+15*d,'#8f98ae',1.6)}
  ctx.restore();
 }
 ctx.save();ctx.beginPath();ctx.rect(66,137,1788,687);ctx.clip();mapView(tick,motion,{drift:still?0:1});ctx.restore();
 if(!still){ctx.save();ctx.beginPath();ctx.rect(65,129,1790,806);ctx.clip();shards(tick);ctx.restore()}
 identity(motion.brand,still);mapCaption(motion.brand);
 footer('中国 · 深圳','SHENZHEN, CN');
}
function band(lo,hi,col){
 if(hi<=lo)return;
 const d=570;
 poly([[lo+d,0],[hi+d,0],[hi,H],[lo,H]],col);
}
function transition(t){
 // At 650–1080 ms the opaque plate covers every pixel. OBS cuts at 850 ms.
 const lead=mix(-830,2160,ramp(t,0,635));
 const tail=mix(-820,2160,ramp(t,1110,1800));
 band(tail-136,lead+149,blue);band(tail-81,lead+88,red);band(tail-20,lead+5,'#101118');band(tail,lead,ivory);
 ctx.save();ctx.beginPath();ctx.moveTo(tail+570,0);ctx.lineTo(lead+570,0);ctx.lineTo(lead,H);ctx.lineTo(tail,H);ctx.closePath();ctx.clip();
 // Large parallel cuts extend the diagonal rhythm of the actual emblem.
 for(let i=0;i<4;i++)band(1407+i*76,1413+i*76,'#d8d9d9');
 band(1520,1540,red);band(-360,-333,blue);
 const progress=ramp(t,135,675)*(1-ramp(t,1070,1630));
 const k=.86,cx=960,cy=451;
 emblemParts.forEach((p,i)=>{
   const v=ramp(progress,Math.min(.25,(i%4)*.055),1);
   const sign=(p.x+p.w*.5<224?-1:1),offset=sign*(1-v)*(540+58*(i%3));
   ctx.drawImage(p.bitmap,cx-225*k+p.x*k+offset,cy-225*k+p.y*k-offset*.82,p.w*k,p.h*k)
 });
 const typeAlpha=ramp(t,460,670)*(1-ramp(t,1100,1360));
 ctx.globalAlpha=typeAlpha;
 for(const [id,y,w] of [['zh',675,405],['en',792,398]]){
   ctx.drawImage(pics[id+'Black'],960-w/2,y,w,w*pics[id].height/pics[id].width);
 }
 ctx.restore()
}
function sponsorFrame(t){
 const n=Math.floor(t/7000)%partners.length,u=t%7000,partner=partners[n],isRazer=partner.dark;
 base();
 const fixed={grid:1,tilt:1,draw:1,rise:1,route:1,pins:0};
 ctx.save();ctx.beginPath();ctx.rect(78,128,1764,823);ctx.clip();mapView(0,fixed,{cx:985,cy:565,scale:1.39,drift:0,map:'Ascent'});ctx.restore();
 rect(0,0,W,H,'rgba(7,8,14,.74)');header('LEAGUE PARTNERS');
 const x=295,y=230,w=1330,h=594,cut=50;
 const reveal=ramp(u,40,850)*(1-ramp(u,6280,6950));
 if(reveal>.001){
 ctx.save();ctx.beginPath();const f=(w+h*.6)*reveal;ctx.moveTo(x-2,y);ctx.lineTo(x+f,y);ctx.lineTo(x+f-h*.6,y+h);ctx.lineTo(x-h*.6-2,y+h);ctx.closePath();ctx.clip();
 const card=[[x+cut,y],[x+w,y],[x+w,y+h-cut],[x+w-cut,y+h],[x,y+h],[x,y+cut]];
 const col=isRazer?'#101214':'#f5f5f2', minor=isRazer?'#b1b6b8':'#575962',main=isRazer?'#f0f2ed':'#171820';
 poly(card,col,isRazer?'#575e62':'#e1e2e4',2);
 ctx.save();ctx.clip();for(let i=0;i<14;i++){let dx=i*16;line(x+w-234+dx,y,x+w-360+dx,y+199,isRazer?'#22262a':'#dadcdb',1)}
 line(x+53,y+88,x+w-53,y+88,isRazer?'#383d3e':'#ccd0d0');
 txt('赛事合作伙伴',x+58,y+61,23,main,sans,'left','bold');txt('PARTNER   '+(n+1).toString().padStart(2,'0')+' / '+String(partners.length).padStart(2,'0'),x+w-58,y+61,20,minor,mono,'right');
 fit(partner.id,960,y+h*.51,n===2?970:isRazer?707:727,205);
 txt(partner.name,960,y+h-95,26,main,sans,'center','bold');
 const py=y+h-43;line(x+57,py,x+w-57,py,isRazer?'#383c40':'#d1d3d5',2);
 line(x+57,py,x+57+(w-114)*sat((u-760)/5480),py,isRazer?blue:red,3);
 ctx.restore();ctx.restore()
 }
 for(const [xx,yy,dx,dy] of [[x-17,y-17,1,1],[x+w+17,y-17,-1,1],[x-17,y+h+17,1,-1],[x+w+17,y+h+17,-1,-1]])bracket(xx,yy,dx,dy,'#a3acc7');
 img('zh',84,889,171);img('en',86,936,168);
 footer('合作伙伴','PARTNERS')
}
function gameHud(t){
 const slot=Math.floor(t/6000)%partners.length,phase=t%6000;
 img('hudLogo',21,11,pics.hudLogo.width);
 const draw=(n,alpha)=>{
   const partner=partners[n];ctx.globalAlpha=alpha;
   rect(30,412,256,60,partner.dark?'#0d0e10':'#ffffff');
   fit(partner.id,158,442,n===2?234:173,n===0?37:39);
 };
 ctx.save();
 draw(slot,1);
 if(phase>5610)draw((slot+1)%partners.length,ramp(phase,5610,6000));
 ctx.restore();
}
function handoff(t){
 const sinceWipe=t-runtime.opening;
 if(sinceWipe<0){opening(t);return}
 if(sinceWipe<850)opening(runtime.opening);
 else gameHud(Math.max(0,sinceWipe-runtime.transition));
 if(sinceWipe<runtime.transition)transition(sinceWipe);
}
function render(mode,t){
 ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);ctx.globalAlpha=1;ctx.clearRect(0,0,W,H);ctx.lineCap='butt';ctx.lineJoin='miter';
 if(mode==='handoff')handoff(t);else if(mode==='hud')gameHud(t);else if(mode==='transition')transition(t);else if(mode==='sponsors')sponsorFrame(t);else if(mode==='standby')standby(t);else opening(t);
}
const ready=(async()=>{
 await Promise.all(Object.entries(sourceImages).map(async([k,src])=>pics[k]=await loadImage(src)));
 await Promise.all(emblemParts.map(async(p)=>p.bitmap=await loadImage(p.image)));
 for(const id of ['zh','en']){
  const s=document.createElement('canvas');s.width=pics[id].width;s.height=pics[id].height;const c=s.getContext('2d');c.drawImage(pics[id],0,0);c.globalCompositeOperation='source-in';c.fillStyle='#090a0c';c.fillRect(0,0,s.width,s.height);pics[id+'Black']=s;
 }
 render('opening',0);
})();
window.film={ready,render,runtime};

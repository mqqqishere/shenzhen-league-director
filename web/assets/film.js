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
const runtime={opening:8200,standby:6000*partners.length,transition:3400,sponsors:7000*partners.length,hud:6000*partners.length,handoff:29600};
const stingerCut=2200, openingEnd=runtime.opening+runtime.transition;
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
// A pair of oversized ribbon turns carries the two colours all the way
// to the edges. Each turn matches the 45-degree axis of the original S.
function szCorner(t,reverse){
 ctx.save();
 if(reverse){ctx.translate(W,H);ctx.rotate(Math.PI)}
 const start=reverse?395:120;
 const settle=1-Math.pow(1-sat((t-start)/710),3);
 const travel=(1-settle)*500+ramp(t,2660,3080)*610;
 ctx.translate(-travel,-travel);
 const hue=reverse?szRed:szBlue;
 const turn=new Path2D('M-85 825 L502 238 Q591 149 502 60 L340 -102');
 ctx.strokeStyle='#e8e9ed';ctx.lineWidth=2;
 for(let i=0;i<3;i++){
  ctx.save();ctx.translate(-226-i*23,0);ctx.stroke(turn);ctx.restore();
 }
 ctx.save();ctx.translate(-351,0);ctx.strokeStyle=hue;ctx.lineWidth=96;ctx.stroke(turn);ctx.restore();
 ctx.save();ctx.translate(-429,0);ctx.strokeStyle='#090910';ctx.lineWidth=9;ctx.stroke(turn);ctx.restore();
 // Hairline echo and a short moving colour registration on the outer rail.
 ctx.save();ctx.translate(-226,0);
 ctx.setLineDash([124,1600]);ctx.lineDashOffset=-mix(120,1040,ramp(t,start,2770));
 ctx.strokeStyle=hue;ctx.lineWidth=4;ctx.stroke(turn);ctx.restore();
 ctx.restore();
}
function szBand(lo,hi,color){
 if(hi<=lo)return;
 poly([[lo,0],[hi,0],[hi-H,H],[lo-H,H]],color);
}
function szWindow(lo,hi){
 ctx.beginPath();ctx.moveTo(lo,0);ctx.lineTo(hi,0);
 ctx.lineTo(hi-H,H);ctx.lineTo(lo-H,H);ctx.closePath();ctx.clip();
}
const zInk=new Path2D('M49 141 V69 Q49 49 69 49 H381 Q401 49 401 69 V103 L178 325 H401 V381 Q401 401 381 401 H69 Q49 401 49 381 V347 L272 125 H49 Z');
const szPaper='#fcfcfa',szBlue='#1226ff',szRed='#ff101b';
let ribbons;
function ribbonSurface(width){
 const tile=document.createElement('canvas');tile.width=tile.height=width;
 return tile;
}
function printPiece(c,i){
 const p=emblemParts[i];
 c.drawImage(p.bitmap,p.x,p.y,p.w,p.h);
}
function szTitle(t){
 for(const [id,y,w,delay] of [['zh',705,398,0],['en',820,391,40]]){
  const f=ramp(t,172+delay,355+delay)-ramp(t,675+delay,842+delay);
  if(f<=0)continue;
  const h=w*pics[id].height/pics[id].width;
  ctx.save();ctx.beginPath();ctx.rect(960-w/2-1,y-1,w+2,h+2);ctx.clip();
  ctx.drawImage(pics[id+'Black'],960-w/2,y+(1-f)*(h+3),w,h);
  ctx.restore();
 }
}

function szSeam(shift){
 const x=960+shift;
 ctx.moveTo(x+340,-1);ctx.lineTo(x+29,310);ctx.lineTo(x+29,511);
 ctx.lineTo(x-29,569);ctx.lineTo(x-29,770);ctx.lineTo(x-340,1081);
}
function szPanel(side,offset,color){
 const x=side<0?-10:W+10;
 ctx.beginPath();szSeam(side*offset);
 ctx.lineTo(x,H+1);ctx.lineTo(x,-1);ctx.closePath();
 if(color){ctx.fillStyle=color;ctx.fill()}else ctx.clip();
}

// Cache the two poses. Turn only the printed S in the second pose, while
// the ink is fully erased. The visible shapes never spin through an angle.
function prepareRibbons(){
 function print(ids,angle=0,bridge=false){
  const page=ribbonSurface(768),c=page.getContext('2d');
  c.translate(384,384);c.scale(1.5,1.5);
  if(angle)c.rotate(angle);
  c.translate(-225,-225);
  if(bridge){c.fillStyle='#040406';c.fill(zInk)}
  for(const i of ids)printPiece(c,i);
  return page;
 }
 function solid(page,color){
  const copy=ribbonSurface(page.width),c=copy.getContext('2d');
  c.drawImage(page,0,0);c.globalCompositeOperation='source-in';
  c.fillStyle=color;c.fillRect(0,0,copy.width,copy.height);
  return copy;
 }
 const crest=print([0,1,2,3,4,5,6,7,8]);
 const s=print([0,5,4,3,6],Math.PI/4),z=print([1,7],0,true);
 return {crest,s,z,blue:solid(s,szBlue),red:solid(z,szRed),
         left:solid(crest,szBlue),right:solid(crest,szRed)};
}
// Both sides share one stepped cutting edge and one set of timing curves.
// In cursor space x always grows outwards. Counter-mirror the ink only.
const szEdge=[[-266,0],[-168,0],[-158,24],[-134,24],[-121,12],[-103,12],
 [-94,-21],[-31,-21],[-22,28],[-10,28],[0,11],[24,11],[34,-17],[99,-17],
 [110,16],[142,16],[155,0],[266,0]];
const szRails=[[-155,24,102,6],[-142,24,56,2],[-18,28,148,4],
 [0,11,73,2],[115,16,119,6],[127,16,55,2]];
function szCursor(side,x,gap,zoom,energy,strength,split,shear=0){
 const left=side<0,color=left?szBlue:szRed;
 const face=split?(left?ribbons.s:ribbons.z):ribbons.crest;
 const tint=split?(left?ribbons.blue:ribbons.red):(left?ribbons.left:ribbons.right);
 const nose=ramp(x,0,76), depth=nose*(.67+.66*energy);
 ctx.save();ctx.scale(side,1);
 ctx.beginPath();ctx.rect(0,-380,850,760);ctx.clip();
 function stamp(offset,image,slip=0){
  ctx.save();ctx.beginPath();ctx.moveTo(-4,-300);
  for(const [y,dx] of szEdge)ctx.lineTo(x+offset+dx*depth,y);
  ctx.lineTo(-4,300);ctx.closePath();ctx.clip();
  ctx.translate(gap,0);ctx.scale(side*zoom,zoom);
  ctx.drawImage(image,-256,-256,512,512);
  if(Math.abs(slip)>.05){
   // A few narrow cuts lag the main strokes, then catch them on the rebound.
   // Their edges stay sharp even in a still frame or an OBS slow replay.
   for(const [y,h,d] of [[-136,13,1],[5,6,-.76],[130,20,.8]]){
    const dx=d*slip*side;
    ctx.save();ctx.beginPath();ctx.rect(-246,y,492,h);ctx.clip();
    rect(-246,y-1,492,h+2,szPaper);
    ctx.drawImage(tint,dx*1.32-256,-256,512,512);
    ctx.drawImage(image,dx-256,-256,512,512);
    ctx.restore();
   }
  }
  ctx.restore();
 }
 stamp((12+7*energy)*nose,tint);
 stamp(-(10+9*energy)*nose,face,shear);
 // Short, hard-edged extensions of the three strokes are longest at speed.
 if(strength>0){
  ctx.globalAlpha=strength;
  for(const [y,dx,len,h] of szRails){
   const a=x+dx*depth+10*nose;
   const b=a+len*(.48+.73*energy)*strength;
   const tail=Math.max(0,a-15-61*energy);
   poly([[tail,y],[b,y],[b-h,y+h],[tail-h,y+h]],color);
   if(h>=4){
    rect(b+9,y,6,6,ink);
    rect(b+24,y,len*.2*energy,2,color);
   }
  }
  if(nose>0){
   ctx.beginPath();
   for(const [y,dx] of szEdge.slice(1,-1))ctx.lineTo(x+dx*depth-(9+9*energy)*nose,y);
   ctx.lineWidth=2.4;ctx.strokeStyle=szPaper;ctx.stroke();
  }
  for(const sy of [-1,1]){
   const y=sy*189;
   rect(x-1,y-10,2,20,color);rect(x-8,y-1,16,2,color);
   rect(x-34,y-1,16,2,color);
  }
 }
 ctx.restore();
}
const szBreak=1410,szOpen=2240;
function szScan(t,travel){
 const lift=ramp(t,723,995);
 const cy=430+110*lift;
 const k=1.46;
 ctx.save();ctx.translate(960,cy);
 if(t<840){
  const size=1.06+.18*(1-ramp(t,0,455))-.068*ramp(t,642,800)+.22*ramp(t,800,997);
  ctx.scale(size,size);
  ctx.drawImage(ribbons.crest,-256,-256,512,512);
 }else if(t<szBreak){
  // Pull in, resist, then collapse the last shared stroke into the seam.
  const p=sat((t-840)/(szBreak-840));
  const progress=.16*p+.42*ramp(p,0,.46)+.42*ramp(p,.58,1);
  const size=.992+.22*ramp(t,800,997)-.14*ramp(p,.48,.92);
  const energy=.3+.55*Math.pow(Math.sin(p*Math.PI*1.15),2)+.64*ramp(p,.65,1);
  ctx.scale(k,k);
  for(const side of [-1,1])szCursor(side,243*(1-progress),0,size/k,energy,ramp(p,0,.16),false);
 }else{
  const p=sat((t-szBreak)/(szOpen-szBreak));
  // Push off fast, keep the type readable through the slower middle beat,
  // and accelerate the tips of the strokes into the live reveal.
  const write=.22*p+.53*(1-Math.pow(1-p,6))+.25*ramp(p,.28,.73);
  const energy=.25+.78*(1-ramp(p,.02,.42))+.64*ramp(p,.47,.71);
  const surge=ramp(p,0,.29)-ramp(p,.29,.65);
  const gap=181+55*surge+58*Math.pow(p,2.5)+travel/k;
  const zoom=1+.079*surge;
  const slip=-38*(ramp(p,.05,.21)-ramp(p,.21,.39))+26*(ramp(p,.47,.57)-ramp(p,.57,.7));
  ctx.scale(k,k);
  for(const side of [-1,1]){
   if(p<1)szCursor(side,464*write,gap,zoom,energy,1-ramp(p,.70,1),true,slip);
   else ctx.drawImage(side<0?ribbons.s:ribbons.z,side*gap-256,-256,512,512);
  }
 }
 ctx.restore();
 szTitle(t);
}

function transition(t){
 if(t<=0||t>=runtime.transition)return;
 const mid=(W+H)*.5,enter=ramp(t,0,365);
 const edge=1670*enter,rim=165*ramp(t,0,90)*(1-ramp(t,330,455));
 const u=sat((t-szOpen)/1110);
 const travel=211*u+98*ramp(u,0,.21)+1150*ramp(u,.27,1);
 ctx.save();
 if(!travel){
  szBand(mid-edge-rim,mid+edge+rim,ink);
  szBand(mid-edge-rim*.87,mid,szBlue);szBand(mid,mid+edge+rim*.87,szRed);
  szWindow(mid-edge,mid+edge);
  rect(0,0,W,H,szPaper);
  szCorner(t,false);szCorner(t,true);
 }else{
  const lip=Math.min(118,travel*.31);
  for(const side of [-1,1]){
   szPanel(side,travel-lip,ink);
   szPanel(side,travel-lip*.85,side<0?szBlue:szRed);
   szPanel(side,travel,szPaper);
   ctx.save();szPanel(side,travel);ctx.translate(side*travel,0);
   szCorner(t,side>0);ctx.restore();
  }
 }
 szScan(t,travel);
 ctx.restore();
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
 if(sinceWipe<stingerCut)opening(runtime.opening);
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
 ribbons=prepareRibbons();
 for(const id of ['zh','en']){
  const s=document.createElement('canvas');s.width=pics[id].width;s.height=pics[id].height;const c=s.getContext('2d');c.drawImage(pics[id],0,0);c.globalCompositeOperation='source-in';c.fillStyle='#090a0c';c.fillRect(0,0,s.width,s.height);pics[id+'Black']=s;
 }
 render('opening',0);
})();
window.film={ready,render,runtime};

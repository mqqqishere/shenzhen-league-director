// The local process decodes the sender using upstream receiver/game_state.py.
const hudCanvas=document.getElementById('scoreboard'),hudCtx=hudCanvas.getContext('2d');
const practiceRoster=['FALCON','MICA','KYRO','LUX','NOVA','TIDE','ALTO','RUNE','LIN','SORA'].map((name,i)=>({
 slot:i+1,name,agent:['Jett','Omen','Sova','Killjoy','Skye'][i%5],side:i<5?'attack':'defense',
 kills:8+i,deaths:6+i%3,assists:2+i%5,credits:3200+i*100,alive:i!==3,weapon:'Vandal',armor:'Heavy Shields',ult_current:i%6,ult_max:8,ult_ready:i===1
}));
const iconCache=new Map();let hudDirty=true,lastHUD='',lastSkin='';
function skinImage(rel){
 if(!iconCache.has(rel)){
   const im=new Image();iconCache.set(rel,im);im.onload=()=>hudDirty=true;
   im.src='/skin/'+rel.split('/').map(encodeURIComponent).join('/')+'?set='+encodeURIComponent(lastSkin);
 }
 const im=iconCache.get(rel);return im.complete&&im.naturalWidth?im:null
}
function drawHUD(state,visible,practice,layout=state.hudLayout||'league'){
 const players=practice&&state.hud!=='live'?practiceRoster:state.players;
 const skin=state.skin||'';
 if(skin!==lastSkin){iconCache.clear();hudDirty=true;lastSkin=skin}
 const at=state.gameAt??Math.floor(state.now/60000)*60000;
 const sig=[visible,state.enabled,state.last,state.hud,state.roundScore,practice,layout,state.map,skin,planKey,at].join('|');
 if(lastHUD===sig&&!hudDirty)return;
 lastHUD=sig;hudDirty=false;
 const c=hudCtx;c.setTransform(hudCanvas.width/1920,0,0,hudCanvas.height/1080,0,0);c.clearRect(0,0,1920,1080);
 if(!visible||!state.enabled)return;
 function text(str,x,y,sz,color,align='left',weight=600,max){
   c.fillStyle=color;c.textAlign=align;c.font=weight+' '+sz+'px "Microsoft YaHei UI",Arial,sans-serif';
   c.fillText(String(str??'—'),x,y,max||280)
 }
 const match=planKey&&plan.matches[matchForGame(plan,at)];
 if(layout==='original'){
   if(match)topScore(c,match,state.roundScore,practice && state.hud!=='live');
   for(const player of players)originalCard(c,player,state.spike);
   return;
 }
 if(match){
   for(const [side,teamIndex] of [['a',match.a],['b',match.b]]){
     const team=plan.teams[teamIndex],right=side==='b',x=right?1586:22,accent=right?'#ff6975':'#8595ff';
     c.save();c.translate(x,503);
     c.fillStyle='rgba(17,20,29,.94)';c.fillRect(0,0,312,53);
     c.fillStyle=accent;c.fillRect(right?308:0,0,4,53);
     const emblemX=right?283:29;
     if(team.logo){c.fillStyle='#969dad';c.fillRect(emblemX-21,5,42,42)}
     badge(team,emblemX,26,.245,accent,c);
     const align=right?'right':'left',tx=right?254:58;
     text(team.name,tx,team.en?25:34,21,'#fafbff',align,700,243);
     if(team.en)text(team.en,tx,43,13,'#b9c0d0',align,550,243);
     c.restore()
   }
 }
 for(const p of players){
   const right=p.slot>5,attacking=p.side==='attack'||(!p.side&&!right),baseX=right?1586:22,y=563+((p.slot-1)%5)*88;
   const accent=attacking?'#ff6e79':'#74adff',caseName=(attacking?'atk':'def')+'_'+(right?'r':'l'),alive=p.alive!==false;
   c.save();c.translate(baseX,y);c.globalAlpha=alive?1:.83;
   const bg=skin?skinImage('backdrop/'+caseName+'.png'):null;
   if(bg){c.drawImage(bg,0,0,312,80);c.fillStyle='rgba(9,12,19,.44)';c.fillRect(0,0,312,80)}
   else{c.fillStyle=alive?'rgba(18,22,32,.92)':'rgba(34,35,40,.92)';c.fillRect(0,0,312,80)}
   c.fillStyle=alive?accent:'#90929a';c.fillRect(right?308:0,0,4,80);
   const ax=right?254:8,agent=String(p.agent||''),avatar=skin&&agent?skinImage('icon/'+agent+'_icon.png'):null;
   if(avatar){c.drawImage(avatar,ax,7,49,49)}
   else{text(String(p.slot).padStart(2,'0'),ax+25,39,26,alive?accent:'#b0b4bf','center',750)}
   const x=right?249:62,align=right?'right':'left';
   text(p.name||agent||'—',x,23,20,'#f0f1f6',align,700,181);
   text([agent,alive?p.weapon:'已阵亡'].filter(Boolean).join(' · '),x,45,14,'#d5dae6',align,550,185);
   const ult=p.ult_ready?'终极就绪':p.ult_max!=null?'终极 '+(p.ult_current??'—')+'/'+p.ult_max:'';
   text([state.hud==='live'&&alive&&attacking&&p.agent&&p.agent===state.spike?'携包':'',ult].filter(Boolean).join(' '),right?8:304,23,12,'#d7dfef',right?'left':'right',550,67);
   c.fillStyle='rgba(0,0,0,.36)';c.fillRect(4,55,304,25);
   text([p.kills,p.deaths,p.assists].map(v=>v??'—').join(' / '),right?301:11,73,15,'#fff',right?'right':'left');
   text('¤ '+(p.credits??'—'),right?11:301,73,15,'#d5dbea',right?'left':'right');
   if(alive&&p.armor)text(String(p.armor),156,73,12,'#bbc4d8','center',500,100);
   c.restore()
 }
}

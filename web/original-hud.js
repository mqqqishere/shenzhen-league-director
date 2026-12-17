// Browser rendering of the player-card design in Mushao1010/valorant-hud v1.2.0 (GPL-3.0).
// Source rectangles use the author's 340 × 90 coordinate system before mirroring.
const originalImages = new Map();
const armorAliases = {Heavy:'Heavy_Armor','Heavy Shields':'Heavy_Armor',Light:'Light_Armor','Light Shields':'Light_Armor'};
function originalImage(path) {
  if (!originalFiles.has(path)) return null;
  if (!originalImages.has(path)) {
    const image = new Image();
    originalImages.set(path, image);
    image.onload = () => { hudDirty = true; };
    image.src = '/original/' + path;
  }
  const image = originalImages.get(path);
  return image.complete && image.naturalWidth ? image : null;
}
function originalCard(c, player, spike) {
  const right = player.slot > 5, dead = player.alive === false;
  const side = player.side === 'attack' ? 'atk' : player.side === 'defense' ? 'def' : right ? 'def' : 'atk';
  const bgName = dead ? (side === 'atk' ? 'atkdie_l' : 'defdie_r') : side + (right ? '_r' : '_l');
  const scale = 1.15;
  c.save();
  c.translate(right ? 1920-16-340*scale : 16, 1080-24-5*90*scale-4*6+((player.slot-1)%5)*(90*scale+6));
  c.scale(scale,scale);
  c.beginPath(); c.rect(0,0,340,90); c.clip();
  if (dead) c.filter = 'grayscale(1)';
  function element(path, x, y, w, h, flip = false, stretch = false) {
    const image = originalImage(path);
    if (!image) return;
    const fit = Math.min(w / image.width, h / image.height);
    const width = stretch ? w : fit * image.width, height = stretch ? h : fit * image.height;
    const left = (right ? 340-x-w : x) + (w-width)/2;
    c.save(); c.translate(left + (flip ? width : 0), y+(h-height)/2);
    if (flip) c.scale(-1,1);
    c.drawImage(image,0,0,width,height); c.restore();
  }
  function label(value,x,y,w,h,align='center') {
    const left = right ? 340-x-w : x;
    c.save(); c.beginPath(); c.rect(left,y,w,h); c.clip();
    c.fillStyle='#fff'; c.font='600 16px "方正兰亭中粗黑_GBK","Microsoft YaHei UI",sans-serif';
    c.textAlign=align; c.textBaseline='middle';
    c.fillText(String(value??''),left+(align==='center'?w/2:align==='right'?w:0),y+h/2,w); c.restore();
  }
  element('backdrop/'+bgName+'.png',0,0,dead?159:340,90,dead&&(right===(side==='atk')),true);
  if(player.agent) element('icon/'+player.agent+'_icon.png',0,0,61,61,right);
  label(player.name||player.agent,45,62,131,31,right?'right':'left');
  const level = Math.max(0,Math.min(player.ult_current,player.ult_max-1));
  const orb = player.ult_ready ? 'ult_ready' : player.ult_current!=null&&player.ult_max ? player.ult_max+'_'+level+(level?'_'+side:'') : '';
  if(orb){
    element('other/'+orb+'.png',-5,44,50,50);
    if(originalUlts[player.agent]) element(originalUlts[player.agent],8,57,25,25);
  }
  if(!dead){
    if(player.weapon) element('weapon/'+player.weapon+'_icon.png',110,20,141,40,!right);
    if(player.armor) element('armor/'+(armorAliases[player.armor]||player.armor)+'.png',280,22,35,35);
    if(side==='atk'&&spike&&player.agent===spike) element('other/Spike.png',314,63,26,26);
  }
  const kda=[player.kills,player.deaths,player.assists].map(n=>n??'–').join('/');
  const credits=player.credits==null?'–':Number(player.credits).toLocaleString('en-US');
  if(dead){label(kda,80,13,64,34);label(credits,80,33,64,34);}
  else {label(kda,252,62,61,31);label(credits,180,62,61,31);}
  c.restore();
}
function topScore(c, match, liveScore, practice) {
  const example = !liveScore && practice && plan.demo;
  const scores = liveScore || (example ? [8,6] : null);
  // 1920 × 1080 spectator feed. The native digits sit at x ≈ 824 and 1096.
  // Mirror the plates and leave a clear window for the native timer and spike.
  const top=18, height=58, outer=755, inner=scores?882:795, division=scores?820:795;
  c.save();
  c.textBaseline='middle';c.textAlign='center';
  for(const [i,side] of ['a','b'].entries()){
    const team=plan.teams[match[side]], right=i===1;
    const x=pos=>right?1920-pos:pos;
    const accent=right?'#ff6978':'#9caeff';
    c.save();
    c.beginPath();
    c.moveTo(x(outer+7),top);c.lineTo(x(inner-11),top);
    c.lineTo(x(inner),top+height/2);c.lineTo(x(inner-11),top+height);
    c.lineTo(x(outer+7),top+height);c.lineTo(x(outer),top+height-9);
    c.lineTo(x(outer),top+9);c.closePath();c.clip();
    const left=x(right?inner:outer);
    c.fillStyle='#171b25';c.fillRect(left,top,inner-outer,height);
    c.fillStyle=right?'#86303f':'#3b477f';
    c.fillRect(x(right?inner:division),top,inner-division,height);
    c.fillStyle=accent;c.fillRect(x(division),top+3,1,height-6);
    const crestX=x((outer+division)/2), crestY=top+18;
    if(team.logo){
      c.fillStyle='#e8eaf0';c.beginPath();c.roundRect(crestX-11,crestY-11,22,22,3);c.fill();
    }
    badge(team,crestX,crestY,.14,accent,c);
    c.font='600 15px "Microsoft YaHei UI",sans-serif';
    let name=team.name;
    if(c.measureText(name).width>61){
      const shortName=(team.en||'').trim();
      if(shortName&&c.measureText(shortName).width<=61)name=shortName;
      else{
        const letters=Array.from(name);
        while(letters.length&&c.measureText(letters.join('')+'…').width>61)letters.pop();
        name=letters.join('')+'…';
      }
    }
    c.fillStyle='#f4f5f8';c.fillText(name,crestX,top+43,scores?61:36);
    if(scores){
      c.font='700 34px "Segoe UI",sans-serif';
      c.fillText(String(scores[i]),x(847),top+height/2+1,47);
    }
    c.restore();
  }
  if(example){
    // Practice only. Keep the notice under the left team, outside the native clock.
    c.fillStyle='#1b2030';c.fillRect(outer+7,top+height+2,67,17);
    c.fillStyle='#e0e7fa';c.font='12px "Microsoft YaHei UI",sans-serif';c.fillText('演示比分',outer+40,top+height+11);
  }
  c.restore();
}

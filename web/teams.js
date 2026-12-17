const marks=[
 ['M-85 -34 L-18 -31 L-38 -58 L47 -31 L83 -41 L66 -6 L43 1 L21 38 L-10 55 L9 17 L-37 32 L-9 2 Z','M16 -21 L48 -16 L34 -7 Z'],
 ['M-89 25 L-52 -10 Q-8 -62 34 -47 Q66 -41 75 -6 Q54 -25 31 -13 Q14 -5 -8 15 L-42 43 Z M-52 49 Q-23 41 4 17 Q36 -11 58 -1 Q71 5 81 23 Q60 12 40 25 L10 49 Z',''],
 ['M-72 -43 L-15 -43 L-36 -4 L3 -23 L32 -50 L78 -50 L42 -8 L9 3 L-18 47 L-64 47 L-43 10 L-80 25 Z','M20 11 L61 -10 L30 33 L-1 51 Z'],
 ['M-20 -52 L25 -52 L61 -15 L53 23 L16 52 L-27 48 L-58 15 L-55 -19 Z M-12 -23 L-28 -7 L-24 14 L-4 25 L16 16 L23 -4 L9 -21 Z','M-91 37 L54 -31 L86 -40 L77 -23 L-64 44 Z']
];
function matchForGame(schedule,at){
 if(Number.isInteger(schedule.activeMatch)&&schedule.matches[schedule.activeMatch])return schedule.activeMatch;
 const ordered=schedule.matches.map((m,i)=>({i,t:Date.parse(m.time+':00+08:00')})).sort((a,b)=>a.t-b.t);
 return (ordered.filter(m=>m.t<=at).at(-1)||ordered[0]).i;
}
function crestPreview(team,color){
 if(team.logo)return team.logo;
 const [outline,detail]=marks[team.mark%marks.length];
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -75 200 150"><path fill="'+color+'" fill-rule="evenodd" d="'+outline+'"/><path fill="'+(team.mark===0?'#15161d':'#f1f3fb')+'" d="'+detail+'"/></svg>';
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}

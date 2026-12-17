// Three.js camera, meshes and transforms, projected onto the broadcast canvas.
// Projecting flat-shaded faces also keeps headless exports deterministic.
const camera=new THREE.PerspectiveCamera(36,1920/1080,1,5000);
camera.position.set(0,0,1650);camera.updateMatrixWorld();
const crystal=new THREE.OctahedronGeometry(1,0), normalLight=new THREE.Vector3(-.4,.7,.6).normalize();
const splinters=Array.from({length:22},(_,i)=>{
 const mesh=new THREE.Mesh(crystal);
 return {mesh,angle:i*2.399963,offset:(i%6)*87,length:15+((i*19)%49),rgb:i%5===0?[207,214,242]:i%2?[255,32,53]:[68,81,255]};
});
function shards(t){
 if(t<1220||t>4270)return;
 const faces=[],positions=crystal.attributes.position;
 for(const [i,s] of splinters.entries()){
   const u=sat((t-1220-s.offset)/2400);if(u<=0||u>=1)continue;
   const life=Math.sin(Math.PI*u),expansion=Math.sin(Math.PI*u*.97),a=s.angle+u*.49;
   const radius=170+expansion*(255+(i%4)*39);
   s.mesh.position.set(125+150*u+Math.cos(a)*radius,55+Math.sin(a)*radius*.6+life*52,(100+i%4*32)*life);
   s.mesh.rotation.set(a+u*3,i*.78-u*4.1,a+.5+u*.91);
   const k=life*s.length;s.mesh.scale.set(k*1.05,k*.24,k*.31);s.mesh.updateMatrixWorld();
   for(let j=0;j<positions.count;j+=3){
     const verts=[0,1,2].map(q=>new THREE.Vector3().fromBufferAttribute(positions,j+q).applyMatrix4(s.mesh.matrixWorld));
     const n=verts[1].clone().sub(verts[0]).cross(verts[2].clone().sub(verts[0])).normalize();
     if(n.z<0)continue;
     const z=verts.reduce((m,v)=>m+v.z,0)/3,brightness=.45+.58*Math.max(0,n.dot(normalLight));
     const screen=verts.map(v=>{v.project(camera);return [(v.x+1)*960,(1-v.y)*540]});
     const color=s.rgb.map(c=>Math.min(255,Math.round(c*brightness)));
     faces.push({screen,z,color:'rgb('+color.join(',')+')',alpha:Math.min(1,life*2.4)})
   }
 }
 ctx.save();faces.sort((a,b)=>a.z-b.z);for(const f of faces){ctx.globalAlpha=f.alpha;poly(f.screen,f.color,'rgba(225,232,255,.36)',.8)}ctx.restore();
}

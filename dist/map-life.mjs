import * as THREE from './vendor/three.module.js';

// Smoke, dust and birds for the 3D map: two draw calls, whatever is going on.
const PUFFS=72,BIRDS=5,SMOKE_EVERY=.85,FLIGHT=26,GAP=14;
const place=new THREE.Object3D(),tint=new THREE.Color();
const hidden=()=>{place.position.set(0,-50,0);place.rotation.set(0,0,0);place.scale.setScalar(.0001);place.updateMatrix();return place.matrix;};

export function createMapLife(){
  const group=new THREE.Group();group.name='map-life';
  const puffs=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.1,0),new THREE.MeshStandardMaterial({transparent:true,opacity:.72,roughness:1,flatShading:true,depthWrite:false}),PUFFS);
  const wing=new THREE.BufferGeometry();
  // Two triangles that meet at the body. Raising the tips by height makes the wingbeat.
  wing.setAttribute('position',new THREE.Float32BufferAttribute([0,0,.07,0,0,-.07,.26,1,-.05, 0,0,-.07,0,0,.07,-.26,1,-.05],3));wing.computeVertexNormals();
  const birds=new THREE.InstancedMesh(wing,new THREE.MeshBasicMaterial({color:0x4b5a55,side:THREE.DoubleSide}),BIRDS);
  for(const mesh of [puffs,birds]){mesh.frustumCulled=false;mesh.raycast=()=>{};group.add(mesh);}
  for(let i=0;i<PUFFS;i++){puffs.setMatrixAt(i,hidden());puffs.setColorAt(i,tint.set(0xffffff));}
  for(let i=0;i<BIRDS;i++)birds.setMatrixAt(i,hidden());
  const live=new Array(PUFFS).fill(null);let homes=[],turn=0,nextSmoke=0,last=null,reach=8;

  function add(p){for(let i=0;i<PUFFS;i++){const at=(turn+i)%PUFFS;if(!live[at]){live[at]={age:0,...p};turn=at+1;puffs.setColorAt(at,tint.set(p.color));puffs.instanceColor.needsUpdate=true;return;}}}
  /** A low ring of dust, for a footfall or something heavy landing. */
  function dust(x,y,z,{count=4,size=1}={}){
    for(let i=0;i<count;i++){const a=i/count*Math.PI*2+Math.random(),v=(.35+Math.random()*.25)*size;add({x,y:y+.05,z,vx:Math.cos(a)*v,vy:.28*size,vz:Math.sin(a)*v,fall:.5,life:.45+Math.random()*.2,size:.75*size,color:0xe6dbbb});}
  }
  /** Chimneys that smoke: a list of world positions. */
  const setHomes=(list,span)=>{homes=list;reach=span;};
  function update(time){
    const dt=last===null?0:Math.min(.1,time-last);last=time;
    if(homes.length&&time>=nextSmoke){nextSmoke=time+SMOKE_EVERY/Math.min(3,homes.length);const h=homes[Math.floor(Math.random()*homes.length)];add({...h,vx:.05,vy:.26,vz:-.03,fall:0,life:2.3,size:.85,color:0xf4f1e6});}
    let moved=false;
    for(let i=0;i<PUFFS;i++){
      const p=live[i];if(!p)continue;moved=true;p.age+=dt;
      if(p.age>=p.life){live[i]=null;puffs.setMatrixAt(i,hidden());continue;}
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=p.fall*dt;
      const t=p.age/p.life;place.position.set(p.x,p.y,p.z);place.rotation.set(i,p.age,0);place.scale.setScalar(p.size*(.5+t)*Math.sin(Math.PI*Math.min(1,t*.85+.15))+.0001);place.updateMatrix();puffs.setMatrixAt(i,place.matrix);
    }
    if(moved)puffs.instanceMatrix.needsUpdate=true;
    // A small flock crosses, then the sky is empty for a while.
    const cycle=time%(FLIGHT+GAP),pass=Math.floor(time/(FLIGHT+GAP)),across=(cycle/FLIGHT*2-1)*(reach+5),lane=Math.sin(pass*2.4)*reach*.5;
    for(let i=0;i<BIRDS;i++){
      if(cycle>FLIGHT){birds.setMatrixAt(i,hidden());continue;}
      const row=Math.ceil(i/2),side=i%2?1:-1;
      place.position.set(across-row*.42,2.7+Math.sin(time*.9+i)*.06,lane+side*row*.36+across*.25);place.rotation.set(0,Math.PI/2-.245,0);
      place.scale.set(1,Math.sin(time*9+i*1.3)*.16,1);place.updateMatrix();birds.setMatrixAt(i,place.matrix);
    }
    birds.instanceMatrix.needsUpdate=true;
  }
  return {group,update,dust,setHomes,dispose(){puffs.dispose();birds.dispose();},getDiagnostics:()=>({puffs:live.filter(Boolean).length,homes:homes.length})};
}

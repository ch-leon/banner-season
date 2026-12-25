import * as THREE from './vendor/three.module.js';

// Original miniature assets. Every factory owns its geometry and materials;
// assets can be disposed independently of another map or vignette instance.
export const palette = Object.freeze({
  grass:0x8fa866, grassLight:0xa8bb79, grassDark:0x748b51, dirt:0x8b7553,
  earthSide:0x9c8965, water:0x65a6ab, waterLight:0x9bc9c5,
  jade:0x2e7065, jadeLight:0x4e9582, rust:0xa6513d, ochre:0xab8849,
  cream:0xe9dfbf, stone:0xb6b09a, stoneDark:0x888c7a, gold:0xe2bd65,
  wood:0x795b3a, dark:0x35483d, skin:0xd2a77e, steel:0x9aafaa,
  forest:0x3e6850, forestLight:0x648056, ink:0x263a34
});
const colourFor = faction => faction==='you'?palette.jade:faction==='neutral'?palette.ochre:palette.rust;
const hash = (seed,n=0) => {let x=(Number(seed)*1664525+1013904223+n*374761393)|0;x^=x>>>13;return (x>>>0)/4294967295;};
function kit(name){
  const group=new THREE.Group();group.name=name;
  const materials=new Map();
  const mat=(name,color,options={})=>{if(!materials.has(name))materials.set(name,new THREE.MeshStandardMaterial({color,roughness:.94,flatShading:true,...options}));return materials.get(name);};
  const mesh=(geometry,material,x=0,y=0,z=0,parent=group)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;};
  const box=(w,h,d,m,x=0,y=0,z=0,parent=group)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,parent);
  const cylinder=(rt,rb,h,m,x=0,y=0,z=0,segments=6,parent=group)=>mesh(new THREE.CylinderGeometry(rt,rb,h,segments),m,x,y,z,parent);
  return {group,mat,mesh,box,cylinder};
}
// Bake static parts into one draw call per local material, without merging rigs.
function bake(group){
  group.updateMatrixWorld(true);
  const batches=new Map(),oldGeometry=new Set();
  group.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);const batch=batches.get(o.material)||{p:[],n:[],material:o.material};batch.p.push(g.attributes.position.array);batch.n.push(g.attributes.normal.array);batches.set(o.material,batch);oldGeometry.add(o.geometry);g.dispose();});
  group.clear();
  for(const batch of batches.values()){
    const length=batch.p.reduce((n,a)=>n+a.length,0),p=new Float32Array(length),n=new Float32Array(length);let offset=0;
    for(let i=0;i<batch.p.length;i++){p.set(batch.p[i],offset);n.set(batch.n[i],offset);offset+=batch.p[i].length;}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(n,3));g.computeBoundingSphere();
    const mesh=new THREE.Mesh(g,batch.material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  for(const g of oldGeometry)g.dispose();
  return group;
}
function roofGeometry(w,h,d){
  const x=w/2,z=d/2;
  const vertices=[
    -x,0,-z, x,0,-z, 0,h,-z,
    x,0,z, -x,0,z, 0,h,z,
    -x,0,z, -x,0,-z, 0,h,-z, -x,0,z, 0,h,-z, 0,h,z,
    x,0,-z, x,0,z, 0,h,z, x,0,-z, 0,h,z, 0,h,-z,
    -x,0,z, x,0,z, x,0,-z, -x,0,z, x,0,-z, -x,0,-z
  ];
  // Listed clockwise from outside; flip each triangle so the roof faces outward.
  for(let i=0;i<vertices.length;i+=9)for(let j=0;j<3;j++)[vertices[i+j],vertices[i+j+3]]=[vertices[i+j+3],vertices[i+j]];
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();return g;
}
export function makeTile(terrain,{road=false,seed=0}={}){
  const {group,mat,mesh,box}=kit(`tile-${terrain}`);
  const shade=hash(seed),top=new THREE.Color(terrain==='mountain'?palette.stone:terrain==='forest'?palette.grassDark:palette.grass);
  top.multiplyScalar(.94+shade*.12);
  box(.962,.20,.962,mat('earth',palette.earthSide),0,-.12,0);
  if(terrain==='water'){
    box(.965,.075,.965,mat('water',palette.water,{roughness:.32,metalness:.08}),0,-.055,0);
    const ripple=mat('ripple',palette.waterLight,{transparent:true,opacity:.30});
    for(let i=0;i<2;i++){const r=box(.16+hash(seed,i+2)*.20,.003,.012,ripple,(hash(seed,i+4)-.5)*.55,-.015,(i-.5)*.29);r.rotation.y=-.13;}
  }else{
    box(.956,.04,.956,mat('grass',top),0,-.02,0);
    if(road){box(.27,.007,.958,mat('path',0xb8a47a),0,.004,0);box(.958,.006,.22,mat('path',0xb8a47a),0,.004,0);}
    else if(terrain==='plain'&&shade>.55){
      const flower=mat('grass-mark',0xb4c387);
      for(let i=0;i<2;i++)box(.045,.014,.04,flower,(hash(seed,i+5)-.5)*.6,.006,(hash(seed,i+9)-.5)*.6);
    }
  }
  return bake(group);
}
export function makeTree(seed=0){
  const {group,mat,mesh,cylinder}=kit('tree');const n=hash(seed),h=.7+n*.34;
  cylinder(.035,.055,h*.53,mat('trunk',palette.wood),0,h*.265,0,5);
  if(n<.52){
    const green=mat('needles',new THREE.Color(palette.forest).multiplyScalar(.9+n*.3));
    for(let i=0;i<3;i++){const c=mesh(new THREE.ConeGeometry((.31-i*.065)*(h/.85),h*.48,5),green,0,h*(.47+i*.18),0);c.rotation.y=i*.45+seed;}
  }else{
    const green=mat('leaves',new THREE.Color(palette.forestLight).multiplyScalar(.9+n*.15));
    const light=mat('leaf-light',0x829858);
    const crown=mesh(new THREE.IcosahedronGeometry(h*.33,0),green,0,h*.72,0);crown.scale.set(1,1.12,.90);crown.rotation.y=n*2;
    const side=mesh(new THREE.IcosahedronGeometry(h*.23,0),light,h*.18,h*.66,h*.08);side.rotation.z=.4;
  }
  return bake(group);
}
export function makeRocks(seed=0){
  const {group,mat,mesh}=kit('rocks');
  const rock=mat('rock',palette.stoneDark),light=mat('rock-light',palette.stone);
  for(let i=0;i<3;i++){
    const r=.18+hash(seed,i+2)*.18;const m=mesh(new THREE.DodecahedronGeometry(r,0),i===0?light:rock,(i-1)*.19,r*.68,(hash(seed,i+4)-.5)*.20);m.scale.set(.85,.8+hash(seed,i+8)*.70,1);m.rotation.set(.1,hash(seed,i+10)*3,.15);
  }
  return bake(group);
}
export function makeBuilding(kind='market',{faction='you'}={}){
  const {group,mat,mesh,box,cylinder}=kit(`building-${kind}`);
  const wood=mat('wood',palette.wood),cream=mat('cream',palette.cream),accent=mat('accent',colourFor(faction)),gold=mat('gold',palette.gold),stone=mat('stone',palette.stone);
  if(kind==='market'){
    box(.76,.12,.5,wood,0,.18,0);
    for(const x of [-.34,.34])for(const z of [-.21,.21])box(.035,.62,.035,wood,x,.31,z);
    mesh(roofGeometry(.86,.18,.65),accent,0,.62,0);
    for(let i=0;i<3;i++){box(.19,.1,.22,cream,-.24+i*.24,.29,.05);mesh(new THREE.IcosahedronGeometry(.065,0),i===1?accent:gold,-.24+i*.24,.39,.05);}
  }else if(kind==='granary'){
    for(const x of [-.22,.22]){cylinder(.18,.21,.62,cream,x,.38,0,8);mesh(new THREE.ConeGeometry(.26,.25,8),gold,x,.81,0);for(const y of [.2,.55])cylinder(.215,.215,.035,wood,x,y,0,8);}
    box(.8,.1,.55,stone,0,.05,0);box(.21,.2,.2,gold,0,.15,.31);
  }else if(kind==='infirmary'){
    box(.72,.49,.56,cream,0,.245,0);mesh(roofGeometry(.84,.27,.67),accent,0,.49,0);
    box(.16,.27,.02,wood,-.17,.135,.29);box(.23,.07,.03,accent,.18,.33,.30);box(.07,.23,.03,accent,.18,.33,.30);
  }else if(kind==='watchpost'){
    for(const x of [-.22,.22])for(const z of [-.22,.22])box(.065,.9,.065,wood,x,.45,z);
    box(.65,.08,.65,stone,0,.76,0);for(const x of [-.3,.3])box(.05,.23,.65,cream,x,.92,0);
    box(.65,.23,.05,cream,0,.92,-.3);mesh(roofGeometry(.8,.22,.8),accent,0,1.06,0);
    for(let i=0;i<5;i++)box(.27,.025,.035,wood,0,.15+i*.12,.25);
  }else if(kind==='house'){
    box(.62,.06,.56,stone,0,.03,0);box(.5,.32,.42,cream,0,.2,0);mesh(roofGeometry(.68,.28,.6),accent,0,.35,0);
    box(.13,.22,.02,wood,-.1,.17,.215);box(.11,.1,.02,gold,.12,.23,.215);box(.08,.2,.08,stone,.17,.56,-.08);
  }else if(kind==='field'){
    box(.84,.05,.84,mat('soil',palette.dirt),0,.025,0);
    const rice=mat('rice',0xb9c15c),ripe=mat('ripe',0xd9c566);
    for(let r=0;r<4;r++)for(let c=0;c<5;c++)mesh(new THREE.ConeGeometry(.065,.2,4),(r+c)%3?rice:ripe,-.32+c*.16,.14,-.3+r*.2);
  }else if(kind==='garden'){
    box(.84,.04,.84,mat('lawn',palette.grassLight),0,.02,0);box(.16,.015,.84,mat('path',0xd8c9a0),0,.045,0);
    const leaf=mat('leaf',palette.forestLight),blossom=mat('blossom',0xe3a7a1);
    for(const [x,z]of[[-.26,-.24],[.26,.22]]){cylinder(.03,.04,.24,wood,x,.14,z,5);mesh(new THREE.IcosahedronGeometry(.19,0),blossom,x,.36,z);}
    for(const [x,z]of[[.26,-.24],[-.26,.22]]){mesh(new THREE.IcosahedronGeometry(.12,0),leaf,x,.1,z);mesh(new THREE.IcosahedronGeometry(.05,0),gold,x+.05,.2,z+.04);}
  }else if(kind==='workshop'){
    box(.76,.06,.6,stone,0,.03,0);box(.44,.36,.46,wood,-.12,.23,0);mesh(roofGeometry(.58,.22,.6),stone,-.12,.41,0);
    box(.13,.5,.13,stone,-.27,.36,-.1);box(.12,.2,.02,cream,-.12,.17,.235);
    for(let i=0;i<3;i++){const log=cylinder(.055,.055,.4,mat('log',0xa9824f),.26,.1+(i===2?.095:0),i===2?0:-.06+i*.12,6);log.rotation.x=Math.PI/2;}
  }else if(kind==='hall'){
    box(.86,.1,.8,stone,0,.05,0);box(.66,.34,.56,cream,0,.27,0);mesh(roofGeometry(.9,.2,.8),accent,0,.44,0);
    box(.4,.22,.34,cream,0,.7,0);mesh(roofGeometry(.6,.24,.54),accent,0,.8,0);
    box(.18,.26,.02,wood,0,.23,.29);for(const x of[-.24,.24])box(.1,.12,.02,gold,x,.28,.285);
    cylinder(.012,.012,.5,wood,.36,.6,.32,5);box(.02,.2,.16,accent,.36,.73,.23);
  }else if(kind==='construction'){
    box(.8,.08,.65,stone,0,.04,0);for(const x of [-.33,.33])for(const z of [-.25,.25])box(.045,.8,.045,wood,x,.4,z);
    for(const y of [.3,.65]){box(.78,.04,.07,wood,0,y,.25);box(.78,.04,.07,wood,0,y,-.25);}
    box(.8,.04,.38,wood,0,.61,0);box(.23,.17,.2,cream,.14,.12,.36);
  }else if(kind==='training'){
    box(.8,.06,.6,stone,0,.03,0);box(.055,.8,.055,wood,0,.4,0);box(.55,.05,.06,wood,0,.57,0);
    cylinder(.15,.18,.32,cream,0,.48,0,6);mesh(new THREE.IcosahedronGeometry(.12,0),gold,0,.77,0);
    box(.035,.58,.035,stone,.3,.31,.12).rotation.z=-.25;
  }
  return bake(group);
}
export function makeTown({faction='you',kind='town',buildings=[],specialty='',project=false}={}){
  const k=kit(`town-${faction}`),{group,mat,mesh,box,cylinder}=k;
  const accent=mat('faction',colourFor(faction)),wall=mat('plaster',palette.cream),stone=mat('stone',palette.stone),dark=mat('doors',palette.ink),wood=mat('timber',palette.wood),gold=mat('gold',palette.gold);
  group.userData.faction=faction;group.userData.factionMaterials=[accent];
  cylinder(.57,.62,.07,mat('foundation',0xb8ac87),0,.025,0,8);
  const house=(x,z,w,d,h,turn=0)=>{
    const b=new THREE.Group();b.position.set(x,.055,z);b.rotation.y=turn;group.add(b);
    box(w,h,d,wall,0,h/2,0,b);mesh(roofGeometry(w+.07,.19,d+.09),accent,0,h,0,b);
    box(.075,.13,.014,dark,0,.066,d/2+.008,b);box(.065,.065,.013,dark,w*.26,h*.65,d/2+.008,b);
    box(w+.014,.027,d+.014,wood,0,h*.60,0,b);
  };
  const district=[...buildings];
  if(project&&district.length<2)district.push('construction');
  if(!district.length&&['trade','training'].includes(specialty))district.push(specialty==='trade'?'market':'training');
  for(const [i,x]of [-.23,.24].entries()){
    if(district[i]){const prop=makeBuilding(district[i],{faction});prop.scale.setScalar(.52);prop.position.set(x,.055,.25);group.add(prop);}
    else house(x,.25,.28,.29,.30);
  }
  house(-.23,-.24,.28,.29,.39,Math.PI/2);
  house(.16,-.21,.33,.35,kind==='keep'?.49:.43);
  const tower=(x,z,h)=>{
    box(.24,h,.24,wall,x,h/2+.05,z);box(.275,.075,.275,stone,x,h+.04,z);
    for(const dx of [-.10,.10])for(const dz of [-.10,.10])box(.065,.10,.065,wall,x+dx,h+.11,z+dz);
    box(.055,.12,.012,dark,x,h*.65,z+.126);
    if(kind!=='keep')mesh(new THREE.ConeGeometry(.205,.23,4),accent,x,h+.21,z).rotation.y=Math.PI/4;
  };
  tower(.34,-.34,kind==='keep'?.88:.70);
  if(kind==='keep')tower(-.37,-.36,.69);
  for(const x of [-.49,.49])box(.065,.20,.88,stone,x,.15,0);
  box(.92,.20,.065,stone,0,.15,-.49);
  for(const x of [-.35,.35])box(.27,.18,.07,stone,x,.14,.49);
  for(const x of [-.48,.48])for(let i=0;i<5;i++)box(.08,.07,.065,wall,x,.285,-.40+i*.20);
  box(.15,.24,.11,wall,-.15,.16,.49);box(.15,.24,.11,wall,.15,.16,.49);
  box(.40,.065,.13,stone,0,.315,.49);
  box(.14,.02,.18,wood,0,.065,.57);
  const poleX=kind==='keep'?-.33:-.08,poleZ=kind==='keep'?-.32:.13,poleH=kind==='keep'?1.36:1.16;
  cylinder(.012,.015,poleH-.20,wood,poleX,(poleH+.20)/2,poleZ,5);
  cylinder(.026,.026,.045,gold,poleX,poleH+.02,poleZ,5);
  box(.25,.32,.015,accent,poleX+.13,poleH-.18,poleZ);
  const crest=mesh(new THREE.CircleGeometry(.046,4),gold,poleX+.13,poleH-.17,poleZ+.009);crest.rotation.z=Math.PI/4;
  box(.018,.18,.018,gold,poleX+.13,poleH-.20,poleZ+.012);
  return bake(group);
}
export function makeBridge(){
  const {group,mat,mesh,box}=kit('bridge');const stone=mat('stone',palette.stone),top=mat('top',0xd4ccb0),shade=mat('mortar',0x8a8d7e);
  // A raised stone crossing; stepped supports leave an open channel below.
  for(const x of [-.48,.48])box(.26,.25,.69,stone,x,-.015,0);
  box(1.26,.12,.67,top,0,.16,0);
  for(const z of [-.31,.31]){
    box(1.28,.09,.06,stone,0,.27,z);
    for(const x of [-.57,-.29,0,.29,.57])box(.07,.18,.09,top,x,.30,z);
  }
  for(let i=0;i<6;i++)box(.012,.003,.55,shade,-.52+i*.21,.222,0);
  for(const x of [-.66,.66]){const ramp=box(.20,.07,.64,stone,x,.09,0);ramp.rotation.z=x>0?.30:-.30;}
  return bake(group);
}
export function makeHero({faction='you',child=false,civilian=false}={}){
  const {group,mat,mesh,box,cylinder}=kit(child?'child':civilian?'courtier':'hero');
  const accent=mat('faction',colourFor(faction)),dark=mat('boots',palette.dark),skin=mat('skin',palette.skin),steel=mat('steel',palette.steel),gold=mat('gold',palette.gold),cream=mat('shirt',palette.cream),hair=mat('hair',0x5a4432),wood=mat('wood',palette.wood);
  const rig={};group.userData.rig=rig;group.userData.faction=faction;group.userData.factionMaterials=[accent];
  const pivot=(name,x,y,z)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);group.add(g);rig[name]=g;return g;};
  rig.leftLeg=pivot('leftLeg',-.075,.33,0);rig.rightLeg=pivot('rightLeg',.075,.33,0);
  for(const leg of [rig.leftLeg,rig.rightLeg]){box(.105,.25,.12,dark,0,-.115,0,leg);box(.115,.075,.18,dark,0,-.265,.025,leg);}
  rig.body=pivot('body',0,.48,0);
  cylinder(.145,.18,.30,accent,0,0,0,6,rig.body);box(.29,.045,.23,wood,0,-.10,0,rig.body);box(.06,.055,.018,gold,0,-.10,.12,rig.body);
  const cape=mesh(new THREE.ConeGeometry(.22,.35,4,1,true),accent,0,-.005,-.075,rig.body);cape.rotation.y=Math.PI/4;cape.scale.set(.85,1,.30);rig.cape=cape;
  rig.head=pivot('head',0,.745,0);
  mesh(new THREE.IcosahedronGeometry(.13,0),skin,0,0,.015,rig.head);
  if(child||civilian){const cap=mesh(new THREE.SphereGeometry(.132,6,3,0,Math.PI*2,0,Math.PI*.56),hair,0,.025,0,rig.head);cap.scale.y=.8;}
  else{
    mesh(new THREE.SphereGeometry(.143,6,3,0,Math.PI*2,0,Math.PI*.58),steel,0,.018,0,rig.head);
    box(.025,.055,.15,gold,0,.14,0,rig.head);
  }
  // A small nose makes facing and head turns visible at map scale.
  box(.044,.045,.055,skin,0,-.005,.127,rig.head);
  rig.leftArm=pivot('leftArm',-.195,.58,0);rig.rightArm=pivot('rightArm',.195,.58,0);
  for(const arm of [rig.leftArm,rig.rightArm]){cylinder(.058,.048,.21,child||civilian?cream:steel,0,-.07,0,5,arm);mesh(new THREE.IcosahedronGeometry(.055,0),skin,0,-.20,0,arm);}
  if(!child&&!civilian){
    const shield=mesh(new THREE.CylinderGeometry(.145,.13,.035,6),accent,-.055,-.10,.045,rig.leftArm);shield.rotation.z=Math.PI/2;shield.rotation.x=.12;
    const boss=mesh(new THREE.IcosahedronGeometry(.04,0),gold,-.083,-.10,.045,rig.leftArm);
    box(.035,.34,.035,steel,0,-.05,.09,rig.rightArm);box(.13,.03,.045,gold,0,-.18,.09,rig.rightArm);
    const flag=new THREE.Group();flag.position.set(-.12,.05,-.17);group.add(flag);rig.banner=flag;
    cylinder(.012,.012,1.05,wood,0,.525,0,5,flag);mesh(new THREE.IcosahedronGeometry(.025,0),gold,0,1.06,0,flag);
    const cloth=box(.23,.28,.012,accent,.12,.87,0,flag);rig.cloth=cloth;
    const emblem=mesh(new THREE.CircleGeometry(.041,4),gold,.12,.88,.007,flag);emblem.rotation.z=Math.PI/4;
  }
  if(child)group.scale.setScalar(.65);
  group.userData.base={bodyY:.48,headY:.745};
  return group;
}
// A light townsperson for crowds: two or three draw calls, moved as one piece.
export function makeVillager(seed=0){
  const {group,mat,mesh,cylinder}=kit('villager');
  const robe=mat('robe',[0x2e7065,0xa6513d,0x5f7fa3,0xb98a3c,0x8a5f86][seed%5]),skin=mat('skin',palette.skin);
  cylinder(.045,.085,.19,robe,0,.095,0,6);mesh(new THREE.IcosahedronGeometry(.06,0),skin,0,.235,.005);
  if(seed%2)mesh(new THREE.ConeGeometry(.1,.07,7),mat('straw',0xe0c987),0,.3,0);
  else{const hair=mesh(new THREE.SphereGeometry(.064,6,3,0,Math.PI*2,0,Math.PI*.55),mat('hair',0x4a3829),0,.245,-.005);hair.scale.y=.9;}
  return bake(group);
}
export function animateHero(group,t,{walking=false,attacking=false,learning=false,reducedMotion=false}={}){
  const r=group?.userData?.rig;if(!r)return;
  const time=Number.isFinite(t)?t:0;
  // Always write every animated transform, so switching actions resets the pose.
  const stride=!reducedMotion&&walking?Math.sin(time*12)*.55:0;
  r.leftLeg.rotation.x=stride;r.rightLeg.rotation.x=-stride;
  r.leftArm.rotation.set(-stride*.7,0,.06);r.rightArm.rotation.set(stride*.7,0,-.06);
  r.body.position.y=.48+(!reducedMotion?(walking?Math.abs(Math.sin(time*12))*.018:Math.sin(time*2)*.006):0);
  r.head.position.y=.745;r.head.rotation.set(0,!reducedMotion&&!walking?Math.sin(time*.75)*.06:0,0);
  if(attacking&&!reducedMotion){r.rightArm.rotation.x=-1.1+Math.sin(time*9)*.7;r.leftArm.rotation.x=-.35;r.body.rotation.y=Math.sin(time*9)*.10;}
  else r.body.rotation.y=0;
  if(learning){r.leftArm.rotation.x=-.85;r.rightArm.rotation.x=-.85;r.head.rotation.x=.18;if(!reducedMotion)r.head.position.y+=Math.sin(time*2)*.01;}
  if(r.banner)r.banner.rotation.z=!reducedMotion?Math.sin(time*2.1)*.018:0;
  if(r.cloth)r.cloth.rotation.y=!reducedMotion?Math.sin(time*3)*.08:0;
  if(r.cape)r.cape.rotation.x=!reducedMotion&&walking?Math.sin(time*12)*.08:0;
}
export function disposeModels(root){
  const geometries=new Set(),materials=new Set(),textures=new Set();
  root?.traverse?.(obj=>{if(obj.geometry)geometries.add(obj.geometry);for(const m of Array.isArray(obj.material)?obj.material:obj.material?[obj.material]:[]){materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}});
  for(const t of textures)t.dispose();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();
}

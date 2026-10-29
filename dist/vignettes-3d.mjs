import {MOMENT_TITLES} from './moment-events.mjs';
import * as THREE from './vendor/three.module.js';
import {makeTown, makeBuilding, makeHero, makeTree, makeRocks, animateHero, disposeModels} from './models-3d.mjs';

// Presentation only. These little stages never read or write campaign state.
const COLOURS={jade:0x285b4c,rust:0xa75136,cream:0xede5cf,gold:0xc7a35c,grass:0x9aa66b,stone:0xc5bca6,ink:0x423b2d};
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>{n=clamp(n);return n*n*(3-2*n);};
const material=(colour,extra={})=>new THREE.MeshStandardMaterial({color:colour,roughness:.93,flatShading:true,...extra});
function mesh(geometry,colour,parent,x=0,y=0,z=0,extra={}){
  const object=new THREE.Mesh(geometry,material(colour,extra));object.position.set(x,y,z);object.castShadow=true;object.receiveShadow=true;parent.add(object);return object;
}
function box(parent,colour,w,h,d,x=0,y=0,z=0){return mesh(new THREE.BoxGeometry(w,h,d),colour,parent,x,y,z);}
function ring(parent,colour,radius,y=.015){const object=mesh(new THREE.RingGeometry(radius,radius+.035,40),colour,parent,0,y,0,{side:THREE.DoubleSide});object.rotation.x=-Math.PI/2;object.castShadow=false;return object;}
function place(object,parent,x=0,y=0,z=0,scale=1){object.position.set(x,y,z);object.scale.setScalar(scale);parent.add(object);return object;}

function makeStage(scene,kind){
  const stage=new THREE.Group();scene.add(stage);
  mesh(new THREE.CylinderGeometry(2.35,2.42,.18,12),COLOURS.stone,stage,0,-.17,0);
  mesh(new THREE.CylinderGeometry(2.32,2.35,.13,12),kind==='learning'?0xb0b485:COLOURS.grass,stage,0,-.045,0);
  // An inset path and a few varied stones give every scene a common miniature scale.
  box(stage,0xd0c4a6,3.3,.016,.58,0,.025,.2);
  place(makeRocks(7),stage,-1.65,.02,1.1,.48);
  place(makeTree(21),stage,-1.4,.02,-1.1,.78);
  if(kind!=='capture')place(makeTree(12),stage,1.55,.02,-1.05,.65);
  return stage;
}
function makeStandard(parent,faction,x,y,z){
  const group=new THREE.Group();group.position.set(x,y,z);parent.add(group);
  box(group,COLOURS.ink,.045,1.7,.045,0,.85,0);
  mesh(new THREE.ConeGeometry(.075,.14,5),COLOURS.gold,group,0,1.78,0);
  const flag=box(group,faction==='you'?COLOURS.jade:COLOURS.rust,.55,.67,.024,.295,1.28,0);
  const stem=box(group,COLOURS.cream,.025,.31,.035,.29,1.28,.018);
  const leaf1=box(group,COLOURS.cream,.09,.17,.035,.23,1.33,.019);leaf1.rotation.z=.55;
  const leaf2=box(group,COLOURS.cream,.09,.17,.035,.35,1.39,.019);leaf2.rotation.z=-.55;
  const crest=new THREE.Group(); // Grouping makes a subtle cloth-like sway possible.
  group.add(crest);for(const item of [flag,stem,leaf1,leaf2])crest.attach(item);
  return {group,flag,crest};
}
function makeOpenBook(parent){
  const group=new THREE.Group();parent.add(group);
  const cover=box(group,COLOURS.jade,.5,.045,.34);cover.position.y=-.018;
  const left=box(group,0xf5eed9,.235,.022,.30,-.12,.021,0);left.rotation.z=.10;
  const right=box(group,0xf5eed9,.235,.022,.30,.12,.021,0);right.rotation.z=-.10;
  for(let i=0;i<3;i++)for(const side of [-1,1])box(group,0xb7aa87,.15,.004,.008,side*.12,.039,-.07+i*.063);
  return group;
}
function sparkles(parent,count=12){
  return Array.from({length:count},(_,index)=>{
    const object=mesh(new THREE.OctahedronGeometry(.025+(index%3)*.008,0),COLOURS.gold,parent,0,0,0,{transparent:true,opacity:0});
    object.castShadow=false;return object;
  });
}
function buildBattle(stage,reducedMotion){
  const friendly=place(makeHero({faction:'you'}),stage,-1.05,.03,.28,1.3);
  const rival=place(makeHero({faction:'enemy'}),stage,1.05,.03,.28,1.3);
  friendly.rotation.y=Math.PI/2;rival.rotation.y=-Math.PI/2;
  const marker=ring(stage,COLOURS.gold,.45,.038);marker.position.set(-1.05,.038,.28);
  const impact=ring(stage,COLOURS.gold,.14,.06);impact.material.transparent=true;impact.material.opacity=0;
  const motes=sparkles(stage,10);
  const neutralPose=()=>{friendly.position.x=-.62;rival.position.x=.62;marker.position.x=-.62;};
  if(reducedMotion)neutralPose();
  return t=>{
    if(reducedMotion){animateHero(friendly,0,{reducedMotion:true});animateHero(rival,0,{reducedMotion:true});return;}
    const approach=ease(t/1.35),retreat=ease((t-2.8)/1.1);
    friendly.position.x=-1.05+.51*approach-.16*retreat;
    rival.position.x=1.05-.51*approach+.16*retreat;
    marker.position.x=friendly.position.x;
    const clash=t>1.35&&t<2.8;
    animateHero(friendly,t,{walking:t<1.35,attacking:clash});animateHero(rival,t+.3,{walking:t<1.35,attacking:clash});
    const pulse=clamp((t-1.55)/.65),visible=t>1.55&&t<2.25;
    impact.position.set(0,.13+Math.sin(pulse*Math.PI)*.12,.28);impact.scale.setScalar(1+pulse*3);impact.material.opacity=visible?(1-pulse)*.65:0;
    for(let i=0;i<motes.length;i++){const angle=i/motes.length*Math.PI*2,p=clamp((t-1.55)/1);motes[i].position.set(Math.cos(angle)*p*.45,.55+Math.sin(p*Math.PI)*.35,.28+Math.sin(angle)*p*.3);motes[i].material.opacity=t>1.55&&t<2.55?(1-p)*.8:0;}
  };
}
function buildCapture(stage,reducedMotion,faction){
  const previous=faction==='you'?'enemy':'you';
  const oldTown=place(makeTown({faction:previous,kind:'keep'}),stage,0,.025,-.45,1.55);
  const newTown=place(makeTown({faction,kind:'keep'}),stage,0,.025,-.45,1.55);newTown.visible=false;
  const standard=makeStandard(stage,previous,-1.05,.025,.75);
  const arriving=place(makeHero({faction}),stage,.8,.03,1.15,1.12);arriving.rotation.y=-Math.PI/2;
  const circle=ring(stage,faction==='you'?COLOURS.jade:COLOURS.rust,.42,.038);circle.position.set(.8,.038,1.15);
  const motes=sparkles(stage,12);
  return t=>{
    const changed=reducedMotion||t>=1.75;oldTown.visible=!changed;newTown.visible=changed;
    standard.flag.material.color.setHex(changed?(faction==='you'?COLOURS.jade:COLOURS.rust):(previous==='you'?COLOURS.jade:COLOURS.rust));
    if(reducedMotion){animateHero(arriving,0,{reducedMotion:true});return;}
    arriving.position.x=.8-.28*ease(t/1.5);circle.position.x=arriving.position.x;
    animateHero(arriving,t,{walking:t<1.4,learning:t>1.8});
    standard.crest.rotation.y=Math.sin(t*1.8)*.045;
    standard.crest.position.y=-.6*Math.sin(clamp((t-1.15)/1.2)*Math.PI);
    for(let i=0;i<motes.length;i++){const p=clamp((t-1.8)/1.7),angle=i/motes.length*Math.PI*2;motes[i].position.set(-1.05+Math.cos(angle)*(.15+p*.4),.75+p*.9,.75+Math.sin(angle)*(.15+p*.4));motes[i].material.opacity=t>1.8&&t<3.5?Math.sin(p*Math.PI)*.65:0;}
  };
}
function buildLearning(stage,reducedMotion){
  const mentor=place(makeHero({faction:'you',civilian:true}),stage,-.68,.03,.26,1.25);mentor.rotation.y=Math.PI/2;
  const child=place(makeHero({faction:'you',child:true}),stage,.62,.03,.28,1.3);child.rotation.y=-Math.PI/2;
  box(stage,0x8c6947,.65,.08,.46,0,.42,.24);
  for(const x of [-.24,.24])for(const z of [.09,.39])box(stage,0x75563b,.06,.40,.06,x,.22,z);
  const book=makeOpenBook(stage);book.position.set(0,.49,.24);book.rotation.y=.15;
  const motes=sparkles(stage,9);
  const circle=ring(stage,COLOURS.gold,.32,.039);circle.position.set(.62,.039,.28);
  return t=>{
    if(reducedMotion){animateHero(mentor,0,{reducedMotion:true});animateHero(child,0,{reducedMotion:true});book.position.set(.18,.7,.24);book.rotation.z=-.15;return;}
    animateHero(mentor,t,{learning:t<2});animateHero(child,t+.2,{learning:t>1});
    const lift=ease((t-1.4)/1.4);book.position.set(.23*lift,.49+.28*lift,.24);book.rotation.z=-.18*lift;book.rotation.y=.15+.1*lift;
    for(let i=0;i<motes.length;i++){const p=((t*.22+i/motes.length)%1),angle=i*2.4;motes[i].position.set(.18+Math.cos(angle)*(.18+p*.1),.65+p*.7,.24+Math.sin(angle)*.2);motes[i].material.opacity=t>1.5?Math.sin(p*Math.PI)*.5*ease((t-1.5)/.6):0;}
  };
}

function buildMilestone(stage,kind,reducedMotion,{building='market',child=false}={}){
  const hero=place(makeHero({faction:'you',child,civilian:['birth','construction','ambition'].includes(kind)}),stage,-.85,.03,.65,child?.95:1.15);
  hero.rotation.y=Math.PI/2;
  let feature,other=null,standard=null;
  if(kind==='construction'){
    feature=place(makeBuilding(building),stage,.4,.03,-.25,1.8);
    place(makeBuilding('construction'),stage,-1.2,.03,-.65,.7);
  }else if(kind==='birth'){
    feature=new THREE.Group();stage.add(feature);feature.position.set(.25,.25,.2);
    box(feature,COLOURS.ink,.72,.08,.42,0,-.1,0);
    for(const z of [-.24,.24])box(feature,COLOURS.gold,.78,.24,.045,0,.01,z);
    for(const x of [-.38,.38])box(feature,COLOURS.gold,.045,.24,.46,x,.01,0);
    mesh(new THREE.CapsuleGeometry(.105,.22,3,6),COLOURS.cream,feature,0,.05,0).rotation.z=Math.PI/2;
    mesh(new THREE.IcosahedronGeometry(.09,0),0xd2a77e,feature,-.17,.12,0);
    other=place(makeHero({faction:'you',civilian:true}),stage,1,.03,.1,1.05);other.rotation.y=-Math.PI/2;
  }else if(kind==='succession'){
    other=place(makeHero({faction:'you'}),stage,.85,.03,.65,1.15);other.rotation.y=-Math.PI/2;
    standard=makeStandard(stage,'you',0,.03,-.5);
    feature=new THREE.Group();stage.add(feature);
    mesh(new THREE.CylinderGeometry(.22,.22,.09,8),COLOURS.gold,feature);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;mesh(new THREE.ConeGeometry(.055,.16,4),COLOURS.gold,feature,Math.cos(a)*.19,.1,Math.sin(a)*.19);}
  }else if(kind==='revolt'){
    feature=place(makeTown({faction:'enemy',kind:'keep'}),stage,.4,.03,-.6,1.15);
    other=place(makeHero({faction:'enemy'}),stage,.8,.03,.8,1.15);other.rotation.y=-Math.PI/2;
    standard=makeStandard(stage,'enemy',1.4,.03,-.1);
  }else{
    feature=new THREE.Group();stage.add(feature);feature.position.set(.35,.03,.2);
    box(feature,COLOURS.ink,.55,.23,.4,0,.12,0);box(feature,COLOURS.gold,.60,.065,.45,0,.26,0);
    mesh(new THREE.OctahedronGeometry(.16,0),COLOURS.gold,feature,0,.65,0);
    ring(stage,COLOURS.gold,.5).position.set(.35,.04,.2);
  }
  const motes=kind==='revolt'?[]:sparkles(stage,9);
  return time=>{
    const t=reducedMotion?4.2:time,p=ease(t/2.5);
    animateHero(hero,time,{learning:kind!=='revolt',reducedMotion});
    if(other)animateHero(other,time+.4,{learning:kind==='birth'||kind==='succession',reducedMotion});
    if(kind==='construction')feature.scale.setScalar(1.8*(.3+.7*p));
    if(kind==='birth')feature.rotation.z=reducedMotion?0:Math.sin(t*2)*.035;
    if(kind==='succession')feature.position.set(-.6+1.2*p,1.2+Math.sin(p*Math.PI)*.4,.65);
    if(standard)standard.crest.rotation.y=reducedMotion?0:Math.sin(t*2)*.05;
    for(let i=0;i<motes.length;i++){const a=i*2.4,r=.5+(i%3)*.12;motes[i].position.set(Math.cos(a)*r,.7+(t*.3+i*.12)%1,Math.sin(a)*r);motes[i].material.opacity=reducedMotion?0:Math.sin(clamp((t-1)/3)*Math.PI)*.6;}
  };
}

/** A disposable four-second stage. onComplete is called once; dispose alone is silent. */
export function createVignette(host,{kind='battle',faction='you',building='market',child=false,reducedMotion=false,onComplete=()=>{},onError=()=>{}}={}){
  if(!host||typeof host.appendChild!=='function')throw new Error('A moment needs a display area.');
  if(!Object.hasOwn(MOMENT_TITLES,kind))throw new Error('Unknown moment.');
  faction=faction==='you'?'you':'enemy';
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xe9e4d4);scene.fog=new THREE.Fog(0xe9e4d4,14,23);
  const camera=new THREE.OrthographicCamera(-3.5,3.5,2.2,-2.2,.1,40);
  let renderer;
  try {renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});}
  catch {throw new Error('This device cannot display the 3D moment. You can keep playing without it.');}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.shadowMap.enabled=window.innerWidth>600;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none;';renderer.domElement.setAttribute('aria-label',`${MOMENT_TITLES[kind]} — animated miniature scene`);renderer.domElement.setAttribute('role','img');
  host.appendChild(renderer.domElement);
  const hemi=new THREE.HemisphereLight(0xfff5d8,0x69715a,2.4);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xfff0d0,3);sun.position.set(-3,6,5);sun.castShadow=renderer.shadowMap.enabled;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-4;sun.shadow.camera.right=4;sun.shadow.camera.top=4;sun.shadow.camera.bottom=-4;sun.shadow.normalBias=.035;scene.add(sun);
  mesh(new THREE.PlaneGeometry(100,100),0xe9e4d4,scene,0,-.28,0).rotation.x=-Math.PI/2;
  let update;
  try {const stage=makeStage(scene,kind);update=kind==='battle'?buildBattle(stage,reducedMotion):kind==='capture'?buildCapture(stage,reducedMotion,faction):kind==='learning'?buildLearning(stage,reducedMotion):buildMilestone(stage,kind,reducedMotion,{building,child});}
  catch(error){disposeModels(scene);renderer.dispose();renderer.domElement.remove();throw error;}
  let disposed=false,complete=false,frame=0,elapsed=0,lastTime=null,frames=0;
  const duration=reducedMotion?1:4.2;
  const lookAt=new THREE.Vector3(0,kind==='capture'?.72:.52,0);
  function positionCamera(){const angle=.5+(reducedMotion?0:Math.sin(elapsed*.55)*.055);camera.position.set(Math.sin(angle)*7.3,4.5,Math.cos(angle)*7.3);camera.lookAt(lookAt);}
  function draw(){if(disposed)return;update(elapsed);positionCamera();renderer.render(scene,camera);frames++;}
  function resize(){if(disposed)return;const width=Math.max(1,host.clientWidth||640),height=Math.max(1,host.clientHeight||360),aspect=width/height,span=kind==='capture'?4.85:3.8;camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;camera.updateProjectionMatrix();renderer.setSize(width,height,false);draw();}
  function finish(reason){if(disposed||complete)return;complete=true;if(frame)cancelAnimationFrame(frame);frame=0;onComplete(reason);}
  function tick(now){frame=0;if(disposed||complete||document.hidden)return;if(lastTime!==null)elapsed+=Math.min(.1,(now-lastTime)/1000);lastTime=now;if(!reducedMotion||frames<2)draw();if(elapsed>=duration){finish('complete');return;}frame=requestAnimationFrame(tick);}
  function visibility(){if(disposed||complete)return;lastTime=null;if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;}else if(!frame)frame=requestAnimationFrame(tick);}
  function lost(event){event.preventDefault();if(disposed)return;if(frame)cancelAnimationFrame(frame);frame=0;onError('The 3D moment was interrupted. You can keep playing.');finish('error');}
  const observer=new ResizeObserver(resize);observer.observe(host);document.addEventListener('visibilitychange',visibility);renderer.domElement.addEventListener('webglcontextlost',lost);
  resize();if(!document.hidden)frame=requestAnimationFrame(tick);
  return {
    skip(){finish('skipped');},
    dispose(){if(disposed)return;disposed=true;if(frame)cancelAnimationFrame(frame);frame=0;observer.disconnect();document.removeEventListener('visibilitychange',visibility);renderer.domElement.removeEventListener('webglcontextlost',lost);disposeModels(scene);sun.shadow.map?.dispose();renderer.renderLists.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();},
    getDiagnostics(){return {ready:!disposed,kind,faction,reducedMotion,frames,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,elapsed,complete,disposed};}
  };
}

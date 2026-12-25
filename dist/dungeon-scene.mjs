import * as THREE from './vendor/three.module.js';
import {palette,makeHero,makeRocks,animateHero,disposeModels} from './models-3d.mjs';

// One torchlit chamber at a time. The screen owns the words and the choices;
// this draws what waits behind each door and walks the banner through it.
const NIGHT=0x18272a,WALL=0x55645f,WALL_DARK=0x3d4b49,FLOOR=0x6d7469,GHOST={spear:0xa9b3a4,bow:0xd8d3ba,horse:0x7fa6a8};
const DOOR_X=1.28,WALL_Z=-2,START_Z=1.75,WALK=1;
const ease=n=>{n=Math.max(0,Math.min(1,n));return n*n*(3-2*n);};

export function createDungeonScene(host,{reducedMotion=false,onError=()=>{}}={}){
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'}),canvas=renderer.domElement;
  canvas.className='dungeon-canvas';canvas.setAttribute('aria-hidden','true');host.prepend(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.35;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color(NIGHT);scene.fog=new THREE.Fog(NIGHT,8,15);
  const camera=new THREE.PerspectiveCamera(36,1,.1,40);
  scene.add(new THREE.HemisphereLight(0xbfd6d2,0x33413c,1.5));
  const key=new THREE.DirectionalLight(0xffe2b0,1.7);key.position.set(-2.5,6,4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.03;
  Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5});scene.add(key);
  const torches=[-2.35,0,2.35].map(x=>{const l=new THREE.PointLight(0xffa24a,7,5.5,1.6);l.position.set(x,1.75,WALL_Z+.5);scene.add(l);return l;});
  const shell=new THREE.Group(),props=new THREE.Group(),party=new THREE.Group();scene.add(shell,props,party);
  const flames=[],glows=[],ghosts=[];
  const material=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.95,flatShading:true,...extra});
  const put=(parent,geometry,mat,x,y,z)=>{const m=new THREE.Mesh(geometry,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;};
  const box=(parent,w,h,d,mat,x,y,z)=>put(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);

  const hero=makeHero({faction:'you'});hero.scale.setScalar(1.15);party.add(hero);
  const guards=[-.52,.52,-.3,.3].map((x,i)=>{const g=makeHero({faction:'you',civilian:false});g.userData.rig.banner.visible=false;g.scale.setScalar(.8);g.position.set(x,0,.42+(i>1?.42:0));party.add(g);return g;});
  let doors=[],width=0,height=0,handle=0,last=0,time=0,disposed=false,failed=false,walk=null,shade=1,shadeTo=0;

  function buildShell(xs,grand){
    disposeModels(shell);shell.clear();flames.length=0;
    const wall=material(WALL),dark=material(WALL_DARK),flag=material(FLOOR),alt=material(0x62695f),wood=material(palette.wood),black=new THREE.MeshBasicMaterial({color:0x0c1517});
    for(let x=-4;x<4;x++)for(let z=-2;z<5;z++)box(shell,.96,.12,.96,(x*3+z*5)%4?flag:alt,x+.5,-.06-((x*7+z*3)%5===0?.03:0),z+.5);
    // The wall is laid in blocks, leaving an arch at each door.
    const half=grand?.72:.52,tall=grand?1.75:1.35;
    for(let row=0;row<9;row++)for(let i=-6;i<=6;i++){
      const w=.72,x=i*w+(row%2?w/2:0),y=row*.42+.2;
      if(xs.some(d=>Math.abs(x-d)<half+w/2-.06)&&y<tall)continue;
      box(shell,w-.03,.39,.5,(i*5+row*3)%4?wall:dark,x,y,WALL_Z-.25+((i+row)%3)*.02);
    }
    for(const d of xs){
      box(shell,half*2+.2,tall+.2,.05,black,d,tall/2,WALL_Z-1.1);
      for(const side of [-1,1])box(shell,.2,tall,.62,dark,d+side*(half+.08),tall/2,WALL_Z-.2);
      box(shell,half*2+.5,.26,.66,dark,d,tall+.1,WALL_Z-.2);
      const crown=box(shell,.3,.34,.7,material(grand?palette.gold:palette.stone),d,tall+.16,WALL_Z-.2);crown.rotation.z=Math.PI/4;
    }
    for(const t of torches){
      const x=t.position.x;box(shell,.07,.5,.07,wood,x,1.42,WALL_Z+.12).rotation.x=.28;
      const flame=put(shell,new THREE.ConeGeometry(.1,.3,5),new THREE.MeshBasicMaterial({color:0xffc861}),x,1.8,WALL_Z+.22);flame.castShadow=false;flames.push(flame);
    }
    for(const [x,z,n]of[[-2.6,.9,3],[2.7,.2,8],[2.4,2.3,5]]){const r=makeRocks(n);r.position.set(x,0,z);r.scale.setScalar(1.25);shell.add(r);}
  }
  function ghost(troop,scale){
    const g=makeHero({faction:'enemy'});g.traverse(o=>{if(o.isMesh)o.material.color.lerp(new THREE.Color(GHOST[troop]),.72);});
    g.userData.rig.banner.visible=false;g.scale.setScalar(scale);const wood=material(palette.wood),pale=material(palette.cream);
    // The weapon says which troops they are.
    if(troop==='spear'){box(g,.035,1.15,.035,wood,.3,.6,.12);put(g,new THREE.ConeGeometry(.055,.17,4),pale,.3,1.25,.12);}
    if(troop==='bow'){const bow=put(g,new THREE.TorusGeometry(.3,.025,4,9,Math.PI),wood,.24,.5,.2);bow.rotation.z=-Math.PI/2;}
    if(troop==='horse'){
      const coat=material(0x8fa9a8);box(g,.3,.3,.7,coat,0,.32,0);box(g,.2,.42,.2,coat,0,.6,.36).rotation.x=.4;box(g,.17,.18,.32,coat,0,.8,.5);
      for(const x of[-.1,.1])for(const z of[-.26,.26])box(g,.08,.32,.09,coat,x,.12,z);
      for(const name of['body','head','leftArm','rightArm'])g.userData.rig[name].position.y+=.34;
      g.userData.rig.leftLeg.visible=g.userData.rig.rightLeg.visible=false;g.userData.mounted=true;g.rotation.y=.75;
    }
    return g;
  }
  function chest(x,z,scale=1){
    const g=new THREE.Group(),wood=material(0x8b5f35),gold=material(palette.gold,{emissive:0x7a5410});
    box(g,.56,.28,.38,wood,0,.14,0);const lid=put(g,new THREE.CylinderGeometry(.19,.19,.56,6,1,false,0,Math.PI),wood,0,.28,0);lid.rotation.z=Math.PI/2;
    for(const b of[-.2,.2])box(g,.06,.32,.41,gold,b,.16,0);box(g,.1,.13,.05,gold,0,.28,.2);
    g.position.set(x,0,z);g.scale.setScalar(scale);props.add(g);return g;
  }
  function furnish(door,x){
    const z=WALL_Z-.35;
    if(door.troop){
      const big=door.kind==='guardian';
      for(const [dx,dz]of big?[[0,.2]]:[[-.24,.05],[.24,.2]]){const g=ghost(door.troop,big?1.45:.88);g.position.set(x+dx,0,z+dz);props.add(g);ghosts.push(g);}
      if(big)for(const dx of[-1.05,1.05]){const g=ghost(door.troop,.85);g.position.set(x+dx,0,WALL_Z+.35);props.add(g);ghosts.push(g);}
    }else if(door.kind==='chest'){chest(x,z+.2,1.25);glow(x,.6,z+.4,0xffce63,2.2);}
    else if(door.kind==='spring'){
      const rim=put(props,new THREE.CylinderGeometry(.44,.5,.2,9),material(palette.stone),x,.1,z+.2);rim.castShadow=false;
      const water=put(props,new THREE.CylinderGeometry(.36,.36,.03,9),new THREE.MeshBasicMaterial({color:0x8fe4e0}),x,.21,z+.2);water.castShadow=false;glow(x,.7,z+.35,0x6fe0dc,4);
    }else{
      const wood=material(palette.wood),steel=material(palette.steel);box(props,.85,.07,.08,wood,x,.75,z);box(props,.85,.07,.08,wood,x,.3,z);
      for(let i=-2;i<=2;i++){box(props,.035,1.05,.035,wood,x+i*.17,.55,z+.07);put(props,new THREE.ConeGeometry(.05,.17,4),steel,x+i*.17,1.14,z+.07);}
      const shield=put(props,new THREE.CylinderGeometry(.2,.2,.05,6),material(palette.jade),x,.22,z+.3);shield.rotation.x=1.2;glow(x,.8,z+.4,0xffd9a0,1.6);
    }
  }
  function glow(x,y,z,color,power){const l=new THREE.PointLight(color,power,2.6,1.5);l.position.set(x,y,z);props.add(l);glows.push({l,power});}

  /** Draws the next chamber: its doors, or the hoard once the guardian is down. */
  function setChamber({doors:list,treasure=false}){
    disposeModels(props);props.clear();ghosts.length=glows.length=0;walk=null;
    const grand=treasure||list.length===1;doors=grand?[0]:[-DOOR_X,DOOR_X];
    torches.forEach((t,i)=>{t.position.x=[-2.35,0,2.35][i]*(grand&&i!==1?.62:1);t.position.y=grand&&i===1?2.35:1.75;t.visible=!(grand&&i===1);});
    buildShell(doors,grand);if(grand)flames[1].visible=false;
    if(treasure){
      const gold=material(palette.gold,{emissive:0x6b4a10});
      for(let i=0;i<34;i++){const a=i*2.4,r=.09*Math.sqrt(i);put(props,new THREE.CylinderGeometry(.09,.09,.035,7),gold,Math.cos(a)*r*1.5,.03+Math.max(0,.34-r*.62)+(i%3)*.03,WALL_Z+.75+Math.sin(a)*r).rotation.set(i%5*.12,0,i%4*.12);}
      chest(-.95,WALL_Z+.6,1.2);chest(.95,WALL_Z+.6,1.2);glow(0,1,WALL_Z+1,0xffd268,7);
    }else list.forEach((door,i)=>furnish(door,doors[i]));
    party.position.set(0,0,START_Z);party.rotation.y=Math.PI;shade=reducedMotion?0:1;shadeTo=0;aim();draw();schedule();
  }
  /** Walks through a door and into the dark. */
  function enter(index){
    if(disposed||failed||reducedMotion||document.hidden)return Promise.resolve();
    return new Promise(done=>{walk={x:doors[index]??0,t:0,done};schedule();});
  }
  function aim(){
    const go=walk?ease(walk.t/WALK):0,x=walk?walk.x:0,wide=2.55/Math.max(.45,width/Math.max(1,height)),back=Math.max(5.1,wide/Math.tan(18*Math.PI/180)-1.1);
    camera.position.set(x*go*.75,2.55-go*.5,back+.2-go*2.2);camera.lookAt(x*go,.72,-1.1);
  }
  function step(dt){
    time+=dt;shade+=(shadeTo-shade)*Math.min(1,dt*5);
    if(walk){
      walk.t+=dt;const go=ease(walk.t/WALK);party.position.set(walk.x*go,0,START_Z+(WALL_Z-START_Z+.55)*go);party.rotation.y=Math.PI-Math.atan2(walk.x,3.7)*(1-go);
      if(walk.t>WALK*.6)shadeTo=1;aim();
      if(walk.t>=WALK*1.12){const {done}=walk;walk=null;shade=1;shadeTo=1;done();}
    }
    const moving=Boolean(walk);animateHero(hero,time,{walking:moving});guards.forEach((g,i)=>animateHero(g,time+i*.4,{walking:moving}));
    ghosts.forEach((g,i)=>{if(!g.userData.mounted)animateHero(g,time*.8+i,{});g.position.y=Math.abs(Math.sin(time*1.3+i))*.02;});
    torches.forEach((t,i)=>{t.intensity=7+Math.sin(time*9+i*2)*.7+Math.sin(time*17+i)*.4;if(flames[i])flames[i].scale.set(1,1+Math.sin(time*11+i*2)*.16,1);});
    for(const {l,power}of glows)l.intensity=power*(1+Math.sin(time*2.2)*.16);
  }
  function draw(){if(disposed||failed||!width)return;canvas.style.opacity=String(1-Math.min(1,shade));try{renderer.render(scene,camera);}catch(error){fail(error);}}
  function frame(now){handle=0;if(disposed||failed||document.hidden)return;if(now-last>=1000/45){step(Math.min(.08,(now-last)/1000));last=now;draw();}schedule();}
  function schedule(){if(!handle&&!disposed&&!failed&&!reducedMotion&&!document.hidden)handle=requestAnimationFrame(frame);}
  function release(){if(walk){const {done}=walk;walk=null;done();}}
  function fail(error){if(disposed||failed)return;failed=true;cancelAnimationFrame(handle);release();onError(error);}
  const lost=event=>{event.preventDefault();fail(new Error('The dungeon picture was interrupted.'));};
  // A hidden page stops drawing, so a walk in progress ends at once.
  const visible=()=>{if(document.hidden){release();return;}last=performance.now();schedule();};
  const resize=()=>{const r=host.getBoundingClientRect();if(!r.width||!r.height)return;width=r.width;height=r.height;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();aim();draw();};
  canvas.addEventListener('webglcontextlost',lost);document.addEventListener('visibilitychange',visible);
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  return {setChamber,enter,
    dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(handle);release();observer.disconnect();document.removeEventListener('visibilitychange',visible);canvas.removeEventListener('webglcontextlost',lost);disposeModels(scene);key.shadow.map?.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();},
    getDiagnostics:()=>({doors:doors.length,walking:Boolean(walk),drawCalls:renderer.info.render.calls,failed,disposed})};
}

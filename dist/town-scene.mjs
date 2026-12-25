import * as THREE from './vendor/three.module.js';
import {palette,makeTile,makeTree,makeBuilding,makeVillager,disposeModels} from './models-3d.mjs';
import {PLOT_SIZE,HALL,BUILDINGS} from './town-rules.mjs';

const SPACING=1.14,HALF=PLOT_SIZE*SPACING/2,ELEVATION=.82,WALK=.55;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const parse=tile=>tile.split(',').map(Number);
const centre=tile=>{const [x,y]=parse(tile);return new THREE.Vector3((x-HALL.x)*SPACING,0,(y-HALL.y)*SPACING);};
// Lanes run between tiles, so a corner is any point where four tiles meet.
const corner=(x,y)=>new THREE.Vector3(x*SPACING-HALF,0,y*SPACING-HALF);

/** Presentation only. Tiles, taps and labels belong to the town screen. */
export function createTownScene(host,{reducedMotion=false,onCoin=()=>{},onLayout=()=>{},onError=()=>{}}={}){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  const canvas=renderer.domElement;canvas.className='town-canvas';canvas.setAttribute('aria-hidden','true');host.prepend(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setClearColor(0xdfe6cf);
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xdfe6cf);
  const lights=target=>{
    target.add(new THREE.HemisphereLight(0xfff6df,0x637c66,2.35));
    const sun=new THREE.DirectionalLight(0xffefcf,3.15);sun.position.set(-5,9,4);target.add(sun);return sun;
  };
  const sun=lights(scene);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.03;sun.shadow.bias=-.0004;
  Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:22});
  const camera=new THREE.OrthographicCamera(-5,5,5,-5,.1,60);
  camera.position.set(Math.cos(ELEVATION)*Math.SQRT1_2,Math.sin(ELEVATION),Math.cos(ELEVATION)*Math.SQRT1_2).multiplyScalar(20);camera.lookAt(0,0,0);
  const lane=new THREE.Mesh(new THREE.BoxGeometry(HALF*2+.34,.3,HALF*2+.34),new THREE.MeshStandardMaterial({color:0xcbb98c,roughness:1}));
  lane.position.y=-.2;lane.receiveShadow=true;scene.add(lane);
  const land=new THREE.Group(),buildings=new THREE.Group(),people=new THREE.Group(),marks=new THREE.Group();scene.add(land,buildings,people,marks);
  const placed=new Map(),drops=[],villagers=[],hops=new Map();
  const markGeometry=new THREE.PlaneGeometry(.94,.94).rotateX(-Math.PI/2);
  const markMaterials={good:0x6fae52,ok:0xd9b84e,selected:0xffffff}, materials={};
  for(const [name,color]of Object.entries(markMaterials))materials[name]=new THREE.MeshBasicMaterial({color,transparent:true,opacity:name==='selected'?.8:.55,depthWrite:false});
  let width=0,height=0,handle=0,last=0,disposed=false,failed=false,landKey='',ghost=null,ghostKey='',earners=[],seed=0;

  function resize(){
    const r=host.getBoundingClientRect();if(!r.width||!r.height)return;
    width=r.width;height=r.height;renderer.setSize(width,height,false);
    // Fit the whole plot, with headroom for roofs and coin labels.
    const across=HALF*Math.SQRT2+.18,down=HALF*Math.SQRT2*Math.sin(ELEVATION)+.55,scale=Math.max(across/(width/2),down/(height/2));
    camera.left=-width/2*scale;camera.right=width/2*scale;camera.top=height/2*scale+.2;camera.bottom=-height/2*scale+.2;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    onLayout();draw();
  }
  function project(v){const p=v.clone().project(camera);return {x:(p.x*.5+.5)*width,y:(-p.y*.5+.5)*height};}
  /** Screen position and half-size of a tile's diamond. */
  function tileBox(tile){
    const c=centre(tile),mid=project(c),right=project(c.clone().add(new THREE.Vector3(SPACING/2,0,-SPACING/2))),front=project(c.clone().add(new THREE.Vector3(SPACING/2,0,SPACING/2)));
    return {x:mid.x,y:mid.y,halfWidth:right.x-mid.x,halfHeight:front.y-mid.y};
  }
  function setLand({nature,open}){
    const next=JSON.stringify([nature,open]);if(next===landKey)return;landKey=next;
    disposeModels(land);land.clear();const free=new Set(open);
    for(let y=0;y<PLOT_SIZE;y++)for(let x=0;x<PLOT_SIZE;x++){
      const tile=`${x},${y}`,kind=nature[tile],n=y*PLOT_SIZE+x,model=makeTile(kind==='pond'?'water':'plain',{seed:n});
      model.position.copy(centre(tile));land.add(model);
      if(kind==='trees')for(const [dx,dz,i]of[[-.22,-.16,1],[.2,-.2,2],[.02,.2,3]]){const tree=makeTree(n*7+i);tree.scale.setScalar(.72);tree.position.set(dx,0,dz);model.add(tree);}
      const locked=!kind&&!free.has(tile)&&!(x===HALL.x&&y===HALL.y);
      if(locked)model.traverse(o=>{if(o.isMesh)o.material.color.lerp(new THREE.Color(0xb7ba9d),.72);});
    }
    const hall=makeBuilding('hall');hall.position.copy(centre(`${HALL.x},${HALL.y}`));land.add(hall);
  }
  function setBuildings(list,{animate=true}={}){
    const keep=new Set(list.map(b=>`${b.tile}|${b.kind}`));
    for(const [id,model]of placed)if(!keep.has(id)){disposeModels(model);buildings.remove(model);placed.delete(id);}
    for(const b of list){
      const id=`${b.tile}|${b.kind}`;if(placed.has(id))continue;
      const model=makeBuilding(b.kind);model.position.copy(centre(b.tile));model.scale.setScalar(1.02);buildings.add(model);placed.set(id,model);
      if(animate&&!reducedMotion){
        drops.push({model,start:performance.now()});
        // The ground shakes as it lands.
        const [x,y]=parse(b.tile);for(const [other,neighbour]of placed){const [ox,oy]=parse(other.split('|')[0]);if(neighbour!==model&&Math.max(Math.abs(ox-x),Math.abs(oy-y))===1)hop(neighbour,{delay:230});}
      }
    }
    earners=list.filter(b=>b.gold>0);
    // Two people to a house, and always a couple about the hall.
    const crowd=Math.min(12,2+2*list.filter(b=>b.kind==='house').length);
    while(villagers.length<crowd)addVillager();
    while(villagers.length>crowd){const v=villagers.pop();disposeModels(v.model);people.remove(v.model);}
    draw();
  }
  function addVillager(){
    const n=seed++,model=makeVillager(n),at=[2+n%2,2+(n>>1)%2];
    model.position.copy(corner(...at));people.add(model);villagers.push({model,at,path:[],goal:null,rest:.3+n*.35,phase:n*.7});
  }
  function send(v){
    // Earning buildings draw people in; now and then someone just strolls.
    const goal=earners.length&&Math.random()<.85?earners[Math.floor(Math.random()*earners.length)]:null;
    const [x,y]=goal?parse(goal.tile):[Math.floor(Math.random()*PLOT_SIZE),Math.floor(Math.random()*PLOT_SIZE)];
    const to=[x+(v.at[0]>x?1:0),y+(v.at[1]>y?1:0)],path=[];let [cx,cy]=v.at;
    const alongX=Math.random()<.5;
    for(const axis of alongX?[0,1]:[1,0]){while((axis?cy:cx)!==to[axis]){if(axis)cy+=Math.sign(to[1]-cy);else cx+=Math.sign(to[0]-cx);path.push([cx,cy]);}}
    v.path=path;v.goal=goal;
  }
  function step(now,dt){
    for(const v of villagers){
      if(v.rest>0){v.rest-=dt;v.model.position.y=-.04;if(v.rest<=0)send(v);continue;}
      if(!v.path.length){
        if(v.goal&&earners.some(b=>b.tile===v.goal.tile))onCoin(v.goal);
        v.goal=null;v.rest=.8+Math.random()*1.8;continue;
      }
      const target=corner(...v.path[0]),dx=target.x-v.model.position.x,dz=target.z-v.model.position.z,left=Math.hypot(dx,dz),move=WALK*dt;
      if(left<=move){v.model.position.x=target.x;v.model.position.z=target.z;v.at=v.path.shift();}
      else{v.model.position.x+=dx/left*move;v.model.position.z+=dz/left*move;v.model.rotation.y=Math.atan2(dx,dz);}
      v.model.position.y=-.04+Math.abs(Math.sin(now*.009+v.phase))*.045;
    }
    for(let i=drops.length-1;i>=0;i--){
      const {model,start}=drops[i],t=clamp((now-start)/420,0,1),squash=Math.sin(clamp((t-.55)/.45,0,1)*Math.PI)*.16;
      model.position.y=t<.55?1.4*(1-(t/.55)**2):0;model.scale.set(1.02+squash,1.02-squash,1.02+squash);
      if(t>=1){model.scale.setScalar(1.02);drops.splice(i,1);}
    }
    for(const [model,hop]of hops){
      const t=(now-hop.start)/380;if(t<0)continue;
      if(t>=1||!model.parent){model.position.y=0;model.scale.setScalar(hop.rest);hops.delete(model);continue;}
      const squash=Math.sin(t*Math.PI*3)*.13*(1-t);model.position.y=Math.sin(t*Math.PI)*hop.height;model.scale.set(hop.rest*(1+squash),hop.rest*(1-squash),hop.rest*(1+squash));
    }
    if(ghost)ghost.position.y=reducedMotion?0:.05+Math.sin(now*.005)*.035;
  }
  function hop(model,{delay=0,height=.12}={}){
    if(reducedMotion||!model||drops.some(d=>d.model===model))return;
    hops.set(model,{start:performance.now()+delay,height,rest:hops.get(model)?.rest??model.scale.x});
  }
  const buildingAt=tile=>[...placed].find(([id])=>id.startsWith(`${tile}|`))?.[1];
  /** One building answers a tap. */
  const tap=tile=>hop(buildingAt(tile));
  /** A wave runs out from the hall, for a new level. */
  function cheer(){
    for(const [id,model]of placed){const [x,y]=parse(id.split('|')[0]);hop(model,{delay:320+Math.hypot(x-HALL.x,y-HALL.y)*130,height:.42});}
  }
  /** Marks free tiles by what they are worth, and previews one building. */
  function setMarks(list,preview=null){
    marks.clear();
    for(const {tile,tone}of list){const m=new THREE.Mesh(markGeometry,materials[tone]);m.position.copy(centre(tile));m.position.y=.02;m.renderOrder=2;marks.add(m);}
    const next=preview?`${preview.tile}|${preview.kind}`:'';
    if(next!==ghostKey){
      if(ghost){disposeModels(ghost);scene.remove(ghost);ghost=null;}ghostKey=next;
      if(preview){ghost=makeBuilding(preview.kind);ghost.position.copy(centre(preview.tile));ghost.traverse(o=>{if(o.isMesh){o.material.transparent=true;o.material.opacity=.72;o.castShadow=false;}});scene.add(ghost);}
    }
    draw();
  }
  /** Small pictures of each building for the tray, drawn once with this renderer. */
  function portraits(size=112){
    const set=new THREE.Scene();set.background=new THREE.Color(0xf1eedd);lights(set);
    const eye=new THREE.OrthographicCamera(-.7,.7,.7,-.7,.1,30);eye.position.set(5,5.2,6);eye.lookAt(0,.36,0);
    const ratio=renderer.getPixelRatio(),pictures={};
    try{
      renderer.setPixelRatio(1);renderer.setSize(size,size,false);
      for(const {id}of BUILDINGS){const model=makeBuilding(id);set.add(model);renderer.render(set,eye);pictures[id]=canvas.toDataURL('image/png');set.remove(model);disposeModels(model);}
    }finally{renderer.setPixelRatio(ratio);if(width&&height)renderer.setSize(width,height,false);}
    return pictures;
  }
  function draw(){
    if(disposed||failed||!width||document.hidden)return;
    try{renderer.render(scene,camera);}catch(error){fail(error);}
  }
  function frame(now){
    handle=0;if(disposed||failed||document.hidden)return;
    if(now-last>=1000/31){const dt=Math.min(.1,(now-last)/1000);last=now;step(now,dt);draw();}
    schedule();
  }
  function schedule(){if(!handle&&!disposed&&!failed&&!reducedMotion&&!document.hidden)handle=requestAnimationFrame(frame);}
  function fail(error){if(disposed||failed)return;failed=true;cancelAnimationFrame(handle);onError(error);}
  const lost=event=>{event.preventDefault();fail(new Error('The town picture was interrupted.'));},visible=()=>{last=performance.now();draw();schedule();};
  canvas.addEventListener('webglcontextlost',lost);document.addEventListener('visibilitychange',visible);
  const observer=new ResizeObserver(resize);observer.observe(host);resize();schedule();
  function dispose(){
    if(disposed)return;disposed=true;cancelAnimationFrame(handle);observer.disconnect();document.removeEventListener('visibilitychange',visible);canvas.removeEventListener('webglcontextlost',lost);
    marks.clear();markGeometry.dispose();for(const m of Object.values(materials))m.dispose();
    disposeModels(scene);sun.shadow.map?.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();placed.clear();hops.clear();villagers.length=0;
  }
  return {tap,cheer,setLand,setBuildings,setMarks,tileBox,portraits,dispose,getDiagnostics:()=>({buildings:placed.size,villagers:villagers.length,failed,disposed})};
}

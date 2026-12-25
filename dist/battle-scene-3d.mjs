import * as THREE from './vendor/three.module.js';
import {makeHero,makeTown,makeTree,makeRocks,animateHero,disposeModels,palette} from './models-3d.mjs';
import {TROOPS,FIGURES,figures} from './battle-plan.mjs';

// Draws a battle plan. Every pose is a function of the clock, so speed and skipping cannot change the result.
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>{n=clamp(n);return n*n*(3-2*n);};
const hash=n=>{let x=Math.imul(n+17,1664525)+1013904223|0;x^=x>>>13;x=Math.imul(x,374761393);x^=x>>>15;return (x>>>0)/4294967295;};
export const MARCH=1.3;
export const ROUND=2.35;
const STRIKE={bow:1.15,horse:.95,spear:.95};
const ENDING=1.5;
export const battleLength=plan=>MARCH+plan.rounds.length*ROUND+ENDING;
/** When each round starts and when its blows land. */
export const battleTimes=plan=>plan.rounds.map((r,i)=>({start:MARCH+i*ROUND,hit:MARCH+i*ROUND+STRIKE[r.troop]}));

const SIDES=['you','enemy'];
const facing={you:1,enemy:-1};
const SPACING=.44;

/** One geometry per soldier type, coloured per vertex, so a whole rank is one draw call. */
function merge(parts){
  const position=[],normal=[],colour=[];
  for(const {geometry,color,at=[0,0,0],turn=[0,0,0],scale=[1,1,1]} of parts){
    const g=geometry.index?geometry.toNonIndexed():geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at),new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),new THREE.Vector3(...scale)));
    const c=new THREE.Color(color);
    position.push(...g.attributes.position.array);normal.push(...g.attributes.normal.array);
    for(let i=0;i<g.attributes.position.count;i++)colour.push(c.r,c.g,c.b);
    g.dispose();geometry.dispose();
  }
  const out=new THREE.BufferGeometry();
  out.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  out.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  out.setAttribute('color',new THREE.Float32BufferAttribute(colour,3));
  return out;
}
const box=(w,h,d,color,at,turn)=>({geometry:new THREE.BoxGeometry(w,h,d),color,at,turn});
/** Soldiers face +Z and stand on y=0. */
function soldier(troop,cloth,trim){
  const parts=[],lift=troop==='horse'?.24:0;
  if(troop==='horse'){
    const coat=0x7a5638,mane=0x3d2c20;
    parts.push(box(.19,.19,.46,coat,[0,.31,0]),box(.13,.27,.13,coat,[0,.47,.24],[.45,0,0]),box(.11,.12,.22,coat,[0,.58,.34],[.25,0,0]),
      box(.04,.25,.09,mane,[0,.51,.17],[.45,0,0]),box(.05,.24,.06,mane,[0,.27,-.26],[-.3,0,0]),box(.21,.05,.2,cloth,[0,.42,-.03]));
    for(const x of [-.065,.065])for(const z of [-.17,.17])parts.push(box(.055,.24,.06,mane,[x,.11,z]));
  }else for(const x of [-.06,.06])parts.push(box(.075,.16,.1,palette.dark,[x,.08,0]));
  parts.push({geometry:new THREE.CylinderGeometry(.1,.145,.23,6),color:cloth,at:[0,.26+lift,0]},
    box(.24,.035,.19,trim,[0,.2+lift,0]),
    {geometry:new THREE.IcosahedronGeometry(.115,0),color:palette.skin,at:[0,.47+lift,.015]});
  if(troop==='bow'){
    parts.push({geometry:new THREE.ConeGeometry(.135,.17,6),color:cloth,at:[0,.565,-.015],turn:[-.15,0,0]});
    parts.push(box(.03,.17,.03,palette.wood,[.13,.36,.17],[.35,0,0]),box(.03,.17,.03,palette.wood,[.13,.23,.17],[-.35,0,0]),box(.055,.2,.055,palette.wood,[-.05,.32,-.14],[0,0,.25]));
  }else{
    parts.push({geometry:new THREE.CylinderGeometry(.07,.135,.1,6),color:palette.steel,at:[0,.555+lift,0]},box(.03,.07,.03,trim,[0,.63+lift,0]));
    if(troop==='spear')parts.push(box(.026,.9,.026,palette.wood,[.15,.47,.12],[.5,0,0]),{geometry:new THREE.ConeGeometry(.04,.13,4),color:palette.cream,at:[.15,.9,.355],turn:[.5,0,0]},
      {geometry:new THREE.CylinderGeometry(.115,.115,.035,6),color:cloth,at:[-.12,.28,.13],turn:[Math.PI/2,0,0]},{geometry:new THREE.IcosahedronGeometry(.032,0),color:trim,at:[-.12,.28,.155]});
    else parts.push(box(.026,.026,.72,palette.wood,[.15,.5,.24]),{geometry:new THREE.ConeGeometry(.035,.12,4),color:palette.cream,at:[.15,.5,.64],turn:[Math.PI/2,0,0]});
  }
  for(const x of [-.13,.13])parts.push(box(.055,.15,.065,cloth,[x,.3+lift,.045],[-.5,0,0]));
  return merge(parts);
}

/** Places in line for each type: spears in front, bows behind, horses on both wings. */
function formation(counts){
  const spots={spear:[],bow:[],horse:[]};
  const rows=(count,wide,front)=>Array.from({length:count},(_,i)=>{
    const row=Math.floor(i/wide),inRow=Math.min(wide,count-row*wide);
    return {depth:front+row*SPACING,across:((i%wide)-(inRow-1)/2)*SPACING};
  });
  spots.spear=rows(counts.spear,6,1.25);
  const spearRows=Math.ceil(counts.spear/6);
  spots.bow=rows(counts.bow,6,1.25+Math.max(1,spearRows)*SPACING+.12);
  const depth=Math.max(1,spearRows)+Math.ceil(counts.bow/6);
  spots.horse=Array.from({length:counts.horse},(_,i)=>{
    const wing=i%2?1:-1,n=Math.floor(i/2);
    return {depth:1.3+Math.floor(n/2)*.68,across:wing*(1.62+(n%2)*.42),wing};
  });
  return {spots,back:1.25+depth*SPACING+.45};
}

export function createBattleScene(host,plan,{reducedMotion=false,onTick=()=>{},onDone=()=>{},onError=()=>{}}={}){
  const underground=plan.record.terrain==='ruin',scene=new THREE.Scene(),sky=underground?0x1d2d30:0xe4ead8;
  scene.background=new THREE.Color(sky);scene.fog=new THREE.Fog(sky,17,34);
  const camera=new THREE.PerspectiveCamera(34,1,.1,80);
  let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'});}
  catch{throw new Error('This device cannot draw the battle.');}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText='display:block;width:100%;height:100%';
  renderer.domElement.setAttribute('role','img');renderer.domElement.setAttribute('aria-label',`${plan.record.you.name} against ${plan.record.enemy.name}`);
  host.append(renderer.domElement);

  scene.add(new THREE.HemisphereLight(underground?0xbfd6d2:0xfff5d8,0x69715a,underground?1.5:2.3));
  const sun=new THREE.DirectionalLight(0xfff0d0,3);sun.position.set(-4,9,5);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.05;
  Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8});scene.add(sun);

  const {record,rounds,sides}=plan,times=battleTimes(plan),length=battleLength(plan);
  const ground={forest:palette.grassDark,mountain:0xaaa489,ruin:0x5d6961}[record.terrain]||palette.grassLight;
  const solid=(geometry,color)=>{const m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.95,flatShading:true}));m.receiveShadow=true;scene.add(m);return m;};
  const field=solid(new THREE.CircleGeometry(40,48),ground);field.rotation.x=-Math.PI/2;
  const track=solid(new THREE.PlaneGeometry(30,1.5),underground?0x717a6c:0xc9b98f);track.rotation.x=-Math.PI/2;track.position.y=.006;

  // Scenery stays off the fighting lines.
  for(let i=0;i<34;i++){
    const across=(3.1+hash(i)*5)*(i%2?1:-1),along=(hash(i+90)-.5)*17;
    const wooded=!underground&&(record.terrain==='forest'||hash(i+40)<.45),rocky=underground?i%2===0:record.terrain==='mountain'&&i%3!==0;
    if(!wooded&&!rocky)continue;
    const prop=rocky?makeRocks(i):makeTree(i);prop.position.set(along,0,across);prop.scale.setScalar(rocky?1.3+hash(i+7):1.1+hash(i+7)*.6);scene.add(prop);
  }

  // Ranks. Horses take the wings so the charge has room.
  const armies={};
  const place=new THREE.Object3D(),tint=new THREE.Color(),white=new THREE.Color(1,1,1),hurt=new THREE.Color(2.2,1.5,1.3);
  const clothFor=key=>key==='you'?palette.jade:underground?0x8d9a92:record.city?.owner==='neutral'&&!record.enemy.id?palette.ochre:palette.rust;
  for(const key of SIDES){
    const start=sides[key].start,counts={};
    // Largest groups absorb rounding so the field never exceeds its figure limit.
    for(const k of TROOPS)counts[k]=figures(start[k]);
    while(TROOPS.reduce((n,k)=>n+counts[k],0)>FIGURES)counts[TROOPS.reduce((a,b)=>counts[a]>=counts[b]?a:b)]--;
    const line=formation(counts),groups={};
    for(const k of TROOPS){
      if(!counts[k])continue;
      const mesh=new THREE.InstancedMesh(soldier(k,clothFor(key),key==='you'?palette.gold:palette.cream),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true}),counts[k]);
      mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;scene.add(mesh);
      // How many are standing after each round, and so when each one falls.
      const alive=rounds.map(r=>r.after[key][k]>0?Math.max(1,Math.round(counts[k]*r.after[key][k]/start[k])):0);
      const order=Array.from({length:counts[k]},(_,i)=>i).sort((a,b)=>line.spots[k][a].depth-line.spots[k][b].depth||hash(a)-hash(b));
      const falls=new Array(counts[k]).fill(Infinity);
      order.forEach((figure,rank)=>{const gone=counts[k]-1-rank,round=alive.findIndex(n=>gone>=n);if(round>=0)falls[figure]=times[round].hit+hash(figure+31)*.3;});
      groups[k]={mesh,falls,spots:line.spots[k]};
    }
    const commander=record[key].id&&record[key].name&&!(key==='you'&&!record.you.commanderId)?makeHero({faction:key==='you'?'you':'enemy'}):null;
    if(commander&&underground&&key==='enemy')commander.traverse(o=>{if(o.isMesh)o.material.color.lerp(new THREE.Color(0xa9b3a4),.7);});
    if(commander){commander.scale.setScalar(1.15);commander.rotation.y=facing[key]*Math.PI/2;scene.add(commander);}
    armies[key]={groups,commander,back:line.back};
  }
  let oldTown=null,newTown=null;
  if(record.city){
    const holder=record.attacker==='you'?'enemy':'you',at=facing[holder]*-1*(armies[holder].back+1.7);
    const town=faction=>{const t=makeTown({faction,kind:record.city.kind});t.scale.setScalar(2.1);t.position.set(at,0,0);t.rotation.y=facing[holder]*Math.PI/2;scene.add(t);return t;};
    oldTown=town(record.city.owner==='you'?'you':record.city.owner==='neutral'?'neutral':'enemy');
    if(record.captured){newTown=town(record.captured);newTown.visible=false;}
  }

  const arrowCount=SIDES.reduce((n,k)=>n+(armies[k].groups.bow?.spots.length||0)*2,0);
  const arrows=new THREE.InstancedMesh(merge([box(.022,.022,.34,palette.wood,[0,0,0]),{geometry:new THREE.ConeGeometry(.035,.09,4),color:palette.cream,at:[0,0,.2],turn:[Math.PI/2,0,0]}]),new THREE.MeshStandardMaterial({vertexColors:true}),Math.max(1,arrowCount));
  arrows.frustumCulled=false;scene.add(arrows);
  const DUST=26,dust=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.13,0),new THREE.MeshStandardMaterial({color:0xe6dbbb,transparent:true,opacity:.75,flatShading:true}),DUST);
  dust.frustumCulled=false;scene.add(dust);

  function pose(key,k,i,t){
    const g=armies[key].groups[k],spot=g.spots[i],dir=facing[key],seed=i+(key==='you'?0:200);
    let x=-dir*spot.depth,z=spot.across,y=0,lean=0;
    const march=1-ease(t/(MARCH*.85));x-=dir*march*3.2;
    let step=march>.02;
    rounds.forEach((round,n)=>{
      const local=t-times[n].start,delay=hash(seed)*.13;
      if(local<0||local>ROUND)return;
      if(round.troop==='bow'&&k==='bow')lean-=.32*ease((local-delay)/.25)*(1-ease((local-.5-delay)/.2));
      if(round.troop===k&&k!=='bow'){
        const strike=STRIKE[k],out=ease((local-delay)/(strike-.1)),back=ease((local-strike-.25)/.8),go=out*(1-back);
        // Spears meet at the middle. Horses sweep in from the wings.
        const reach=k==='horse'?spot.depth+.45:Math.max(.2,spot.depth-.42-(spot.depth-1.25)*.35);
        x+=dir*reach*go;if(k==='horse')z*=1-.42*go;
        step||=(out>0&&out<1)||(back>0&&back<1);
        if(k==='spear')lean+=.45*Math.max(0,Math.sin((local-strike+.25)*13))*(local>strike-.25&&local<strike+.35?1:0);
        else lean+=.12*go;
      }
      const flinch=local-STRIKE[round.troop];
      if(flinch>0&&flinch<.35&&round.hits[key].troops[k]){x-=dir*.13*Math.sin(flinch/.35*Math.PI);lean-=.2*Math.sin(flinch/.35*Math.PI);}
    });
    if(step)y=Math.abs(Math.sin(t*13+seed))*(k==='horse'?.13:.07);
    else y=Math.abs(Math.sin(t*2.4+seed))*.012;
    let size=1;
    const down=t-g.falls[i];
    if(down>0){const fall=ease(down/.35);lean=-1.45*fall;y=.05*fall+Math.sin(clamp(down/.35)*Math.PI)*.18;x-=dir*.3*fall;size=1-ease((down-.75)/.35);}
    else{
      const cheer=t-(length-ENDING+.2);
      if(cheer>0&&winner()===key)y+=Math.abs(Math.sin(cheer*8+seed))*.2;
    }
    return {x,y,z,lean,size};
  }
  const winner=()=>plan.outcome==='victory'?'you':plan.outcome==='defeat'?'enemy':null;

  function draw(t){
    for(const key of SIDES){
      const army=armies[key],dir=facing[key];
      for(const k of TROOPS){
        const g=army.groups[k];if(!g)continue;
        const flash=rounds.some((r,n)=>r.hits[key].troops[k]&&t>times[n].hit&&t<times[n].hit+.16);
        for(let i=0;i<g.spots.length;i++){
          const p=pose(key,k,i,t);
          place.position.set(p.x,p.y,p.z);place.rotation.set(0,dir*Math.PI/2,0);place.rotateX(p.lean);place.scale.setScalar(Math.max(.0001,p.size));place.updateMatrix();
          g.mesh.setMatrixAt(i,place.matrix);g.mesh.setColorAt(i,tint.copy(flash?hurt:white));
        }
        g.mesh.instanceMatrix.needsUpdate=true;g.mesh.instanceColor.needsUpdate=true;
      }
      if(army.commander){
        const c=army.commander,march=1-ease(t/(MARCH*.85));
        c.position.set(-dir*(army.back+march*3.2),0,0);
        const lost=key==='you'?Boolean(record.fallen):!sides.enemy.after,last=times.at(-1)?.hit||0;
        const drop=lost?ease((t-last-.45)/.5):0;c.rotation.set(0,dir*Math.PI/2,0);c.rotateX(-1.45*drop);c.position.y=.06*drop;
        animateHero(c,t,{walking:march>.02,learning:winner()===key&&t>length-ENDING+.2});
      }
    }
    // Volleys: two arrows an archer, landing as the damage lands.
    let a=0;
    rounds.forEach((round,n)=>{
      if(round.troop!=='bow')return;
      for(const key of SIDES){
        const g=armies[key].groups.bow;if(!g)continue;const dir=facing[key],foe=armies[key==='you'?'enemy':'you'];
        const targets=TROOPS.flatMap(k=>foe.groups[k]?.spots||[]);
        for(let i=0;i<g.spots.length*2;i++){
          const spot=g.spots[i%g.spots.length],loose=times[n].start+.42+hash(i+3)*.13+(i>=g.spots.length?.12:0),p=(t-loose)/(times[n].hit-loose+hash(i)*.12);
          const to=targets[Math.floor(hash(i+(key==='you'?5:77))*targets.length)]||{depth:1.5,across:0};
          if(p<=0||p>=1.35)place.scale.setScalar(.0001);
          else{
            const q=Math.min(1,p),height=1.9;
            place.scale.setScalar(1);
            place.position.set(-dir*spot.depth+dir*(spot.depth+to.depth)*q,.45*(1-q)+Math.sin(q*Math.PI)*height+.12*q,spot.across+(to.across-spot.across)*q);
            place.rotation.set(0,dir*Math.PI/2,0);place.rotateX(-Math.atan2(Math.cos(q*Math.PI)*height*Math.PI,spot.depth+to.depth));
          }
          place.updateMatrix();arrows.setMatrixAt(a++,place.matrix);
        }
      }
    });
    arrows.instanceMatrix.needsUpdate=true;
    // Dust where the lines meet.
    const clash=rounds.findIndex((r,n)=>r.troop!=='bow'&&t>times[n].hit-.12&&t<times[n].hit+.75);
    for(let i=0;i<DUST;i++){
      const p=clash<0?1:(t-times[clash].hit+.12-hash(i)*.15)/.7;
      if(p<=0||p>=1)place.scale.setScalar(.0001);
      else{place.position.set((hash(i+8)-.5)*(1.2+p),.1+p*.55*hash(i+4),(i/DUST-.5)*3.4);place.rotation.set(i,p*2,0);place.scale.setScalar((.6+hash(i))*Math.sin(p*Math.PI)*1.3+.0001);}
      place.updateMatrix();dust.setMatrixAt(i,place.matrix);
    }
    dust.instanceMatrix.needsUpdate=true;
    if(newTown){
      const turned=t>length-ENDING+.25,pop=clamp((t-length+ENDING-.25)/.45);
      oldTown.visible=!turned;newTown.visible=turned;newTown.scale.setScalar(2.1*(1+Math.sin(pop*Math.PI)*.12));
    }
    renderer.render(scene,camera);
  }

  // Upright phones look along the field with the player's army nearest. Wide screens look across it.
  function frame(){
    const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight),aspect=width/height,upright=aspect<1;
    renderer.setSize(width,height,false);
    const reach=Math.max(armies.you.back+(record.city&&record.attacker==='enemy'?2.4:.6),armies.enemy.back+(record.city&&record.attacker==='you'?2.4:.6),3.4);
    const mid=record.city?(record.attacker==='you'?.75:-.75):0;
    const angle=upright?.2:1.25,pitch=upright?.78:.6;
    const half=THREE.MathUtils.degToRad(camera.fov/2);
    // Far enough that both the length and the width of the field fit.
    const long=reach*(upright?.86:1),wide=upright?3.35:reach+.5;
    const distance=Math.max(long/Math.tan(half)*(upright?.92:.62),wide/(Math.tan(half)*aspect));
    camera.aspect=aspect;camera.updateProjectionMatrix();
    camera.position.set(mid-Math.cos(angle)*Math.cos(pitch)*distance,Math.sin(pitch)*distance,Math.sin(angle)*Math.cos(pitch)*distance);
    camera.lookAt(mid,.2,0);
    scene.fog.near=distance+6;scene.fog.far=distance+26;
  }
  const point=new THREE.Vector3();
  /** Screen position of a troop type, for damage numbers. */
  function locate(key,k){
    const g=armies[key].groups[k];if(!g?.spots.length)return null;
    const n=g.spots.length,x=g.spots.reduce((s,p)=>s+p.depth,0)/n,z={horse:g.spots[0].across,spear:-.6,bow:.75}[k];
    point.set(-facing[key]*x,.9,z).project(camera);
    return {x:(point.x+1)/2*host.clientWidth,y:(1-point.y)/2*host.clientHeight};
  }

  let time=reducedMotion?length:0,speed=1,last=null,request=0,frames=0,done=false,disposed=false;
  const stop=()=>{if(request)cancelAnimationFrame(request);request=0;};
  function finish(){if(done||disposed)return;done=true;stop();time=length;draw(time);frames++;onTick(time);onDone();}
  function tick(now){
    request=0;if(disposed||done)return;
    if(last!==null)time+=Math.min(.1,(now-last)/1000)*speed;
    last=now;
    if(time>=length){finish();return;}
    draw(time);frames++;onTick(time);
    request=requestAnimationFrame(tick);
  }
  const visibility=()=>{if(disposed||done)return;last=null;if(document.hidden)stop();else if(!request)request=requestAnimationFrame(tick);};
  const lost=event=>{event.preventDefault();if(disposed)return;stop();done=true;onError();};
  const observer=new ResizeObserver(()=>{if(disposed)return;frame();if(done)draw(time);});
  observer.observe(host);document.addEventListener('visibilitychange',visibility);renderer.domElement.addEventListener('webglcontextlost',lost);
  frame();
  if(reducedMotion)queueMicrotask(finish);else{draw(0);if(!document.hidden)request=requestAnimationFrame(tick);}
  return {
    locate,finish,
    setSpeed(n){speed=n;},
    /** Draw one moment and hold it. For checks. */
    seek(t){stop();time=t;draw(t);onTick(t);},
    dispose(){
      if(disposed)return;disposed=true;stop();observer.disconnect();
      document.removeEventListener('visibilitychange',visibility);renderer.domElement.removeEventListener('webglcontextlost',lost);
      scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();});disposeModels(scene);sun.shadow.map?.dispose();
      renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
    },
    getDiagnostics:()=>({frames,time,length,done,disposed,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles})
  };
}

import {knowledgeLabel} from './knowledge.mjs';
import {holdsGround,movementOverlay} from './movement-overlay.mjs';
import * as THREE from './vendor/three.module.js';
import {palette, makeTile, makeTree, makeRocks, makeTown, makeBridge, makeHero, animateHero, disposeModels} from './models-3d.mjs';
import {createMissionMarkers} from './mission-markers.mjs';
import {missionsView} from './missions.mjs';
import {createMapLife} from './map-life.mjs';
import {settlementInfluence,settlementColor,settlementOwnerLabel} from './map-view.mjs';

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const ease = t => t * t * (3 - 2 * t);
const key = (x, y) => `${x},${y}`;
const DEFAULT_ROTATION = Math.PI * .235;

/** Presentation only: the supplied campaign state is never mutated. */
export function createScene(host, {onTileSelect = () => {}, reducedMotion = false, onError = () => {}} = {}) {
  if (!(host instanceof HTMLElement)) throw new Error('The 3D map needs a container.');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({antialias:true, alpha:false, powerPreference:'high-performance'});
  } catch {
    throw new Error('This browser could not start the 3D map. The campaign can use its 2D map.');
  }
  const canvas = renderer.domElement;
  canvas.className = 'realm-3d-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Three-dimensional realm. Tap a tile to inspect it. Drag or use arrow keys to pan; pinch or use plus and minus to zoom.');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline-offset:-4px;';
  host.append(canvas);
  const labelLayer=document.createElement('div');
  labelLayer.className='realm-map-labels';labelLayer.setAttribute('aria-hidden','true');
  labelLayer.style.cssText='position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:2;';
  host.append(labelLayer);
  const goalPin=document.createElement('div');
  goalPin.className='map-goal';goalPin.hidden=true;goalPin.setAttribute('aria-hidden','true');
  goalPin.innerHTML='<svg viewBox="0 0 36 48"><path d="M18 46C7 31 3 25 3 17a15 15 0 0 1 30 0c0 8-4 14-15 29Z"/><path class="map-goal-star" d="m18 8 2.7 6 6.5.6-4.9 4.3 1.4 6.4-5.7-3.3-5.7 3.3 1.4-6.4-4.9-4.3 6.500-.6Z"/></svg>';
  host.append(goalPin);
  const movementLayer=document.createElementNS('http://www.w3.org/2000/svg','svg');
  movementLayer.classList.add('realm-movement-overlay');movementLayer.setAttribute('aria-hidden','true');
  movementLayer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden;z-index:3;';
  host.append(movementLayer);
  let movementOptions=null,movementInk='';
  function layoutMovement(){
    const ink=movementOptions?movementOverlay({...movementOptions,known:isKnown,project:(x,y)=>{
      const p=world(x,y),v=new THREE.Vector3(p.x,floorY(x,y)+.06,p.z).project(camera);
      return {x:(v.x*.5+.5)*width,y:(-v.y*.5+.5)*height};
    }}):'';
    if(ink!==movementInk){movementLayer.innerHTML=ink;movementInk=ink;}
    movementLayer.setAttribute('viewBox',`0 0 ${width} ${height}`);
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0xe8e5d9);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8e5d9);
  scene.fog = new THREE.Fog(0xe8e5d9, 34, 60);
  const camera = new THREE.OrthographicCamera(-9, 9, 7, -7, .1, 100);
  const ambient = new THREE.HemisphereLight(0xfff6df, 0x637c66, 2.35);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xffefcf, 3.15);
  sun.position.set(-7, 13, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(window.innerWidth < 700 ? 512 : 1024, window.innerWidth < 700 ? 512 : 1024);
  Object.assign(sun.shadow.camera, {left:-12, right:12, top:12, bottom:-12, near:1, far:38});
  sun.shadow.normalBias = .035;
  sun.shadow.bias = -.00035;
  sun.shadow.radius = 3;
  scene.add(sun);
  scene.add(new THREE.DirectionalLight(0xcce4ed, .65));

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({color:0xe8e5d9, roughness:1}));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.84;
  ground.receiveShadow = true;
  scene.add(ground);
  let board = new THREE.Group();
  const towns = new Map(), entities = new Map(), landmarks = new Map();
  const actorLayer = new THREE.Group();
  const townLayer = new THREE.Group();
  const landmarkLayer = new THREE.Group();
  let influenceLayer = new THREE.Group(), influenceTiles=[], borderSegmentCount=0;
  let goal=null, clear={top:0,bottom:0,right:0};
  let labelRecords=[], visibleLabelIds=[], labelDetail='compact';
  let overlays = new THREE.Group();
  const hover = makeOutline(0xf6df99, .91, .85);
  hover.visible = false;
  hover.renderOrder = 20;
  scene.add(board, actorLayer, townLayer, landmarkLayer, influenceLayer, overlays, hover);
  let hitTiles = [], bridges = new Set(), mapSize = 11, boardKey = '', activeRing = null;
  let fogEnabled = false, knownTiles = new Set(), unknownTiles = new Set();
  let tileMetadata = new Map(), tileLabels = new Map();
  let disposed = false, failed = false, frames = 0, frameHandle = 0, lastFrame = 0;
  let rotation = DEFAULT_ROTATION, zoomLevel = 1, width = 1, height = 1;
  const focusTarget = new THREE.Vector3(0, 0, 0);
  const movements = new Map(), bounces = new Map();
  const life = reducedMotion ? null : createMapLife();
  if(life)scene.add(life.group);
  const pointers = new Map(), pointerPosition = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0,1,0), 0);
  const raycaster = new THREE.Raycaster();
  const createdAt = performance.now();
  let hiddenAt = document.hidden ? createdAt : null;
  let intro = reducedMotion ? null : {start:createdAt, duration:1100};

  function makeOutline(color, size = .9, opacity = 1) {
    const h = size / 2;
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-h,0,-h),new THREE.Vector3(h,0,-h),new THREE.Vector3(h,0,h),new THREE.Vector3(-h,0,h)
    ]);
    return new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({color, transparent:opacity < 1, opacity, depthWrite:false}));
  }
  function world(x, y) { return {x:x - (mapSize - 1) / 2, z:y - (mapSize - 1) / 2}; }
  function floorY(x, y) { return bridges.has(key(x,y)) ? .24 : .025; }
  function isKnown(x, y) { return !fogEnabled || knownTiles.has(key(x,y)); }
  function updateCamera(now = performance.now()) {
    const edge = Math.max(1, (mapSize - 1) / 2 + .75);
    focusTarget.x = clamp(focusTarget.x, -edge, edge);
    focusTarget.z = clamp(focusTarget.z, -edge, edge);
    const introOffset = intro ? -.14 * (1 - ease(clamp((now - intro.start) / intro.duration, 0, 1))) : 0;
    if (intro && now - intro.start >= intro.duration) intro = null;
    const a = rotation + introOffset;
    camera.position.set(focusTarget.x + Math.sin(a) * 17, 17, focusTarget.z + Math.cos(a) * 17);
    camera.lookAt(focusTarget.x, .1, focusTarget.z);
    camera.zoom = zoomLevel;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }
  function resize(shouldRender = true) {
    if (disposed || failed) return;
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    // Grow the explorable world, not the amount crammed into a phone viewport.
    const framingSize = Math.min(mapSize, 11);
    const span = Math.max(framingSize * .60, framingSize * .80 / aspect);
    camera.left = -span * aspect;
    camera.right = span * aspect;
    camera.top = span;
    camera.bottom = -span;
    updateCamera();
    if(shouldRender !== false)renderNow();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  // Terrain is static between map changes. Batch matching materials across all
  // tiles so mobile GPUs do not submit one draw call for every tiny prop.
  function batchBoard() {
    board.updateMatrixWorld(true);
    const batches = new Map();
    board.traverse(object => {
      if (!object.isMesh || object.userData.tile || Array.isArray(object.material)) return;
      const material = object.material;
      const signature = [material.type, material.color?.getHexString(), material.roughness, material.metalness, material.transparent, material.opacity, material.side, material.flatShading].join('|');
      let batch = batches.get(signature);
      if (!batch) {batch={material:material.clone(), positions:[], normals:[], length:0, cast:false, receive:false};batches.set(signature,batch);}
      const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
      geometry.applyMatrix4(object.matrixWorld);
      batch.positions.push(geometry.attributes.position.array);
      batch.normals.push(geometry.attributes.normal.array);
      batch.length += geometry.attributes.position.array.length;
      batch.cast ||= object.castShadow;batch.receive ||= object.receiveShadow;
      geometry.dispose();
    });
    for (const tile of hitTiles) board.remove(tile);
    disposeModels(board);board.clear();
    for (const batch of batches.values()) {
      const positions=new Float32Array(batch.length),normals=new Float32Array(batch.length);
      let offset=0;
      for(let i=0;i<batch.positions.length;i++){positions.set(batch.positions[i],offset);normals.set(batch.normals[i],offset);offset+=batch.positions[i].length;}
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));geometry.computeBoundingSphere();
      const mesh=new THREE.Mesh(geometry,batch.material);mesh.castShadow=batch.cast;mesh.receiveShadow=batch.receive;board.add(mesh);
    }
    for(const tile of hitTiles)board.add(tile);
  }
  function buildBoard(s) {
    disposeModels(board);
    scene.remove(board);
    board = new THREE.Group();
    scene.add(board);
    hitTiles = [];
    bridges = new Set();
    mapSize = s.mapSize || 11;
    const index = new Map(s.map.map(t => [key(t.x,t.y),t]));
    const occupied = new Set([...(s.cities || []),...(s.pois || [])].filter(c=>isKnown(c.x,c.y)).map(c => key(c.x,c.y)));
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(mapSize + .14, .45, mapSize + .14), new THREE.MeshStandardMaterial({color:0x665b3f,roughness:.92}));
    plinth.position.y = -.46;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    board.add(plinth);
    const base = new THREE.Mesh(new THREE.BoxGeometry(mapSize + .26, .10, mapSize + .26), new THREE.MeshStandardMaterial({color:0x383f31,roughness:.9}));
    base.position.y = -.735;
    base.castShadow = true;
    board.add(base);
    const hitGeometry = new THREE.PlaneGeometry(1,1);
    const hitMaterial = new THREE.MeshBasicMaterial({visible:false, side:THREE.DoubleSide});
    for (const t of s.map) {
      const p = world(t.x,t.y), seed = t.x * 131 + t.y * 37;
      const known = isKnown(t.x,t.y);
      const bridge = known && Boolean(t.bridge || (t.road && t.terrain !== 'water' && isKnown(t.x,t.y-1) && isKnown(t.x,t.y+1) && index.get(key(t.x,t.y-1))?.terrain === 'water' && index.get(key(t.x,t.y+1))?.terrain === 'water'));
      if (bridge) bridges.add(key(t.x,t.y));
      const model = known ? makeTile(bridge ? 'water' : t.terrain, {road:bridge ? false : Boolean(t.road),seed}) : new THREE.Mesh(new THREE.BoxGeometry(.962,.20,.962),new THREE.MeshStandardMaterial({color:0x829184,roughness:1,flatShading:true}));
      if(!known){model.geometry.translate(0,-.10,0);model.receiveShadow=true;model.castShadow=true;}
      model.position.set(p.x,0,p.z);
      board.add(model);
      if (bridge) {const b = makeBridge();b.position.set(p.x,0,p.z);board.add(b);}
      const target = new THREE.Mesh(hitGeometry, hitMaterial);
      target.rotation.x = -Math.PI / 2;
      target.position.set(p.x,bridge ? .26 : .04,p.z);
      target.userData.tile = {x:t.x,y:t.y};
      board.add(target);
      hitTiles.push(target);
      if (!known || occupied.has(key(t.x,t.y))) continue;
      if (t.terrain === 'forest') {
        const tree = makeTree(seed);
        tree.position.set(p.x-.18,0,p.z-.15);
        tree.scale.setScalar(.82 + (seed % 3)*.06);
        board.add(tree);
        if (!t.road) {const other=makeTree(seed+17);other.position.set(p.x+.23,0,p.z+.21);other.scale.setScalar(.59);board.add(other);}
      } else if (t.terrain === 'mountain') {
        const rocks = makeRocks(seed);
        rocks.position.set(p.x,0,p.z);
        rocks.scale.set(1.18,1.8+(seed%3)*.18,1.18);
        board.add(rocks);
      } else if (t.terrain === 'plain' && !t.road && seed % 7 === 0) {
        const rock = makeRocks(seed);
        rock.scale.setScalar(.24);
        rock.position.set(p.x+.25,0,p.z-.28);
        board.add(rock);
      }
    }
    // Tiny gold corner studs make the map read as a physical tabletop object.
    const studGeometry = new THREE.CylinderGeometry(.045,.045,.035,6);
    const studMaterial = new THREE.MeshStandardMaterial({color:palette.gold || 0xb99c58,metalness:.5,roughness:.55});
    const edge = mapSize / 2;
    for (const x of [-edge,edge]) for (const z of [-edge,edge]) {
      const stud = new THREE.Mesh(studGeometry,studMaterial);
      stud.position.set(x,-.205,z);
      board.add(stud);
    }
    batchBoard();
    resize(false);
  }
  function updateTowns(s) {
    const retained = new Set();
    for (const c of s.cities || []) {
      if(!isKnown(c.x,c.y))continue;
      retained.add(c.id);
      const district=s.realm?.towns?.[c.id];
      const signature = `${district?.built?.join(',')||''}|${district?.project?.id||''}|${mapSize}|${c.owner}|${c.specialty}|${c.x},${c.y}|${bridges.has(key(c.x,c.y))?1:0}`;
      let record = towns.get(c.id);
      if (record?.signature !== signature) {
        if (record) {townLayer.remove(record.model);disposeModels(record.model);}
        const model = makeTown({buildings:district?.built||[],project:Boolean(district?.project),specialty:c.specialty,faction:c.owner==='you'?'you':c.owner==='neutral'?'neutral':'enemy',kind:c.specialty==='fortress'||c.id.includes('keep')?'keep':'town'});
        const p = world(c.x,c.y);
        model.userData.pickTile={x:c.x,y:c.y};
        // Settlements sit a little back on their tile, leaving the foreground for armies.
        model.position.set(p.x,bridges.has(key(c.x,c.y)) ? .24 : 0,p.z-.05);
        model.scale.setScalar(bridges.has(key(c.x,c.y)) ? .65 : .92);
        townLayer.add(model);
        record = {model,signature};
        towns.set(c.id,record);
      }
    }
    for (const [id,record] of towns) if (!retained.has(id)) {townLayer.remove(record.model);disposeModels(record.model);towns.delete(id);}
  }
  /** What stands on a tile, with the size it rests at. */
  function standing(x, y) {
    const here=[];
    for(const {model}of [...towns.values(),...landmarks.values(),...entities.values()]){const t=model.userData.pickTile;if(t?.x===x&&t?.y===y)here.push(model);}
    return here;
  }
  function bounce(model, kind) {
    if(reducedMotion||disposed||failed)return;
    const rest=bounces.get(model)?.rest??model.scale.x;
    bounces.set(model,{rest,kind,start:performance.now(),landed:kind!=='drop',ground:bounces.get(model)?.ground??model.position.y});schedule();
  }
  /** Answer a tap: whatever is on the tile squashes and springs back. */
  function pulse(x, y) {for(const model of standing(x,y))bounce(model,'tap');}
  /** A town arrives under a new banner: it falls into place and raises dust. */
  function land(cityId) {const record=towns.get(cityId);if(record)bounce(record.model,'drop');}
  function applyBounces(now) {
    for(const [model,b]of bounces){
      const length=b.kind==='drop'?620:360,t=(now-b.start)/length,settle=b.kind==='drop'?.45:0;
      if(t>=1||!model.parent){model.scale.setScalar(b.rest);if(b.kind==='drop')model.position.y=b.ground;bounces.delete(model);continue;}
      const p=(t-settle)/(1-settle),squash=p<0?-.1:Math.sin(p*Math.PI*3)*.2*(1-p);
      model.scale.set(b.rest*(1+squash*.6),b.rest*(1-squash),b.rest*(1+squash*.6));
      if(b.kind!=='drop')continue;
      model.position.y=b.ground+(p<0?1.5*(1-(t/settle)**2):0);
      if(p>=0&&!b.landed){b.landed=true;life?.dust(model.position.x,b.ground,model.position.z+.1,{count:12,size:1.9});}
    }
  }
  function makeLandmark(poi) {
    const model=new THREE.Group();model.name=`landmark-${poi.type}`;
    const materials=new Map();
    const material=color=>{if(!materials.has(color)){const c=new THREE.Color(color);if(poi.done)c.lerp(new THREE.Color(palette.stoneDark),.64);materials.set(color,new THREE.MeshStandardMaterial({color:c,roughness:.94,flatShading:true}));}return materials.get(color);};
    const add=(geometry,color,x=0,y=0,z=0)=>{const mesh=new THREE.Mesh(geometry,material(color));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;model.add(mesh);return mesh;};
    const box=(w,h,d,color,x=0,y=0,z=0)=>add(new THREE.BoxGeometry(w,h,d),color,x,y,z);
    const stone=palette.stone,cream=palette.cream,wood=palette.wood,jade=palette.jade,gold=palette.gold;
    // Each silhouette is intentionally distinct even before opening its HUD.
    if(poi.type==='shrine'){
      box(.62,.08,.58,stone,0,.04,0);
      for(const x of [-.23,.23])box(.075,.48,.075,cream,x,.31,0);
      box(.69,.09,.18,jade,0,.57,0);
      const roof=add(new THREE.ConeGeometry(.46,.16,4),jade,0,.69,0);roof.rotation.y=Math.PI/4;roof.scale.z=.50;
      box(.17,.15,.16,cream,0,.145,.10);
      add(new THREE.OctahedronGeometry(.09),gold,0,.29,.10);
    }else if(poi.type==='watchtower'){
      for(const x of [-.19,.19])for(const z of [-.19,.19])box(.055,.75,.055,wood,x,.375,z);
      box(.52,.075,.52,wood,0,.71,0);
      for(const x of [-.24,.24])box(.04,.15,.52,cream,x,.81,0);
      for(const z of [-.24,.24])box(.52,.15,.04,cream,0,.81,z);
      box(.025,.40,.025,wood,0,1,0);
      box(.22,.15,.025,jade,.11,1.08,0);
      for(let i=0;i<4;i++)box(.25,.025,.025,cream,0,.17+i*.12,.22);
    }else if(poi.type==='ruin'){
      box(.68,.06,.58,stone,0,.03,0);
      for(const [x,h] of [[-.23,.49],[.23,.38]])add(new THREE.CylinderGeometry(.09,.11,h,6),cream,x,h/2+.06,0);
      const lintel=box(.50,.12,.17,stone,-.035,.57,0);lintel.rotation.z=.13;
      const fallen=add(new THREE.DodecahedronGeometry(.15,0),stone,.22,.15,.23);fallen.scale.set(1.2,.6,.8);
      box(.15,.025,.19,gold,-.04,.075,.18);
    }else if(poi.type==='caravan'){
      box(.56,.15,.35,wood,0,.28,0);
      box(.48,.27,.33,cream,0,.49,0);
      const cover=add(new THREE.CylinderGeometry(.20,.20,.52,6,1,false,0,Math.PI),jade,0,.64,0);cover.rotation.z=Math.PI/2;
      for(const x of [-.21,.21])for(const z of [-.22,.22]){const wheel=add(new THREE.CylinderGeometry(.12,.12,.055,8),wood,x,.16,z);wheel.rotation.x=Math.PI/2;}
      box(.34,.035,.035,wood,.41,.25,0);
      box(.16,.16,.16,gold,-.41,.08,.16);
    }else return model;
    const ring=new THREE.Mesh(new THREE.RingGeometry(.41,.445,32),new THREE.MeshBasicMaterial({color:poi.done?0x77877b:gold,transparent:true,opacity:poi.done ? .45 : .8,side:THREE.DoubleSide,depthWrite:false}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.018;model.add(ring);
    if(poi.done){
      const tickA=box(.055,.19,.035,jade,.31,.70,.22);tickA.rotation.z=.65;
      const tickB=box(.055,.29,.035,jade,.43,.73,.22);tickB.rotation.z=-.57;
    }
    return model;
  }
  function updateLandmarks(s) {
    const retained=new Set();
    for(const poi of s.pois||[]){
      if(!isKnown(poi.x,poi.y))continue;
      retained.add(poi.id);
      const signature=`${mapSize}|${poi.type}|${poi.x},${poi.y}|${Boolean(poi.done)}`;
      let record=landmarks.get(poi.id);
      if(record?.signature!==signature){
        if(record){landmarkLayer.remove(record.model);disposeModels(record.model);}
        const model=makeLandmark(poi),p=world(poi.x,poi.y);model.userData.pickTile={x:poi.x,y:poi.y};model.position.set(p.x,floorY(poi.x,poi.y)-.025,p.z);
        landmarkLayer.add(model);record={model,signature,done:Boolean(poi.done),type:poi.type};landmarks.set(poi.id,record);
      }
    }
    for(const[id,record]of landmarks)if(!retained.has(id)){landmarkLayer.remove(record.model);disposeModels(record.model);landmarks.delete(id);}
  }
  const missionMarkers=createMissionMarkers({layer:landmarkLayer,world,floorY,isKnown});
  function updateMetadata(s) {
    tileMetadata=new Map();tileLabels=new Map();
    const describe=(x,y,id,value,label)=>{const k=key(x,y),metadata=tileMetadata.get(k)||{};metadata[id]=value;tileMetadata.set(k,metadata);const previous=tileLabels.get(k);tileLabels.set(k,previous?`${previous} · ${label}`:label);};
    for(const c of s.cities||[])if(isKnown(c.x,c.y))describe(c.x,c.y,'cityId',c.id,[c.name,knowledgeLabel(s,'cities',c.id)].filter(Boolean).join(' · '));
    for(const poi of s.pois||[])if(isKnown(poi.x,poi.y))describe(poi.x,poi.y,'poiId',poi.id,`${poi.name} · ${poi.type}${poi.done?' · visited':''}`);
    for(const m of missionsView(s))if(!m.travelling&&isKnown(m.x,m.y))describe(m.x,m.y,'missionId',m.id,`${m.title} · mission`);
    for(const army of s.armies||[])if(army.hp>0){const commander=(s.people||[]).find(p=>p.id===army.leaderId);describe(army.x,army.y,'armyId',army.id,`${commander?.name||'Friendly'} army${s.knowledge?' · '+knowledgeLabel(s,'armies',army.id):''}`);}
  }
  function updateInfluence(s) {
    scene.remove(influenceLayer);disposeModels(influenceLayer);influenceLayer=new THREE.Group();scene.add(influenceLayer);
    const influence=settlementInfluence(s,isKnown),batches=new Map();
    influenceTiles=influence.tiles.map(t=>key(t.x,t.y));borderSegmentCount=influence.edges.length;
    for(const edge of influence.edges){
      const a=world(edge.a.x,edge.a.y),b=world(edge.b.x,edge.b.y),points=batches.get(edge.owner)||[];
      points.push(new THREE.Vector3(a.x,.065,a.z),new THREE.Vector3(b.x,.065,b.z));batches.set(edge.owner,points);
    }
    for(const [owner,points]of batches){
      const line=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineDashedMaterial({color:settlementColor(owner),dashSize:.16,gapSize:.08,transparent:true,opacity:.85,depthWrite:false}));
      line.computeLineDistances();line.renderOrder=2;influenceLayer.add(line);
    }
  }
  function updateLabels(s) {
    labelLayer.replaceChildren();labelRecords=[];
    const add=(item,kind,owner='')=>{
      const node=document.createElement('div'),name=document.createElement('span'),detail=document.createElement('small');
      node.className=`realm-map-label realm-map-label-${kind}`;node.dataset.locationId=item.id;node.dataset.locationKind=kind;
      node.style.cssText=`position:absolute;transform:translate(-50%,-50%);pointer-events:none;box-sizing:border-box;max-width:155px;border:1px solid ${settlementColor(owner||'neutral')}99;border-radius:5px;background:#fbf8ede8;color:#294d40;padding:4px 7px;box-shadow:0 2px 5px #334b3320;text-align:center;font:11px/1.2 Arial,sans-serif;white-space:nowrap;`;
      name.style.cssText='display:block;overflow:hidden;text-overflow:ellipsis;';
      detail.style.cssText=`display:block;font:12px/1.2 Arial,sans-serif;margin-top:3px;color:${settlementColor(owner||'neutral')};`;
      node.append(name,detail);labelLayer.append(node);
      const symbol=kind==='city'?'':({ruin:'◇',shrine:'✣',watchtower:'△',caravan:'▣',Mission:'!'}[item.type]||'◇');
      labelRecords.push({node,name,detail,id:item.id,kind,x:item.x,y:item.y,text:item.name,symbol,owner,caption:kind==='city'?settlementOwnerLabel(s,owner)+(s.knowledge?.observed?.[`cities:${item.id}`]?` · Year ${s.knowledge.observed[`cities:${item.id}`].year}`:''):item.type==='ruin'&&item.dungeon?item.done?`Opens year ${item.dungeon.opens}`:'Dungeon':item.done?'Visited':item.type,done:Boolean(item.done)});
    };
    const first=c=>goal&&c.x===goal.x&&c.y===goal.y?2:c.owner==='you'?1:0;
    for(const city of [...(s.cities||[])].sort((a,b)=>first(b)-first(a)))if(isKnown(city.x,city.y))add(city,'city',city.owner);
    for(const m of missionsView(s))if(!m.travelling&&isKnown(m.x,m.y))add({id:m.id,x:m.x,y:m.y,name:m.title,type:'Mission'},'landmark');
    for(const poi of [...(s.pois||[])].sort((a,b)=>first(b)-first(a)||Number(Boolean(a.done))-Number(Boolean(b.done))))if(isKnown(poi.x,poi.y))add(poi,'landmark');
  }
  function screen(x,y,up=0,forward=0) {
    const p=world(x,y),q=new THREE.Vector3(p.x,floorY(x,y)+up,p.z+forward).project(camera);
    return {x:(q.x*.5+.5)*width,y:(-q.y*.5+.5)*height};
  }
  // Every label keeps a place: under its building if it can, beside or above it
  // when a neighbour is there, and as a small badge when the map is crowded.
  function layoutLabels() {
    visibleLabelIds=[];labelDetail=zoomLevel>=1.15?'detailed':'compact';const occupied=[];
    const free=box=>!occupied.some(b=>box.left<b.right+4&&box.right>b.left-4&&box.top<b.bottom+3&&box.bottom>b.top-3);
    // Zoomed out, a landmark is only a symbol: give those their spots first.
    const order=labelDetail==='compact'?[...labelRecords].sort((a,b)=>Number(a.kind==='city')-Number(b.kind==='city')):labelRecords;
    for(const record of order){
      const detailed=labelDetail==='detailed',city=record.kind==='city',at=screen(record.x,record.y,.1,.42),rise=at.y-screen(record.x,record.y,1).y+30;
      const full={text:city?record.text:`${record.symbol} ${record.text}${record.done?' ✓':''}`,caption:detailed,badge:false};
      const badge={text:city?'⌂':`${record.symbol}${record.done?' ✓':''}`,caption:false,badge:true};
      const off=b=>b.left<3||b.right>width-3||b.top<3||b.bottom>height-3,inView=at.x>16&&at.x<width-16&&at.y>30&&at.y<height-16;
      let placed=null;
      for(const form of city||detailed?[full,badge]:[badge]){
        const w=form.badge?(detailed?28:record.done?30:22):Math.min(width<600?150:170,Math.max(78,form.text.length*(city?7.4:6.8),form.caption?record.caption.length*6.4:0)+20),h=form.caption?40:form.badge&&!detailed?22:form.badge?26:22,side=w/2+(detailed?20:12);
        for(const [dx,dy] of [[0,15],[side,-10],[-side,-10],[0,-rise],[side*.7,22],[-side*.7,22],[side*.7,-rise],[-side*.7,-rise],[0,38],[0,-rise-22]]){
          const x=at.x+dx,y=at.y+dy,box={left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
          if(free(box)&&!(inView&&off(box))){placed={form,x,y,w,box};break;}
        }
        if(placed)break;
      }
      const {node,name,detail}=record,box=placed?.box;record.crowded=!box;
      if(box)occupied.push(box);
      node.hidden=!box||off(box);
      if(node.hidden)continue;
      if(name.textContent!==placed.form.text)name.textContent=placed.form.text;
      detail.textContent=record.caption;detail.hidden=!placed.form.caption;
      node.style.opacity=record.done?'.72':'1';node.style.fontSize=placed.form.badge?'15px':city?'13px':'12px';node.style.padding=detailed?placed.form.badge?'4px 2px':'4px 7px':'2px 3px';
      visibleLabelIds.push(record.id);node.dataset.detail=detailed?'detailed':'compact';
      node.style.left=`${placed.x}px`;node.style.top=`${placed.y}px`;node.style.width=`${placed.w}px`;
    }
  }
  /** Points at the current goal: above it, or from the map's edge when it is out of view. */
  function layoutGoal() {
    goalPin.hidden=!goal;if(!goal)return;
    const tip=screen(goal.x,goal.y,1.15),area={left:26,right:width-26,top:clear.top+58,bottom:height-clear.bottom-14};
    const tools=clear.right&&tip.x>width-clear.right-26?clear.top+90:area.top;
    const inside=tip.x>=area.left&&tip.x<=area.right&&tip.y>=area.top&&tip.y<=area.bottom;
    let {x,y}=tip,turn=0;
    if(!inside){
      x=clamp(tip.x,area.left,area.right);y=clamp(tip.y,Math.max(area.top,tools),Math.max(area.top,area.bottom));
      const ground=screen(goal.x,goal.y);turn=Math.atan2(ground.y-(y-24),ground.x-x)-Math.PI/2;y-=24;
    }
    goalPin.classList.toggle('is-edge',!inside);
    goalPin.style.left=`${x}px`;goalPin.style.top=`${y}px`;goalPin.style.setProperty('--turn',`${turn}rad`);
  }
  function setClear(next={}) {clear={top:next.top||0,bottom:next.bottom||0,right:next.right||0};if(!disposed&&!failed)layoutGoal();}
  function updateEntities(s) {
    const units = [...(s.armies || []).map(a=>({...a,friendly:true})),...(s.enemies || []).map(a=>({...a,friendly:false}))];
    const retained = new Set();
    for (const a of units) {
      if (a.hp <= 0 || (!a.friendly && !isKnown(a.x,a.y))) continue;
      retained.add(a.id);
      let record = entities.get(a.id);
      if (record && record.friendly !== a.friendly) {actorLayer.remove(record.model);disposeModels(record.model);entities.delete(a.id);record=null;}
      if (!record) {
        const model=makeHero({faction:a.friendly?'you':'enemy'});
        model.scale.setScalar(1.12);
        model.rotation.y=a.friendly?-Math.PI/3:Math.PI*.75;
        actorLayer.add(model);
        const marker = new THREE.Mesh(new THREE.RingGeometry(.34,.39,32),new THREE.MeshBasicMaterial({color:a.friendly?0x5fbb9c:0xb9563d,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide}));
        marker.rotation.x=-Math.PI/2;
        marker.position.y=.022;
        model.add(marker);
        record={model,friendly:a.friendly};entities.set(a.id,record);
      }
      if (!movements.has(a.id)) {
        const p=world(a.x,a.y);
        record.model.position.set(p.x,floorY(a.x,a.y),p.z);
      }
      record.hp=a.hp;record.x=a.x;record.y=a.y;record.model.userData.pickTile={x:a.x,y:a.y};
      record.model.visible=true;
    }
    for (const [id,record] of entities) if (!retained.has(id)) {
      finishMove(id);
      actorLayer.remove(record.model);disposeModels(record.model);entities.delete(id);
    }
  }
  function updateOverlays(s, {selected=null,route=[],reachable=[],preview=null}) {
    movementOptions={selected,route,preview,friendly:holdsGround(s,selected),army:(s.armies||[]).find(a=>a.id===s.selectedArmy)};
    scene.remove(overlays);disposeModels(overlays);overlays=new THREE.Group();scene.add(overlays);activeRing=null;
    const discGeometry=new THREE.CircleGeometry(.045,12);
    const discMaterial=new THREE.MeshBasicMaterial({color:0x457d61,transparent:true,opacity:.5,depthWrite:false});
    const routeMaterial=new THREE.MeshBasicMaterial({color:0xf1cf74,transparent:true,opacity:.30,depthWrite:false,side:THREE.DoubleSide});
    const routeGeometry=new THREE.PlaneGeometry(.87,.87);
    const tileIndex=new Map((s.map||[]).map(t=>[key(t.x,t.y),t]));
    for (const t of reachable.slice(0,150)) {
      if (!isKnown(t.x,t.y) || tileIndex.get(key(t.x,t.y))?.terrain==='water') continue;
      const p=world(t.x,t.y),marker=new THREE.Mesh(discGeometry,discMaterial);
      marker.rotation.x=-Math.PI/2;marker.position.set(p.x,floorY(t.x,t.y)+.03,p.z);overlays.add(marker);
    }
    for (const t of route) {
      if(!isKnown(t.x,t.y))continue;
      const p=world(t.x,t.y),surface=new THREE.Mesh(routeGeometry,routeMaterial);
      surface.rotation.x=-Math.PI/2;surface.position.set(p.x,floorY(t.x,t.y)+.035,p.z);overlays.add(surface);
      const line=makeOutline(0xffdd83,.87);line.position.set(p.x,floorY(t.x,t.y)+.04,p.z);overlays.add(line);
    }
    if (selected) {const p=world(selected.x,selected.y),outline=makeOutline(0xffe8a4,.96);outline.position.set(p.x,floorY(selected.x,selected.y)+.055,p.z);overlays.add(outline);}
    const active=(s.armies||[]).find(a=>a.id===s.selectedArmy&&a.hp>0);
    if (active) {const p=world(active.x,active.y);const ring=new THREE.Mesh(new THREE.RingGeometry(.43,.49,48),new THREE.MeshBasicMaterial({color:0xf3db8b,transparent:true,opacity:.96,depthWrite:false,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.set(p.x,floorY(active.x,active.y)+.035,p.z);overlays.add(ring);activeRing={ring,id:active.id};}
    // Dispose unused geometry/material too when a route or reachability list is empty.
    if (!reachable.some(t=>isKnown(t.x,t.y)&&tileIndex.get(key(t.x,t.y))?.terrain!=='water')) {discGeometry.dispose();discMaterial.dispose();}
    if (!route.some(t=>isKnown(t.x,t.y))) {routeGeometry.dispose();routeMaterial.dispose();}
  }
  function setState(s, options = {}) {
    if (disposed || failed || !s?.map) return false;
    goal=options.goal||null;
    fogEnabled = Boolean(s.settings?.fog);
    const explored = new Set(s.explored || []);
    knownTiles = new Set(s.map.filter(t=>!fogEnabled||explored.has(key(t.x,t.y))).map(t=>key(t.x,t.y)));
    unknownTiles = new Set(s.map.filter(t=>!knownTiles.has(key(t.x,t.y))).map(t=>key(t.x,t.y)));
    // Hidden terrain and hidden object locations never influence the rendered
    // board, including its cache key or the clearing beneath a landmark.
    const signature = `${s.mapSize}|${s.map.map(t=>isKnown(t.x,t.y)?`${t.x},${t.y},${t.terrain},${t.road?1:0},${t.bridge?1:0}`:`${t.x},${t.y},unknown`).join(';')}|${[...(s.cities||[]),...(s.pois||[])].filter(c=>isKnown(c.x,c.y)).map(c=>`${c.id},${c.x},${c.y}`).join(';')}`;
    if (signature!==boardKey) {boardKey=signature;buildBoard(s);}
    updateTowns(s);updateLandmarks(s);updateEntities(s);missionMarkers.update(missionsView(s),id=>entities.get(id)?.model);
    life?.setHomes([...(s.cities||[])].filter(c=>c.owner==='you'&&isKnown(c.x,c.y)).map(c=>{const p=world(c.x,c.y);return {x:p.x+.12,y:.72,z:p.z-.12};}),mapSize/2);
    updateMetadata(s);updateInfluence(s);updateLabels(s);updateOverlays(s,options);
    hover.visible=false;canvas.removeAttribute('title');
    renderNow();
    return true;
  }
  function finishMove(id) {
    const move=movements.get(id);if(!move)return;
    const record=entities.get(id);
    if(record){record.model.position.copy(move.to);animateHero(record.model,0,{reducedMotion:true});}
    movements.delete(id);move.resolve();
  }
  function animateMove(id, from, to, {duration=350} = {}) {
    if(disposed||failed)return Promise.resolve();
    const record=entities.get(id);if(!record)return Promise.resolve();
    finishMove(id);
    if(!record.friendly&&(!isKnown(from.x,from.y)||!isKnown(to.x,to.y))){
      // A visible arrival may appear at its destination, but never animate a
      // route out of unseen land; a departure into the unknown disappears.
      if(isKnown(to.x,to.y)){const p=world(to.x,to.y);record.model.position.set(p.x,floorY(to.x,to.y),p.z);}
      else{actorLayer.remove(record.model);disposeModels(record.model);entities.delete(id);}
      renderNow();return Promise.resolve();
    }
    const start=world(from.x,from.y),end=world(to.x,to.y);
    const a=new THREE.Vector3(start.x,floorY(from.x,from.y),start.z),b=new THREE.Vector3(end.x,floorY(to.x,to.y),end.z);
    if(start.x!==end.x||start.z!==end.z)record.model.rotation.y=Math.atan2(end.x-start.x,end.z-start.z);
    if(reducedMotion||duration<=0){record.model.position.copy(b);animateHero(record.model,0,{reducedMotion:true});renderNow();return Promise.resolve();}
    record.model.position.copy(a);
    const promise=new Promise(resolve=>movements.set(id,{from:a,to:b,start:performance.now(),duration:clamp(duration,80,3000),resolve}));
    schedule();return promise;
  }
  function renderNow(now = performance.now()) {
    if (disposed || failed || document.hidden) return;
    updateCamera(now);
    const time=(now-createdAt)/1000;
    for(const [id,record]of entities){
      const move=movements.get(id);
      if(move){const p=clamp((now-move.start)/move.duration,0,1);record.model.position.lerpVectors(move.from,move.to,ease(p));
        // Two hops to a tile, with dust where each one lands.
        record.model.position.y+=Math.abs(Math.sin(p*Math.PI*2))*.13;const hops=Math.floor(p*2);
        if(hops>(move.hops||0)){move.hops=hops;life?.dust(record.model.position.x,Math.min(move.from.y,move.to.y),record.model.position.z);}
        animateHero(record.model,time,{walking:true,reducedMotion});if(p>=1)finishMove(id);}
      else animateHero(record.model,time,{reducedMotion});
    }
    applyBounces(now);life?.update(time);
    if(activeRing){const actor=entities.get(activeRing.id);if(actor){activeRing.ring.position.copy(actor.model.position);activeRing.ring.position.y+=.035;}}
    layoutLabels();layoutGoal();layoutMovement();
    try {renderer.render(scene,camera);frames++;} catch(error) {fail(error);}
  }
  function frame(now) {
    frameHandle=0;
    if(disposed||failed||paused||document.hidden)return;
    if(now-lastFrame>=1000/30){lastFrame=now;renderNow(now);}
    schedule();
  }
  let paused=false;
  /** Rest the map while something covers it. */
  function setPaused(value) {paused=Boolean(value);if(paused)stopFrame();else schedule();}
  function schedule() {
    if(!frameHandle&&!paused&&!disposed&&!failed&&!document.hidden&&(!reducedMotion||movements.size||intro))frameHandle=requestAnimationFrame(frame);
  }
  function stopFrame() {if(frameHandle){cancelAnimationFrame(frameHandle);frameHandle=0;}}
  function fail(error) {
    if(disposed||failed)return;failed=true;clearPointers();stopFrame();
    for(const id of [...movements.keys()])finishMove(id);
    try{onError(error instanceof Error?error:new Error(String(error)));}catch{}
  }
  function onVisibility() {
    if(document.hidden){hiddenAt=performance.now();clearPointers();stopFrame();}
    else{const now=performance.now();if(hiddenAt!==null){const elapsed=now-hiddenAt;for(const move of movements.values())move.start+=elapsed;if(intro)intro.start+=elapsed;}hiddenAt=null;renderNow();schedule();}
  }
  function contextLost(event) {event.preventDefault();fail(new Error('The 3D graphics connection was interrupted. The campaign can continue with its 2D map.'));}
  function pick(event) {
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;
    pointerPosition.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointerPosition,camera);
    // A tap on a tall miniature belongs to its own tile, not the ground plane
    // behind its head or roof in the isometric projection.
    const objectHit=raycaster.intersectObjects([...actorLayer.children,...townLayer.children,...landmarkLayer.children],true)[0];
    if(objectHit){let object=objectHit.object;while(object&&!object.userData.pickTile)object=object.parent;if(object?.userData.pickTile)return object.userData.pickTile;}
    return raycaster.intersectObjects(hitTiles,false)[0]?.object.userData.tile||null;
  }
  function groundAt(x, y) {
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    pointerPosition.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointerPosition,camera);
    return raycaster.ray.intersectPlane(groundPlane,new THREE.Vector3());
  }
  function clearHover() {hover.visible=false;canvas.removeAttribute('title');}
  function panBetween(from, to) {
    const previous=groundAt(from.x,from.y),next=groundAt(to.x,to.y);
    if(previous&&next)focusTarget.add(previous.sub(next));
    updateCamera();
  }
  function zoomAt(value, point) {
    const anchor=point?groundAt(point.x,point.y):null;
    zoomLevel=clamp(value,.55,2.8);updateCamera();
    const next=anchor?groundAt(point.x,point.y):null;
    if(anchor&&next){focusTarget.add(anchor.sub(next));updateCamera();}
  }
  function pairView() {
    const [a,b]=[...pointers.values()];
    if(!a||!b)return null;
    return {center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function pointerDown(event) {
    if(disposed||failed||event.button!==0||pointers.has(event.pointerId))return;
    event.preventDefault();intro=null;updateCamera();
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,dragged:false,tap:true});
    if(pointers.size>1)for(const p of pointers.values()){p.tap=false;p.dragged=true;}
    clearHover();canvas.focus({preventScroll:true});if(reducedMotion)renderNow();
    try{canvas.setPointerCapture(event.pointerId);}catch{}
  }
  function pointerMove(event) {
    if(disposed||failed)return;
    const p=pointers.get(event.pointerId);
    if(p){
      event.preventDefault();
      const before=pairView(),previous={x:p.x,y:p.y};p.x=event.clientX;p.y=event.clientY;
      if(pointers.size>1){
        const after=pairView();
        if(before&&after){panBetween(before.center,after.center);if(before.distance>2&&after.distance>2)zoomAt(zoomLevel*after.distance/before.distance,after.center);}
        clearHover();renderNow();return;
      }
      if(!p.dragged&&Math.hypot(p.x-p.startX,p.y-p.startY)>7){p.dragged=true;p.tap=false;previous.x=p.startX;previous.y=p.startY;}
      if(p.dragged){panBetween(previous,p);clearHover();renderNow();}
      return;
    }
    if(pointers.size||event.pointerType==='touch')return;
    const t=pick(event);hover.visible=Boolean(t);
    if(t){const p=world(t.x,t.y);hover.position.set(p.x,floorY(t.x,t.y)+.065,p.z);canvas.title=tileLabels.get(key(t.x,t.y))||(isKnown(t.x,t.y)?'Explore this tile':'Unexplored tile');}else canvas.removeAttribute('title');
    if(reducedMotion)renderNow();
  }
  function releasePointer(event, cancelled=false) {
    const p=pointers.get(event.pointerId);if(!p)return;
    const tap=!cancelled&&p.tap&&!p.dragged&&pointers.size===1&&Math.hypot(event.clientX-p.startX,event.clientY-p.startY)<=7;
    pointers.delete(event.pointerId);
    // A surviving finger continues panning; it cannot become a tap after a pinch.
    for(const other of pointers.values()){other.tap=false;other.dragged=true;other.startX=other.x;other.startY=other.y;}
    try{if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);}catch{}
    if(tap&&!disposed&&!failed){const t=pick(event);if(t)onTileSelect(t.x,t.y,{...(tileMetadata.get(key(t.x,t.y))||{})});}
  }
  function pointerUp(event) {releasePointer(event);}
  function pointerCancel(event) {releasePointer(event,true);}
  function clearPointers() {
    const ids=[...pointers.keys()];pointers.clear();
    for(const id of ids)try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch{}
    clearHover();
  }
  function pointerLeave() {clearHover();if(reducedMotion)renderNow();}
  function wheel(event) {event.preventDefault();if(disposed||failed)return;intro=null;updateCamera();zoomAt(zoomLevel*Math.exp(-clamp(event.deltaY,-100,100)*.002),{x:event.clientX,y:event.clientY});renderNow();}
  function keyboard(event) {
    const directions={ArrowLeft:{x:48,y:0},ArrowRight:{x:-48,y:0},ArrowUp:{x:0,y:48},ArrowDown:{x:0,y:-48}};
    if(directions[event.key]){
      event.preventDefault();intro=null;updateCamera();const rect=canvas.getBoundingClientRect(),center={x:rect.left+rect.width/2,y:rect.top+rect.height/2},d=directions[event.key];
      panBetween(center,{x:center.x+d.x,y:center.y+d.y});clearHover();renderNow();
    }
    else if(event.key==='+'||event.key==='='){event.preventDefault();zoom(.12);}
    else if(event.key==='-'||event.key==='_'){event.preventDefault();zoom(-.12);}
    else if(event.key==='Home'){event.preventDefault();resetView();}
  }
  function setView(view={}) {
    if(disposed||failed)return;
    intro=null;
    if(Number.isFinite(view.zoom))zoomLevel=clamp(view.zoom,.55,2.8);
    if(Number.isFinite(view.rotation))rotation=view.rotation;
    updateCamera();renderNow();
  }
  /** Where a tile is on the page, or null when it is off screen. */
  function locate(x, y) {
    const rect=canvas.getBoundingClientRect(),p=world(x,y),v=new THREE.Vector3(p.x,.5,p.z).project(camera);
    return rect.width&&Math.abs(v.x)<1&&Math.abs(v.y)<1?{x:rect.left+(v.x*.5+.5)*rect.width,y:rect.top+(-v.y*.5+.5)*rect.height}:null;
  }
  function rotate(delta) {if(Number.isFinite(delta))setView({rotation:rotation+delta});}
  function zoom(delta) {if(Number.isFinite(delta))setView({zoom:zoomLevel+delta});}
  function resetView() {focusTarget.set(0,0,0);setView({zoom:1,rotation:DEFAULT_ROTATION});}
  function focus(x,y,lift=0) {if(disposed||failed||!Number.isFinite(x)||!Number.isFinite(y))return;intro=null;const p=world(x,y);focusTarget.set(p.x,0,p.z);updateCamera();if(lift){const r=canvas.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;panBetween({x:cx,y:cy},{x:cx,y:cy-lift});updateCamera();}renderNow();}
  function getDiagnostics() {
    return {ready:!disposed&&!failed,disposed,failed,frames,fogEnabled,visibleTiles:knownTiles.size,unknownTiles:unknownTiles.size,visibleTileKeys:[...knownTiles],unknownTileKeys:[...unknownTiles],visibleArmyIds:[...entities].filter(([,r])=>r.friendly).map(([id])=>id),visibleEnemyIds:[...entities].filter(([,r])=>!r.friendly).map(([id])=>id),visibleCityIds:[...towns.keys()],visiblePoiIds:[...landmarks.keys()],visitedPoiIds:[...landmarks].filter(([,r])=>r.done).map(([id])=>id),visiblePoiTypes:Object.fromEntries([...landmarks].map(([id,r])=>[id,r.type])),visibleLabelIds:[...visibleLabelIds],crowdedLabelIds:labelRecords.filter(r=>r.crowded).map(r=>r.id),goal:goal?{x:goal.x,y:goal.y,edge:goalPin.classList.contains('is-edge')}:null,labelDetail,labelDetails:labelRecords.filter(r=>visibleLabelIds.includes(r.id)).map(r=>({id:r.id,kind:r.kind,text:r.name.textContent,detail:labelDetail,owner:r.owner,visited:r.done})),influenceTileKeys:[...influenceTiles],borderSegmentCount,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,entities:entities.size,activeMoves:movements.size,bounces:bounces.size,life:life?.getDiagnostics()||null,tiles:hitTiles.length,cameraZoom:zoomLevel,rotation,focusTarget:{x:focusTarget.x,y:focusTarget.y,z:focusTarget.z},activePointers:pointers.size,gesture:pointers.size>1?'pinch':pointers.size?[...pointers.values()][0].dragged?'pan':'tap':'idle',width,height,entityPositions:Object.fromEntries([...entities].map(([id,r])=>[id,{x:r.model.position.x,y:r.model.position.y,z:r.model.position.z}]))};
  }
  function dispose() {
    if(disposed)return;disposed=true;clearPointers();stopFrame();
    for(const id of [...movements.keys()])finishMove(id);
    observer.disconnect();document.removeEventListener('visibilitychange',onVisibility);
    canvas.removeEventListener('webglcontextlost',contextLost);
    canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointerup',pointerUp);canvas.removeEventListener('pointercancel',pointerCancel);canvas.removeEventListener('lostpointercapture',pointerCancel);window.removeEventListener('blur',clearPointers);canvas.removeEventListener('pointerleave',pointerLeave);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',keyboard);
    bounces.clear();life?.dispose();disposeModels(scene);sun.shadow.map?.dispose();sun.shadow.mapPass?.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();labelLayer.remove();goalPin.remove();movementLayer.remove();movementOptions=null;labelRecords=[];visibleLabelIds=[];influenceTiles=[];borderSegmentCount=0;entities.clear();towns.clear();landmarks.clear();hitTiles=[];activeRing=null;knownTiles.clear();unknownTiles.clear();tileMetadata.clear();tileLabels.clear();
  }
  canvas.addEventListener('webglcontextlost',contextLost);
  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerCancel);canvas.addEventListener('lostpointercapture',pointerCancel);window.addEventListener('blur',clearPointers);canvas.addEventListener('pointerleave',pointerLeave);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',keyboard);
  document.addEventListener('visibilitychange',onVisibility);
  resize();schedule();
  return {setState,setPaused,animateMove,pulse,land,locate,setView,rotate,zoom,resetView,focus,setClear,dispose,getDiagnostics};
}

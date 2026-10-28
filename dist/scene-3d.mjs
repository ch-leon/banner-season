import * as THREE from './vendor/three.module.js';
import {palette, makeTile, makeTree, makeRocks, makeTown, makeBridge, makeHero, animateHero, disposeModels} from './models-3d.mjs';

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
    throw new Error('This browser could not start the 3D map. You can still play the original campaign.');
  }
  const canvas = renderer.domElement;
  canvas.className = 'realm-3d-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Three-dimensional valley. Tap a tile to inspect it. Drag to turn the map; arrow keys turn and plus or minus zoom.');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline-offset:-4px;';
  host.append(canvas);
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
  const towns = new Map(), entities = new Map();
  const actorLayer = new THREE.Group();
  const townLayer = new THREE.Group();
  let overlays = new THREE.Group();
  const hover = makeOutline(0xf6df99, .91, .85);
  hover.visible = false;
  hover.renderOrder = 20;
  scene.add(board, actorLayer, townLayer, overlays, hover);
  let hitTiles = [], bridges = new Set(), mapSize = 11, boardKey = '', activeRing = null;
  let disposed = false, failed = false, frames = 0, frameHandle = 0, lastFrame = 0;
  let rotation = DEFAULT_ROTATION, zoomLevel = 1, width = 1, height = 1;
  const focusTarget = new THREE.Vector3(0, 0, 0);
  const movements = new Map();
  let pointer = null, pointerPosition = new THREE.Vector2();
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
  function updateCamera(now = performance.now()) {
    const introOffset = intro ? -.14 * (1 - ease(clamp((now - intro.start) / intro.duration, 0, 1))) : 0;
    if (intro && now - intro.start >= intro.duration) intro = null;
    const a = rotation + introOffset;
    camera.position.set(focusTarget.x + Math.sin(a) * 17, 17, focusTarget.z + Math.cos(a) * 17);
    camera.lookAt(focusTarget.x, .1, focusTarget.z);
    camera.zoom = zoomLevel;
    camera.updateProjectionMatrix();
  }
  function resize() {
    if (disposed || failed) return;
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const span = Math.max(mapSize * .60, mapSize * .80 / aspect);
    camera.left = -span * aspect;
    camera.right = span * aspect;
    camera.top = span;
    camera.bottom = -span;
    updateCamera();
    renderNow();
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
    const occupied = new Set((s.cities || []).map(c => key(c.x,c.y)));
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
      const bridge = Boolean(t.bridge || (t.road && t.terrain !== 'water' && index.get(key(t.x,t.y-1))?.terrain === 'water' && index.get(key(t.x,t.y+1))?.terrain === 'water'));
      if (bridge) bridges.add(key(t.x,t.y));
      const model = makeTile(bridge ? 'water' : t.terrain, {road:bridge ? false : Boolean(t.road),seed});
      model.position.set(p.x,0,p.z);
      board.add(model);
      if (bridge) {const b = makeBridge();b.position.set(p.x,0,p.z);board.add(b);}
      const target = new THREE.Mesh(hitGeometry, hitMaterial);
      target.rotation.x = -Math.PI / 2;
      target.position.set(p.x,bridge ? .26 : .04,p.z);
      target.userData.tile = {x:t.x,y:t.y};
      board.add(target);
      hitTiles.push(target);
      if (occupied.has(key(t.x,t.y))) continue;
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
    resize();
  }
  function updateTowns(s) {
    const retained = new Set();
    for (const c of s.cities || []) {
      retained.add(c.id);
      const signature = `${mapSize}|${c.owner}|${c.specialty}|${c.x},${c.y}|${bridges.has(key(c.x,c.y))?1:0}`;
      let record = towns.get(c.id);
      if (record?.signature !== signature) {
        if (record) {townLayer.remove(record.model);disposeModels(record.model);}
        const model = makeTown({faction:c.owner==='you'?'you':c.owner==='neutral'?'neutral':'enemy',kind:c.specialty==='fortress'||c.id.includes('keep')?'keep':'town'});
        const p = world(c.x,c.y);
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
  function updateEntities(s) {
    const units = [...(s.armies || []).map(a=>({...a,friendly:true})),...(s.enemies || []).map(a=>({...a,friendly:false}))];
    const retained = new Set();
    for (const a of units) {
      if (a.hp <= 0) continue;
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
      record.hp=a.hp;
      record.model.visible=true;
    }
    for (const [id,record] of entities) if (!retained.has(id)) {
      finishMove(id);
      actorLayer.remove(record.model);disposeModels(record.model);entities.delete(id);
    }
  }
  function updateOverlays(s, {selected=null,route=[],reachable=[]}) {
    scene.remove(overlays);disposeModels(overlays);overlays=new THREE.Group();scene.add(overlays);activeRing=null;
    const discGeometry=new THREE.CircleGeometry(.045,12);
    const discMaterial=new THREE.MeshBasicMaterial({color:0x457d61,transparent:true,opacity:.5,depthWrite:false});
    const routeMaterial=new THREE.MeshBasicMaterial({color:0xf1cf74,transparent:true,opacity:.30,depthWrite:false,side:THREE.DoubleSide});
    const routeGeometry=new THREE.PlaneGeometry(.87,.87);
    const tileIndex=new Map((s.map||[]).map(t=>[key(t.x,t.y),t]));
    for (const t of reachable.slice(0,150)) {
      if (tileIndex.get(key(t.x,t.y))?.terrain==='water') continue;
      const p=world(t.x,t.y),marker=new THREE.Mesh(discGeometry,discMaterial);
      marker.rotation.x=-Math.PI/2;marker.position.set(p.x,floorY(t.x,t.y)+.03,p.z);overlays.add(marker);
    }
    for (const t of route) {
      const p=world(t.x,t.y),surface=new THREE.Mesh(routeGeometry,routeMaterial);
      surface.rotation.x=-Math.PI/2;surface.position.set(p.x,floorY(t.x,t.y)+.035,p.z);overlays.add(surface);
      const line=makeOutline(0xffdd83,.87);line.position.set(p.x,floorY(t.x,t.y)+.04,p.z);overlays.add(line);
    }
    if (selected) {const p=world(selected.x,selected.y),outline=makeOutline(0xffe8a4,.96);outline.position.set(p.x,floorY(selected.x,selected.y)+.055,p.z);overlays.add(outline);}
    const active=(s.armies||[]).find(a=>a.id===s.selectedArmy&&a.hp>0);
    if (active) {const p=world(active.x,active.y);const ring=new THREE.Mesh(new THREE.RingGeometry(.43,.49,48),new THREE.MeshBasicMaterial({color:0xf3db8b,transparent:true,opacity:.96,depthWrite:false,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.set(p.x,floorY(active.x,active.y)+.035,p.z);overlays.add(ring);activeRing={ring,id:active.id};}
    // Dispose unused geometry/material too when a route or reachability list is empty.
    if (!reachable.length) {discGeometry.dispose();discMaterial.dispose();}
    if (!route.length) {routeGeometry.dispose();routeMaterial.dispose();}
  }
  function setState(s, options = {}) {
    if (disposed || failed || !s?.map) return false;
    const signature = `${s.mapSize}|${s.map.map(t=>`${t.x},${t.y},${t.terrain},${t.road?1:0},${t.bridge?1:0}`).join(';')}|${(s.cities||[]).map(c=>`${c.id},${c.x},${c.y}`).join(';')}`;
    if (signature!==boardKey) {boardKey=signature;buildBoard(s);}
    updateTowns(s);updateEntities(s);updateOverlays(s,options);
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
      if(move){const p=clamp((now-move.start)/move.duration,0,1);record.model.position.lerpVectors(move.from,move.to,ease(p));record.model.position.y+=Math.sin(p*Math.PI)*.045;animateHero(record.model,time,{walking:true,reducedMotion});if(p>=1)finishMove(id);}
      else animateHero(record.model,time,{reducedMotion});
    }
    if(activeRing){const actor=entities.get(activeRing.id);if(actor){activeRing.ring.position.copy(actor.model.position);activeRing.ring.position.y+=.035;}}
    try {renderer.render(scene,camera);frames++;} catch(error) {fail(error);}
  }
  function frame(now) {
    frameHandle=0;
    if(disposed||failed||document.hidden)return;
    if(now-lastFrame>=1000/30){lastFrame=now;renderNow(now);}
    schedule();
  }
  function schedule() {
    if(!frameHandle&&!disposed&&!failed&&!document.hidden&&(!reducedMotion||movements.size||intro))frameHandle=requestAnimationFrame(frame);
  }
  function stopFrame() {if(frameHandle){cancelAnimationFrame(frameHandle);frameHandle=0;}}
  function fail(error) {
    if(disposed||failed)return;failed=true;stopFrame();
    for(const id of [...movements.keys()])finishMove(id);
    try{onError(error instanceof Error?error:new Error(String(error)));}catch{}
  }
  function onVisibility() {
    if(document.hidden){hiddenAt=performance.now();stopFrame();}
    else{const now=performance.now();if(hiddenAt!==null){const elapsed=now-hiddenAt;for(const move of movements.values())move.start+=elapsed;if(intro)intro.start+=elapsed;}hiddenAt=null;renderNow();schedule();}
  }
  function contextLost(event) {event.preventDefault();fail(new Error('The 3D graphics connection was interrupted. Reload the preview or return to the original campaign.'));}
  function pick(event) {
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;
    pointerPosition.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointerPosition,camera);
    return raycaster.intersectObjects(hitTiles,false)[0]?.object.userData.tile||null;
  }
  function pointerDown(event) {
    if(disposed||failed||event.button!==0||pointer)return;
    intro=null;pointer={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,dragged:false};
    try{canvas.setPointerCapture(event.pointerId);}catch{}
  }
  function pointerMove(event) {
    if(disposed||failed)return;
    if(pointer&&pointer.id===event.pointerId){
      if(Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>7)pointer.dragged=true;
      if(pointer.dragged){rotation-=(event.clientX-pointer.lastX)*.009;hover.visible=false;updateCamera();renderNow();}
      pointer.lastX=event.clientX;return;
    }
    const t=pick(event);hover.visible=Boolean(t);
    if(t){const p=world(t.x,t.y);hover.position.set(p.x,floorY(t.x,t.y)+.065,p.z);}
    if(reducedMotion)renderNow();
  }
  function pointerUp(event) {
    if(!pointer||pointer.id!==event.pointerId)return;
    const dragged=pointer.dragged;pointer=null;
    try{canvas.releasePointerCapture(event.pointerId);}catch{}
    if(!dragged&&!disposed&&!failed){const t=pick(event);if(t)onTileSelect(t.x,t.y);}
  }
  function pointerCancel(event) {if(pointer?.id===event.pointerId)pointer=null;}
  function pointerLeave() {hover.visible=false;if(reducedMotion)renderNow();}
  function wheel(event) {event.preventDefault();setView({zoom:zoomLevel*(event.deltaY>0?.92:1.08)});}
  function keyboard(event) {
    if(event.key==='ArrowLeft'){event.preventDefault();rotate(-.15);}
    else if(event.key==='ArrowRight'){event.preventDefault();rotate(.15);}
    else if(event.key==='+'||event.key==='='){event.preventDefault();zoom(.12);}
    else if(event.key==='-'||event.key==='_'){event.preventDefault();zoom(-.12);}
    else if(event.key==='Home'){event.preventDefault();resetView();}
  }
  function setView(view={}) {
    if(disposed||failed)return;
    intro=null;
    if(Number.isFinite(view.zoom))zoomLevel=clamp(view.zoom,.65,1.65);
    if(Number.isFinite(view.rotation))rotation=view.rotation;
    updateCamera();renderNow();
  }
  function rotate(delta) {if(Number.isFinite(delta))setView({rotation:rotation+delta});}
  function zoom(delta) {if(Number.isFinite(delta))setView({zoom:zoomLevel+delta});}
  function resetView() {focusTarget.set(0,0,0);setView({zoom:1,rotation:DEFAULT_ROTATION});}
  function focus(x,y) {if(!Number.isFinite(x)||!Number.isFinite(y))return;const p=world(x,y);focusTarget.set(p.x,0,p.z);updateCamera();renderNow();}
  function getDiagnostics() {
    return {ready:!disposed&&!failed,disposed,failed,frames,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,entities:entities.size,activeMoves:movements.size,tiles:hitTiles.length,cameraZoom:zoomLevel,rotation,width,height,entityPositions:Object.fromEntries([...entities].map(([id,r])=>[id,{x:r.model.position.x,y:r.model.position.y,z:r.model.position.z}]))};
  }
  function dispose() {
    if(disposed)return;disposed=true;stopFrame();
    for(const id of [...movements.keys()])finishMove(id);
    observer.disconnect();document.removeEventListener('visibilitychange',onVisibility);
    canvas.removeEventListener('webglcontextlost',contextLost);
    canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointerup',pointerUp);canvas.removeEventListener('pointercancel',pointerCancel);canvas.removeEventListener('pointerleave',pointerLeave);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',keyboard);
    disposeModels(scene);sun.shadow.map?.dispose();sun.shadow.mapPass?.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();entities.clear();towns.clear();hitTiles=[];activeRing=null;
  }
  canvas.addEventListener('webglcontextlost',contextLost);
  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerCancel);canvas.addEventListener('pointerleave',pointerLeave);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',keyboard);
  document.addEventListener('visibilitychange',onVisibility);
  resize();schedule();
  return {setState,animateMove,setView,rotate,zoom,resetView,focus,dispose,getDiagnostics};
}

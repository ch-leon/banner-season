import * as THREE from './vendor/three.module.js';
import {palette,makeVillager,makeRocks,disposeModels} from './models-3d.mjs';

const mesh=(group,geometry,color,x,y,z)=>{const m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.94,flatShading:true}));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;group.add(m);return m;};
function people(group,kind,spread){
  if(kind==='merchants'){
    mesh(group,new THREE.BoxGeometry(.36,.12,.24),palette.wood,0,.17,-spread);
    mesh(group,new THREE.BoxGeometry(.3,.16,.2),0xc98b4a,0,.3,-spread);
    for(const x of[-.13,.13])for(const z of[-.14,.14])mesh(group,new THREE.CylinderGeometry(.08,.08,.04,8),palette.dark,x,.09,z-spread).rotation.x=Math.PI/2;
    const v=makeVillager(3);v.position.set(.27,0,.05-spread);group.add(v);
  }else{const v=makeVillager(4);v.scale.setScalar(1.35);v.position.set(0,0,-spread);group.add(v);mesh(group,new THREE.CylinderGeometry(.013,.013,.5,5),palette.wood,.14,.25,.03-spread);}
}
function makeMarker(kind){
  const group=new THREE.Group();group.name=`mission-${kind}`;
  if(kind==='den'){
    const rocks=makeRocks(6);rocks.scale.setScalar(1.15);group.add(rocks);mesh(group,new THREE.SphereGeometry(.13,7,5),0x1f2a28,.02,.1,.2).scale.set(1,.9,.5);
  }else if(kind==='raiders'){
    const tent=mesh(group,new THREE.ConeGeometry(.27,.36,4),palette.rust,-.08,.18,-.06);tent.rotation.y=Math.PI/4;
    for(const [x,r]of[[.2,.5],[.26,-.5]])mesh(group,new THREE.BoxGeometry(.035,.04,.24),palette.wood,x,.03,.16).rotation.y=r;
    mesh(group,new THREE.ConeGeometry(.06,.17,5),0xf0a43f,.23,.12,.16);
  }else if(kind==='sellswords'){
    for(const [x,z,n]of[[-.17,.05,1],[.17,.05,6],[0,-.15,8]]){const v=makeVillager(n);v.scale.setScalar(1.2);v.position.set(x,0,z);group.add(v);mesh(group,new THREE.CylinderGeometry(.012,.012,.6,5),palette.wood,x+.1,.3,z);}
  }else people(group,kind,0);
  // A tall pin tells missions from landmarks at any zoom.
  const pin=new THREE.Group();pin.name='pin';pin.position.set(0,.86,0);group.add(pin);
  const gold=new THREE.MeshBasicMaterial({color:0xf2b632});
  const top=new THREE.Mesh(new THREE.BoxGeometry(.09,.25,.09),gold),dot=new THREE.Mesh(new THREE.OctahedronGeometry(.075),gold);top.position.y=.12;dot.position.y=-.12;pin.add(top,dot);
  return group;
}
/** Mission models on the board, and travellers behind the banner they follow. */
export function createMissionMarkers({layer,world,floorY,isKnown}){
  const records=new Map();
  const remove=(id,r)=>{r.model.parent?.remove(r.model);disposeModels(r.model);records.delete(id);};
  return {
    update(missions,armyModel){
      const keep=new Set();
      for(const m of missions){
        const host=m.travelling?armyModel(m.armyId):layer;
        if(!host||!m.travelling&&!isKnown(m.x,m.y))continue;
        keep.add(m.id);let r=records.get(m.id);
        if(r&&(r.host!==host||r.at!==`${m.x},${m.y}`&&!m.travelling)){remove(m.id,r);r=null;}
        if(r)continue;
        const model=m.travelling?new THREE.Group():makeMarker(m.kind);
        if(m.travelling)people(model,m.kind,.5);
        else{const p=world(m.x,m.y);model.position.set(p.x,floorY(m.x,m.y),p.z);model.userData.pickTile={x:m.x,y:m.y};}
        host.add(model);records.set(m.id,{model,host,at:`${m.x},${m.y}`});
      }
      for(const [id,r]of [...records])if(!keep.has(id))remove(id,r);
    }
  };
}

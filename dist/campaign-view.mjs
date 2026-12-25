import {renderMap,projectMapPoint} from './map-view.mjs';
import {cue} from './sound.mjs';
import {burst,ribbon,goldChange} from './celebrate.mjs';

/** Bridges the unchanged campaign model to either presentation. Owns no game state. */
export function createCampaignView({host,svg,notice,onTileSelect=()=>{},onModeChange=()=>{},settings={}}){
  let preferences={renderer:'3d',reducedMotion:false,...settings};
  let scene=null,loading=false,fallback=false,disposed=false,request=0,transitioning=false;
  let current=null,options={},pending=null,clear={},svgZoom=1,svgCenter={x:450,y:325};
  const visible=(s,a)=>a.friendly||!s.settings?.fog||s.explored?.includes(`${a.x},${a.y}`);
  function show(mode){host.hidden=mode!=='3d';svg.hidden=mode==='3d';host.dataset.loading=String(loading);onModeChange(mode);}
  function paintSVG(){if(!current)return;svg.innerHTML=renderMap(current,options);applySVGZoom();}
  function applySVGZoom(){const w=900/svgZoom,h=650/svgZoom;svg.setAttribute('viewBox',`${svgCenter.x-w/2} ${svgCenter.y-h/2} ${w} ${h}`);}
  function fail(){
    if(disposed)return;
    fallback=true;loading=false;scene?.dispose();scene=null;request++;
    if(notice){notice.hidden=false;notice.textContent='3D is unavailable. Your campaign continues on the 2D map. To retry, switch to 2D and back to 3D in Settings.';}
    paintSVG();show('2d');
  }
  async function start(){
    if(disposed||loading||scene||preferences.renderer!=='3d')return;
    const own=++request;loading=true;paintSVG();show('2d');
    try{
      const {createScene}=await import('./scene-3d.mjs');
      if(disposed||own!==request||preferences.renderer!=='3d')return;
      // Reveal before construction so ResizeObserver sees the real map bounds.
      host.hidden=false;
      scene=createScene(host,{onTileSelect:(x,y,about)=>{onTileSelect(x,y,about);scene?.pulse(x,y);},reducedMotion:preferences.reducedMotion,onError:fail});
      if(current){
        scene.setState(current,{selected:options.selectedTile,preview:options.preview,route:options.preview?.path||[],reachable:options.reachable||[],goal:options.goal||null});
        // A phone opens close to the banner; pinch out to see the whole realm.
        const narrow=host.clientWidth<700;if(narrow)scene.setView({zoom:1.6});
        if(narrow||current.mapSize>11){const army=current.armies.find(a=>a.id===current.selectedArmy);if(army)scene.focus(army.x,army.y);}
      }
      scene.setClear(clear);
      loading=false;fallback=false;if(notice)notice.hidden=true;show('3d');
    }catch{if(own===request)fail();}
  }
  function update(s,nextOptions={}){
    if(disposed)return;
    if(transitioning){pending={state:s,options:nextOptions};return;}
    current=s;options=nextOptions;
    if(scene){scene.setState(s,{selected:options.selectedTile,preview:options.preview,route:options.preview?.path||[],reachable:options.reachable||[],goal:options.goal||null});show('3d');}
    else {paintSVG();show('2d');if(preferences.renderer==='3d'&&!fallback)start();}
  }
  /** Sound and celebrate what changed, whichever map is showing. */
  function announceMove(before,after){
    if((after.armies||[]).some(a=>{const old=(before.armies||[]).find(b=>b.id===a.id);return old&&(old.x!==a.x||old.y!==a.y);}))cue('step');
  }
  function announce(before,after){
    const gold=Math.floor(after.gold)-Math.floor(before.gold);if(gold)goldChange(gold);
    const was=new Map((before.cities||[]).map(c=>[c.id,c.owner]));
    const changed=(after.cities||[]).filter(c=>was.has(c.id)&&was.get(c.id)!==c.owner);
    const won=changed.filter(c=>c.owner==='you'),lost=changed.filter(c=>was.get(c.id)==='you');
    for(const city of changed)scene?.land(city.id);
    if(won.length){
      cue('capture');ribbon(won.length===1?`${won[0].name} is yours!`:`${won.length} towns are yours!`);
      burst({...(scene?.locate(won[0].x,won[0].y)||{}),count:46});
    }else if(lost.length){cue('lost');ribbon(lost.length===1?`${lost[0].name} is lost`:`${lost.length} towns are lost`,{tone:'lost'});}
  }
  async function transition(before,after,nextOptions=options){
    if(disposed)return;
    announceMove(before,after);
    if(!scene||preferences.reducedMotion){update(after,nextOptions);announce(before,after);return;}
    transitioning=true;pending=null;
    try{
      scene.setState(before,{selected:nextOptions.selectedTile,preview:nextOptions.preview,route:nextOptions.preview?.path||[],reachable:[],goal:nextOptions.goal||null});
      const old=new Map([...(before.armies||[]).map(a=>({...a,friendly:true})),...(before.enemies||[]).map(a=>({...a,friendly:false}))].map(a=>[a.id,a]));
      const moves=[...(after.armies||[]).map(a=>({...a,friendly:true})),...(after.enemies||[]).map(a=>({...a,friendly:false}))]
        .filter(a=>{const p=old.get(a.id);return p&&(p.x!==a.x||p.y!==a.y)&&visible(before,p)&&visible(after,a);});
      await Promise.all(moves.map(a=>scene?.animateMove(a.id,old.get(a.id),a,{duration:340})));
    }finally{
      transitioning=false;
      const queued=pending;pending=null;
      update(queued?.state||after,queued?.options||nextOptions);if(!disposed)announce(before,after);
    }
  }
  function setSettings(next){
    const previous=preferences;preferences={...preferences,...next};
    if(previous.renderer===preferences.renderer&&previous.reducedMotion===preferences.reducedMotion&&!fallback)return;
    request++;loading=false;fallback=false;scene?.dispose();scene=null;
    if(notice)notice.hidden=true;
    if(current)update(current,options);
  }
  function reset(){request++;loading=false;fallback=false;scene?.dispose();scene=null;current=null;pending=null;svgZoom=1;svgCenter={x:450,y:325};if(notice)notice.hidden=true;}
  function zoom(delta){if(scene)scene.zoom(delta);else{svgZoom=Math.max(1,Math.min(2,svgZoom+delta));applySVGZoom();}}
  function resetView(){svgZoom=1;svgCenter={x:450,y:325};if(scene)scene.resetView();else applySVGZoom();}
  // lift raises the focused place above anything resting on the lower map.
  function focus(x,y,lift=0){if(!Number.isFinite(x)||!Number.isFinite(y))return;if(scene)scene.focus(x,y,lift);else if(current){svgCenter=projectMapPoint(current,x,y);applySVGZoom();}}
  function setClear(next){clear=next;scene?.setClear(next);}
  function dispose(){if(disposed)return;disposed=true;request++;scene?.dispose();scene=null;pending=null;}
  return {update,transition,setClear,setPaused:value=>scene?.setPaused(value),setSettings,reset,zoom,rotate:delta=>scene?.rotate(delta),resetView,focus,dispose,
    getDiagnostics:()=>({renderer:scene?'3d':'2d',loading,fallback,transitioning,scene:scene?.getDiagnostics()||null})};
}

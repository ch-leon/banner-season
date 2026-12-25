import {MOMENT_TITLES,shouldShowMoment} from './moment-events.mjs';
import {cue} from './sound.mjs';
import {hush} from './celebrate.mjs';
// The map has already sounded a capture by the time its scene opens.
const MOMENT_CUES={battle:'battle',succession:'passing',revolt:'warn',birth:'joy',learning:'joy',ambition:'reward',construction:'joy'};
const KINDS=new Set(Object.keys(MOMENT_TITLES)),DEFAULTS=MOMENT_TITLES;

/** Presentation only. Call after the simulation result has been applied and saved. */
export function createCampaignMoments({getPreference=()=> 'important',getReducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches,onBusy=()=>{}}={}){
  let active=null,disposed=false,lastDiagnostics=null;
  const dialog=document.createElement('dialog');
  dialog.id='campaign-moment-dialog';dialog.className='campaign-moment-dialog';
  dialog.setAttribute('aria-labelledby','campaign-moment-title');dialog.setAttribute('aria-describedby','campaign-moment-body');
  dialog.innerHTML='<div class="campaign-moment-heading"><div><small>A MOMENT IN YOUR DYNASTY</small><h2 id="campaign-moment-title"></h2></div><button id="campaign-moment-close" aria-label="Close moment and return to the campaign">×</button></div><div id="campaign-moment-host" aria-label="Animated event scene"></div><div class="campaign-moment-footer"><div><p id="campaign-moment-body"></p><small id="campaign-moment-status" role="status" aria-live="polite"></small></div><button id="campaign-moment-skip" class="primary">Skip animation</button></div>';
  const style=document.createElement('style');
  style.textContent=`
    .campaign-moment-dialog{box-sizing:border-box;width:min(760px,calc(100vw - 32px));max-height:calc(100dvh - 32px);padding:0;border:1px solid #c8ceb8;border-radius:18px;background:#f8f6ed;color:#294d40;box-shadow:0 30px 100px #152c4055;overflow:auto}
    .campaign-moment-dialog::backdrop{background:#172e2ab8;backdrop-filter:blur(5px)}
    .campaign-moment-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;padding:23px 25px 16px}
    .campaign-moment-heading small{font:12px/1.5 system-ui,sans-serif;letter-spacing:2px;color:#7b886b}
    .campaign-moment-heading h2{font:29px/1.18 Georgia,serif;margin:7px 0 0}
    #campaign-moment-close{flex:none;width:40px;height:40px;padding:0;border:1px solid #d4d8c8;border-radius:50%;background:transparent;color:#45664f;font-size:24px;cursor:pointer}
    #campaign-moment-host{width:100%;height:clamp(210px,43vh,380px);background:#eae7da;overflow:hidden}
    .campaign-moment-footer{display:flex;align-items:center;justify-content:space-between;gap:22px;padding:18px 25px 24px}
    .campaign-moment-footer p{font:13px/1.65 system-ui,sans-serif;margin:0 0 8px;color:#52644e}
    #campaign-moment-status{display:block;font:12px/1.5 system-ui,sans-serif;color:#7d866d}
    #campaign-moment-skip{flex:none;min-height:42px;border:0;border-radius:7px;padding:11px 18px;background:#285b4a;color:#fff9e7;font:12px system-ui,sans-serif;cursor:pointer}
    .campaign-moment-dialog button:focus-visible{outline:3px solid #ae8c44;outline-offset:3px}
    @media(max-width:600px){.campaign-moment-dialog{width:calc(100vw - 18px);max-height:calc(100dvh - 18px);border-radius:13px}.campaign-moment-heading{padding:17px 17px 14px}.campaign-moment-heading h2{font-size:24px}.campaign-moment-footer{padding:16px;gap:13px;align-items:stretch;flex-direction:column}#campaign-moment-skip{width:100%}#campaign-moment-host{height:clamp(200px,34vh,300px)}}
  `;
  document.head.append(style);document.body.append(dialog);
  const title=dialog.querySelector('#campaign-moment-title'),body=dialog.querySelector('#campaign-moment-body'),host=dialog.querySelector('#campaign-moment-host'),status=dialog.querySelector('#campaign-moment-status'),skip=dialog.querySelector('#campaign-moment-skip');
  function finish(){
    if(!active)return;
    const record=active;active=null;
    if(record.view){lastDiagnostics=record.view.getDiagnostics();record.view.dispose();lastDiagnostics={...lastDiagnostics,disposed:true};}
    host.replaceChildren();onBusy(false);record.resolve();
    const target=record.opener;if(target?.isConnected&&!target.disabled)target.focus({preventScroll:true});
  }
  function close(){
    if(dialog.open)dialog.close();
    finish();
  }
  dialog.addEventListener('close',()=>{if(!dialog.open)finish();});
  dialog.querySelector('#campaign-moment-close').addEventListener('click',close);
  skip.addEventListener('click',()=>{active?.view?.skip();close();});
  async function play(event){
    if(disposed||!event||!KINDS.has(event.kind)||active)return;
    const preference=getPreference();
    if(!shouldShowMoment(event,preference))return;
    let resolve;const completion=new Promise(done=>{resolve=done;});
    const record={resolve,view:null,opener:document.activeElement,kind:event.kind};active=record;onBusy(true);
    title.textContent=event.title||DEFAULTS[event.kind];body.textContent=event.description||'';
    status.textContent='The outcome is already resolved. Skip whenever you like.';skip.textContent='Skip animation';
    host.replaceChildren();dialog.showModal();hush();cue(MOMENT_CUES[event.kind]);
    try{
      const {createVignette}=await import('./vignettes-3d.mjs');
      if(active!==record||disposed)return completion;
      record.view=createVignette(host,{kind:event.kind,building:event.building,child:Boolean(event.child),faction:event.faction==='you'?'you':'enemy',reducedMotion:Boolean(getReducedMotion()),
        onComplete:reason=>{if(active!==record)return;status.textContent=reason==='error'?'The scene is unavailable. Your result is safe; continue when ready.':'Moment complete. Return to your campaign when ready.';skip.textContent='Continue';},
        onError:()=>{if(active!==record)return;status.textContent='The scene is unavailable. You can continue safely.';skip.textContent='Continue';}
      });
    }catch{
      if(active===record){status.textContent='Your result is safe. Continue to return to the campaign.';skip.textContent='Continue';}
    }
    return completion;
  }
  return {play,close,dispose(){if(disposed)return;disposed=true;close();dialog.remove();style.remove();},getDiagnostics(){return {open:dialog.open,active:Boolean(active),kind:active?.kind||null,view:active?.view?.getDiagnostics()||null,last:lastDiagnostics,disposed};}};
}

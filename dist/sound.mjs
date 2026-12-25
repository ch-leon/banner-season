import {RATE,CUES,VOICES,TUNES,render,pitch} from './sound-bank.mjs';

// One player for the whole page. Sound is decoration: every call is safe to make at
// any time, returns at once, and does nothing where audio is off or unavailable.
const AHEAD=.9,BEAT=300,GRACE=600,REPEAT=.045;
const DUCK=new Set(['victory','defeat','standoff','capture','lost','level','reward','year','win','lose','battle','warn']);
const PRIORITY=['battle','town','map'];
let settings={sound:true,music:true},context=null,output=null,effects=null,music=null,broken=false;
let askedAt=-Infinity,timer=0,playing=null,started=false;
const buffers=new Map(),lastPlayed=new Map(),moods=new Set(['map']),history=[];

const now=()=>performance.now();
const mood=()=>PRIORITY.find(name=>moods.has(name));
function open(){
  if(context||broken)return;
  const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context){broken=true;return;}
  try{
    // Play alongside the player's own music, and respect the phone's silent switch.
    if(navigator.audioSession)navigator.audioSession.type='ambient';
    context=new Context();context.onstatechange=running;
    const limit=context.createDynamicsCompressor();limit.threshold.value=-12;limit.ratio.value=6;limit.connect(context.destination);
    output=context.createGain();output.connect(limit);
    effects=context.createGain();effects.connect(output);music=context.createGain();music.connect(output);
  }catch{broken=true;context=null;}
}
function buffer(name,recipe){
  let held=buffers.get(name);
  if(!held){const samples=render(recipe);held=context.createBuffer(1,samples.length,RATE);held.getChannelData(0).set(samples);buffers.set(name,held);}
  return held;
}
/** Draw the longer sounds between frames, before they are needed. */
function prepare(){
  const jobs=[...Object.entries(CUES),...Object.entries(VOICES).map(([name,v])=>[`voice:${name}`,v])];
  const next=()=>{const job=jobs.shift();if(!job||!context)return;try{buffer(...job);}catch{}setTimeout(next,30);};setTimeout(next,60);
}
/** Browsers allow sound only from inside a tap or key press, and may take it away again. */
function wake(){
  if(!settings.sound||broken||document.hidden)return;
  // A context made inside a tap may already be running, or may need asking.
  open();if(!context||started&&context.state==='running')return;
  askedAt=now();
  try{Promise.resolve(context.resume()).then(running).catch(()=>{});}catch{}
}
function running(){
  if(context?.state!=='running')return;
  if(!started){started=true;prepare();}
  syncMusic();
}
const audible=()=>Boolean(settings.sound&&context&&!document.hidden&&(context.state==='running'||now()-askedAt<GRACE));

export function cue(name,{delay=0,rate=1,gain=1}={}){
  const recipe=CUES[name];if(!recipe||!audible())return false;
  const at=context.currentTime+delay,last=lastPlayed.get(name);
  if(last!==undefined&&Math.abs(at-last)<REPEAT)return false;
  try{
    const source=context.createBufferSource(),level=context.createGain();
    source.buffer=buffer(name,recipe);source.playbackRate.value=rate;level.gain.value=gain;
    source.connect(level).connect(effects);source.onended=()=>{source.disconnect();level.disconnect();};source.start(at);
    lastPlayed.set(name,at);history.push(name);if(history.length>40)history.shift();
    if(DUCK.has(name)){const g=music.gain,end=at+recipe.len*.75;g.cancelScheduledValues(at);g.setTargetAtTime(.25,at,.05);g.setTargetAtTime(1,end,.5);}
    return true;
  }catch{return false;}
}

function stopTune(fade=.35){
  clearInterval(timer);timer=0;if(!playing)return;
  const {bus}=playing;playing=null;
  try{bus.gain.cancelScheduledValues(context.currentTime);bus.gain.setTargetAtTime(0,context.currentTime,fade/3);setTimeout(()=>bus.disconnect(),AHEAD*1000+2500);}catch{}
}
function schedule(){
  if(!playing||context.state!=='running')return;
  const {tune,bus}=playing,limit=context.currentTime+AHEAD;
  // After a pause, carry on from here rather than playing every missed note at once.
  if(playing.start+playing.until*tune.barSeconds<context.currentTime-.05)playing.start=context.currentTime+.05-playing.until*tune.barSeconds;
  const to=(limit-playing.start)/tune.barSeconds;
  for(const part of tune.parts)for(const note of part.notes){
    for(let at=note.at+Math.ceil((playing.until-note.at)/part.bars)*part.bars;at<to;at+=part.bars){
      const voice=VOICES[note.voice],source=context.createBufferSource(),level=context.createGain();
      source.buffer=buffer(`voice:${note.voice}`,voice);source.playbackRate.value=pitch(note.midi)/pitch(voice.base);
      level.gain.value=note.gain*tune.level*(.88+.12*Math.sin(at*7.3));
      source.connect(level).connect(bus);source.onended=()=>{source.disconnect();level.disconnect();};
      source.start(Math.max(context.currentTime,playing.start+at*tune.barSeconds));
    }
  }
  playing.until=Math.max(playing.until,to);
}
function syncMusic(){
  const name=settings.sound&&settings.music&&context?.state==='running'?mood():null;
  if(playing?.name===name||!playing&&!name)return;
  stopTune();if(!name)return;
  const bus=context.createGain();bus.connect(music);
  playing={name,tune:TUNES[name],bus,start:context.currentTime+.35,until:0};
  schedule();timer=setInterval(schedule,BEAT);
}
/** Say which screen is up. The battle outranks the town, which outranks the map. */
export function setMood(name,on){if(on)moods.add(name);else moods.delete(name);syncMusic();}

/** `sound` is everything; `music` is only the tunes. */
export function setAudio(next){
  const turnedOn=next.sound&&!settings.sound;settings={...settings,...next};
  // Turning sound on is itself the tap that lets a page which opened muted begin.
  if(turnedOn&&navigator.userActivation?.isActive!==false)wake();
  if(!context)return;
  const at=context.currentTime;output.gain.cancelScheduledValues(at);output.gain.setTargetAtTime(settings.sound?1:0,at,.02);
  syncMusic();
}
export function startAudio(){
  for(const type of ['pointerup','touchend','click','keydown'])window.addEventListener(type,wake,{capture:true,passive:true});
  window.addEventListener('click',event=>{const button=event.target.closest?.('button,summary');if(button&&!button.disabled&&button.getAttribute('aria-disabled')!=='true')cue('tap');},{capture:true});
  document.addEventListener('visibilitychange',()=>{
    if(!context)return;
    if(document.hidden)context.suspend?.().catch(()=>{});else if(settings.sound&&started)context.resume().then(running).catch(()=>{});
  });
}
export const audioDiagnostics=()=>({state:context?.state||'none',tune:playing?.name||null,settings:{...settings},history:[...history]});

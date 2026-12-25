// Every sound and tune in the game, made from arithmetic. Nothing here is recorded
// or copied, and nothing touches the browser, so the whole bank can be checked in Node.
export const RATE=32000;
const TAU=Math.PI*2;
export const pitch=midi=>440*2**((midi-69)/12);

/** Repeatable noise, so a sound is the same on every device. */
function noiseSource(seed){let x=seed*7919+1|0;return ()=>{x=Math.imul(x^x>>>15,1|x);x=x+Math.imul(x^x>>>7,61|x)^x;return ((x^x>>>14)>>>0)/2147483648-1;};}
function each(out,at,seconds,write){
  const from=Math.round(at*RATE),count=Math.min(Math.round(seconds*RATE),out.length-from);
  for(let i=0;i<count;i++)out[from+i]+=write(i/RATE,i);
}
/** A plain tone. `bend` slides it from a multiple of its pitch; `overtones` are [multiple, level]. */
function tone(out,{at=0,freq,len,gain=1,attack=.004,fall=6,bend=1,bendTime=.05,overtones=[],vibrato=0}){
  let phase=0;
  each(out,at,len,t=>{
    const f=freq*(1+(bend-1)*Math.exp(-t/bendTime))*(1+vibrato*Math.sin(TAU*5.2*t)*Math.min(1,t*4));
    phase+=TAU*f/RATE;let v=Math.sin(phase);for(const [multiple,level]of overtones)v+=level*Math.sin(phase*multiple);
    return v*gain*Math.min(1,t/attack)*Math.exp(-t*fall)*Math.min(1,(len-t)/.02);
  });
}
/** Filtered noise. `low` and `high` are the edges of what is kept, in hertz. */
function hiss(out,{at=0,len,gain=1,attack=.002,fall=10,low=200,high=4000,seed=1,swell=0}){
  const next=noiseSource(seed),up=1-Math.exp(-TAU*high/RATE),down=1-Math.exp(-TAU*low/RATE);let a=0,b=0;
  each(out,at,len,t=>{a+=up*(next()-a);b+=down*(a-b);
    const shape=swell?Math.sin(Math.PI*Math.min(1,t/len))**swell:Math.min(1,t/attack)*Math.exp(-t*fall);
    return (a-b)*gain*shape*Math.min(1,(len-t)/.02);});
}
/** A plucked string: a burst of noise going round a loop that loses its edge. */
function string(out,{at=0,freq,len,gain=1,bright=.5,sustain=.996,seed=3}){
  const next=noiseSource(seed),size=RATE/freq,count=Math.floor(size),loop=new Float32Array(count+1);let smooth=0;
  for(let i=0;i<=count;i++){smooth+=bright*(next()-smooth);loop[i]=smooth;}
  let mean=0;for(const v of loop)mean+=v/loop.length;for(let i=0;i<loop.length;i++)loop[i]-=mean;
  let peak=0;for(const v of loop)peak=Math.max(peak,Math.abs(v));
  let place=0;const step=(count+1)/size;
  each(out,at,len,t=>{
    // Read at the true pitch while the loop itself keeps a whole number of samples.
    const i=Math.floor(place),j=(i+1)%loop.length,v=loop[i]+(loop[j]-loop[i])*(place-i);
    loop[i]=sustain*(loop[i]*.5+loop[j]*.5);place+=step;if(place>=loop.length)place-=loop.length;
    return v/peak*gain*Math.min(1,t/.002)*Math.min(1,(len-t)/.05);
  });
}
const drum=(out,{at=0,freq=70,gain=1,len=.7})=>{tone(out,{at,freq,len,gain,attack:.002,fall:6.5,bend:2.1,bendTime:.03});hiss(out,{at,len:.09,gain:gain*.9,fall:45,low:120,high:1800,seed:5});};
const block=(out,{at=0,freq=900,gain=1})=>tone(out,{at,freq,len:.09,gain,attack:.001,fall:55,overtones:[[2.42,.4]]});
const chime=(out,{at=0,freq,gain=1,len=1.1,fall=4})=>tone(out,{at,freq,len,gain,attack:.002,fall,overtones:[[2.76,.32],[5.4,.12]]});
const horn=(out,{at=0,freq,gain=1,len=.4,fall=1.4})=>tone(out,{at,freq,len,gain,attack:.035,fall,overtones:[[2,.55],[3,.34],[4,.16],[5,.08]],bend:.96,bendTime:.03});
const clank=(out,{at=0,freq=1700,gain=1,seed=1})=>{tone(out,{at,freq,len:.22,gain:gain*.5,attack:.001,fall:20,overtones:[[1.51,.8],[2.33,.5]]});hiss(out,{at,len:.05,gain,fall:60,low:1500,high:9000,seed});};

/** Moments. `level` is the loudest point, so the mix is set here and nowhere else. */
export const CUES=Object.freeze({
  tap:{len:.1,level:.16,draw:o=>block(o,{freq:760})},
  tile:{len:.45,level:.2,draw:o=>string(o,{freq:pitch(74),len:.45,bright:.45,sustain:.985})},
  no:{len:.3,level:.24,draw:o=>{block(o,{freq:260});block(o,{at:.11,freq:210});}},
  step:{len:.22,level:.2,draw:o=>{hiss(o,{len:.07,fall:40,low:150,high:1500,seed:11});tone(o,{freq:105,len:.12,gain:.5,fall:32,bend:1.5});hiss(o,{at:.1,len:.07,gain:.7,fall:42,low:180,high:1900,seed:12});}},
  battle:{len:1.7,level:.5,draw:o=>{for(const [at,g]of[[0,1],[.26,.5],[.42,.6],[.58,1]])drum(o,{at,gain:g,freq:66});horn(o,{at:.62,freq:pitch(50),len:.3,gain:.35});horn(o,{at:.86,freq:pitch(57),len:.8,gain:.42});}},
  arrows:{len:.85,level:.24,draw:o=>{for(let i=0;i<7;i++)hiss(o,{at:i*.045,len:.42+i*.02,gain:.5,low:900+i*130,high:3600+i*300,swell:2.5,seed:20+i});}},
  charge:{len:1,level:.36,draw:o=>{for(let i=0;i<12;i++){const at=i*.075+(i%3)*.012;tone(o,{at,freq:86+i%3*14,len:.1,gain:.35+i*.045,fall:36,bend:1.6});hiss(o,{at,len:.04,gain:.3+i*.03,fall:60,low:200,high:1500,seed:30+i});}}},
  advance:{len:.95,level:.32,draw:o=>{for(let i=0;i<4;i++){drum(o,{at:i*.21,freq:92,gain:.45+i*.15,len:.25});clank(o,{at:i*.21+.02,freq:900,gain:.12,seed:41+i});}}},
  thud:{len:.4,level:.34,draw:o=>{for(let i=0;i<6;i++){tone(o,{at:i*.035,freq:150+i%3*35,len:.09,gain:.5,fall:38,bend:1.7});hiss(o,{at:i*.035,len:.03,gain:.6,fall:90,low:400,high:3200,seed:50+i});}}},
  clash:{len:.65,level:.46,draw:o=>{drum(o,{freq:60,gain:1,len:.5});for(const [at,f,g]of[[0,1500,.5],[.05,2050,.42],[.13,1240,.36],[.21,1820,.26]])clank(o,{at,freq:f,gain:g,seed:60+Math.round(at*100)});}},
  victory:{len:2,level:.5,draw:o=>{for(const [at,m,len]of[[0,62,.16],[.16,62,.16],[.32,67,.2],[.52,69,.2],[.72,74,1.2]]){horn(o,{at,freq:pitch(m),len,gain:.5});horn(o,{at,freq:pitch(m-5),len,gain:.24});}drum(o,{gain:.6});drum(o,{at:.72,gain:.9});}},
  defeat:{len:1.9,level:.4,draw:o=>{for(const [at,m,len]of[[0,62,.4],[.4,58,.4],[.8,55,1]])horn(o,{at,freq:pitch(m-12),len,gain:.5,fall:2});drum(o,{gain:.7,freq:52});drum(o,{at:.8,gain:.8,freq:46});}},
  standoff:{len:1.1,level:.36,draw:o=>{horn(o,{freq:pitch(50),len:.35,gain:.4});horn(o,{at:.36,freq:pitch(50),len:.6,gain:.4});drum(o,{at:.36,gain:.6});}},
  capture:{len:2.2,level:.5,draw:o=>{drum(o,{gain:.9});[62,67,69,74,79].forEach((m,i)=>string(o,{at:.05+i*.085,freq:pitch(m),len:1.5,gain:.5,seed:70+i}));horn(o,{at:.5,freq:pitch(67),len:.22,gain:.4});horn(o,{at:.74,freq:pitch(74),len:1,gain:.46});horn(o,{at:.74,freq:pitch(71),len:1,gain:.3});chime(o,{at:.74,freq:pitch(86),gain:.24});}},
  lost:{len:1.75,level:.42,draw:o=>{drum(o,{freq:50});[69,65,62,58].forEach((m,i)=>string(o,{at:.12+i*.17,freq:pitch(m-12),len:1,gain:.6,seed:80+i}));}},
  build:{len:.75,level:.44,draw:o=>{tone(o,{at:.2,freq:120,len:.25,gain:.9,fall:20,bend:1.8});hiss(o,{at:.2,len:.12,gain:.7,fall:28,low:150,high:2200,seed:90});block(o,{at:.36,freq:640,gain:.55});block(o,{at:.48,freq:820,gain:.6});}},
  clear:{len:.6,level:.32,draw:o=>{for(let i=0;i<5;i++)block(o,{at:i*.06+(i%2)*.02,freq:520-i*60,gain:.7-i*.08});hiss(o,{at:.05,len:.5,gain:.5,fall:8,low:200,high:1600,seed:95});}},
  coin:{len:.35,level:.07,draw:o=>{chime(o,{freq:pitch(88),len:.12,fall:22});chime(o,{at:.06,freq:pitch(93),len:.28,fall:14});}},
  coins:{len:.8,level:.22,draw:o=>[88,93,91,95,100].forEach((m,i)=>chime(o,{at:i*.065,freq:pitch(m),len:.4,fall:12,gain:.6+i*.1}))},
  level:{len:2.1,level:.46,draw:o=>{[67,71,74,79,83,86].forEach((m,i)=>{string(o,{at:i*.09,freq:pitch(m),len:1.2,gain:.45,seed:100+i});chime(o,{at:i*.09,freq:pitch(m+12),len:.6,gain:.14});});for(const m of[67,74,79,83])string(o,{at:.66,freq:pitch(m),len:1.4,gain:.34,seed:m});chime(o,{at:.66,freq:pitch(91),gain:.3,len:1.4,fall:2.6});drum(o,{at:.66,gain:.5});}},
  reward:{len:1.4,level:.38,draw:o=>{[74,79,83,86,91].forEach((m,i)=>chime(o,{at:i*.07,freq:pitch(m),gain:.5,len:1.05,fall:4.5}));drum(o,{gain:.35});}},
  year:{len:3.4,level:.42,draw:o=>{const f=pitch(50);tone(o,{freq:f,len:3.4,gain:.8,attack:.003,fall:1.2,overtones:[[2.01,.5],[2.98,.32],[4.17,.2],[5.43,.12]]});tone(o,{freq:f*1.006,len:3.4,gain:.5,attack:.003,fall:1.1});hiss(o,{len:.05,gain:.4,fall:70,low:300,high:2600,seed:110});}},
  joy:{len:1.6,level:.34,draw:o=>[74,78,81,86].forEach((m,i)=>{string(o,{at:i*.13,freq:pitch(m),len:1.1,gain:.55,seed:120+i});chime(o,{at:i*.13,freq:pitch(m),len:.5,gain:.12});})},
  warn:{len:1.5,level:.44,draw:o=>{for(const at of[0,.2,.4,.75])drum(o,{at,freq:54,gain:at===.75?1:.6});horn(o,{at:.75,freq:pitch(45),len:.7,gain:.4});horn(o,{at:.75,freq:pitch(46),len:.7,gain:.3});}},
  passing:{len:2.6,level:.34,draw:o=>{[74,71,69,67,62].forEach((m,i)=>string(o,{at:i*.28,freq:pitch(m),len:1.4,gain:.6,bright:.35,seed:130+i}));chime(o,{at:1.12,freq:pitch(50),len:1.4,gain:.35,fall:2});}},
  win:{len:4.2,level:.55,draw:o=>{const tune=[[0,67,.2],[.22,67,.2],[.44,67,.2],[.66,71,.42],[1.1,69,.2],[1.32,71,.2],[1.54,74,.5],[2.08,79,2]];for(const [at,m,len]of tune){horn(o,{at,freq:pitch(m),len,gain:.46});horn(o,{at,freq:pitch(m-8),len,gain:.18});}for(const at of[0,.66,1.54,1.8,1.94,2.08])drum(o,{at,gain:.6});[79,83,86,91,95].forEach((m,i)=>chime(o,{at:2.1+i*.1,freq:pitch(m),gain:.22,len:1.5,fall:2.5}));}},
  lose:{len:4,level:.36,draw:o=>{[69,67,64,62,57].forEach((m,i)=>tone(o,{at:i*.6,freq:pitch(m),len:i===4?1.6:.75,gain:.6,attack:.09,fall:.8,vibrato:.006,overtones:[[2,.18],[3,.06]]}));chime(o,{at:2.4,freq:pitch(45),len:1.6,gain:.4,fall:1.8});}}
});

/** Instruments for the music. Each is drawn once at `base` and shifted to other notes. */
export const VOICES=Object.freeze({
  koto:{base:69,len:1.8,level:.8,draw:o=>string(o,{freq:pitch(69),len:1.8,bright:.42,sustain:.997})},
  low:{base:45,len:2,level:.8,draw:o=>string(o,{freq:pitch(45),len:2,bright:.3,sustain:.994,seed:4})},
  flute:{base:74,len:1.1,level:.6,draw:o=>{tone(o,{freq:pitch(74),len:1.1,attack:.08,fall:.9,vibrato:.005,overtones:[[2,.16],[3,.05]]});hiss(o,{len:1,gain:.12,low:900,high:3000,swell:1,seed:6});}},
  drum:{base:36,len:.6,level:.9,draw:o=>drum(o,{freq:pitch(36),len:.6})},
  block:{base:79,len:.1,level:.6,draw:o=>block(o,{freq:pitch(79)})}
});
export function render({len,level,draw}){
  const out=new Float32Array(Math.ceil(len*RATE));draw(out);
  let peak=0;for(const v of out)peak=Math.max(peak,Math.abs(v));
  if(peak)for(let i=0;i<out.length;i++)out[i]*=level/peak;
  return out;
}

const STEPS={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
/** "D4 . Bb3 -" is one bar: a note or a rest for each equal part of it. */
function bars(voice,gain,text){
  const notes=[];const lines=text.trim().split('|').map(b=>b.trim().split(/\s+/));
  lines.forEach((bar,b)=>bar.forEach((mark,i)=>{const m=/^([A-G])(b|#)?(\d)$/.exec(mark);if(m)notes.push({at:b+i/bar.length,midi:12*(Number(m[3])+1)+STEPS[m[1]]+(m[2]==='b'?-1:m[2]?1:0),voice,gain});}));
  return {notes,bars:lines.length};
}
/** Notes are placed in bars from 0. Voices of different lengths drift, so loops repeat less often. */
function tune(barSeconds,level,...parts){return Object.freeze({barSeconds,level,parts});}
export const TUNES=Object.freeze({
  // Open country: unhurried, with more air than notes.
  map:tune(3.2,.17,
    bars('koto',.8,`D5 . . A4 B4 . . . | G4 . A4 . . . . . | E4 . G4 A4 . . B4 . | A4 . . . . . . . |
      D5 . . E5 B4 . . . | A4 . G4 . E4 . . . | G4 . . A4 . . E4 . | D4 . . . . . . . |
      . . . . . . . . | B4 . . A4 G4 . . . | A4 . B4 . D5 . . . | E5 . . D5 . . . . |
      B4 . A4 . G4 . E4 . | G4 . . . A4 . . . | E4 . . G4 . . . . | D4 . . . . . . .`),
    bars('low',.7,`D2 . A2 . | G2 . D3 . | E2 . B2 . | A2 . . . | D2 . A2 . | G2 . . . | E2 . A2 . | D2 . . .`),
    bars('flute',.34,`. . . . | . . . . | . . . . | . . . . | . . . . | . . . . | . . . . | . . . . | D5 . B4 A4 | G4 . . . | . . . . | . . . . | . . . . | . . . . | . . . . | . . . .`)),
  // Home: a small working town with a skip in it.
  town:tune(2.1,.15,
    bars('koto',.8,`G4 . B4 D5 . B4 A4 . | G4 . A4 B4 . . D4 . | E4 . G4 A4 . G4 E4 . | D4 . E4 G4 . . . . |
      G4 . B4 D5 . E5 D5 . | B4 . A4 G4 . . A4 . | B4 . A4 G4 E4 . D4 . | G4 . . . . . . . |
      E5 . D5 B4 . D5 . . | A4 . B4 D5 . . . . | E5 . D5 B4 . A4 G4 . | A4 . . . D4 . . . |
      G4 . B4 D5 . B4 A4 . | G4 . E4 D4 . . E4 . | G4 . A4 B4 . A4 . . | G4 . . . . . . .`),
    bars('low',.7,`G2 . D3 . | G2 . D3 . | E2 . B2 . | D2 . A2 . | G2 . D3 . | E2 . B2 . | D2 . A2 . | G2 . D3 .`),
    bars('block',.18,`. . G5 . . . G5 D5 | . . G5 . . . G5 .`)),
  // The field: drums first, everything else short.
  battle:tune(1.8,.24,
    bars('drum',1,`C2 . . C2 . . C2 . | C2 . . C2 . C2 C2 . | C2 . . C2 . . C2 . | C2 . C2 . C2 C2 C2 C2`),
    bars('low',.75,`D2 . D2 . Eb2 . D2 . | D2 . D2 . G2 . Eb2 . | D2 . D2 . Eb2 . D2 . | Bb1 . . . A1 . . .`),
    bars('koto',.55,`D4 . . Eb4 D4 . A3 . | . . . . . . . . | D4 . . G4 Eb4 . D4 . | . . . . . . . . | A4 . . Bb4 A4 . G4 . | Eb4 . . . D4 . . . | G4 . Eb4 . D4 . A3 . | D4 . . . . . . .`),
    bars('block',.22,`G5 . G5 G5 . G5 G5 .`))
});

// The sound bank is arithmetic, so length, level and tuning can be checked without speakers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RATE,CUES,VOICES,TUNES,render,pitch} from '../dist/sound-bank.mjs';

const all=[...Object.entries(CUES),...Object.entries(VOICES)];
test('every sound renders clean, at its own level, and ends in silence',()=>{
  for(const [name,recipe]of all){
    const out=render(recipe);let peak=0,sum=0;
    for(const v of out){assert.ok(Number.isFinite(v),`${name} has a broken sample`);peak=Math.max(peak,Math.abs(v));sum+=v;}
    assert.ok(Math.abs(peak-recipe.level)<1e-4,`${name} peaks at ${peak}`);
    assert.ok(Math.abs(sum/out.length)<.02,`${name} leans off centre`);
    const tail=out.slice(-RATE*.004|0);assert.ok(Math.max(...tail.map(Math.abs))<recipe.level*.12,`${name} is cut off`);
    assert.ok(recipe.len<=4.5,`${name} runs too long`);
  }
});
test('sounds heard constantly stay quieter than the big moments',()=>{
  for(const small of ['tap','tile','step','coin'])for(const big of ['capture','level','win','victory'])assert.ok(CUES[small].level*2<=CUES[big].level,`${small} against ${big}`);
});
test('the plucked string is in tune across the range the music uses',()=>{
  for(const {base,...voice}of [VOICES.koto,VOICES.low]){
    const out=render(voice),from=RATE*.2|0,window=4096,target=RATE/pitch(base);let best=0,lag=0;
    for(let l=Math.floor(target*.9);l<=target*1.1;l++){let sum=0;for(let i=0;i<window;i++)sum+=out[from+i]*out[from+i+l];if(sum>best){best=sum;lag=l;}}
    assert.ok(Math.abs(1200*Math.log2(lag/target))<25,`string at ${base} is out of tune: ${lag} against ${target}`);
  }
});
test('each tune fills its bars with notes its instruments can reach',()=>{
  for(const [name,tune]of Object.entries(TUNES)){
    assert.ok(tune.level<=.25,`${name} is too loud to sit under play`);
    for(const part of tune.parts){assert.ok(part.notes.length,`${name} has an empty part`);
      for(const n of part.notes){assert.ok(n.at>=0&&n.at<part.bars);assert.ok(Math.abs(n.midi-VOICES[n.voice].base)<=14,`${name}: ${n.voice} ${n.midi} is stretched too far`);}}
  }
});

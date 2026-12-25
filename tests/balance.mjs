// npm run balance [-- maps [rewards]]. With `rewards`, compares each pair of
// town rewards instead of the players. Otherwise plays full campaigns with every scripted player
// and checks the results against the targets for the core rules.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {PLAYERS,playCampaign,summarize} from './balance-players.mjs';
import {TOWN_REWARDS} from '../dist/town-rewards.mjs';

const levels=['gentle','standard','hard'];
if(!isMainThread){
  const {difficulty,maps,side}=workerData;
  if(side)parentPort.postMessage(summarize(Array.from({length:maps},(_,i)=>playCampaign('builder',{seed:1000+i*7919},{side}))));
  else   parentPort.postMessage(Object.keys(PLAYERS).map(player=>[`${difficulty} ${player}`,summarize(Array.from({length:maps},(_,i)=>playCampaign(player,{seed:1000+i*7919,difficulty})))]));
}else if(process.argv[3]==='rewards'){
  const maps=Math.max(1,Number(process.argv[2])||40);
  const play=side=>new Promise((resolve,reject)=>{const worker=new Worker(new URL(import.meta.url),{workerData:{maps,side}});worker.once('message',resolve);worker.once('error',reject);});
  for(const [level,pair] of Object.entries(TOWN_REWARDS)){
    const [one,two]=(await Promise.all([0,1].map(i=>play({[level]:i})))).map(r=>Math.round(r.winRate*100)),ok=Math.abs(one-two)<=15;
    console.log(`${ok?'PASS':'FAIL'} Level ${level}: ${pair[0].name} wins ${one}%, ${pair[1].name} wins ${two}%`);if(!ok)process.exitCode=1;
  }
}else{
  const maps=Math.max(1,Number(process.argv[2])||40);
  const batches=await Promise.all(levels.map(difficulty=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{difficulty,maps}});
    worker.once('message',resolve);worker.once('error',reject);
  })));
  const results=Object.fromEntries(batches.flat()),at=(d,p)=>results[`${d} ${p}`];
  const percent=n=>`${Math.round(n*100)}%`.padStart(4);
  console.log(`${maps} maps each\n${'player'.padEnd(18)}wins  median win  first win  median end  first end  towns  won by an heir`);
  for(const [name,r] of Object.entries(results))console.log(`${name.padEnd(18)}${percent(r.winRate)}${String(r.winYear??'-').padStart(12)}${String(r.firstWin??'-').padStart(11)}${String(r.endYear).padStart(12)}${String(r.earliestEnd).padStart(11)}${r.towns.toFixed(1).padStart(7)}${percent(r.heirsWin).padStart(16)}`);
  const builder=at('standard','builder'),every=test=>levels.every(test);
  const targets=[
    ['Doing nothing survives past year 5 and never wins',every(d=>at(d,'idle').earliestEnd>5&&!at(d,'idle').winRate)],
    ['Taking the first village and stopping survives past year 6 and never wins',every(d=>at(d,'settler').earliestEnd>6&&!at(d,'settler').winRate)],
    ['Staying home never wins',every(d=>!at(d,'home').winRate)],
    ['Rushing without recovering wins less than a third',every(d=>at(d,'rush').winRate<1/3)],
    ['Building and expanding wins 60 to 85% on Standard',builder.winRate>=.6&&builder.winRate<=.85],
    ['Standard wins start no earlier than year 8, with a median in years 12 to 30',builder.firstWin>=8&&builder.winYear>=12&&builder.winYear<=30],
    ['Missions and dungeons are worth it but not needed: within 15 points of the builder on Standard',Math.abs(at('standard','adventurer').winRate-builder.winRate)<=.15+1e-9],
    ['Gentle is easier than Standard, and Hard is harder',at('gentle','builder').winRate>builder.winRate&&builder.winRate>at('hard','builder').winRate]
  ];
  console.log('');
  for(const [name,ok] of targets)console.log(`${ok?'PASS':'FAIL'} ${name}`);
  if(targets.some(([,ok])=>!ok))process.exitCode=1;
}

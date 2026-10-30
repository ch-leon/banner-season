import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activePoliticalThreat, validPoliticalThreat, politicalThreatRisk, politicalThreatOutlook,
  beginPoliticalThreat, planPoliticalProtection, advancePoliticalThreat
} from '../dist/political-threat.mjs';

const copy = structuredClone;
const location = {x:1,y:8};
function fixture({seed=614923, mortality='ruthless', difficulty='standard'}={}) {
  const target={id:'hana',name:'Hana',role:'Ruler',age:42,stress:0,injury:0};
  const source={id:'ren',name:'Ren',role:'Commander',age:21,resentment:75,
    claim:{stage:'petition',openedYear:1,dueYear:2},
    grievances:[{year:1,reason:'Passed over when Aki was named heir',resolved:false}]};
  return {year:1,mapSize:11,ruler:'hana',rng:seed,people:[target,source],settings:{mortality,difficulty},campaign:{ended:false},gold:60,court:3,log:[],last:''};
}
const target=s=>s.people[0];
const source=s=>s.people[1];
const input=s=>({source:source(s),grievance:source(s).grievances[0],location,sourceLocation:location});
function warn(s) {assert.equal(beginPoliticalThreat(s,target(s),input(s)),true);return target(s).politicalThreat;}
function resolve(s,at=location) {s.year=target(s).politicalThreat.resolveYear;return advancePoliticalThreat(s,target(s),{location:at});}

test('peaceful stress and bare resentment never create a political mortality roll',()=>{
  for(const mortality of ['ruthless','legacy'])for(const difficulty of ['gentle','standard','hard']){
    const s=fixture({mortality,difficulty});target(s).stress=100;source(s).resentment=100;delete source(s).claim;
    for(let year=1;year<=60;year++){s.year=year;const before=copy(s);assert.equal(beginPoliticalThreat(s,target(s),input(s)),false);assert.deepEqual(advancePoliticalThreat(s,target(s),{location}),{changed:false,death:false,injury:0});assert.deepEqual(s,before);}
  }
});

test('a concrete local claim and unresolved grievance create one immutable two-year warning',()=>{
  const s=fixture(),before=copy(s),threat=warn(s);
  assert.deepEqual(threat,{stage:'warned',sourceId:'ren',cause:{kind:'unresolved-claim',year:1,reason:'Passed over when Aki was named heir'},onsetYear:1,changedYear:1,resolveYear:3,plan:'none',location});
  assert.equal(validPoliticalThreat(threat,s.year,s.mapSize),true);assert.equal(activePoliticalThreat(target(s)),true);
  assert.equal(s.rng,before.rng);assert.equal(s.gold,before.gold);assert.equal(s.court,before.court);assert.equal(target(s).injury,0);assert.match(s.log[0].text,/No immediate attack/);
  const sealed=copy(threat);source(s).grievances[0].reason='Later claim';assert.deepEqual(threat,sealed);assert.equal(beginPoliticalThreat(s,target(s),input(s)),false);
});

test('the inception gate requires political cause adult authority and real local opportunity',()=>{
  const changes=[s=>target(s).age=17,s=>target(s).role='Deceased',s=>source(s).age=17,s=>source(s).role='Rebel',s=>source(s).exiled=true,s=>source(s).resentment=69,s=>delete source(s).resentment,s=>source(s).claim.stage='settled',s=>source(s).claim.stage='revolt',s=>source(s).grievances[0].resolved=true,s=>source(s).grievances[0].year=2,s=>source(s).grievances[0].year=0,s=>source(s).grievances[0].reason='',s=>s.ruler='ren',s=>s.campaign.ended=true];
  for(const change of changes){const s=fixture();change(s);const before=copy(s);assert.equal(beginPoliticalThreat(s,target(s),input(s)),false);assert.deepEqual(s,before);}
  for(const positions of [{location:null},{sourceLocation:null},{sourceLocation:{x:4,y:8}},{location:{x:-1,y:8}},{sourceLocation:{x:1,y:11}}]){
    const s=fixture(),before=copy(s);assert.equal(beginPoliticalThreat(s,target(s),{...input(s),...positions}),false);assert.deepEqual(s,before);
  }
  const s=fixture(),before=copy(s);assert.equal(beginPoliticalThreat(s,target(s),{...input(s),source:copy(source(s))}),false);assert.deepEqual(s,before);
});

test('two-tile witnesses and army-shaped physical evidence retain only exact persisted coordinates',()=>{
  const s=fixture();assert.equal(beginPoliticalThreat(s,target(s),{...input(s),location:{...location,id:'willow',ap:8},sourceLocation:{x:3,y:6,id:'ren-army',hp:100}}),true);assert.deepEqual(target(s).politicalThreat.location,location);assert.equal(validPoliticalThreat(target(s).politicalThreat,1,11),true);
});

test('the entire intervening annual year has no attack draw and leaves counterplay available',()=>{
  const s=fixture();warn(s);const initial=copy(s);assert.deepEqual(advancePoliticalThreat(s,target(s),{location}),{changed:false,death:false,injury:0});assert.deepEqual(s,initial);s.year=2;const before=copy(s);assert.deepEqual(advancePoliticalThreat(s,target(s),{location}),{changed:false,death:false,injury:0});assert.deepEqual(s,before);assert.equal(planPoliticalProtection(s,target(s),'guard'),true);assert.equal(target(s).politicalThreat.resolveYear,3);
});

test('guard and conciliation change only the episode with caller-owned payment and injury',()=>{
  const s=fixture();warn(s);s.year=2;let before=copy(s);assert.equal(planPoliticalProtection(s,target(s),'guard'),true);before.people[0].politicalThreat={...before.people[0].politicalThreat,stage:'guarded',plan:'guard',changedYear:2};assert.deepEqual(s,before);assert.deepEqual(politicalThreatRisk(s,target(s)),{death:0,injury:20});
  before=copy(s);assert.equal(planPoliticalProtection(s,target(s),'conciliate'),true);before.people[0].politicalThreat={...before.people[0].politicalThreat,stage:'averted',plan:'conciliate',changedYear:2};assert.deepEqual(s,before);assert.deepEqual(politicalThreatRisk(s,target(s)),{death:0,injury:0});assert.equal(activePoliticalThreat(target(s)),false);const safe=copy(s);s.year=3;assert.deepEqual(advancePoliticalThreat(s,target(s),{location}),{changed:false,death:false,injury:0});assert.equal(s.rng,safe.rng);
});

test('duplicates downgrades expired and unavailable counterplay are atomically rejected',()=>{
  const s=fixture();warn(s);assert.equal(planPoliticalProtection(s,target(s),'guard'),true);let before=copy(s);for(const kind of ['guard','unknown',null]){assert.equal(planPoliticalProtection(s,target(s),kind),false);assert.deepEqual(s,before);}assert.equal(planPoliticalProtection(s,target(s),'conciliate'),true);before=copy(s);for(const kind of ['guard','conciliate']){assert.equal(planPoliticalProtection(s,target(s),kind),false);assert.deepEqual(s,before);}
  for(const mode of ['missing','expired','ended','Deceased','Rebel','Exiled','exiled']){const x=fixture();warn(x);if(mode==='missing')delete target(x).politicalThreat;else if(mode==='expired')x.year=3;else if(mode==='ended')x.campaign.ended=true;else if(mode==='exiled')target(x).exiled=true;else target(x).role=mode;const saved=copy(x);assert.equal(planPoliticalProtection(x,target(x),'conciliate'),false,mode);assert.deepEqual(x,saved);}
});

test('the fixed plot does not inspect its claimant after warning or retarget after succession',()=>{
  const a=fixture({seed:1});warn(a);const b=copy(a);source(b).role='Deceased';source(b).claim.stage='settled';source(b).resentment=0;source(b).grievances[0].resolved=true;
  a.ruler=b.ruler='aki';target(a).role=target(b).role='Mentor';assert.deepEqual(politicalThreatOutlook(a,target(a)),politicalThreatOutlook(b,target(b)));assert.deepEqual(resolve(a),resolve(b));assert.deepEqual(target(a).politicalThreat,target(b).politicalThreat);assert.equal(target(a).politicalThreat.stage,'fatal');assert.equal(a.rng,b.rng);
});

test('departing beyond two tiles removes opportunity without an attack roll',()=>{
  for(const at of [{x:4,y:8},{x:1,y:5},null]){const s=fixture({seed:1});warn(s);const rng=s.rng;assert.deepEqual(resolve(s,at),{changed:true,death:false,injury:0});assert.equal(target(s).politicalThreat.stage,'escaped');assert.equal(s.rng,rng);assert.equal(target(s).injury,0);assert.equal(validPoliticalThreat(target(s).politicalThreat,s.year,s.mapSize),true);}
  const boundary=fixture({seed:1});warn(boundary);assert.equal(resolve(boundary,{x:3,y:6}).death,true,'two tiles remains the recorded opportunity');
});

test('an interrupted past-deadline episode expires without a fresh uncounterable roll',()=>{
  const s=fixture({seed:1});warn(s);target(s).role='Rebel';s.year=3;const before=copy(s);assert.deepEqual(advancePoliticalThreat(s,target(s),{location}),{changed:false,death:false,injury:0});assert.deepEqual(s,before);target(s).role='Mentor';s.year=4;const rng=s.rng;assert.deepEqual(advancePoliticalThreat(s,target(s),{location}),{changed:true,death:false,injury:0});assert.equal(target(s).politicalThreat.stage,'escaped');assert.equal(s.rng,rng);
});

test('seeded outcomes spend one draw once and leave actual injury and death to the kernel',()=>{
  for(const seed of [1,614923,100000,10000]){const s=fixture({seed});warn(s);const result=resolve(s);assert.equal(result.changed,true);assert.equal(result.death,result.injury?false:target(s).politicalThreat.stage==='fatal');assert.equal(target(s).role,'Ruler');assert.equal(target(s).injury,0);assert.notEqual(s.rng,seed);const saved=copy(s);assert.deepEqual(advancePoliticalThreat(s,target(s),{location}),{changed:false,death:false,injury:0});assert.deepEqual(s,saved);s.year++;const rng=s.rng;assert.equal(advancePoliticalThreat(s,target(s),{location}).changed,false);assert.equal(s.rng,rng);}
});

test('rates are disjoint twenty fatal forty wounded or guarded zero fatal twenty wounded',()=>{
  for(const mortality of ['ruthless','legacy'])for(const plan of ['none','guard','conciliate']){
    const counts={fatal:0,wounded:0,survived:0,averted:0};let expectedFatal=0,expectedWounded=0;
    for(let seed=1;seed<=1000;seed++){
      const s=fixture({seed:seed*7919,mortality});warn(s);if(plan!=='none')assert.equal(planPoliticalProtection(s,target(s),plan),true);const probe=copy(s);let n=probe.rng|0;n^=n<<13;n^=n>>>17;n^=n<<5;const roll=(n>>>0)/4294967296*100;
      const fatal=plan==='none'&&mortality==='ruthless'?20:0,injury=plan==='none'?40:plan==='guard'?20:0;
      if(plan!=='conciliate'){expectedFatal+=Number(roll<fatal);expectedWounded+=Number(roll>=fatal&&roll<fatal+injury);}resolve(s);counts[target(s).politicalThreat.stage]++;
    }
    assert.equal(counts.fatal,expectedFatal);assert.equal(counts.wounded,expectedWounded);if(plan==='conciliate')assert.equal(counts.averted,1000);else assert.equal(counts.fatal+counts.wounded+counts.survived,1000);
    if(mortality==='legacy'||plan!=='none')assert.equal(counts.fatal,0);
  }
});

test('enemy difficulty never changes seeded political danger or protection',()=>{
  for(const plan of ['none','guard'])for(const seed of [1,614923,100000]){
    const states=['gentle','standard','hard'].map(difficulty=>{const s=fixture({seed,difficulty});warn(s);if(plan==='guard')planPoliticalProtection(s,target(s),plan);const result=resolve(s);return {result,episode:target(s).politicalThreat,rng:s.rng};});assert.deepEqual(states[0],states[1]);assert.deepEqual(states[1],states[2]);
  }
});

test('JSON reloads at warning decision deadline and outcome never reroll or restamp the cause',()=>{
  for(const seed of [1,614923,100000])for(const plan of ['none','guard','conciliate']){
    const a=fixture({seed});warn(a);let b=JSON.parse(JSON.stringify(a));assert.deepEqual(b,a);a.year=b.year=2;if(plan!=='none'){assert.equal(planPoliticalProtection(a,target(a),plan),true);assert.equal(planPoliticalProtection(b,target(b),plan),true);}b=JSON.parse(JSON.stringify(b));a.year=b.year=3;assert.deepEqual(advancePoliticalThreat(a,target(a),{location}),advancePoliticalThreat(b,target(b),{location}));assert.deepEqual(b,a);b=JSON.parse(JSON.stringify(b));const before=copy(b);assert.equal(advancePoliticalThreat(b,target(b),{location}).changed,false);assert.deepEqual(b,before);assert.equal(validPoliticalThreat(target(b).politicalThreat,b.year,b.mapSize),true);
  }
});

test('outlooks are pure dated evidence and stale receipt never offers a fresh counterplay window',()=>{
  const s=fixture();warn(s);const before=copy(s);for(let i=0;i<100;i++){assert.deepEqual(politicalThreatRisk(s,target(s)),{death:20,injury:40});assert.equal(politicalThreatOutlook(s,target(s)).overdue,false);}assert.deepEqual(s,before);
  for(const year of [3,4]){s.year=year;const saved=copy(s),out=politicalThreatOutlook(s,target(s));assert.equal(out.overdue,true);assert.equal(out.outcomeYear,3);assert.match(out.description,/awaits an updated account/);assert.doesNotMatch(out.description,/before Year|risk|next year|protection is arranged/i);assert.deepEqual(s,saved);}
  const absent=fixture();assert.equal(politicalThreatOutlook(absent,target(absent)).stage,'none');assert.equal(target(absent).politicalThreat,undefined);
});

test('old saves never gain political records just through validation or reading',()=>{
  const s=fixture(),before=copy(s);assert.equal(validPoliticalThreat(undefined,1,11),true);politicalThreatOutlook(s,target(s));politicalThreatRisk(s,target(s));assert.deepEqual(s,before);assert.equal(validPoliticalThreat(null,1,11),false);
});

test('record validation rejects unknown fields impossible plans dates locations and causal snapshots',()=>{
  const s=fixture(),t=warn(s),mutations=[x=>x.extra=true,x=>delete x.sourceId,x=>x.sourceId='',x=>x.sourceId='x'.repeat(301),x=>x.stage='plotting',x=>x.plan='care',x=>x.cause=null,x=>x.cause.kind='stress',x=>x.cause.reason='',x=>x.cause.extra=true,x=>x.cause.year=0,x=>x.cause.year=2,x=>x.onsetYear=0,x=>x.changedYear=0,x=>x.changedYear=2,x=>x.resolveYear=2,x=>x.location={x:11,y:8},x=>x.location={x:1,y:8,army:'willow'},x=>x.location=null,x=>x.plan='guard'];
  for(const change of mutations){const bad=copy(t);change(bad);const before=copy(bad);assert.equal(validPoliticalThreat(bad,1,11),false);assert.deepEqual(bad,before);}
  for(const value of [null,[],{},'warned',0,false])assert.equal(validPoliticalThreat(value,1,11),false);
  assert.equal(validPoliticalThreat(t,0,11),false);assert.equal(validPoliticalThreat(t,1,0),false);assert.equal(validPoliticalThreat(t,1,8),false);
});

test('every accepted phase has coherent plan and dates and survives serialization',()=>{
  const s=fixture(),t=warn(s),cases=[['warned','none',1,1],['guarded','guard',1,1],['guarded','guard',2,2],['averted','conciliate',1,1],['averted','conciliate',2,2],['escaped','none',3,3],['escaped','guard',4,4],['survived','none',3,3],['survived','guard',3,3],['wounded','none',3,3],['wounded','guard',3,3],['fatal','none',3,3]];
  for(const [stage,plan,changedYear,year] of cases){const record={...t,stage,plan,changedYear};assert.equal(validPoliticalThreat(record,year,11),true,stage);assert.equal(validPoliticalThreat(JSON.parse(JSON.stringify(record)),year,11),true);}
  for(const [stage,plan,changedYear,year] of [['guarded','none',2,2],['averted','none',2,2],['averted','conciliate',3,3],['fatal','guard',3,3],['wounded','conciliate',3,3],['survived','none',2,2],['warned','none',2,2]])assert.equal(validPoliticalThreat({...t,stage,plan,changedYear},year,11),false,stage);
});

test('the same historical grievance cannot restart and a new cause waits three terminal years',()=>{
  const s=fixture();warn(s);assert.equal(planPoliticalProtection(s,target(s),'conciliate'),true);s.year=4;let before=copy(s);assert.equal(beginPoliticalThreat(s,target(s),input(s)),false);assert.deepEqual(s,before);
  source(s).grievances.unshift({year:3,reason:'A subsequent settlement was broken',resolved:false});s.year=3;before=copy(s);assert.equal(beginPoliticalThreat(s,target(s),input(s)),false);assert.deepEqual(s,before);s.year=4;assert.equal(beginPoliticalThreat(s,target(s),input(s)),true);assert.equal(target(s).politicalThreat.onsetYear,4);assert.equal(target(s).politicalThreat.cause.year,3);
});

test('A to B to A cannot recycle an older grievance after an intervening different plot',()=>{
  const s=fixture();warn(s);assert.equal(planPoliticalProtection(s,target(s),'conciliate'),true);
  s.year=4;source(s).grievances.unshift({year:3,reason:'A subsequent settlement was broken',resolved:false});assert.equal(beginPoliticalThreat(s,target(s),input(s)),true);assert.equal(planPoliticalProtection(s,target(s),'conciliate'),true);
  s.year=7;const before=copy(s);assert.equal(beginPoliticalThreat(s,target(s),{...input(s),grievance:source(s).grievances[1]}),false);assert.deepEqual(s,before);
  const contemporaneous={year:4,reason:'Another dispute in the previous warning year',resolved:false};source(s).grievances.unshift(contemporaneous);assert.equal(beginPoliticalThreat(s,target(s),input(s)),false,'same-year ordering cannot establish a fresh later cause');
  source(s).grievances.unshift({year:6,reason:'A genuinely later promise was broken',resolved:false});assert.equal(beginPoliticalThreat(s,target(s),input(s)),true);assert.equal(target(s).politicalThreat.cause.year,6);
});

test('invalid episodes and ended campaigns do not resolve or consume randomness',()=>{
  for(const mode of ['invalid','ended','dead','minor']){const s=fixture();warn(s);s.year=3;if(mode==='invalid')target(s).politicalThreat.plan='magic';if(mode==='ended')s.campaign.ended=true;if(mode==='dead')target(s).role='Deceased';if(mode==='minor')target(s).age=17;const before=copy(s);assert.deepEqual(advancePoliticalThreat(s,target(s),{location}),{changed:false,death:false,injury:0});assert.deepEqual(s,before);}
});

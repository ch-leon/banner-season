import test from 'node:test';
import assert from 'node:assert/strict';
import {activeIllness,validIllness,illnessDeathRisk,illnessOutlook,planIllnessCare,advanceIllness} from '../dist/illness.mjs';

const copy = structuredClone;
function fixture({mortality='ruthless', difficulty='standard', stress=70, seed=614923}={}) {
  const p={id:'hana',name:'Hana',role:'Ruler',age:42,stress,injury:0};
  return {year:1,rng:seed,settings:{mortality,difficulty},campaign:{ended:false},gold:60,court:3,people:[p],log:[],last:''};
}
const hero=s=>s.people[0];
function expose(s) { assert.deepEqual(advanceIllness(s,hero(s)),{changed:true,death:false}); return hero(s).illness; }
function ill(s) {expose(s);s.year++;assert.deepEqual(advanceIllness(s,hero(s)),{changed:true,death:false});return hero(s).illness;}
function resolve(s) {s.year++;return advanceIllness(s,hero(s));}

test('healthy peaceful people receive neither illness nor a random early-death roll',()=>{
  for(const mortality of ['ruthless','legacy'])for(const difficulty of ['gentle','standard','hard']){
    const s=fixture({mortality,difficulty,stress:69});
    for(let year=1;year<=60;year++){s.year=year;const rng=s.rng;assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.equal(s.rng,rng);}
    assert.equal(hero(s).illness,undefined);assert.equal(s.log.length,0);
  }
});

test('sustained strain creates a persisted warning with no immediate roll or death',()=>{
  const s=fixture(),before=copy(s),h=expose(s);
  assert.deepEqual(h,{stage:'exposed',onsetYear:1,changedYear:1,resolveYear:3,plan:'none'});
  assert.equal(validIllness(h,s.year),true);assert.equal(s.rng,before.rng);assert.equal(s.gold,before.gold);assert.equal(s.court,before.court);
  assert.equal(activeIllness(hero(s)),true);assert.equal(illnessDeathRisk(s,hero(s)),0);assert.equal(s.log[0].type,'warning');assert.match(s.log[0].text,/no immediate illness death risk/i);
});

test('onset uses transition stress before passive annual relief',()=>{
  const s=fixture({stress:67});assert.equal(advanceIllness(s,hero(s),{stressAtTransition:70}).changed,true);
  const low=fixture({stress:100});assert.equal(advanceIllness(low,hero(low),{stressAtTransition:69}).changed,false);
});

test('an untreated warning advances to a full illness warning before a fatal resolution is possible',()=>{
  const s=fixture(),rng=s.rng;expose(s);s.year=2;assert.deepEqual(advanceIllness(s,hero(s)),{changed:true,death:false});
  assert.equal(hero(s).illness.stage,'ill');assert.equal(hero(s).illness.changedYear,2);assert.equal(s.rng,rng);assert.equal(illnessDeathRisk(s,hero(s)),20);
  assert.match(s.log[0].text,/Year 3/);assert.match(s.log[0].text,/20%/);assert.match(s.log[0].text,/Rest or seek local care/);
});

test('rest during the first warning prevents progression and recovers at the next transition',()=>{
  const s=fixture();expose(s);const rng=s.rng;assert.equal(planIllnessCare(s,hero(s),'rest'),true);
  assert.equal(hero(s).illness.stage,'exposed');assert.equal(illnessDeathRisk(s,hero(s)),0);
  assert.deepEqual(resolve(s),{changed:true,death:false});assert.equal(hero(s).illness.stage,'recovered');assert.equal(s.year,2);assert.equal(s.rng,rng);
});

test('early local care persists its treated phase and prevents the illness',()=>{
  const s=fixture();expose(s);assert.equal(planIllnessCare(s,hero(s),'care'),true);assert.equal(hero(s).illness.stage,'treated');assert.equal(hero(s).illness.changedYear,1);assert.equal(hero(s).illness.resolveYear,3);
  assert.equal(validIllness(hero(s).illness,1),true);assert.deepEqual(resolve(s),{changed:true,death:false});assert.equal(hero(s).illness.stage,'recovered');assert.match(s.log[0].text,/paid local care/);
});

test('illness rest reduces fatal risk from twenty to five while care removes this separate risk',()=>{
  const s=fixture();ill(s);assert.equal(illnessDeathRisk(s,hero(s)),20);assert.equal(planIllnessCare(s,hero(s),'rest'),true);assert.equal(illnessDeathRisk(s,hero(s)),5);
  assert.equal(planIllnessCare(s,hero(s),'care'),true);assert.equal(illnessDeathRisk(s,hero(s)),0);assert.equal(hero(s).illness.stage,'treated');assert.equal(hero(s).illness.changedYear,2);
  const rng=s.rng;assert.deepEqual(resolve(s),{changed:true,death:false});assert.equal(s.rng,rng);assert.equal(hero(s).illness.stage,'recovered');
});

test('care planning changes only the episode and never grants or charges caller resources',()=>{
  const s=fixture();ill(s);const expected=copy(s);assert.equal(planIllnessCare(s,hero(s),'rest'),true);expected.people[0].illness.plan='rest';assert.deepEqual(s,expected);
  assert.equal(planIllnessCare(s,hero(s),'care'),true);expected.people[0].illness={...expected.people[0].illness,stage:'treated',plan:'care',changedYear:2};assert.deepEqual(s,expected);
});

test('duplicate plans and downgrades are inert; rest can be upgraded once to paid care',()=>{
  const s=fixture();ill(s);assert.equal(planIllnessCare(s,hero(s),'rest'),true);let before=copy(s);assert.equal(planIllnessCare(s,hero(s),'rest'),false);assert.deepEqual(s,before);
  assert.equal(planIllnessCare(s,hero(s),'care'),true);before=copy(s);for(const kind of ['rest','care','unknown',null]){assert.equal(planIllnessCare(s,hero(s),kind),false);assert.deepEqual(s,before);}
});

test('unavailable, ended, absent and already-resolved care requests cannot alter state',()=>{
  for(const role of ['Deceased','Rebel','Exiled']){const s=fixture();ill(s);hero(s).role=role;const before=copy(s);assert.equal(planIllnessCare(s,hero(s),'care'),false);assert.deepEqual(s,before);}
  for(const mode of ['exiled','ended','absent','recovered','fatal','expired']){
    const s=fixture();ill(s);if(mode==='exiled')hero(s).exiled=true;if(mode==='ended')s.campaign.ended=true;if(mode==='absent')delete hero(s).illness;
    if(mode==='recovered'||mode==='fatal'){s.year=3;hero(s).illness={...hero(s).illness,stage:mode,changedYear:3};}if(mode==='expired')s.year=3;
    const before=copy(s);assert.equal(planIllnessCare(s,hero(s),'care'),false);assert.deepEqual(s,before);
  }
});

test('repeated reads and same-year progression cannot roll or advance an episode',()=>{
  const s=fixture();expose(s);for(let i=0;i<10;i++){const before=copy(s);illnessOutlook(s,hero(s));illnessDeathRisk(s,hero(s));activeIllness(hero(s));validIllness(hero(s).illness,s.year);assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,before);}
  s.year=2;advanceIllness(s,hero(s));for(let i=0;i<10;i++){const before=copy(s);assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,before);}
});

test('terminal outcomes are seeded, exactly once, and survive a JSON round trip without a reroll',()=>{
  for(const seed of [1,10000,614923,938127,0xffffffff]){
    const a=fixture({seed});ill(a);const b=JSON.parse(JSON.stringify(a));const ra=resolve(a),rb=resolve(b);assert.deepEqual(ra,rb);assert.deepEqual(a,b);assert.equal(validIllness(hero(a).illness,a.year),true);
    assert.equal(hero(a).illness.stage,ra.death?'fatal':'recovered');const before=copy(a);for(let i=0;i<10;i++)assert.deepEqual(advanceIllness(a,hero(a)),{changed:false,death:false});assert.deepEqual(a,before);
    assert.equal(hero(a).role,'Ruler','the kernel owns death and succession');
  }
});

test('the same seeded illness outcomes follow documented twenty/five/zero risk and ignore enemy difficulty',()=>{
  let untreated=0,rested=0,treated=0;
  for(let i=1;i<=1000;i++){
    const seed=Math.imul(i,2654435761)>>>0,outcomes=[];
    for(const difficulty of ['gentle','standard','hard']){
      const row=[];for(const plan of ['none','rest','care']){const s=fixture({seed,difficulty});ill(s);if(plan!=='none')assert.equal(planIllnessCare(s,hero(s),plan),true);row.push(resolve(s).death);}outcomes.push(row);
    }
    assert.deepEqual(outcomes[1],outcomes[0]);assert.deepEqual(outcomes[2],outcomes[0]);const [a,b,c]=outcomes[0];assert.ok(!b||a,'rested fatalities are a strict subset for the same roll');untreated+=Number(a);rested+=Number(b);treated+=Number(c);
  }
  assert.ok(untreated>=170&&untreated<=230,`${untreated}/1000 untreated`);assert.ok(rested>=30&&rested<=70,`${rested}/1000 rested`);assert.equal(treated,0);
});

test('legacy mortality retains warned illness and recovery with no new fatal roll',()=>{
  for(const seed of [1,10000,614923]){const s=fixture({mortality:'legacy',seed});ill(s);assert.equal(illnessDeathRisk(s,hero(s)),0);const rng=s.rng;assert.deepEqual(resolve(s),{changed:true,death:false});assert.equal(hero(s).illness.stage,'recovered');assert.equal(s.rng,rng);}
});

test('recovery has a three-year cooldown and cannot start a new episode in its resolution year',()=>{
  const s=fixture();expose(s);planIllnessCare(s,hero(s),'rest');resolve(s);assert.equal(s.year,2);const settled=copy(s);
  assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,settled);
  for(const year of [3,4]){s.year=year;assert.equal(advanceIllness(s,hero(s)).changed,false);}s.year=5;assert.deepEqual(advanceIllness(s,hero(s)),{changed:true,death:false});assert.equal(hero(s).illness.onsetYear,5);assert.equal(hero(s).illness.resolveYear,7);
});

test('fatal records cannot create another episode even before the kernel resolves the death',()=>{
  const s=fixture({seed:1});ill(s);assert.equal(resolve(s).death,true);const rng=s.rng;s.year=20;assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.equal(s.rng,rng);assert.equal(hero(s).illness.stage,'fatal');
});

test('unavailable people and ended campaigns do not develop or advance illness',()=>{
  for(const role of ['Deceased','Rebel','Exiled']){const s=fixture();hero(s).role=role;const before=copy(s);assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,before);}
  for(const mode of ['exiled','ended']){const s=fixture();ill(s);if(mode==='exiled')hero(s).exiled=true;else s.campaign.ended=true;const before=copy(s);assert.deepEqual(resolve(s),{changed:false,death:false});before.year++;assert.deepEqual(s,before);}
});

test('overdue exposure snapshots recover rather than skipping the full illness warning and suddenly killing',()=>{
  const s=fixture({seed:1});expose(s);s.year=5;const rng=s.rng;assert.deepEqual(advanceIllness(s,hero(s)),{changed:true,death:false});assert.equal(hero(s).illness.stage,'recovered');assert.equal(hero(s).illness.changedYear,5);assert.equal(s.rng,rng);assert.equal(validIllness(hero(s).illness,5),true);assert.equal(advanceIllness(s,hero(s)).changed,false);
});

test('episodes paused during rebellion or exile safely recover after reconciliation past the deadline without RNG',()=>{
  for(const role of ['Rebel','Exiled'])for(const stage of ['exposed','ill','treated']){
    const s=fixture({seed:1});if(stage==='exposed')expose(s);else ill(s);if(stage==='treated')assert.equal(planIllnessCare(s,hero(s),'care'),true);
    hero(s).role=role;s.year=3;const paused=copy(s);assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,paused);
    s.year=4;hero(s).role='Ruler';const rng=s.rng;assert.equal(planIllnessCare(s,hero(s),'care'),false,'expired care cannot be purchased');
    assert.deepEqual(advanceIllness(s,hero(s)),{changed:true,death:false});assert.equal(s.rng,rng);assert.equal(hero(s).illness.stage,'recovered');assert.equal(hero(s).illness.changedYear,4);assert.equal(validIllness(hero(s).illness,s.year),true);
    const settled=copy(s);assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,settled);
  }
});

test('overdue forecasts preserve dated uncertainty while normal due-year risks remain twenty/five/zero',()=>{
  for(const plan of ['none','rest','care']){
    const s=fixture({seed:1});ill(s);if(plan!=='none')planIllnessCare(s,hero(s),plan);s.year=3;
    assert.equal(illnessDeathRisk(s,hero(s)),plan==='none'?20:plan==='rest'?5:0);assert.equal(illnessOutlook(s,hero(s)).overdue,true,'a due-year dated snapshot no longer promises a future outcome');
    const due=copy(s),rng=s.rng;assert.equal(advanceIllness(due,hero(due)).death,plan!=='care','ordinary deadline keeps its seeded outcome');
    s.year=4;const before=copy(s),outlook=illnessOutlook(s,hero(s));assert.equal(outlook.active,true);assert.equal(outlook.overdue,true);assert.equal(outlook.risk,0);assert.match(outlook.description,/outcome awaits an updated account/);assert.match(outlook.description,/does not confirm present recovery or survival/);assert.deepEqual(s,before);
    assert.deepEqual(advanceIllness(s,hero(s)),{changed:true,death:false});assert.equal(s.rng,rng);assert.equal(hero(s).illness.stage,'recovered');
  }
});

test('old-save absence is accepted without initialization while malformed episode values are rejected',()=>{
  const s=fixture(),before=copy(s);assert.equal(validIllness(undefined,1),true);assert.equal(illnessOutlook(s,hero(s)).stage,'none');assert.deepEqual(s,before);
  expose(s);const h=hero(s).illness;
  for(const invalid of [null,[],true,0,'ill',{},...Object.keys(h).map(k=>{const x={...h};delete x[k];return x;}),{...h,extra:true},{...h,stage:'secret'},{...h,plan:'free'},{...h,onsetYear:0},{...h,onsetYear:2},{...h,changedYear:0},{...h,changedYear:2},{...h,resolveYear:2},{...h,resolveYear:'3'},{...h,onsetYear:1.1},{...h,plan:'care'},{...h,stage:'ill'},{...h,stage:'treated'},{...h,stage:'fatal'},{...h,stage:'recovered'}])assert.equal(validIllness(invalid,1),false,JSON.stringify(invalid));
});

test('validation preserves coherent historical stages without mistaking the current distant condition for memory',()=>{
  const snapshots=[
    {stage:'exposed',onsetYear:1,changedYear:1,resolveYear:3,plan:'none'},
    {stage:'exposed',onsetYear:1,changedYear:1,resolveYear:3,plan:'rest'},
    {stage:'ill',onsetYear:1,changedYear:2,resolveYear:3,plan:'none'},
    {stage:'ill',onsetYear:1,changedYear:2,resolveYear:3,plan:'rest'},
    {stage:'treated',onsetYear:1,changedYear:1,resolveYear:3,plan:'care'},
    {stage:'treated',onsetYear:1,changedYear:2,resolveYear:3,plan:'care'},
    {stage:'recovered',onsetYear:1,changedYear:2,resolveYear:3,plan:'rest'},
    {stage:'fatal',onsetYear:1,changedYear:3,resolveYear:3,plan:'none'}
  ];for(const h of snapshots){assert.equal(validIllness(h,h.changedYear),true,JSON.stringify(h));assert.equal(validIllness(h,20),true);assert.equal(validIllness(h,h.changedYear-1),false);}
  assert.equal(validIllness({stage:'exposed',onsetYear:10000,changedYear:10000,resolveYear:10002,plan:'none'},10000),true);
});

test('recovery and treatment dates reject impossible early outcomes without discarding legitimate care',()=>{
  const h={stage:'recovered',onsetYear:5,changedYear:6,resolveYear:7,plan:'none'};
  assert.equal(validIllness(h,7),false,'untreated recovery cannot precede its resolution year');
  assert.equal(validIllness({...h,changedYear:7},7),true);
  for(const plan of ['rest','care']){
    assert.equal(validIllness({...h,plan},7),true,'early recovery follows an actual rest/care plan');
    assert.equal(validIllness({...h,plan,changedYear:5},7),false,'no same-onset-year recovery');
  }
  for(const changedYear of [5,6])assert.equal(validIllness({...h,stage:'treated',plan:'care',changedYear},7),true);
  for(const plan of ['none','rest'])assert.equal(validIllness({...h,stage:'treated',plan},7),false);
  assert.equal(validIllness({...h,stage:'treated',plan:'care',changedYear:7},7),false,'care must precede the outcome deadline');
  assert.equal(validIllness({...h,stage:'treated',plan:'care',changedYear:4},7),false,'care cannot precede onset');
});

test('malformed records cannot be repaired by reading, care or annual progression',()=>{
  const s=fixture();hero(s).illness={stage:'ill',onsetYear:1,changedYear:1,resolveYear:3,plan:'none'};const before=copy(s);assert.equal(planIllnessCare(s,hero(s),'rest'),false);assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,before);
});

test('forecasts state separate risks, dates and decisions without consuming RNG or mutating records',()=>{
  const s=fixture();expose(s);let outlook=illnessOutlook(s,hero(s));assert.equal(outlook.active,true);assert.equal(outlook.risk,0);assert.equal(outlook.resolveYear,3);assert.equal(outlook.outcomeYear,3);assert.match(outlook.description,/0% illness death risk on entering Year 2/);assert.match(outlook.description,/20% untreated illness death risk/);
  const legacy=fixture({mortality:'legacy'});expose(legacy);assert.match(illnessOutlook(legacy,hero(legacy)).description,/0% under legacy survival/);
  s.year=2;advanceIllness(s,hero(s));outlook=illnessOutlook(s,hero(s));assert.match(outlook.description,/20%/);assert.match(outlook.description,/Year 3/);planIllnessCare(s,hero(s),'rest');assert.match(illnessOutlook(s,hero(s)).description,/5%/);planIllnessCare(s,hero(s),'care');assert.match(illnessOutlook(s,hero(s)).description,/Other dangers remain separate/);
  const before=copy(s);for(let i=0;i<100;i++)illnessOutlook(s,hero(s));assert.deepEqual(s,before);
});

test('outlook equality and early recovery clocks stop presenting elapsed records as future care opportunities',()=>{
  const records=[
    {stage:'exposed',plan:'none',changedYear:2,outcomeYear:4,uncertainYear:3},
    {stage:'exposed',plan:'rest',changedYear:2,outcomeYear:3,uncertainYear:3},
    {stage:'ill',plan:'none',changedYear:3,outcomeYear:4,uncertainYear:4},
    {stage:'ill',plan:'rest',changedYear:3,outcomeYear:4,uncertainYear:4},
    {stage:'treated',plan:'care',changedYear:2,outcomeYear:3,uncertainYear:3},
    {stage:'treated',plan:'care',changedYear:3,outcomeYear:4,uncertainYear:4}
  ];
  for(const {outcomeYear,uncertainYear,...record} of records){
    const s=fixture();hero(s).illness={onsetYear:2,resolveYear:4,...record};
    for(const year of [record.changedYear,uncertainYear,outcomeYear,outcomeYear+1]){
      s.year=year;const before=copy(s),outlook=illnessOutlook(s,hero(s));assert.equal(outlook.outcomeYear,outcomeYear);assert.equal(outlook.resolveYear,4,'the persisted hard deadline stays distinct');assert.equal(outlook.overdue,year>=uncertainYear,JSON.stringify({record,year}));assert.deepEqual(s,before);
      assert.doesNotMatch(outlook.description,/next year|next annual transition|seek care before ending the year/i);
      if(outlook.overdue){assert.match(outlook.description,/updated account/);assert.match(outlook.description,/does not confirm present recovery or survival/);assert.doesNotMatch(outlook.description,/arrange care|local care before|illness death risk.*%|recovery is expected/i);}
    }
  }
});

test('an old untreated exposure does not move expected progression or resolution forward when its report arrives',()=>{
  const s=fixture(),record={stage:'exposed',onsetYear:2,changedYear:2,resolveYear:4,plan:'none'};hero(s).illness=copy(record);
  s.year=2;const fresh=illnessOutlook(s,hero(s));assert.equal(fresh.overdue,false);assert.match(fresh.description,/illness is expected in Year 3/);assert.match(fresh.description,/outcome is due Year 4/);assert.match(fresh.description,/before the transition to Year 3/);
  s.year=3;const stale=illnessOutlook(s,hero(s));assert.equal(stale.overdue,true);assert.equal(stale.outcomeYear,4);assert.match(stale.description,/illness was expected in Year 3/);assert.match(stale.description,/current condition is unconfirmed/);assert.doesNotMatch(stale.description,/illness is expected in Year 4|next year|before ending the year/);
  s.year=4;const due=illnessOutlook(s,hero(s));assert.equal(due.overdue,true);assert.match(due.description,/expected outcome year was Year 4/);assert.match(due.description,/illness was expected in Year 3/);assert.match(due.description,/outcome awaits an updated account/);assert.deepEqual(hero(s).illness,record);
});

test('dated outlooks depend only on received records and never disclose the hidden resolved outcome',()=>{
  const a=fixture(),b=fixture(),recorded={id:'ren',name:'Ren',role:'Commander',illness:{stage:'exposed',onsetYear:2,changedYear:2,resolveYear:4,plan:'none'}};
  a.year=b.year=4;a.people[0].illness={stage:'fatal',onsetYear:2,changedYear:4,resolveYear:4,plan:'none'};a.people[0].role='Deceased';b.people[0].illness={stage:'recovered',onsetYear:2,changedYear:4,resolveYear:4,plan:'rest'};
  const beforeA=copy(a),beforeB=copy(b),recordBefore=copy(recorded);assert.deepEqual(illnessOutlook(a,recorded),illnessOutlook(b,copy(recorded)));assert.equal(illnessOutlook(a,recorded).overdue,true);assert.deepEqual(a,beforeA);assert.deepEqual(b,beforeB);assert.deepEqual(recorded,recordBefore);
});

test('rest arranged after a paused warning dates its actual decision and predicts the following annual recovery',()=>{
  for(const seed of [1,614923]){
    const s=fixture({seed});s.year=2;expose(s);hero(s).role='Rebel';s.year=3;
    const paused=copy(s);assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,paused);
    hero(s).role='Child';assert.equal(planIllnessCare(s,hero(s),'rest'),true);
    assert.deepEqual(hero(s).illness,{stage:'exposed',onsetYear:2,changedYear:3,resolveYear:4,plan:'rest'});assert.equal(validIllness(hero(s).illness,s.year),true);
    const outlook=illnessOutlook(s,hero(s));assert.equal(outlook.outcomeYear,4);assert.equal(outlook.resolveYear,4);assert.equal(outlook.overdue,false);assert.match(outlook.description,/recovery is expected in Year 4/);
    const decided=copy(s);assert.equal(planIllnessCare(s,hero(s),'rest'),false);assert.deepEqual(advanceIllness(s,hero(s)),{changed:false,death:false});assert.deepEqual(s,decided);
    const loaded=JSON.parse(JSON.stringify(s)),rng=s.rng;assert.deepEqual(resolve(s),{changed:true,death:false});assert.deepEqual(resolve(loaded),{changed:true,death:false});assert.equal(s.year,4);assert.equal(hero(s).illness.stage,'recovered');assert.equal(hero(s).illness.changedYear,4);assert.equal(s.rng,rng);assert.deepEqual(s,loaded);
  }
});

test('warning validation preserves old early-rest records and accepts only genuine pre-deadline rest timestamps',()=>{
  const old={stage:'exposed',onsetYear:2,changedYear:2,resolveYear:4,plan:'rest'},late={...old,changedYear:3};
  assert.equal(validIllness(old,2),true);assert.equal(validIllness(old,4),true);assert.equal(validIllness(late,3),true);assert.equal(validIllness(late,4),true);
  for(const h of [{...old,changedYear:1},{...old,changedYear:4},{...old,changedYear:5},{...late,plan:'none'},{...late,plan:'care'}])assert.equal(validIllness(h,5),false,JSON.stringify(h));
  const s=fixture();s.year=2;hero(s).illness=copy(old);assert.equal(illnessOutlook(s,hero(s)).outcomeYear,3);assert.equal(illnessOutlook(s,hero(s)).overdue,false);
  s.year=3;assert.equal(illnessOutlook(s,hero(s)).overdue,true);hero(s).illness=copy(late);assert.equal(illnessOutlook(s,hero(s)).outcomeYear,4);assert.equal(illnessOutlook(s,hero(s)).overdue,false);
});

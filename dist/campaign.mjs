import {stopAdultInitiative} from './adult-initiative.mjs';
import {isExplorationTurn} from './exploration-authority.mjs';
import {appointmentFor,appointmentForPerson,explorationDepthLimit} from './appointments.mjs';
import {remotePerson,locallyKnown,beginObservation,endObservation,personLocation,knowledgeView,characterKnowledgeView,observe} from './knowledge.mjs';
import {recordPersonalExpedition} from './personal-goals.mjs';
import {resolveDeath} from './family.mjs';
import {expeditionDeathRisk,woundDeathRisk,ruthless} from './mortality.mjs';
import {cardModifiers, recordCardEvent} from './cards.mjs';
import {isCore} from './rules.mjs';
import {VALLEY,valleyRace,treatyPremium,signTreaty} from './valley.mjs';
import {clamp, rnd, uid, note, person, ruler, living, distance, isBlocked, ownedCities, canPlay, spendCourt} from './core.mjs';

const names = ['Toma', 'Kaede', 'Itsuki', 'Mina', 'Riku', 'Emi', 'Jun'];
const available = (s, p) => p && !['Deceased', 'Rebel', 'Exiled'].includes(p.role) && !p.exiled && !(p.awayUntil >= s.year) && !remotePerson(s,p.id) && !appointmentForPerson(s,p.id);
const armyFor = (s, id = knowledgeView(s).selectedArmy) => s.armies.find(a => a.id === (id ?? knowledgeView(s).selectedArmy) && person(s,a.leaderId) && !['Deceased','Rebel','Exiled'].includes(person(s,a.leaderId).role));
const nearby = (s, poi, army) => poi && army && army.hp > 0 && distance(poi, army) <= 1;
const eventChoice = (id, label, detail) => ({id, label, detail});

// Prefer the intended distance from home, then open country away from other
// places. Mixing in the seed breaks ties without spending a gameplay roll. The
// authored maps keep the sites that existing campaigns and guides know.
function landmarkSite(s,free,home,d,placed) {
  if(!s.settings.freshMap)return [...free].sort((a,b)=>Math.abs(distance(home,a)-d)-Math.abs(distance(home,b)-d) || a.y-b.y || a.x-b.x)[0];
  const tie=t=>Math.imul((t.x+1)*73856093^(t.y+1)*19349663^s.rng,2654435761)>>>0;
  const score=t=>Math.min(3,...placed.map(p=>distance(p,t)))-2*Math.abs(distance(home,t)-d);
  return [...free].sort((a,b)=>score(b)-score(a)||tie(a)-tie(b))[0];
}

export function initCampaign(s) {
  s.rivals = [
    {id:'cedar',name:'House Cedar',ruler:{name:'Lord Toma',age:48,trait:'Ambitious'},heir:{name:'Kaede',age:21},relation:-30,truceUntil:0,goal:'Expand across the river',tradeUntil:0,allianceUntil:0},
    {id:'reed',name:'House Reed',ruler:{name:'Lady Mina',age:39,trait:'Thoughtful'},heir:{name:'Itsuki',age:18},relation:10,truceUntil:999,goal:'Prosper through trade',tradeUntil:0,allianceUntil:0}
  ];
  if(isCore(s))s.rivals.find(r=>r.id==='reed').truceUntil=VALLEY.reedPeace;
  s.expedition = null; s.event = null; s.lastBattle = null; s.lastNpc = []; s.yearReport = [];
  s.campaign = {won:false,ended:false,continued:false,reason:''};
  s.traditions ||= {valor:0,care:0,craft:0}; s.memorials ||= []; s.milestones ||= [];
  const home = ownedCities(s)[0] || s.armies[0];
  const seen = new Set([`${home.x},${home.y}`]), queue = [{x:home.x,y:home.y}];
  for (let i=0;i<queue.length;i++) for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
    const x=queue[i].x+dx,y=queue[i].y+dy,key=`${x},${y}`;
    if ((dx||dy)&&!seen.has(key)&&!isBlocked(s,x,y)) {seen.add(key);queue.push({x,y});}
  }
  const free = s.map.filter(t => seen.has(`${t.x},${t.y}`) && !isBlocked(s,t.x,t.y) && !s.cities.some(c=>c.x===t.x&&c.y===t.y) && ![...s.armies,...s.enemies].some(a=>a.x===t.x&&a.y===t.y));
  const specs = [
    ['shrine','The Quiet Shrine',3],['watchtower','Old Signal Tower',5],['ruin','The Sunken Archive',6],['caravan','The Lost Caravan',4],['ruin','The Elder Vault',8]
  ];
  const placed=[...s.cities];
  s.pois = specs.map(([type,name,d],i)=>{
    d=Math.round(d*((s.mapSize||11)-1)/10);
    const chosen = landmarkSite(s,free,home,d,placed) || home;
    if(free.includes(chosen))free.splice(free.indexOf(chosen),1);
    placed.push(chosen);
    return {id:`poi-${i}`,type,name,x:chosen.x,y:chosen.y,done:false};
  });
  s.quests = [
    {id:'signal',title:'Light the old signal',description:'Visit the watchtower to chart the valley.',done:false,reward:15},
    {id:'caravan',title:'A safe road home',description:'Find the lost caravan and escort it back to the realm.',done:false,reward:25},
    {id:'relic',title:'Something worth inheriting',description:'Return from a ruin with an heirloom.',done:false,reward:20},
    {id:'succession',title:'A banner passed on',description:'Prepare an adult heir and begin the next generation.',done:false,reward:25}
  ];
}

function quest(s,id) {
  const q=s.quests.find(q=>q.id===id);
  if (!q || q.done) return;
  q.done=true;s.gold+=q.reward;recordCardEvent(s,'quest',{questId:id});
  note(s,`Ambition fulfilled: ${q.title}. +${q.reward} gold.`, 'milestone');
}

export {quest as completeQuest};
function actionResult(allowed, reason, cost, label) {return {allowed:Boolean(allowed),reason:allowed?'':reason,cost,label};}
export function campaignActionInfo(s, action, target) {
  if(!canPlay(s))return actionResult(false,'Continue or start a new campaign.','','Campaign ended');
  if(['trade','truce','alliance','hostage'].includes(action)) {
    const id=typeof target==='string'?target:target?.rivalId;
    const rival=s.rivals.find(r=>r.id===id);if(!rival)return actionResult(false,'Choose a rival house.','','Diplomacy');
    const premium=treatyPremium(s,rival);
    if(action==='trade')return actionResult(s.gold>=15&&s.court>=1&&!(rival.tradeUntil>=s.year),rival.tradeUntil>=s.year?'Trade is already active.':'Requires 15 gold and 1 court decision.','15 gold · 1 court','Open trade');
    if(action==='truce')return actionResult(s.gold>=25+premium&&s.court>=1&&!(rival.truceUntil>=s.year),rival.truceUntil>=s.year?'A truce is already in effect.':`Requires ${25+premium} gold and 1 court decision.`,`${25+premium} gold · 1 court`,'Five-year truce');
    if(action==='alliance')return actionResult(s.gold>=40+premium&&s.court>=1&&rival.relation>=0&&!(rival.allianceUntil>=s.year),rival.allianceUntil>=s.year?'Alliance is already in effect.':rival.relation<0?'Improve relations to at least 0 first.':`Requires ${40+premium} gold and 1 court decision.`,`${40+premium} gold · 1 court`,'Ten-year alliance');
    const guest=living(s).find(p=>available(s,p)&&!s.expedition?.party?.includes(p.id)&&p.id!==s.ruler&&p.id!==s.heir&&p.age>=18&&['Child','Diplomat'].includes(p.role)&&!s.armies.some(a=>a.leaderId===p.id)&&!s.cities.some(c=>c.governorId===p.id));
    return actionResult(guest&&s.court>=1&&s.gold>=premium,guest?`Requires ${premium?premium+' gold and ':''}1 court decision.`:'Requires a free adult relative or diplomat who is not heir.',`${premium?premium+' gold · ':''}1 court · 3 years abroad`,guest?`Send ${guest.name} as a court ward`:'Exchange a court ward');
  }
  const a=armyFor(s,typeof target==='object'?target?.armyId:null);
  if(a&&appointmentFor(s,a.id)&&['visit','expedition'].includes(action))return actionResult(false,'Recall this appointed banner before giving direct exploration orders.','','Independent command');
  if(a&&s.expedition?.armyId===a.id&&['visit','expedition'].includes(action))return actionResult(false,'Return this army’s household expedition before starting another exploration action.','','Expedition in progress');
  const poi=s.pois.find(p=>p.id===(typeof target==='string'?target:target?.poiId));
  if(action==='visit')return actionResult(poi&&!poi.done&&poi.type!=='ruin'&&nearby(s,poi,a)&&a.ap>=2,!poi?'Choose a landmark.':poi.done?'This landmark is already visited.':!nearby(s,poi,a)?'Move an army beside this landmark.':'Requires 2 action points.','2 action points','Visit landmark');
  if(isCore(s)&&action==='expedition')return actionResult(false,'Enter this ruin as a dungeon.','','Enter the ruin');
  if(isCore(s)&&s.expedition?.dungeon&&['push','return'].includes(action))return actionResult(false,'This banner is in a dungeon.','','In a dungeon');
  if(action==='expedition') {
    const ids=target?.partyIds||[];const party=ids.map(id=>person(s,id));
    const valid=ids.length>=1&&ids.length<=3&&new Set(ids).size===ids.length&&party.every(p=>available(s,p)&&!s.armies.some(a=>a.leaderId===p.id&&appointmentFor(s,a.id))&&p.age>=18&&!p.injury&&p.stress<90);
    const occupied=s.appointments?.items.some(item=>item.expedition?.poiId===poi?.id);
    const ok=!s.expedition&&!occupied&&poi?.type==='ruin'&&!poi.done&&nearby(s,poi,a)&&a.ap>=2&&valid;
    return actionResult(ok,s.expedition?'An expedition is already underway.':occupied?'An exploration party already occupies this ruin.':!nearby(s,poi,a)?'Move an army beside this ruin.':!valid?'Choose 1–3 healthy adults with stress below 90.':poi?.done?'This ruin is exhausted.':'Requires 2 action points.','2 action points','Enter the ruin');
  }
  if(action==='push') {
    const ex=s.expedition;const a=ex&&armyFor(s,ex.armyId);
    if(a&&appointmentFor(s,a.id))return actionResult(false,'Return this household expedition before its appointed army resumes independent command.','','Shared army authority');
    return {...actionResult(ex&&a&&a.hp>0&&a.ap>=1&&ex.depth<4,ex?.depth>=4?'You have reached the final chamber. Return with your finds.':!a?.hp?'The army has retreated. Return from the expedition.':'Requires 1 action point.','1 action point','Explore deeper'),...expeditionForecast(s)};
  }
  if(action==='return')return actionResult(s.expedition,'No expedition underway.','Free','Return safely');
  return actionResult(false,'Unknown action.','','Unavailable');
}

export function diplomacy(s,rivalId,action='trade') {
  const info=campaignActionInfo(s,action,rivalId);if(!info.allowed)return false;
  const r=s.rivals.find(r=>r.id===rivalId),premium=treatyPremium(s,r);
  if(action!=='trade'){s.gold-=premium;signTreaty(s,r);}
  if(action==='trade'){s.gold-=15;spendCourt(s);r.tradeUntil=s.year+4;r.relation=clamp(r.relation+15,-100,100);note(s,`Trade opens with ${r.name}: +6 gold at each of the next four year ends. Relations improve.`, 'diplomacy');}
  if(action==='truce'){s.gold-=25;spendCourt(s);r.truceUntil=s.year+5;r.relation=clamp(r.relation+20,-100,100);note(s,`${r.name} agrees to peace through year ${r.truceUntil}. Their armies will not attack while the truce lasts.`, 'diplomacy');}
  if(action==='alliance'){s.gold-=40;spendCourt(s);r.allianceUntil=s.year+10;recordCardEvent(s,'alliance',{rivalId:r.id});r.truceUntil=Math.max(r.truceUntil,s.year+10);r.relation=clamp(r.relation+30,-100,100);note(s,`${r.name} swears a ten-year alliance. Peace, annual gifts and support on expeditions follow.`, 'diplomacy');}
  if(action==='hostage'){
    const p=living(s).find(p=>available(s,p)&&!s.expedition?.party?.includes(p.id)&&p.id!==s.ruler&&p.id!==s.heir&&p.age>=18&&['Child','Diplomat'].includes(p.role)&&!s.armies.some(a=>a.leaderId===p.id)&&!s.cities.some(c=>c.governorId===p.id));
    if(!p)return false;stopAdultInitiative(s,p);spendCourt(s);p.awayUntil=s.year+2;p.guestOf=r.id;r.relation=clamp(r.relation+25,-100,100);r.truceUntil=Math.max(r.truceUntil,s.year+3);note(s,`${p.name} joins ${r.name} as an honoured court ward for three years, guaranteeing peace while abroad.`, 'diplomacy');
  }
  return true;
}

export function visit(s,poiId,armyId=knowledgeView(s).selectedArmy) {
  const info=campaignActionInfo(s,'visit',{poiId,armyId});if(!info.allowed)return false;
  return applyLandmarkVisit(s,s.pois.find(p=>p.id===poiId),armyFor(s,armyId));
}
function applyLandmarkVisit(s,p,a){
  const leader=person(s,a.leaderId);a.ap-=2;p.done=true;recordCardEvent(s,p.type,{poiId:p.id});
  if(p.type==='shrine'){
    a.hp=Math.min(100,a.hp+30);if(leader){leader.stress=clamp(leader.stress-25);leader.injury=Math.max(0,leader.injury-1);leader.deeds.push(`Restored ${p.name} in year ${s.year}`)}s.traditions.care++;
    note(s,`${p.name} welcomes your banner. +30 army strength; its leader recovers stress and an injury year.`, 'discovery');
  }
  if(p.type==='watchtower'){
    const explored=new Set(s.explored);for(const t of s.map)if(distance(t,p)<=4)explored.add(`${t.x},${t.y}`);s.explored=[...explored];quest(s,'signal');
    note(s,`${p.name} shines again. The surrounding valley is revealed.`, 'discovery');
  }
  if(p.type==='caravan'){
    quest(s,'caravan');s.gold+=10;s.traditions.craft++;if(leader)leader.deeds.push(`Brought the lost caravan home in year ${s.year}`);
    note(s,'The caravan reaches your realm safely. +10 gold in rescued goods, plus the quest reward.', 'discovery');
  }
  return true;
}

export function startExpedition(s,poiId,partyIds,armyId=knowledgeView(s).selectedArmy) {
  const info=campaignActionInfo(s,'expedition',{poiId,partyIds,armyId});if(!info.allowed)return false;
  const a=armyFor(s,armyId);a.ap-=2;
  for(const id of partyIds)stopAdultInitiative(s,person(s,id));
  s.expedition={poiId,armyId:a.id,party:[...partyIds],depth:0,loot:0,risk:10,findings:[]};
  note(s,`${partyIds.map(id=>person(s,id).name).join(', ')} enter ${s.pois.find(p=>p.id===poiId).name}. They may turn back whenever they choose.`, 'expedition');
  return true;
}

export function expeditionForecast(s,ex=s.expedition,politics=s.rivals,beneficiary=s.ruler) {
  if(!ex)return {danger:0,deathRisk:0};
  const prowess=ex.party.reduce((n,id)=>n+(person(s,id)?.attrs.martial||0),0);
  const alliance=(politics||[]).some(r=>r.allianceUntil>=s.year)?8:0;
  const danger=clamp(10+(ex.depth+1)*16-prowess-alliance-cardModifiers(s,beneficiary).expeditionRisk,5,80);
  return {danger,deathRisk:expeditionDeathRisk(s,ex.depth+1,danger)};
}

export function expeditionChoice(s,choice='push') {
  const info=campaignActionInfo(s,choice,null);if(!info.allowed)return false;
  return resolveExpedition(s,choice,s.expedition,()=>{s.expedition=null;});
}
function resolveExpedition(s,choice,ex,finish,beneficiary=s.ruler){
  const party=ex.party.map(id=>person(s,id)).filter(p=>p&&p.role!=='Deceased');
  const a=armyFor(s,ex.armyId),poi=s.pois.find(p=>p.id===ex.poiId);
  if(choice==='return'){
    s.gold+=ex.loot;
    if(ex.depth>=2){
      const holder=party[0]||ruler(s);const item={id:uid(s,'relic'),name:ex.depth>=4?'The Dawn Standard':'Ancestral Compass',holderId:holder.id,bonus:1,appliedBonus:holder.attrs.leadership<12?1:0,history:[`Recovered from ${poi.name} by ${holder.name}, year ${s.year}`]};
      s.heirlooms.push(item);holder.attrs.leadership=clamp(holder.attrs.leadership+1,1,12);holder.deeds.push(`Recovered ${item.name}`);quest(s,'relic');
    }
    if(ex.depth>0){poi.done=true;recordCardEvent(s,'expedition',{poiId:poi.id});}
    for(const p of party)p.stress=clamp(p.stress-5);
    note(s,`The expedition returns with ${ex.loot} gold${ex.depth>=2?' and a family heirloom':''}. ${ex.depth===0?'The ruin remains unexplored.':poi.name+' is recorded in the family chronicle.'}`, 'expedition');
    recordPersonalExpedition(s,{partyIds:[...ex.party],poiId:ex.poiId,depth:ex.depth});
    finish();return true;
  }
  a.ap--;ex.depth++;
  const risk=expeditionForecast(s,{...ex,depth:ex.depth-1},s.rivals,beneficiary).danger;ex.risk=risk;
  const danger=rnd(s)*100<risk;
  const treasure=12+ex.depth*8+Math.floor(rnd(s)*9);ex.loot+=treasure;
  for(const p of party)p.stress=clamp(p.stress+8+ex.depth*2);
  if(danger&&party.length){
    const p=party[Math.floor(rnd(s)*party.length)];p.injury=Math.max(p.injury,2);p.stress=clamp(p.stress+12);
    if(expeditionDeathRisk(s,ex.depth,risk)>0&&rnd(s)<.25){resolveDeath(s,p.id,'expedition');finish();return true;}
    if(!p.quirks.includes('Wary'))p.quirks.push('Wary');
    ex.findings.push(`${p.name} was injured in chamber ${ex.depth}.`);
    note(s,`A trap in chamber ${ex.depth} injures ${p.name}. The party still recovers ${treasure} gold. Return now or risk another chamber.`, 'expedition');
  } else {
    ex.findings.push(`Chamber ${ex.depth}: ${treasure} gold recovered safely.`);
    if(ex.depth>=3&&party.length){const p=party[0];if(!p.quirks.includes('Resolute')){p.quirks.push('Resolute');p.attrs.leadership=clamp(p.attrs.leadership+1,1,12)}}
    note(s,`Chamber ${ex.depth} yields ${treasure} gold. ${ex.depth>=4?'The final chamber is open. Return with your legacy.':'The way deeper remains uncertain.'}`, 'expedition');
  }
  for(let i=0;i<party.length;i++)for(let j=i+1;j<party.length;j++){party[i].bonds[party[j].id]=clamp((party[i].bonds[party[j].id]||0)+8,-100,100);party[j].bonds[party[i].id]=clamp((party[j].bonds[party[i].id]||0)+8,-100,100)}
  s.traditions.valor++;
  return true;
}

function explorationActor(s,item){
  if(!isExplorationTurn(s)||!canPlay(s)||item?.kind!=='explore'||!s.appointments?.items.includes(item)||item.status==='ended')return null;
  const army=s.armies.find(a=>a.id===item.armyId&&a.leaderId===item.personId),p=person(s,item.personId);
  return army?.hp>0&&p&&!['Deceased','Rebel','Exiled'].includes(p.role)&&!p.exiled&&!(p.awayUntil>=s.year)&&!p.guestOf?army:null;
}
export function visitExplorationLandmark(s,item,poiId){
  const a=explorationActor(s,item),poi=s.pois.find(p=>p.id===poiId);
  if(!a||s.expedition?.armyId===a.id||item.status!=='active'||item.funds<5||a.ap<2||!poi||poi.done||poi.type==='ruin'||!nearby(s,poi,a))return false;
  return applyLandmarkVisit(s,poi,a);
}
export function enterExplorationRuin(s,item,poiId){
  const a=explorationActor(s,item),p=person(s,item.personId),poi=s.pois.find(p=>p.id===poiId);
  const occupied=s.expedition?.poiId===poiId||s.appointments.items.some(other=>other!==item&&other.expedition?.poiId===poiId);
  if(!a||s.expedition?.armyId===a.id||item.status!=='active'||item.expedition||item.funds<5||a.ap<2||!p||p.injury>0||p.stress>=90||poi?.type!=='ruin'||poi.done||!nearby(s,poi,a)||occupied)return false;
  a.ap-=2;item.expedition={poiId,armyId:a.id,party:[p.id],depth:0,loot:0,risk:10,findings:[]};
  note(s,`${p.name} enters ${poi.name} under the exploration direction. Trap and wound risks follow the same rules as a household expedition.`,'expedition');return true;
}
export function explorationRuinChoice(s,item,choice){
  const a=explorationActor(s,item),ex=item.expedition;
  if(!a||s.expedition?.armyId===a.id||!ex||!['push','return'].includes(choice)||a.ap<1||choice==='push'&&(item.status!=='active'||item.expeditionReturn||ex.depth>=4))return false;
  const finish=()=>{item.expedition=null;delete item.expeditionReturn;};
  return resolveExpedition(s,choice,ex,finish,item.personId);
}
export function explorationForecast(s,item){
  if(!item)return {danger:0,deathRisk:0,woundDeathRisk:0,untreatedTrapWoundDeathRisk:0,maxDepth:0,nextDepth:0};
  const ex=item.expedition||{party:[item.personId],depth:0},p=person(s,item.personId);
  const politics=s.characterKnowledge?characterKnowledgeView(s,item.personId).rivals:s.rivals;
  const estimate=expeditionForecast(s,ex,politics,item.personId);
  return {...estimate,woundDeathRisk:woundDeathRisk(s,p),untreatedTrapWoundDeathRisk:ruthless(s)?20:0,maxDepth:explorationDepthLimit(s,item),nextDepth:Math.min(4,ex.depth+1)};
}

function annualEvent(s) {
  const kids=living(s).filter(p=>p.parent===s.ruler&&p.age<18),adults=living(s).filter(p=>p.role!=='Rebel'&&available(s,p));
  if(kids.length&&s.year%3===0){const p=kids[(s.year/3|0)%kids.length];return {id:'childhood',target:p.id,title:`${p.name} finds a calling`,text:`At ${p.age}, ${p.name} is drawn to life beyond the household. Which experience will shape the coming year?`,choices:[eventChoice('martial','Train with the guard','+1 martial; +1 leadership. A martial upbringing.'),eventChoice('stewardship','Help rebuild a town','+2 stewardship; a tradition of care.'),eventChoice('diplomacy','Visit the neighbouring court','+2 diplomacy; better relations with House Reed.')]}}
  if(s.year%5===0&&adults.length>=2){const first=adults.find(p=>p.id!==s.ruler)||adults[0];return {id:'dispute',target:first.id,title:'Words at the family table',text:`${first.name} asks for a greater voice in the realm. A public answer will be remembered.`,choices:[eventChoice('listen','Listen and recognise their work','−15 resentment; a warmer bond with the ruler.'),eventChoice('challenge','Offer a difficult lesson','+2 martial; +8 stress and +8 resentment.'),eventChoice('festival','Bring the household together','12 gold; −12 stress for everyone and closer family bonds.')]}}
  if(s.year%4===0){const p=adults.filter(p=>p.id!==s.ruler)[0]||ruler(s);return {id:'mentor',target:p.id,title:'Lessons worth passing on',text:`${p.name} has a quiet season to learn from the realm’s elders.`,choices:[eventChoice('lead','Study past campaigns','+2 leadership; +1 tradition of valor.'),eventChoice('heal','Learn the art of recovery','Clear one injury year; −15 stress.'),eventChoice('craft','Record the realm’s accounts','+2 stewardship; +8 gold.')]}}
  if(s.year%2===0){
    const difficult=['drought','winter'].includes(s.realm?.condition);
    return {id:'harvest',title:difficult?'Stores for a difficult year':'The harvest is in',text:difficult?'The household opens its reserve stores. Sell a portion to support the treasury, share a meal to lift spirits, or provision your armies.': 'The harvest reaches your towns. Decide how the household’s share is used.',choices:[eventChoice('save',difficult?'Sell reserve provisions':'Store the surplus','+18 gold.'),eventChoice('feast',difficult?'Share a household meal':'Celebrate with the towns','−10 stress for family present; +1 tradition of care.'),eventChoice('train','Supply the training grounds','+12 strength to armies present; +1 tradition of valor.')]};
  }
  return {id:'crossroads',title:'News from the valley',text:'A travelling envoy brings an opportunity to invest in the year ahead.',choices:[eventChoice('roads','Support the road wardens','10 gold; reveal land around your towns and +1 craft tradition.'),eventChoice('trade','Welcome the merchants','+10 gold; +5 relations with House Reed.'),eventChoice('rest','Keep a quiet household','−12 stress for your ruler and heir.')]};
}

export function resolveEvent(s,choiceId) {
  if(!canPlay(s)||!s.event||!s.event.choices.some(c=>c.id===choiceId))return false;
  const ev=s.event,p=person(s,ev.target),r=ruler(s);const family=living(s).filter(p=>p.role!=='Rebel'&&!remotePerson(s,p.id));
  if((choiceId==='festival'&&s.gold<12)||(ev.id==='crossroads'&&choiceId==='roads'&&s.gold<10))return false;
  if(ev.id==='childhood'&&p){
    p.education=choiceId;
    if(choiceId==='martial'){p.attrs.martial++;p.attrs.leadership++;s.traditions.valor++}
    if(choiceId==='stewardship'){p.attrs.stewardship+=2;s.traditions.care++}
    if(choiceId==='diplomacy'){p.attrs.diplomacy+=2;const reed=s.rivals.find(r=>r.id==='reed');if(reed)reed.relation=clamp(reed.relation+8,-100,100)}
  }
  if(ev.id==='dispute'&&p){
    if(choiceId==='listen'){p.resentment=clamp(p.resentment-15);p.bonds[r.id]=clamp((p.bonds[r.id]||0)+15,-100,100)}
    if(choiceId==='challenge'){p.attrs.martial+=2;p.stress=clamp(p.stress+8);p.resentment=clamp(p.resentment+8)}
    if(choiceId==='festival'){s.gold-=12;for(const member of family){member.stress=clamp(member.stress-12);member.bonds[r.id]=clamp((member.bonds[r.id]||0)+5,-100,100)}}
  }
  if(ev.id==='mentor'&&p){if(choiceId==='lead'){p.attrs.leadership+=2;s.traditions.valor++}if(choiceId==='heal'){p.injury=Math.max(0,p.injury-1);p.stress=clamp(p.stress-15)}if(choiceId==='craft'){p.attrs.stewardship+=2;s.gold+=8;s.traditions.craft++}}
  if(ev.id==='harvest'){if(choiceId==='save')s.gold+=18;if(choiceId==='feast'){family.forEach(p=>p.stress=clamp(p.stress-10));s.traditions.care++}if(choiceId==='train'){s.armies.filter(a=>locallyKnown(s,a)).forEach(a=>a.hp=Math.min(100,a.hp+12));s.traditions.valor++}}
  if(ev.id==='crossroads'){
    if(choiceId==='roads'){s.gold-=10;s.traditions.craft++;const visible=new Set(s.explored);for(const t of s.map)if(ownedCities(s).some(c=>distance(c,t)<=3))visible.add(`${t.x},${t.y}`);s.explored=[...visible]}
    if(choiceId==='trade'){s.gold+=10;const reed=s.rivals.find(r=>r.id==='reed');if(reed)reed.relation=clamp(reed.relation+5,-100,100)}
    if(choiceId==='rest'){r.stress=clamp(r.stress-12);const h=person(s,s.heir);if(h&&!remotePerson(s,h.id))h.stress=clamp(h.stress-12)}
  }
  for (const member of family) for (const key of ['leadership','martial','stewardship','diplomacy']) member.attrs[key]=clamp(member.attrs[key],1,12);
  note(s,`${ev.title}: ${ev.choices.find(c=>c.id===choiceId).label}.`, 'event');s.event=null;checkObjective(s);return true;
}

const stewardshipEmpty = () => ({version:1,status:'awaiting',townIds:[],previousRulerId:null,rulerId:null,generation:0,successionYear:0});
const developedTownIds = s => ownedCities(s).filter(c=>(s.realm?.towns?.[c.id]?.built?.length||0)>0).map(c=>c.id);

/** Track a concrete inheritance, never infer one from the current generation. */
export function ensureStewardship(s,{validate=false}={}) {
  const raw=s.campaign?.stewardship;
  if(raw===undefined){if(s.settings?.ambition==='stewardship')s.campaign.stewardship=stewardshipEmpty();return s.campaign?.stewardship||null;}
  const personIds=new Set((s.people||[]).map(p=>p.id)),cityIds=new Set((s.cities||[]).map(c=>c.id));
  const valid=raw&&typeof raw==='object'&&!Array.isArray(raw)&&raw.version===1&&['awaiting','holding','lost','complete'].includes(raw.status)
    &&Array.isArray(raw.townIds)&&new Set(raw.townIds).size===raw.townIds.length&&raw.townIds.every(id=>typeof id==='string'&&cityIds.has(id))
    &&Number.isInteger(raw.generation)&&raw.generation>=0&&raw.generation<=s.generation
    &&Number.isInteger(raw.successionYear)&&raw.successionYear>=0&&raw.successionYear<=s.year;
  if(!valid)throw new Error('Saved stewardship inheritance is invalid.');
  if(raw.status==='awaiting'){
    if(raw.townIds.length||raw.previousRulerId!==null||raw.rulerId!==null||raw.generation!==0||raw.successionYear!==0)throw new Error('Saved stewardship preparation is invalid.');
  }else if(raw.townIds.length!==2||!personIds.has(raw.previousRulerId)||!personIds.has(raw.rulerId)||raw.previousRulerId===raw.rulerId||raw.generation<2||raw.successionYear<1){
    throw new Error('Saved stewardship succession is invalid.');
  }
  if(raw.status==='holding'&&(raw.rulerId!==s.ruler||raw.generation!==s.generation))throw new Error('Saved stewardship ruler is inconsistent.');
  if(raw.status==='complete'&&(raw.successionYear>=s.year||!s.campaign.won))throw new Error('Saved stewardship review is inconsistent.');
  return raw;
}

export function stewardshipSuccessionSnapshot(s) {
  if(s.settings?.ambition!=='stewardship')return null;
  ensureStewardship(s);
  return {rulerId:s.ruler,generation:s.generation,year:s.year,townIds:developedTownIds(s).slice(0,2)};
}

export function recordStewardshipSuccession(s,before) {
  if(s.settings?.ambition!=='stewardship'||!before||before.rulerId===s.ruler||s.generation!==before.generation+1||before.year!==s.year)return false;
  if(!Array.isArray(before.townIds)||before.townIds.length!==2||new Set(before.townIds).size!==2||before.townIds.some(id=>!developedTownIds(s).includes(id)))return false;
  if(s.campaign.stewardship?.status==='complete')return false;
  s.campaign.stewardship={version:1,status:'holding',townIds:[...before.townIds],previousRulerId:before.rulerId,rulerId:s.ruler,generation:s.generation,successionYear:s.year};
  const names=before.townIds.map(id=>s.cities.find(c=>c.id===id).name).join(' and ');
  note(s,`${names} pass together to ${ruler(s)?.name||'the new ruler'}. Keep both developed towns until the next annual review to fulfil your stewardship.`, 'succession');
  return true;
}

export function invalidateStewardship(s) {
  const record=s.campaign?.stewardship;
  if(s.settings?.ambition!=='stewardship'||record?.status!=='holding')return false;
  const held=developedTownIds(s);
  if(record.townIds.every(id=>held.includes(id)))return false;
  record.status='lost';
  note(s,'The inherited holdings were broken. Develop two towns and carry them through a future succession to renew the stewardship ambition.','warning');
  return true;
}

function reviewStewardship(s) {
  if(s.settings?.ambition!=='stewardship')return;
  ensureStewardship(s);invalidateStewardship(s);
  const record=s.campaign.stewardship;
  if(record.status==='holding'&&s.year>record.successionYear){record.status='complete';note(s,'The annual review confirms the inherited towns remain developed and under your banner.','milestone');}
}

export function objectiveProgress(s) {
  const kind=s.settings.ambition, towns=ownedCities(s).length;
  const achievement=s.campaign.achievement;
  if(s.campaign.won&&achievement)return {title:achievement.title,detail:`Achieved in Year ${achievement.eventYear}; confirmed by received accounts in Year ${achievement.confirmedYear}. The ambition remains fulfilled as the realm changes.`,current:achievement.target,target:achievement.target};
  if(kind==='stewardship'){
    const record=s.campaign?.stewardship,developed=developedTownIds(s),names=record?.townIds?.map(id=>s.cities.find(c=>c.id===id)?.name||id).join(' and ');
    if(record?.status==='complete')return {title:'A realm worth inheriting',detail:`${names} stayed developed and loyal through succession and the following annual review.`,current:4,target:4};
    if(record?.status==='holding')return {title:'A realm worth inheriting',detail:`Keep ${names} under your banner through an annual review after year ${record.successionYear}.`,current:3,target:4};
    return {title:'A realm worth inheriting',detail:`${record?.status==='lost'?'The inherited holdings were lost. ':''}Develop two friendly towns, pass both to an heir, then keep them through the next annual review. ${developed.length} developed now.`,current:Math.min(2,developed.length),target:4};
  }
  const race=valleyRace(s);
  if(kind==='unify'&&race)return {title:'Unite the valley',detail:`Hold ${race.target} of the ${race.total} towns before a rival house does. You hold ${towns}; ${race.leader.name} holds ${race.leader.towns}.`,current:Math.min(towns,race.target),target:race.target};
  if(kind==='unify'){const target=s.cities.length;return {title:'Unite the valley',detail:`Control all ${target} towns. ${towns} now fly your banner.`,current:towns,target}}
  if(kind==='prosper'){return {title:'A prosperous dynasty',detail:`Hold 3 towns and 250 gold. You have ${towns} towns and ${Math.floor(s.gold)} gold.`,current:Math.min(250,s.gold)+(Math.min(3,towns)*50),target:400}}
  const age=ruler(s)?.age||0;
  if(race){
    const reached=s.generation>=3&&age>=30;
    return {title:'Three generations',detail:`Reach generation 3, guide its ruler to age 30 and hold ${VALLEY.legacyTowns} towns. Now: generation ${s.generation}, ruler age ${age}, ${towns} town${towns===1?'':'s'}. ${race.leader.name} holds ${race.leader.towns}; at ${race.target} the valley is theirs.`,current:Math.min(3,s.generation)-(reached?0:1)+(reached&&towns>=VALLEY.legacyTowns?1:0),target:4};
  }
  return {title:'Three generations',detail:`Reach generation 3 and guide its ruler to age 30. Now: generation ${s.generation}, ruler age ${age}.`,current:Math.min(2,s.generation-1)+(s.generation>=3?Math.min(1,age/30):0),target:3};
}

function achievementReport(report,kind){
  return report.patches.some(({path})=>
    kind==='prosper'&&path[0]==='gold'||
    ['prosper','unify','stewardship'].includes(kind)&&path[0]==='cities'||
    kind==='stewardship'&&['realm','campaign'].includes(path[0])||
    kind==='legacy'&&['people','generation'].includes(path[0]));
}
export function validateAchievement(s){
  const pending=s.knowledge?.achievement,confirmed=s.campaign?.achievement;
  const valid=a=>a&&typeof a==='object'&&!Array.isArray(a)&&a.kind===s.settings.ambition&&typeof a.title==='string'&&a.title.length>0&&a.title.length<100&&Number.isInteger(a.eventYear)&&a.eventYear>=1&&a.eventYear<=s.year&&a.target===({prosper:400,unify:s.cities.length,legacy:3,stewardship:4}[a.kind]);
  if(pending!==undefined&&(!valid(pending)||s.campaign.won||!Number.isSafeInteger(pending.throughSeq)||pending.throughSeq<0||pending.throughSeq>s.knowledge.sequence||typeof pending.hasReports!=='boolean'))throw new Error('Saved pending achievement is invalid.');
  if(confirmed!==undefined&&(!valid(confirmed)||!s.campaign.won||!Number.isInteger(confirmed.confirmedYear)||confirmed.confirmedYear<confirmed.eventYear||confirmed.confirmedYear>s.year))throw new Error('Saved confirmed achievement is invalid.');
}
export function checkObjective(s) {
  if(s.campaign.ended||s.campaign.won)return;
  invalidateStewardship(s);
  let p=objectiveProgress(s),achievement;
  if(s.knowledge?.state){
    // Settle the current local/remote transaction before inspecting received facts.
    const barrier=beginObservation(s,{remote:false});endObservation(s,barrier);
    const k=s.knowledge,kind=s.settings.ambition;
    if(p.current>=p.target&&!k.achievement)k.achievement={kind,title:p.title,target:p.target,eventYear:s.year,throughSeq:k.sequence,hasReports:k.reports.some(r=>!r.received&&achievementReport(r,kind))};
    const pending=k.achievement;if(!pending)return;
    const known=objectiveProgress(knowledgeView(s));
    const received=pending.hasReports&&!k.reports.some(r=>!r.received&&r.seq<=pending.throughSeq&&achievementReport(r,pending.kind));
    if(known.current<known.target&&!received)return;
    achievement={kind:pending.kind,title:pending.title,target:pending.target,eventYear:pending.eventYear,confirmedYear:s.year};
    p={title:pending.title,current:pending.target,target:pending.target};
  }
  if(p.current>=p.target)observe(s,()=>{
    if(achievement){s.campaign.achievement=achievement;delete s.knowledge.achievement;}
    s.campaign.won=true;s.campaign.ended=true;s.campaign.reason=p.title;recordCardEvent(s,'campaignWin');s.milestones.push({year:s.year,text:p.title});note(s,`Your dynasty has fulfilled its ambition: ${p.title}.${achievement?` Achieved Year ${achievement.eventYear}, confirmed Year ${achievement.confirmedYear}.`:''} The chronicle is ready; you may continue this realm.`, 'milestone');
  },{remote:false});
}

export function yearCampaign(s) {
  if(!canPlay(s))return;
  reviewStewardship(s);
  for(const r of s.rivals){
    r.ruler.age++;r.heir.age++;
    if(r.ruler.age>=s.settings.lifespan){
      const old=r.ruler.name;r.ruler={name:r.heir.name,age:r.heir.age,trait:['Ambitious','Thoughtful','Steadfast'][Math.floor(rnd(s)*3)]};
      r.heir={name:names[Math.floor(rnd(s)*names.length)],age:Math.max(5,r.ruler.age-22)};
      r.goal=r.ruler.trait==='Ambitious'?'Secure new territory':r.ruler.trait==='Thoughtful'?'Build prosperous alliances':'Defend the family lands';
      r.relation=clamp(r.relation+(r.ruler.trait==='Ambitious'?-15:10),-100,100);
      note(s,`${old} of ${r.name} dies. ${r.ruler.name} inherits and seeks to ${r.goal.toLowerCase()}.`, 'diplomacy');
    }
    if(r.tradeUntil>=s.year)s.gold+=6;
    if(r.allianceUntil>=s.year){s.gold+=3;r.relation=clamp(r.relation+1,-100,100)}
    if(r.truceUntil===s.year-1)note(s,`The truce with ${r.name} has expired. Their armies may act against you again.`, 'diplomacy');
  }
  for(const p of living(s))if(p.guestOf&&p.awayUntil<s.year){
    p.attrs.diplomacy=clamp(p.attrs.diplomacy+2,1,12);note(s,`${p.name} returns from ${s.rivals.find(r=>r.id===p.guestOf)?.name||'the neighbouring court'}, wiser in diplomacy.`, 'family');delete p.guestOf;delete p.awayUntil;
  }
  if(s.generation>=2)quest(s,'succession');
  const traditionBonus=Math.floor((s.traditions.craft||0)/5);
  if(traditionBonus>0)s.gold+=Math.min(10,traditionBonus);
  if((s.traditions.care||0)>=5)for(const p of living(s)){const observation=beginObservation(s,{source:p.id,location:personLocation(s,p.id)});p.stress=clamp(p.stress-2);endObservation(s,observation);}
  if((s.traditions.valor||0)>=5)for(const a of s.armies){const observation=beginObservation(s,{source:a.leaderId,location:a});a.hp=Math.min(100,a.hp+2);endObservation(s,observation);}
  if(!s.event)s.event=annualEvent(s);
  checkObjective(s);
}

export function continueCampaign(s) {
  if(!s.campaign.won||!s.campaign.ended||s.campaign.defeated||ruler(s)?.role==='Deceased')return false;
  s.campaign.ended=false;s.campaign.continued=true;note(s,'The ambition is fulfilled, but the family’s story continues.','milestone');return true;
}

export function campaignSummary(s) {
  const r=ruler(s),p=objectiveProgress(s);
  const lines=[`BANNER SEASON — HOUSE OF WILLOW`,`Year ${s.year} · Generation ${s.generation}`,`${r?.name||'No ruler'}, age ${r?.age||'—'}`,`Ambition: ${p.title}`,s.campaign.reason?`Outcome: ${s.campaign.reason}`:p.detail,`Towns: ${ownedCities(s).length} · Treasury: ${Math.floor(s.gold)} gold`,'','THE HOUSEHOLD'];
  for(const member of s.people){const parent=person(s,member.parent);lines.push(`${member.name}, ${member.age} — ${member.role}${parent?`, child of ${parent.name}`:''}${member.deeds.length?'; '+member.deeds.join('; '):''}`)}
  lines.push('','HEIRLOOMS');for(const item of s.heirlooms)lines.push(`${item.name}: ${item.history.map(h=>typeof h==='string'?h:h.text).join(' → ')}`);
  if(s.realm){
    const buildingNames={market:'Market',granary:'Granary',infirmary:'Infirmary',watchpost:'Watch post'};
    lines.push('','THE SETTLEMENTS');
    for(const city of s.cities){const town=s.realm.towns?.[city.id];if(!town)continue;lines.push(`${city.name} (${city.owner==='you'?'your realm':city.owner}): ${(town.built||[]).map(id=>buildingNames[id]||id).join(', ')||'No completed projects'}${town.project?`; building ${buildingNames[town.project.id]||town.project.id}, ${town.project.remaining} year transition(s) remaining${city.owner!=='you'?' — paused under occupation':''}`:''}`);}
    lines.push(`Conditions: ${s.realm.condition}. Next year: ${s.realm.forecast}.`);
  }
  if(s.stories){
    lines.push('','STORIES OF THE REALM');
    for(const story of s.stories.completed)lines.push(`Year ${story.year}: ${story.title}. ${story.summary}`);
    const active=s.stories.active;
    if(active){const titles={rebuilding:'The village after the flood',scholars:'Lessons for the next generation',border:'The stones at the border'};lines.push(`${titles[active.id]||active.id}: decision ${active.stage} of 2, ${active.due<=s.year?'ready':`returns in Year ${active.due}`}.`);}
    else if(!s.stories.completed.length)lines.push('No completed stories yet.');
  }
  lines.push('','THE CHRONICLE');for(const entry of [...s.log].reverse())lines.push(`Year ${entry.year}: ${entry.text}`);
  return lines.join('\n');
}

// Side missions: short, dated reasons to change your route. Core games only.
// They keep their own dice, so ignoring them leaves a campaign as it was.
import {clamp,distance,isBlocked,note,ownedCities,person} from './core.mjs';
import {fightToEnd} from './dungeon.mjs';
import {openBattle} from './battle-record.mjs';
import {isCore} from './rules.mjs';

export const MISSIONS=Object.freeze({
  firstYear:5, every:1, open:2, years:2, // years left after the year word arrives
  fightCost:2, meetCost:1,
  raiders:{hp:[45,65],walls:40,gold:10},
  den:{hp:[40,60],experience:2,gold:15},
  merchants:{gold:45}, master:{lesson:1},
  gatekeeper:{price:90,walls:60}, sellswords:{price:60,experience:2}
});
const KINDS=Object.freeze(['raiders','merchants','gatekeeper','den','master','sellswords']);
const MIX=Object.freeze({spear:{spear:70,bow:15,horse:15},bow:{spear:15,bow:70,horse:15},horse:{spear:15,bow:15,horse:70}});
const FOES=Object.freeze({raiders:'Raiders',den:'Wolf den'});
const at=p=>`${p.x},${p.y}`;
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
function draw(m){let n=m.seed|0;n^=n<<13;n^=n>>>17;n^=n<<5;m.seed=n>>>0||1;return m.seed/4294967296;}
const among=(m,list)=>list[Math.floor(draw(m)*list.length)];

export function ensureMissions(s,{validate=false}={}){
  if(!isCore(s))return;
  // A campaign already past the first year hears of its first mission next year.
  s.missions??={seed:(Math.imul(s.rng^0x5bd1e995,2654435761)>>>0)||1,open:[],next:Math.max(MISSIONS.firstYear,s.year+1),made:0};
  if(!validate)return;
  const m=s.missions,on=p=>integer(p.x,0,s.mapSize-1)&&integer(p.y,0,s.mapSize-1);
  const ok=m&&integer(m.seed,1,4294967295)&&integer(m.next,1,20000)&&integer(m.made,0,100000)&&Array.isArray(m.open)&&m.open.length<=8&&m.open.every(q=>
    q&&typeof q.id==='string'&&KINDS.includes(q.kind)&&on(q)&&integer(q.until,1,20000)
    &&(['den','sellswords'].includes(q.kind)||s.cities.some(c=>c.id===q.cityId))
    &&(!FOES[q.kind]||integer(q.hp,1,100)&&Object.hasOwn(MIX,q.troop))
    &&(q.armyId===undefined||typeof q.armyId==='string'));
  if(!ok)throw new Error('Saved missions are invalid.');
}

/** Land an army can walk to from home. */
function reachableLand(s){
  const home=ownedCities(s)[0]||s.armies[0];if(!home)return [];
  const seen=new Set([at(home)]),queue=[{x:home.x,y:home.y}];
  for(const p of queue)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const n={x:p.x+dx,y:p.y+dy};if(!seen.has(at(n))&&!isBlocked(s,n.x,n.y)){seen.add(at(n));queue.push(n);}}
  const taken=new Set([...s.cities,...s.pois,...s.armies,...s.enemies,...s.missions.open].map(at));
  return queue.filter(p=>!taken.has(at(p)));
}
function propose(s,m,kind,land){
  const mine=ownedCities(s),near=(p,list)=>Math.min(...list.map(c=>distance(c,p)));
  const place=(list,more)=>{const p=among(m,list);return p?{kind,x:p.x,y:p.y,...more}:null;};
  const foes=range=>({hp:range[0]+Math.floor(draw(m)*(range[1]-range[0]+1)),troop:among(m,Object.keys(MIX))});
  if(kind==='raiders'){
    const village=among(m,s.cities.filter(c=>c.owner==='neutral'&&near(c,mine)<=7));
    return village?place(land.filter(p=>distance(p,village)<=2),{cityId:village.id,...foes(MISSIONS.raiders.hp)}):null;
  }
  if(kind==='den')return place(land.filter(p=>near(p,mine)>=2&&near(p,mine)<=4),foes(MISSIONS.den.hp));
  if(kind==='sellswords')return place(land.filter(p=>near(p,mine)>=2&&near(p,mine)<=4));
  if(kind==='gatekeeper'){
    // Only a town with walls worth paying for.
    const target=among(m,s.cities.filter(c=>c.owner!=='you'&&c.guard>=70&&near(c,mine)<=7));
    return target?place(land.filter(p=>distance(p,target)<=2),{cityId:target.id}):null;
  }
  const town=among(m,mine);
  return place(land.filter(p=>distance(p,town)>=3&&distance(p,town)<=6&&near(p,mine)>=2),{cityId:town.id});
}
/** Ends old missions and now and then brings word of a new one. */
export function yearMissions(s){
  if(!isCore(s))return;
  ensureMissions(s);const m=s.missions;
  for(const q of [...m.open])if(s.year>q.until||!stillWanted(s,q))drop(s,q);
  if(s.year<m.next||m.open.length>=MISSIONS.open||!ownedCities(s).length)return;
  const land=reachableLand(s),first=m.made%KINDS.length;
  // Take the kinds in turn, but start each round from a different one.
  const order=[...KINDS.slice(first),...KINDS.slice(0,first)].filter(k=>!m.open.some(q=>q.kind===k));
  if(draw(m)<.5&&order.length>1)[order[0],order[1]]=[order[1],order[0]];
  for(const kind of order){
    const q=propose(s,m,kind,land);if(!q)continue;
    m.made++;m.next=s.year+MISSIONS.every;m.open.push({id:`mission-${m.made}`,until:s.year+MISSIONS.years,...q});
    const seen=new Set(s.explored);for(const t of s.map)if(distance(t,q)<=1)seen.add(at(t));s.explored=[...seen];
    const view=missionView(s,m.open.at(-1));note(s,`${view.title}. ${view.text}`,'mission');return;
  }
}
function stillWanted(s,q){
  const c=s.cities.find(c=>c.id===q.cityId);
  if(q.kind==='raiders')return c.owner==='neutral';
  if(['den','sellswords'].includes(q.kind))return true;
  if(q.kind==='gatekeeper')return c.owner!=='you';
  return c.owner==='you'&&(!q.armyId||s.armies.some(a=>a.id===q.armyId&&a.hp>0));
}
function drop(s,q){
  s.missions.open=s.missions.open.filter(o=>o!==q);
  note(s,q.armyId?`The ${q.kind==='master'?'master':'merchants'} could not wait any longer and left your banner.`:`${missionView(s,q).title}: too late now.`,'mission');
}
/** Words, reward and marker for one mission. */
export function missionView(s,q){
  const town=s.cities.find(c=>c.id===q.cityId)?.name,heir=person(s,s.heir)||person(s,s.ruler),left=q.until-s.year;
  const {raiders,den,merchants,master,gatekeeper,sellswords}=MISSIONS;
  const words={
    raiders:{title:`Raiders near ${town}`,text:`Beat them and ${town} lowers its walls by ${raiders.walls}.`,reward:`−${raiders.walls} walls, +${raiders.gold} gold`,icon:'⚔'},
    den:{title:'A wolf den',text:'Clear it to season your troops.',reward:`+${den.experience} experience, +${den.gold} gold`,icon:'⚔'},
    gatekeeper:{title:`A gatekeeper of ${town}`,text:`For ${gatekeeper.price} gold, ${town} loses ${gatekeeper.walls} walls.`,reward:`−${gatekeeper.walls} walls`,icon:'⚿'},
    sellswords:{title:'Sellswords for hire',text:`For ${sellswords.price} gold they fill up your army.`,reward:`Full strength, +${sellswords.experience} experience`,icon:'⚑'},
    merchants:{title:'Stranded merchants',text:q.armyId?`They follow your banner. Bring them beside ${town}.`:`Meet them, then bring them to ${town}.`,reward:`+${merchants.gold} gold`,icon:'▣'},
    master:{title:'A wandering master',text:q.armyId?`They follow your banner. Bring them beside ${town}.`:`Meet them, then bring them to ${town} to teach ${heir?.name}.`,reward:`${heir?.name}: +${master.lesson} leadership, +${master.lesson} martial`,icon:'✎'}
  }[q.kind];
  const army=q.armyId&&s.armies.find(a=>a.id===q.armyId);
  return {...q,...words,x:army?army.x:q.x,y:army?army.y:q.y,travelling:Boolean(army),deadline:left<=0?'Last year':`${left+1} years left`,troops:q.troop?MIX[q.troop]:null};
}
export const missionsView=s=>isCore(s)&&s.missions?s.missions.open.map(q=>missionView(s,q)):[];
export function missionInfo(s,id,armyId=s.selectedArmy){
  const q=s.missions?.open.find(q=>q.id===id),a=s.armies.find(a=>a.id===armyId&&a.hp>0),deny=reason=>({allowed:false,reason,fight:null});
  if(!q||q.armyId||s.campaign.ended)return deny('This mission is over.');
  if(!a)return deny('Choose an army first.');
  const fight=q.troop?fightToEnd(s,a,{hp:q.hp,troops:MIX[q.troop],x:q.x,y:q.y}):null,cost=q.troop?MISSIONS.fightCost:MISSIONS.meetCost,price=MISSIONS[q.kind].price||0;
  const info={allowed:false,reason:'',fight,cost,price,label:q.troop?'Fight':price?`Pay ${price} gold`:'Meet them'};
  if(s.expedition?.armyId===a.id)return {...info,reason:'This army is underground.'};
  if(distance(a,q)>1)return {...info,reason:'March beside them first.',far:true};
  if(fight&&!fight.won)return {...info,reason:'They are too strong for this army today.'};
  if(a.ap<cost)return {...info,reason:`Needs ${cost} action${cost===1?'':'s'}.`};
  if(s.gold<price)return {...info,reason:`Needs ${price} gold.`};
  return {...info,allowed:true};
}
export function doMission(s,id,armyId=s.selectedArmy){
  const info=missionInfo(s,id,armyId);if(!info.allowed)return false;
  const q=s.missions.open.find(q=>q.id===id),a=s.armies.find(a=>a.id===armyId),leader=person(s,a.leaderId);
  a.ap-=info.cost;
  if(info.price){
    s.gold-=info.price;s.missions.open=s.missions.open.filter(o=>o!==q);
    if(q.kind==='gatekeeper'){const c=s.cities.find(c=>c.id===q.cityId);c.guard=Math.max(10,c.guard-MISSIONS.gatekeeper.walls);note(s,`A gate of ${c.name} stands open. Its walls are down to ${c.guard}. Strike before they are rebuilt.`,'mission');}
    else{a.hp=100;a.veteran=(a.veteran||0)+MISSIONS.sellswords.experience;note(s,`The sellswords join ${leader.name}. The army is at full strength.`,'mission');}
    return true;
  }
  if(!q.troop){q.armyId=a.id;note(s,missionView(s,q).text,'mission');arriveMissions(s,a);return true;}
  const pay=MISSIONS[q.kind],battle=openBattle(s,{attacker:'you',terrain:s.map.find(t=>t.x===q.x&&t.y===q.y).terrain,you:{unit:a,name:`${leader.name}’s banner`,commanderId:a.leaderId},enemy:{unit:{hp:q.hp,troops:MIX[q.troop]},name:FOES[q.kind]}});
  a.hp=info.fight.left;battle.you.after=a.hp;battle.enemy.after=0;battle.gold=pay.gold;s.gold+=pay.gold;
  leader.stress=clamp(leader.stress+3);a.veteran=(a.veteran||0)+(pay.experience||1);
  s.missions.open=s.missions.open.filter(o=>o!==q);
  if(q.kind==='raiders'){
    const c=s.cities.find(c=>c.id===q.cityId);c.guard=Math.max(10,c.guard-pay.walls);c.history.push(`Saved from raiders by ${leader.name} in Year ${s.year}.`);
    note(s,`${c.name} is safe. Its walls are down to ${c.guard}, and its people cheer your banner. +${pay.gold} gold.`,'mission');
  }else note(s,`The den is cleared. +${pay.gold} gold, and ${leader.name}’s army has learned from it.`,'mission');
  return true;
}
/** Travellers reach their town as soon as the banner stands beside it. */
export function arriveMissions(s,a){
  if(!isCore(s)||!s.missions)return;
  for(const q of s.missions.open.filter(q=>q.armyId===a.id)){
    const c=s.cities.find(c=>c.id===q.cityId);if(c.owner!=='you'||distance(c,a)>1)continue;
    s.missions.open=s.missions.open.filter(o=>o!==q);
    if(q.kind==='merchants'){s.gold+=MISSIONS.merchants.gold;note(s,`The merchants reach ${c.name}. +${MISSIONS.merchants.gold} gold.`,'mission');}
    else{
      const heir=person(s,s.heir)||person(s,s.ruler),n=MISSIONS.master.lesson;for(const k of ['leadership','martial'])heir.attrs[k]=clamp(heir.attrs[k]+n,1,12);
      note(s,`The master reaches ${c.name} and teaches ${heir.name}. +${n} leadership, +${n} martial.`,'mission');
    }
  }
}

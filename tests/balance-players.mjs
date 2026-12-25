// Scripted players for balance checks. They call the same rules functions as
// the game, so they show weak spots in the numbers. They are not people.
import * as E from '../dist/engine.mjs';

const near=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
const keyOf=p=>p.x+','+p.y;
const mine=s=>s.cities.filter(c=>c.owner==='you');
const over=s=>s.campaign.ended;
const peaceful=(s,faction)=>s.rivals.some(r=>r.id===faction&&(r.truceUntil>=s.year||r.allianceUntil>=s.year));
const army=(s,id)=>s.armies.find(a=>a.id===id&&a.hp>0);

function answer(s){
  for(let i=0;s.event&&i<3;i++){
    const wanted=['save','trade','stewardship','craft','listen'].find(id=>s.event.choices.some(c=>c.id===id));
    if(!E.resolveEvent(s,wanted||s.event.choices[0].id)&&!s.event.choices.some(c=>E.resolveEvent(s,c.id)))break;
  }
  const story=E.storyView(s);
  if(story?.ready){
    const choice=story.choices.find(c=>c.allowed);
    if(choice)E.resolveStory(s,choice.id);
  }
}
function step(s,a,p){
  if(!E.act(s,p.x,p.y,a.id))return false;
  if(!over(s))E.scheduleStep(s,{wait:false});
  return true;
}
/** First step of the shortest open road; other banners and towns are walls. */
function nextStep(s,a,to){
  const blockers=[...s.enemies.filter(e=>e.hp>0),...s.armies.filter(o=>o.id!==a.id&&o.hp>0),...s.cities.filter(c=>c.owner!=='you')];
  const wall=new Set(blockers.map(keyOf)),start={x:a.x,y:a.y,first:null},seen=new Set([keyOf(a)]),queue=[start];
  while(queue.length){
    const p=queue.shift();
    if(p.first&&near(p,to)<=1)return p.first;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const n={x:p.x+dx,y:p.y+dy},k=keyOf(n);
      if(seen.has(k)||wall.has(k)||['water','mountain'].includes(E.terrain(s,n.x,n.y)))continue;
      seen.add(k);n.first=p.first||{x:n.x,y:n.y};queue.push(n);
    }
  }
  return null;
}
function march(s,id,to,{onto=false}={}){
  for(let i=0;i<12&&!over(s);i++){
    const a=army(s,id);
    if(!a||near(a,to)===0)return;
    if(near(a,to)<=1){if(onto&&E.legal(s,to.x,to.y,id))step(s,a,to);return;}
    const p=nextStep(s,a,to);
    if(!p||!step(s,a,p))return;
  }
}
function strike(s,id,target,safe){
  for(let i=0;i<4&&!over(s);i++){
    const a=army(s,id);
    if(!a||near(a,target)>1)return;
    const seen=E.preview(s,target.x,target.y,id);
    if(!seen||seen.kind!=='attack'||seen.deathRisk>(safe?0:50))return;
    if(safe&&a.hp-seen.received<30)return;
    if(!step(s,a,target))return;
  }
}
function recover(s,id){
  const a=army(s,id),home=a&&[...mine(s)].sort((x,y)=>near(x,a)-near(y,a))[0];
  if(!home)return;
  march(s,id,home,{onto:true});
  if(over(s))return;
  E.restArmy(s,id);
  for(let i=0;i<4&&army(s,id)?.hp<90;i++)if(!E.reinforce(s,id))break;
}
/** Builds what pays best for its cost, with one watchpost and infirmary each. */
function build(s,reserve,side){
  for(let i=0;i<20&&s.gold>=reserve;i++){
    const options=mine(s).flatMap(c=>E.BUILDINGS.map(b=>({c,b,info:E.projectInfo(s,c.id,b.id)}))).filter(o=>o.info.allowed);
    const worth=({info:{gain,cost}})=>(gain.gold+gain.healing/3+gain.defense/2+(gain.climateShield?1:0))/cost;
    const best=options.sort((a,b)=>worth(b)-worth(a))[0];
    if(!best||worth(best)<=0)break;
    E.placeBuilding(s,best.c.id,best.b.id,best.info.tile);
    claim(s,side);
  }
  claim(s,side);
}
/** Takes waiting town rewards. `side` maps a level to 0 or 1; towns differ otherwise. */
function claim(s,side={}){
  mine(s).forEach((c,i)=>{for(let pick;(pick=E.townView(s,c.id).pick);)if(!E.chooseTownReward(s,c.id,pick.options[side[pick.level]??i%2].id))return;});
}
function family(s,retireAt){
  if(!s.heir){
    const next=E.children(s).find(p=>p.age>=18);
    if(next)E.chooseHeir(s,next.id);
  }
  if(E.ruler(s).age>=retireAt)E.succeed(s);
  if(s.court>1&&E.children(s).length<3)E.birth(s);
}
function targetsNear(s,a){
  return [...s.enemies.filter(e=>e.hp>0&&near(e,a)<=3&&!peaceful(s,e.faction)),...s.cities.filter(c=>c.owner!=='you'&&!peaceful(s,c.owner))];
}
function campaign(s,{safe}){
  for(const {id} of [...s.armies]){
    if(over(s))return;
    if(safe&&army(s,id)?.hp<60){recover(s,id);continue;}
    for(let i=0;i<3&&army(s,id)?.ap>=2&&!over(s);i++){
      const a=army(s,id),score=t=>near(t,a)+(t.guard??t.hp)/20;
      const besieger=safe&&s.enemies.find(e=>e.hp>0&&!peaceful(s,e.faction)&&near(e,a)<=6&&mine(s).some(c=>near(c,e)<=1));
      const target=besieger||targetsNear(s,a).sort((x,y)=>score(x)-score(y))[0];
      if(!target)break;
      const ap=a.ap;
      march(s,id,target);strike(s,id,target,safe);
      if(army(s,id)?.ap===ap)break;
      if(safe&&army(s,id)?.hp<45){recover(s,id);break;}
    }
  }
}
function raise(s,limit){
  if(s.armies.length>=limit)return;
  for(const p of s.people)if(p.age>=18&&p.id!==s.ruler&&p.role==='Child')
    for(const c of mine(s))if(E.recruitArmy(s,p.id,c.id))return;
}

/** Goes down when fresh and nothing is besieged; leaves when the odds turn. */
function delve(s){
  for(const {id} of [...s.armies]){
    const a=army(s,id),poi=a&&s.pois.filter(p=>p.type==='ruin'&&!p.done).sort((x,y)=>near(x,a)-near(y,a))[0];
    if(!poi||a.hp<85||near(poi,a)>2||s.enemies.some(e=>e.hp>0&&mine(s).some(c=>near(c,e)<=2)))continue;
    march(s,id,poi);if(over(s)||!(army(s,id)?.ap>=6)||!E.enterDungeon(s,poi.id,id,{healers:s.gold>90}))continue;
    while(s.expedition&&!over(s)){
      const v=E.dungeonView(s);if(v.treasures){E.takeTreasure(s,v.treasures[0].id);break;}
      if(v.healers>=30)E.useHealers(s);
      const worth=d=>d.gold+d.heal/2-(d.low+d.high)/2*(d.trap??100)/100*.6+(d.kind==='armoury'?6:0);
      const door=v.doors.filter(d=>d.allowed&&d.driven<=25).sort((x,y)=>worth(y)-worth(x))[0];
      if(!door){E.leaveDungeon(s);break;}
      E.openDoor(s,door.id);E.scheduleStep(s,{wait:false});
    }
  }
}
/** Takes missions within an easy march and sees travellers home. */
function errands(s){
  for(const {id} of [...s.armies])for(const m of E.missionsView(s)){
    const a=army(s,id);if(!a||over(s)||a.hp<60)break;
    if(m.travelling){if(m.armyId===id)march(s,id,s.cities.find(c=>c.id===m.cityId));continue;}
    if(near(m,a)>3||m.kind==='sellswords'&&a.hp>70)continue;
    march(s,id,m);if(!over(s)&&army(s,id)&&E.missionInfo(s,m.id,id).fight?.lost>45)continue;
    if(!over(s))E.doMission(s,m.id,id);
    if(!over(s)&&army(s,id)?.hp<85)recover(s,id);
  }
}
export const PLAYERS={
  /** Answers events and ends every year. */
  idle(s){answer(s);},
  /** Follows the first goal, then does nothing more. */
  settler(s){
    answer(s);
    const goal=s.cities.find(c=>c.id==='mossfield'),{id}=s.armies[0]||{};
    if(s.year<=2&&goal.owner!=='you'){march(s,id,goal);strike(s,id,goal,false);}
  },
  /** Never attacks: builds, buys peace and keeps the banner on its own wall. */
  home(s,side){
    answer(s);family(s,50);
    for(const r of s.rivals)if(!peaceful(s,r.id))E.diplomacy(s,r.id,'alliance')||E.diplomacy(s,r.id,'truce');
    build(s,40,side);
    for(const a of [...s.armies])recover(s,a.id);
  },
  /** Attacks the nearest thing every year and never stops to recover. */
  rush(s){answer(s);campaign(s,{safe:false});},
  /** Expands with care, builds, recovers, hands the banner on, and buys peace
   * with House Reed once the houses are alarmed. */
  builder(s,side){
    answer(s);family(s,60);
    if(s.year>=2)raise(s,Math.min(3,1+Math.ceil(mine(s).length/2)));
    if(E.isAlarmed(s)&&s.gold>=80&&!peaceful(s,'reed'))E.diplomacy(s,'reed','truce');
    campaign(s,{safe:true});build(s,45,side);
  },
  /** Plays like the builder, with a dungeon when it can get there and
   * go down in one year, and nearby missions with the actions left. */
  adventurer(s,side){
    answer(s);family(s,60);
    if(E.isAlarmed(s)&&s.gold>=80&&!peaceful(s,'reed'))E.diplomacy(s,'reed','truce');
    if(s.year>=2)raise(s,Math.min(3,1+Math.ceil(mine(s).length/2)));
    delve(s);if(!over(s))campaign(s,{safe:true});if(!over(s))errands(s);if(!over(s))build(s,45,side);
  }
};

export const PLAY_SETTINGS={rules:'core',autoHeir:true,graceYears:3,freshMap:true,ambition:'unify',fog:false};
export function playCampaign(player,options={},{maxYears=60,side}={}){
  const s=E.fresh({...PLAY_SETTINGS,...options});
  let stuck=0;
  while(!over(s)&&s.year<=maxYears){
    const year=s.year;
    PLAYERS[player](s,side);
    if(!over(s))E.endYear(s);
    stuck=s.year===year?stuck+1:0;
    if(stuck>3&&!over(s))throw new Error(player+' is stuck in year '+s.year+': '+s.last);
  }
  return {player,won:s.campaign.won,ended:s.campaign.ended,year:s.year,generation:s.generation,towns:mine(s).length,gold:Math.floor(s.gold),reason:s.campaign.reason};
}
export function summarize(runs){
  const ascending=list=>list.sort((a,b)=>a-b),mid=list=>list.length?list[Math.floor(list.length/2)]:null;
  const wins=runs.filter(r=>r.won),winYears=ascending(wins.map(r=>r.year));
  return {
    runs:runs.length,winRate:wins.length/runs.length,winYear:mid(winYears),firstWin:winYears[0]??null,
    endYear:mid(ascending(runs.map(r=>r.year))),earliestEnd:Math.min(...runs.map(r=>r.ended?r.year:Infinity)),
    heirsWin:wins.length?wins.filter(r=>r.generation>1).length/wins.length:0,
    towns:runs.reduce((n,r)=>n+r.towns,0)/runs.length
  };
}

// Turns a resolved fight into rounds to watch. Pure: no state, no randomness.
export const TROOPS=Object.freeze(['spear','bow','horse']);
export const TROOP_NAMES=Object.freeze({spear:'Spears',bow:'Bows',horse:'Horses'});
export const BEATS=Object.freeze({spear:'horse',horse:'bow',bow:'spear'});
export const FIGURES=24;
const ROUNDS=[
  {troop:'bow',title:'Bows loose'},
  {troop:'horse',title:'Horses charge'},
  {troop:'spear',title:'Spears clash'}
];
const total=o=>TROOPS.reduce((n,k)=>n+(o[k]||0),0);
const whole=n=>Math.max(0,Math.round(Number(n)||0));

/** Split a whole number by weight, never above a cap. The parts always add up to the amount if the caps allow it. */
export function share(amount,weights,caps=weights.map(()=>Infinity)){
  const out=weights.map(()=>0);
  let left=whole(amount);
  while(left>0){
    const open=weights.map((w,i)=>out[i]<caps[i]?Math.max(0,w):0);
    let sum=open.reduce((a,b)=>a+b,0);
    if(!sum){for(let i=0;i<open.length;i++)open[i]=out[i]<caps[i]?1:0;sum=open.reduce((a,b)=>a+b,0);}
    if(!sum)break;
    const exact=open.map(w=>left*w/sum),add=exact.map((n,i)=>Math.min(caps[i]-out[i],Math.floor(n)));
    let given=add.reduce((a,b)=>a+b,0);
    // Rounding leftovers go to the largest fractions first.
    for(const i of exact.map((n,i)=>i).sort((a,b)=>(exact[b]%1)-(exact[a]%1)||a-b)){
      if(given>=left)break;
      if(open[i]&&out[i]+add[i]<caps[i]){add[i]++;given++;}
    }
    add.forEach((n,i)=>{out[i]+=n;});left-=given;
  }
  return out;
}
const byTroop=values=>Object.fromEntries(TROOPS.map((k,i)=>[k,values[i]]));

/** Strength per troop type. */
export function ranks(hp,troops){return byTroop(share(hp,TROOPS.map(k=>troops?.[k]||0)));}
/** Soldiers on the field for a strength. Anyone still standing keeps at least one figure. */
export function figures(hp){return hp>0?Math.max(1,Math.round(hp*FIGURES/100)):0;}

/** The largest troop advantage either way, from the player's side. Null if the mixes cancel out. */
export function matchup(yours,theirs){
  const u=ratio(yours),v=ratio(theirs);let best=null;
  for(const k of TROOPS){
    const gain=u[k]*v[BEATS[k]]-v[k]*u[BEATS[k]];
    if(Math.abs(gain)>.02&&(!best||Math.abs(gain)>Math.abs(best.gain)))best={gain,troop:k,against:BEATS[k],good:gain>0};
  }
  if(!best)return null;
  const strong=TROOP_NAMES[best.troop].toLowerCase(),weak=TROOP_NAMES[best.against].toLowerCase();
  return {...best,text:best.good?`Your ${strong} beat their ${weak}`:`Their ${strong} beat your ${weak}`};
}
function ratio(troops){const sum=total(troops||{})||1;return byTroop(TROOPS.map(k=>(troops?.[k]||0)/sum));}

export function planBattle(record){
  const sides={};
  for(const key of ['you','enemy']){
    const unit=record[key],before=whole(unit.before),after=Math.min(before,whole(unit.after));
    sides[key]={before,after,loss:before-after,start:ranks(before,unit.troops),mix:ratio(unit.troops)};
  }
  const foe={you:'enemy',enemy:'you'};
  const present=ROUNDS.filter(r=>sides.you.start[r.troop]||sides.enemy.start[r.troop]);
  // Each round's share of a side's losses follows the troops striking in it and what they beat.
  const losses={};
  for(const key of ['you','enemy']){
    const from=sides[foe[key]],to=sides[key];
    losses[key]=share(to.loss,present.map(r=>from.start[r.troop]?from.mix[r.troop]*(1+to.mix[BEATS[r.troop]]):0));
  }
  const now={you:{...sides.you.start},enemy:{...sides.enemy.start}};
  const rounds=present.map((round,i)=>{
    const result={...round,hits:{}};
    for(const key of ['you','enemy']){
      const caps=TROOPS.map(k=>now[key][k]);
      const parts=share(losses[key][i],TROOPS.map(k=>now[key][k]*(BEATS[round.troop]===k?2.5:1)),caps);
      result.hits[key]={total:losses[key][i],troops:byTroop(parts)};
      TROOPS.forEach((k,j)=>{now[key][k]-=parts[j];});
    }
    result.after={you:{...now.you},enemy:{...now.enemy}};
    return result;
  });
  return {record,sides,rounds,matchup:matchup(record.you.troops,record.enemy.troops),outcome:outcome(record,sides)};
}
function outcome(record,{you,enemy}){
  if(record.captured==='enemy'||(!you.after&&enemy.after))return 'defeat';
  if(!enemy.after)return 'victory';
  return 'standoff';
}

/** Words for the closing card. */
export function describeResult(plan){
  const {record,sides,outcome}=plan,you=record.you.name,enemy=record.enemy.name;
  const gains=[],costs=[];
  if(record.captured==='you'&&record.city)gains.push(`${record.city.name} is yours`);
  if(record.gold)gains.push(`+${record.gold} gold`);
  if(outcome==='victory'&&record.you.commanderId)gains.push('+1 battle experience');
  if(record.captured==='enemy'&&record.city)costs.push(`${record.city.name} is lost`);
  if(record.fallen)costs.push(`${record.fallen} was killed`);
  if(record.retreated)costs.push('Your army fell back');
  const title={victory:'Victory',defeat:'Defeat',standoff:'Both sides hold'}[outcome];
  const text=outcome==='victory'?record.captured==='you'?`${enemy} are beaten and your banner goes up.`:`${enemy} ${record.city?'are':'is'} beaten.`
    :outcome==='defeat'?`${enemy} won the field.`
    :`${enemy} still ${/s$/.test(enemy)?'have':'has'} ${sides.enemy.after} strength.`;
  return {title,text,gains,costs,lost:sides.you.loss,dealt:sides.enemy.loss,you,enemy};
}

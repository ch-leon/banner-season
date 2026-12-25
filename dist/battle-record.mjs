// Fights the player can see, held in memory for the battle scene.
// Records are never saved and never feed back into the rules.
const records=new WeakMap();
const LIMIT=24;

/** Call before hp changes. The caller adds what happened afterwards to the returned record. */
export function openBattle(s,{attacker,you,enemy,terrain='plain',city=null,visible=true}){
  const side=(unit,name,commanderId=null)=>({id:unit.id||null,name,commanderId,before:unit.hp,after:unit.hp,troops:{...unit.troops}});
  const record={year:s.year,attacker,terrain,city:city?{id:city.id,name:city.name,owner:city.owner,kind:city.specialty==='fortress'||city.id.includes('keep')?'keep':'town'}:null,
    you:side(you.unit,you.name,you.commanderId),enemy:side(enemy.unit,enemy.name),
    captured:null,fallen:null,retreated:false,gold:0};
  if(visible){
    const list=records.get(s)||[];
    list.push(record);
    if(list.length>LIMIT)list.shift();
    records.set(s,list);
  }
  return record;
}
/** Hand over everything recorded since the last call, joining repeated blows between the same sides. */
export function takeBattles(s){
  const list=records.get(s)||[];records.delete(s);
  const joined=[];
  for(const record of list){
    const last=joined.at(-1);
    if(last&&continues(last,record)){
      last.you.after=record.you.after;last.enemy.after=record.enemy.after;
      last.captured=record.captured;last.fallen=record.fallen;last.retreated=record.retreated;last.gold+=record.gold;
      last.city=record.city||last.city;
    }else joined.push(record);
  }
  return joined;
}
function continues(a,b){
  return !a.captured&&!a.fallen&&!a.retreated&&a.year===b.year&&a.attacker===b.attacker&&
    a.you.name===b.you.name&&a.enemy.name===b.enemy.name&&a.you.id===b.you.id&&a.enemy.id===b.enemy.id&&
    a.you.after===b.you.before&&a.enemy.after===b.enemy.before;
}

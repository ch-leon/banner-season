import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {TROOPS,planBattle,describeResult,figures,matchup} from '../dist/battle-plan.mjs';
import {openBattle,takeBattles} from '../dist/battle-record.mjs';
const sum=o=>TROOPS.reduce((n,k)=>n+o[k],0);
const record=(you,enemy,extra={})=>({attacker:'you',terrain:'plain',city:null,captured:null,fallen:null,retreated:false,gold:0,you:{name:'Hana’s banner',commanderId:'hana',...you},enemy:{name:'Raiders',...enemy},...extra});
const mixes=[{spear:34,bow:33,horse:33},{spear:70,bow:15,horse:15},{spear:0,bow:100,horse:0},{spear:0,bow:0,horse:100},{spear:50,bow:0,horse:50}];

test('rounds add up to the rules’ losses for every mix and strength',()=>{
  for(const a of mixes)for(const b of mixes)for(const [before,after] of [[100,100],[100,76],[24,0],[7,3],[1,0],[53,41]])for(const [eb,ea] of [[75,40],[30,0],[100,99],[3,0]]){
    const plan=planBattle(record({before,after,troops:a},{before:eb,after:ea,troops:b}));
    assert.ok(plan.rounds.length>=1&&plan.rounds.length<=3);
    for(const [key,first,final] of [['you',before,after],['enemy',eb,ea]]){
      assert.equal(sum(plan.sides[key].start),first);
      assert.equal(plan.rounds.reduce((n,r)=>n+r.hits[key].total,0),first-final);
      let now={...plan.sides[key].start};
      for(const r of plan.rounds){
        assert.equal(sum(r.hits[key].troops),r.hits[key].total);
        for(const k of TROOPS){now[k]-=r.hits[key].troops[k];assert.ok(now[k]>=0);assert.equal(r.after[key][k],now[k]);}
      }
      assert.equal(sum(now),final);
    }
  }
});
test('counters decide which round hurts most and are named plainly',()=>{
  const plan=planBattle(record({before:100,after:90,troops:mixes[1]},{before:100,after:60,troops:mixes[3]}));
  const worst=plan.rounds.reduce((a,b)=>a.hits.enemy.total>=b.hits.enemy.total?a:b);
  assert.equal(worst.troop,'spear');assert.equal(plan.matchup.text,'Your spears beat their horses');
  assert.equal(matchup(mixes[0],mixes[0]),null);
  assert.equal(matchup(mixes[2],mixes[3]).text,'Their horses beat your bows');
});
test('standing strength always keeps at least one figure',()=>{assert.equal(figures(0),0);assert.equal(figures(1),1);assert.equal(figures(100),24);});

function besideMossfield(){
  const s=E.fresh({fog:false,difficulty:'gentle'}),a=s.armies[0],c=s.cities.find(c=>c.id==='mossfield');
  s.enemies=[];a.x=c.x;a.y=c.y+1;s.map.find(t=>t.x===a.x&&t.y===a.y).terrain='plain';return {s,a,c};
}
test('a real attack is recorded once with its reward and leaves nothing in the save',()=>{
  const {s,a,c}=besideMossfield(),gold=s.gold,forecast=E.preview(s,c.x,c.y),guard=c.guard;
  assert.equal(E.act(s,c.x,c.y),true);
  const [battle,...rest]=E.takeBattles(s);
  assert.equal(rest.length,0);assert.equal(battle.enemy.before,guard);
  assert.equal(battle.enemy.before-battle.enemy.after,forecast.dealt);assert.equal(battle.you.before-battle.you.after,forecast.received);
  assert.equal(battle.captured,'you');assert.equal(battle.gold,s.gold-gold);assert.equal(battle.you.id,a.id);
  assert.ok(describeResult(planBattle(battle)).gains.includes('Mossfield is yours'));
  assert.equal(Object.keys(s).some(k=>/battles/i.test(k)),false);assert.deepEqual(E.takeBattles(s),[]);
});
test('planning never changes the record',()=>{
  const {s,c}=besideMossfield();E.act(s,c.x,c.y);const [battle]=E.takeBattles(s),copy=structuredClone(battle),state=structuredClone(s);
  describeResult(planBattle(battle));assert.deepEqual(battle,copy);assert.deepEqual(s,state);
});
test('repeated blows between the same sides join; hidden fights are not handed over',()=>{
  const s={year:1},you={id:'a',hp:100,troops:mixes[0]},enemy={id:'e',hp:80,troops:mixes[3]};
  const hit=(received,dealt,visible=true)=>{const b=openBattle(s,{attacker:'enemy',you:{unit:you,name:'Hana’s banner'},enemy:{unit:enemy,name:'Raiders'},visible});you.hp-=received;enemy.hp-=dealt;b.you.after=you.hp;b.enemy.after=enemy.hp;return b;};
  hit(10,5);hit(10,5);const joined=takeBattles(s);
  assert.equal(joined.length,1);assert.deepEqual([joined[0].you.before,joined[0].you.after,joined[0].enemy.after],[100,80,70]);
  hit(5,5,false);assert.deepEqual(takeBattles(s),[]);
});

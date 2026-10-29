import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

// Declared isolated fixtures: quiet NPCs, plain roads, funded authority and a
// healthy recruited army. They establish mechanics, not earned-resource pacing.
export function campaignFixture({issue=true,away=false,priority='advance',risk='balanced',budget=60,targetId='cedar-keep',guard=20,seed=614923,fog=false}={}){
 const s=E.fresh({fog,actions:12,seed});s.enemies=[];s.gold=240;
 for(const tile of s.map){tile.terrain='plain';tile.road=true;}
 const target=s.cities.find(c=>c.id===targetId);assert.ok(target);target.guard=guard;
 s.pois=[{id:'campaign-court-ruin',name:'Court archive',type:'ruin',x:2,y:9,done:false},{id:'campaign-remote-ruin',name:'Distant archive',type:'ruin',x:8,y:1,done:false}];
 assert.equal(E.recruitArmy(s,'ren','willow-home'),true);s.selectedArmy='willow';
 Object.assign(s.armies.find(a=>a.leaderId==='ren'),{hp:100,...(away?{x:target.x-1,y:target.y+1}:{})});
 if(fog)s.explored=[...new Set([...s.explored,`${target.x},${target.y}`])];
 delete s.characterKnowledge;E.initializeCharacterKnowledge(s,{newCampaign:true});E.startKnowledge(s);
 if(issue)assert.equal(E.issueCampaign(s,'ren',targetId,{priority,risk,budget,urgent:true}),true);
 return s;
}
export const campaigner=s=>s.appointments.items.find(a=>a.kind==='campaign');
export const campaignArmy=s=>s.armies.find(a=>a.leaderId==='ren');
export function pulse(s){assert.equal(E.scheduleStep(s,{wait:false}),true);return s;}
export function until(s,predicate,limit=24){for(let n=0;n<limit&&!predicate(s);n++)pulse(s);assert.ok(predicate(s),'campaign condition was not reached within the bounded pulse limit');return s;}

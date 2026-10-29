import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

// Declared setup isolates exploration: quiet plain roads, funded authority and a
// healthy already-recruited company. These fixtures do not claim earned progress.
export function explorationFixture({priority='survey',risk='balanced',budget=60,objective={x:8,y:2,radius:2},placeType='watchtower',away=false,issue=true,seed=614923}={}){
 const s=E.fresh({fog:true,actions:12,seed});s.enemies=[];s.gold=240;
 for(const tile of s.map){tile.terrain='plain';tile.road=true;}
 s.pois=[{id:'frontier-place',name:'The Unheard Landmark',type:placeType,x:objective.x,y:objective.y,done:false}];
 assert.equal(E.recruitArmy(s,'ren','willow-home'),true);s.selectedArmy='willow';
 Object.assign(s.armies.find(a=>a.leaderId==='ren'),{hp:100,...(away?{x:objective.x-1,y:objective.y+1}:{})});
 delete s.characterKnowledge;E.initializeCharacterKnowledge(s,{newCampaign:true});
 if(issue)assert.equal(E.issueExploration(s,'ren','willow-home',{priority,risk,budget,objective,urgent:true}),true);
 return s;
}
export const explorer=s=>s.appointments.items.find(a=>a.kind==='explore');
export const explorerArmy=s=>s.armies.find(a=>a.leaderId==='ren');
export function pulse(s){assert.equal(E.scheduleStep(s,{wait:false}),true);return s;}
export function until(s,predicate,limit=24){for(let n=0;n<limit&&!predicate(s);n++)pulse(s);assert.ok(predicate(s),'exploration condition was not reached within the bounded pulse limit');return s;}

export function returnedExplorerHeirFixture(){
 const s=explorationFixture({priority:'discoveries',objective:{x:4,y:4,radius:2},issue:false});
 s.heir='ren';E.person(s,'aki').age=18;
 assert.equal(E.issueExploration(s,'ren','willow-home',{priority:'discoveries',risk:'balanced',budget:60,objective:{x:4,y:4,radius:2},urgent:true}),true);
 until(s,x=>x.pois[0].done);assert.equal(E.knowledgeView(s).pois[0].done,false);
 assert.equal(E.removeDefence(s,explorer(s).id,true,{urgent:true}),true);until(s,x=>explorer(x).status==='ended');
 E.observe(s,()=>{s.pois[0].name='Secret later landmark';s.pois[0].done=false;},{source:'Unseen party',location:s.pois[0],report:false});
 assert.equal(E.resolveDeath(s,'hana','battle'),true);assert.equal(s.ruler,'ren');return s;
}

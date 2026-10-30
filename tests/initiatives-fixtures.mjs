import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

// Declared mechanism setup: quiet NPCs, fully charted plain roads, a finite funded
// treasury, and Aki aged18 where used. This is not an earned-resource playthrough.
// Goals, succession, offices and ruler departure use public model actions; tested
// adult study, visits and management are performed through visible browser controls.
export const adult=(s,id='ren')=>E.person(s,id);
export const rulerArmy=s=>s.armies.find(a=>a.leaderId===s.ruler);
export function initiativeFixture({goal=null,adultId='ren',seed=614923}={}){
 const s=E.fresh({fog:false,actions:12,seed});s.enemies=[];s.gold=240;
 for(const r of s.rivals)r.truceUntil=1000;
 for(const t of s.map){t.terrain='plain';t.road=true;}
 if(adultId==='aki')adult(s,'aki').age=18;
 if(goal)assert.equal(E.choosePersonalGoal(s,adultId,goal),true);
 // The setup's court allowance is declared, not an earned cost/reward claim.
 s.court=3;delete s.characterKnowledge;E.initializeCharacterKnowledge(s,{newCampaign:true});E.startKnowledge(s);
 assert.doesNotThrow(()=>E.migrate(s));return s;
}
export const initiativeStudyFixture=()=>initiativeFixture({goal:'study'});
export const initiativeProposalFixture=()=>initiativeFixture({goal:'governor'});
export function initiativeVisitFixture(){
 const s=E.fresh({fog:false,actions:12,seed:614923});s.enemies=[];s.gold=240;
 for(const r of s.rivals)r.truceUntil=1000;
 for(const t of s.map){t.terrain='plain';t.road=true;}
 adult(s,'aki').age=18;
 s.pois=[{id:'initiative-court-ruin',name:'The Courtward Ruin',type:'ruin',x:6,y:8,done:false}];
 assert.equal(E.choosePersonalGoal(s,'aki','bond'),true);
 assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);
 s.court=3;assert.equal(E.assignRole(s,'hana','Governor','willow-home'),true);
 s.court=3;delete s.knowledge;delete s.characterKnowledge;E.initializeCharacterKnowledge(s,{newCampaign:true});E.startKnowledge(s);
 const army=rulerArmy(s);
 for(const step of E.pathTo(s,5,8,army.id))assert.equal(E.act(s,step.x,step.y,army.id),true);
 assert.deepEqual({x:army.x,y:army.y},{x:5,y:8});
 assert.deepEqual({x:adult(s,'aki').initiative.actor.x,y:adult(s,'aki').initiative.actor.y},{x:1,y:8});
 assert.equal(adult(s,'aki').initiative.actor.ap,4);assert.equal(E.remotePerson(s,'aki'),true);
 assert.equal(s.personalGoals.goals.find(g=>g.personId==='aki').bondId,'hana');
 assert.doesNotThrow(()=>E.migrate(s));return s;
}

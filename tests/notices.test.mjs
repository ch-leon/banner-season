import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {ensureNotices,recordNotices,noticesView,markNoticeRead} from '../dist/notices.mjs';
const copy=structuredClone;

test('old saves initialize notices while reading a notice view is pure',()=>{
 const s=E.fresh();delete s.notices;ensureNotices(s,{validate:true});assert.deepEqual(s.notices,[]);
 const before=copy(s);const v=noticesView(s);assert.deepEqual(v,[]);assert.deepEqual(s,before);
});
test('birth learning and completed projects produce linked persistent notices',()=>{
 const s=E.fresh();s.realm.towns[s.cities[0].id].project={id:'market',remaining:1,started:1};const before=copy(s);assert.equal(E.birth(s),true);s.people.find(p=>p.id==='yui').attrs.leadership++;s.realm.towns[s.cities[0].id].project=null;s.realm.towns[s.cities[0].id].built.push('market');recordNotices(s,before);
 assert.ok(s.notices.some(n=>n.kind==='family'&&n.target.type==='person'));
 assert.ok(s.notices.some(n=>n.kind==='learning'&&n.target.id==='yui'));
 assert.ok(s.notices.some(n=>n.kind==='project'&&n.target.id===s.cities[0].id));
 assert.deepEqual(E.migrate(copy(s)).notices,s.notices);
});
test('nested snapshot recording and repeated reads never duplicate notices or rewards',()=>{
 const s=E.fresh(),before=copy(s);s.people[1].attrs.martial++;recordNotices(s,before);const once=copy(s);recordNotices(s,before);assert.deepEqual(s,once);
 const view=noticesView(s);view[0].target.id='changed';assert.notEqual(s.notices[0].target.id,'changed');
 const id=s.notices[0].id;assert.equal(markNoticeRead(s,id),true);assert.equal(markNoticeRead(s,id),false);const read=copy(s);recordNotices(s,before);assert.deepEqual(s,read);
});
test('unknown enemy ownership changes do not reveal notices but losing own towns does',()=>{
 const s=E.fresh(),before=copy(s),enemy=s.cities.find(c=>c.owner==='cedar');assert.ok(!s.explored.includes(`${enemy.x},${enemy.y}`));enemy.owner='reed';recordNotices(s,before);assert.equal(s.notices.length,0);
 const now=copy(s),home=s.cities.find(c=>c.owner==='you');home.owner='cedar';recordNotices(s,now);assert.ok(s.notices.some(n=>n.kind==='capture'&&n.target.id===home.id&&n.priority===3));
});
test('claim escalation produces an urgent person link and keeps the original warning readable',()=>{
 const s=E.fresh(),before=copy(s),p=s.people[1];p.warned=true;p.claim={stage:'petition',supporters:30};recordNotices(s,before);const warning=copy(s);p.claim.stage='ultimatum';p.claim.supporters=45;recordNotices(s,warning);
 assert.equal(s.notices.filter(n=>n.kind==='claim').length,2);assert.ok(s.notices.some(n=>/ultimatum/.test(n.title)&&n.target.id===p.id&&n.priority===3));
});
test('personal goal completion and claim generate distinct once-only notices',()=>{
 const s=E.fresh();assert.equal(E.choosePersonalGoal(s,'ren','study'),true);const before=copy(s);s.people[1].attrs.martial+=2;E.evaluatePersonalGoals(s);recordNotices(s,before);assert.ok(s.notices.some(n=>n.kind==='goal'&&/reaches/.test(n.title)));
 const ready=copy(s);assert.equal(E.claimPersonalGoal(s,'ren'),true);recordNotices(s,ready);const count=s.notices.filter(n=>n.kind==='goal').length,recorded=copy(s);recordNotices(s,ready);assert.deepEqual(s,recorded);assert.equal(s.notices.find(n=>n.title.endsWith('reaches their goal')).read,true);assert.equal(s.notices.filter(n=>n.kind==='goal').length,count);assert.equal(count,2);
});
test('annual notices survive reload and invalid imported links are rejected',()=>{
 const s=E.fresh();assert.equal(E.endYear(s),true);assert.ok(s.notices.some(n=>n.kind==='year'&&n.target.id==='realm'));assert.deepEqual(E.migrate(copy(s)).notices,s.notices);
 for(const change of [n=>n.target.id='unknown-person',n=>n.year=s.year+1,n=>n.priority=9,n=>n.read='yes']){const bad=copy(s);bad.notices[0].target={type:'person',id:'hana'};change(bad.notices[0]);assert.throws(()=>E.migrate(bad),/notices/);}
});
test('notice history is bounded and acknowledgement does not consume game resources',()=>{
 const s=E.fresh();for(let i=0;i<90;i++){const before=copy(s);s.gold++;s.year++;recordNotices(s,before);}assert.equal(s.notices.length,80);
 const before={gold:s.gold,court:s.court,year:s.year,rng:s.rng};for(const n of noticesView(s))markNoticeRead(s,n.id);assert.deepEqual({gold:s.gold,court:s.court,year:s.year,rng:s.rng},before);ensureNotices(s,{validate:true});
});

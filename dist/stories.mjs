import {clamp, note, ruler, canPlay} from './core.mjs';
import {checkObjective} from './campaign.mjs';

// All displayed text and effects are authored here. Saves contain choice IDs and dates,
// never executable effects or imported choice labels.
const ARC_IDS = ['rebuilding', 'scholars', 'border'];
const TITLES = {
  rebuilding: 'The village after the flood',
  scholars: 'Lessons for the next generation',
  border: 'The stones at the border'
};
const FIRST_IDS = {rebuilding:['fund','volunteers'], scholars:['host','copy'], border:['negotiate','fortify']};
const SECOND_IDS = {
  rebuilding: {fund:['market','commons'], volunteers:['charter','celebrate']},
  scholars: {host:['school','patronage'], copy:['archive','exchange']},
  border: {negotiate:['accord','toll'], fortify:['levy','withdraw']}
};
const eligible = s => s.people.filter(p => !['Deceased','Rebel','Exiled'].includes(p.role) && !p.exiled);
const ease = (s, amount) => {for(const p of eligible(s))p.stress=clamp(p.stress-amount);};
const tradition = (s, id, amount=1) => {s.traditions[id]=(s.traditions[id]||0)+amount;};
const relations = (s, amount, id=null) => {
  for(const r of s.rivals)if(!id||r.id===id)r.relation=clamp(r.relation+amount,-100,100);
};
const option = (id,label,detail,effect,cost=0) => ({id,label,detail,effect,cost});

function authored(s, active) {
  const branch=active.choices[0]?.id;
  const house=ruler(s)?.name || 'The household';
  const cedar=s.rivals.find(r=>r.id==='cedar')?.name || 'House Cedar';
  if(active.id==='rebuilding') {
    if(active.stage===1)return {
      title:TITLES.rebuilding,
      text:'A flooded village on your lands asks for help rebuilding its common hall. The work will take two years; your choice will shape what grows around it.',
      choices:[
        option('fund','Pay the village builders','20 gold; +1 craft tradition. A funded hall may later support a market or public commons.',s=>tradition(s,'craft'),20),
        option('volunteers','Organise willing neighbours','Free; +1 care tradition; +6 ruler stress. The villagers will later ask how to recognise their work.',s=>{tradition(s,'care');const p=ruler(s);if(p&&eligible(s).includes(p))p.stress=clamp(p.stress+6);})
      ]
    };
    if(branch==='fund')return {
      title:'A hall with open doors',
      text:'The builders have finished the hall your household funded. Merchants want stalls outside; villagers ask for a place everyone can use. The original investment is remembered even if the banner has passed to a successor.',
      choices:[
        option('market','Welcome the market stalls','Receive 40 gold; +1 craft tradition. A one-time charter payment, not a town building.',s=>{s.gold+=40;tradition(s,'craft');}),
        option('commons','Keep the hall for everyone','Free; +2 care tradition; −10 stress for each loyal household member.',s=>{tradition(s,'care',2);ease(s,10);})
      ]
    };
    return {
      title:'Built by many hands',
      text:`The volunteer hall stands complete. Its builders bring ${house} a petition: grant their workshop a charter, or honour the neighbours who gave their time.`,
      choices:[
        option('charter','Charter the village workshop','Receive 18 gold; +1 craft tradition. A one-time workshop contribution.',s=>{s.gold+=18;tradition(s,'craft');}),
        option('celebrate','Honour every helping hand','Free; +1 care tradition; −12 stress for each loyal household member.',s=>{tradition(s,'care');ease(s,12);})
      ]
    };
  }
  if(active.id==='scholars') {
    if(active.stage===1)return {
      title:TITLES.scholars,
      text:'Travelling scholars offer to stay and teach the household. Their lessons could outlive the current ruler. You may host them for two years, or ask them to leave copies of their books.',
      choices:[
        option('host','Make room for the scholars','15 gold; +1 care tradition. Decide the future of their teaching circle in two years.',s=>tradition(s,'care'),15),
        option('copy','Copy what the travellers know','Free; +1 craft tradition. In two years, decide how to use the collected writings.',s=>tradition(s,'craft'))
      ]
    };
    if(branch==='host')return {
      title:'A circle of young learners',
      text:'The scholars’ teaching circle has become a gathering place for a new generation. They offer to leave a school tradition with your household, or seek patrons who will pay for their work.',
      choices:[
        option('school','Keep teaching in the household','Free; +2 care tradition; −8 stress for each loyal household member.',s=>{tradition(s,'care',2);ease(s,8);}),
        option('patronage','Introduce the scholars to patrons','Receive 24 gold; +1 craft tradition.',s=>{s.gold+=24;tradition(s,'craft');})
      ]
    };
    return {
      title:'Pages worth preserving',
      text:'The copied writings are ready. You can establish a household archive or exchange copies with neighbouring courts. The books belong to the dynasty, whoever now rules it.',
      choices:[
        option('archive','Preserve a household archive','Free; +2 craft tradition; −6 stress for each loyal household member.',s=>{tradition(s,'craft',2);ease(s,6);}),
        option('exchange','Exchange the writings abroad','Receive 12 gold; +8 relations with every rival house.',s=>{s.gold+=12;relations(s,8);})
      ]
    };
  }
  if(active.stage===1)return {
    title:TITLES.border,
    text:`Old boundary stones have been uncovered between your lands and ${cedar}. Farmers want a settlement before another generation inherits the argument.`,
    choices:[
      option('negotiate','Commission a joint survey','10 gold; +5 relations with House Cedar. Review the survey in two years.',s=>relations(s,5,'cedar'),10),
      option('fortify','Send wardens to mark the boundary','Free; +1 valor tradition; −5 relations with House Cedar. Hear the wardens’ report in two years.',s=>{tradition(s,'valor');relations(s,-5,'cedar');})
    ]
  };
  if(branch==='negotiate')return {
    title:'A boundary both houses can read',
    text:`The joint survey offers a clear border. ${cedar} proposes a public accord. Your collectors instead suggest charging for use of the disputed crossing. Neither choice transfers a town.`,
    choices:[
      option('accord','Sign the farmers’ accord','Free; +12 relations with House Cedar; +1 care tradition. Relations improve; this does not create a truce.',s=>{relations(s,12,'cedar');tradition(s,'care');}),
      option('toll','Collect the crossing dues','Receive 25 gold; −8 relations with House Cedar. A one-time payment.',s=>{s.gold+=25;relations(s,-8,'cedar');})
    ]
  };
  return {
    title:'The wardens come home',
    text:'Your wardens have held the disputed boundary for two years. They can collect a final levy, or leave the stones as they found them and ease the tension. Neither choice transfers a town.',
    choices:[
      option('levy','Accept the wardens’ levy','Receive 20 gold; +1 valor tradition.',s=>{s.gold+=20;tradition(s,'valor');}),
      option('withdraw','Bring the wardens home peacefully','Free; +8 relations with House Cedar; −10 stress for each loyal household member. This does not create a truce.',s=>{relations(s,8,'cedar');ease(s,10);})
    ]
  };
}

const invalid = () => {throw new Error('Saved story arcs are invalid.');};
const object = x => x && typeof x==='object' && !Array.isArray(x);
const year = (n,max) => Number.isInteger(n)&&n>=1&&n<=max;
function validateChoices(id, choices, count, started, now) {
  if(!Array.isArray(choices)||choices.length!==count)invalid();
  const clean=[];
  for(let i=0;i<count;i++) {
    const c=choices[i];
    const allowed=i===0?FIRST_IDS[id]:SECOND_IDS[id][clean[0].id];
    if(!object(c)||!allowed.includes(c.id)||!year(c.year,now)||c.year<(i===0?started:clean[0].year+2))invalid();
    clean.push({id:c.id,year:c.year});
  }
  return clean;
}

// Absent data is an older campaign, not an invitation to grant past rewards.
export function normalizeStories(s) {
  if(s.stories===undefined) {
    s.stories={version:1,active:null,completed:[],lastAppliedYear:s.year,nextStart:s.year+1};
    return s.stories;
  }
  const raw=s.stories;
  if(!object(raw)||raw.version!==1||!Array.isArray(raw.completed)||raw.completed.length>ARC_IDS.length||!year(raw.lastAppliedYear,s.year)||!year(raw.nextStart,s.year+2))invalid();
  const completed=raw.completed.map((entry,i)=>{
    if(!object(entry)||entry.id!==ARC_IDS[i]||!year(entry.started,s.year)||!year(entry.year,s.year))invalid();
    const choices=validateChoices(entry.id,entry.choices,2,entry.started,s.year);
    if(entry.year!==choices[1].year)invalid();
    if(i>0&&entry.started<raw.completed[i-1].year+2)invalid();
    const first=authored(s,{id:entry.id,stage:1,choices:[]});
    const last=authored(s,{id:entry.id,stage:2,choices:[choices[0]]});
    const firstLabel=first.choices.find(c=>c.id===choices[0].id).label;
    const lastLabel=last.choices.find(c=>c.id===choices[1].id).label;
    return {id:entry.id,title:TITLES[entry.id],started:entry.started,year:entry.year,choices,summary:`${firstLabel}. ${lastLabel}.`};
  });
  let active=null;
  if(raw.active!==null) {
    const a=raw.active;
    if(!object(a)||completed.length>=ARC_IDS.length||typeof a.id!=='string'||a.id!==ARC_IDS[completed.length]||![1,2].includes(a.stage)||!year(a.started,s.year)||!year(a.due,s.year+2))invalid();
    const choices=validateChoices(a.id,a.choices,a.stage-1,a.started,s.year);
    if(a.due!==(a.stage===1?a.started:choices[0].year+2)||completed.length&&a.started<completed.at(-1).year+2)invalid();
    if(raw.nextStart!==a.started)invalid();
    active={id:a.id,stage:a.stage,started:a.started,due:a.due,choices};
  } else if(completed.length&&raw.nextStart!==completed.at(-1).year+2)invalid();
  s.stories={version:1,active,completed,lastAppliedYear:raw.lastAppliedYear,nextStart:raw.nextStart};
  return s.stories;
}
export function ensureStories(s) {return normalizeStories(s);}

export function yearStories(s) {
  if(!canPlay(s))return false;
  const state=ensureStories(s);
  if(state.lastAppliedYear>=s.year)return false;
  state.lastAppliedYear=s.year;
  if(!state.active&&state.completed.length<ARC_IDS.length&&s.year>=state.nextStart) {
    const id=ARC_IDS[state.completed.length];
    state.nextStart=s.year;
    state.active={id,stage:1,started:s.year,due:s.year,choices:[]};
    note(s,`A story begins: ${TITLES[id]}. The decision can wait while you tend to the realm.`,'story');
    return true;
  }
  if(state.active?.stage===2&&state.active.due===s.year) {
    note(s,`A story returns: ${authored(s,state.active).title}. Your earlier choice is ready for a follow-up.`,'story');
    return true;
  }
  return false;
}

export function storyView(s) {
  const active=s.stories?.active;
  if(!active)return null;
  const content=authored(s,active),ready=s.year>=active.due;
  const first=authored(s,{id:active.id,stage:1,choices:[]});
  return {
    id:active.id,title:ready?content.title:TITLES[active.id],
    text:ready?content.text:({rebuilding:'The village is rebuilding. The household’s promise is being carried out; a report will arrive when the work is ready.',scholars:'The scholars’ lessons and writings are taking root. The household will hear what they have made possible when their work is ready.',border:'The boundary settlement is still taking shape. Your envoys and wardens will bring their report when their work is ready.'}[active.id]),
    stage:active.stage,stages:2,due:active.due,ready,
    waitingText:ready?'This decision can wait. You may still end the year.':`The story continues in Year ${active.due}. You may still end the year.`,
    history:active.choices.map(c=>({id:c.id,year:c.year,label:first.choices.find(x=>x.id===c.id)?.label||c.id})),
    choices:(ready?content.choices:[]).map(({id,label,detail,cost})=>{
      const allowed=canPlay(s)&&ready&&s.gold>=cost;
      const reason=!canPlay(s)?'Continue or start a new campaign.':!ready?`Returns in Year ${active.due}.`:s.gold<cost?`Requires ${cost} gold.`:'';
      return {id,label,detail,cost,allowed,reason};
    })
  };
}

export function resolveStory(s,choiceId) {
  // Read/validate before any mutation, including normalisation, so invalid orders
  // leave the campaign byte-for-byte unchanged.
  if(!canPlay(s)||!s.stories?.active)return false;
  const view=storyView(s),selected=view.choices.find(c=>c.id===choiceId);
  if(!selected?.allowed)return false;
  const state=ensureStories(s),active=state.active,content=authored(s,active);
  const choice=content.choices.find(c=>c.id===choiceId);
  s.gold-=choice.cost;choice.effect(s);
  active.choices.push({id:choice.id,year:s.year});
  note(s,`${content.title}: ${choice.label}. ${choice.detail}`,'story');
  if(active.stage===1) {
    active.stage=2;active.due=s.year+2;
  } else {
    const first=authored(s,{id:active.id,stage:1,choices:[]});
    const firstLabel=first.choices.find(c=>c.id===active.choices[0].id).label;
    state.completed.push({id:active.id,title:TITLES[active.id],started:active.started,year:s.year,choices:active.choices.map(c=>({...c})),summary:`${firstLabel}. ${choice.label}.`});
    state.active=null;state.nextStart=s.year+2;
    note(s,`Story completed: ${TITLES[active.id]}. Its choices remain in the dynasty’s chronicle.`,'milestone');
  }
  checkObjective(s);
  return true;
}

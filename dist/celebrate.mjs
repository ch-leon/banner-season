// Short flourishes drawn above everything. They never take a tap, never hold up play,
// and the layer is empty and out of the page's way whenever nothing is moving.
const TONES={
  jade:['#2f7d64','#5fbb9c','#e6c88e','#fbf3d5'],
  gold:['#f0c24b','#e0a52c','#fdf3d3','#d9803f'],
  festive:['#c9503c','#f0c24b','#5fbb9c','#fbf3d5','#e58f7b','#3f86a8']
};
const SEASONS=[['#f2b8c0','#f7d3d6','#e998a8'],['#7fae54','#a9c46c','#5d9150'],['#cf5a35','#e39a3d','#a93f2f'],['#ffffff','#e4eef2','#cddde6']];
const still=()=>document.body.classList.contains('reduce-motion');
let layer=null,canvas=null,ink=null,bits=[],handle=0,last=0,ribbons=0,hold=0;

function raise(){
  if(!layer){
    layer=document.createElement('div');layer.className='celebration';layer.setAttribute('aria-hidden','true');
    canvas=document.createElement('canvas');layer.append(canvas);ink=canvas.getContext('2d');document.body.append(layer);
    if(layer.showPopover)layer.popover='manual';
  }
  // Reopening puts the layer above any dialog that arrived after it.
  if(layer.popover){if(layer.matches(':popover-open'))layer.hidePopover();layer.showPopover();}
  layer.classList.add('is-on');
}
function rest(){
  if(bits.length||ribbons||!layer)return;
  if(handle)cancelAnimationFrame(handle);handle=0;canvas.width=canvas.height=0;layer.classList.remove('is-on');
  if(layer.popover&&layer.matches(':popover-open'))layer.hidePopover();
}
function fit(){
  const ratio=Math.min(2,devicePixelRatio||1),w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ink.setTransform(ratio,0,0,ratio,0,0);
}
function run(){if(!handle){last=performance.now();handle=requestAnimationFrame(frame);}}
function frame(now){
  handle=0;const dt=Math.min(.05,(now-last)/1000);last=now;fit();ink.clearRect(0,0,innerWidth,innerHeight);
  bits=bits.filter(b=>{
    b.age+=dt;if(b.age<0)return true;if(b.age>=b.life||b.y>innerHeight+30)return false;
    const drag=Math.exp(-b.drag*dt);b.vx*=drag;b.vy=b.vy*drag+b.fall*dt;b.x+=b.vx*dt+Math.sin(b.age*b.sway+b.turn)*b.swing*dt;b.y+=b.vy*dt;
    const spin=b.turn+b.age*b.spin;
    ink.save();ink.globalAlpha=Math.min(1,(b.life-b.age)/.4)*b.alpha;ink.fillStyle=b.color;ink.translate(b.x,b.y);ink.rotate(spin);ink.scale(1,Math.max(.15,Math.abs(Math.cos(spin*1.7))));
    ink.beginPath();if(b.leaf)ink.ellipse(0,0,b.size,b.size*.55,0,0,7);else ink.rect(-b.size/2,-b.size/2,b.size,b.size);ink.fill();ink.restore();
    return true;
  });
  if(bits.length)handle=requestAnimationFrame(frame);else rest();
}
const pick=list=>list[Math.floor(Math.random()*list.length)];

/** Confetti from a point on the screen. */
export function burst({x=innerWidth/2,y=innerHeight*.4,count=36,tone='jade',power=1,delay=0}={}){
  if(still()||document.hidden)return;
  raise();
  for(let i=0;i<count&&bits.length<240;i++){
    const angle=-Math.PI/2+(Math.random()-.5)*2.6,speed=(170+Math.random()*330)*power;
    bits.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,fall:620,drag:1.5,age:-delay,life:1.1+Math.random()*.7,size:5+Math.random()*6,color:pick(TONES[tone]),turn:Math.random()*7,spin:(Math.random()-.5)*14,sway:0,swing:0,alpha:1});
  }
  run();
}
/** Blossom, leaves, maple or snow, one for each year in turn. */
export function drift(year=1){
  if(still()||document.hidden)return;
  raise();const colors=SEASONS[(year-1)%SEASONS.length];
  for(let i=0;i<26;i++)bits.push({leaf:true,x:Math.random()*innerWidth*1.1-innerWidth*.15,y:-20,vx:18+Math.random()*30,vy:innerHeight*(.26+Math.random()*.2),fall:0,drag:0,age:-Math.random()*1.3,life:2+Math.random()*1.2,size:4+Math.random()*4,color:pick(colors),turn:Math.random()*7,spin:(Math.random()-.5)*4,sway:2+Math.random()*2,swing:50,alpha:.85});
  run();
}
/** The campaign is won. */
export function fireworks(){
  for(let i=0;i<6;i++)burst({x:innerWidth*(.2+.6*((i*.382)%1)),y:innerHeight*(.24+.1*(i%3)),count:34,tone:'festive',power:1.1,delay:i*.42});
}
/** A line across the upper screen that leaves on its own. */
export function ribbon(text,{tone='jade'}={}){
  hush();raise();const el=document.createElement('p');el.className='celebration-ribbon';el.dataset.tone=tone;el.textContent=text;layer.append(el);
  ribbons=1;
  // Count from the first frame that shows it, so a busy phone cannot miss it.
  requestAnimationFrame(()=>{if(el.isConnected)hold=setTimeout(hush,2000);});
}
/** Clear the ribbon early, when a scene is about to say the same thing. */
export function hush(){clearTimeout(hold);layer?.querySelectorAll('.celebration-ribbon').forEach(el=>el.remove());ribbons=0;rest();}
/** Float what was gained or spent beside the gold count the player can see. */
export function goldChange(amount){
  const target=[...document.querySelectorAll('#town-gold,#gold')].find(el=>el.checkVisibility?.()??el.getClientRects().length);
  const whole=Math.trunc(amount);if(!whole||!target)return;
  target.parentElement.querySelector('.gold-change')?.remove();
  const el=document.createElement('span');el.className='gold-change';el.setAttribute('aria-hidden','true');el.dataset.kind=whole>0?'gain':'cost';el.textContent=whole>0?`+${whole}`:`−${-whole}`;
  target.parentElement.append(el);setTimeout(()=>el.remove(),1600);
  if(!still())target.animate?.([{scale:1},{scale:1.28},{scale:1}],{duration:320,easing:'ease-out'});
}
export const celebrationDiagnostics=()=>({bits:bits.length,ribbon:layer?.querySelector('.celebration-ribbon')?.textContent||null,running:Boolean(handle),open:Boolean(layer?.classList.contains('is-on'))});

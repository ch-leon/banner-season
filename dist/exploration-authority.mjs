// Capability is scoped to one engine-owned action, never accepted from UI flags.
const turns=new WeakSet();
export const isExplorationTurn=s=>turns.has(s);
export function withExplorationTurn(s,fn){
  const nested=turns.has(s);turns.add(s);
  try{return fn();}finally{if(!nested)turns.delete(s);}
}

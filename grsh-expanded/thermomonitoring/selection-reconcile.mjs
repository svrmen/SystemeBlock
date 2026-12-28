// R9 selection reconciliation after an actual same-board geometry change.
// A selected terminal means before/after this actual device. Its physical face may change
// on rotation or supply reversal. No heuristic remapping of deleted devices, buses, or joints.
import {normalizeSelection} from './solver.mjs';
const a=v=>Array.isArray(v)?v:[],s=v=>v==null?'':String(v);
const groupKey=p=>JSON.stringify([s(p.groupId||p.id),s(p.columnId),s(p.deviceId),s(p.side),s(p.category),p.scenarioOnly===true]);
const semanticKey=p=>!p.scenarioOnly&&s(p.deviceId)&&['before','after'].includes(p.category)?JSON.stringify([s(p.deviceId),p.category]):'';
function index(g){
 const byId=new Map(),groups=new Map(),semantic=new Map();
 for(const p of a(g?.locations)){
  if(!p||p.id==null)continue;const id=s(p.id);if(byId.has(id)){byId.set(id,null);continue}byId.set(id,p);
  const k=groupKey(p);let group=groups.get(k);if(!group){group={key:k,rep:p,ids:[]};groups.set(k,group);const sem=semanticKey(p);if(sem){const list=semantic.get(sem)||[];list.push(group);semantic.set(sem,list)}}group.ids.push(id);
 }
 return {byId,groups,semantic};
}
export function reconcileThermalSelection(previousGeometry,nextGeometry,selectedIds=[]){
 if(!previousGeometry)return normalizeSelection(nextGeometry,selectedIds);
 const old=index(previousGeometry),next=index(nextGeometry);
 const chosen=normalizeSelection(previousGeometry,selectedIds),out=new Set();
 const oldGroups=new Set([...chosen].map(id=>old.byId.get(s(id))).filter(Boolean).map(groupKey));
 for(const k of oldGroups){
  const group=old.groups.get(k);if(!group)continue;
  const sem=semanticKey(group.rep),was=sem?old.semantic.get(sem):null,now=sem?next.semantic.get(sem):null;
  if(was?.length===1&&now?.length===1&&was[0].key===k){
   // A unique same-device semantic terminal is safe to follow across orientation/column changes.
   // The solver subsequently expands every phase and parallel member of the new physical group.
   for(const id of now[0].ids)if(next.byId.get(id))out.add(id);
   continue;
  }
  // For ambient, intercolumn, busway, ambiguous terminal sites and all other groups,
  // keep only the exact existing point identity with unchanged source group/category.
  for(const id of group.ids){const b=next.byId.get(id);if(b&&groupKey(b)===k)out.add(id)}
 }
 // Explicit selections already created against the new geometry may not have existed before.
 // Preserve only exact valid new IDs. IDs from removed old groups never get a guessed counterpart.
 const raw=typeof selectedIds==='string'?[selectedIds]:Array.from(selectedIds||[]);for(const id of raw.map(s))if(!old.byId.has(id)&&next.byId.get(id))out.add(id);
 return normalizeSelection(nextGeometry,out);
}

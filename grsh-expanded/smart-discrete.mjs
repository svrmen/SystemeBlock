// Discrete signal geometry only: the network is the sole source of I/O
// allocation. A graphical landing or conductor order is never a terminal ID.
const isDry=port=>port==='di'||port==='do';
const key=(id,port)=>JSON.stringify([id,port]);

export function discreteIndex(network){
 const sources=new Map(),assignments=new Map();
 for(const n of network?.nodes??[]){
  if(n.kind==='device'||n.kind==='km')sources.set(n.id,n.deviceId||n.cardId);
 }
 for(const e of network?.links??[]){
  if(!isDry(e.kind))continue;
  const source=e.deviceId||sources.get(e.from)||sources.get(e.to);
  if(!source)continue;
  const k=key(source,e.kind);
  if(!assignments.has(k))assignments.set(k,[]);
  assignments.get(k).push(e);
 }
 return (id,row)=>{
  const coll=assignments.get(key(id,row.port));
  if(!coll)return [null];
  // A grouped indication (e.g. basket) may straddle a module boundary.
  // Never infer its destination from neighbouring wires on the drawing.
  // Two OF/SD contacts may share one reference, as can OPEN and
  // CLOSE their relay type. Identity is the signal, never its article.
  const matches=coll.filter(e=>e.contact===row.name);
  if(matches.length)return matches;
  const sameRef=row.ref?coll.filter(e=>!e.contact&&e.contactRef===row.ref):[];
  if(sameRef.length===1)return sameRef;
  const open=coll.filter(e=>e.open&&!e.contact&&e.via===row.via);
  return open.length===1?open:[null];
 };
}

export function assignmentText(e,network){
 if(!e||!isDry(e.kind))return '';
 const n=network?.nodes?.find(z=>z.id===(e.kind==='di'?e.to:e.from)&&z.kind==='io');
 if(e.open||!n)return 'Канал не назначен';
 const from=e.channelFrom,to=e.channelTo,valid=Number.isInteger(from)&&from>0&&Number.isInteger(to)&&to>=from;
 const channel=valid?e.kind.toUpperCase()+' '+from+(to===from?'':'–'+to):'канал не назначен';
 const card=[e.ioIndex?'№'+e.ioIndex:'',e.ioRef].filter(Boolean).join(' ');
 return [e.projectedOnly?'Резерв ТУ':'',n.label,card,channel,!e.ioCardId?'без места на рейке':''].filter(Boolean).join(' · ');
}

export function sliceName(plan,kind){
 const prefix=kind==='di'?'SM21':'SM31';
 const modules=plan.ioSelection?.rows?.filter(r=>r.ref?.startsWith(prefix));
 if(modules?.length)return modules.map(r=>(r.qty>1?r.qty+'× ':'')+r.ref).join(' + ');
 return plan[kind+'16']?'Оценка: '+plan[kind+'16']+' × '+kind.toUpperCase()+'16':'Модули не нужны';
}

// Outer conductor first. At the source, the furthest contact from the aisle
// makes the widest detour. The next row joins INSIDE the previous bundle.
// At the lower turn the innermost track turns first, landing at the far end
// of the bank. Opposite rank at either end would create an n-by-n grid.
export function routeDiscrete(list,{input,left,right,box,yFree,edgeSpace,bindingSpace}){
 if(!list.length)return [];
 const items=list.slice().sort((a,b)=>a.rowY-b.rowY||b.startX-a.startX);
 const n=items.length;
 const step=Math.min(5.5,Math.max(1,edgeSpace-24)/Math.max(1,n-1));
 const wrist=Math.min(5.5,(box.y-10-yFree)/Math.max(1,n-1));
 const ledge=box.w-24-bindingSpace;
 const pitch=Math.min(17,ledge/Math.max(1,n-1));
 const inset=(ledge-pitch*(n-1))/2+12;
 return items.map((item,i)=>{
  const track=input?left+24+i*step:right-24-i*step;
  const landing=input?box.x+inset+i*pitch:box.x+box.w-inset-i*pitch;
  const turn=box.y-10-i*wrist;
  const points=[[item.startX,item.startY],[item.startX,item.turnY],[track,item.turnY],[track,turn],[landing,turn],[landing,box.y]];
  return {item,points,bundle:{index:i,count:n,track,turn,landing,step,wrist}};
 });
}

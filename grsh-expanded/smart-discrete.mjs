// Discrete signal geometry only: the network is the sole source of I/O
// allocation. A graphical landing or conductor order is never a terminal ID.
const isDry=port=>port==='di'||port==='do';
const key=(id,port)=>JSON.stringify([id,port]);

// One graphic line may carry both commands. The network, schedule and
// register always retain the independent channels and relay assignments.
export function motorCommandGroups(links=[]){
 const pairs=new Map(),drawing=new Map();
 for(const e of links){
  if(e.kind!=='do'||e.open||e.projectedOnly||!e.deviceId||(!e.ioCardId&&!(e.ioRef&&e.from&&Number.isInteger(e.ioIndex)))||e.qty!==1||
     !Number.isInteger(e.channelFrom)||e.channelFrom<1||e.channelFrom!==e.channelTo||
     !['Команда ВКЛ CCB','Команда ОТКЛ CCB'].includes(e.contact))continue;
  const k=JSON.stringify([e.deviceId,e.from,e.to,e.ioCardId,e.stationIndex,e.ioIndex,e.status,e.proposed]);
  if(!pairs.has(k))pairs.set(k,[]);
  pairs.get(k).push(e);
 }
 for(const pair of pairs.values()){
  const [a,b]=pair;
  if(pair.length!==2||a.contact===b.contact||Math.abs(a.channelFrom-b.channelFrom)!==1)continue;
  drawing.set(a.id,{...a,qty:2,contact:'ВКЛ/ОТКЛ · 2 DO',via:'ВКЛ и ОТКЛ через промежуточные реле K',
   channelFrom:Math.min(a.channelFrom,b.channelFrom),channelTo:Math.max(a.channelTo,b.channelTo),
   linkIds:[a.id,b.id]});
  drawing.set(b.id,null);
 }
 return drawing;
}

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

// Fan the auxiliary contacts into the actual input slices. Terminal numbers
// remain in the register, independently of the graphic order at each slice.
export function localInputs(list,{cards,main}){
 const items=list.slice().sort((a,b)=>a.rowY-b.rowY||b.startX-a.startX);
 const targets=items.map(r=>cards.find(c=>c.id===r.edge?.ioCardId&&c.physical&&c.kind==='planned')?.bbox);
 if(!items.length||targets.some(b=>!b||b.y!==targets[0].y))return null;
 const n=items.length,free=targets[0].y-Math.max(...items.map(r=>r.rowBottom))-38;
 const step=Math.min(5.5,(Math.min(...items.map(r=>r.startX))-main-36)/Math.max(1,n-1));
 const wrist=Math.min(5.5,free/Math.max(1,n-1));
 if(free<=0||step<2||wrist<2)return null;
 const firstX=Math.min(...targets.map(b=>b.x));
 const start=targets.findIndex(t=>t.x>firstX);
 const split=start<0?-1:targets.findIndex((t,i)=>i>start&&t.x<targets[start].x);
 const bank=items.slice(start,split);
 const rightmost=Math.max(...items.filter(r=>r.rowY>=items[start]?.rowY).map(r=>r.startX+72));
 const separate=split>start&&bank.every(r=>r.rowY===items[start].rowY)&&
  rightmost+step*bank.length<main+560;
 const turns=bank.map(r=>r.turnY).reverse();
 return items.map((item,i)=>{
  const b=targets[i],group=targets.filter(t=>t===b),rank=targets.slice(0,i).filter(t=>t===b).length;
  const right=separate&&i>=start&&i<split;
  const k=right?split-1-i:i-(separate&&i>=split?bank.length:0);
  const track=right?rightmost+(i-start)*step:main+20+k*step,turn=b.y-32-k*wrist,landing=b.x+b.w*(rank+1)/(group.length+1);
  const y=right?turns[i-start]:item.turnY;
  return {item,points:[[item.startX,item.startY],[item.startX,y],[track,y],[track,turn],[landing,turn],[landing,b.y]],
   bundle:{index:i,count:n,landing,track,turn,step,wrist,direct:true}};
 });
}
// When a whole bank cannot be fanned together (e.g. an island above the
// contacts or several rails), route each branch to its own physical slice.
// Only the missing branches get open ends. Never create an IO alias here.
export function sliceRoutes(list,{cards,main,width,input}){
 const placed=new Map(cards.filter(c=>c.kind==='planned'&&c.physical).map(c=>[c.id,c.bbox]));
 const groups=new Map();
 const items=list.slice().sort((a,b)=>a.rowY-b.rowY||b.startX-a.startX);
 for(const r of items){
  const id=r.edge?.ioCardId;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(r);
 }
 const n=items.length;
 const free=Math.min(...cards.filter(c=>c.physical).map(({bbox:b})=>input?b.x-main:main+width-b.x-b.w));
 const pitch=Math.max(0,Math.min(5.5,(free-20)/Math.max(1,n-1)));
 return items.map((item,index)=>{
  const e=item.edge,b=placed.get(e?.ioCardId),points=[[item.startX,item.startY],[item.startX,item.turnY]];
  const bundle={index,count:n};
  if(!b||e.open)return {item,points,bundle,unplaced:true};
  const group=groups.get(e.ioCardId),rank=group.indexOf(item);
  const direction=item.turnY<b.y+b.h/2?1:-1;
  const edge=direction===1?b.y:b.y+b.h;
  const track=input?main+10+index*pitch:main+width-10-index*pitch;
  const offset=(rank+1)/(group.length+1);
  const landing=b.x+b.w*(input?offset:1-offset);
  const turn=edge-direction*(5+offset*12);
  points.push([track,item.turnY],[track,turn],[landing,turn],[landing,edge]);
  return {item,points,bundle:{...bundle,track,turn,landing,direct:true}};
 });
}
export function localOutputs(list,{cards,main,width,obstacles,existing}){
 if(!list.length||list.some(r=>!r.edge?.ioCardId||r.edge.open))return null;
 const slice=cards.find(c=>c.id===list[0].edge.ioCardId&&c.physical&&c.kind==='planned');
 if(!slice||!list.every(r=>r.edge.ioCardId===slice.id))return null;
 const dest=slice.bbox,n=list.length,pitch=Math.min(6,(dest.w-4)/Math.max(1,n-1));
 if(pitch<1||list.some(r=>r.turnY>=dest.y-12))return null;
 const groups=new Map();
 for(const r of list){
  if(!groups.has(r.rowY))groups.set(r.rowY,[]);
  groups.get(r.rowY).push(r);
 }
 const rows=[...groups].sort(([a],[b])=>a-b).map(([,row])=>row);
 const spans=points=>points.slice(1).map(([x,y],i)=>{
  const [u,v]=points[i];
  return {x:Math.min(x,u),y:Math.min(y,v),w:Math.abs(u-x),h:Math.abs(v-y)};
 });
 const fixed=existing.flatMap(w=>spans(w.points));
 const touches=(s,b,gap)=>s.x<b.x+b.w+gap&&s.x+s.w>b.x-gap&&s.y<b.y+b.h+gap&&s.y+s.h>b.y-gap;
 const left=dest.x+(dest.w-pitch*(n-1))/2;
 for(const side of [1,-1]){
  const items=rows.flatMap(row=>{
   const turns=row.map(r=>r.turnY).sort((a,b)=>a-b);
   return row.slice().sort((a,b)=>side*(a.startX-b.startX)).map((item,i)=>({item,y:turns[i]}));
  });
  const make=(offset=null)=>{
   const result=[],occupied=fixed.slice();
   for(const [i,{item,y}] of items.entries()){
    const landing=left+pitch*(side===1?i:n-1-i),x=item.startX;
    const points=[[x,item.startY],[x,y]];
    if(offset!==null){
     const track=main+(side===1?0:width)+side*(offset+i*8),turn=dest.y-(side===1?20:3)-i*4;
     if(turn<=y||Math.min(side*x,side*landing)-side*track<5)return null;
     points.push([track,y],[track,turn],[landing,turn]);
    }else if(x!==landing)points.push([landing,y]);
    else points.pop();
    points.push([landing,dest.y]);
    const segments=spans(points);
    for(const s of segments){
     if(obstacles.some(b=>touches(s,b,0))||occupied.some(b=>touches(s,b,.5)))return null;
    }
    occupied.push(...segments);
    result.push({item,points,bundle:{index:i,count:n,landing,direct:true}});
   }
   return result;
  };
  if(rows.length===1){const direct=make();if(direct)return direct;}
  for(const inset of [180,172,160,140,132,124,105,66,48,30,12]){
   const group=make(inset);
   if(group)return group;
  }
 }
 return null;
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

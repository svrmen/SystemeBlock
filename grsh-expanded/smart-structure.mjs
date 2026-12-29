import {cadPath,markCrossings} from './smart-cad-paths.mjs';
import {clearWireCrossings} from './smart-network-drawing.mjs';
import {drawing} from './drawing.mjs';
import {assignmentText,motorCommandGroups} from './smart-discrete.mjs';
import {confirmedMeterLink,drawMeter,meterNote} from './smart-pm-drawing.mjs';
import {drawHardware} from './smart-hardware-art.mjs';

const ink={ulp:'SMART_ULP',rtu:'SMART_RTU',tcp:'SMART_TCP',ethernet:'SMART_TCP',
 ethercat:'SMART_ECAT',di:'SMART_DI',do:'SMART_DO',zigbee:'SMART_RF',avr:'SMART_CONTROL',
 control:'SMART_CONTROL',request:'SMART_AVR'};
const railKinds=new Set(['ifm','io','di','do','bank','channel','relay']);
const middleKinds=new Set(['gateway','extra','gate400','smart','avr','pm']);
const captions={device:'Аппарат',ifm:'Интерфейс CCB / ULP',gateway:'Modbus RTU → TCP',io:'Станция EtherCAT',
 plc:'Управление и сбор данных',scada:'Верхний уровень',hmi:'Операторский экран',switch:'Коммутатор Ethernet',avr:'Локальный АВР'};
const top={'scada':0,'hmi':0,'plc':1,'avr':1,'switch':2};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const xc=b=>b.x+b.w/2;
const round=n=>Math.round(n*100)/100;
const between=(a,b,c)=>b>Math.min(a,c)&&b<Math.max(a,c);
const crosses=(a,b,box,pad=0)=>Math.max(a.x,b.x)>box.x-pad&&Math.min(a.x,b.x)<box.x+box.w+pad&&
 Math.max(a.y,b.y)>box.y-pad&&Math.min(a.y,b.y)<box.y+box.h+pad;
const clean=points=>{
 const p=[];
 for(const point of points){
  const a=p.at(-2),b=p.at(-1);
  if(b&&b.x===point.x&&b.y===point.y)continue;
  if(a&&((a.x===b.x&&b.x===point.x)||(a.y===b.y&&b.y===point.y)))p.pop();
  p.push(point);
 }
 return p;
};

// Intersecting spans share one set of lanes, including separate CCB groups
// feeding a common IFM host. Disjoint spans can reuse the same ordinate.
// Sort by the LOWER end in the direction of travel: the short inside run
// then turns before the long outside run, without crossing it at the inlet.
function bundles(items){
 const groups=[];
 for(const r of items.sort((a,b)=>a.l-b.l||a.r-b.r)){
  const prev=groups.at(-1);
  if(!prev||r.l>prev.r+5)groups.push({r:r.r,group:[r]});
  else {prev.r=Math.max(prev.r,r.r);prev.group.push(r);}
 }
 return groups.map(z=>z.group.sort((a,b)=>a.dir-b.dir||a.dir*(a.lower-b.lower)||a.order-b.order));
}
function span(path){
 const {u,v}=path,lower=u.y>v.y?u:v,other=u===lower?v:u;
 return {path,l:Math.min(u.x,v.x),r:Math.max(u.x,v.x),dir:other.x>=lower.x?1:-1,lower:lower.x,order:path.order};
}
const elbow=(u,v,y)=>[u,{x:u.x,y},{x:v.x,y},v];

// Contacts are logical entrances, not a count or designation of physical
// sockets. Their order follows the counterpart, never the order of graph links.
function anchors(paths,boxes){
 const sides=new Map(),cordLeft=new Set();
 // Separate a local breaker cord from discrete I/O. If the rack is on
 // the right, leave on the left with ULP and reserve the right for the fan.
 for(const {a,b,e} of paths){
  if(!b||!['di','do'].includes(e.kind))continue;
  const d=e.kind==='di'?a:b,io=e.kind==='di'?b:a;
  if(d.node.kind==='device'&&io.node.kind==='io'&&xc(io)>xc(d))cordLeft.add(d.node.id);
 }
 function reserve(path,key,here,other,side){
  const group=here.node.id+':'+side;
  if(!sides.has(group))sides.set(group,[]);
  sides.get(group).push({path,key,here,side,there:other?xc(other):xc(here)});
 }
 for(const p of paths){
  const {a,b,e}=p;
  if(e.kind==='zigbee')continue;
  if(e.kind==='ulp'&&b&&b.y<a.y){
   const left=xc(a)===xc(b)&&cordLeft.has(a.node.id),fraction=left?.16:.84;
   if(left)cordLeft.add(b.node.id);else cordLeft.delete(a.node.id);
   p.u={x:round(a.x+a.w*fraction),y:a.y};p.v={x:round(b.x+b.w*fraction),y:b.y+b.h};continue;
  }
  // Keep the straight ULP drops intact. Commands from a station beyond
  // another IFM descend in the clear lane under that station and return
  // underneath the breakers, with independent graphic anchors for ON/OFF.
  if(e.kind==='do'&&a.node.kind==='io'&&b?.node.kind==='device'&&a.node.panelId===b.node.panelId&&
     a.y<b.y&&boxes.some(z=>z.y===a.y&&z.node.kind==='ifm'&&between(xc(a),xc(z),xc(b)))&&
     !boxes.some(z=>z.y===b.y&&z.x<xc(a)+a.w/2&&z.x+z.w>xc(a)-a.w/2)){
   p.under=true;reserve(p,'u',a,b,'bottom');reserve(p,'v',b,a,'bottom');continue;
  }
  if(b&&a.y===b.y){
   const goRight=a.x<b.x;
   const u={x:a.x+(goRight?a.w:0),y:a.y+a.h/2},v={x:b.x+(goRight?0:b.w),y:u.y};
   if((e.kind==='rtu'&&a.node.kind==='ifm'&&b.node.kind==='ifm'||e.kind==='ethercat'&&a.node.kind==='io'&&b.node.kind==='io')&&
      !boxes.some(z=>crosses(u,v,z))){p.u=u;p.v=v;p.direct=true;continue;}
   const side=e.kind==='rtu'&&[a,b].some(z=>['gateway','avr'].includes(z.node.kind))?'bottom':'top';
   reserve(p,'u',a,b,side);reserve(p,'v',b,a,side);
  }else{
   const up=!b||b.y<a.y;
   reserve(p,'u',a,b,a.node.kind==='gateway'&&e.kind==='rtu'?'bottom':up?'top':'bottom');
   if(b)reserve(p,'v',b,a,b.node.kind==='gateway'&&e.kind==='rtu'?'bottom':up?'bottom':'top');
  }
 }
 for(const list of sides.values()){
  const {here:b,side}=list[0],y=b.y+(side==='bottom'?b.h:0);
  const hasCord=b.node.kind==='device'&&side==='top'||b.node.kind==='ifm'&&side==='bottom';
  const w=hasCord?b.w*.76:b.w,mid=b.x+w/2+(hasCord&&cordLeft.has(b.node.id)?b.w-w:0);
  const pitch=Math.min(b.node.kind==='switch'?68:46,(w-32)/Math.max(1,list.length-1));
  // With the IFM directly above an incomer, its gateway drop must pass
  // on the open side of the bank instead of cutting that short lead.
  if(b.node.kind==='device'&&list.some(r=>r.path.e.kind==='rtu'&&r.path.a.node.kind==='ifm')){
   for(const r of list)if(r.path.e.kind==='rtu'&&r.path.b?.node.kind==='gateway'){
    const bank=boxes.filter(z=>z.node.kind==='ifm'&&z.node.panelId===b.node.panelId);
    if(bank.length>1&&bank.every(z=>z.x>=b.x))r.there=xc(b)-b.w/2;
   }
  }
  list.sort((a,b)=>{
   if(a.path.under&&b.path.under&&a.key==='u'&&b.key==='u'&&
      Math.sign(a.there-xc(a.here))===Math.sign(b.there-xc(b.here)))
    return b.there-a.there||b.path.order-a.path.order;
   return a.there-b.there||a.path.order-b.path.order;
  });
  for(const [i,{path,key}] of list.entries()){
   path[key]={x:round(mid+(i-(list.length-1)/2)*pitch),y};
   path[key+'Side']=side;
  }
 }
}
export function smartStructureDrawing(network=null){
 const n=network??{panels:[],nodes:[],links:[],warnings:[]},cards=[],positions=new Map(),edges=[];
 const {nodes}=n;
 const byId=new Map(nodes.map(nd=>[nd.id,nd]));
 const links=n.links.filter(e=>confirmedMeterLink(e,byId));
 const byNode=new Map();
 for(const e of links)for(const id of [e.from,e.to])if(id){if(!byNode.has(id))byNode.set(id,[]);byNode.get(id).push(e);}
 const panels=n.panels??[];
 const CW=186,CH=62,STEP=222,LEFT=172,YTOP=114,PANEL_Y=453,END_Y=1014,H=1110;
 const row=[551,725,900],levelLabels=['Шлюзы и приборы','Интерфейсы и I/O','Аппараты'];
 const band=node=>node.interface==='zigbee'?2:middleKinds.has(node.kind)?0:railKinds.has(node.kind)?1:2;
 const grouped=new Map(panels.map(p=>[p.id,[[],[],[]]])),upper=[[],[],[]],stray=[];
 const connected=new Set(links.flatMap(e=>[e.from,e.to]));
 const uplinks=new Map(links.filter(e=>e.kind==='ulp'&&!e.open).map(e=>[e.from,e]));
 for(const node of nodes){
  if(!connected.has(node.id)&&node.kind==='device')continue;
  if(node.panelId&&grouped.has(node.panelId))grouped.get(node.panelId)[band(node)].push(node);
  else if(Object.hasOwn(top,node.kind))upper[top[node.kind]].push(node);
  else stray.push(node);
 }
 const bands=[];
 const panelOrder=new Map(panels.map((p,i)=>[p.id,i]));
 const reverseGroups=new Set(),joinSide=new Map();
 // Draw a shared segment in its actual serial order, from the adjacent
 // panel towards the gateway. Keep each IFM and its own breaker aligned.
 for(const s of n.segments??[])if(s.sources?.length===2){
  const [first,last]=s.ifmGroups;
  if(!first||!last)continue;
  const rtl=panelOrder.get(first.panelId)>panelOrder.get(last.panelId);
  joinSide.set(first.panelId,rtl?'left':'right');joinSide.set(last.panelId,rtl?'right':'left');
  if(rtl)for(const node of s.nodeIds)reverseGroups.add(node);
 }
 let edge=LEFT;
 for(const p of [...panels,...(stray.length?[{id:'__unassigned',name:'Без панели'}]:[])]){
  const rs=grouped.get(p.id)??[[],[],stray];
  const localIfm=new Map(rs[1].filter(n=>n.kind==='ifm').map(n=>[n.id,n]));
  const matched=new Map(rs[2].flatMap(d=>localIfm.has(uplinks.get(d.id)?.to)?[[d.id,localIfm.get(uplinks.get(d.id).to)]]:[]));
  const linked=rs[2].filter(d=>matched.has(d.id)).sort((a,b)=>
   (matched.get(a.id).railSlot-matched.get(b.id).railSlot)||(matched.get(a.id).railIndex-matched.get(b.id).railIndex));
  for(let i=0;i<linked.length;){
   if(!reverseGroups.has(matched.get(linked[i].id).id)){i++;continue;}
   let j=i+1;
   while(j<linked.length&&reverseGroups.has(matched.get(linked[j].id).id))j++;
   linked.splice(i,j-i,...linked.slice(i,j).reverse());i=j;
  }
  const standalone=rs[2].filter(d=>!matched.has(d.id));
  // Place the I/O block and its dry contacts on the side nearest the
  // controlled CCBs. Keep each IFM directly over its own breaker.
  const ioWeight=linked.map(d=>(byNode.get(d.id)??[]).filter(e=>!e.open&&['di','do'].includes(e.kind)).length);
  // Put the unpaired ends on the boundary facing the remote IFM bank.
  // Preserve the vertical alignment of every local CCB/IFM pair.
  const across=rs.slice(1).flat().flatMap(v=>(byNode.get(v.id)??[])
   .filter(e=>e.kind==='ulp'&&!e.open).map(e=>byId.get(e.from===v.id?e.to:e.from)?.panelId))
   .filter(id=>id!==p.id&&panelOrder.has(id));
  const leftIo=rs[1].some(v=>v.kind==='io')?(joinSide.has(p.id)?joinSide.get(p.id)==='right':
   ioWeight.reduce((s,n,i)=>s+n*(linked.length-1-2*i),0)>0):
   linked.length>0&&across.length>0&&across.every(id=>panelOrder.get(id)<panelOrder.get(p.id));
  // Mirror the graphic order at both ends of a shared bank. Its serial
  // addresses, physical slots and apparatus names are owned by the model.
  const mirror=leftIo&&!rs[1].some(v=>v.kind==='io')&&rs[1].length>linked.length&&
   rs[1].every(v=>v.kind==='ifm'&&v.railSlot===rs[1][0].railSlot);
  if(mirror)linked.reverse();
  const sources=leftIo?[...standalone,...linked]:[...linked,...standalone];
  const matchedIds=new Set([...matched.values()].map(n=>n.id));
  const paired=linked.map(d=>matched.get(d.id)),others=rs[1].filter(n=>!matchedIds.has(n.id));
  const incomingEnd=!paired.length&&others.length>1&&others.every(q=>q.kind==='ifm')&&
   (byNode.get(others.at(-1).id)??[]).some(e=>e.kind==='rtu'&&e.from===others.at(-1).id&&standalone.some(d=>d.id===e.to));
  if(mirror||incomingEnd)others.sort((a,b)=>b.railIndex-a.railIndex);
  const grid=Math.max(2,sources.length,paired.length+others.length),w=Math.max(grid,rs[0].length)*STEP+50;
  bands.push({p,rows:rs,x:edge,w,sources,interfaces:leftIo?[...others,...paired]:[...paired,...others],grid,leftIo,paired:paired.length});
  edge+=w+20;
 }
 // Match the graphic order across a panel boundary in either direction.
 for(const band of bands){
  const remote=new Map();
  for(const [i,d] of band.sources.entries()){
   const end=uplinks.get(d.id)?.to,host=byId.get(end)?.panelId;
   if(!host||host===band.p.id)continue;
   if(!remote.has(host))remote.set(host,[]);
   remote.get(host).push({i,d,end});
  }
  for(const [id,bank] of remote){
   const rank=new Map(bands.find(a=>a.p.id===id)?.interfaces.map((node,i)=>[node.id,i]));
   if(!bank.every(q=>rank.has(q.end)))continue;
   const order=bank.slice().sort((a,b)=>rank.get(a.end)-rank.get(b.end));
   bank.forEach(({i},j)=>band.sources[i]=order[j].d);
  }
 }
 const upperWidth=264*(Math.max(1,upper[0].length,upper[2].length)+2*Math.ceil(upper[1].length/2));
 const W=Math.max(1600,upperWidth+LEFT+72,edge+56);
 const shift=(W-edge-56)/2;
 for(const b of bands)b.x+=shift;
 const g=drawing(W,H);g.smart={network:n,cards,edges,panelIds:panels.map(p=>p.id)};
 const text=(x,y,w,s,size=18,layer='SMART_TEXT',center=true)=>{
  const raw=String(s??'').replace(/\p{Cc}/gu,' ').trim();
  if(!raw)return;
  const max=Math.floor(w/(size*.37)),shown=raw.length>max?raw.slice(0,max-1)+'…':raw;
  g.text(x,y,shown,size,layer,null,center,Math.min(1,w/(shown.length*size*.62)));
 };
 function place(node,x,y,w=CW){
  positions.set(node.id,{node,x,y,w,h:CH});
 }
 function box(x,y,w,h,fill='SMART_CARD_FILL',frame='SMART_FRAME'){g.rect(x,y,w,h,fill);g.rect(x,y,w,h,frame);}
 function line(a,b,layer,dash=false,id=null){
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<.1)return;
  if(!dash){g.line(a.x,a.y,b.x,b.y,layer,id);return;}
  // Keep the first and last stroke touching the card even on short elbows.
  const strokes=Math.max(1,Math.round((len+6)/15)),gap=strokes===1?0:Math.min(6,len/strokes*.42),dashLen=(len-gap*(strokes-1))/strokes;
  for(let i=0;i<strokes;i++){
   const off=i*(dashLen+gap),end=i===strokes-1?len:off+dashLen;
   g.line(a.x+dx*off/len,a.y+dy*off/len,a.x+dx*end/len,a.y+dy*end/len,layer,id);
  }
 }
 text(LEFT,37,W-LEFT-40,'УМНЫЙ ЩИТ · СТРУКТУРНАЯ СХЕМА',29,'SMART_TEXT',false);
 box(LEFT,94,W-LEFT-32,342,'SMART_PANEL_FILL');
 text(20,144,135,'АСУ / HMI',16,'SMART_TEXT',false);
 if(upper[1].length)text(20,393,135,upper[1].some(n=>n.kind==='avr')?'ПЛК / АВР':'ПЛК',16,'SMART_TEXT',false);
 text(20,237,135,'Ethernet',16,'SMART_TEXT',false);
 for(const a of bands){
  box(a.x,PANEL_Y,a.w,END_Y-PANEL_Y,'SMART_BODY_FILL');
  box(a.x,PANEL_Y,a.w,54,'SMART_HEADER_FILL');
  const mid=a.x+a.w/2;
  for(const [i,node] of a.rows[0].entries())place(node,mid+(i-(a.rows[0].length-1)/2)*STEP-CW/2,row[0]);
  // One common horizontal grid: local CCB and its own IFM share the same X.
  const at=i=>mid+(i-(a.grid-1)/2)*STEP-CW/2;
  const shift=a.leftIo?a.grid-a.sources.length:0;
  for(const [i,node] of a.sources.entries())place(node,at(i+shift),row[2]);
  let last=-1;
  for(const [i,node] of a.interfaces.entries()){
   let k=Math.max(i,last+1);
   if(a.leftIo&&i>=a.interfaces.length-a.paired)k=a.grid-a.interfaces.length+i;
   if(node.kind==='io'&&a.grid>a.interfaces.length){
    const peers=(byNode.get(node.id)??[]).filter(e=>e.kind==='di'||e.kind==='do')
     .map(e=>a.sources.findIndex(s=>s.id===(e.from===node.id?e.to:e.from))).filter(j=>j>=0).map(j=>j+shift).sort((a,b)=>a-b);
    if(peers.length)k=clamp(peers[Math.floor(peers.length/2)],k,a.grid-a.interfaces.length+i);
   }
   place(node,at(k),row[1]);last=k;
  }
 }
 // Put every switched branch under the same ordered fan, including the PLC.
 // The controller then drops to its first IO station through a clear aisle:
 // EtherCAT need not pass across the TCP branches or share a switch inlet.
 const mid=(W+LEFT-32)/2,dx=264,tw=232,swY=YTOP+93,plcY=362;
 for(const j of [0,2])for(const [i,node] of upper[j].entries())
  place(node,mid+(i-(upper[j].length-1)/2)*dx-tw/2,j===0?YTOP:swY,tw);
 const drops=links.filter(e=>e.kind==='tcp'||e.kind==='ethernet')
  .flatMap(e=>[positions.get(e.from),positions.get(e.to)]).filter(b=>b?.y===row[0]).map(b=>({x:xc(b),w:0}));
 for(const node of upper[1]){
  const io=positions.get((byNode.get(node.id)??[]).find(e=>e.kind==='ethercat'&&e.from===node.id)?.to);
  const preferred=io?xc(io):mid;
  const gaps=[{x:LEFT,w:0},...drops.sort((a,b)=>a.x-b.x),{x:W-32,w:0}];
  const options=[];
  for(const [j,gap] of gaps.slice(1).entries()){
   const l=gaps[j].x+gaps[j].w+13,r=gap.x-13,w=Math.min(tw,r-l);
   if(w<CW)continue;
   const x=clamp(preferred-w/2,l,r-w);
   options.push({x,w,cost:Math.abs(x+w/2-preferred)+tw-w});
  }
  const pos=options.sort((a,b)=>a.cost-b.cost)[0]??{x:mid-CW/2,w:CW};
  place(node,pos.x,plcY,pos.w);drops.push(pos);
 }
 for(const [i,label] of levelLabels.entries())text(20,row[i]+CH/2,135,label,16,'SMART_TEXT',false);
 if(!positions.size)text((W+LEFT)/2,682,W-LEFT-80,'Нет назначенных связей. Настройте сигналы для аппаратов.',23,'SMART_MUTED');
 const boxes=[...positions.values()];
 const commands=motorCommandGroups(links);
 const paths=links.map(e=>commands.has(e.id)?commands.get(e.id):e).filter(Boolean)
  .map((e,order)=>({e,order,a:positions.get(e.from),b:positions.get(e.to)})).filter(p=>p.a&&(p.b||p.e.open));
 anchors(paths,boxes);
 // Place the header between vertical drops instead of sending every gateway
 // to the nearest cabinet seam. Keep a protected rectangle around both lines.
 const obstacles=boxes.slice(),risers=[];
 for(const p of paths){
  if(!p.u||!p.v)continue;
  for(const [u,v] of [[p.u,p.v],[p.v,p.u]])if(u.y===row[0]&&v.y<PANEL_Y||u.y===plcY+CH&&v.y>PANEL_Y)risers.push(u.x);
 }
 for(const a of bands){
  const stops=[a.x,...risers.filter(x=>a.x<x&&x<a.x+a.w).sort((a,b)=>a-b),a.x+a.w];
  const gaps=stops.slice(1).map((right,i)=>({x:stops[i],w:right-stops[i]}));
  const gap=gaps.sort((a,b)=>b.w-a.w)[0],width=Math.min(360,gap.w-32),cx=gap.x+gap.w/2;
  obstacles.push({x:cx-width/2-5,y:PANEL_Y+4,w:width+10,h:46});
  text(cx,PANEL_Y+18,width,a.p.name,22);
  text(cx,PANEL_Y+40,width,a.p.section?'Секция '+a.p.section+' · DI '+(a.p.di??0)+' / DO '+(a.p.do??0)+' / RTU '+(a.p.rtu??0):a.p.id==='__unassigned'?'Требуется назначить шкаф':'',14,'SMART_MUTED');
 }
 // Reserve a physical path before rendering dashes. Otherwise two projected
 // cables can appear to be one continuous line where their dashes alternate.
 const runs=[],fallback=[],queues=new Map();
 function keep(p,pts){
  p.points=clean(pts);
  for(let i=1;i<p.points.length;i++){
   const a=p.points[i-1],b=p.points[i];
   runs.push({h:a.y===b.y,l:Math.min(a.x,b.x),r:Math.max(a.x,b.x),t:Math.min(a.y,b.y),b:Math.max(a.y,b.y)});
  }
 }
 const clear=pts=>pts.slice(1).every((b,i)=>!obstacles.some(z=>crosses(pts[i],b,z)));
 function queue(key,p){
  if(!queues.has(key))queues.set(key,[]);
  queues.get(key).push(span(p));
 }
 for(const p of paths){
  const {a,b,e,u,v}=p;
  if(e.kind==='zigbee')continue;
  if(!b){
   const sign=p.uSide==='bottom'?1:-1,y=u.y+sign*(a.y===row[0]?24:31);
   keep(p,[u,{x:u.x,y},{x:u.x+19,y}]);continue;
  }
  if(p.under){queue('under',p);continue;}
  if((p.direct||u.x===v.x&&u.y!==v.y)&&clear([u,v])){keep(p,[u,v]);continue;}
  if(e.kind==='ulp'&&a.y===row[2]&&b.y===row[1]){queue('cord',p);continue;}
  if(a.y===b.y){queue((p.uSide==='bottom'?'below':'above')+a.y,p);continue;}
  const low=Math.max(a.y,b.y),high=Math.min(a.y,b.y);
  if(low===row[2]&&high===row[1])queue('signal',p);
  else if(low===row[1]&&high===row[0])queue('serial',p);
  else if((low===row[0]||low===plcY)&&high===swY)queue('uplink',p);
  else if(low===swY&&high===YTOP)queue('scada',p);
  else fallback.push(p);
 }
 function spread(key,start,end,pitch,stickTop=false){
  for(const group of bundles(queues.get(key)??[])){
   // Reserve remote ULP runs first. Give signals their own band below the cords.
   let lo=start,hi=end;
   if(key==='signal'){
    const left=Math.min(...group.map(q=>q.l)),right=Math.max(...group.map(q=>q.r));
    const taken=runs.filter(r=>r.h&&r.l<right+5&&r.r>left-5&&r.t>=start-5&&r.t<=end+5);
    if(taken.length)lo=Math.min(Math.max(...taken.map(r=>r.t))+6,end-Math.min(16,group.length));
   }
   const step=Math.min(pitch,(hi-lo)/Math.max(1,group.length-1));
   const initial=stickTop?lo:(lo+hi-step*(group.length-1))/2;
   for(const [i,{path:p}] of group.entries()){
    const points=elbow(p.u,p.v,round(initial+i*step));
    if(clear(points))keep(p,points);else fallback.push(p);
   }
  }
 }
 spread('cord',row[1]+CH+15,row[2]-15,8,true);
 spread('uplink',282,349,9);
 spread('scada',185,199,7);
 spread('serial',640,682,8);
 spread('signal',797,890,7);
 for(const group of bundles(queues.get('under')??[])){
  group.sort((a,b)=>(a.r-a.l)-(b.r-b.l));
  const step=Math.min(8,26/Math.max(1,group.length-1));
  for(const [i,{path:p}] of group.entries())keep(p,elbow(p.u,p.v,round(row[2]+CH+13+i*step)));
 }
 for(const y of new Set(boxes.map(b=>b.y))){
  spread('above'+y,y-31,y-13,6);
  spread('below'+y,y+CH+10,y+CH+20,5);
 }
 // A branch spanning several rows (e.g. PLC → first IO or a breaker →
 // AVR) uses one clear vertical aisle. Prefer a direct bend at an endpoint,
 // then the nearest free aisle. Penalize coincident runs before crossings.
 function score(a,b){
  const h=a.y===b.y,l=Math.min(a.x,b.x),r=Math.max(a.x,b.x),t=Math.min(a.y,b.y),d=Math.max(a.y,b.y);
  if(l===r&&t===d)return 0;
  let cost=0;
  for(const s of runs){
   if(h!==s.h){
    if(h?between(l,s.l,r)&&between(s.t,t,s.b):between(t,s.t,d)&&between(s.l,l,s.r))cost+=80;
   }else{
    const gap=h?Math.abs(s.t-t):Math.abs(s.l-l);
    const overlap=h?Math.min(r,s.r)-Math.max(l,s.l):Math.min(d,s.b)-Math.max(t,s.t);
    if(gap<5&&overlap>0)cost+=(5-gap)*(100+overlap)*(gap<.5?30:1);
   }
  }
  return cost;
 }
 function multi(p){
  const upward=p.u.y>p.v.y,high=upward?p.v:p.u,low=upward?p.u:p.v;
  const from=high.y+7,to=low.y-7;
  const betweenRows=obstacles.filter(z=>z.y<to&&z.y+z.h>from);
  const xSet=new Set([low.x,high.x,LEFT+10,W-42]);
  for(const z of betweenRows){
   for(const gap of [8,15]){xSet.add(z.x-gap);xSet.add(z.x+z.w+gap);}
  }
  const candidates=[...xSet].filter(x=>x>=LEFT+5&&x<=W-10&&betweenRows.every(z=>x<=z.x-5||x>=z.x+z.w+5));
  const price=x=>Math.abs(high.x-x)+Math.abs(low.x-x)+.4*Math.abs(low.x-x)+
   (x===high.x||x===low.x?0:100)+score({x,y:from},{x,y:to});
  const ranked=candidates.map(x=>({x,cost:price(x)})).sort((a,b)=>a.cost-b.cost);
  const turns=(p,sign)=>{
   const stop=obstacles.reduce((limit,z)=>{
    const gap=sign===1?z.y-p.y:p.y-z.y-z.h;
    return gap>0?Math.min(limit,gap-6):limit;
   },Math.min(96,(to-from)/2));
   return Array.from({length:Math.max(1,1+Math.floor((stop-9)/6))},(_,j)=>p.y+sign*(9+j*6));
  };
  const topRows=turns(high,1),bottomRows=turns(low,-1);
  function turn(p,x,ys){
   if(p.x===x)return {y:p.y,cost:0};
   let best=null;
   for(const y of ys){
    const c={x:p.x,y},cost=score(p,c)+score(c,{x,y})+.5*Math.abs(y-p.y);
    if(!best||cost<best.cost)best={y,cost};
   }
   return best;
  }
  let best=null;
  for(const {x,cost} of ranked.slice(0,20)){
   if(cost>=best?.cost)continue;
   const start=turn(high,x,topRows),end=turn(low,x,bottomRows);
   const full=cost+start.cost+end.cost;
   if(best&&full>=best.cost)continue;
   const pts=clean([high,{x:high.x,y:start.y},{x,y:start.y},{x,y:end.y},{x:low.x,y:end.y},low]);
   if(clear(pts))best={pts,cost:full};
  }
  if(!best)throw new Error('Нет свободного коридора: '+p.e.id);
  keep(p,upward?best.pts.reverse():best.pts);
 }
 for(const p of fallback)multi(p);
 const refine=paths.filter(p=>p.points&&p.e.kind!=='zigbee').map(p=>({
  path:p,kind:p.e.kind,open:p.e.open,locked:p.e.kind==='tcp'||p.e.kind==='ethernet',
  points:p.points.map(q=>[q.x,q.y])
 }));
 clearWireCrossings(refine,{l:LEFT+5,r:W-10,t:YTOP-8,b:END_Y-5},
  obstacles.map(b=>({l:b.x-4,r:b.x+b.w+4,t:b.y-4,b:b.y+b.h+4})));
 for(const {path,points} of refine)path.points=points.map(([x,y])=>({x,y}));
 // A tie's vertical RTU lead can separate an incomer from the AVR. A
 // logical local request has no numbered PLC terminal. Try a bottom exit
 // and a neighbouring graphic anchor only if both paths become fully clear.
 const leads=paths.filter(p=>p.points&&p.e.kind!=='zigbee');
 const runsOf=pts=>pts.slice(1).map((v,i)=>({x:Math.min(v.x,pts[i].x),y:Math.min(v.y,pts[i].y),
  w:Math.abs(v.x-pts[i].x),h:Math.abs(v.y-pts[i].y)}));
 const touches=(pts,lines)=>pts.slice(1).some((v,i)=>lines.some(l=>crosses(pts[i],v,l,4)));
 const local=leads.filter(p=>p.e.kind==='avr'&&p.e.logicalOnly&&!p.e.open&&p.a.node.kind==='device'&&
  p.b?.node.kind==='avr'&&p.a.y===row[2]&&p.v.y===p.b.y+p.b.h);
 for(const p of local){
  if(!leads.some(q=>q.e.kind==='rtu'&&touches(p.points,runsOf(q.points))))continue;
  for(const other of local){
   if(other===p||other.b!==p.b||other.points.length!==4||other.points[0].y!==row[2])continue;
   const route=elbow({x:p.u.x,y:p.a.y+p.a.h},other.v,row[2]+CH+20);
   const adjusted=elbow(other.u,p.v,other.points[1].y);
   const occupied=leads.filter(q=>q!==p&&q!==other).flatMap(q=>runsOf(q.points));
   if(!clear(route)||!clear(adjusted)||touches(route,occupied)||touches(adjusted,occupied)||touches(route,runsOf(adjusted)))continue;
   p.points=route;other.points=adjusted;[p.v,other.v]=[other.v,p.v];break;
  }
 }
 // A station above a modular row cannot drop straight down. Run the
 // motor commands down the adjacent aisle and into the lower edge of
 // the device cards, shortest span first. These are schematic anchors.
 const groups=new Map();
 for(const p of leads){
  if(p.e.kind!=='do'||p.e.open||p.a.node.kind!=='io'||p.b?.node.kind!=='device'||
     p.a.y!==row[1]||p.b.y!==row[2]||p.a.node.panelId!==p.b.node.panelId)continue;
  const dir=Math.sign(xc(p.b)-xc(p.a));
  if(!dir)continue;
  const key=p.a.node.id+':'+dir;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(p);
 }
 for(const group of groups.values()){
  if(group.length>5||!group.some(p=>leads.some(q=>q!==p&&!group.includes(q)&&touches(p.points,runsOf(q.points)))))continue;
  const a=group[0].a,dir=Math.sign(xc(group[0].b)-xc(a)),edge=xc(a)+dir*a.w/2;
  const free=leads.filter(q=>!group.includes(q)).flatMap(q=>runsOf(q.points));
  group.sort((p,q)=>dir*(xc(p.b)-xc(q.b)));
  // Keep the other terminals in place. Accept only a completely clear
  // run for the whole group of commands on this side of the station.
  const aisle=dir*(xc(group[0].b)-edge)-group[0].b.w/2;
  const pins=group.map(p=>p.u).sort((u,v)=>dir*(v.x-u.x));
  attempt:for(const gap of [26,31,21,aisle-9,aisle-5])for(const offset of [9,16,24]){
   const booked=free.slice(),routes=[];
   for(const [i,p] of group.entries()){
    const x=edge+dir*(gap-i*5),y=row[2]+CH+offset+i*6;
    if(y>=END_Y-5||dir*(x-edge)<5||dir*(xc(p.b)-x)<8)continue attempt;
    const far=gap>34;
    const u=far?pins[i]:{x:edge,y:a.y+12+i*9},v={x:xc(p.b),y:row[2]+CH};
    if(far&&u.y!==a.y+CH)continue attempt;
    const head=far?{x:u.x,y:u.y+12+i*7}:u;
    const pts=clean([u,head,{x,y:head.y},{x,y},{x:v.x,y},v]);
    if(!clear(pts)||touches(pts,booked))continue attempt;
    booked.push(...runsOf(pts));routes.push(pts);
   }
   group.forEach((p,i)=>{p.points=routes[i]});
   break attempt;
  }
 }
 const rf=[];
 for(const p of paths){
  const {a,b,e}=p;
  const layer=ink[e.kind]||'SMART_WARN',projected=!!(e.projectedOnly||e.proposed||e.crossPanel||e.logicalOnly||e.status==='estimate');
  const status=e.kind==='zigbee'?'radio':e.open?'open':projected?'projected':'assigned';
  const points=p.points??[{x:xc(a),y:a.y},{x:xc(b??a),y:b?.y??a.y-15}];
  if(status==='radio')rf.push(p);
  else {
   const first=g.shapes.length;
   for(let j=1;j<points.length;j++)line(points[j-1],points[j],layer,projected&&!e.open,e.id);
   cadPath(g,first,points,{pitch:projected&&!e.open?15:0});
  }
  if(e.open){const end=points.at(-1);g.circle(end.x,end.y,4,'SMART_WARN',e.id);text(end.x+9,end.y,20,'?',15,'SMART_WARN',false);}
  edges.push({id:e.id,from:e.from,to:e.to,layer,points,open:Boolean(e.open),kind:e.kind,status,
   ...(e.linkIds?{linkIds:e.linkIds,qty:e.qty}:{}),
   ...(e.meterId?{meterId:e.meterId,readOnly:true,commandsEnabled:false}:{}),
   port:e.port??null,segmentId:e.segmentId??null,avrRequest:!!e.avrRequest,
   ...(['di','do'].includes(e.kind)?{automated:!!e.automated,projectedOnly:!!e.projectedOnly,contact:e.contact,contactRef:e.contactRef??null,assignment:assignmentText(e,n),
    ioCardId:e.ioCardId??null,ioRef:e.ioRef??null,ioIndex:e.ioIndex??null,stationIndex:e.stationIndex??null,
    channelFrom:e.channelFrom??null,channelTo:e.channelTo??null,channel:null}:{} )});
 }
 for(const {node,x,y,w,h} of boxes){
  const fill=node.kind==='ifm'?'SMART_RTU_FILL':['gateway','plc','switch','scada','hmi','avr','pm'].includes(node.kind)?'SMART_TCP_FILL':'SMART_CARD_FILL';
  box(x,y,w,h,fill);
  const icon={x:x+7,y:y+8,w:w>CW?57:42,h:h-16};
  const meter=node.kind==='pm'?node.meter:null;
  if(meter?.ref==='PM5302')drawMeter(g,{x:icon.x,y:icon.y+(icon.h-icon.w)/2,w:icon.w},'icon',node.id);
  else if(!drawHardware(g,node.kind,icon,node)){
   g.rect(icon.x+4,icon.y+5,icon.w-8,icon.h-10,'SMART_FRAME');
   g.line(icon.x+11,icon.y+15,icon.x+icon.w-11,icon.y+15,'SMART_FRAME');
   g.line(icon.x+11,icon.y+22,icon.x+icon.w-16,icon.y+22,'SMART_FRAME');
  }
  const profile=byNode.get(node.id)??[];
  const link=profile.find(e=>e.from===node.id&&e.kind==='ulp');
  const req=node.kind==='avr'&&profile.some(e=>e.avrRequest);
  const ports=node.kind==='gateway'?[...new Set(profile.filter(e=>e.kind==='rtu'&&[1,2].includes(e.port)).map(e=>e.port))].sort():[];
  const discrete=profile.filter(e=>['di','do'].includes(e.kind)&&!e.open);
  const channelCount=port=>discrete.filter(q=>q.kind===port).reduce((s,z)=>s+z.qty,0);
  const channelText=node.kind==='io'?['di','do'].map(port=>channelCount(port)?(port.toUpperCase()+' '+channelCount(port)):'').filter(Boolean).join(' · '):'';
  const control=node.kind==='device'&&discrete.some(e=>e.kind==='do'&&e.automated)?
   (discrete.some(e=>e.projectedOnly)?'ТУ · резерв':'ТУ · ВКЛ/ОТКЛ')+' · '+channelCount('do')+' DO':'';
  const localDrive=node.kind==='device'&&n.avr?.devices?.find(d=>d.deviceId===node.deviceId)?.drive||null;
  const inputControl=node.kind==='device'?node.inputControl:null;
  const pmStatus=meter?(profile.some(e=>e.kind==='tcp'&&!e.open)?'ТИ · Modbus TCP':'Нет маршрута'):'';
  const sub=pmStatus||localDrive?.label||inputControl?.label||control||channelText||(req?'Запрос АСУ → АВР':ports.length?'Проект: '+ports.map(v=>'P'+v).join(' / '):'');
  const labelX=icon.x+icon.w+7,room=x+w-labelX-8;
  const radio=profile.find(e=>e.kind==='zigbee'),ref=node.frame||node.ref||node.gatewayRef||node.candidateRef||captions[node.kind];
  const desc=meter?'Ввод '+meter.position+' · дверь':node.interface==='zigbee'?'Zigbee · '+(radio?.qty||node.qty||1):[ref,node.trip?.replace(/^SystemeLogic /,''),
    node.status==='missing'?'Не назначено':node.proposed?'проект':link?.signals].filter(Boolean).join(' · ');
  if(inputControl&&localDrive){
   text(labelX,y+11,room,node.label,15,'SMART_TEXT',false);
   text(labelX,y+25,room,desc,10,node.status==='missing'?'SMART_WARN':'SMART_MUTED',false);
   text(labelX,y+39,room,localDrive.label,11,localDrive.confirmed?'SMART_HEAD':'SMART_WARN',false);
   text(labelX,y+53,room,inputControl.label,11,inputControl.localReady?'SMART_DO':'SMART_WARN',false);
  }else{
   text(labelX,y+(sub?14:20),room-(radio?18:0),node.label,17,'SMART_TEXT',false);
   text(labelX,y+(sub?32:43),room,desc,12,node.status==='missing'?'SMART_WARN':'SMART_MUTED',false);
   if(sub)text(labelX,y+48,room,sub,12,pmStatus?(pmStatus==='Нет маршрута'?'SMART_WARN':'SMART_TCP'):inputControl?(inputControl.mode==='digital-assigned'?'SMART_DO':'SMART_WARN'):control?(discrete.some(e=>e.projectedOnly)?'SMART_WARN':'SMART_DO'):channelText?'SMART_TEXT':req?'SMART_AVR':'SMART_RTU',false);
  }
  cards.push({id:node.deviceId&&node.kind==='device'?node.deviceId:node.id,kind:node.kind,panelId:node.panelId,
   name:node.label,bbox:{x,y,w,h},provisional:node.proposed,
   ...(localDrive?{avrDrive:localDrive}:{}),
   ...(inputControl?{inputControl}:{}),
   ...(meter?{meter,ref:meter.ref,sourceDeviceId:meter.deviceId,port:meter.port,readOnly:true,commandsEnabled:false}:{}),
   rows:profile.map(e=>({name:e.contact||e.accessories||e.via||e.kind,port:e.kind,signals:e.signals,
    via:e.open?'Не назначено':[positions.get(e.from===node.id?e.to:e.from)?.node.label,
     assignmentText(e,n)||null,
     e.kind==='rtu'&&[1,2].includes(e.port)?'P'+e.port:null,
     e.avrRequest?'Запрос АСУ к контроллеру АВР':null].filter(Boolean).join(' · ')})),
   supplyNote:meter?meterNote:node.supplyNote});
 }
 function radioMark(x,y,id=null){
  g.circle(x,y,2.4,'SMART_RF',id);
  for(const k of [6,10]){
   g.line(x+k,y,x+k-3,y-k+2,'SMART_RF',id);g.line(x+k-3,y-k+2,x,y-k,'SMART_RF',id);
  }
 }
 // Radio markers must be above the opaque fill, and do not imply a cable.
 for(const {a,b,e} of rf)for(const z of [a,b].filter(Boolean))radioMark(z.x+z.w-18,z.y+23,e.id);
 const legend=[['ulp','ULP'],['rtu','RS-485 / RTU'],['tcp','Ethernet / TCP'],['ethercat','EtherCAT'],['di','DI / ТС'],['do','DO / ТУ'],['zigbee','Zigbee (радио)']];
 if(paths.some(p=>p.e.kind==='avr'))legend.push(['avr','Логика АВР']);
 if(paths.some(p=>p.e.avrRequest))legend.push(['request','Запрос АСУ']);
 text(20,1035,135,'Тип связи',15,'SMART_TEXT',false);
 for(const [i,[kind,label]] of legend.entries()){
  const x=LEFT+i*151,y=1035;
  if(kind==='zigbee')radioMark(x+5,y+5);
  else if(kind==='request')g.circle(x+12,y,5,ink[kind]);
  else {
   const first=g.shapes.length;g.line(x,y,x+25,y,ink[kind]);
   cadPath(g,first,[[x,y],[x+25,y]],{role:'legend'});
  }
  text(x+33,y,112,label,14,'SMART_TEXT',false);
 }
 text(20,1064,135,'Статус',15,'SMART_TEXT',false);
 for(const [i,label] of ['Сплошная — назначено в проекте','Штриховая — проектная связь','Открытый конец — связь не назначена'].entries()){
  const x=LEFT+410*i,y=1064;
  const first=g.shapes.length;
  line({x,y},{x:x+55,y},'SMART_TEXT',i===1);
  cadPath(g,first,[[x,y],[x+55,y]],{pitch:i===1?15:0,role:'legend'});
  if(i===2){g.circle(x+55,y,4,'SMART_WARN');text(x+63,y,14,'?',15,'SMART_WARN',false);}
  text(x+83,y,323,label,14,'SMART_TEXT',false);
 }
 markCrossings(g);
 text(LEFT,1091,W-LEFT-30,'Пересечение без точки показано мостиком. Линии не соединены.',14,'SMART_MUTED',false);
 return g;
}

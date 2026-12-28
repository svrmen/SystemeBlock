// Tab 08 only. Metric display envelopes below illustrate the connection type.
// They are neither manufacturing dimensions nor new electrical/CAD/BOM geometry.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const a=v=>Array.isArray(v)?v:[];
const dims=b=>[b.w,b.h,b.dep??b.d],xyz=b=>[b.x,b.y,b.z];
const phaseColor={L1:'#d1a537',L2:'#409274',L3:'#b95447',N:'#397cc0'};
const copper='#c37e4b',silver='#a7b3b8',shade='#73848d',steel='#ced8dc',graphite='#34424b';
const centerOf=p=>p.terminalCenter?.every(Number.isFinite)&&p.terminalCenter.length===3?p.terminalCenter:null;
const axisOf=side=>['left','right'].includes(side)?0:1;
const signOf=side=>['right','upper'].includes(side)?1:-1;
const unit=i=>[0,1,2].map(n=>Number(n===i));
const along=(v,k,t)=>v.map((n,i)=>n+(i===k?t:0));
const endOf=(b,k,s)=>xyz(b)[k]+s*dims(b)[k]/2;

export function makeConnectionPreview(geometry,chosen=[]){
 const devices=a(geometry.solids).filter(b=>b.category==='device');
 const byDevice=new Map(devices.map(b=>[String(b.id),b]));
 const cables=a(geometry.solids).filter(b=>b.category==='cable'&&b.terminalBound);
 const points=a(geometry.locations),ports=points.filter(p=>p.deviceId&&centerOf(p)&&['before','after'].includes(p.category));
 const groups=new Map(),connectors=new Map();
 for(const p of ports){if(!groups.has(p.groupId))groups.set(p.groupId,[]);groups.get(p.groupId).push(p)}
 for(const p of points)if(p.category==='busduct'&&p.deviceId){
  if(!connectors.has(p.deviceId))connectors.set(p.deviceId,[]);
  connectors.get(p.deviceId).push(p);
 }
 const selected=new Set(a(chosen).map(p=>p.groupId||p.id));
 const references=new Map(a(chosen).map(p=>[p.id,p.sensorRef]));
 const solids=[],omit=new Set(),sites=new Map(),busways=[],variants=[];
 const limits={bottom:0,top:geometry.height,rear:geometry.depth};
 let owner;
 function add(role,pos,size,color,round=null,outer=false){
  if(!pos.every(Number.isFinite)||!size.every(v=>Number.isFinite(v)&&v>0))return;
  solids.push({category:'tm-preview',conditional:true,visualOnly:true,role,...owner,
   x:pos[0],y:pos[1],z:pos[2],w:size[0],h:size[1],dep:size[2],color,round,outer});
 }
 function cylinder(role,c,axis,length,diameter,color,segments=16,outer=false){
  const size=[diameter,diameter,diameter];size[axis]=length;
  add(role,c,size,color,{axis,segments},outer);
 }
 function fastener(c,r,outer=false){
  cylinder('washer',along(c,2,-.8),2,1.6,r*2.7,shade,16,outer);
  cylinder('hex-head',along(c,2,-3),2,3.8,r*2,steel,6,outer);
  cylinder('bolt-end',along(c,2,-5.1),2,.5,r*.84,shade,12,outer);
 }
 function straightBusway(ends,terms,sign,scenario){
  // Flange on the entry face; a straight jacketed vertical continuation ends at the display cut,
  // independent phase drops down to (or up to) the terminal planes.
  const sorted=terms.slice().sort((a,b)=>a.terminalCenter[0]-b.terminalCenter[0]);
  const first=sorted[0],min=first.terminalCenter[0],max=sorted.at(-1).terminalCenter[0];
  const mid=(min+max)/2,w=Math.max(164,max-min+116),z=first.terminalCenter[2]+10;
  const edge=sign===1?geometry.height:0,H=318,depth=158;
  const center=(x,y,d)=>[mid+x,edge+sign*y,z+d];
  owner={deviceId:first.deviceId,variant:scenario};
  busways.push({deviceId:first.deviceId,side:sign===1?'top':'bottom',variant:scenario,phases:ends.map(p=>p.phase)});
  if(scenario)variants.push(first.deviceLabel||first.deviceId);
  limits.top=Math.max(limits.top,edge+sign*(H+7));
  limits.bottom=Math.min(limits.bottom,edge+sign*(H+7));
  limits.rear=Math.max(limits.rear,z+(depth+48)/2);
  add('entry-flange',center(0,7,0),[w+60,14,depth+48],shade,null,true);
  add('flange-seal',center(0,17,0),[w+30,6,depth+28],graphite,null,true);
  add('busway-riser',center(0,(H+20)/2,0),[w,H-20,depth],silver,null,true);
  // Display cut, not a physical end termination or ordered additional device.
  add('busway-cut',center(0,H+2,0),[w,4,depth],shade,null,true);
  add('busway-cover',center(0,H/2+11,-depth/2-2),[w-12,H-40,4],steel,null,true);
  for(const s of [-1,1]){
   const x=s*(w/2-8);
   add('corner-seam',center(x,H/2+10,-depth/2-5),[9,H-20,6],shade,null,true);
   // End the seam at the same vertical cut; nothing returns into the depth.
   for(const y of [42,H-20])fastener(center(x,y,-depth/2-8),4,true);
   for(const d of [-1,1])cylinder('anchor',center(s*(w/2+17),17,d*depth*.45),1,7,12,steel,6,true);
  }
  for(const end of ends){
   const term=terms.find(p=>p.phase===end.phase);if(!term)continue;
   owner={...owner,phase:end.phase,groupId:end.groupId};
   // SM01002 is on the outside of the housing, never magnetised to bare copper.
   const i=ends.indexOf(end);
   const cx=mid+(i-(ends.length-1)/2)*Math.min(68,(w-54)/Math.max(1,ends.length-1));
   const onCase=references.get(end.id)==='SM01002';
   if(onCase)sites.set(end.id,{type:'enclosure',center:[cx,edge+sign*104,z-depth/2-4],normal:[0,0,-1],tangent:[0,sign,0],conditional:true,variant:scenario});
   const terminal=term.terminalCenter,dist=sign*(edge-terminal[1]);
   if(!(dist>18))continue;
   const pitch=ends.length>1?(max-min)/(ends.length-1):58;
   const width=clamp(pitch*.65,16,50),thick=6;
   const at=v=>[terminal[0],terminal[1]+sign*v,z];
   add('phase-drop',at(dist/2),[width,dist,thick],copper);
   add('phase-palm',[terminal[0],terminal[1]+sign*6,(terminal[2]+z)/2],[width,12,Math.abs(z-terminal[2])+thick],copper);
   if(dist>100){
    add('flange-palm',along(at(dist-30),2,-thick),[width,60,thick],copper);
    fastener(along(at(dist-40),2,-1.5*thick),5);
    add('phase-band',at(dist-78),[width+1,11,thick+1],phaseColor[end.phase]||shade);
   }
   const b=byDevice.get(term.deviceId);
   const lead=Math.max(0,b?sign*(endOf(b,1,sign)-terminal[1]):0);
   // The default SM01001 encloses one phase below the flange. The terminal
   // sensor stays next to the breaker, so the two groups are always distinct.
   if(!onCase&&dist>lead+204)sites.set(end.id,{type:'bar',center:along(at(dist-112),2,-thick/2),normal:[0,0,-1],tangent:[0,sign,0],width,thick,conditional:true,variant:scenario});
   if(dist>lead+116&&!term.mount?.verifiedGeometry){
    sites.set(term.id,{type:'bar',center:along(at(lead+57),2,-thick/2),normal:[0,0,-1],tangent:[0,sign,0],width,thick,conditional:true,variant:scenario});
   }
  }
 }
 for(const terms of groups.values()){
  const p=terms[0],b=byDevice.get(p.deviceId);if(!b)continue;
  const k=axisOf(p.side),across=1-k,sign=signOf(p.side);
  const incoming=p.role==='incoming'&&p.category==='before';
  const ends=connectors.get(p.deviceId)||[],actual=ends.length&&ends.every(e=>!e.scenarioOnly);
  const scenario=ends.some(e=>e.scenarioOnly&&selected.has(e.groupId));
  const associated=cables.filter(c=>String(c.id)===p.deviceId);
  if(incoming&&(actual||scenario)&&k===1){
   for(const c of associated)omit.add(c);
   straightBusway(ends,terms,sign,scenario);
   continue;
  }
  if(!selected.has(p.groupId))continue;
  const pitch=terms.length>1?Math.abs(terms[0].terminalCenter[across]-terms[1].terminalCenter[across]):dims(b)[across];
  if(!(pitch>22))continue;
  const where=p.terminalCenter[k],extra=Math.max(0,sign*(endOf(b,k,sign)-where));
  const clearance=devices.filter(other=>other!==b&&Math.abs(xyz(other)[across]-xyz(b)[across])<(dims(other)[across]+dims(b)[across])/2-.5&&Math.abs(other.z-b.z)<(other.dep+b.dep)/2)
   .map(other=>sign*(endOf(other,k,-sign)-where)).filter(v=>v>0);
  const boundary=sign>0?[geometry.width,geometry.height][k]-where:where;
  const room=Math.min(boundary,...clearance.map(gap=>extra+(gap-extra)*.49))-extra;
  // Do not force a full-size sensor body into a narrow gap.
  if(room<38)continue;
  for(const t of terms){
   if(t.mount?.verifiedGeometry)continue;
   owner={deviceId:t.deviceId,groupId:t.groupId,phase:t.phase,variant:false};
   const input=t.terminalCenter,wire=t.categories?.includes('cable');
   const oldWire=incoming&&associated.find(c=>Math.abs(xyz(c)[across]-input[across])<1&&Math.abs(c.z-input[2])<1);
   const width=clamp(pitch*.74,16,42),thick=4.5;
   const size=(l,w,d)=>k===1?[w,l,d]:[l,w,d];
   const offset=extra>0?thick+1:0;
   const pos=(u,z=0)=>along(along(input,k,sign*(extra+u)),2,offset+z);
   const length=Math.min(room-1,wire?(oldWire?sign*(endOf(oldWire,k,sign)-where)-extra:88):64);
   const tangent=unit(k).map(v=>v*sign);
   if(length<37)continue;
   if(extra>0){
    add('rear-link',pos(-extra/2),size(extra,width,thick),copper);
    add('terminal-palm',along(input,2,offset/2),size(8,width,offset+thick),copper);
   }
   if(!wire){
    add('terminal-strip',pos(length/2),size(length,width,thick),copper);
    const contact=length*.63;
    fastener(pos(7,-thick/2),4);
    sites.set(t.id,{type:'bar',center:pos(contact,-thick/2),normal:[0,0,-1],tangent,width,thick,conditional:true});
   }else{
    // One representative insulated core per phase. It does not specify a cable size or number of parallel runs.
    if(length<48)continue;
    const dia=oldWire?Math.min(oldWire.w,oldWire.h,oldWire.dep):clamp(pitch*.5,14,22);
    const palm=Math.min(20,length*.27),barrel=Math.min(21,length*.25),sleeve=palm+barrel;
    const reach=oldWire?sign*(endOf(oldWire,k,sign)-where)-extra:length;
    if(oldWire)omit.add(oldWire);
    add('lug-palm',pos(palm/2),size(palm,width,thick),silver);
    fastener(pos(palm*.45,-thick/2),4.4);
    cylinder('crimp',pos(palm+barrel/2),k,barrel,dia*.99,silver);
    for(const frac of [.24,.76])cylinder('crimp-ridge',pos(palm+barrel*frac),k,1.6,dia*1.04,shade);
    cylinder('insulated-core',pos((sleeve+reach)/2),k,reach-sleeve,dia,graphite);
    cylinder('phase-sleeve',pos(sleeve+2),k,4,dia+.6,phaseColor[t.phase]||shade);
    const contact=Math.min(reach-13,sleeve+25);
    if(contact-sleeve>=16)sites.set(t.id,{type:'cable',center:pos(contact,-dia/2),normal:[0,0,-1],tangent,diameter:dia,conditional:true});
   }
  }
 }
 // The static layer delegates the terminal-bound cable stubs here, so only
 // the related phases can be replaced when a busway is selected.
 for(const b of cables)if(!omit.has(b)){
  const size=dims(b);
  solids.push({...b,role:'original-cable',color:graphite,outer:false,
   round:{axis:size.indexOf(Math.max(...size)),segments:16}});
 }
 return {solids,omit,sites,busways,variants,limits};
}

// A close-up is a slice of the existing illustration, never a project edit.
// The flange and the breaker end share the same copper drops.
export function connectionDetail(geometry,preview,point){
 if(!point?.deviceId||!preview.sites.has(point.id))return null;
 const {deviceId,groupId,category}=point;
 const breaker=geometry.solids.find(b=>b.category==='device'&&String(b.id)===deviceId);
 if(!breaker)return null;
 const feeder=category!=='after'&&preview.busways.find(b=>b.deviceId===deviceId);
 const groups=new Set([groupId]);
 if(feeder)for(const p of geometry.locations)if(p.deviceId===deviceId&&['before','busduct'].includes(p.category))groups.add(p.groupId);
 const solids=preview.solids.filter(s=>s.deviceId===deviceId&&(groups.has(s.groupId)||feeder&&s.outer));
 const elements=[breaker,...solids];
 const lo=xyz(breaker).map((_,i)=>Math.min(...elements.map(s=>endOf(s,i,-1))));
 const hi=xyz(breaker).map((_,i)=>Math.max(...elements.map(s=>endOf(s,i,1))));
 const variant=!!feeder?.variant;
 const type=category==='busduct'?'busway':preview.sites.get(point.id).type;
 const what=type==='busway'?'шинопровод':type==='cable'?'кабель и наконечник':'шины у выводов';
 const note='Условно · '+(point.deviceLabel||deviceId)+' · '+(variant?'вариант с шинопроводом. В проекте ввод кабельный.':what);
 return {breaker,groups,solids,lo,hi,type,variant,note,groupId};
}

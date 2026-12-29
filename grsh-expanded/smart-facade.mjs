import {cadPath,markCrossings} from './smart-cad-paths.mjs';
import {paintSmartMotors} from './motor-plate-view.mjs';
// Millimetres, top-down. Same physical solids as elevation(project, 'internal').
// A signal badge describes a function. Its colour must never select a transport.
import {buildCabinetView,buildGeometry,clone,columnLabel,normalizeColumns} from './core.mjs';
import {columnWidth,frameParts,mainFrameX} from './cabinet-routing.mjs';
import {modularReference} from './modular.mjs';
import {nativeFacadeDrawing} from './native-facade.mjs';
import {drawing} from './drawing.mjs';
import {links,signalSchedule} from './smart-panel.mjs';
import {planSmartPanels} from './smart-routing.mjs';
import {IFM_FRONT,SMART_IFM_BLOCK,planSmartMounting} from './smart-mounting.mjs';
import {planSmartNetwork} from './smart-network.mjs';
import {discreteIndex,assignmentText,routeDiscrete,localOutputs,localInputs,sliceRoutes,sliceName,motorCommandGroups} from './smart-discrete.mjs';
import {drawMeter,meterTitle,meterNote} from './smart-pm-drawing.mjs';
import {drawSmartNetwork} from './smart-network-drawing.mjs';
import {avrDriveDisplay,inputControlDisplay} from './smart-avr.mjs';

const fn={ТИ:'TI',ТС:'TS',ТУ:'TU'};
const ports={ulp:'SMART_ULP',rtu:'SMART_RTU',di:'SMART_DI',do:'SMART_DO',tcp:'SMART_TCP',ethernet:'SMART_TCP',ethercat:'SMART_ECAT'};
const clean=s=>String(s??'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/[–—]/g,'-').replace(/\s+/g,' ').trim();
const join=(xs,sep=' · ')=>xs.map(clean).filter(Boolean).join(sep);
const count=(rows,port)=>rows.reduce((n,r)=>n+(r.port===port?r.qty:0),0);
const channelCounts=rows=>({di:count(rows,'di'),do:count(rows,'do'),rtu:count(rows,'rtu')});
const signals=rows=>Object.keys(fn).filter(key=>rows.some(r=>r.signals?.split(',').some(t=>t.trim()===key)));
const human=id=>id&&!/^smart-[\da-f-]{30,}$/i.test(id)&&!id.startsWith('[')&&id.length<=18?id:'';
const statusLabels={missing:'Нет шлюза',missingIfm:'Нет места IFM',ambiguous:'Выбрать GW',
 invalid:'Проверить GW',unassigned:'Нет панели',crossPanel:'IFM в другой панели'};
const hasKm=r=>/(\bKM\b|КМ)/u.test(r.name||'');
const relay=r=>r.port==='do'&&/реле|(?:^|\s)K(?:\s|$)/i.test(r.via||'');
const sum=(list,key)=>list.reduce((v,o)=>v+(o[key]||0),0);

function activePanels(p,ids){
 if(!ids)return p.columns;
 if(!Array.isArray(ids)||new Set(ids).size!==ids.length)throw Error('Проверьте список панелей фасада.');
 const first=p.columns.findIndex(c=>c.id===ids[0]);
 const selection=p.columns.slice(first,first+ids.length);
 if(selection.length!==ids.length||selection.some((c,i)=>c.id!==ids[i]))throw Error('Выберите соседние панели в порядке компоновки.');
 return selection;
}
function panelPlan(c,model,routing){
 const panel=model.panels.find(a=>a.id===c.id),plan=routing.panels.find(a=>a.id===c.id);
 if(!panel||!plan)throw Error('Проверьте привязку панели '+c.id+' к ведомости сигналов.');
 const extras=model.extras.filter(e=>e.active!==false&&e.panelId===c.id);
 const byType=t=>extras.filter(e=>e.type===t),gateways=plan.gateways.map((gw,i)=>{
  const fallback='GW-'+(panel.index+1)+(plan.gateways.length>1?'.'+(i+1):'');
  return {...gw,tag:human(gw.id)||fallback};
 });
 const others=extras.filter(e=>!['gw101','gw102','io','km'].includes(e.type));
 const km=byType('km').flatMap(e=>Array.from({length:e.qty},(_,i)=>({e,i})));
 const io=byType('io');
 const width=columnWidth(c);
 const batch=Math.max(1,Math.floor((width-56)/270)),kmBatch=Math.max(1,Math.floor((width-132)/133));
 return {c,panel,plan,gateways,extras,others,km,io,width,batch,kmBatch,
  headRows:Math.max(1,Math.ceil((gateways.length+others.length)/batch)),kmRows:Math.ceil(km.length/kmBatch)};
}

// A pure shape source shared by web svg() and the AutoCAD drawingScript() emitter.
// panelIds selects a contiguous run without renumbering or re-laying out its devices.
export function smartFacadeDrawing(project,{panelIds,model,withNetwork=false,directIO=false,diagramOverflow=false}={}){
 const p=clone(project);
 normalizeColumns(p);
 const cols=activePanels(p,panelIds);
 diagramOverflow=diagramOverflow&&withNetwork&&p.settings.smartPanel;
 const solids=buildCabinetView(p,buildGeometry(p,{diagramOverflow}));
 // Coordinates and links must come from the same snapshot, including after a
 // move when the caller still holds a schedule referencing mutable devices.
 const schedule=withNetwork||!model?signalSchedule(p,solids.communications):model;
 const routing=schedule.routing??planSmartPanels(schedule.panels,schedule.extras,{reservePct:p.settings.smartReservePct??20});
 const contexts=cols.map(c=>panelPlan(c,schedule,routing));
 const mounting={rails:[],items:[],unplaced:[],reservePct:routing.assumptions.reservePct,planningOnly:true};
 const LEFT=80,TOP=172+(withNetwork?190:0)+Math.max(1,...contexts.map(a=>a.headRows))*104;
 const BOTTOM=TOP+solids.height,KM_TOP=BOTTOM+98,IO_TOP=KM_TOP+Math.max(0,...contexts.map(a=>a.kmRows))*83;
 const origin=cols[0]?.x??0,span=sum(contexts,'width');
 let END=IO_TOP+176;
 const g=drawing(Math.max(700,span)+2*LEFT,END+178);
 const panels=[],cards=[],contacts=[],branches=[],paths=[],linkStates=[],warnings=[];
 const counts={di:0,do:0,rtu:0};
 const pending=schedule.panels.filter(a=>!a.id).map(a=>({section:a.section??null,
   deviceIds:a.devices.map(b=>b.d.id),...channelCounts(a.rows),rows:a.rows.map(r=>({...r}))}));
 const smart={panelIds:cols.map(c=>c.id),panels,cards,contacts,branches,paths,linkStates,counts,warnings,
  unassigned:pending,mounting,network:null,reservePct:routing.assumptions.reservePct,unit:'mm',originX:origin};
 Object.assign(g,{layout:true,objectLabels:new Map(),dimensions:[],frontBounds:{left:LEFT,top:TOP,bottom:BOTTOM},smart});
 const xx=x=>LEFT+x-origin;
 const yy=y=>BOTTOM-y;
 const bounds=b=>({x:xx(b.x)-b.w/2,y:yy(b.y)-b.h/2,w:b.w,h:b.h});
 const rect=(box,layer='SMART_FRAME',id=null)=>g.rect(box.x,box.y,box.w,box.h,layer,id);
 const line=(x,y,x2,y2,layer='SMART_FRAME',id=null)=>{
  if(Math.abs(x2-x)+Math.abs(y2-y)>1e-6)g.line(x,y,x2,y2,layer,id);
 };
 function txt(x,y,w,value,size=17,layer='SMART_TEXT',id=null){
  let s=clean(value);
  if(!s||!(w>0))return;
  // Shrink horizontally before clipping an exceptionally long user-entered label.
  const limit=Math.max(1,Math.floor(w/(size*.54)));
  if(s.length>limit)s=limit<5?s.slice(0,limit):s.slice(0,limit-3)+'...';
  const factor=Math.min(1,w/(Math.max(1,s.length)*size*.87));
  g.text(x+w/2,y,s,size,layer,id,true,factor);
 }
 function dash(x,y,x2,y2,layer,id,step=12){
  const length=Math.hypot(x2-x,y2-y);
  if(!length)return;
  const n=Math.max(1,Math.ceil(length/step));
  for(let i=0;i<n;i++){
   const a=i/n,b=(i+.58)/n;
   line(x+(x2-x)*a,y+(y2-y)*a,x+(x2-x)*b,y+(y2-y)*b,layer,id);
  }
 }
 function dashedBox({x,y,w,h},layer,id){
  const first=g.shapes.length;
  for(const [a,b,c,d] of [[x,y,x+w,y],[x+w,y,x+w,y+h],[x+w,y+h,x,y+h],[x,y+h,x,y]])dash(a,b,c,d,layer,id,18);
  cadPath(g,first,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],{pitch:18,closed:true,role:'outline'});
 }
 function path(ctx,id,port,points,{qty=1,target=null,open=false,via='',status=null,...meta}={}){
  const layer=ports[port],coords=points.filter(([x,y],i)=>!i||x!==points[i-1][0]||y!==points[i-1][1]);
  if(!layer||coords.length<2||(withNetwork&&['rtu','tcp','ethercat'].includes(port)))return;
  paths.push({panelId:ctx.c.id,id,port,layer,points:coords,qty,target,open,via,status,...meta});
 }
 // Emit the same final polyline in SVG and CAD, after all occupied lanes are known.
 function drawPath({id,layer,points:coords,open,...meta}){
  const start=g.shapes.length;
  for(let i=1;i<coords.length;i++){
   const [x,y]=coords[i-1],[u,v]=coords[i];
   // A broken end means a requirement, not a confirmed connection.
   if(meta.projectedOnly||open&&i===coords.length-1)dash(x,y,u,v,layer,id);
   else line(x,y,u,v,layer,id);
  }
  cadPath(g,start,coords,{pitch:meta.projectedOnly||open?12:0,openEnd:open});
  // Verified non-crossing DI fans land on narrow real IO32 footprints.
  // A 4 mm white overlay there would erase adjacent 1 mm terminal strokes.
  if(meta.bundle?.paired&&g.shapes[start]?.cadPolyline)g.shapes[start].cadPolyline.halo=0;
  if(meta.linkId)for(let i=start;i<g.shapes.length;i++)g.shapes[i].signalId=meta.linkId;
 }
 function chips(x,y,width,keys,size,id){
  if(!keys.length)return;
  const gap=Math.min(4,width*.045);
  const w=Math.min(size*2.7,(width-gap*(keys.length-1))/keys.length);
  const start=x+(width-keys.length*w-(keys.length-1)*gap)/2;
  for(let i=0;i<keys.length;i++){
   const a=start+i*(w+gap),h=size*1.50;
   rect({x:a,y:y-h/2,w,h},'SMART_'+fn[keys[i]]+'_FILL',id);
   txt(a+1,y,w-2,keys[i],size,'SMART_CHIP_TEXT',id);
  }
 }
 function addCard(ctx,kind,id,bbox,rows,opts={}){
  const card={kind,id,bbox,panelId:ctx.c.id,section:ctx.c.section,physical:false,deviceId:null,
   ...channelCounts(rows),signals:signals(rows).join(', '),rows:rows.map(r=>({...r})),...opts};
  cards.push(card);g.objectLabels.set(id,card.name||id);
  if(kind!=='ifm'){
   branches.push({id,panelId:card.panelId,di:card.di,do:card.do,rtu:card.rtu,signals:card.signals,
    deviceId:card.deviceId,extraId:card.extraId??null,rail:card.rail??null});
   for(const k of Object.keys(counts))counts[k]+=card[k];
  }
  return card;
 }
 // A paired or recommended GW counts only if the graph actually carries
 // this source to that exact segment and port. Never infer it from the label.
 const connection=r=>smart.network?.byDevice?.[r?.deviceId]??smart.network?.byExtra?.[r?.extraId];
 function pathOk(r){
  if(!smart.network?.columnRouting)return Boolean(r?.gatewayId&&['local','explicit'].includes(r.status));
  const live=connection(r);
  return Boolean(r?.gatewayId&&live?.gatewayId===r.gatewayId&&live.status!=='missing'&&
   live.port===r.port&&[1,2].includes(live.port)&&live.segmentId);
 }
 function status(ctx,r){
  if(!r)return '';
  const connected=connection(r);
  if(smart.network?.columnRouting&&pathOk(r))return connected.gatewayLabel+'/P'+connected.port+' · проект';
  if(connected?.gatewayLabel)return connected.gatewayLabel+(connected.status==='estimate'?' · проект':'')+(connected.crossPanel?' · другая панель':'');
  if(r.status==='crossPanel')return 'IFM: '+(r.ifmPanelName||r.ifmPanelId||'?');
  if(pathOk(r))return ctx.gateways.find(gw=>gw.id===r.gatewayId)?.tag||'Проверить GW';
  return statusLabels[r.status]||'Уточнить';
 }
 function link(ctx,card,r){
  if(!r)return;
  const gatewayId=pathOk(r)?r.gatewayId:null;
  Object.assign(card,{gatewayId,status:r.status,ifmPanelId:r.ifmPanelId??null,ifmPanelName:r.ifmPanelName??null,
   gatewayTag:gatewayId?status(ctx,r):null});
  linkStates.push({id:card.id,panelId:ctx.c.id,status:r.status,gatewayId});
 }
 if(!contexts.length){
  txt(40,100,g.width-80,'Нет физических панелей для фасада',28,'SMART_WARN');
  return g;
 }
 const whole=panelIds==null||cols.length===p.columns.length;
 const index=contexts[0].panel.index+1,last=contexts.at(-1).panel.index+1;
 txt(LEFT,23,span,join(['УМНЫЙ ЩИТ',index===last?'ПАНЕЛЬ '+index:'ПАНЕЛИ '+index+'–'+last,
  p.name||'НКУ'],'   /   '),Math.min(32,span/26),'SMART_HEAD');
 const ifmByDevice=new Map();
 for(const host of schedule.panels)for(const rail of host.rails??[]){
  rail.devices.forEach((d,i)=>ifmByDevice.set(d.id,{host:host.name,panelId:host.id,
   tag:'IFM '+(host.index+1)+'.'+(rail.slot>=44?'У'+(1+(rail.slot-44)/7):rail.slot+1)+'.'+(i+1),slot:rail.slot,index:i+1}));
 }
 // The native template offsets ACB doors and centres partial rows of CCBs differently
 // from the generic 3D view. Invert only the documented local annotation offsets;
 // an APPARATUS_MARK text insertion point is never a device centre by itself.
 // This projection plans its own gateways after collecting the exact plate obstacles.
 const native=nativeFacadeDrawing(clone(p),{showAutomationInternal:true,includeGateways:false}),marks=new Map(native.shapes
  .filter(s=>s.layer==='APPARATUS_MARK'&&s.type==='text').map(s=>[s.id,s]));
 const byId=new Map(solids.solids.filter(s=>s.category==='device').map(s=>{
  const d=p.devices.find(d=>d.id===s.id),c=p.columns.find(a=>a.id===d?.columnId),m=marks.get(s.id);
  if(!d||!c||!m)return [s.id,s];
  let x=m.x-native.frontBounds.left,y=m.y-native.frontBounds.top;
  const small=['CCB100','CCB160','CCB250'].includes(d.frame),large=['CCB400','CCB630'].includes(d.frame);
  const acb=d.kind==='breaker'&&!d.customSize&&[3,4].includes(d.poles)&&
   (d.frame==='ACB3'?c.width===1200:c.width===700&&(d.frame==='ACB1'||d.frame==='ACB2'&&(d.mount==='drawout'||d.poles===3)));
  if(d.motorChain?.inline||s.modular)y+=59;
  else if(acb){x-=d.frame==='ACB3'?65:0;y+=({ACB1:450,ACB2:600,ACB3:650})[d.frame]/2-33;}
  else if(c.width===700&&[3,4].includes(d.poles)&&!d.customSize&&(small||large)){
   const h=small?161:256;
   if(d.orientation==='horizontal'){x-=h/2+22;y-=7;}else y+=h/2+12;
  }else if(m.size!==27)return [s.id,s];
  return [s.id,{...s,x,y:solids.height-y}];
 }));
 const plateHeight=part=>{const h=part.name.match(/^MP_SPC\d+_\dP_(\d+)M_H$/);return part.name==='MP_Mf_3M'?150:part.name==='MP_SPC250_V'?250:h?Number(h[1])*50:0;};
 const exactPlates=native.shapes.flatMap(s=>{if(s.type!=='insert')return [];const h=plateHeight(s);if(!h)return [];return [{category:'plate',x:s.x-native.frontBounds.left+300,y:solids.height-(s.y-native.frontBounds.top+h/2),w:600,h}];});
 Object.assign(mounting,planSmartMounting(p,{...solids,solids:[...solids.solids,...byId.values(),...exactPlates]},{...schedule,routing},{diagramOverflow}));
 if(withNetwork)smart.network=planSmartNetwork(p,{...schedule,routing},mounting);
 const outside=new Set();
 if(diagramOverflow){
  for(const item of [...solids.solids.filter(b=>b.category==='ifm'),...mounting.rails])if(item.y<0){
   outside.add(item.panelId??item.id);
   END=Math.max(END,yy(item.y)+255);
  }
  g.height=END+178;
  for(const n of smart.network.nodes)if(n.railSlot>=44){
   Object.assign(n,{diagramOnly:true,placed:false,proposed:true});
   if(n.kind==='ifm')n.label=ifmByDevice.get(n.deviceId)?.tag??n.label;
   for(const e of smart.network.links)if(!e.open&&(e.from===n.id||e.to===n.id))Object.assign(e,{status:'estimate',proposed:true});
  }
 }
 const discrete=discreteIndex(smart.network);
 const compactIO=directIO||p.settings.smartRtuMode==='column'||p.settings.smartAutomationPolicy===2;
 const commands=motorCommandGroups(smart.network?.links.filter(q=>compactIO||q.ioCardId));
 for(const ctx of contexts){
  const {c,panel,plan,gateways,others,km,width,batch,kmBatch}=ctx;
  const x=xx(c.x),right=x+width,main=xx(mainFrameX(c)),center=main+c.width/2,id=c.id;
  const planCounts=channelCounts(panel.rows);
  const localIO=smart.network?.nodes.filter(n=>n.panelId===id&&n.kind==='io')??[];
  const stationCount=plan.ioSelection?.stationCount??(withNetwork?localIO.length:plan.ioStations);
  const estimated=stationCount>plan.ioStations;
  const stationPlaced=localIO.filter(n=>n.placed).length;
  const spaces=frameParts(c).filter(([w])=>w>0);
  const outer=(w,n)=>n?Math.min(155,24+5.5*(n-1),Math.max(31,w-85)):0;
  const clearance={di:outer(spaces[0][0],plan.di),do:outer(spaces.at(-1)[0],plan.do)};
  const panelBox={x,y:TOP,w:width,h:solids.height};
  const info={id,panelId:id,bays:[],index:panel.index,section:c.section,name:panel.name,bbox:panelBox,mainX:main,
   mainWidth:c.width,counts:planCounts,ioStations:stationCount,ioSpecified:plan.ioStations,stationPlaced,gateways:gateways.map(o=>({...o})),
   warnings:plan.warnings.slice(),rackCount:panel.rails?.length??0};
  g.objectLabels.set(id,panel.name);
  panels.push(info);
  const addWarn=s=>{info.warnings.push(s);warnings.push(panel.name+': '+s);};
  if(outside.has(id)){
   const note='Условное размещение · место уточнить';
   addWarn(note);
   // Keep the warning clear of the dry contact leads on the first KM row.
   txt(main+60,BOTTOM+53,c.width-120,note,18,'SMART_WARN',id);
   mounting.unplaced.push({panelId:id,name:panel.name,reason:note,qty:1});
  }
  const mounted=withNetwork?mounting.items.filter(a=>a.panelId===c.id&&a.type==='gw'&&a.gatewayId):[];
  const terminal=new Map(),topItems=[...gateways.filter(gw=>mounted.filter(a=>a.gatewayId===gw.id).length<gw.qty).map(gw=>({gw})),...others.map(e=>({e}))];
  const autoAvr=smart.network?.nodes.find(a=>a.kind==='avr'&&a.panelId===id&&a.cardId==='avr:'+id&&a.proposed);
  if(autoAvr)topItems.push({avr:autoAvr});
  const trackTop=TOP-31;
  if(!topItems.length){
   const note=mounted.length?'Шлюз на DIN-рейке':plan.rtu?'Modbus RTU':stationCount?'IO200 · дискретные сигналы по EtherCAT':'Нет назначенных шлюзов и приборов';
   txt(x+22,TOP-92,width-44,note,19,plan.rtu?'SMART_WARN':'SMART_MUTED',id);
  }
  let rtuSeq=0;
  const extraRoutes=plan.routes.filter(r=>r.source==='extra');
  for(const [i,item] of topItems.entries()){
   const row=Math.floor(i/batch),inRow=Math.min(batch,topItems.length-batch*row);
   const w=Math.min(315,(width-48)/inRow-20),h=72;
   const cell={x:x+(width-inRow*(w+20))/2+(i%batch)*(w+20)+10,y:TOP-136-row*104,w,h};
   if(item.avr){
    const n=item.avr,key=n.cardId;
    addCard(ctx,'avr',key,cell,[{name:'Локальный АВР',port:n.interface,signals:'ТС',via:'Модель и интерфейс проверить'}],
     {name:n.label,ref:n.ref,physical:false,provisional:true,status:n.status,port:n.interface,commandsEnabled:false});
    rect(cell,'SMART_TCP_FILL',key);
    txt(cell.x+4,cell.y+17,w-8,'АВР · '+n.ref,17,'SMART_HEAD',key);
    txt(cell.x+4,cell.y+41,w-8,n.interface==='tcp'?'Modbus TCP':'Интерфейс не задан',14,'SMART_TCP',key);
    txt(cell.x+4,cell.y+60,w-8,'Локальный АВР',12,'SMART_MUTED',key);
    continue;
   }
   const {gw,e}=item;
   const key=gw?'gateway:'+gw.id:'extra:'+(e.id||e.index);
   const r=e?.port==='rtu'?extraRoutes[rtuSeq++]:null;
   const rows=gw?[]:[{...e.spec,port:e.port,qty:e.qty}];
   const boxLayer=gw?'SMART_RTU':ports[e.port]||'SMART_IO';
   const label=gw?join([gw.tag,gw.ref]):e.spec.ref||e.spec.name;
   const badge=addCard(ctx,gw?'gateway':'extra',key,cell,rows,{name:label,qty:gw?.qty??e.qty,
    extraId:gw?.id??e.id??null,port:gw?'gateway':e.port,ref:gw?.ref||e?.spec.ref||null});
   link(ctx,badge,r);
   rect(cell,gw?'SMART_RTU_FILL':'SMART_CARD_FILL',key);
   txt(cell.x+4,cell.y+17,w-8,join([label,badge.qty>1?'× '+badge.qty:'']),17,boxLayer,key);
   if(gw){
    txt(cell.x+4,cell.y+42,w-8,'SystemeGate 100 · 1 RJ45',14,'SMART_TEXT',key);
    txt(cell.x+4,cell.y+60,w-8,gw.invalid?'Шлюз не назначен':(smart.network?smart.network.nodes.filter(n=>n.kind==='gateway'&&n.panelId===c.id&&n.gatewayId===gw.id).reduce((n,x)=>n+(x.rtuCount??0),0):gw.nodes)+' RTU',12,gw.invalid?'SMART_WARN':'SMART_MUTED',key);
    terminal.set(gw.id,{x:cell.x+w/2,y:cell.y+h});
    const tx=cell.x+w*.18;
    path(ctx,key,'tcp',[[tx,cell.y],[tx,cell.y-17]],{open:true,status:'uplink'});
    txt(tx+4,cell.y-14,w*.78,'Ethernet / Modbus TCP',11,'SMART_TCP',key);
   }else{
    txt(cell.x+4,cell.y+41,w-8,join([e.spec.signals,links[e.port]]),14,boxLayer,key);
    txt(cell.x+4,cell.y+60,w-8,r?status(ctx,r):'Не размещён',13,r&&!pathOk(r)?'SMART_WARN':'SMART_MUTED',key);
    if(r&&pathOk(r)&&terminal.has(r.gatewayId)){
     const gwAt=terminal.get(r.gatewayId),yy=cell.y+h+9;
     path(ctx,key,'rtu',[[cell.x+w/2,cell.y+h],[cell.x+w/2,yy],[gwAt.x,yy],[gwAt.x,gwAt.y]],{target:r.gatewayId,qty:r.qty,status:r.status});
    }
   }
  }
  // The cabinet envelope and all frame parts use the source width, including left and right cable bays.
  rect(panelBox,'SMART_FRAME',id);
  let frameX=x;
  for(const [w,part] of frameParts(c)){
   if(!w)continue;
   if(part!=='main')info.bays.push({kind:part,x:frameX,w,y:TOP,h:solids.frameHeight,panelId:id});
   const near=frameX+13,far=frameX+w-13;
   rect({x:frameX+3,y:TOP+5,w:w-6,h:91},'SMART_HEADER_FILL',id);
   rect({x:near,y:TOP+103,w:w-26,h:solids.frameHeight-108},'SMART_FRAME',id);
   rect({x:frameX,y:BOTTOM-solids.plinthHeight,w,h:solids.plinthHeight},'SMART_PANEL_FILL',id);
   for(const xx of [frameX+4,frameX+w-10]){
    for(const dy of [188,800,1412,2024])rect({x:xx,y:TOP+dy,w:6,h:34},'SMART_MUTED',id);
   }
   for(let j=0;j<=32;j++)line(near,TOP+300+j*50,near+(j%4?5:10),TOP+300+j*50,'SMART_MUTED',id);
   if(part==='main'){
    txt(frameX+30,TOP+33,w-60,join([panel.name,'Секция '+c.section,id]),26,'SMART_HEAD',id);
    txt(frameX+30,TOP+72,w-60,columnLabel(p,c),17,'SMART_TEXT',id);
   }else txt(frameX+12,TOP+49,w-24,part==='bus'?'Шины':'Кабели',18,'SMART_MUTED',id);
   const ds=frameX===x?Math.max(22,clearance.di+8):22;
   const de=frameX+w===right?Math.max(22,clearance.do+8):22;
   txt(frameX+ds,BOTTOM-48,w-ds-de,w+' мм',18,'SMART_MUTED',id);
   frameX+=w;
  }
  const solidsHere=solids.solids.filter(s=>s.id===id);
  // Native plates carry the same insertion points as the production facade, including its 100 mm correction.
  for(const part of native.shapes){
   if(part.layer==='SMART_CONTACT'){
    // Native inserts keep their real footprints; old vector facades have an
    // extra 5 mm window inside each 9 mm contact. Do not count it twice.
    const z=part.envelope??part;
    if(!(z.w>5&&z.h>20))continue;
    const at=xx(z.x-native.frontBounds.left),y=TOP+z.y-native.frontBounds.top;
    if(at<main||at>=main+c.width)continue;
    const prev=contacts.filter(o=>o.deviceId===part.id).length;
    const key=part.key??panel.devices.find(o=>o.d.id===part.id)?.rows.filter(r=>r.contactKey)[prev]?.contactKey;
    const name=({dk:'ДК',sk:'СК',mx:'MX'})[key]??'';
    const b={x:at,y,w:z.w,h:z.h};
    contacts.push({deviceId:part.id,panelId:id,key,ref:part.ref??null,bbox:b});
    rect(b,'SMART_CONTACT',part.id);
    // Two vertical letters remain legible on a 9 mm wide auxiliary.
    for(const [j,l] of [...name].entries())txt(at+.9,y+z.h*.5+(j-.5)*11,z.w-1.8,l,8,'SMART_TEXT',part.id);
    for(const t of [y+8,y+z.h-8])rect({x:at+z.w/2-1.6,y:t-1.6,w:3.2,h:3.2},'SMART_CONTACT',part.id);
    continue;
   }
   if(part.type!=='insert')continue;
   const at=xx(part.x-native.frontBounds.left),y=TOP+part.y-native.frontBounds.top;
   if(at<main||at>=main+c.width)continue;
   const h=plateHeight(part);
   if(h)rect({x:at,y,w:600,h},'SMART_RACK_FILL',id);
  }
  for(const did of c.devices){
   const pos=byId.get(did),d=p.devices.find(q=>q.id===did);
   if(pos&&d?.motorChain?.inline){
    const cx=xx(pos.x)+200,cy=yy(pos.y);
    rect({x:cx-17.5,y:cy-75,w:35,h:150},'SMART_MUTED',did);
    drawInlineKM(g,d,cx,cy,true);
   }
  }
  for(const s of solidsHere){
   if(s.category==='door'&&s.individual)rect(bounds(s),'SMART_MUTED',id);
   if(s.category==='dinRail'){
    const b=bounds(s);
    // Ends of DIN rails remain visible even with an opaque instrument legend.
    const hosted=solids.solids.filter(t=>t.y===s.y&&(t.category==='ifm'&&t.id===id||t.category==='device'&&t.modular&&c.devices.includes(t.id)));
    if(withNetwork&&s.communication)hosted.push(...mounting.items.filter(a=>a.panelId===id&&a.sharedIfm&&Math.abs(a.y-s.y)<.05));
    if(!s.communication&&hosted.length){
     const n=byId.get(hosted[0].id);
     if(n)b.y=yy(n.y)-b.h/2;
    }
    const lo=hosted.length?Math.min(...hosted.map(t=>xx(t.x)-t.w/2)):b.x+b.w;
    const hi=hosted.length?Math.max(...hosted.map(t=>xx(t.x)+t.w/2)):b.x+b.w;
    for(const dy of [0,b.h]){
     line(b.x,b.y+dy,lo,b.y+dy,'SMART_MUTED',id);
     line(hi,b.y+dy,b.x+b.w,b.y+dy,'SMART_MUTED',id);
    }
    const rem=b.x+b.w-hi;
    if(rem>79){
     const note=!s.communication&&rem>255&&hosted.length===1?panel.devices.find(a=>a.d.id===hosted[0].id):null;
     if(note){
      const info=channelCounts(note.rows),dev=note.d;
      txt(hi+2,b.y-14,rem-4,join([dev.frame,dev.poles+'P',dev.catalogCode]),13,'SMART_HEAD',id);
      txt(hi+2,b.y+b.h+14,rem-4,join([info.di?info.di+' DI':'',info.do?info.do+' DO':'',note.rows.some(relay)?'через K':'']),13,'SMART_TEXT',id);
     }
     txt(hi+2,b.y+b.h/2,rem-4,s.communication?'DIN / IFM':'DIN 35',12,'SMART_MUTED',id);
    }
   }
  }
  // Geometry is immutable. No speculative site coordinates for a missing apparatus, gateway or relay.
  const entries=[];
  const overlaps=new Set();
  for(const a of panel.devices){
   const {d}=a,b=byId.get(d.id),rows=a.rows.filter(q=>!q.kmId);
   if(!b){addWarn((d.name||d.id)+': аппарат отсутствует на физическом фасаде');continue;}
   const box=bounds(b);
   const r=plan.routes.find(v=>v.deviceId===d.id);
   const rail=ifmByDevice.get(d.id);
   const card=addCard(ctx,'device',d.id,box,rows,{deviceId:d.id,device:{...d},name:d.name||d.id,frame:d.frame,
    physical:true,modular:!!b.modular,rail:rail?.tag||null,mode:a.mode,reason:a.reason||'',status:r?.status??(rows.length?'discrete':'off')});
   card.contacts=contacts.filter(q=>q.deviceId===d.id);
   card.avrDrive=avrDriveDisplay(p,d);
   card.inputControl=smart.network?.nodes.find(n=>n.kind==='device'&&n.deviceId===d.id)?.inputControl??inputControlDisplay(p,d,smart.network);
   if(a.remote?.mode){
    card.controlMode=a.remote.mode;
    card.automated=!!a.remote.automated;
    card.projectedOnly=!!a.remote.projectedOnly;
    card.motorRef=a.remote.motor?.blocked?null:a.remote.motor?.ref||null;
    if(card.projectedOnly)addWarn(card.name+': ТУ только в резерве. '+(a.remote.reasons||[]).join(' '));
   }
   link(ctx,card,r);
   for(const e of entries){
    const q=e.box;
    if(Math.min(box.x+box.w,q.x+q.w)-Math.max(box.x,q.x)>.1&&
       Math.min(box.y+box.h,q.y+q.h)-Math.max(box.y,q.y)>.1){
     overlaps.add(d.id);overlaps.add(e.a.d.id);
    }
   }
   entries.push({a:{...a,rows},b,box,r,card,rail});
   const km=a.rows.find(q=>q.kmId);
   if(km){
    const part=d.motorChain.contactor;
    const body=bounds({...b,x:b.x+200,w:part.h,h:part.w});
    addCard(ctx,'km',km.kmId,body,[km],{name:km.position,physical:true,sourceDeviceId:d.id,status:'discrete'});
    txt(body.x+body.w*.29,body.y+body.h+13,body.w*.71,'ТС · 1 DI',12,'SMART_DI',km.kmId);
   }
  }
  if(overlaps.size)addWarn('Наложение аппаратов: '+[...overlaps].join(', ')+'. Проверьте компоновку.');
  const sg=solidsHere.filter(b=>b.category==='ifm');
  for(const b of sg){
   const key='rail:'+b.deviceId,box=bounds(b),item=ifmByDevice.get(b.deviceId);
   const dev=p.devices.find(d=>d.id===b.deviceId);
   addCard(ctx,'ifm',key,box,[],{deviceId:b.deviceId,name:item?.tag||'IFM',physical:true,sourcePanelId:dev?.columnId,device:{...dev}});
   const assetAt=box.y+box.h/2+(IFM_FRONT.maxY+IFM_FRONT.minY)/2;
   g.shapes.push({type:'insert',name:SMART_IFM_BLOCK,layer:'SMART_IFM_BLOCK',x:box.x,y:assetAt,sx:1,sy:1,angle:0,id:key});
   // The mounting placeholder is 96 mm. Connect the web face at the same
   // upper and lower edges as the actual IFM insert in the drawing.
   const faceHeight=IFM_FRONT.maxY-IFM_FRONT.minY;
   rect({...box,y:assetAt-IFM_FRONT.maxY,h:faceHeight},'SMART_IFM_WEB',key);
   for(const [j,l] of ['I','F','M'].entries())txt(box.x+1,box.y+12+j*16.5,box.w-2,l,11,'SMART_IFM_WEB',key);
   txt(box.x+.5,box.y+63,box.w-1,item?.index,10,'SMART_IFM_WEB',key);
   txt(box.x+.5,box.y+82,box.w-1,b.deviceId,7,'SMART_IFM_WEB',key);
   if(!withNetwork&&dev?.columnId&&dev.columnId!==id)txt(box.x+.5,box.y+106,box.w-1,dev.columnId,7,'SMART_WARN',key);
  }
  const railNotes=[];
  for(const r of mounting.rails.filter(r=>r.panelId===id)){
   const box=bounds(r),key='auto-rail:'+id+':'+r.slot;
   if(!r.sharedIfm){dashedBox(box,'SMART_MOUNT',key);line(box.x+4,box.y+box.h/2,box.x+box.w-4,box.y+box.h/2,'SMART_MOUNT',key);}
   // Leave the actual RTU approach clear at the end of the rail. The
   // reserve must stay legible on a 12-IFM rail, not turn into 'запас ...'.
   const dense=r.sharedIfm&&r.ifmCount>8;
   const inset=dense?28:r.type==='gw'&&!r.sharedIfm?Math.min(85,box.w*.22):6;
   const railWidth=box.w-inset-6;
   const family=r.sharedIfm?[(r.hasGateway??r.type==='gw')?'GW':'','IFM',r.hasIO?'IO200':''].filter(Boolean).join(dense?'+':' + '):
    r.type==='gw'?'ШЛЮЗ / DIN':'IO200 / DIN';
   const railText=r.y<0?family:family+(dense?' ':' · ')+r.slot+'М · '+(dense?'зап.':'запас ')+r.reserveMM+' мм'+
    (r.separateSupplySpace?' · БП и клеммы отдельно':'');
   const onRail=mounting.items.filter(a=>a.panelId===id&&a.railSlot===r.slot);
   // Leave the approach above the actual DO slice open, not under its DIN title.
   const endDO=Math.max(0,...onRail.filter(a=>/^SM(21|31)/.test(a.code)).map(a=>bounds(a).x+a.w));
   const shift=withNetwork&&compactIO&&endDO?Math.min(railWidth*.55,Math.max(0,endDO+18-box.x-inset)):0;
   const titleW=railWidth-shift-(shift?Math.min(65,railWidth*.2):0);
   // A narrow DIN caption used to shrink below 2 mm on the drawing and
   // occupy the only clear approach above the IFM jumpers.
   if(withNetwork&&r.sharedIfm&&r.hasIO&&titleW<railText.length*6.6&&railNotes.length<2){
    railNotes.push({key,railText});
   }else txt(box.x+inset+shift,box.y+(shift?10:13),titleW,railText,Math.min(15,titleW/(railText.length*.55)),'SMART_MOUNT',key);
   for(const a of onRail){
    const b=bounds(a),aid=key+':'+a.uid;
    if(a.status==='space')dashedBox(b,'SMART_MOUNT',aid);else rect(b,'SMART_MOUNT_FILL',aid);
    const code=a.code.startsWith('SM21')?'DI':a.code.startsWith('SM31')?'DO':a.code.startsWith('SM110')?'ECAT':a.code==='SMTER0100'?'T':a.status==='space'?'рез.':'GW';
    const dry=code==='DI'||code==='DO';
    const compact=dry&&b.w<21;
    const cardLinks=smart.network?.links.filter(q=>q.ioCardId===aid)??[];
    const rows=cardLinks.map(q=>{
     const device=smart.network.nodes.find(n=>n.id===(q.kind==='di'?q.from:q.to));
     return {name:join([device?.label,q.contact]),port:q.kind,signals:q.signals,via:assignmentText(q,smart.network)};
    });
    if(dry){
     const n=a.channels??cardLinks[0]?.ioChannels;
     const used=cardLinks.reduce((count,r)=>count+r.qty,0);
     txt(b.x+.5,b.y+b.h*.27,b.w-1,code,compact?8:11,'SMART_MOUNT_NOTE',aid);
     if(n)txt(b.x+.5,b.y+b.h*.49,b.w-1,n,compact?8:11,'SMART_MOUNT_NOTE',aid);
     const ordinal=cardLinks[0]?.ioIndex;
     if(ordinal)txt(b.x+.5,b.y+b.h*.78,b.w-1,'№'+ordinal,compact?8:9,'SMART_MOUNT_NOTE',aid);
     if(n)rows.unshift({name:'Занято '+used+' из '+n,port:code.toLowerCase(),via:'Проектное распределение, не номера клемм'});
    }else txt(b.x+.5,b.y+b.h*.49,b.w-1,code,Math.min(14,b.w*.46),'SMART_MOUNT_NOTE',aid);
    cards.push({kind:'planned',id:aid,name:a.label,panelId:id,section:c.section,bbox:b,physical:true,provisional:true,rows,railSlot:r.slot,code:a.code,uid:a.uid,gatewayId:a.gatewayId,gatewayIndex:a.gatewayIndex,sharedIfm:a.sharedIfm,status:a.status,supplyNote:a.supplyNote,supplyConfirmed:a.supplyConfirmed});
   }
  }
  // Door overlay: a separate read-only meter per physical input, not a
  // second version of the breaker or an RTU endpoint on its IFM rail.
  for(const m of native.unplacedMeters??[])if(m.panelId===id)addWarn(meterTitle(m)+': '+m.reason);
  for(const m of native.pmMeters??[]){
   if(m.panelId!==id)continue;
   const box={x:xx(m.x-native.frontBounds.left),y:TOP+m.y-native.frontBounds.top,w:m.w,h:m.h};
   const conflict=cards.some(q=>q.panelId===id&&q.physical&&q.bbox&&box.x<q.bbox.x+q.bbox.w&&
    box.x+box.w>q.bbox.x&&box.y<q.bbox.y+q.bbox.h&&box.y+box.h>q.bbox.y);
   if(conflict){addWarn(meterTitle(m)+': наложение в проекции, проверить место на двери');continue;}
   const records=panel.rows.filter(r=>r.meterId===m.id);
   addCard(ctx,'pm',m.id,box,records,{name:meterTitle(m),ref:m.ref,sourceDeviceId:m.deviceId,meter:m,
    physical:true,provisional:true,doorMounted:true,status:'estimate',port:m.port,readOnly:true,commandsEnabled:false,supplyNote:meterNote});
   drawMeter(g,{...m,...box},'smart');
  }
  // Common mechanical row; establish independent routes to each signal endpoint.
  const rowOf=new Map();
  for(const e of entries){
   const coord=e.b.y;
   if(!rowOf.has(coord))rowOf.set(coord,[]);
   rowOf.get(coord).push(e);
  }
  const channels={di:[],do:[],rtu:[]};
  for(const q of cards.filter(q=>q.panelId===id&&q.kind==='km'&&q.physical)){
   const rr=q.rows[0],b=q.bbox,edge=discrete(q.id,rr)[0];
   const bottom=b.y+b.h;
   channels.di.push({source:q.id,startX:b.x+b.w*.2,startY:bottom,rowY:b.y,
    rowBottom:bottom,turnY:bottom+30,rr,edge});
  }
  const safety=cards.filter(q=>q.panelId===id&&q.physical).map(q=>q.bbox)
   .concat(contacts.filter(q=>q.panelId===id).map(q=>q.bbox));
  for(const row of rowOf.values()){
   row.sort((a,b)=>a.b.x-b.b.x);
   const bodies=row.flatMap(e=>[e.box,...e.card.contacts.map(q=>q.bbox)]);
   const hi=Math.min(...bodies.map(b=>b.y)),lo=Math.max(...bodies.map(b=>b.y+b.h));
   const groups={di:[],do:[],rtu:[]};
   for(const e of row){
    const {d,rows}=e.a,b=e.box;
    for(const port of ['di','do','rtu']){
     const records=rows.filter(q=>q.port===port).flatMap(rr=>discrete(d.id,rr).flatMap(edge=>{
      if(!commands.has(edge?.id))return [{rr,edge}];
      const combined=commands.get(edge.id);
      return combined?[{rr:{...rr,name:combined.contact,via:combined.via},edge:combined}]:[];
     }));
     for(const [i,{rr,edge}] of records.entries()){
      if(port==='rtu'&&(!pathOk(e.r)||!terminal.has(e.r.gatewayId)))continue;
      const aux=rr.contactKey&&e.card.contacts.find(o=>o.key===rr.contactKey);
      const at=aux?.bbox??b;
      const pos=(i+1)/(records.length+1);
      const fraction=aux ? .5 : port==='rtu'&&e.card.di ? .8 :
       e.card.rtu&&port==='di'?.46*pos:e.card.rtu&&port==='do'?.54+.46*pos:pos;
      const upper=port!=='do',startY=upper?at.y:at.y+at.h;
      groups[port].push({source:d.id,startX:at.x+at.w*fraction,startY,rowY:hi,rowBottom:lo,rr,r:e.r,edge});
     }
    }
   }
   for(const [port,list] of Object.entries(groups)){
    if(!list.length)continue;
    const upper=port!=='do',direction=upper?-1:1,edgeY=upper?hi:lo;
    // Use real free height, not the height of a hypothetical adjacent row.
    // Fan two facing dry bundles into opposite halves of a shared gap.
    const gap=Math.min(240,...safety.map(b=>upper?hi-b.y-b.h:b.y-lo).filter(v=>v>=0));
    const maxMargin=Math.max(2,Math.min(118,gap*.5-3));
    const base=Math.min(8,maxMargin*.45);
    const pitch=Math.min(5.5,(maxMargin-base)/Math.max(1,list.length-1));
    list.sort((a,b)=>port==='di'?a.startX-b.startX:b.startX-a.startX);
    for(const [i,r] of list.entries())channels[port].push({...r,turnY:edgeY+direction*(base+i*pitch)});
   }
  }
  const standalone=[];
  const kmW=Math.min(129,(width-114)/kmBatch-5),kmHalf=kmW/2;
  for(const [i,{e,i:no}] of km.entries()){
   const row=Math.floor(i/kmBatch),batchN=Math.min(kmBatch,km.length-row*kmBatch);
   const cell={x:x+width/2+(i%kmBatch-(batchN-1)/2)*(kmW+5)-kmHalf,
    y:KM_TOP+row*83+11,w:kmW,h:56};
   const fields=[{name:'Обратная связь KM',signals:'ТС',port:'di',qty:1,via:'IO200 / S250'},
    {name:'Команда KM',signals:'ТУ',port:'do',qty:1,via:'Промежуточное реле K'}];
   const key='km:'+(e.id||('legacy-'+e.index))+':'+(no+1);
   const name=join(['KM '+(i+1),human(e.id)]);
   addCard(ctx,'km',key,cell,fields,{name,extraId:e.id??null,instance:no+1,status:stationCount?'unassignedChannels':'required'});
   standalone.push({key,cell,name});
   channels.di.push({source:key,startX:cell.x+cell.w*.25,startY:cell.y,rowY:cell.y,turnY:cell.y-3-(i%kmBatch)*Math.min(3.5,6/Math.max(1,batchN-1)),rr:fields[0],edge:discrete(key,fields[0])[0]});
   channels.do.push({source:key,startX:cell.x+cell.w*.75,startY:cell.y+cell.h,rowY:cell.y,turnY:cell.y+cell.h+3+(batchN-1-i%kmBatch)*Math.min(3.5,6/Math.max(1,batchN-1)),rr:fields[1],edge:discrete(key,fields[1])[0]});
  }
  const ioMargins=45,ioGap=12,ioW=(width-2*ioMargins-2*ioGap)/3;
  const interfaces=[x+ioMargins,x+ioMargins+ioW+ioGap,right-ioMargins-ioW];
  const dryItems=safety.concat(standalone.map(o=>o.cell));
  const tailY=ctx.kmRows?KM_TOP+ctx.kmRows*83-3:BOTTOM+11;
  for(const key of ['di','do']){
   const list=channels[key],input=key==='di';
   if(!list.length)continue;
   const box={x:interfaces[input?0:2],y:IO_TOP+37,w:ioW};
   const free=Math.min(...dryItems.map(b=>input?b.x-x:right-(b.x+b.w)));
   const edgeSpace=Math.min(clearance[key],Math.max(25,free-12));
   const bindCount=new Set(list.map(r=>r.edge?.ioCardId).filter(Boolean)).size;
   const bindingSpace=Math.min(ioW*.38,bindCount*10+8);
   const compact=withNetwork&&!km.length&&plan.ioSelection&&compactIO;
   const localCards=cards.filter(c=>c.panelId===id);
   const fan=input&&compact?localInputs(list,{cards:localCards,main,width:c.width}):
    !input&&withNetwork&&!km.length&&list.some(r=>r.edge?.linkIds||r.edge?.automated)&&localOutputs(list,{
    cards:localCards,main,width:c.width,existing:paths.filter(q=>q.panelId===id),
    obstacles:dryItems.concat(g.shapes.filter(q=>q.type==='text'&&q.x>=main&&q.x<=main+c.width).map(q=>{
     const w=Math.max(8,q.size)*.9*q.text.length*(q.widthFactor||1),h=Math.max(8,q.size)*1.17;
     return {x:q.x-w/2,y:q.y-h/2,w,h};
    }))
   });
   const local=fan||(withNetwork&&compactIO&&sliceRoutes(list,{cards:localCards,main,width:c.width,input}));
   const missing=!!local&&local.some(q=>q.unplaced);
   info[key+'Binding']={space:bindingSpace,count:local?0:bindCount,direct:!!local&&!missing,missing};
   for(const {item:r,points,bundle,unplaced} of local||routeDiscrete(list,{input,left:x,right,box,yFree:tailY,edgeSpace,bindingSpace})){
    const e=r.edge;
    const target=e&&!e.open&&!unplaced?(input?e.to:e.from):!withNetwork&&plan.ioStations?'io:'+id:null;
    if(unplaced&&!input&&e?.automated){
     // Keep the command visible without implying that an unmounted
     // output slice (or an output in the next panel) is connected.
     const [sx,sy]=points[0];
     const next=Math.min(BOTTOM-solids.plinthHeight,...dryItems.filter(b=>b.y>sy&&sx>=b.x&&sx<=b.x+b.w).map(b=>b.y));
     const length=Math.min(88,next-sy-16);
     if(length>16){
      points[1]=[sx,sy+length];
      g.circle(sx,sy+length+5,5,'SMART_DO',r.source);
      const end=sy+length;
      const label=e.ioRef?'IO200 не размещён':'DO не назначен';
      const w=Math.min(175,Math.max(sx-main,main+c.width-sx)-22);
      const tx=sx>main+c.width/2?sx-w-12:sx+12;
      if(list.length===1&&!dryItems.some(b=>tx<b.x+b.w&&tx+w>b.x&&end-10<b.y+b.h&&end+10>b.y))
       txt(tx,end,w,(e.qty||1)+' DO · '+label,13,'SMART_DO',r.source);
     }
    }
    path(ctx,r.source,key,points,{qty:e?.qty??r.rr.qty,target,open:!target,via:r.rr.via,
     projectedOnly:!!(r.rr.projectedOnly||e?.projectedOnly),automated:!!(r.rr.automated||e?.automated),
     status:r.rr.projectedOnly||e?.projectedOnly?'reserve':e?.status??(target?'unassignedChannels':'required'),bundle,linkId:e?.id??null,
     contact:r.rr.name,contactKey:r.rr.contactKey??null,contactRef:r.rr.ref??e?.contactRef??null,
     ioCardId:e?.ioCardId??null,ioRef:e?.ioRef??null,ioIndex:e?.ioIndex??null,stationIndex:e?.stationIndex??null,
      ...(e?.linkIds?{linkIds:e.linkIds}:{}),channelFrom:e?.channelFrom??null,channelTo:e?.channelTo??null,channel:null,assignment:assignmentText(e,smart.network)});
   }
  }
  channels.rtu.sort((a,b)=>a.startY-b.startY);
  for(const [i,r] of channels.rtu.entries()){
   const step=(i+1)/(channels.rtu.length+1),track=right-(20+step*15),to=terminal.get(r.r.gatewayId);
   const turn=trackTop-step*22;
   path(ctx,r.source,'rtu',[[r.startX,r.startY],[r.startX,r.turnY],[track,r.turnY],[track,turn],[to.x,turn],[to.x,to.y]],
    {qty:r.rr.qty,target:r.r.gatewayId,status:r.r.status,via:r.rr.via});
  }
  for(const {cell,key,name} of standalone){
   rect(cell,'SMART_CARD_FILL',key);
   txt(cell.x+3,cell.y+13,cell.w-6,name,12,'SMART_HEAD',key);
   chips(cell.x+6,cell.y+37,cell.w-40,['ТС','ТУ'],11,key);
   rect({x:cell.x+cell.w-29,y:cell.y+27,w:20,h:19},'SMART_DO',key);
   txt(cell.x+cell.w-29,cell.y+36,20,'K',12,'SMART_DO',key);
  }
  const already=new Set();
  for(const {a,b,box,r,card,rail} of entries){
   const {d,mode,rows}=a;
   const {x:lx,y:ty,w,h}=box;
   if(overlaps.has(d.id)){
    const pos=[lx,ty].join('/');
    if(already.has(pos))continue;
    already.add(pos);
    rect(box,'SMART_WARN',d.id);
    txt(lx+1,ty+h/2,w-2,w<60?'!':'Наложение',Math.min(15,w*.6),'SMART_WARN',d.id);
    continue;
   }
   const ks=signals(rows),kmLinked=rows.some(hasKm);
   if(card.inputControl?.showLocalBadge&&!ks.includes('ТУ'))ks.push('ТУ');
   const wired=rows.filter(rr=>rr.port==='do'&&!hasKm(rr));
   const cmd=wired.length===2?'ВКЛ/ОТКЛ':wired.length?'MX ОТКЛ':'';
   const mod=rows.find(rr=>rr.port==='rtu');
   const conflict=Boolean(a.conflict&&d.comm&&mode!=='ti');
   const unresolved=Boolean(mod&&!pathOk(r));
   rect(box,'SMART_DEVICE_FILL',d.id);
   if(b.modular){
    // True 17.7 mm one-pole modules keep a vertical stack. Long names stay in the
    // interactive metadata. The main and KM feedback are separate logical branches.
    const inset=Math.min(2,w*.06),t=(at,value,size,layer='SMART_TEXT')=>txt(lx+inset,ty+h*at,w-2*inset,value,size,layer,d.id);
    const tag=clean(d.name||d.id),single=w<28;
    const match=single&&tag.match(/^([^\d]+)(\d.*)$/u);
    if(match){t(.08,match[1],7,'SMART_HEAD');t(.19,match[2],6.5,'SMART_HEAD');}
    else t(.105,tag,single?6:9.5,'SMART_HEAD');
    const rating=(modularReference(d)?.curve||d.curve||'')+d.rating+'А';
    t(single?.30:.26,rating,single?6:8.5);
    const own=rows.filter(rr=>rr.port==='di'&&!hasKm(rr));
    const total=count(own,'di');
    const contacts=total===2?'ДК/СК':own[0]?.contactKey==='dk'?'ДК':own[0]?.contactKey==='sk'?'СК':own[0]?.name;
    t(single?.43:.41,single&&total===2?'2 DI':contacts||'-',single?5.7:8,'SMART_DI');
    if(ks.includes('ТС'))chips(lx+inset,ty+h*.58,w-2*inset,['ТС'],single?7.2:8.4,d.id);
    if(kmLinked){
     t(.74,single?'KM/K':'KM · K',single?5.7:8,'SMART_DO');
     chips(lx+inset,ty+h*.90,w-2*inset,['ТУ'],single?7:8.4,d.id);
    }else t(.82,total?(single&&total===2?'I/O':total+' DI'):'—',single?5.7:8,'SMART_DI');
    continue;
   }
   const big=w>=240&&h>=210;
   const compact=w<90||h<125;
   const font=big?22:compact?12:14;
   const inner=w-8;
   const label=(fraction,value,size=font,layer='SMART_TEXT')=>txt(lx+4,ty+h*fraction,inner,value,size,layer,d.id);
   const legend=join([d.frame,d.rating!=null?d.rating+' А':''],' / ');
   const badgeSize=Math.min(big?22:13,h*.11,inner/Math.max(2.8,ks.length*2.7));
   const localTu=!!card.avrDrive&&!!card.inputControl;
   label(localTu ? .10:.115,d.name||d.id,big?27:compact?14:17,'SMART_HEAD');
   label(localTu ? .235:.275,legend,big?20:compact?10.5:12);
   if(ks.length)chips(lx+4,ty+h*(localTu ? .36:.45),inner,ks,badgeSize,d.id);
   else label(localTu ? .36:.45,'Нет сигналов',font*.86,'SMART_MUTED');
   const motor=a.type==='ccb'&&mod?.signals?.includes('ТУ');
   const command=card.projectedOnly?'Резерв':cmd||(motor?'ТУ · Motor COM':'');
   const controls=join([command,kmLinked?'KM/K':'',card.do?card.do+' DO':''],withNetwork?' · ':' ');
   const body=mod?(a.type==='ccb'?(mod.via.includes('BSCM')?'BSCM + IFM':'IFM'):
    mod.via?.includes('RCU')?'RCU?':'SPA-SCM?'):a.remote?.di?'OF/SD':rows.filter(rr=>rr.port==='di').map(rr=>rr.name).join(' / ');
   label(localTu ? .49:.62,join([body,card.di?card.di+' DI':'']),font*.91,mod?'SMART_RTU':card.di?'SMART_DI':'SMART_MUTED');
   const localDrive=card.avrDrive;
   const extra=conflict?'Конфликт BSCM':join([rail&&!controls?rail.tag:'',controls]);
   const inputControl=card.inputControl;
   if(extra)label(localTu ? .585:localDrive ? .715:.766,extra,Math.min(font*.84,localTu?h*.075:Infinity,inner/Math.max(1,extra.length*.55)),(conflict||card.projectedOnly)?'SMART_WARN':controls?'SMART_DO':'SMART_IO');
   if(localDrive){
    // A compact hardware caption, not an external TU badge and not a DO path.
    // The full reference and local-control distinction remain in the details panel.
    const tag=localDrive.label;
    label(localTu?(extra ? .675:.625):(extra ? .815:.766),tag,Math.min(font*.85,h*(inputControl?.localOnly? .075:.095),inner/Math.max(1,tag.length*.60)),localDrive.confirmed?'SMART_HEAD':'SMART_WARN');
   }
   if(inputControl){
    const ctrl=inputControl.label;
    label(localTu ? .765:.805,ctrl,Math.min(font*.90,h*.085,inner/Math.max(1,ctrl.length*.58)),inputControl.localReady||inputControl.mode==='digital-assigned'?'SMART_DO':'SMART_WARN');
    if(big&&inputControl.remoteLabel)label(.86,inputControl.remoteLabel,Math.min(font*.82,h*.075),inputControl.remoteAssigned?'SMART_AVR':'SMART_MUTED');
   }
   const target=mod?(smart.network?.columnRouting&&pathOk(r)?connection(r).gatewayLabel+'/P'+connection(r).port:pathOk(r)?'RTU > '+status(ctx,r):status(ctx,r)):
    wired.length?'ТУ дискретное':card.di?'ТС дискретная':a.reason||'';
   label(inputControl&&big&&inputControl.remoteLabel? .945:inputControl? .92:.907,target,inputControl?Math.min(font*.80,h*.075):font*.81,unresolved?'SMART_WARN':mod?'SMART_RTU':wired.length?'SMART_DO':'SMART_MUTED');
  }
  const hasMotorPlate=paintSmartMotors(g,p,c,main,TOP);
  if(!entries.length&&!sg.length&&!hasMotorPlate){
   txt(main+60,TOP+1100,c.width-120,'Нет установленных аппаратов',24,'SMART_MUTED',id);
   if(km.length||topItems.length)txt(main+60,TOP+1152,c.width-120,'Доп. оборудование показано вне монтажного контура',16,'SMART_MUTED',id);
  }
  const cross=plan.routes.filter(r=>r.status==='crossPanel'),missing=plan.routes.some(r=>r.status==='missingIfm');
  const issue=overlaps.size?'Проверьте наложение аппаратов':
   cross.length?'Межпанельная связь IFM: '+[...new Set(cross.map(r=>r.ifmPanelName||r.ifmPanelId))].join(', '):
   missing?'Нет места для IFM · привязка невозможна':
   plan.routes.some(r=>!pathOk(r))?'Проверить привязку к шлюзу':
   plan.gateways.some(g=>g.invalid)?'Проверить данные шлюза':
   plan.gateways.some(g=>g.nodes>g.ports*routing.assumptions.usablePerPort*g.qty)?'Проверить загрузку шлюза':
   entries.some(({a})=>a.conflict&&a.d.comm&&a.mode!=='ti')?'Конфликт BSCM с OF/SDE':'';
  if(issue)addWarn(issue);
  // The text between the banks occupies the centre only, outside the fan.
  const noteL=(!ctx.kmRows&&channels.di.length>5)||info.diBinding?.count?interfaces[0]+ioW+6:x+64;
  const noteR=(!ctx.kmRows&&channels.do.length>5)||info.doBinding?.count?interfaces[2]-6:right-64;
  for(const [j,n] of railNotes.entries())txt(noteL,BOTTOM+76+j*15,noteR-noteL,n.railText,13,'SMART_MOUNT',n.key);
  txt(noteL,BOTTOM+23,noteR-noteL,issue||join(['Панель '+(panel.index+1),width+' × '+solids.height+' мм','RTU: '+plan.rtu]),17,issue?'SMART_WARN':'SMART_HEAD',id);
  // When every branch has a physical destination, the station and its
  // capacities are already present on the rail and in the detail inspector.
  const landed=withNetwork&&stationCount&&stationPlaced===stationCount&&
   ['di','do'].every(k=>!plan[k]||info[k+'Binding']?.direct&&
    paths.filter(q=>q.panelId===id&&q.port===k&&!q.open&&q.ioCardId).reduce((n,q)=>n+q.qty,0)===plan[k]);
  if(landed||outside.has(id))continue;
  if(withNetwork&&compactIO&&(plan.di||plan.do||stationCount)){
   if(stationPlaced<stationCount||info.diBinding?.missing||info.doBinding?.missing)
    txt(main+8,BOTTOM+57,c.width-16,stationPlaced<stationCount?'IO200 · нет места на рейке':'Проверьте назначение каналов',17,'SMART_WARN',id);
   continue;
  }
  txt(noteL,BOTTOM+57,noteR-noteL,km.length?'Отдельные КМ':
   plan.di||plan.do?'Сводка каналов панели':'Шлюзы: '+plan.gatewaysAssigned+' · RTU: '+plan.rtu,
   15,'SMART_MUTED',id);
  if(plan.di||plan.do||stationCount){
   for(const [i,key] of ['di','io','do'].entries()){
    const cell={x:interfaces[i],y:IO_TOP+37,w:ioW,h:88};
    info[key+'Box']={...cell};
    const layer=key==='io'?'SMART_TCP':ports[key];
    if(stationCount)rect(cell,layer+'_FILL',id);else dashedBox(cell,layer,id);
    if(key==='io'){
     const keyIO='io:'+id;
     if(stationCount){
      const summary=paths.filter(o=>o.panelId===id&&['di','do'].includes(o.port)).map(o=>({
       name:join([g.objectLabels.get(o.id),o.contact]),port:o.port,signals:o.qty+' '+o.port.toUpperCase(),via:o.assignment||o.via}));
      addCard(ctx,'io',keyIO,cell,[],{name:'Сводка каналов IO200',summary:true,qty:stationCount,extraIds:ctx.io.map(e=>e.id),port:'ethercat',rows:summary,provisional:estimated});
     }
     txt(cell.x+3,cell.y+20,ioW-6,stationCount?'IO200 · сводка':'Нет станции',15,stationCount?'SMART_TCP':'SMART_WARN',id);
     txt(cell.x+3,cell.y+46,ioW-6,stationCount?'EtherCAT':'Потребность',15,stationCount?'SMART_ECAT':'SMART_MUTED',id);
     const unplaced=withNetwork&&stationPlaced<stationCount;
     const note=unplaced?'Нет места: '+(stationCount-stationPlaced)+' из '+stationCount:stationCount&&plan.ioSelection?(withNetwork?'На рейке: ':'Станций: ')+stationCount:'Без назначения';
     txt(cell.x+3,cell.y+70,ioW-6,note,12,unplaced?'SMART_WARN':'SMART_MUTED',id);
     if(stationCount)path(ctx,keyIO,'ethercat',[[cell.x+ioW/2,cell.y+88],[cell.x+ioW/2,cell.y+114]],{status:'unassigned',open:true});
    }else{
     const mark=key.toUpperCase();
     txt(cell.x+3,cell.y+17,ioW-6,mark+': '+plan[key],17,layer,id);
     txt(cell.x+3,cell.y+45,ioW-6,'+'+smart.reservePct+'%: '+plan[key+'Required'],14,layer,id);
     txt(cell.x+3,cell.y+69,ioW-6,sliceName(plan,key),12,'SMART_MUTED',id);
    }
   }
  }else{
   txt(x+49,IO_TOP+78,width-98,'Нет потребности в DI / DO',18,'SMART_MUTED',id);
  }
 }
 // A single, compact legend, in the same colour system as the approved v5.
 const legendW=Math.min(2080,span),lx=LEFT+(span-legendW)/2;
 line(LEFT,END-10,LEFT+span,END-10,'SMART_FRAME');
 const fw=legendW/3;
 for(const [i,[k,s]] of [['ТИ','Измерения'],['ТС','Состояния'],['ТУ','Управление']].entries()){
  const x=lx+i*fw+fw*.02;
  chips(x,END+15,54,[k],16,null);
  txt(x+56,END+15,fw-74,s,16,'SMART_TEXT');
 }
 for(const [i,[port,name]] of [['di','DI / вход'],['do','DO / выход'],['rtu','RS-485 / RTU'],
  ['tcp','Ethernet / TCP'],['ethercat','EtherCAT'],[withNetwork?'ulp':'k',withNetwork?'ULP / связь внутри шкафа':'K / реле']].entries()){
  const x=lx+i%3*fw,y=END+51+Math.floor(i/3)*26;
  if(port==='k')rect({x:x+16,y:y-8,w:22,h:16},'SMART_DO');
  else {
   const first=g.shapes.length;line(x+6,y,x+47,y,ports[port]);
   cadPath(g,first,[[x+6,y],[x+47,y]],{role:'legend'});
  }
  txt(x+50,y,fw-59,name,14,ports[port]||'SMART_DO');
 }
 txt(lx,END+111,legendW,'Штриховая: проектная связь · открытый конец: связь не назначена',Math.min(16,legendW/42),'SMART_MUTED');
 txt(lx,END+141,legendW,pending.length&&whole?'Есть позиции без панели':
  'Габариты в мм',Math.min(16,legendW/44),
  pending.length&&whole?'SMART_WARN':'SMART_MUTED');
 if(smart.network)drawSmartNetwork(g,smart.network,{top:74,topY:74,topHeight:128,bottom:END-6});
 for(const p of paths)drawPath(p);
 markCrossings(g);
 if(outside.size){
  for(const c of cards)if(c.bbox?.y>BOTTOM&&['ifm','planned'].includes(c.kind))Object.assign(c,{physical:false,diagramOnly:true});
  mounting.rails=mounting.rails.filter(r=>r.y>=0);
  mounting.items=mounting.items.filter(a=>a.y>=0);
 }
 return g;
}
import {drawInlineKM} from './layout-drawing.mjs';

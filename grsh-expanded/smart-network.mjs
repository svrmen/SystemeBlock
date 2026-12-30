import {pmPlan} from './smart-pm.mjs';
import {IO200} from './smart-io-selection.mjs';
import {ifmSupply,IFM_GROUP_LIMIT} from './smart-column-ports.mjs';
import {planSmartPanels} from './smart-routing.mjs';
import {autoAvrController,applyAvrNetwork} from './smart-avr.mjs';
// Read-only signal overlay, NOT a wiring approval or a source for the order.
// "existing" = an accessory selected in this project, never a commissioned port.
// The IFM rail belongs to its physical host; the CCB belongs to its source panel.
const numberOr=(n,d)=>Number.isInteger(n)&&n>=0?n:d;
const count=q=>Number.isSafeInteger(q)&&q>0&&q<=999?q:0;
const identity=v=>typeof v==='string'?v.trim():'';
const showId=id=>id&&!/^smart-[\da-f-]{30,}$/i.test(id)&&!id.startsWith('[')&&id.length<=18?id:'';
const key=(...ids)=>JSON.stringify(ids);
const issue={
 unassigned:'Не назначена физическая панель', missingIfm:'Нет места для IFM на DIN-рейке',
 invalid:'Проверить аппарат или явное назначение шлюза', ambiguous:'Выбрать один из местных шлюзов',
 invalidIfm:'Фактическая рейка IFM не совпадает с назначением', noId:'Нет однозначного идентификатора источника',
 capacity:'Проектная нагрузка шлюза превышена, распределить сегменты', invalidHost:'Не найдена физическая панель IFM',
 invalidGateway:'Явный шлюз не найден или неоднозначен на панели интерфейса',
 incompleteColumn:'Не все IFM колонны размещены, сохраняется только трасса ULP',
 conflicts:'Выбраны разные шлюзы или порты для одной колонны',portConflict:'Конфликт заданных портов',
 gatewayCapacity:'Превышено число физических портов',cable:'Уточнить длину RS-485 (до 1 200 м)',
 orphan:'Есть шлюз без привязки к существующей панели',
 duplicateExtra:'Повтор идентификатора дополнительного оборудования, проверить исходные строки',
};
// Re-evaluate the preview when a saved project changes policy, reserve, source
// position or physical IFM placement. A legacy project is never upgraded implicitly.
function scheduleFor(schedule,project){
 const a=schedule.routing?.assumptions??{};
 const mode=project?.settings?.smartRtuMode??a.smartRtuMode??'legacy';
 if(mode!=='column'&&a.smartRtuMode!=='column')return schedule;
 const inputs=new Map((project?.columns??[]).map(c=>[c.id,c]));
 const panels=schedule.panels.map(p=>{
  const c=inputs.get(p.id);
  return c?{...p,role:c.role??p.role,smartRtuLengthM:c.smartRtuLengthM??p.smartRtuLengthM}:p;
 });
 const routing=planSmartPanels(panels,schedule.extras,{reservePct:project?.settings?.smartReservePct??a.reservePct??20,smartRtuMode:mode,
  smartGatewayCrossSection:project?.settings?.smartGatewayCrossSection??a.smartGatewayCrossSection,
  smartShareOverflow:project?.settings?.smartShareOverflow??a.smartShareOverflow,
  smartIoSelection:a.smartIoSelection===true,panelWidths:Object.fromEntries([...inputs].map(([id,c])=>[id,c.width]))});
 return {...schedule,panels,routing};
}
// Both the UI and embedding callers can use a network, routing or schedule.
export function readColumnRouting(plan){
 const c=plan?.columnRouting??plan?.routing?.columnRouting;
 if(c)return {...c,rows:c.rows.map(r=>({...r,ifmHosts:[...r.ifmHosts],entries:r.entries.map(v=>({...v})),
  ...(r.sources?{sources:r.sources.map(s=>({...s}))}:{})})),warnings:[...c.warnings]};
 return {mode:'legacy',rows:[],gatewayCount:0,feederGatewayCount:0,feederGatewayMin:0,
  warnings:['Сохранена прежняя оценка RS-485. Для пересчёта по колоннам переключите проект вручную.']};
}
function assumptionsFor(s){
 const a=s.routing?.assumptions??{},reservePct=numberOr(a.reservePct,20),nodesPerPort=count(a.nodesPerPort)||10;
 const usablePerPort=count(a.usablePerPort)||Math.floor(100*nodesPerPort/(100+reservePct));
 if(usablePerPort<1)throw RangeError('Для проектного запаса на сегменте нет свободного места.');
 return {...a,reservePct,nodesPerPort,usablePerPort,portsPerGateway:2,capacityConfirmed:false,
  maxAdjacentIfm:IFM_GROUP_LIMIT,planningOnly:true,port:null,address:null};
}
function railMap(schedule){
 const m=new Map();
 for(const p of schedule.panels??[])for(const [row,r] of (p.rails??[]).entries()){
  for(const [index,d] of (r.devices??[]).entries())if(d?.id){
   const valid=(!r.c?.id||r.c.id===p.id)&&!m.has(d.id);
   m.set(d.id,valid?{panelId:p.id,panelIndex:p.index,row,index,slot:r.slot}:null);
  }
 }
 return m;
}
// A fresh intermediate list, so even frozen input schedules work. Keep unresolved
// rows for the caller; a wrong explicit ID never falls through to automatic choice.
function hosts(schedule){
 const a=assumptionsFor(schedule),rails=railMap(schedule),byId=new Map(),unresolved=[];
 const plans=schedule.routing?.panels??[];
 const columns=schedule.routing?.columnRouting;
 const targets=new Map();
 for(const row of columns?.rows??[]){
  for(const piece of row.entries){
   const id=piece.sourcePanelId??row.sourcePanelId;
   if(!targets.has(id))targets.set(id,new Map());
   const map=targets.get(id);
   if(!map.has(piece.index))map.set(piece.index,[]);
   map.get(piece.index).push({column:row,offset:piece.offset,quantity:piece.qty});
  }
 }
 const seen=new Set(),duplicates=new Set();
 for(const e of schedule.extras??[])if(e.active!==false&&identity(e.id)){
  const id=identity(e.id);if(seen.has(id))duplicates.add(id);seen.add(id);
 }
 for(const pl of plans)if(pl.id&&Array.isArray(pl.routes)){
  const gates=pl.gateways??[];
  byId.set(pl.id,{pl,gates,entries:[],rtu:0,gatewaysAssigned:gates.reduce((n,g)=>n+(g.invalid?0:count(g.qty)),0)});
 }
 for(const source of [...plans,...(schedule.routing?.unassigned??[])]){
  for(const [routeIndex,route] of (source.routes??[]).entries()){
   const deviceId=identity(route.deviceId)||null,quantity=count(route.qty);
   const rail=route.hasIfm?rails.get(deviceId):null;
   const panelId=route.hasIfm?route.ifmPanelId:source.id,host=byId.get(panelId);
   const requested=identity(route.requestedGatewayId);
   const entry={route,deviceId,source,rail,panelId,quantity,selected:null,reason:null};
   if(!source.id||!byId.has(source.id)||route.status==='unassigned')entry.reason='unassigned';
   else if(!quantity||route.status==='invalid')entry.reason='invalid';
   else if(route.source==='extra'&&duplicates.has(route.extraId))entry.reason='duplicateExtra';
   else if(route.source==='device'&&!deviceId)entry.reason='noId';
   else if(route.hasIfm&&(!panelId||route.status==='missingIfm'))entry.reason='missingIfm';
   else if(!host)entry.reason='invalidHost';
   else if(route.hasIfm&&(!rail||rail.panelId!==panelId||quantity!==1))entry.reason='invalidIfm';
   else if(columns){
    const pieces=targets.get(source.id)?.get(routeIndex)??[];
    if(pieces.reduce((sum,v)=>sum+v.quantity,0)!==quantity)entry.reason='invalidGateway';
    else{
     for(const piece of pieces){
      const row=piece.column,part={...entry,...piece};
      if(row.status==='missing'||!row.port||!row.gatewayId){
       part.reason=route.status==='incompleteColumn'?'incompleteColumn':row.reason||'invalidGateway';
       unresolved.push(part);
      }else byId.get(row.sourcePanelId).entries.push(part);
     }
     continue;
    }
   }else if(requested){
    const hits=host.gates.filter(g=>g.id===requested&&!g.invalid&&g.explicitId&&g.qty===1);
    if(hits.length!==1)entry.reason='invalidGateway';
    else entry.selected=hits[0];
   }else if(host.gates.length){
    if(host.gates.length===1&&host.gatewaysAssigned===1&&!host.gates[0].invalid)entry.selected=host.gates[0];
    else entry.reason=host.gates.some(g=>g.invalid)?'invalid':'ambiguous';
   }
   if(entry.reason){unresolved.push(entry);continue;}
   const group=columns?byId.get(source.id):host;
   group.entries.push(entry);group.rtu+=quantity;
  }
 }
 for(const h of byId.values()){
  if(columns){
   h.columns=columns.rows.filter(r=>r.sourcePanelId===h.pl.id);
   h.rtu=h.pl.rtu;
   h.segmentsRequired=h.pl.segmentsRequired;h.gatewaysRecommended=h.pl.gatewaysRecommended;
   // Order whole rails, farthest first; never interleave IFMs from different hosts.
   const sourceIndex=e=>e.rail?.panelIndex??e.source.index;
   const distance=e=>Math.abs(sourceIndex(e)-(byId.get(e.column.gatewayPanelId)?.pl.index??h.pl.index));
   h.entries.sort((x,y)=>x.column.partIndex-y.column.partIndex||distance(y)-distance(x)||
    sourceIndex(x)-sourceIndex(y)||(x.rail?.row??Infinity)-(y.rail?.row??Infinity)||
    (x.rail?.index??0)-(y.rail?.index??0));
   continue;
  }
  h.entries.sort((x,y)=>(x.rail?.row??Infinity)-(y.rail?.row??Infinity)||(x.rail?.index??0)-(y.rail?.index??0));
  h.segmentsRequired=Math.ceil(h.rtu/a.usablePerPort);
  h.gatewaysRecommended=Math.ceil(h.segmentsRequired/a.portsPerGateway);
 }
 return {byId,unresolved,a,duplicates};
}

// Called by the mounting planner. No dependence on drawing, geometry or BOM.
// Missing routes in legacy mounting fixtures deliberately leave the old fallback.
export function networkHostLoads(schedule,project){
 schedule=scheduleFor(schedule,project);
 const result=new Map();
 for(const [id,h] of hosts(schedule).byId)result.set(id,{id,rtu:h.rtu,
  gatewaysAssigned:h.gatewaysAssigned,gatewaysRecommended:h.gatewaysRecommended,segmentsRequired:h.segmentsRequired,
  ...(h.columns?{gatewaysProposed:h.pl.gatewaysProposed}:{})});
 return result;
}

const switchSizes=[[5,'NSETU105T05X00B'],[8,'NSETU108T08X00B'],[16,'NSETU116T16X00B']];
const railCard=m=>m?'auto-rail:'+m.panelId+':'+m.railSlot+':'+m.uid:null;
const equipmentId=(e,i)=>e.id||('legacy-'+(e.index??i));
const userNode=(kind,tag,panelId,label,options)=>({
 id:key(kind,tag),kind,panelId,sourcePanelId:panelId,deviceId:null,extraId:null,gatewayId:null,
 label,status:'existing',proposed:false,cardId:null,placed:false,railSlot:null,uid:null,port:null,address:null,
 ...options,
});
/**
 * Logical links use node IDs, not user labels. Signal direction on DI/DO is
 * meaningful. Bus edges represent adjacency, not the direction of polling.
 * Existing and recommended hardware remain distinct; no real addresses are set.
 */
export function planSmartNetwork(project,schedule,mounting){
 schedule=scheduleFor(schedule,project);
 const columns=schedule.routing?.columnRouting;
 const nodes=[],links=[],segments=[],panels=[],byDevice=Object.create(null),warnings=[];
 const {byId,unresolved,a,duplicates}=hosts(schedule);
 const byCard=Object.create(null),byExtra=Object.create(null);
 const out={nodes,links,segments,panels,byDevice,byExtra,byCard,warnings,assumptions:a,planningOnly:true,readyForWiring:false};
 if(project?.settings?.smartPanel===false)return out;
 const notices=new Set(),warn=s=>{if(!notices.has(s)){notices.add(s);warnings.push(s);}};
 if(columns){
  out.columnRouting=readColumnRouting(schedule);
  for(const w of columns.warnings)warn(w);
 }
 const known=new Map(),placed=new Map(),upper=[],stations=[],stationTotals=new Map(),stationCards=new Map();
 function node(...args){
  const n=userNode(...args);
  if(known.has(n.id))return known.get(n.id);
  nodes.push(n);known.set(n.id,n);return n;
 }
 function edge(from,to,kind,attrs={}){
  if(!from||!to||from.id===to.id)return;
  const status=attrs.status??'estimate';
  const link={id:'link-'+(links.length+1),from:from.id,to:to.id,kind,status,proposed:status==='estimate',
   panelId:from.panelId??to.panelId,deviceId:from.deviceId??to.deviceId,gatewayId:null,segmentId:null,
   qty:1,via:'',signals:'',port:null,address:null,capacityConfirmed:false,jumper:false,
   crossPanel:!!(from.panelId&&to.panelId&&from.panelId!==to.panelId),...attrs};
  links.push(link);return link;
 }
 // A mounting proposal may add a second IO island without creating a BOM item.
 // Use the physical slice IDs (including unplaced banks), never guessed terminals.
 for(const v of [...(mounting?.items??[]),...(mounting?.unplaced??[])]){
  const m=/^io-(\d+)-(\d+)$/.exec(v.uid||'');if(!m||v.type!=='io')continue;
  const j=Number(m[1]);stationTotals.set(v.panelId,Math.max(j+1,stationTotals.get(v.panelId)||0));
  const card=IO200[v.code];
  const port=card?.channels?card.port:null;
  if(port){
   const k=key(v.panelId,j,port);
   if(!stationCards.has(k))stationCards.set(k,[]);
   stationCards.get(k).push({...v,channels:card.channels,ioIndex:Number(m[2])});
  }
 }
 for(const v of mounting?.items??[])placed.set(key(v.panelId,v.uid),v);
 const active=(schedule.extras??[]).filter(e=>e.active!==false);
 const ordinal=new Map(active.map((e,i)=>[e,e.index??i]));
 const extraKey=e=>!e.id?['legacy',ordinal.get(e)]:duplicates.has(identity(e.id))?['duplicate',e.id,ordinal.get(e)]:['id',e.id];
 if(duplicates.size)warn('У нескольких строк оборудования совпали идентификаторы. Проверьте проект до привязки связей.');
 const panelsIn=new Map((schedule.panels??[]).map(p=>[p.id,p]));
 const index=new Map(),gateways=new Map(),devices=new Map(),direct=new Map(),channels=new Map();
 // Preserve the actual cabinet order. An unassigned source cannot acquire a
 // gateway by matching its printed name or by borrowing a neighbouring panel.
 for(const [id,h] of byId){
  const pl=h.pl,host=panelsIn.get(id),i=numberOr(pl.index,panels.length);
  const p={id,index:i,name:pl.name||'Панель '+(i+1),section:pl.section??null,rtu:h.rtu,
   segmentsRequired:h.segmentsRequired,gatewaysAssigned:h.gatewaysAssigned,gatewaysRecommended:h.gatewaysRecommended,
   gatewayIds:[],segmentIds:[],ioIds:[],pmIds:[],di:pl.di||0,do:pl.do||0,unresolved:0};
  panels.push(p);index.set(id,p);
  for(const item of host?.devices??[]){
   const d=item.d,deviceId=identity(d?.id);
   if(!deviceId||!item.rows?.length)continue;
   if(devices.has(deviceId)){devices.set(deviceId,null);warn('Повтор идентификатора аппарата: '+(d.name||deviceId));continue;}
   const b=node('device',deviceId,id,d.name||deviceId,{cardId:deviceId,deviceId,placed:true,frame:d.frame??null,trip:d.trip??null,rating:d.rating??null});
   devices.set(deviceId,b);
  }
  channels.set(id,[]);
  const gs=[],estimates=h.pl.gatewaysProposed??Math.max(0,h.gatewaysRecommended-h.gates.reduce((n,g)=>n+count(g.qty),0));
  const size=estimates+h.gates.reduce((n,g)=>n+count(g.qty),0);
  function gateway(g,j){
   const estimated=!g,uid=g?g.id+'#'+j:'reserve-gw-'+j;
   const m=placed.get(key(id,uid)),ref=g?.ref||(a.smartIoSelection&&estimated?'GW0101':m?.code||'GW0101/GW0102');
   const automatic=estimated&&columns?.rows.find(r=>r.status==='estimate'&&r.gatewayId===key('estimate',id,j))?.gatewayLabel;
   const label=automatic||(g&&showId(g.id))||('GW-'+(i+1)+(size>1?'.'+(gs.length+1):''));
   const gid=g?.id??key('estimate',id,j);
   const gw=node('gateway',[id,uid],id,g?.qty>1&&showId(g.id)?label+'.'+(j+1):label,{
    gatewayId:gid,extraId:g?.explicitId?g.id:null,gatewayRef:ref,uid,gatewayIndex:j,
    cardId:railCard(m)??(g?'gateway:'+g.id:null),headerCardId:g?'gateway:'+g.id:null,
    status:g?.invalid?'missing':estimated?'estimate':'existing',proposed:estimated,
    placed:!!m,railSlot:m?.railSlot??null,sharedIfm:!!m?.sharedIfm,supplyConfirmed:false,
    rtuCount:0,portCount:2,ethernetCount:1,supplyNote:m?.supplyNote??null,
   });
   gs.push(gw);p.gatewayIds.push(gid);
   if(!g?.invalid)upper.push({n:gw,kind:'tcp'});
   else warn(p.name+': проверьте шлюз '+label+', его идентификатор или исполнение.');
   if(estimated)warn(p.name+': '+label+' — предложение, подтвердить питание и место; в заказ не включён.');
   if(mounting&&!m)warn(p.name+': '+label+' не размещён на рейке. Требуется выбрать место.');
  }
  for(const g of h.gates)for(let j=0;j<count(g.qty);j++)gateway(g,j);
  for(let j=0;j<estimates;j++)gateway(null,j);
  gateways.set(id,gs);
  const omitted=(mounting?.unplaced??[]).filter(v=>v.panelId===id&&v.type==='io'&&!v.uid)
   .reduce((n,v)=>n+numberOr(v.qty,0),0);
  const wanted=Math.max(pl.ioStations||0,pl.ioSelection?.stationCount||0,(stationTotals.get(id)||0)+omitted,p.di||p.do?1:0);
  const stationCount=Math.min(16,wanted);
  if(wanted>stationCount)warn(p.name+': для эскиза показаны 16 из '+wanted+' станций; требуется отдельная компоновка.');
  p.ioStations=stationCount;p.ioProposed=Math.max(stationCount-(pl.ioStations||0),0);
  for(let j=0;j<stationCount;j++){
   const m=placed.get(key(id,'io-'+j+'-0')),specified=j<pl.ioStations;
   const io=node('io',[id,j],id,'IO200 '+(i+1)+(stationCount>1?'.'+(j+1):''),{
    cardId:railCard(m)??(specified?'io:'+id:null),headerCardId:specified?'io:'+id:null,
    uid:m?.uid??null,placed:!!m,railSlot:m?.railSlot??null,status:specified?'existing':'estimate',proposed:!specified,
    candidateRef:'SM110204',terminalRef:'SMTER0100',stationIndex:j,channelConfirmed:false,
    diCapacity:0,doCapacity:0,diUsed:0,doUsed:0,
    diCardIds:[],doCardIds:[],
   });
   channels.get(id).push(io);stations.push(io);p.ioIds.push(io.id);
   if(mounting&&!m)warn(p.name+': '+io.label+' не размещена, проверьте место и состав станции.');
  }
  if(p.di||p.do){
   warn(p.name+': DI/DO — проверить проектное распределение, реле, питание и блокировки.');
   for(const w of pl.ioSelection?.warnings??[])warn(p.name+': '+w);
  }
 }
 for(const pl of schedule.routing?.unassigned??[]){
  if(pl.rtu||pl.di||pl.do||pl.other||pl.gateways?.length||pl.ioStations)warn('В ведомости есть оборудование без назначенной панели.');
 }
 if(columns){
  const labels=new Set();
  for(const g of nodes.filter(v=>v.kind==='gateway').sort((x,y)=>Number(x.proposed)-Number(y.proposed))){
   const base=g.label;let suffix=1;
   while(labels.has(g.label))g.label=base+'.'+(++suffix);
   labels.add(g.label);
  }
  for(const row of out.columnRouting.rows){
   const gw=gateways.get(row.gatewayPanelId)?.find(g=>g.gatewayId===row.gatewayId);
   if(!gw)continue;
   row.gatewayLabel=gw.label;row.gatewayRef=gw.gatewayRef;row.gatewayPlaced=gw.placed;
   row.supplyNote=gw.supplyNote;
   if(mounting&&!gw.placed)out.columnRouting.warnings.push(gw.label+': место на DIN-рейке не подтверждено.');
  }
 }
 // PM is a separate, read-only Ethernet endpoint per mounted incomer.
 // Never reuse the breaker node/ID, never infer an IFM or RS-485 segment.
 const avr=autoAvrController(project);
 if(avr&&index.has(avr.panelId)){
  const n=node('extra',avr.id,avr.panelId,avr.label,{extraId:avr.id,cardId:'avr:'+avr.panelId,qty:1,interface:'tcp',
   ref:avr.ref,candidateRef:avr.ref,proposed:true,status:'estimate',placed:false,readOnly:true,commandsEnabled:false});
  upper.push({n,kind:'tcp'});
 }
 const pm=pmPlan(project);
 for(const meter of pm.meters){
  const panel=index.get(meter.panelId);
  if(!panel){warn(meter.label+': панель ввода не найдена в схеме. Обновите компоновку.');continue;}
  const n=node('pm',meter.id,meter.panelId,meter.name,{
   id:meter.id,cardId:meter.id,name:meter.name,ref:meter.ref,candidateRef:meter.ref,meter,
   sourceDeviceId:meter.deviceId,interface:meter.port,qty:1,status:'estimate',
   proposed:true,placed:false,readOnly:true,commandsEnabled:false});
  panel.pmIds.push(n.id);upper.push({n,kind:meter.port});
 }
 // Map the RTU projection back to its extra by panel + stable ID or, for old
 // data only, the original projection order. KM has an individual symbol per unit.
 for(const [id,h] of byId){
  const extras=active.filter(e=>e.panelId===id);
  const lookup=extras.filter(e=>e.port==='rtu'&&count(e.qty));
  const rt=h.pl.routes.filter(r=>r.source==='extra');
  for(const [j,row] of rt.entries()){
   const e=row.extraId&&!duplicates.has(row.extraId)?lookup.find(x=>identity(x.id)===row.extraId):lookup[j];
   if(e)direct.set(row,e);
  }
  const receivers=[],tags=[];
  for(const e of extras){
   if(['gateway','ethercat','rtu','aux'].includes(e.port))continue;
   const n=node('extra',[id,extraKey(e)],id,e.spec?.name||e.type,{
    extraId:e.id??null,cardId:'extra:'+(e.id||e.index),qty:count(e.qty),interface:e.port,
   });
   if(e.type==='gate400')receivers.push(n);
   if(e.port==='zigbee')tags.push(n);
   else if(e.port==='tcp'||e.port==='ethernet')upper.push({n,kind:e.port});
   else warn(index.get(id).name+': '+n.label+' — интерфейс не назначен.');
  }
  const total=tags.reduce((k,n)=>k+n.qty,0);
  if(total&&receivers.length===1&&receivers[0].qty===1&&total<=50){
   for(const t of tags)edge(t,receivers[0],'zigbee',{via:'Zigbee',qty:t.qty,signals:'ТИ'});
  }else if(total)warn(index.get(id).name+': проверить состав TAG и распределение по SystemeGate 400.');
 }

 // Release a short open end instead of pretending there is a known destination.
 function open(n,kind,reason,attrs){
  if(!n)return;
  links.push({id:'link-'+(links.length+1),from:n.id,to:null,kind,open:true,status:'missing',reason,
   proposed:false,deviceId:n.deviceId,panelId:n.panelId,gatewayId:null,segmentId:null,qty:1,port:null,
   address:null,capacityConfirmed:false,jumper:false,via:'',signals:'',...attrs});
 }
 function terminal(entry,unit,gw,segmentId,reason=entry.reason){
  const {source,route:r,rail,deviceId,panelId}=entry;
  const crossPanel=!!(source.id&&panelId&&source.id!==panelId);
  const record={status:reason?'missing':gw.status,proposed:!!gw?.proposed,reason:reason||null,deviceId,
   panelId:source.id,sourcePanelId:source.id,hostPanelId:panelId??null,ifmPanelId:r.hasIfm?panelId:null,
   crossPanel,gatewayId:gw?.gatewayId??null,gatewayLabel:gw?.label??null,gatewayRef:gw?.gatewayRef??null,
   requestedGatewayId:r.requestedGatewayId??null,segmentId,port:gw?entry.column?.port??null:null,address:null,capacityConfirmed:false,
   ...(columns?{gatewayPanelId:gw?.panelId??null,remoteGateway:!!gw&&gw.panelId!==panelId,planningOnly:true}:{})};
  if(deviceId)byDevice[deviceId]=record;
  if(r.source==='extra'){
   const extra=direct.get(r),extraId=extra?.id??r.extraId??null;
   const cardId='extra:'+(extraId||extra?.index);
   if(extra){
    const t=byCard[cardId]??={...record,extraId,qty:0,unresolved:0,gatewayIds:[],gatewayLabels:[],segmentIds:[]};
    t.qty++;
    if(reason){t.unresolved++;t.reason=reason;t.status='missing';}
    if(record.gatewayId&&!t.gatewayIds.includes(record.gatewayId)){
     t.gatewayIds.push(record.gatewayId);t.gatewayLabels.push(record.gatewayLabel);
    }
    if(segmentId&&!t.segmentIds.includes(segmentId))t.segmentIds.push(segmentId);
    if(t.segmentIds.length>1||t.unresolved)t.segmentId=t.port=null;
    if(t.gatewayIds.length>1||t.unresolved){t.gatewayId=null;t.gatewayRef=null;}
    t.gatewayLabel=t.unresolved?null:t.gatewayLabels.join(' / ')||null;
    if(extraId)byExtra[extraId]=t;
   }
  }
  if(reason){
   warn((source.name||'Без панели')+' · '+(r.position||r.name||'RTU')+': '+(issue[reason]||'Уточнить маршрут')+'.');
   const p=index.get(panelId||source.id);if(p)p.unresolved++;
  }
  if(!source.id)return null;
  let n=devices.get(deviceId);
  if(r.source==='extra'){
   const e=direct.get(r);
   if(e)n=node('extra',[source.id,extraKey(e),unit],source.id,(e.spec?.name||r.name)+(r.qty>1?' '+(unit+1):''),{
    cardId:'extra:'+(e.id||e.index),extraId:e.id??null,instance:unit+1,interface:'rtu',
   });
  }
  if(!n)return null;
  Object.assign(n,{gatewayId:record.gatewayId,segmentId,gatewayRef:record.gatewayRef,networkStatus:record.status,port:record.port});
  if(r.hasIfm){
   if(!rail||rail.panelId!==panelId||reason==='invalidIfm'||reason==='missingIfm'){
    open(n,'ulp',reason||'missingIfm',{via:'CCB cord',signals:r.signals});return null;
   }
   const fm=node('ifm',deviceId,panelId,'IFM '+(numberOr(rail.panelIndex,index.get(panelId)?.index??0)+1)+'.'+(rail.slot+1)+'.'+(rail.index+1),{
    deviceId,sourcePanelId:source.id,cardId:'rail:'+deviceId,placed:true,railSlot:rail.slot,railIndex:rail.index,
    gatewayId:record.gatewayId,gatewayRef:record.gatewayRef,segmentId,proposed:record.proposed,status:record.status,
    port:record.port,ref:'SPC-CM-01-06',terminatorRef:'SPC-TERMOD',terminalConfirmed:false,
   });
   edge(n,fm,'ulp',{status:crossPanel?'estimate':'existing',deviceId,gatewayId:record.gatewayId,
    via:'CCB cord',signals:r.signals,accessories:r.via,crossPanel,segmentId,length:null});
   if(crossPanel)warn((r.position||n.label)+': межпанельный CCB cord к '+fm.label+' — проверить трассу и длину.');
   n=fm;
  }
  if(reason)open(n,'rtu',reason,{via:'RS-485 · Modbus RTU',signals:r.signals});
  return n;
 }
 for(const entry of unresolved)for(let i=0;i<Math.max(1,entry.quantity);i++)terminal(entry,(entry.offset??0)+i,null,null);
 // One RTU bus per logical segment. Only consecutive neighbours in the SAME
 // group get a side connector. Different rails/groups never share its +24 V.
 for(const [id,h] of byId){
  const p=index.get(id),gs=gateways.get(id),perGateway=a.portsPerGateway*a.usablePerPort;
  const batches=new Map(gs.map(g=>[g,[]]));
  let auto=0;
  if(columns){
   for(const row of h.columns){
    const gw=gateways.get(row.gatewayPanelId)?.find(v=>v.gatewayId===row.gatewayId&&v.status!=='missing');
    const batch=[];
    for(const entry of h.entries)if(entry.column===row)
     for(let j=entry.offset;j<entry.offset+entry.quantity;j++)batch.push({entry,j});
    // Never draw an incomplete trunk, or combine ports of the same gateway.
    if(!gw||batch.length!==row.rtu||!row.port||batch.length>a.usablePerPort){
     for(const {entry,j} of batch)terminal(entry,j,null,null,'invalidGateway');
     continue;
    }
    if(!batches.has(gw))batches.set(gw,[]);
    batches.get(gw).push(batch);gw.rtuCount+=batch.length;
   }
  }else for(const entry of h.entries)for(let j=0;j<entry.quantity;j++){
   const gw=entry.selected?gs.find(g=>g.gatewayId===entry.selected.id):gs[Math.floor(auto++/perGateway)];
   if(!gw||gw.rtuCount>=perGateway){
    terminal(entry,j,null,null,'capacity');continue;
   }
   const b=batches.get(gw);
   if(!b.length||b.at(-1).length>=a.usablePerPort)b.push([]);
   b.at(-1).push({entry,j});gw.rtuCount++;
  }
  for(const [gw,groups] of batches)for(const [ordinal,group] of groups.entries()){
   const row=group[0].entry.column,port=row?.port??null;
   const sid=key('segment',gw.id,columns?port-1:ordinal);
   const fields={panelId:id,gatewayId:gw.gatewayId,status:gw.status,proposed:gw.proposed};
   const chain=group.map(({entry,j})=>({entry,n:terminal(entry,j,gw,sid)})).filter(b=>b.n);
   if(!chain.length)continue;
   const seg={...fields,id:sid,port,address:null,capacityConfirmed:false,
    ...(columns?{sourcePanelId:id,gatewayPanelId:gw.panelId,ifmGroups:[],crossSection:row.crossSection,
     workingLimit:a.usablePerPort,lengthM:row.lengthM,lengthLimitM:a.lengthLimitM,capacityLimit:a.nodesPerPort,planningOnly:true}:{}),
    nodeIds:chain.map(b=>b.n.id),deviceIds:chain.map(b=>b.n.deviceId).filter(Boolean),
    gatewayNodeId:gw.id,qty:chain.length,required:Math.ceil(chain.length*(100+a.reservePct)/100),jumperCount:0};
   if(row?.sources)seg.sources=row.sources.map(s=>({...s}));
   segments.push(seg);
   if(seg.sources){
    for(const src of seg.sources)index.get(src.panelId).segmentIds.push(sid);
   }else p.segmentIds.push(sid);
   // The jumper limit starts afresh on each segment and each physical rail.
   // A previous segment on the same rail does not consume any of this group.
   let adjacent=1;
   for(const [j,{entry,n}] of chain.entries()){
    const next=chain[j+1]?.n??gw;
    const jumper=n.kind==='ifm'&&next.kind==='ifm'&&n.panelId===next.panelId&&n.railSlot===next.railSlot&&
     n.railIndex+1===next.railIndex&&adjacent<a.maxAdjacentIfm;
    if(columns&&n.kind==='ifm'){
     if(adjacent===1)seg.ifmGroups.push({panelId:n.panelId,railSlot:n.railSlot,nodeIds:[],supply:'24 В DC',supplyConfirmed:false});
     seg.ifmGroups.at(-1).nodeIds.push(n.id);
    }
    adjacent=jumper?adjacent+1:1;
    if(jumper)seg.jumperCount++;
    edge(n,next,'rtu',{...fields,port,...(columns?{sourcePanelId:entry.source.id,gatewayPanelId:gw.panelId,
     panelId:n.panelId,planningOnly:true}:{}),deviceId:n.deviceId,segmentId:sid,jumper,power:jumper?'24 В DC':null,
     via:jumper?'SPC-SC-CM':'RS-485 · Modbus RTU',signals:entry.route.signals,
     explicit:!!entry.route.requestedGatewayId,routeConfirmed:false});
   }
  }
 }
 for(const p of panels){
  const gs=gateways.get(p.id);
  p.rtuResolved=columns?segments.reduce((k,s)=>k+(s.sources?
   s.sources.find(r=>r.panelId===p.id)?.rtu??0:s.panelId===p.id?s.qty:0),0):gs.reduce((k,g)=>k+g.rtuCount,0);
  if(columns){
   for(const row of out.columnRouting.rows.filter(r=>r.sourcePanelId===p.id)){
    const seg=segments.find(v=>v.panelId===p.id&&v.gatewayId===row.gatewayId&&v.port===row.port);
    if(!seg)continue;
    for(const group of seg.ifmGroups)group.ifmSupply=ifmSupply(group.nodeIds.length,a.reservePct);
    row.segmentId=seg.id;row.groupSizes=seg.ifmGroups.map(r=>r.nodeIds.length);
    row.jumpers=seg.jumperCount;row.supplyGroups=seg.ifmGroups.length;
   }
  }
  for(const g of gs)if(!g.rtuCount&&g.status!=='missing')
   warn(p.name+': '+g.label+' без назначенных узлов RTU. Проверить распределение.');
 }
 if(segments.length)warn('Сегменты RS-485 — проектная оценка. Подтвердить питание, адреса, настройки и согласование линий.');
 // Separate return and command paths. Multiple stations are provisional banks,
 // NOT hard-coded terminal/channel numbers. K/MX stays attached to the DO edge.
 for(const [id,banks] of channels){
  if(!banks.length)continue;
  const pl=byId.get(id).pl;
  const left={};
  for(const type of ['di','do']){
   const modules=pl[type+'16']||Math.ceil(pl[type]/16)||0;
   // No separate “16 ch” count when an actual slice or a catalogue plan exists.
   // Include unplaced cards as proposals, but never give them a physical card ID.
   const physicalBank=stationTotals.has(id);
   left[type]=banks.flatMap((b,j)=>{
    let bank;
    if(physicalBank)bank=stationCards.get(key(id,j,type))??[];
    else if(pl.ioSelection)bank=(pl.ioSelection.stations[j]?.items??[]).filter(v=>v.port===type);
    else{
     // Compatibility for schedules saved before the mixed 8/16/32 selector.
     const rem=modules%banks.length;
     const extra=type==='di'?j<rem:j>=banks.length-rem;
     const total=Math.floor(modules/banks.length)+Number(extra);
     const diTotal=Math.floor((pl.di16||0)/banks.length)+Number(j<(pl.di16||0)%banks.length);
     bank=Array.from({length:total},(_,k)=>({code:type==='di'?'SM210H04':'SM310H04',
      channels:16,ioIndex:1+k+(type==='di'?0:diTotal)}));
    }
    return bank.map(v=>{
     const cardId=v.uid&&placed.has(key(id,v.uid))?railCard(v):null;
     if(cardId)b[type+'CardIds'].push(cardId);
     b[type+'Capacity']+=v.channels;
     return {io:b,cardId,available:v.channels,ioRef:v.code,ioIndex:v.ioIndex,ioChannels:v.channels,stationIndex:j};
    });
   });
  }
  function contact(n,row){
   if(!n||!left[row.port]||!count(row.qty))return;
   const input=row.port==='di';let pending=row.qty;
   for(const card of left[row.port]){
    const qty=Math.min(pending,card.available);if(!qty)continue;
    const io=card.io,channelFrom=card.ioChannels-card.available+1;
    io[row.port+'Used']+=qty;
    edge(input?n:io,input?io:n,row.port,{qty,deviceId:n.deviceId,via:row.via||'',ioCardId:card.cardId,
     contact:row.name,contactRef:row.ref||null,automated:!!row.automated,projectedOnly:!!row.projectedOnly,signals:row.signals,
     ioRef:card.ioRef,ioChannels:card.ioChannels,ioIndex:card.ioIndex,stationIndex:card.stationIndex,
     channelFrom,channelTo:channelFrom+qty-1,channelConfirmed:false,relay:!input&&/реле|\bK\b/i.test(row.via||''),channel:null});
    card.available-=qty;pending-=qty;if(!pending)break;
   }
   if(pending){
    open(n,row.port,'capacity',{qty:pending,via:row.via,signals:row.signals,contact:row.name,contactRef:row.ref||null,automated:!!row.automated,projectedOnly:!!row.projectedOnly,
     ioCardId:null,ioRef:null,channelFrom:null,channelTo:null,channelConfirmed:false});
    warn(index.get(id).name+': не все '+row.port.toUpperCase()+' распределены на показанные станции.');
   }
  }
  for(const d of panelsIn.get(id)?.devices??[])for(const row of d.rows??[]){
   const source=row.kmId?node('km',[id,row.kmId],id,row.position,
    {cardId:row.kmId,sourceDeviceId:d.d.id,readOnly:true}):devices.get(d.d?.id);
   contact(source,row);
  }
  for(const [idx,e] of active.entries())if(e.type==='km'&&e.port==='aux'&&e.panelId===id){
   const tag=equipmentId(e,idx);
   for(let j=0;j<count(e.qty);j++){
    const n=node('km',[id,extraKey(e),j],id,'KM '+(j+1),{extraId:e.id??null,cardId:'km:'+tag+':'+(j+1),instance:j+1});
    contact(n,{qty:1,port:'di',signals:'ТС',via:'IO200',name:'Обратная связь KM'});
    contact(n,{qty:1,port:'do',signals:'ТУ',via:'Промежуточное реле K',name:'Команда KM'});
   }
  }
 }
 // The Ethernet switch and the EtherCAT master are NOT interchangeable.
 // The latter has a private chain of IO200 couplers, not an Ethernet star.
 if(upper.length||stations.length){
  const proposed={status:'estimate',proposed:true};
  const hmi=project?.settings?.smartHmi===true;
  // The supervisory system may poll a gateway directly over Modbus TCP.
  // A discrete command path uses EtherCAT; a network CCB command still
  // needs a local decision maker even if there is no IO island. Polling alone
  // does not imply a PLC. Preserve the earlier topology of legacy projections.
  const motorControls=(schedule.panels??[]).flatMap(p=>p.devices??[]).filter(({d,rows})=>
   d?.role==='feeder'&&/^CCB/.test(d.frame)&&rows.some(r=>r.port==='rtu'&&r.signals?.includes('ТУ')));
  const needsControl=motorControls.length>0;
  const needMaster=(!columns&&!a.smartIoSelection)||stations.length>0||needsControl;
  const used=upper.reduce((n,x)=>n+(x.n.qty||1),0)+1+Number(needMaster)+Number(hmi);
  const required=Math.ceil(used*(100+a.reservePct)/100),candidate=switchSizes.find(([q])=>q>=required);
  const sw=node('switch','uplink',null,'SystemeSwitch',{...proposed,portsUsed:used,portsRequired:required,
   candidateRef:candidate?.[1]??null,portCount:candidate?.[0]??null,capacityConfirmed:false});
  if(!candidate)warn('Требуется '+required+' портов Ethernet с запасом. Уточнить состав коммутаторов и межкоммутаторные линии.');
  const plc=needMaster?node('plc','automation',null,'SystemePLC S250',{...proposed,candidateRef:'SM252MESC'}):null;
  if(plc){
   plc.purpose=[stations.length?'IO200 · ведущий EtherCAT':'',needsControl?'ТУ CCB · местные блокировки':''].filter(Boolean).join(' / ');
   plc.ccbControlIds=motorControls.map(v=>v.d.id);
   plc.commandsEnabled=false;
   // SystemePLC S250 SP18 user manual, PDF p. 8. Count slaves, NOT slices.
   plc.ethercatSlaves=stations.length;plc.ethercatLimit=128;
   plc.ethercatRequired=Math.ceil(stations.length*(100+a.reservePct)/100);
   if(plc.ethercatRequired>128){
    plc.overloaded=true;
    warn('Для EtherCAT с запасом требуется '+plc.ethercatRequired+' ведомых, у одного SM252MESC предел 128. Разделить сеть и проверить ресурсы ПЛК.');
   }
   if(needsControl)warn('ТУ по Modbus: местный контроллер проверяет разрешения и обратную связь. Совместимость Motor COM с приводом и программа не подтверждены.');
  }
  const scada=node('scada','external',null,'АСУ здания',{...proposed,external:true});
  for(const {n,kind} of upper)edge(n,sw,kind,{via:kind==='tcp'?'Modbus TCP':'Ethernet',qty:n.qty||1,gatewayId:n.gatewayId,
   ...(n.kind==='pm'?{meterId:n.id,sourceDeviceId:n.sourceDeviceId,signals:'ТИ',readOnly:true,commandsEnabled:false}:{})});
  if(plc)edge(sw,plc,upper.some(x=>x.kind==='tcp')?'tcp':'ethernet',{via:upper.some(x=>x.kind==='tcp')?'Modbus TCP':'Ethernet'});
  edge(sw,scada,'tcp',{external:true,via:'Modbus TCP'});
  if(hmi)edge(sw,node('hmi','display',null,'SystemeHMI SGU',{...proposed,optional:true}),'ethernet',{via:'Ethernet'});
  let master=plc;
  for(const io of stations){edge(master,io,'ethercat',{via:'EtherCAT',masterId:plc.id});master=io;}
  warn(needMaster?'Верхний уровень и места установки условны: согласовать контроллер, сетевые порты и внешний обмен с АСУ.':
   'АСУ может опрашивать устройства напрямую по Modbus TCP. Согласовать сетевые порты и состав сигналов.');
 }
 return applyAvrNetwork(project,schedule,out,switchSizes);
}

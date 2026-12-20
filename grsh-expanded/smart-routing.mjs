import {selectIO200,s9SignalRef,viaRelay} from './smart-io-selection.mjs';
import {allocateColumnPorts,PORT_LIMIT,WORKING_LIMIT,IFM_GROUP_LIMIT,CABLE_LIMIT_M} from './smart-column-ports.mjs';
// Read-only engineering preview. Never mutates the project or creates a BOM line.
// Inputs: signalSchedule(...).panels and .extras. Count physical RTU links, not TI/TS/TU.
// Accepted explicit binding: d.smartGatewayId, row.gatewayId or extra.gatewayId -> gateway extra.id.
// Legacy entries without an ID can only resolve to a single local gateway; their ID is display-only.
const refs = new Map([['gw101','GW0101'],['gw102','GW0102']]);
const idOf = value => typeof value === 'string' ? value.trim() : '';
const withReserve = (qty,pct) => Math.ceil(qty*(100+pct)/100);
const counts = items => {
 const result=new Map();
 for(const x of items)if(x)result.set(x,(result.get(x)??0)+1);
 return result;
};
const signalKey = r => JSON.stringify([r.port,r.position,r.name,r.signals,r.via,r.qty]);
function sources(panel){
 // signalSchedule puts the same rows both in panel.devices[].rows and panel.rows.
 // Keep the d.id even after a JSON round trip; never infer identity from a position tag.
 const result=[],projection=new Map();
 for(const a of panel.devices??[])for(const row of a.rows??[]){
  result.push({row,device:a.d});
  const key=signalKey(row);
  projection.set(key,(projection.get(key)??0)+1);
 }
 for(const row of panel.rows??[]){
  const key=signalKey(row);
  if(projection.get(key)){ projection.set(key,projection.get(key)-1);continue; }
  // Extra equipment rows are a second projection of extras; extras own their panel/active flags.
  if(Array.isArray(row.ports)||row.port==='gateway')continue;
  result.push({row});
 }
 return result;
}
function makePlan(panel,valid){
 return {id:valid?panel.id:null,section:panel.section??null,index:panel.index??-1,
  name:panel.name||'Без панели',kind:'empty',di:0,do:0,rtu:0,gateways:[],routes:[],
  gatewaysAssigned:0,ioStations:0,ioConfirmed:false,other:0,warnings:[]};
}
function validQty(q){return Number.isSafeInteger(q)&&q>0&&q<=999;}
function collect(plan,{row,device,extra},duplicateDevices){
 if(!validQty(row.qty)){
  plan.warnings.push('Некорректное количество: '+(row.position||row.name||'источник'));
  return;
 }
 if(row.port==='di'||row.port==='do'){
  plan[row.port]+=row.qty;
  if(row.port==='di'&&s9SignalRef(row))plan.s9Contacts=(plan.s9Contacts||0)+row.qty;
  if(row.port==='di'&&row.ref==='SPC-OFSD-01-06')plan.ccbContacts=(plan.ccbContacts||0)+row.qty;
  if(viaRelay(row))plan.relayCount=(plan.relayCount||0)+row.qty;
  return;
 }
 if(row.port!=='rtu'){plan.other+=row.qty;return;}
 const deviceId=idOf(device?.id)||idOf(row.deviceId)||null;
 const requested=idOf(device?.smartGatewayId)||idOf(row.gatewayId)||idOf(extra?.gatewayId);
 const badId=deviceId&&duplicateDevices.has(deviceId);
 const ifmPanelId=idOf(row.ifmPanelId)||null;
 const stale=!!((device?.columnId&&device.columnId!==plan.id)||(row.panelId&&row.panelId!==plan.id));
 plan.rtu+=row.qty;
 plan.routes.push({source:extra?'extra':device||deviceId?'device':'row',
  deviceId,extraId:idOf(extra?.id)||null,position:row.position??device?.name??'',
  name:row.name??'',signals:row.signals??'',via:row.via??'',qty:row.qty,
  requestedGatewayId:requested||null,requestedPort:device?.smartGatewayPort??row.gatewayPort??extra?.gatewayPort??null,
  gatewayId:null,gatewayRef:null,port:null,rail:row.rail??null,
  hasIfm:Object.hasOwn(row,'ifmPanelId'),ifmPanelId,ifmPanelName:row.ifmPanelName??null,
  capacityConfirmed:false,status:badId||stale?'invalid':'pending'});
}
function finish(plan,assumptions,panelWidth){
 const {reservePct,usablePerPort,portsPerGateway}=assumptions;
 for(const key of ['di','do','rtu'])plan[key+'Required']=withReserve(plan[key],reservePct);
 // Compatibility equivalents, never used to order mixed 8/16/32 cards.
 plan.di16=Math.ceil(plan.diRequired/16);
 plan.do16=Math.ceil(plan.doRequired/16);
 // Reserve cannot be borrowed from an adjacent RS-485 segment: 9 + ceil(9*20%) > 10.
 plan.segmentsRequired=Math.ceil(plan.rtu/usablePerPort);
 plan.gatewaysRecommended=Math.ceil(plan.segmentsRequired/portsPerGateway);
 const discrete=plan.di+plan.do>0;
 if(assumptions.smartIoSelection&&plan.id&&(discrete||plan.ioStations)){
  const decision=selectIO200({di:plan.di,do:plan.do,reservePct,panelWidth,
   requestedStations:plan.ioStations,ccbContacts:plan.ccbContacts||0,s9Contacts:plan.s9Contacts||0,relayCount:plan.relayCount||0});
  plan.ioSelection=decision;
  plan.warnings.push(...decision.warnings);
 }
 plan.kind=discrete?(plan.rtu?'mixed':'discrete'):plan.rtu?'rtu':
  plan.other||plan.gateways.length||plan.ioStations?'other':'empty';
 if(assumptions.smartRtuMode==='column'){
  if(!plan.id)for(const r of plan.routes)r.status='unassigned';
  if(discrete&&plan.id&&!plan.ioSelection)plan.warnings.push('DI/DO: требуется назначить каналы ввода/вывода.');
  return;
 }
 const local=plan.gatewaysAssigned===1&&plan.gateways.length===1?plan.gateways[0]:null;
 const explicit=new Map(plan.gateways.filter(g=>g.explicitId&&g.qty===1).map(g=>[g.id,g]));
 for(const r of plan.routes){
  if(!plan.id){r.status='unassigned';continue;}
  if(r.status==='invalid')continue;
  if(r.hasIfm&&!r.ifmPanelId){
   r.status='missingIfm';
   plan.warnings.push((r.position||r.name)+': нет места IFM на рейке, маршрут не назначен.');
   continue;
  }
  if(r.ifmPanelId&&r.ifmPanelId!==plan.id){
   r.status='crossPanel';
   plan.warnings.push((r.position||r.name)+': IFM в другой панели ('+(r.ifmPanelName||r.ifmPanelId)+
    '), подтвердить межпанельную трассу.');
   continue;
  }
  const g=r.requestedGatewayId?explicit.get(r.requestedGatewayId):local;
  if(!g||g.invalid){
   r.status=r.requestedGatewayId||g?.invalid?'invalid':plan.gatewaysAssigned?'ambiguous':'missing';
   continue;
  }
  r.status=r.requestedGatewayId?'explicit':'local';
  r.gatewayId=g.id;r.gatewayRef=g.ref;
  g.nodes+=r.qty;
 }
 for(const g of plan.gateways){
  g.nodesRequired=withReserve(g.nodes,reservePct);
  if(g.nodes>g.ports*usablePerPort*g.qty)
   plan.warnings.push(g.ref+': превышена проектная оценка нагрузки; проверьте распределение узлов.');
 }
 const missing=plan.routes.filter(r=>!r.gatewayId).reduce((sum,r)=>sum+r.qty,0);
 if(missing)plan.warnings.push('Без однозначной местной привязки к шлюзу: '+missing+' RTU.');
 if(plan.rtu&&plan.id)plan.warnings.push('Порты, адреса и допустимая нагрузка RS-485 не подтверждены.');
 if(discrete&&plan.id&&!plan.ioSelection)plan.warnings.push('DI/DO: требуется назначить каналы ввода/вывода.');
}
export function planSmartPanels(panels=[],extras=[],{reservePct=20,nodesPerPort=10,smartRtuMode='legacy',smartIoSelection=false,smartGatewayCrossSection=false,smartShareOverflow=true,panelWidths={}}={}){
 if(!['legacy','column'].includes(smartRtuMode))throw RangeError('Неизвестный режим портов RS-485.');
 if(smartRtuMode==='column')nodesPerPort=PORT_LIMIT;
 if(!Number.isSafeInteger(reservePct)||reservePct<0||reservePct>100)
  throw RangeError('Проектный запас должен составлять от 0 до 100%.');
 if(!Number.isSafeInteger(nodesPerPort)||nodesPerPort<1||nodesPerPort>999)
  throw RangeError('Проверьте проектное число узлов на порт.');
 const usablePerPort=Math.min(smartRtuMode==='column'?WORKING_LIMIT:Infinity,Math.floor(100*nodesPerPort/(100+reservePct)));
 if(!usablePerPort)throw RangeError('При заданном запасе на сегменте не помещается ни одного узла.');
 const assumptions={reservePct,nodesPerPort,usablePerPort,portsPerGateway:2,capacityConfirmed:false,
  label:'Проектный запас '+reservePct+'% сверх нагрузки; '+nodesPerPort+
    ' узлов на порт (рабочих: '+usablePerPort+') — проектная оценка, не паспортный предел. Оценочные модули и шлюзы не добавляются в заказ.'};
 if(smartRtuMode==='column')Object.assign(assumptions,{smartRtuMode,portLimitConfirmed:true,
  maxAdjacentIfm:IFM_GROUP_LIMIT,lengthLimitM:CABLE_LIMIT_M,smartGatewayCrossSection:smartGatewayCrossSection===true,
  smartShareOverflow:smartShareOverflow===true,
  label:'SystemeGate 100 · до '+usablePerPort+' рабочих узлов на каждый из портов P1 и P2. '+
   (smartShareOverflow?'Для групп IFM соседних колонн одной секции возможна общая линия. ':'Колонны разделены. ')+'Запас '+
   reservePct+'% проверяется по каждому сегменту отдельно. Проверьте питание, адреса и трассы.'});
 if(smartIoSelection)assumptions.smartIoSelection=true;
 const ids=counts(panels.map(c=>idOf(c.id)));
 const occurrences=counts(panels.flatMap(c=>(c.devices??[]).map(a=>idOf(a.d?.id))));
 const duplicateDevices=new Set([...occurrences].filter(([,n])=>n>1).map(([id])=>id));
 const active=extras.filter(e=>e&&e.active!==false);
 const gateIds=counts(active.filter(e=>refs.has(e.type)).map(e=>idOf(e.id)));
 // Prefer the active extra as the single source of truth when it has a stable ID.
 const kmIds=new Set(active.filter(e=>e.type==='km'&&e.port==='aux'&&idOf(e.id)).map(e=>e.id));
 const assigned=[],unassigned=[],warnings=[],byId=new Map(),unplaced=new Map();
 for(const panel of panels){
  const valid=!!idOf(panel.id)&&ids.get(idOf(panel.id))===1;
  const plan=makePlan(panel,valid);
  if(valid){assigned.push(plan);byId.set(panel.id,plan);}
  else{
   unassigned.push(plan);
   plan.warnings.push(idOf(panel.id)?'Дублируется идентификатор панели.':'Источник не размещён в фактической панели.');
   if(!panel.id&&panel.section==null)unplaced.set('',plan);
  }
  for(const entry of sources(panel)){
   if(!entry.device&&kmIds.has(entry.row.extraId))continue;
   collect(plan,entry,duplicateDevices);
  }
 }
 for(const e of active){
  // Legacy KM rows without IDs are already projected in the input schedule.
  if(e.type==='km'&&e.port==='aux'&&!idOf(e.id)&&e.spec)continue;
  const panelId=e.panelId??'';
  let plan=byId.get(panelId);
  if(!plan){
   if(!unplaced.has(panelId)){
    const missing=makePlan({},false);
    missing.requestedPanelId=panelId||null;
    missing.warnings.push(panelId?'Назначенная панель отсутствует или неоднозначна.':'Панель не назначена.');
    unassigned.push(missing);unplaced.set(panelId,missing);
   }
   plan=unplaced.get(panelId);
  }
  if(!validQty(e.qty)){plan.warnings.push('Проверьте количество дополнительного оборудования.');continue;}
  const ref=refs.get(e.type);
  if(e.type==='km'&&e.port==='aux'){plan.di+=e.qty;plan.do+=e.qty;plan.relayCount=(plan.relayCount||0)+e.qty;}
  else if(ref&&e.port==='gateway'){
   const explicitId=idOf(e.id);
   const invalid=!!((explicitId&&gateIds.get(explicitId)!==1)||(e.spec?.ref&&e.spec.ref!==ref));
   const id=explicitId||JSON.stringify(['local',panelId,e.type,e.index??plan.gateways.length]);
   plan.gateways.push({id,ref,qty:e.qty,ports:2,nodes:0,explicitId:!!explicitId,invalid});
   if(plan.id&&!invalid)plan.gatewaysAssigned+=e.qty;
   if(invalid)plan.warnings.push('Проверьте идентификатор и артикул шлюза '+ref+'.');
  }else if(e.type==='io'){plan.ioStations+=e.qty;}
  else if(ref||e.port==='gateway')plan.warnings.push('Не подтверждены тип или интерфейс шлюза.');
  else collect(plan,{row:{...e.spec,port:e.port,qty:e.qty,position:e.position??e.spec?.ref??e.spec?.name??e.type},
   extra:e},duplicateDevices);
 }
 for(const plan of [...assigned,...unassigned])finish(plan,assumptions,panelWidths?.[plan.id]);
 const columnRouting=smartRtuMode==='column'?allocateColumnPorts(assigned,unassigned,panels,active,assumptions):null;
 for(const plan of [...assigned,...unassigned])for(const w of plan.warnings)warnings.push(plan.name+': '+w);
 for(const w of columnRouting?.warnings??[])if(!warnings.includes(w))warnings.push(w);
 return {panels:assigned,unassigned,assumptions,warnings,...(columnRouting?{columnRouting}:{})};
}

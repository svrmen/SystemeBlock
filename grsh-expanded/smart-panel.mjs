import {pmPlan} from './smart-pm.mjs';
import {motorLabel,motorProduct} from './motor-chain.mjs';
// Signal schedule. A source may provide several logical functions over one physical link.
// Source rows 5–22 of Таблица_устройств_для_умного_щита.xlsx, panel example rows 4–10
// of Таблица_устройств_по_колоннам_по_панелям.xlsx and the reviewed panel drawing v5.
import {FAMILIES,supportsIfm,supportsIfmTelemetry,bscmContactConflict,mountLabel} from './catalog.mjs';
import {article} from './references.mjs';
import {planSmartPanels} from './smart-routing.mjs';
import {isModular} from './modular.mjs';
import {ccbControlPlan,ccbContactCheck,effectiveCcbLink,hasCcbStatus,automaticSmartSignals} from './smart-remote.mjs';
import {maximumSignalProfile,resolveModularContacts,modularMxParts} from './smart-modular.mjs';
import {networkEquipmentRows,s250Source} from './smart-network-equipment.mjs';
import {ioEquipmentRows} from './smart-io-selection.mjs';
import {autoAvrController,protectAvrDevice,buildSmartAvrProfile,avrControllers} from './smart-avr.mjs';

export const links={rtu:'RS-485, Modbus RTU',tcp:'Ethernet, Modbus TCP',di:'DI',do:'DO',
 aux:'DI + DO',unknown:'Не определён',zigbee:'Zigbee',gateway:'2 × RS-485 / 1 × RJ45',ethercat:'EtherCAT',ethernet:'Ethernet'};
const source=(name,signals,ports,other={})=>({name,signals,ports,...other});
const avr=(name,ports)=>source(name,'ТС',ports,{avr:true,via:'Локальный АВР · внешние запросы только контроллеру'});
export const extraTypes={
 km:source('Контактор KM · отдельный аппарат','ТС, ТУ',['aux']),
 thermal:source('Система термомониторинга','',['unknown']),
 gw101:source('SystemeGate 100 · 12–36 В DC','',['gateway'],{ref:'GW0101'}),
 gw102:source('SystemeGate 100 · 95–250 В AC/DC','',['gateway'],{ref:'GW0102'}),
 io:source('Станция SystemePLC IO200','',['ethercat']),
 smart:source('SystemeSmart','',['ethernet']),
 gate400:source('SystemeGate 400','',['ethernet']),
 tag:source('Systeme Meters TAG','ТИ',['zigbee']),
 lora:source('Ресивер LoRa','ТС',['rtu']),
 ...Object.fromEntries(Object.entries(avrControllers).map(([k,s])=>[k,avr(s.name,s.ports)])),
 mt96:source('MT-96D','ТИ',['rtu']),
 mt72:source('MT-72D','ТИ',['rtu']),
 sine:source('SystemeSine · СГРМ / АФГ','ТИ',['rtu','tcp']),
 set:source('SystemeSet · УКРМ','ТИ',['rtu']),
};

export const hasIfmSelection=(d,p)=>effectiveCcbLink(d,p)!=='off';
export const wantsSmartTu=d=>d.comm&&['all','tsTu'].includes(d.ifmSignals);
const modes={
 ccb:{ti:'ТИ',both:'ТИ, ТС',ts:'ТС',all:'ТИ, ТС, ТУ',tsTu:'ТС, ТУ'},
 acb:{rtuMonitor:'ТИ, ТС',rtu:'ТИ, ТС, ТУ'},
 modular:{dk:'ДК · 1 DI',sk:'СК · 1 DI',contacts:'ДК + СК · 2 DI'},
 sd:{position:'Положение · 1 DI'},
};
export function signalOptions(d,p){
 const family=FAMILIES[d.frame]?.family;
 const type=isModular(d)?'modular':d.frame==='SD'?'sd':d.kind!=='breaker'?'':family==='CCB'?'ccb':family==='ACB'?'acb':'';
 const options={off:'Не подключён',...modes[type]};
 const auto=automaticSmartSignals(p);
 let mode=d.smartMode,reason='';
 if(type==='ccb'){
  mode=auto?effectiveCcbLink(d,p):d.comm?(d.ifmSignals??(supportsIfmTelemetry(d)?'both':'off')):'off';
  if(!supportsIfm(d))reason='Не подтверждена связка IFM с этим расцепителем';
  if(!supportsIfmTelemetry(d))for(const key of ['ti','both','all'])delete options[key];
 }else if(type==='acb'){
  if(!FAMILIES[d.frame].trips.includes(d.trip))reason='Уточните расцепитель ACB';
  else if(auto)mode='rtuMonitor';
  else if(mode==null)mode=p&&maximumSignalProfile(p)?'rtuMonitor':'rtu';
  if(protectAvrDevice(p,d)){
   if(mode==='rtu')mode='rtuMonitor';
   delete options.rtu;
  }
  options.rtuMonitor='ТИ, ТС · только чтение';
 }else if(auto&&type==='sd')mode='position';
 else if(!type)reason='Нет согласованного интерфейса';
 if(mode!=null&&!Object.hasOwn(options,mode)&&type==='ccb'&&d.comm)reason='Режим IFM не поддержан выбранным расцепителем';
 if(reason||!Object.hasOwn(options,mode))mode='off';
 const conflict=type==='ccb'&&bscmContactConflict(d);
 return {type,options,mode,reason,conflict};
}

// The conflict depends on physical slots, not the software setting for AVR.
export function usesSmartBscm(p,d){return hasCcbStatus(d,p);}
export function setSignalMode(d,mode){
 const {options,reason,conflict,type}=signalOptions(d);
 if(!Object.hasOwn(options,mode)||mode!=='off'&&reason)throw Error(reason||(type==='ccb'?'Режим IFM недоступен для этого расцепителя':'Недоступный сигнал'));
 if(conflict&&['both','ts','all','tsTu'].includes(mode))throw Error('BSCM занимает места OF/SDE. Доступны только ТИ.');
 if(type==='ccb'){
  d.comm=mode!=='off';
  if(d.comm)d.ifmSignals=mode;
  else delete d.ifmSignals;
 }else d.smartMode=mode;
}

export function eligibleIfm(p,mode){
 return p.devices.filter(d=>{const q=signalOptions(d);return q.type==='ccb'&&!q.reason&&!d.comm&&
  Object.hasOwn(q.options,mode)&&(mode==='ti'||!q.conflict)&&!(protectAvrDevice(p,d)&&['all','tsTu'].includes(mode));});
}

function deviceSignals(d,config,controlled,modular,remote,auto){
 const {type,mode}=config,rows=[];
 const add=(name,signals,port,qty=1,via='')=>rows.push({name,signals,port,qty,via,position:d.name,deviceId:d.id});
 if(mode!=='off'){
  if(type==='ccb')add('SystemePact CCB',modes.ccb[mode],'rtu',1,
   (mode==='ti'?'':'BSCM · ')+'CCB cord · IFM'+(!controlled&&['all','tsTu'].includes(mode)?' · Motor COM, ВКЛ/ОТКЛ':''));
  if(type==='acb')add('SystemePact ACB',controlled?'ТИ, ТС':modes.acb[mode],'rtu',1,d.trip+
   (controlled||mode==='rtuMonitor'?' · только мониторинг · проверить интерфейс и карту данных':
    d.trip==='SystemeLogic X'?' · интерфейс RCU: уточнить':' · SPA-SCM: проверить управление 220/230 В AC'));
  if(type==='modular'&&modular){
   for(const c of modular.contacts)rows.push({name:c.label,signals:'ТС',port:'di',qty:1,position:d.name,deviceId:d.id,
    via:c.ref+' · DI через согласование при необходимости',ref:c.ref,contactKey:c.key,check:modular.check});
  }else if(type==='modular')add(modes.modular[mode].split(' · ')[0],'ТС','di',mode==='contacts'?2:1,'IO200 / S250');
  if(type==='sd')add('Положение SD','ТС','di',1,'IO200 / S250');
 }
 if(remote?.mode==='trip'||remote?.mode==='both'){
  const trip=remote.mode==='trip',reserve=remote.projectedOnly;
  const target=trip?(remote.mx.blocked?'MX не подобран':'MX · '+remote.mx.ref):
   (remote.motor.blocked?'привод не подобран':remote.motor.ref);
  const mount=auto&&!trip?' · '+d.frame+' · '+(mountLabel[d.mount]||'проверить исполнение'):'';
  const notice=reserve?'Только резерв DO, ТУ не подтверждено · ':'';
  for(const cmd of trip?['ОТКЛ']:['ВКЛ','ОТКЛ']){
   add('Команда '+cmd+' CCB'+(reserve?' · резерв':''),'ТУ','do',1,
    notice+'Промежуточное реле K → '+target+mount+(trip?' · только отключение':' · '+cmd+' · взаимная блокировка ВКЛ/ОТКЛ'));
   Object.assign(rows.at(-1),{automated:remote.automated,projectedOnly:reserve});
  }
 }
 const feedback=remote?.feedback??[];
 for(const x of feedback){
  const reserve=Boolean(remote.projectedOnly&&x.needed);
  rows.push({name:x.name+(reserve?' · резерв':''),signals:'ТС',port:'di',qty:1,projectedOnly:reserve,
   via:(reserve?'Только резерв DI · ':'')+x.ref+' · '+x.key.toUpperCase()+' · согласование DI',
   check:ccbContactCheck,ref:x.ref,position:d.name,deviceId:d.id});
 }
 // Do not count duplicate OF contacts as distinct states. An installed SDE is
 // independent of SD. Never divert local ATS contacts to the remote I/O.
 if(auto&&type==='ccb'&&d.role==='feeder'&&!controlled&&['off','ti'].includes(mode)){
  const of=Number(d.of),limit=['CCB400','CCB630'].includes(d.frame)?4:2;
  for(const [key,present,state] of [['of',Number.isInteger(of)&&of>0&&of<=limit,'положение'],
    ['sd',d.sd===true,'срабатывание'],['sde',d.sde===true,'электрическое повреждение']]){
   if(!present||feedback.some(x=>x.key===key))continue;
   rows.push({name:'CCB · '+key.toUpperCase()+' · '+state,signals:'ТС',port:'di',qty:1,
    via:'SPC-OFSD-01-06 · проверить свободный контакт и согласование DI',check:ccbContactCheck,
    ref:'SPC-OFSD-01-06',position:d.name,deviceId:d.id});
  }
 }
 if(!auto&&type==='acb'&&d.mount==='drawout'&&d.smartBasket)
  add('Положение корзины','ТС','di',3,'IO200 / S250');
 // A modular line may have a separate contactor on the signal drawing. It is
 // not an orderable contactor selection in the power-device catalogue.
 if(auto){
  // A stale monitoring checkbox alone does not install a contactor. smartKm
  // is the legacy explicit entry for an additional KM on a modular line.
  if(d.upstream===true&&d.upstreamFrame==='SD')
   add('Положение SD','ТС','di',1,'IO200 / S250 · проверить вспомогательный контакт');
  if((d.upstream===true&&d.upstreamFrame==='KM')||(type==='modular'&&d.smartKm===true)){
   add('Обратная связь KM','ТС','di',1,'IO200 / S250 · проверить вспомогательный контакт');
   if(!controlled)add('Команда KM','ТУ','do',1,'Промежуточное реле K · проверить катушку KM');
  }
 }else if((d.upstream&&d.smartUpstream)||(type==='modular'&&d.smartKm)){
  const km=type==='modular'||d.upstreamFrame==='KM';
  add(km?'Обратная связь KM':'Положение SD','ТС','di',1,'IO200 / S250');
  if(km&&!controlled)add('Команда KM','ТУ','do',1,'Промежуточное реле K');
 }
 return rows;
}

function validExtra(e){
 return e&&typeof e.type==='string'&&Object.hasOwn(extraTypes,e.type)&&extraTypes[e.type].ports.includes(e.port)&&
  typeof e.panelId==='string'&&Number.isInteger(e.qty)&&e.qty>=1&&e.qty<=999;
}
export function validateSmartProject(p){
 const {smartAvrController,smartAvrRemote,smartRtuMode,smartSignalProfile}=p.settings;
 if(p.settings.smartPanel===true&&p.settings.avr!==undefined&&typeof p.settings.avr!=='boolean')throw Error('Проверьте режим АВР');
 if(smartAvrController!==undefined&&(typeof smartAvrController!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(smartAvrController)))throw Error('Проверьте выбор контроллера АВР');
 if(smartAvrRemote!==undefined&&typeof smartAvrRemote!=='boolean')throw Error('Проверьте режим запросов АВР');
 if(smartRtuMode!==undefined&&!['column','legacy'].includes(smartRtuMode))throw Error('Проверьте распределение RS-485');
 if(p.settings.smartRemoteIfm!==undefined&&typeof p.settings.smartRemoteIfm!=='boolean')throw Error('Проверьте настройку выноса IFM');
 if(p.settings.smartGatewayCrossSection!==undefined&&typeof p.settings.smartGatewayCrossSection!=='boolean')throw Error('Проверьте настройку межсекционных связей');
 if(p.settings.smartShareOverflow!==undefined&&typeof p.settings.smartShareOverflow!=='boolean')throw Error('Проверьте настройку общей линии IFM');
 if(smartSignalProfile!==undefined&&!['max','legacy'].includes(smartSignalProfile))throw Error('Проверьте профиль сигналов');
 if(p.settings.smartAutomationPolicy!==undefined&&![1,2].includes(p.settings.smartAutomationPolicy))throw Error('Проверьте версию автоматического сбора сигналов');
 if(p.settings.smartReservePct!==undefined&&(!Number.isInteger(p.settings.smartReservePct)||p.settings.smartReservePct<0||p.settings.smartReservePct>100))throw Error('Запас должен быть от 0 до 100%');
 if(p.settings.smartPanel!==undefined&&typeof p.settings.smartPanel!=='boolean')throw Error('Проверьте режим умного щита');
 if(p.smartExtras!==undefined&&(!Array.isArray(p.smartExtras)||p.smartExtras.length>1000||
    p.smartExtras.some(e=>!validExtra(e))))throw Error('Проверьте оборудование умного щита');
 for(const d of p.devices){
  if(d.ifmSignals!==undefined&&!Object.hasOwn(modes.ccb,d.ifmSignals))throw Error('Проверьте выбор сигналов IFM');
  if(d.smartLegacyIfm!==undefined&&!['all','tsTu'].includes(d.smartLegacyIfm))throw Error('Проверьте исходный режим ТУ');
  if(automaticSmartSignals(p)&&FAMILIES[d.frame]?.family==='CCB'&&['motor','mx','mn','comm'].some(k=>d[k]!=null&&typeof d[k]!=='boolean'))
   throw Error('Проверьте выбор привода, расцепителя и связи CCB');
  if(isModular(d)&&d.modularMx!=null&&d.modularMx!==''&&!modularMxParts.some(a=>a.ref===d.modularMx))
   throw Error('Проверьте артикул независимого расцепителя MX Systeme9');
 }
}
// A layout rebuild regenerates column IDs. Retain an assignment only for an
// identical set of apparatus in the same section. Split or removed panels need review.
export function remapSmartExtras(p,oldColumns){
 if(!p.smartExtras?.length)return;
 const signature=c=>JSON.stringify([c.section,c.role,[...c.devices].sort()]);
 const current=new Map(p.columns.filter(c=>c.devices.length).map(c=>[signature(c),c.id]));
 const previous=new Map(oldColumns.map(c=>[c.id,c]));
 for(const e of p.smartExtras){
  const was=previous.get(e.panelId);
  if(was)e.panelId=current.get(signature(was))??'';
 }
}
export function addSmartExtra(p,entry){
 if(!validExtra(entry)||entry.panelId&&!p.columns.some(c=>c.id===entry.panelId))
  throw Error('Проверьте панель, интерфейс и количество от 1 до 999');
 if(extraTypes[entry.type].avr&&!p.settings.avr)throw Error('Включите АВР в схеме');
 if(p.smartExtras?.length>=1000)throw Error('Слишком много строк оборудования');
 const used=new Set((p.smartExtras??[]).map(e=>e.id));
 let id=typeof entry.id==='string'&&entry.id!=='auto'&&/^[a-zA-Z0-9_-]{1,80}$/.test(entry.id)&&!used.has(entry.id)?entry.id:'';
 if(!id)do{id='smart-'+globalThis.crypto.randomUUID();}while(used.has(id));
 (p.smartExtras??=[]).push({...entry,id});
}
function panelName(index){return index<0?'Без панели':'Панель '+(index+1);}
function activeExtra(p,entry){return !extraTypes[entry.type].avr||p.settings.avr;}
export function smartEquipmentRows(p,placement={rows:[],unplaced:[]}){
 const enabled=p.settings.smartPanel===true;
 const rows=(enabled?p.smartExtras??[]:[]).filter(e=>activeExtra(p,e)&&!(e.type==='io'&&p.columns.some(c=>c.id===e.panelId))).map(e=>{
  const {name,ref}=extraTypes[e.type],position=panelName(p.columns.findIndex(c=>c.id===e.panelId));
  if(e.type==='s250')return {ref:'SM252MESC',name,summaryName:name,qty:e.qty,unit:'шт',position,
   status:'calculated',orderConfirmed:false,source:'Проект АВР: проверить модификацию S250, программу, питание и ресурсы. '+s250Source,
   key:JSON.stringify(['smart',e.type])};
  return {ref:ref||'Уточнить',name,summaryName:name,qty:e.qty,unit:'шт',position,
   source:ref?'Тариф SystemeGate 100 · 2026':'Умный щит · уточнить состав и артикул',
   key:JSON.stringify(['smart',e.type])};
 });
 // Electrical accessories are physical order lines even when telemetry is off.
 {
  const panels=new Map(p.columns.map((c,i)=>[c.id,panelName(i)]));
  for(const d of p.devices)if(isModular(d)){
   const selection=resolveModularContacts(p,d);
   for(const c of selection.accessories){
    const position=(d.name||d.id)+' · '+(panels.get(d.columnId)||'Без панели');
    rows.push({ref:c.ref,name:c.label,summaryName:c.label,qty:1,unit:'шт',position,positionId:d.id,panelId:d.columnId,
     source:c.source+' · Systeme9, с. 63–65'+(enabled&&c.key!=='mx'?' · '+selection.check:''),
     key:JSON.stringify(['article',c.ref,'шт'])});
   }
  }
 }
 if(enabled){
  const schedule=signalSchedule(p,placement);
  rows.push(...ioEquipmentRows(p,schedule),...networkEquipmentRows(p,schedule),...schedule.pmPlan.rows);
  const c=schedule.avrProfile?.controller;
  if(c?.proposed){
   const name='SystemePLC SR2 · локальный АВР 2‑2, 24 В DC, 16 DI, 12 релейных DO, Modbus TCP';
   rows.push({ref:c.ref,name,summaryName:name,qty:1,unit:'шт',position:panelName(p.columns.findIndex(x=>x.id===c.panelId)),
    positionId:c.id,panelId:c.panelId,orderConfirmed:false,status:'calculated',source:c.source,key:JSON.stringify(['article',c.ref,'шт'])});
  }
 }
 return rows;
}

function panel(id,index,section){
 return {id,index,section,name:panelName(index),devices:[],rows:[],rails:[],groups:[]};
}
export function signalSchedule(p,placement){
 const panels=p.columns.map((c,i)=>({...panel(c.id,i,c.section),role:c.role,smartRtuLengthM:c.smartRtuLengthM})),byId=new Map(panels.map(c=>[c.id,c]));
 const pending=new Map(),warnings=[];
 function find(id,section){
  if(byId.has(id))return byId.get(id);
  if(!pending.has(section))pending.set(section,panel('',-1,section));
  return pending.get(section);
 }
 const rails=new Map();
 for(const r of placement.rows){
  const dest=byId.get(r.c.id);
  dest.rails.push(r);
  for(const d of r.devices)rails.set(d.id,{id:dest.id,name:dest.name,label:dest.name+' · '+r.slot+'М'});
 }
 const totals=Object.fromEntries(Object.keys(links).map(key=>[key,0]));
 let linked=0;
 const contactChecks=new Set(),auto=automaticSmartSignals(p);
 for(const d of p.devices){
  const dest=find(d.columnId,d.section),config=signalOptions(d,p),controlled=protectAvrDevice(p,d);
  const modular=config.type==='modular'?resolveModularContacts(p,d):null;
  if(modular){
   config.mode=p.settings.smartPanel?(modular.mode??'off'):'off';
   if(modular.unconfirmed){config.reason=modular.check;warnings.push(d.name+' · '+modular.check);}
   else if(p.settings.smartPanel&&modular.contacts.length)contactChecks.add(modular.check);
  }
  if(config.type==='ccb'){
   if(config.conflict&&(auto&&d.comm||['both','ts','all','tsTu'].includes(config.mode))){
    config.mode=effectiveCcbLink(d,p);
    const reason=controlled?'местный АВР занимает OF/SDE':'места OF/SDE заняты';
    warnings.push(d.name+' · '+reason+'. BSCM и ТС по Modbus исключены; проверить цепи обратной связи.'+
     (!controlled&&wantsSmartTu(d)?' Цифровое ТУ недоступно.':''));
   }
   if(controlled){
    if(config.mode==='all')config.mode='both';
    else if(config.mode==='tsTu')config.mode='ts';
    if(wantsSmartTu(d)||d.smartTuWired||auto&&d.smartLegacyIfm)warnings.push(d.name+' · прямое ТУ исключено: управление только через местный АВР.');
   }
  }
  const remote=ccbControlPlan(p,d);
  if(remote?.reasons.length)warnings.push(d.name+' · '+remote.reasons.join(' '));
  if(remote?.legacyNotice)warnings.push(d.name+' · '+remote.legacyNotice);
  if(auto&&config.type==='acb'&&d.mount==='drawout')
   warnings.push(d.name+' · корзина ACB: проверить комплект концевиков. Три DI положения не учтены без подтверждённых контактов.');
  if(auto&&d.upstream===true&&!['KM','SD'].includes(d.upstreamFrame))
   warnings.push(d.name+' · тип аппарата перед выключателем не подтверждён, его сигналы не учтены.');
  const rows=deviceSignals(d,config,controlled,modular,remote,auto);
  const km=p.settings.smartPanel&&d.motorChain?.inline&&motorProduct(d,'contactor');
  if(km?.compactPlate){
   const position=motorLabel(d,'contactor');
   rows.push({name:'Положение '+position,signals:'ТС',port:'di',qty:1,position,
    deviceId:d.id,kmId:'km:inline:'+d.id,via:km.ref+' · вспомогательный контакт → DI',readOnly:true});
   contactChecks.add('KM · проверьте доступность вспомогательного контакта и согласование с входом DI.');
  }
  if(rows.some(r=>r.ref==='SPC-OFSD-01-06'))contactChecks.add(ccbContactCheck);
  const ifm=rails.get(d.id),rail=ifm?.label;
  if(ifm&&ifm.id!==dest.id)warnings.push(d.name+' · '+dest.name+' → IFM на другой рейке ('+rail+'). Проверьте длину CCB cord.');
  if(rows.length)linked++;
  if(config.type==='ccb'&&d.comm&&['ti','both','all'].includes(config.mode)&&!article(d)?.code?.endsWith('C'))
   warnings.push(d.name+' · ТИ: подтвердите коммуникационное исполнение по точному референсу');

  if(!controlled&&config.type==='acb'&&config.mode==='rtu')
   warnings.push(d.name+' · ТУ ACB: подтвердите интерфейс '+(d.trip==='SystemeLogic X'?'RCU':'SPA-SCM')+', питание, блокировки и схему управления');
  if(d.comm&&config.type==='ccb'&&rows[0]?.port==='rtu')Object.assign(rows[0],{rail:rail||'Нет места',ifmPanelId:ifm?.id??null,ifmPanelName:ifm?.name??null});
  dest.devices.push({d,...config,rows,rail,...(remote?{remote}:{})});
  dest.rows.push(...rows);
 }
 warnings.push(...contactChecks);
 const avr=autoAvrController(p);
 if(avr)byId.get(avr.panelId).rows.push({name:avr.label,ref:avr.ref,signals:'ТС',port:'tcp',ports:['tcp'],qty:1,
  position:'АВР 2‑2',via:'Местный АВР · Modbus TCP',readOnly:true,commandsEnabled:false});
 const pm=pmPlan(p);
 warnings.push(...pm.warnings);
 for(const meter of pm.meters)byId.get(meter.panelId).rows.push({
  name:'SystemeMeters '+meter.ref,ref:meter.ref,signals:meter.signals,port:meter.port,ports:[meter.port],
  qty:1,position:meter.label+' · '+meter.position+' · '+meter.deviceId,
  via:'Modbus TCP → коммутатор · независимое измерение ввода',meterId:meter.id,
  sourceDeviceId:meter.deviceId,readOnly:true,commandsEnabled:false,
 });
 const extras=(p.smartExtras??[]).map((e,index)=>{
  const spec=extraTypes[e.type],dest=byId.get(e.panelId),active=activeExtra(p,e);
  if(active){
   const dest=find(e.panelId,null),position=spec.ref||spec.name;
   if(e.type==='km'){dest.rows.push({name:'Обратная связь KM',signals:'ТС',port:'di',qty:e.qty,via:'IO200 / S250',position,extraId:e.id},{name:'Команда KM',signals:'ТУ',port:'do',qty:e.qty,via:'Промежуточное реле K',position,extraId:e.id});}
   else dest.rows.push({...spec,port:e.port,qty:e.qty,position,extraId:e.id});
   if(e.type==='thermal')warnings.push('Система термомониторинга: интерфейс не назначен, не учитывается как RTU.');
  }
  else warnings.push(spec.name+' · АВР выключен, строка исключена из расчёта');
  return {...e,index,spec,active,panel:dest};
 });
 if(placement.unplaced.length)warnings.push('IFM без места на отдельной DIN-рейке · '+placement.unplaced.map(d=>d.name).join(', '));
 if(pending.size)warnings.push('Часть позиций без панели. Проверьте компоновку и назначение дополнительного оборудования.');
 panels.push(...pending.values());
 for(const dest of panels){
  const groups=new Map();
  for(const row of dest.rows){
   const key=JSON.stringify([row.name,row.port,row.signals]);
   if(!groups.has(key))groups.set(key,{...row,qty:0,positions:[]});
   const group=groups.get(key);
   group.qty+=row.qty;group.positions.push(row.position);
   totals[row.port]+=row.qty;
  }
  dest.groups=[...groups.values()];
  dest.devices.sort((a,b)=>a.d.slot-b.d.slot||a.d.lane-b.d.lane);
 }
 const gate400=extras.filter(e=>e.active&&e.type==='gate400'&&e.panel).reduce((n,e)=>n+e.qty,0);
 if(totals.zigbee>50*gate400)warnings.push('Для TAG проверьте число SystemeGate 400 и распределение: до 50 TAG на подтверждённый шлюз.');
 const routing=planSmartPanels(panels,extras,{reservePct:p.settings.smartReservePct??20,smartRtuMode:p.settings.smartRtuMode,
  smartGatewayCrossSection:p.settings.smartGatewayCrossSection,
  smartShareOverflow:p.settings.smartShareOverflow,
  smartIoSelection:p.settings.smartPanel===true,panelWidths:Object.fromEntries(p.columns.map(c=>[c.id,c.width]))});
 const model={panels,totals,linked,extras,warnings,pmPlan:pm,ifmCount:rails.size+placement.unplaced.length,routing};
 if(p.settings.smartPanel&&p.settings.avr)model.avrProfile=buildSmartAvrProfile(p,model);
 return model;
}

// Export the same three subcolumns per panel as the panel workbook, plus an itemized signal list.
function csvCell(value){
 const s=String(value??'');
 return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
}
export function scheduleCsv({panels,avrProfile}){
 const section=c=>c.section?'Секция '+c.section:'Секция не назначена';
 const summary=[
  panels.flatMap((c,i)=>[i&&c.section===panels[i-1].section?'':section(c),'','']),
  panels.flatMap(c=>[c.name,'','']),
  panels.flatMap(()=>['Источник сигнала','Кол-во','Тип связи']),
 ];
 for(let i=0;i<Math.max(0,...panels.map(c=>c.groups.length));i++){
  summary.push(panels.flatMap(c=>{
   const g=c.groups[i];
   return g?[[g.name,g.signals||g.ref].filter(Boolean).join(' · '),g.qty,links[g.port]]:['','',''];
  }));
 }
 summary.push([],['Секция','Панель','Позиция','Источник','Сигналы','Количество','Интерфейс','Оборудование','Размещение IFM']);
 for(const c of panels)for(const r of c.rows)
  summary.push([section(c),c.name,r.position,r.name,r.signals,r.qty,links[r.port],r.via,r.rail]);
 if(avrProfile?.enabled){
  const a=avrProfile,c=a.controller;
  summary.push([],['Локальный АВР · проектный профиль, без выдачи команд'],['Контроллер',c.label,c.port?links[c.port]:'Проверить интерфейс',
   panels.find(p=>p.id&&p.id===c.panelId)?.name||'Панель не назначена']);
  for(const [label,items] of [['Состояния АВР',a.statuses],['Телеметрия аппаратов',a.measurements],['Запросы',a.requests],
    ['Условия',a.conditions],['Проверить',a.warnings]])for(const value of items)summary.push([label,value]);
 }
 return '\uFEFF'+summary.map(row=>row.map(csvCell).join(';')).join('\r\n');
}

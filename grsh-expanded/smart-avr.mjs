// Read-only engineering projection. No addresses, command words, I/O mappings or
// network clients. The local ATS must remain autonomous from SCADA and the gateway.
// Interface examples (not automatic article selections):
// https://systeme.ru/product/ZR2PP11P7 — SR2, one RS-485 Master/Slave and RJ45.
// https://systeme.ru/product/SM252MESC — S250, RTU, Ethernet and EtherCAT.
// https://systeme.ru/download/albom-primenenii-systemeplc-sr-dlia-avr
// The set of offered controller families/ports comes from the user's signal sheet.
import {article,motorSelection} from './references.mjs';
export const avrControllers={
 s250:{name:'SystemePLC S250',ports:['rtu','tcp']},
 sr1:{name:'SystemePLC SR1',ports:['rtu']},
 sr2:{name:'SystemePLC SR2',ports:['rtu','tcp']},
 b107:{name:'БМРЗ-107-АВР',ports:['rtu']},
 b159:{name:'БМРЗ-159-ПЛК',ports:['rtu','tcp']},
};
const active=p=>p?.settings?.smartPanel===true&&p.settings.avr===true&&p.settings.scheme!=='one';
export function protectAvrDevice(project,d){
 return active(project)&&['incoming','tie'].includes(d?.role);
}
// Local hardware is not a command channel. ACB MCH/XF/MX are supplied in
// the selected circuit-breaker kit; a CCB MT has its own catalogue selection.
// This projection is for labels only: never assign I/O or add BOM quantities here.
export function avrDriveDisplay(project,d){
 if(!protectAvrDevice(project,d)||d.kind!=='breaker'||!(/^(ACB|CCB)/.test(d.frame??'')))return null;
 const blocked=(detail)=>({label:'Привод АВР: уточнить',title:'Привод АВР не подтверждён',detail,confirmed:false,localOnly:true,commandsEnabled:false,ref:null});
 if(!d.motor)return blocked('Моторный привод не выбран.');
 if(d.frame.startsWith('ACB')){
  const kit=article(d);
  if(!kit?.code||!kit.included?.includes('MCH'))return blocked('Не подтверждён комплект MCH/XF/MX для выбранного аппарата.');
  return {label:'MCH/XF/MX · АВР',title:'Моторный привод и катушки АВР',detail:kit.included+'. MCH — взвод пружины, XF — включение, MX — отключение.',confirmed:true,localOnly:true,commandsEnabled:false,ref:kit.code,includedInBreaker:true};
 }
 const mt=motorSelection(d);
 if(mt.blocked||!mt.ref||mt.ref==='Уточнить')return blocked(mt.reason||'Не подтверждён мотор-редуктор MT.');
 return {label:'MT · АВР',title:'Мотор-редуктор АВР',detail:mt.name,confirmed:true,localOnly:true,commandsEnabled:false,ref:mt.ref,includedInBreaker:false};
}
// Read-only control caption for the input / bus-tie cards. This never contributes
// a signal, channel, command, equipment row or wiring connection.
export function inputControlDisplay(project,d,network=null){
 if(!project?.settings?.smartPanel||!['incoming','tie'].includes(d?.role)||d?.kind!=='breaker'||!(/^(ACB|CCB)/.test(d.frame??'')))return null;
 const base={commandsEnabled:false,readyForWiring:false,role:d.role};
 if(protectAvrDevice(project,d)){
  const profile=network?.avr,c=profile?.controller,drive=avrDriveDisplay(project,d);
  const localReady=!!drive?.confirmed&&['existing','estimate'].includes(c?.status);
  const plc=['s250','sr1','sr2','b159'].includes(c?.type);
  const remoteAssigned=localReady&&!!profile?.remoteTargetId;
  return {...base,mode:'avr-local',localOnly:true,localReady,showLocalBadge:localReady,controller:c?.label||null,
   label:localReady?(plc?'ТУ: АВР / ПЛК':'ТУ: АВР'):'ТУ: АВР не настроено',
   remoteLabel:remoteAssigned?'АСУ: запрос назначен':profile?.remoteRequested?'Проверить запрос АСУ':'',
   remoteAssigned,controllerProposed:c?.status==='estimate',
   detail:[localReady?(c.status==='estimate'?'Местный АВР, проектный контроллер '+c.label+'.':'Местный АВР, выбран '+c.label+'.'):'Местный АВР: подтвердить привод, контроллер и схему.',
    remoteAssigned?'АСУ передаёт только запрос разрешённого сценария; решение принимает местный АВР.':profile?.remoteTargetId?'Запрос привязан к контроллеру, но исполнительный путь аппарата не подтверждён.':profile?.requests?.[0]||'Внешний запрос к контроллеру не назначен.',
    'Прямое внешнее ТУ на аппарат исключено. Проверить разрешение ДУ, обратные связи и блокировки. Команды не отправляются.'].join(' ')};
 }
 // In a non-ATS board describe only the already projected path; never enable a new mode.
 const ls=(network?.links??[]).filter(l=>l.deviceId===d.id&&!l.readOnly);
 const hasTu=l=>String(l.signals??'').split(',').some(v=>v.trim()==='ТУ');
 const wire=ls.filter(l=>l.kind==='do'&&hasTu(l)&&!l.open&&l.ioCardId&&Number.isInteger(l.channelFrom));
 const digital=ls.find(l=>['rtu','ulp'].includes(l.kind)&&hasTu(l)&&!l.open&&l.to);
 const rtu=ls.find(l=>l.kind==='rtu'&&hasTu(l)&&!l.open&&l.gatewayId&&l.to);
 if(wire.length){
  const reserve=wire.some(l=>l.projectedOnly);
  return {...base,mode:reserve?'do-reserve':'do-project',localOnly:false,showLocalBadge:false,
   label:reserve?'ТУ: DO (резерв)':'ТУ: DO (проект)',
   detail:reserve?'Каналы в резерве, исполнительный путь не подтверждён.':'Имеется проектное назначение дискретных каналов к существующему приводу/расцепителю; проверить согласование, разрешение ДУ и блокировки.'};
 }
 if(digital&&rtu){
  const acb=d.frame.startsWith('ACB'),assigned=rtu.routeConfirmed===true&&!rtu.proposed;
  return {...base,mode:assigned?'digital-assigned':'digital-project',localOnly:false,showLocalBadge:false,
   label:acb?(assigned?'ТУ: Modbus RTU':'ТУ: RTU (проект)'):(assigned?'ТУ: IFM / RTU':'ТУ: IFM (проект)'),
   detail:(assigned?'Маршрут обмена назначен в проекте. ':'Маршрут обмена предварительный. ')+
    'Проверить исполнение интерфейса, исполнительные устройства, разрешение ДУ и блокировки. Передача реальных команд отключена.'};
 }
 return {...base,mode:'not-configured',localOnly:false,showLocalBadge:false,label:'ТУ: не настроено',
  detail:'Подтверждённое назначение исполнительного пути отсутствует. Телеметрия не является разрешением на ТУ.'};
}
function tagInputControl(project,out){
 for(const d of project.devices??[]){
  const display=inputControlDisplay(project,d,out);
  if(!display)continue;
  const n=out.nodes.find(n=>n.kind==='device'&&n.deviceId===d.id);
  if(n)n.inputControl=display;
 }
 return out;
}
const stringId=v=>typeof v==='string'?v.trim():'';
function counts(values){
 const m=new Map();
 for(const x of values)if(x)m.set(x,(m.get(x)??0)+1);
 return m;
}
// Manufacturer's album, page 15: 2 incomers, bus tie, no genset, automatic return.
// This is a local design candidate. Do not bind a SCADA command or borrow IO200.
export function autoAvrController(p){
 if(!active(p)||p.settings.smartAutomationPolicy!==2||!['two-tie','two-one','three-tie','four-tie'].includes(p.settings.scheme)||
    (p.settings.smartAvrController??'auto')!=='auto'||
    (p.smartExtras??[]).some(e=>Object.hasOwn(avrControllers,e.type))||
    !/^(?:systeme\s*plc(?:\s*s250)?)?$/i.test(String(p.survey?.avrType??'').trim())||
    p.settings.dgu||p.survey?.dgu||p.settings.avrReturn===false||p.survey?.avrReturn===false)return null;
 const all=p.devices??[],ds=all.filter(d=>protectAvrDevice(p,d));
 const inputs=ds.filter(d=>d.role==='incoming'),tie=ds.find(d=>d.role==='tie');
 const scheme=p.settings.scheme;
 const code=({ 'two-tie':'2-1','two-one':'2-0','three-tie':'3-1','four-tie':'4-1'})[scheme];
 if(inputs.map(d=>d.section).sort().join('')!==({'2-1':'12','2-0':'11','3-1':'112','4-1':'1122'})[code]||
    ds.length!==inputs.length+Number(code[2]))return null;
 const hostDevice=tie??inputs[0];
 const family=/^ACB/.test(hostDevice.frame)?'ACB':'CCB';
 for(const d of ds){
  const host=(p.columns??[]).filter(c=>c.id===d.columnId);
  if(!d.frame?.startsWith(family)||d.kind!=='breaker'||!d.id||!d.columnId||!d.motor||
     all.filter(x=>x.id===d.id).length!==1||host.length!==1||!host[0].devices?.includes(d.id)||
     scheme!=='four-tie'&&/ДГУ|ДЭС|генератор/i.test(d.name??''))return null;
 }
 return {id:'auto-avr-'+hostDevice.id,label:'SystemePLC S250 · SM252MESC',type:'s250',ref:'SM252MESC',port:'tcp',
  status:'estimate',selectedBy:'proposal',qty:1,panelId:hostDevice.columnId,proposed:true,orderConfirmed:false,
  family,code,source:'https://api.systeme.ru/product/media/download/988890.pdf#page=8'};
}
function selectedController(project,schedule,profile,panelIds){
 const sources=(schedule?.extras??project.smartExtras??[]).filter(e=>e&&e.active!==false);
 const ids=counts(sources.map(e=>stringId(e.id))),requested=project.settings.smartAvrController??'auto';
 const explicit=requested!=='auto';
 const list=profile.controllers=sources.filter(e=>Object.hasOwn(avrControllers,e.type)).map(e=>{
  const id=stringId(e.id),spec=avrControllers[e.type],panelId=stringId(e.panelId);
  const unique=!!id&&id!=='auto'&&ids.get(id)===1&&e.qty===1;
  const validPort=spec.ports.includes(e.port);
  return {id:id||null,type:e.type,label:spec.name,port:validPort?e.port:null,qty:e.qty,
   panelId:panelIds.get(panelId)===1?panelId:null,unique,validPort};
 });
 const matched=explicit?list.filter(e=>e.id===requested):list;
 const survey=String(project.survey?.avrType??'').trim();
 const generic=!survey||/^systeme\s*plc$/i.test(survey);
 const controller=profile.controller;
 const proposed=!list.length&&!explicit&&autoAvrController(project);
 if(proposed){
  Object.assign(controller,proposed);
  profile.warnings.push('АВР '+proposed.code+' · S250. Проверить модули ввода и вывода, питание и программу по схеме АВР.');
  return;
 }
 if(matched.length!==1||!matched[0].unique){
  if(matched.length){
   controller.status='conflict';
   profile.warnings.push('Неоднозначный контроллер АВР: укажите одну позицию с отдельным идентификатором и количеством 1.');
  }else if(explicit){
   profile.warnings.push('Сохранённый контроллер АВР не найден. Назначьте заново: подмена другим устройством исключена.');
  }else{
   profile.warnings.push('Добавьте один контроллер АВР в «Оборудование», задайте панель и интерфейс.');
  }
  if(!generic)profile.warnings.push('В опросном листе: '+survey+'. Надпись в опросном листе не подтверждает наличие устройства.');
  return;
 }
 const selected=matched[0];
 Object.assign(controller,selected,{selectedBy:explicit?'explicit':'auto'});
 if(!selected.panelId)profile.warnings.push('Назначьте контроллеру АВР физическую панель.');
 if(!selected.validPort)profile.warnings.push('Выбранный интерфейс не предусмотрен для этой позиции АВР.');
 if(!generic){
  const token=survey.replace(/[\s_-]/g,'').toLowerCase();
  const model=Object.keys(avrControllers).find(t=>token.includes(t)||token.includes(avrControllers[t].name.toLowerCase().replace(/[\s_-]/g,'')));
  if(model&&model!==selected.type||!model&&!selected.label.toLowerCase().includes(survey.toLowerCase())){
   profile.warnings.push('Сверьте выбор АВР: в опросном листе «'+survey+'», в оборудовании «'+selected.label+'».');
   controller.surveyConflict=true;
  }
 }
 if(selected.panelId&&selected.validPort)controller.status='existing';
}
// ACB via Modbus, a CCB cord and an auxiliary contact are not the local
// changeover logic. Never derive electrical readiness from a telemetry reading.
function protectedDevices(project,schedule,profile,panelIds){
 const devices=project.devices??[],ids=counts(devices.map(d=>stringId(d.id)));
 const items=new Map();
 for(const p of schedule?.panels??[])for(const v of p.devices??[])items.set(v.d?.id,v);
 for(const d of devices.filter(d=>protectAvrDevice(project,d))){
  const deviceId=stringId(d.id),label=String(d.name||deviceId||'Без позиции');
  const panelId=panelIds.get(d.columnId)===1?d.columnId:null,acb=/^ACB/.test(d.frame??'');
  const monitored=items.get(deviceId)?.rows?.find(r=>r.port==='rtu');
  const signals=monitored?String(monitored.signals||'').split(',').map(x=>x.trim()).filter(x=>['ТС','ТИ'].includes(x)).join(', '):'';
  const descriptor=(d.role==='tie'?'Секционный':('Ввод'+(d.section?' · секция '+d.section:'')))+' · '+label;
  const unique=!!deviceId&&ids.get(deviceId)===1;
  profile.devices.push({deviceId:deviceId||null,label,role:d.role,section:d.section??null,frame:d.frame??null,acb,
   panelId,signals,unique,trip:d.trip??null,rating:d.rating??null,drive:avrDriveDisplay(project,d)});
  if(!unique)profile.warnings.push(descriptor+': укажите уникальный идентификатор аппарата.');
  if(!panelId)profile.warnings.push(descriptor+': аппарат без однозначно заданной панели.');
  if(signals)profile.measurements.push(descriptor+' · '+(d.frame||'')+' · '+signals+' по RTU'+
   (acb?' (ACB, отдельно от АВР).':' (через IFM, отдельно от АВР).'));
  else profile.measurements.push(descriptor+(schedule?' · нет назначенной RTU-телеметрии.':' · уточнить по ведомости сигналов.'));
 }
 const required={'two-one':[2,0],'two-tie':[2,1],'three-tie':[3,1]}[project.settings.scheme];
 const actual=['incoming','tie'].map(role=>profile.devices.filter(d=>d.role===role).length);
 const incomplete=required?required.some((n,i)=>n!==actual[i]):!actual[0];
 if(incomplete)profile.warnings.push('Проверьте состав АВР: '+(required?'ожидается вводов '+required[0]+', секционных '+required[1]+'.':'не заданы вводы.'));
 profile.apparatusIdentified=!incomplete&&profile.devices.every(d=>d.unique&&d.panelId);
}
function setRequest(profile,route=true){
 const c=profile.controller;
 const target=profile.remoteRequested&&profile.apparatusIdentified&&c.status==='existing'&&!c.surveyConflict&&route;
 profile.remoteTargetId=target?c.id:null;
 profile.requests=[!profile.remoteRequested?'Только наблюдение. Внешние запросы отключены.':
  target?'АСУ → '+c.label+': запрос на разрешённый сценарий. Решение принимает местный АВР.':
   'Запрос не назначен. Проверьте контроллер, интерфейс, состав аппаратов и размещение.'];
}
export function buildSmartAvrProfile(project,schedule){
 const profile={enabled:active(project),controller:{id:null,type:null,label:'АВР · выбрать модель',port:null,panelId:null,status:'missing'},
  controllers:[],devices:[],statuses:[],measurements:[],requests:[],remoteRequested:false,remoteTargetId:null,
  warnings:[],conditions:[],planningOnly:true,readyForWiring:false,commandsEnabled:false,apparatusIdentified:false};
 if(!profile.enabled)return profile;
 const panelIds=counts((project.columns??schedule?.panels??[]).map(c=>stringId(c.id)));
 selectedController(project,schedule,profile,panelIds);
 protectedDevices(project,schedule,profile,panelIds);
 const c=profile.controller;
 profile.statuses=['Наличие и готовность каждого ввода; источник питания каждой секции.',
  'Положение вводных'+(profile.devices.some(d=>d.role==='tie')?' и секционного аппаратов.':' аппаратов.'),
  'Автоматический / ручной режим; местное / дистанционное управление.',
  'Переключение, результат, блокировка и неисправность АВР.'];
 profile.conditions=['Местный АВР работает автономно. Потеря связи с АСУ не должна отключать местную автоматику.',
  'Внешний запрос допустим только в разрешённом режиме, после проверки источников, обратных связей и блокировок. Прямые команды аппаратам исключены.',
  'Согласовать модель, программу, перечень сигналов и карту обмена. Показан проект, команды не отправляются.'];
 if(profile.devices.some(d=>d.acb&&d.signals)){
  profile.conditions.push('Телеметрия ACB — через Gate; проверить исполнение интерфейса и карту данных аппарата.');
  if(c.status==='existing'&&['sr2','s250'].includes(c.type)&&c.port==='tcp')profile.conditions.push(
   'Альтернатива Gate для ACB: опрос с отдельного свободного RS-485 Master '+c.label+
   ' после проверки исполнения, нагрузки, карты данных и программы. Такой порт автоматически не назначается.');
 }
 profile.remoteRequested=project.settings.smartAvrRemote===true;
 setRequest(profile);
 return profile;
}

// Resolve the *proposal* only. An explicit controller row, including its identity,
// card and physical RTU segment, stays in place. No implicit new parts in the BOM.
function removeRedundantPlc(out,avr,sizes){
 const plc=out.nodes.find(n=>n.kind==='plc'&&n.proposed);
 if(!plc)return;
 const io=out.links.filter(l=>l.kind==='ethercat'&&l.masterId===plc.id);
 // The local ATS is independent. A separate feeder-control task must
 // not disappear when an SR-series controller has already been selected.
 const remote=(plc.ccbControlIds?.length??0)>0;
 if(out.avr.controller.proposed&&(remote||io.length))return;
 if(remote&&out.avr.controller.type!=='s250'){
  out.avr.conditions.push('Отдельный ПЛК для ТУ отходящих CCB. Автоматика ввода не заменяет его блокировки.');
  return;
 }
 if(remote){
  avr.ccbControlIds=plc.ccbControlIds.slice();avr.masterCandidateRef='SM252MESC';
  out.avr.warnings.push('ТУ отходящих CCB и АВР: проверить возможность разделения задач на одном SM252MESC. АВР остаётся автономным.');
 }
 if(io.length&&out.avr.controller.type!=='s250'){
  out.avr.conditions.push('Отдельный ведущий EtherCAT предложен для IO200, а не для дублирования АВР.');
  plc.purpose='IO200 · ведущий EtherCAT';
  return;
 }
 if(io.length){
  // S250 is a family; the user must confirm a variant implementing this role.
  avr.ethercatMasterProposed=true;avr.masterCandidateRef='SM252MESC';
  for(const key of ['ethercatSlaves','ethercatLimit','ethercatRequired','overloaded'])if(key in plc)avr[key]=plc[key];
  out.avr.warnings.push('Общая роль АВР и ведущего IO200: подтвердить исполнение S250 с EtherCAT (например, SM252MESC), программу и ресурсы.');
  for(const l of io){
   if(l.from===plc.id){
    l.from=avr.id;l.panelId=avr.panelId;
    const dest=out.nodes.find(n=>n.id===l.to);
    l.crossPanel=!!(avr.panelId&&dest?.panelId&&avr.panelId!==dest.panelId);
   }
   l.masterId=avr.id;
  }
 }
 out.nodes=out.nodes.filter(n=>n!==plc);
 out.links=out.links.filter(l=>l.from!==plc.id&&l.to!==plc.id);
 const sw=out.nodes.find(n=>n.kind==='switch');
 if(!sw)return;
 const used=out.links.filter(l=>['tcp','ethernet'].includes(l.kind)&&(l.from===sw.id||l.to===sw.id))
  .reduce((n,l)=>n+(l.qty||1),0);
 const required=Math.ceil(used*(100+(out.assumptions?.reservePct??20))/100);
 const candidate=sizes?.find(([n])=>n>=required);
 Object.assign(sw,{portsUsed:used,portsRequired:required});
 if(sizes)Object.assign(sw,{portCount:candidate?.[0]??null,candidateRef:candidate?.[1]??null});
 out.warnings=out.warnings.filter(w=>!/^Требуется \d+ портов Ethernet с запасом/.test(w));
 if(!sw.portCount||sw.portCount<required)out.warnings.push('Требуется '+required+
  ' портов Ethernet с запасом. Уточнить состав коммутаторов и межкоммутаторные линии.');
}
function placeholder(kind,tag,label,panelId,fields={}){
 return {id:JSON.stringify([kind,tag]),kind,label,panelId,sourcePanelId:panelId,deviceId:null,extraId:null,
  gatewayId:null,cardId:null,status:'missing',proposed:false,placed:false,railSlot:null,uid:null,port:null,address:null,
  ...fields};
}
export function applyAvrNetwork(project,schedule,out,switchSizes){
 if(!active(project)||out.avr?.enabled)return tagInputControl(project,out);
 const profile=out.avr=buildSmartAvrProfile(project,schedule),c=profile.controller;
 const candidates=(c.status==='existing'||c.proposed)?out.nodes.filter(n=>n.kind==='extra'&&n.extraId===c.id&&
   n.panelId===c.panelId&&n.interface===c.port):[];
 let avr;
 if(candidates.length===1){
  avr=candidates[0];
  Object.assign(avr,{kind:'avr',controllerType:c.type,label:c.label,commandsEnabled:false,localAutonomous:true});
  removeRedundantPlc(out,avr,switchSizes);
 }else{
  if(c.status==='existing'||c.proposed){
   c.status='missing';
   profile.warnings.push('Контроллер не найден в расчётной сети этой панели. Требуется проверка назначения.');
  }
  avr=placeholder('avr','unresolved',c.id?c.label:'АВР · выбрать модель',null,
   {controllerType:c.type,interface:null,commandsEnabled:false,localAutonomous:true});
  out.nodes.push(avr);
 }
 // Requests share the telemetry transport; no parallel fictitious SCADA cable.
 const uplink=out.links.find(l=>l.from===avr.id&&l.to&&!l.open&&l.kind===c.port);
 const route=!!uplink&&(c.port==='tcp'||!!avr.gatewayId);
 if(!route&&c.status==='existing')profile.warnings.push('Нет подтверждённого маршрута обмена АВР, проверьте интерфейс и шлюз.');
 setRequest(profile,route);
 if(uplink){
  uplink.avrTelemetry=true;uplink.avrRequest=!!profile.remoteTargetId;
  uplink.requestTargetId=profile.remoteTargetId;uplink.signals='ТС';uplink.commandsEnabled=false;
 }
 profile.controllerNodeId=avr.id;
 const protectedIds=new Set(profile.devices.map(d=>d.deviceId).filter(Boolean));
 // A stale imported projection must not reintroduce a direct device command.
 out.links=out.links.filter(l=>l.kind!=='do'||!protectedIds.has(l.deviceId));
 for(const l of out.links)if(protectedIds.has(l.deviceId)&&['rtu','ulp'].includes(l.kind)){
  l.signals=String(l.signals??'').split(',').map(s=>s.trim()).filter(s=>s==='ТС'||s==='ТИ').join(', ');
  if(l.accessories)l.accessories=l.accessories.split(' · Motor COM')[0];
  l.readOnly=true;
 }
 const sourceNodes=new Map(out.nodes.filter(n=>n.kind==='device').map(n=>[n.deviceId,n]));
 for(const d of profile.devices){
  if(!d.panelId||!d.unique)continue;
  let n=sourceNodes.get(d.deviceId);
  if(!n){
   n=placeholder('device',d.deviceId,d.label,d.panelId,{deviceId:d.deviceId,cardId:d.deviceId,
    placed:true,status:'existing',frame:d.frame,trip:d.trip,rating:d.rating});
   out.nodes.push(n);
  }
  n.avrRole=d.role;n.readOnly=true;
  out.links.push({id:'avr-local:'+d.deviceId,kind:'avr',from:n.id,to:avr.id,deviceId:d.deviceId,panelId:d.panelId,
   via:'Локальный АВР',signals:'ТС',logicalOnly:true,commandsEnabled:false,avrRole:d.role,
   status:c.status!=='missing'&&c.status!=='conflict'?'estimate':'missing',proposed:c.status==='existing'||c.status==='estimate',
   segmentId:null,gatewayId:null,port:null,address:null,qty:1,jumper:false,capacityConfirmed:false,
   crossPanel:!!(avr.panelId&&avr.panelId!==d.panelId)});
 }
 out.warnings.push(...profile.warnings);
 return tagInputControl(project,out);
}

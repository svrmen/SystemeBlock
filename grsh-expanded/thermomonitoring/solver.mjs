// Stand-alone, dependency-free; catalogue rules for the NКУ monitoring prototype.
// No serial numbers, radio coverage or site installation data are inferred from the drawing.
import {buildThermalCabinetPlan} from './cabinet-plan.mjs';
export const LIMITS = Object.freeze({ receiver:96, span:5, hmiPoints:250, hmiReceivers:8, hmiSections:2, hmiFeedersPerSection:24 });
const names = Object.freeze({SM01001:'Датчик температуры проводника, пассивный', SM01002:'Датчик температуры поверхности, активный', SM01007:'Датчик температуры и влажности воздуха', SM01016:'Датчик температуры проводника, активный на ремешке', SM02003:'Ресивер, внешняя антенна, до 96 датчиков',HMISGUSTM10A0:'Панель оператора термомониторинга, 10″'});
const norm = v => typeof v==='string'||typeof v==='number'?String(v).trim():'';
const numeric = v => typeof v==='number' && Number.isFinite(v);
const ordered=(a,b)=>a<b?-1:a>b?1:0;
const unique=a=>[...new Set(a)];
const absent=v=>v==null||v==='';
function candidate(loc) {
  const res=(ref,status,selectionNote)=>({sensorRef:ref,status,selectionNote});
  const no=msg=>res(null,'unresolved',msg);
  const knownCategories=['before','after','hbb-joint','hbb-vbb','busduct','cable','ambient'];
  if (!knownCategories.includes(loc.category)) return no('Тип физической точки не задан в справочнике.');
  if (loc.exists===false || loc.installable===false || loc.blocked===true) return no('Точка отсутствует или монтаж явно запрещен.');
  if (loc.category==='ambient') return res('SM01007',loc.mountVerified===true&&loc.ambientConditionsVerified===true?'verified':'provisional','Измеряется воздух, не температура шины. Проверить место и условия размещения.');
  if (String(loc.phase).toUpperCase()==='PE') return no('Контроль PE не задан в этом подборе; PE не является нейтралью.');
  if (loc.surfaceType==='external-busduct-joint'||loc.measurementKind==='busduct-housing') {
    if (loc.category!=='busduct') return no('Несогласованный тип точки: поверхность блока шинопровода.');
    if (loc.surfaceMountVerified!==true||loc.surfaceConditionsVerified!==true) return no('SM01002 возможен на наружной поверхности соединительного блока после проверки крепления и условий.');
    return res('SM01002','verified','Контроль наружной поверхности блока, не фазного проводника.');
  }
  const low=loc.effectiveMinA, high=loc.effectiveMaxA, at=loc.currentA, nominal=loc.nominalA, f=loc.frequencyHz;
  for (const n of [low,high,at,nominal,f]) if (!absent(n) && (!numeric(n)||n<0)) return no('Ток и частота должны быть неотрицательными числами.');
  if(numeric(low)&&numeric(high)&&low>high) return no('Минимальный ток указан выше максимального.');
  if(numeric(high)&&numeric(at)&&at>high || numeric(low)&&numeric(at)&&at<low) return no('Текущий ток не входит в заданный рабочий диапазон.');
  const dc=loc.currentType==='DC'||loc.supplyType==='DC'||f===0;
  if(dc && numeric(f)&&f!==0) return no('Для постоянного тока указана ненулевая частота.');
  const active=()=>loc.activeMountVerified===true&&loc.activeConditionsVerified===true
    ?res('SM01016','verified','Активный на ремешке; пригодность монтажа и условий указана в данных точки.')
    :no('Нужен активный датчик SM01016: подтвердите место под ремешок и допустимые условия эксплуатации. В состав не включен.');
  if(dc || (numeric(f)&&(f<10||f>100)) || numeric(low)&&low<=5 || numeric(at)&&at<=5 || numeric(high)&&high<=5 || loc.loadIndependent===true || loc.requiresUnpoweredMonitoring===true || loc.category==='cable'&&loc.passivePowerUnavailable===true) return active();
  if (numeric(high)&&high>4000 || numeric(at)&&at>4000 || numeric(low)&&low>4000 || !numeric(high)&&!numeric(at)&&numeric(nominal)&&nominal>4000) return no('Для SM01001 предел 4000 А на охватываемом проводнике. Нужен ток именно этой полосы или отдельное решение.');
  if ([high,at,low,nominal].every(v=>!numeric(v))) return no('Не указан ток проводника или номинал аппарата для предварительного подбора.');
  if (!numeric(high)&&!numeric(at)&&!numeric(low)&&numeric(nominal)&&nominal<=5) return active();
  if (loc.passiveMountImpossible===true) return no('Пассивный датчик не подходит по монтажу; требуется другой вариант крепления.');
  if (numeric(f)&&numeric(low)&&low>5&&numeric(high)&&high<=4000&&loc.mountVerified===true&&loc.passiveConditionsVerified!==false)
    return res('SM01001','verified','Проверены заданные рабочие токи охваченного проводника, частота и крепление.');
  return res('SM01001','provisional','Для бюджета: проверить рабочий диапазон тока конкретной полосы (>5…4000 А), частоту 10–100 Гц и крепление. Номинал аппарата не подтверждает ток в полосе.');
}
// User's R2 scope: modular apparatus remain visible, but their kits are not monitored.
function locationIndex(geometry) {
  const all=Array.isArray(geometry?.locations)?geometry.locations:[];
  const frames=new Map();
  for(const item of [...(Array.isArray(geometry?.devices)?geometry.devices:[]),...(Array.isArray(geometry?.solids)?geometry.solids:[])]){
    if(!item)continue;
    const frame=norm(item.frame||item.deviceFrame||item.deviceType);
    const id=norm(item.deviceId||(item.category==='device'||item.role==='feeder'||item.role==='incoming'||item.role==='tie'?item.id:''));
    if(id&&frame)frames.set(id,frame);
  }
  const locations=all.filter(p=>{
    if(!p||!norm(p.id)||p.monitorable===false||p.selectable===false||p.thermalSelectable===false||p.modular===true||p.isModular===true||p.exists===false&&p.scenarioOnly!==true)return false;
    const terminal=['before','after','cable'].includes(p.category);
    if(!terminal)return true;
    const frame=norm(p.frame||p.deviceFrame||p.deviceType||p.deviceKind||frames.get(norm(p.deviceId))).toUpperCase().replace(/\s+/g,'');
    // Keep unspecified frame data for backward-compatible caller-supplied locations; never
    // recognize an explicitly different apparatus family as ACB/CCB.
    return !frame||/^(?:A?CCB|MCCB|ACB|SYSTEMEPACTCCB|SYSTEMEPACTACB|СCB|АСВ|ССВ|ЛИТОЙ|ВОЗДУШН)/i.test(frame);
  });
  const byId=new Map(), aliases=new Map(), groups=new Map(), conflicts=new Set(), membership=new Map();
  for(const p of locations) {
    const id=norm(p.id);
    if(byId.has(id)) {conflicts.add(id);continue}
    byId.set(id,p);
    // Group identity originates in the geometry; the guards guarantee one apparatus/side/
    // physical site even if a future producer inadvertently reuses groupId.
    const group=norm(p.groupId);
    const key=group?JSON.stringify([group,norm(p.columnId),norm(p.deviceId),norm(p.side),norm(p.category),p.scenarioOnly===true]):JSON.stringify(['point',id]);
    membership.set(id,key);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(id);
    for(const alias of Array.isArray(p.aliasIds)?p.aliasIds:[]) {
      let a=norm(alias);
      if(a&&!aliases.has(a))aliases.set(a,id);
      else if(a&&aliases.get(a)!==id)aliases.set(a,null);
    }
  }
  return {locations,byId,aliases,groups,membership,conflicts};
}
// N is a board-wide preference. Keep all phase and parallel members together,
// including when an older file contains just one id of a multi-pole group.
export const monitoredPhase=(p,options)=>options?.includeNeutral!==false||norm(p?.phase).toUpperCase()!=='N';
function normalized(index, selectedIds, options) {
  const set=new Set();
  let ids;
  try {ids=typeof selectedIds==='string'?[selectedIds]:Array.from(selectedIds||[])}catch{ids=[];}
  const wanted=new Set(ids.map(norm).filter(Boolean).map(id=>index.byId.has(id)?id:index.aliases.get(id)).filter(Boolean));
  for (const id of wanted) {
    // Removed IDs, including old modular selections, cannot reappear as synthetic points.
    if(!index.byId.has(id))continue;
    for(const member of index.groups.get(index.membership.get(id))||[id]){
      if(monitoredPhase(index.byId.get(member),options))set.add(member);
    }
  }
  return new Set([...set].sort(ordered));
}
export function normalizeSelection(geometry={}, selectedIds=[], options={}) {
  return normalized(locationIndex(geometry),selectedIds,options);
}
export function calculate(geometry={}, selectedIds=[], options={}) {
  const g=geometry||{}, opt=options||{}, notes=new Set(), req=opt.architecture||'auto';
  const columns=Array.isArray(g.columns)?g.columns:[], index=locationIndex(g), {locations,byId,conflicts:conflict}=index;
  const wanted=normalized(index,opt.enabled===false?[]:selectedIds,opt),seenPhysical=new Map();
  const cols=columns.filter(c=>c&&norm(c.id)).map((c,i)=>({...c,idx:i})).sort((a,b)=>numeric(a.x)&&numeric(b.x)?a.x-b.x||a.idx-b.idx:a.idx-b.idx).map((c,i)=>({...c,order:i}));
  const colMap=new Map(cols.map(c=>[norm(c.id),c])); const points=[];
  for(const id of [...wanted].sort(ordered)) {
    const loc=byId.get(id);
    if(!loc || conflict.has(id)){points.push({id,label:loc?.label||id,columnId:loc?.columnId||null,sensorRef:null,status:'unresolved',selectionNote:loc?'В модели повторяется ID точки.':'Выбранной точки нет в этой версии модели.'});continue}
    const phys=norm(loc.physicalPointId||loc.physicalId||loc.physicalKey)||id;
    if(seenPhysical.has(phys)){seenPhysical.get(phys).aliasIds.push(id);notes.add('Повторная ссылка на одну физическую точку учтена один раз.');continue}
    const column=colMap.get(norm(loc.columnId)); const sel=column?candidate(loc):{sensorRef:null,status:'unresolved',selectionNote:'Не найдена колонна для привязки ресивера.'};
    if(loc.scenarioOnly===true&&sel.sensorRef){sel.status='provisional';sel.selectionNote=(loc.variantKind==='adjacent-joint-tap'?'Дополнительная отдельная точка ГШ–РШ рядом со стыком колонн. Выбрана явно. ':'Только сценарий: узел не установлен в исходной компоновке. ')+sel.selectionNote;}
    if(sel.sensorRef==='SM01001'&&loc.mount?.strapReview==='collision-with-copper'){
      sel.status='provisional';
      sel.selectionNote='Лента пересекает медь в модели. Уточнить крепление. '+sel.selectionNote;
    }
    const point={...loc,...sel,id,aliasIds:[id]};points.push(point);seenPhysical.set(phys,point);
  }
  const valid=points.filter(p=>p.sensorRef), unresolved=points.length-valid.length;
  const receivers=[], groups=new Map(), columnZones=new Map();
  const contextByColumn=new Map();
  // Missing per-point room/row metadata inherits an unambiguous context of that
  // physical column, including ambient points. Never merge across known different rooms.
  for(const p of locations){
    const id=norm(p.columnId); if(!colMap.has(id))continue;
    if(!contextByColumn.has(id))contextByColumn.set(id,{roomId:new Set(),rowId:new Set(),coverageZone:new Set()});
    const ctx=contextByColumn.get(id);
    for(const k of ['roomId','rowId','coverageZone'])if(norm(p[k]))ctx[k].add(norm(p[k]));
  }
  const inferred=(c,k)=>{const a=contextByColumn.get(norm(c.id))?.[k];return a?.size===1?[...a][0]:a?.size>1?'unknown:'+norm(c.id):'main'};
  const zoneKey=(p,c)=>JSON.stringify(['roomId','rowId','coverageZone'].map(k=>norm(p[k])||norm(c[k])||inferred(c,k)));
  for(const p of locations){if(!p)continue;const id=norm(p.columnId),c=colMap.get(id);if(!c)continue;if(!columnZones.has(id))columnZones.set(id,new Set());columnZones.get(id).add(zoneKey(p,c));}
  for(const p of valid) {
    const c=colMap.get(norm(p.columnId));const key=zoneKey(p,c);
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p)
  }
  let ordinal=0;
  for(const key of [...groups.keys()].sort(ordered)){
    const list=groups.get(key).sort((a,b)=>colMap.get(norm(a.columnId)).order-colMap.get(norm(b.columnId)).order||ordered(a.id,b.id));
    let offset=0;
    while(offset<list.length){
      const first=colMap.get(norm(list[offset].columnId)).order;const chunk=[];
      while(offset<list.length&&chunk.length<LIMITS.receiver&&colMap.get(norm(list[offset].columnId)).order-first<LIMITS.span)chunk.push(list[offset++]);
      const last=colMap.get(norm(chunk[chunk.length-1].columnId)).order;
      const middle=(first+last)/2;const occupied=unique(chunk.map(p=>norm(p.columnId)));const eligible=cols.filter(c=>c.order>=first&&c.order<=last&&(columnZones.has(norm(c.id))?columnZones.get(norm(c.id)).has(key):zoneKey({},c)===key));const candidates=(eligible.length?eligible:occupied.map(id=>colMap.get(id))).sort((a,b)=>Math.abs(a.order-middle)-Math.abs(b.order-middle)||a.order-b.order);
      const rc={id:'RX-'+String(++ordinal).padStart(2,'0'),ref:'SM02003',columnId:candidates[0].id,pointIds:chunk.map(p=>p.id),coverageStatus:'provisional'};
      receivers.push(rc); chunk.forEach((p,i)=>{p.receiverId=rc.id;p.slot=i+1});
    }
  }
  const typeOK=['auto','hmi','plc'].includes(req); const unsupported=[];
  if(valid.length>LIMITS.hmiPoints)unsupported.push('более 250 датчиков');
  if(receivers.length>LIMITS.hmiReceivers)unsupported.push('более 8 ресиверов');
  const sections=new Set(),feeders=new Map(), serials=new Map();
  for(const p of valid){
    const sec=norm(p.sectionId)||norm(colMap.get(norm(p.columnId))?.sectionId);
    if(sec)sections.add(sec);
    if(p.feederId && sec){
      if(!feeders.has(sec))feeders.set(sec,new Set());feeders.get(sec).add(p.feederId);
      if(p.deviceId&&['before','after'].includes(p.category)){const line=JSON.stringify([sec,p.feederId]);if(!serials.has(line))serials.set(line,new Set());serials.get(line).add(p.deviceId);}
    }
  }
  if(valid.some(p=>p.sensorRef==='SM01002'))unsupported.push('SM01002 на поверхности шинопровода не входит в перечень типовой HMI A01');
  if(sections.size>2) unsupported.push('более двух секций');
  if([...feeders.values()].some(s=>s.size>24))unsupported.push('более 24 отходящих в секции');
  if([...serials.values()].some(s=>s.size>1)||opt.seriesDevices===true)unsupported.push('отдельный контроль последовательных аппаратов одной линии');
  if(opt.dryContact===true)unsupported.push('требуется отдельный сухой контакт');
  if(opt.externalLamps===true)unsupported.push('требуется внешняя сигнализация');
  const has=valid.length>0;
  let architecture=!points.length?'none':!has?'unresolved':req==='plc'||req==='auto'&&unsupported.length?'plc':typeOK?'hmi':'unresolved';
  let architectureStatus='provisional';
  if(!points.length)architectureStatus='not-required';
  else if(!has||!typeOK||req==='hmi'&&unsupported.length)architectureStatus='unresolved';
  let reusedHmi=architecture==='hmi'&&architectureStatus!=='unresolved'&&opt.integrateSmart===true&&opt.existingHmiVerified===true&&['HMISGUSTM10A0','HMISGUIDM128T'].includes(opt.existingHmiRef);
  const cabinetRequested=opt.separateCabinet===true&&opt.enabled!==false;
  if(!cabinetRequested&&reusedHmi)notes.add('Используется подтвержденная существующая панель '+opt.existingHmiRef+'; новая HMI не добавлена.');
  let hmi=!reusedHmi&&architecture==='hmi'&&architectureStatus!=='unresolved'&&opt.includeHmi!==false?1:0;
  if(!cabinetRequested&&has&&architecture==='hmi'&&opt.includeHmi===false&&!reusedHmi)notes.add('HMI не включена: нужен подтвержденный существующий интерфейс или внешний верхний уровень.');
  if(!cabinetRequested&&unsupported.length&&has)notes.add('Ограничения типовой HMI: '+unsupported.join('; ')+'.'+(req==='hmi'?' Выбранная HMI не включена; выберите ПЛК или разделите систему.':' Предусмотрена архитектура с ПЛК.'));
  if(!cabinetRequested&&has&&architecture==='plc')notes.add('ПЛК: конкретные шкаф, питание и модули ввода/вывода не выбраны; в спецификации только подтвержденная номенклатура, без двойного учета шкафа и экрана.');
  if(!typeOK)notes.add('Неизвестный вариант архитектуры.');
  if(!cabinetRequested&&has&&opt.integrateSmart===true)notes.add('Интеграция с умным щитом: проверить карту Modbus и существующие HMI/шлюз. Неподтвержденные шлюзы и дубли не добавлены.');
  if(has)notes.add('Размещение ресиверов предварительное: не более 96 точек и ориентир до 5 колонн на радиозону. Проверить перегородки, положение антенны и фактическую радиосвязь.');
  if(valid.some(p=>numeric(p.nominalA)&&p.nominalA>4000||numeric(p.currentA)&&p.currentA>4000))notes.add('В крупном вводном отсеке проверить прием по обе стороны металлических перегородок; номинал ввода не заменяет проверку радиозон.');
  const scenarios=points.filter(p=>p.scenarioOnly&&p.variantKind!=='adjacent-joint-tap'),adjacent=points.filter(p=>p.variantKind==='adjacent-joint-tap');
  const conflicts=valid.filter(p=>p.sensorRef==='SM01001'&&p.mount?.strapReview==='collision-with-copper');
  if(conflicts.length)notes.add('В модели крепёжная лента пересекает медь. Проверить точки: '+conflicts.length+'.');
  if(scenarios.length)notes.add('Вариант шинопровода: '+scenarios.length+' точек дополнительно. Ввод в щите не изменён.');
  if(adjacent.length)notes.add('Дополнительные точки ГШ–РШ у стыков: '+adjacent.length+'. Это отдельные места контроля; не повторный учёт межколонного стыка.');
  if(cabinetRequested&&opt.dryContact===true)notes.add('Сухой контакт: согласовать назначение, выводы и программу ПЛК.');
  const provisional=valid.filter(p=>p.status==='provisional').length;
  if(provisional)notes.add('Предварительно подобрано точек: '+provisional+'. Референсы учтены для бюджета, не как разрешение на монтаж.');
  if(unresolved)notes.add('Не подобрано точек: '+unresolved+'. Они не включены в количество датчиков и загрузку ресиверов.');
  const cabinetPlan=buildThermalCabinetPlan(g,{summary:{sensors:valid.length},receivers},opt);
  if(cabinetPlan.enabled){
    architecture='plc'; architectureStatus=cabinetPlan.status; reusedHmi=false; hmi=cabinetPlan.status==='unresolved'?0:1;
    for(const warning of cabinetPlan.warnings)notes.add(warning);
    if(opt.integrateSmart===true)notes.add('Интеграция отдельного шкафа с умным щитом: проверить карту Modbus и сеть.');
  }
  const bom=[];
  for(const ref of ['SM01001','SM01002','SM01007','SM01016']){
    const matches=valid.filter(p=>p.sensorRef===ref);const pend=matches.filter(p=>p.status==='provisional').length;
    if(matches.length)bom.push({ref,name:names[ref],qty:matches.length,note:pend?'Предварительно: '+pend+' из '+matches.length+'; проверить перед заказом.':'Подобрано по указанным параметрам точек.'})
  }
  if(receivers.length)bom.push({ref:'SM02003',name:names.SM02003,qty:receivers.length,note:'Предварительное разбиение радиозон; покрытие не проверено.'});
  if(cabinetPlan.enabled)bom.push(...cabinetPlan.bom);
  else if(hmi)bom.push({ref:'HMISGUSTM10A0',name:names.HMISGUSTM10A0,qty:1,note:'Типовая HMI. Перед заказом сверить версию ПО, состав щита и адреса.'});
  return {points,receivers,bom,...(Object.hasOwn(opt,"separateCabinet")||cabinetPlan.enabled?{cabinetPlan}:{}),warnings:[...notes],summary:{selected:points.length,sensors:valid.length,verified:valid.length-provisional,provisional,unresolved,receivers:receivers.length,hmi,reusedHmi,architecture,architectureStatus,coverageStatus:has?'provisional':points.length?'unresolved':'not-required'}};
}

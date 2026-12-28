import {pmPlan} from './smart-pm.mjs';
import {motorLabel} from './motor-chain.mjs';
import {motorProduct} from './motor-catalog.mjs';
import {sections,ifmPlacement} from './core.mjs';
import {planSmartNetwork} from './smart-network.mjs';
import {mountLabel} from './catalog.mjs';
import {article,breakingCapacity} from './references.mjs';
import {ccbControlPlan,motorRequested} from './smart-remote.mjs';
import {hasIfmSelection,usesSmartBscm,signalSchedule} from './smart-panel.mjs';
import {resolveModularContacts} from './smart-modular.mjs';
import {isModular,modularReference} from './modular.mjs';
import {avrControllerName,breakerLabels,conductorMarks,drawMotorPowerBranch,drawing,sourceLead,symbol,tieHalfLength,transformerSymbol} from './drawing.mjs';
import {inputEntryName} from './power-source.mjs';
import {buildThermalGeometry} from './thermomonitoring/geometry-adapter.mjs';
import {readThermoState,thermoCalculationOptions} from './thermomonitoring/board-state.mjs';
import {calculate as calculateThermo} from './thermomonitoring/solver.mjs';

export const surveyFields = [
 ['voltage', 'Номинальное рабочее напряжение, В', 'number'],
 ['frequency', 'Частота, Гц', 'number'],
 ['earthing', 'Система заземления', ['', 'TN-C', 'TN-S', 'TN-C-S', 'TT', 'IT']],
 ['ventilation', 'Вентиляция', ['', 'Естественная', 'Принудительная']],
 ['control', 'Напряжение и источник оперативного питания'],
 ['avrType', 'Устройство АВР'],
 ['earthFault', 'Защита от замыкания на землю'],
 ['surge', 'Защита от перенапряжений'],
 ['indication', 'Световая индикация'],
 ['scada', 'Связь с АСУ ТП'],
 ['signalling', 'Телесигнализация'],
 ['remoteControl', 'Телеуправление'],
 ['metering', 'Телеизмерение'],
 ['conditions', 'Особые условия эксплуатации'],
 ['delivery', 'Способ поставки шкафов'],
 ['packing', 'Упаковка'],
];

export const surveyDefaults = {voltage:400};
const surveyPageNames = ['Параметры НКУ', 'Опросная схема и характеристики'];
const margin = 26;
const leftColumn = 336;
const apparatusWidthMm = 370;
const rowHeight = 29;
const deviceLabelSpacing = 15;

function sheetText(value) {
 // Keep text on one line in the form; the drawing wraps long values inside each cell.
 return String(value ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
}

function wrappedText(g, value, x, y, width, row, size=13, layer='TEXT', id=null, centered=false) {
 const limit = Math.max(4, Math.floor(width/(size*.63)));
 const queue = sheetText(value).split(/\s+/).filter(Boolean);
 const lines = [];
 let line = '';
 while (queue.length) {
  const part = queue.shift();
  if (line && line.length + part.length + 1 > limit) {lines.push(line);line='';}
  if (part.length > limit) {
   for (let start=0; start+limit<part.length; start+=limit) lines.push(part.slice(start,start+limit));
   line=part.slice(Math.floor((part.length-1)/limit)*limit);
  } else line = line ? `${line} ${part}` : part;
 }
 if (line) lines.push(line);
 if (!lines.length) return;
 const spacing = size*1.22;
 const maxLines = Math.max(1,Math.floor((row-size+1)/spacing)+1);
 if (lines.length>maxLines) {
  lines.length=maxLines;
  lines[maxLines-1]=lines[maxLines-1].slice(0,limit-1)+'…';
 }
 const first = y + (row - spacing*(lines.length-1))/2 + (centered?0:size*.34);
 lines.forEach((part,i)=>g.text(x,first+i*spacing,part,size,layer,id,centered));
}

function cellText(g, value, x, y, width, row=rowHeight, size=13, layer='TEXT', id=null) {
 wrappedText(g,value,x+width/2,y,width-16,row,size,layer,id,true);
}

function fittedText(g,value,x,y,width,size,layer,id,centered=false){
 const text=sheetText(value);
 if(!text)return;
 const estimate=[...text].length*size*.66;
 g.text(x,y,text,size,layer,id,centered,Math.min(1,width/estimate));
}

function deviceLabels(g,d,x,y,width,centered=false){
 breakerLabels(d,{separateRating:true}).forEach((value,i)=>
  fittedText(g,value,x,y+i*deviceLabelSpacing,width,10,'TEXT',d.id,centered));
}

// Rows 22–29 of the supplied questionnaire refer to the assigned signal
// sources, not to the mere presence of "Умный щит" or a motor operator.
export function surveyAutomation(p) {
 const fields={},marks=[];
 const result={fields,marks};
 if(p.settings.smartPanel!==true||!p.columns?.length)return result;
 const schedule=signalSchedule(p,ifmPlacement(p));
 const network=planSmartNetwork(p,schedule);
 const nodes=new Map(network.nodes.map(n=>[n.id,n]));
 const links=network.links.filter(l=>l.to&&!l.open&&!l.logicalOnly&&!l.projectedOnly&&
  l.status!=='missing'&&l.qty>0&&nodes.has(l.from)&&nodes.has(l.to));
 // Work back from the external edge. A local ATS chain, a spare station or a
 // dangling IFM is not a SCADA route. EtherCAT data returns via its master.
 const upstream=new Set(links.filter(l=>l.external&&l.kind==='tcp'&&nodes.get(l.to).kind==='scada').map(l=>l.from));
 if(!upstream.size)return result;
 const adjacency=new Map();
 function connect(a,b){
  if(!adjacency.has(a))adjacency.set(a,[]);
  adjacency.get(a).push(b);
 }
 for(const l of links){
  if(['rtu','tcp','ethernet','zigbee'].includes(l.kind))connect(l.to,l.from);
  if(['ethercat','tcp','ethernet'].includes(l.kind))connect(l.from,l.to);
 }
 for(const id of upstream)for(const next of adjacency.get(id)??[])upstream.add(next);
 const devices=new Map(schedule.panels.filter(pl=>pl.id).flatMap(pl=>pl.devices.map(entry=>[entry.d.id,entry])));
 const extras=new Map(schedule.extras.filter(e=>e.active&&e.panel).map(e=>[e.id,e]));
 const groups=['Вводы','Секции','Линии','АВР'];
 const group={incoming:0,tie:1,feeder:2};
 const collect=()=>({roles:new Set(),ports:new Set()});
 const ts=collect(),tu=collect(),ti=collect();
 function add(bucket,role,port){
  if(Number.isInteger(role))bucket.roles.add(role);
  bucket.ports.add(port);
 }
 for(const l of links){
  if(!['di','do','rtu','tcp','zigbee'].includes(l.kind)||!upstream.has(l.kind==='di'?l.to:l.from))continue;
  const n=nodes.get(l.kind==='do'?l.to:l.from);
  if(n.kind==='avr'){
   if(!l.avrTelemetry||network.avr?.controller?.surveyConflict)continue;
   add(ts,3,l.kind);
   if(l.avrRequest&&network.avr.remoteTargetId===n.extraId)add(tu,3,l.kind);
   continue;
  }
  const entry=devices.get(n.deviceId??n.sourceDeviceId);
  const extra=extras.get(n.extraId);
  if(!entry&&!extra||extra?.spec.avr)continue;
  const role=entry?group[entry.d.role]:extra.type==='km'?2:null;
  const signals=(l.signals||extra?.spec.signals||'').split(',').map(s=>s.trim());
  if(signals.includes('ТС'))add(ts,role,l.kind);
  if(signals.includes('ТУ')&&(!entry?.remote?.blocked||l.contact==='Команда KM'))add(tu,role,l.kind);
  // PM5302 and the metering releases provide U, I and energy. An unassigned
  // extra meter supplies a protocol only, never a guessed feeder or phase.
  if(signals.includes('ТИ')){
   const full=n.kind==='pm'||['SystemeLogic 5.2E','SystemeLogic 5.3E','SystemeLogic 6.0E','SystemeLogic 6.0H','SystemeLogic X'].includes(entry?.d.trip);
   add(ti,full?role:null,l.kind);
  }
 }
 if(![ts,tu,ti].some(b=>b.ports.size))return result;
 fields.scada='Ethernet (Modbus TCP)';
 const names={di:'сухие контакты',do:'сухие контакты',rtu:'Modbus RTU',tcp:'Modbus TCP',zigbee:'Zigbee'};
 const mark=(row,col)=>marks.push([row,col]);
 for(const [key,bucket,rows] of [['signalling',ts,[25]],['remoteControl',tu,[28]],['metering',ti,[31,32,33]]]){
  const {roles,ports}=bucket;if(!ports.size)continue;
  const scope=groups.filter((_,i)=>roles.has(i)).join(', ');
  const interfaces=Object.keys(names).filter(port=>ports.has(port)).map(port=>names[port]).join(', ');
  fields[key]=[bucket===ti&&scope?'U, I, энергия: '+scope:scope,interfaces].filter(Boolean).join(' · ');
  for(const row of rows)for(const col of [...roles].sort())mark(row,col);
  if(ports.has('di')||ports.has('do'))mark(rows[0]+1,0);
  if(ports.has('rtu'))mark(rows.at(-1)+2,0);
  // Row 25 has no TCP square: "Другое", not the Profibus DP square.
  if(ports.has('tcp'))mark(bucket===tu?29:rows.at(-1)+2,2);
 }
 return result;
}

export function surveyParameterRows(p,{includeAutomatic=true}={}) {
 const s=p.settings;
 const v={...surveyDefaults,...p.survey};
 if(includeAutomatic)for(const [key,value] of Object.entries(surveyAutomation(p).fields))if(!sheetText(v[key]))v[key]=value;
 const parameters=[
  [surveyFields[0][1],v.voltage],
  [surveyFields[1][1],v.frequency],
  ['Номинальный ток сборных шин, А',s.mainCurrent],
  ['Материал сборных шин','Медь Cu-ETP'],
  ['Кратковременно допустимый ток Icw, кА / 1 с',s.icw],
  ['Система заземления',v.earthing],
  ['Степень защиты',s.ip],
  ['Вентиляция',v.ventilation],
  ['Обслуживание',s.service==='rear'?'Двустороннее':'Одностороннее'],
  ['Форма секционирования',s.form],
  ['Вводы / секции',`${p.devices.filter(d=>d.role==='incoming').length} / ${sections(p).length}`],
  ['Расположение сборных шин',s.mainPosition==='bottom'?'Снизу':'Сверху'],
  ['Оперативное питание',v.control],
  ['Автоматический ввод резерва',s.avr?avrControllerName(p):'Нет'],
  ...surveyFields.slice(6).map(([key,label])=>[label,v[key]]),
  ['Глубина шкафа, мм',s.depth],
 ];
 return parameters.map(([label,value])=>[label,sheetText(value)]);
}

function surveyParameters(p) {
 const rows = surveyParameterRows(p);
 const width = 980;
 const height = 233 + rows.length*rowHeight;
 const g = drawing(width,height);
 pageHeader(g,p,0);
 const x = margin, y = 109, split = 447, right = width-margin;
 g.rect(x,y,right-x,(rows.length+1)*rowHeight,'SHEET_GRID');
 g.line(x+42,y,x+42,y+(rows.length+1)*rowHeight,'SHEET_GRID');
 g.line(split,y,split,y+(rows.length+1)*rowHeight,'SHEET_GRID');
 const cells = [[x,42],[x+42,split-x-42],[split,right-split]];
 ['№','Параметр','Значение'].forEach((label,i)=>cellText(g,label,cells[i][0],y,cells[i][1],rowHeight,13,'NAME'));
 rows.forEach(([name,value],index)=>{
  const at = y+(index+1)*rowHeight;
  g.line(x,at,right,at,'SHEET_GRID');
  [index+1,name,value].forEach((entry,i)=>cellText(g,entry,cells[i][0],at,cells[i][1]));
 });
 pageFooter(g);
 return g;
}

function pageHeader(g,p,index) {
 g.text(margin+12,49,surveyPageNames[index],25,'TITLE');
 wrappedText(g,`Опросный лист НКУ · ${sheetText(p.name)||'Без названия'}`,margin+12,60,g.width-2*margin-24,26,15,'MUTED');
 g.rect(margin,margin-8,g.width-2*margin,g.height-2*margin+8,'SHEET_BORDER');
}

function pageFooter(g) {
 const right = g.width-margin;
 g.line(margin,g.height-66,right,g.height-66,'SHEET_BORDER');
}

export function surveyOrder(p) {
 const slots = [];
 const devices = (role, section) => p.devices.filter(d=>d.role===role&&d.section===section);
 let number = 0;
 const putInputs = section=>devices('incoming',section).forEach(d=>slots.push({d,label:`Ввод ${++number}`}));
 const putFeeders = section=>devices('feeder',section).forEach(d=>slots.push({d,label:'Отходящая линия'}));
 putInputs(1);
 putFeeders(1);
 if (sections(p).length===2) {
  p.devices.filter(d=>d.role==='tie').forEach(d=>slots.push({d,label:'Секционный'}));
  putFeeders(2);
  putInputs(2);
 }
 return slots;
}

function deviceRows(p) {
 const panels = new Map(p.columns.map((c,i)=>[c.id,i+1]));
 const meters=new Map(pmPlan(p).meters.map(m=>[m.deviceId,m]));
 const placeholder = ()=>'';
 const motorSize=(d,part)=>{const a=part==='starter'?d.motorChain?.starter&&d.motorChain.softStarter:d.motorChain?.contactor;return a?[a.w,a.h,a.d].map(n=>String(n).replace('.',',')).join(' × '):'';};
 const motorCurrent=(d,part)=>motorProduct(d,part)?.a??'';
 return [
  ['Номер панели / обозначение фидера',d=>`${panels.get(d.columnId)||'—'} / ${d.name}`],
  ['Тип выключателя',d=>modularReference(d)?.label??d.frame],
  ['Монтажное исполнение',d=>isModular(d)?'DIN-рейка':mountLabel[d.mount]],
  ['Полюсов',d=>modularReference(d)?.poleLabel??d.poles],
  ['Номинальный ток аппарата, А',d=>d.rating],
  ['Тип расцепителя',d=>d.kind==='breaker'?d.trip:'Без расцепителя'],
  ['Номинальный ток расцепителя, А',d=>d.kind==='breaker'?d.tripRating??d.rating:''],
  ['Уставка защиты от перегрузки Ir, А',placeholder],
  ['Уставка защиты от КЗ Isd, А',placeholder],
  ['Выдержка времени при КЗ tsd, с',placeholder],
  ['Мгновенная токовая отсечка Ii, А',placeholder],
  ['Отключающая способность Icu, кА',d=>breakingCapacity(d,p.survey?.voltage||surveyDefaults.voltage)],
  ...(p.devices.some(d=>accessoryText(p,d))?[['Принадлежности',d=>accessoryText(p,d)]]:[]),
  ...(p.devices.some(isModular)?[
   ['Характеристика срабатывания',d=>modularReference(d)?.curve],
   ['Отключающая способность Icn, кА',d=>modularReference(d)?.icn],
  ]:[]),
  ...(p.devices.some(d=>modularReference(d)?.residualMa)?[
   ['Тип дифференциальной защиты',d=>modularReference(d)?.residualType],
   ['Дифференциальный ток, мА',d=>modularReference(d)?.residualMa],
  ]:[]),
  ['Артикул',d=>article(d)?.code||''],
  ['Трансформатор тока, коэффициент',d=>meters.get(d.id)?.ct?.ratio??''],
  ['Амперметр',placeholder],
  ['Вольтметр',placeholder],
  ['Счётчик',d=>meters.get(d.id)?.ref??''],
  ['Термомониторинг',placeholder],
  ['Управление и сигнализация HMI',placeholder],
  ['Наименование потребителя',placeholder],
  ['Расчётная мощность, кВт',placeholder],
  ['Расчётный ток, А',placeholder],
  ...(p.devices.some(d=>d.role==='incoming'&&d.transformerKva)?[
   ['Мощность трансформатора, кВА',d=>d.role==='incoming'?d.transformerKva:''],
  ]:[]),
  ['Тип присоединения',d=>d.role==='tie'?'Шины':d.role==='incoming'?inputEntryName(d):(d.outlet==='top'?'Кабель вверх':'Кабель вниз')],
  ['Аппарат перед автоматом',d=>d.upstream?`${d.upstreamFrame} · ${d.upstreamRating} А`:''],
  ...(p.devices.some(d=>d.role==='feeder'&&d.motorChain)?[
   ['Контактор',d=>d.role==='feeder'&&d.motorChain?[motorLabel(d,'contactor'),d.motorChain.contactor?.ref].filter(Boolean).join(' · '):''],
   ['Номинальный ток контактора AC-3, А',d=>motorCurrent(d,'contactor')],
   ['Габариты контактора Ш × В × Г, мм',d=>motorSize(d,'contactor')],
   ['Устройство плавного пуска',d=>d.role==='feeder'&&d.motorChain?.starter?[motorLabel(d,'starter'),d.motorChain.softStarter?.ref].filter(Boolean).join(' · '):''],
   ['Номинальный ток УПП, А',d=>motorCurrent(d,'starter')],
   ['Габариты УПП Ш × В × Г, мм',d=>motorSize(d,'starter')],
   ['Номер панели пусковой цепи',d=>d.role==='feeder'&&d.motorChain?panels.get(d.motorChain.inline?d.columnId:d.motorChain.columnId):''],
   ...(p.devices.some(d=>d.motorChain?.softStarterCopies?.length)?[
    ['Резервные УПП на плате, без подключения',d=>d.motorChain?.softStarterCopies?.map(a=>a.label+' · '+(a.ref||'контур')).join('; ')||''],
   ]:[]),
  ]:[]),
  ['Маркировка кабеля',placeholder],
  ['Марка и сечение кабеля',placeholder],
 ];
}

function accessoryText(p,d){
 if(isModular(d))return resolveModularContacts(p,d).accessories.slice().reverse().map(c=>c.short).join(', ');
 const packing=d.frame.startsWith('ACB')?article(d):null;
 if(packing?.contacts)return `MCH, XF, MX, ${packing.contacts} x OF`;
 const remote=ccbControlPlan(p,d),di=remote?.feedback.length>0;
 const n=Math.max(Number(d.of)||0,di?1:0);
 return [(d.mx||remote?.mode==='trip')&&'MX',d.mn&&'MN',n>0&&(n===1?'OF':n+' x OF'),
  (d.sd||di)&&'SD',d.sde&&'SDE',hasIfmSelection(d,p)&&'IFM',usesSmartBscm(p,d)&&'BSCM',
  remote?.projectedOnly?(remote.mode==='network'?'проект ТУ COM':'резерв ТУ '+remote.do+' DO'):
   remote?.mode==='network'?'ТУ COM*':remote?.mode==='both'?'ТУ 2 DO':remote?.mode==='trip'?'ТУ 1 DO':'',
  remote?.blocked&&'проверить ТУ'].filter(Boolean).join(', ');
}

// A single planned thermal mark belongs to the actual selected circuit breaker,
// not to every device in its column. Only points with a real selected sensor
// contribute; unresolved candidates, bus joints and ambient locations do not.
export function surveyThermoDeviceIds(p){
 const initial=readThermoState(p);if(!initial.enabled||!initial.selectedIds.length||!p.columns?.length)return new Set();
 try{const geometry=buildThermalGeometry(p),state=readThermoState(p,geometry);if(!state.enabled||!state.selectedIds.length)return new Set();
  const result=calculateThermo(geometry,state.selectedIds,thermoCalculationOptions(state));
  const supported=new Set(p.devices.filter(d=>/^(?:ACB|CCB)/.test(d.frame||'')&&!isModular(d)).map(d=>String(d.id)));
  return new Set(result.points.filter(v=>v.sensorRef&&v.status!=='unresolved'&&['before','after','cable'].includes(v.category)&&supported.has(String(v.deviceId))).map(v=>String(v.deviceId)));
 }catch{return new Set();}
}
function thermalMark(g,d,x,y){
 // Same t-degree wireless icon as the owner's thermomonitoring sheet.
 // These are glyph strokes only: no extra electrical connection or bus.
 const w=17,h=14,layer='THERMO_QF_MARK',top=y-h/2,ox=x-w*.07,oy=top-1.2;
 g.rect(x-w/2,top,w,h,layer,d.id);g.shapes.at(-1).role='thermal-sensor-frame';
 g.text(x,y,'t°',10,layer,d.id,true);g.shapes.at(-1).role='thermal-sensor-label';
 g.circle(ox,oy,.6,layer,d.id);g.shapes.at(-1).role='thermal-rf-origin';
 for(const r of [2.3,4.6,6.9]){const points=[];for(let i=0;i<=12;i++){const t=-Math.PI/2+i*Math.PI/24;points.push([ox+r*Math.cos(t),oy+r*Math.sin(t)]);}g.shapes.push({type:'polyline',points,layer,id:d.id,role:'thermal-rf-arc'});}
}
function drawDeviceBranch(g,p,d,x,from,to,incoming,width){
 const length=to-from,positions=d.upstream?[from+length*.29,from+length*.70]:[from+length*.50];
 const scale=d.upstream?Math.min(.48,length*.16/45):Math.min(.84,length*.36/45);
 const q=d.upstream?1:0,terminal=45*scale;
 let cursor=from;
 for(const [i,y] of positions.entries()){
  sourceLead(g,x,cursor,y-terminal,d.id,i===0&&incoming&&d.inputLink==='busway');
  const breaker=i===q;
  symbol(g,x,y,breaker?d.kind:'switch',d.id,false,breaker?d.mount:'fixed',breaker&&motorRequested(p,d),d.poles,scale,false);
  if(!breaker)g.text(x+19,y+3,d.upstreamFrame,10,'MUTED',d.id);
  cursor=y+terminal;
 }
 g.line(x,cursor,x,to,'WIRE',d.id);
 const mark=(a,y,b,z)=>g.line(x+a,y,x+b,z,'UGO',d.id);
 for(const end of [from+(incoming&&!d.upstream?18:12),to-16])conductorMarks(mark,end,d.poles,.8);
 const accessories=accessoryText(p,d);
 const y=incoming&&accessories?Math.min(positions[q],to-44):positions[q],labelX=x+24;
 deviceLabels(g,d,labelX,y-deviceLabelSpacing,width);
 if(incoming||accessories.length*9*.66<=width/.8){
  fittedText(g,accessories,labelX,y+32,width,9,'MUTED',d.id);
 }else wrappedText(g,accessories,labelX,y+23,width,30,9,'MUTED',d.id);
 return {x,y:positions[q]};
}

export function surveyScheme(p, {emptyCell='',extraParameters=[],cadContentHeight=Infinity,includeThermoMarks=true}={}) {
 const slots=surveyOrder(p),thermalDevices=includeThermoMarks?surveyThermoDeviceIds(p):new Set();
 const rows=deviceRows(p);
 const starterSpace=slots.some(({d})=>d.role==='feeder'&&d.motorChain)?105:0;
 const gridY=98, busY=302, rowsY=455+starterSpace;
 const extraHeight=extraParameters.length?(extraParameters.length+1)*39+18:0;
 const height=rowsY+rows.length*rowHeight+95+extraHeight;
 const scale=Math.min(surveyCadScale*10,cadContentHeight/height);
 const apparatusWidth=apparatusWidthMm/scale;
 const width=2*margin+leftColumn+Math.max(2,slots.length)*apparatusWidth;
 const g=drawing(width,height);
 pageHeader(g,p,1);
 const right=width-margin, start=margin+leftColumn;
 const bottom=rowsY+rows.length*rowHeight;
 g.rect(margin,gridY,right-margin,bottom-gridY,'SHEET_GRID');
 g.line(start,gridY,start,bottom,'SHEET_GRID');
 g.text(margin+14,gridY+33,'Однолинейная схема',17,'NAME');
 wrappedText(g,'Шевроны обозначают разъёмные контакты. Исполнение аппарата подписано под схемой.',margin+14,gridY+53,leftColumn-28,80,14,'MUTED');
 if (!slots.length) g.text(start+20,173,'Добавьте аппараты на вкладке 01',15,'MUTED');
 const cells=slots.map((slot,i)=>{
  const left=start+i*apparatusWidth;
  return {...slot,left,right:left+apparatusWidth,center:left+apparatusWidth/2,width:apparatusWidth};
 });
 const tie=cells.find(cell=>cell.d.role==='tie');
 for (const section of sections(p)) {
  const sectionCells=cells.filter(({d})=>d.role!=='tie'&&d.section===section);
  if (!sectionCells.length) continue;
  const first=sectionCells[0],last=sectionCells.at(-1);
  const x1=section===2&&tie?tie.center+tieHalfLength:first.left+12;
  const x2=section===1&&tie?tie.center-tieHalfLength:last.right-12;
  g.line(x1,busY,x2,busY,'BUS');
  const captionY=first.d.role==='incoming'?busY+13:busY-10;
  fittedText(g,`Секция ${section} · ${p.settings.mainCurrent} А`,first.center,captionY,
   apparatusWidth-16,10,'SECTION',null,true);
 }
 for (const cell of cells) {
  const {d,label,left,right:cellRight,center,width:cellWidth}=cell;
  const id=d.id;
  if(right-cellRight>.001)g.line(cellRight,gridY,cellRight,bottom,'SHEET_GRID');
  g.rect(left+2,gridY+2,cellWidth-4,rowsY-gridY-4,'HIT',id);
  fittedText(g,label,center,gridY+24.5,cellWidth-16,14,'SECTION',id,true);
  fittedText(g,d.name,center,gridY+47.5,cellWidth-16,15,'NAME',id,true);
  if (d.role==='tie') {
   symbol(g,center,busY,d.kind,id,true,d.mount,motorRequested(p,d),d.poles);
   deviceLabels(g,d,center,busY+51,cellWidth-16,true);
   fittedText(g,accessoryText(p,d),center,busY+98,cellWidth-16,9,'MUTED',id,true);
   if(thermalDevices.has(String(id)))thermalMark(g,d,center,busY-28);
  } else {
   const incoming=d.role==='incoming',x=left+40;
   let from=incoming?166:busY;
   const to=incoming?busY:rowsY-16;
   if(incoming&&d.transformerKva){
    from=transformerSymbol(g,x,165,id);
    fittedText(g,`${d.transformerKva} кВА`,x+24,179,cellRight-x-32,10,'NAME',id);
   }
   g.circle(x,busY,2.7,'NODE',id);
   const branchEnd=incoming?to:to-starterSpace;
   const breaker=drawDeviceBranch(g,p,d,x,from,branchEnd,incoming,cellRight-x-32);
   if(thermalDevices.has(String(id))){const y=breaker.y+24+7>branchEnd-1?breaker.y-22:breaker.y+24;thermalMark(g,d,breaker.x-23,y);}
   if(!incoming&&starterSpace)drawMotorPowerBranch(g,d,x,branchEnd,to);
   const tip=incoming?from+5:to;
   if(!incoming||!d.transformerKva)for(const side of [-1,1])g.line(x,tip,x+side*4,tip-6,'WIRE',id);
  }
 }
 rows.forEach(([label,value],i)=>{
  const y=rowsY+i*rowHeight;
  g.line(margin,y,right,y,'SHEET_GRID');
  cellText(g,label,margin,y,leftColumn);
  for (const {d,center,width} of cells) fittedText(g,sheetText(value(d))||emptyCell,center,y+rowHeight/2,width-16,12,'TEXT',d.id,true);
 });
 if(extraParameters.length){
  const y=bottom+18,w=Math.min(width-2*margin,975),split=Math.min(leftColumn,w*.45),h=39;
  g.rect(margin,y,w,(extraParameters.length+1)*h,'SHEET_GRID');
  cellText(g,'Дополнительные параметры НКУ',margin,y,w,h,14,'NAME');
  g.line(margin+split,y+h,margin+split,y+(extraParameters.length+1)*h,'SHEET_GRID');
  extraParameters.forEach(([label,value],i)=>{
   const at=y+(i+1)*h;
   g.line(margin,at,margin+w,at,'SHEET_GRID');
   cellText(g,label,margin,at,split,h);
   cellText(g,value,margin+split,at,w-split,h);
  });
 }
 pageFooter(g);
 return g;
}

export const surveyDrawings = p=>[surveyParameters(p),surveyScheme(p)];
export const surveyCadScale = .28;

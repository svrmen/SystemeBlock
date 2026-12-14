import {ARTICLE_INDEX} from './article-index.mjs';
import {ccbCatalogCode,ccbLevels,FAMILIES} from './catalog.mjs';
import {isModular,modularReference} from './modular.mjs';
const acbLevels={ACB1:'N',ACB2:'H',ACB3:'H'};
const acbCapacity={ACB1:50,ACB2:100,ACB3:150};
const acbCapacity690={ACB1:35,ACB2:75,ACB3:120};
export const breakingLevel=d=>d.kind==='breaker'?(d.frame.startsWith('CCB')?ccbLevels[d.icu??50]:acbLevels[d.frame]):undefined;
// SystemePact ACB & ВР 2026, таблица общих характеристик, PDF стр. 8.
export function breakingCapacity(d,voltage=400){
 if(d.kind!=='breaker')return;
 if(isModular(d))return modularReference(d)?.icu;
 if(Number(voltage)===690)return acbCapacity690[d.frame];
 if(![380,400,415].includes(Number(voltage)))return;
 if(d.frame.startsWith('ACB'))return acbCapacity[d.frame];
 if(d.frame.startsWith('CCB')&&breakingLevel(d))return d.icu??50;
}
export function article(d){
 if(isModular(d)){
  const record=modularReference(d);
  return record?{...record,baseMount:'fixed',included:record.residualMa?'АВДТ на DIN-рейку':'Автоматический выключатель на DIN-рейку'}:null;
 }
 if(d.frame.startsWith('CCB')){
 const code=ccbCatalogCode(d);
 return code?{code,...ARTICLE_INDEX[code],included:'Аппарат в сборе с расцепителем',baseMount:'fixed'}:null;
 }
 if(d.frame.startsWith('ACB')){
 const frame={ACB1:'16',ACB2:'40',ACB3:'63'}[d.frame],current={400:'04',630:'06',800:'08',1000:'10',1250:'12',1600:'16',2000:'20',2500:'25',3200:'32',4000:'40',5000:'50',6300:'63'}[d.rating];
 const cap=d.kind==='switch'?(d.frame==='ACB1'?'NA':'HA'):breakingLevel(d);
 const trip=d.kind==='switch'?'':{'SystemeLogic 6.0E':'E','SystemeLogic 6.0H':'H','SystemeLogic X':'X'}[d.trip];
 const contacts=d.frame==='ACB1'?(trip==='X'?3:4):8;
 for(const connection of (d.rating===6300?['V','H']:['H','V'])){
  const code=`SPA${frame}${cap}${current}${d.poles}${d.mount==='drawout'?'D':'F'}${connection}NN5${contacts}${trip}`;
  const found=[code+'RU',code].find(s=>ARTICLE_INDEX[s]);
  if(found)return {code:found,...ARTICLE_INDEX[found],connection,included:`В комплекте MCH и XF 230 В AC, MX 230 В AC, ${contacts}CO`,contacts};
 }
 }return null;
}
export function tripNominals(d) {
 if (d.kind==='switch') return [];
 const nominal=Number(d.rating);
 const available=d.frame.startsWith('CCB')
  ? FAMILIES[d.frame].ratings.filter(value=>value<nominal&&article({...d,tripRating:value}))
  : [];
 return [...available,nominal];
}

// Systeme Electric. Каталог SystemePact СCB_25.11.26, опубликован 30.11.2026:
// https://static.systeme.ru/catalog/docs/Каталог%20SystemePact%20СCB_25_11_26.pdf
// Элементы + ограничения из таблиц, а не из общего списка «совместимо с».
// 43/87 (PDF 45/89) — MT и исключения, 88–89 (PDF 90–91) — заглушки и PIK/DOK.
// Род тока и напряжение относятся к цепи управления, не к силовой сети щита.
// Устаревший проект без этих полей использует штатный параметр АВР 220 В AC.
const mtSource='SystemePact CCB 11.2026 · стр. 43, 87–89 (PDF 45, 89–91)';
const isCcb=d=>FAMILIES[d?.frame]?.family==='CCB';
const smallCcb=d=>['CCB100','CCB160','CCB250'].includes(d.frame);
const familySuffix=d=>smallCcb(d)?'01-02':'04-06';
const part=(ref,name,source,reason='',alternative='')=>({
 ref:reason?'Уточнить':ref,name,qty:1,unit:'шт',source,reason,alternative,blocked:Boolean(reason),orderConfirmed:!reason
});
function supply(d,prefix='control'){
 const v=d[prefix+'Voltage']??d.controlVoltage??220,c=d[prefix+'Current']??d.controlCurrent??'AC';
 const voltage=typeof v==='number'||(typeof v==='string'&&/^\d+(?:\.0+)?$/.test(v.trim()))?Number(v):NaN;
 const current=typeof c==='string'?c.trim().toUpperCase():'';
 return {voltage,current};
}
function hasTerminalCover(d){
 const enabled=v=>v!=null&&!['','false','no','none','нет','0','off'].includes(String(v).trim().toLowerCase());
 if([d.terminalCover,d.terminalCovers].some(v=>Array.isArray(v)?v.some(enabled):enabled(v)))return true;
 return Array.isArray(d.accessories)&&d.accessories.some(a=>a?.active!==false&&a?.qty!==0&&
  /^SPC-(STC|LTC)[34]-04-06$/i.test(a?.ref??a?.code??a));
}

// Select the physical actuator only; an electronic command path is checked separately.
export function motorSelection(d){
 const label='Мотор-редуктор MT · SystemePact CCB';
 const stop=(why,alternative='')=>({...part(null,label,mtSource,why,alternative),motorDrive:true});
 if(!isCcb(d)||d.kind&&d.kind!=='breaker')return stop('Этот привод предназначен для автоматических выключателей CCB.');
 if(!FAMILIES[d.frame].mounts.includes(d.mount)||![3,4].includes(Number(d.poles)))
  return stop('Для подбора MT необходимы известное исполнение CCB и 3 или 4 полюса.');
 const {current,voltage}=supply(d);
 const ma2=current==='AC'&&[220,230].includes(voltage)||current==='DC'&&voltage===220;
 const ma3=current==='AC'&&voltage===380;
 const supportsVoltage=ma2||ma3;
 const noSupply='Для цепи управления нет подтверждённого MT. Доступны 220/230 В AC, 220 В DC или 380 В AC.';
 if(smallCcb(d)&&d.mount!=='fixed')
  return stop('MT прямого действия несовместим с '+(d.mount==='plug'?'втычным':'выкатным')+' исполнением '+d.frame+'.',
   'Вариант: стационарный '+d.frame+' без цоколя и шасси, с повторной проверкой компоновки.'+(!supportsVoltage?' '+noSupply:''));
 if(!smallCcb(d)&&d.mount==='fixed'&&hasTerminalCover(d))
  return stop('Стационарный '+d.frame+': MT несовместим с клеммными заглушками STC/LTC.',
   'Пересмотреть монтаж и защиту клемм. Заглушки автоматически не снимаются.');
 if(!supportsVoltage)return stop(noSupply);
 const ref='SPC-'+(ma2?'MA2-':'MA3-')+familySuffix(d);
 if(!Object.hasOwn(ARTICLE_INDEX,ref))return stop('Мотор-редуктор отсутствует в индексе каталога.');
 const name=label+(smallCcb(d)?' 100/160/250':' 400/630')+(ma2?', 230 В AC / 220 В DC':', 380 В AC');
 const source=mtSource+' · цепь '+voltage+' В '+current+'; ручное квитирование после аварии; исключить одновременные команды ВКЛ/ОТКЛ.';
 // Apparent power on operation only, never steady-state heat loss (PDF 45).
 const operatingVA=current==='AC'?smallCcb(d)?(ma2?170:200):300:null;
 return {...part(ref,name,source),motorDrive:true,operatingVA};
}

// https://systeme.ru/product/SPC-BSCM establishes OF/SD/SDE + a communicating motor.
// https://api.systeme.ru/certificates/default/download/3346#page=1 identifies the two modules.
// Neither the declaration nor the user's presentation validates a particular MT + Box pair.
// A stored checkbox or an imported free-text article cannot waive this compatibility gate.
export function motorComSelection(d){
 const source='SystemePact CCB_передача данных, слайды 1/4; декларация 3346, стр. 1; каталог CCB, PDF 20–23, 45, 92';
 const mt=motorSelection(d);
 const reason=mt.blocked?mt.reason+' Цифровое ТУ не подтверждено.':
  'Для '+mt.ref+' совместимость с Motor COM Box не подтверждена. Вариант: проводное ТУ через 2 согласованных DO с блокировками и обратной связью.';
 return {ref:'SPC-MCOM-BOX',source,reason,blocked:true,orderConfirmed:false};
}

// CCB: one shared slot MX or MN, PDF pp. 39, 41, 46, 89. No cross-family fallback.
export function voltageRelease(d,kind='MX'){
 const source='SystemePact CCB 11.2026 · PDF 39, 41, 46, 89';
 const label=kind==='MX'?'Независимый расцепитель MX':'Расцепитель минимального напряжения MN';
 const stop=reason=>part(null,label,source,reason);
 if(!isCcb(d)||!['MX','MN'].includes(kind))return stop('Исполнение расцепителя не подтверждено.');
 if(kind==='MX'?d.mn:d.mx)return stop('У CCB одно общее гнездо: допускается только MX или только MN.');
 const {voltage:v,current:c}=supply(d,kind.toLowerCase());
 const coil=kind==='MX'&&v===24&&['AC','DC'].includes(c)?'D4':
  c==='AC'&&[220,230].includes(v)?'A2':c==='AC'&&v===380?'A3':null;
 const ref=coil&&'SPC-'+kind+coil+'-01-06';
 if(!ref||!Object.hasOwn(ARTICLE_INDEX,ref))return stop('Нет подтверждённого '+kind+' для указанной цепи управления.');
 return part(ref,label+' '+({A2:'220 В AC',A3:'380 В AC',D4:'24 В AC/DC'})[coil],source);
}

export function accessoryRows(d){
 const r=[];
 // Factory ACB kits already include their actuators. Modular auxiliaries have their own catalogue.
 if(!isCcb(d))return r;
 function push(item){
  r.push({...item,name:d.name+' · '+item.name,source:[item.source,item.reason,item.alternative].filter(Boolean).join(' · ')});
 }
 function add(code,name,qty=1){
  const row=ARTICLE_INDEX[code];
  const source=/^SPC-(PIK|DOK)/.test(code)?'SystemePact CCB 11.2026 · PDF 90–91':row?.source;
  push({...part(code,name,source||'SystemePact CCB',row?'':'Такое исполнение отсутствует в каталоге.'),qty});
 }
 if(d.motor)push(motorSelection(d));
 if(d.mx)push(voltageRelease(d,'MX'));
 if(d.mn)push(voltageRelease(d,'MN'));
 if(d.of){
  const n=Number(d.of),limit=smallCcb(d)?2:4;
  if(Number.isInteger(n)&&n>=1&&n<=limit)add('SPC-OFSD-01-06','Контакт OF',n);
  else if(n!==0)push(part(null,'Контакты OF','SystemePact CCB · PDF 39, 41','У '+d.frame+' не более '+limit+' штатных контактов OF до установки BSCM.'));
 }
 if(d.sd)add('SPC-OFSD-01-06','Контакт SD');
 if(d.sde){
  add('SPC-OFSD-01-06','Контакт SDE');
  if(d.trip==='TM-D'||/^SystemeLogic [12]\./.test(d.trip))add('SPC-SDE-A','Адаптер SDE');
 }
 if(d.mount==='plug'||d.mount==='drawout'){
  const plug=d.mount==='plug';
  add('SPC-'+(plug?'PIK':'DOK')+d.poles+'-'+familySuffix(d),'Комплект '+(plug?'втычного':'выдвижного')+' исполнения');
 }else if(d.mount!=='fixed')push(part(null,'Монтажное исполнение CCB',mtSource,'Неизвестный тип монтажа.'));
 return r;
}

// Secondary disconnects for installed hardwired options (not an RJ45 or ULP adapter).
// PDF 43: functions are pinned to specific 9-wire blocks, not ceil(wires / 9).
// PDF 92: a movable + a stationary half per occupied block and ONE base per CCB.
export function secondaryConnectionRows(d,{wired='',network=false,feedback=[]}={}){
 if(!isCcb(d)||!['plug','drawout'].includes(d.mount)||![3,4].includes(Number(d.poles)))return [];
 const small=smallCcb(d),maxOF=small?2:4;
 const n=Number(d.of||0);
 const of=Number.isInteger(n)&&n>=0&&n<=maxOF?n:0;
 const minOf=feedback.some(c=>c.key==='of')?1:0;
 const count=Math.max(of,minOf);
 const sd=d.sd||feedback.some(c=>c.key==='sd');
 const mx=(d.mx||wired==='trip')&&!voltageRelease(d,'MX').blocked;
 const mn=d.mn&&!voltageRelease(d,'MN').blocked;
 const mt=!network&&(d.motor||wired==='both')&&!motorSelection(d).blocked;
 const blocks=[];
 if(count>=1||mn||mx||sd)blocks.push(1);
 if(count>=2||d.sde||mt)blocks.push(2);
 if(!small&&count>=3)blocks.push(3);
 if(!blocks.length)return [];
 const source='SystemePact CCB 11.2026 · PDF 43, 92 · занятые блоки: '+blocks.join(', ')+'. Только проводные цепи; основание одно на аппарат.';
 const row=(ref,name,qty)=>({...part(ref,name,source,Object.hasOwn(ARTICLE_INDEX,ref)?'':'Нет подтверждённого блока.'),qty});
 return [
  row('SPC-A9PF-01-06','Неподвижный блок на 9 проводов для цоколя',blocks.length),
  row('SPC-A9PM-01-06','Подвижный блок на 9 проводов для выключателя',blocks.length),
  row('SPC-A9PS-'+familySuffix(d),'Основание для '+(small?'2':'3')+' подвижных блоков CCB',1),
 ];
}

import {sections} from './core.mjs';
import {mountLabel} from './catalog.mjs';
import {article} from './references.mjs';
import {isModular,modularReference} from './modular.mjs';
import {drawing, symbol} from './drawing.mjs';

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
const feederColumn = 176;
const rowHeight = 29;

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

export function surveyParameterRows(p) {
 const s=p.settings;
 const v={...surveyDefaults,...p.survey};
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
  ['Автоматический ввод резерва',s.avr?(sheetText(v.avrType)||'Предусмотрен'):'Нет'],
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
 const placeholder = ()=>'';
 return [
  ['Номер панели / обозначение фидера',d=>`${panels.get(d.columnId)||'—'} / ${d.name}`],
  ['Тип выключателя',d=>modularReference(d)?.label??d.frame],
  ['Монтажное исполнение',d=>isModular(d)?'DIN-рейка':mountLabel[d.mount]],
  ['Полюсов',d=>d.poles],
  ['Номинальный ток аппарата, А',d=>d.rating],
  ['Тип расцепителя',d=>d.kind==='breaker'?d.trip:'Без расцепителя'],
  ['Номинальный ток расцепителя, А',d=>d.kind==='breaker'?d.tripRating??d.rating:''],
  ['Уставка защиты от перегрузки Ir, А',placeholder],
  ['Уставка защиты от КЗ Isd, А',placeholder],
  ['Выдержка времени при КЗ tsd, с',placeholder],
  ['Мгновенная токовая отсечка Ii, А',placeholder],
  ['Отключающая способность Icu, кА',d=>d.kind==='breaker'&&(d.frame.startsWith('CCB')||isModular(d))?d.icu:''],
  ...(p.devices.some(isModular)?[
   ['Характеристика срабатывания',d=>modularReference(d)?.curve],
   ['Отключающая способность Icn, кА',d=>modularReference(d)?.icn],
  ]:[]),
  ['Артикул',d=>article(d)?.code||d.article||''],
  ['Трансформатор тока, коэффициент',placeholder],
  ['Амперметр',placeholder],
  ['Вольтметр',placeholder],
  ['Счётчик',placeholder],
  ['Термомониторинг',placeholder],
  ['Управление и сигнализация HMI',placeholder],
  ['Наименование потребителя',placeholder],
  ['Расчётная мощность, кВт',placeholder],
  ['Расчётный ток, А',placeholder],
  ['Тип присоединения',d=>d.role==='tie'?'Шины':d.role==='incoming'?(d.supply==='top'?'Кабель сверху':'Кабель снизу'):(d.outlet==='top'?'Кабель вверх':'Кабель вниз')],
  ['Разъединитель перед автоматом',d=>d.upstream?`${d.upstreamFrame} · ${d.upstreamRating} А`:''],
  ['Маркировка кабеля',placeholder],
  ['Марка и сечение кабеля',placeholder],
 ];
}

function horizontalInput(g,d,{left,right,center},busY) {
 const side = d.section===2 ? -1 : 1;
 const face = side===1?left+13:right-13;
 const y = 183;
 const busContact = center + side*62;
 const id = d.id;
 const horizontal=side===1?true:'reverse';
 const scale=d.upstream?.58:1;
 const position=d.upstream?center+side*20:center;
 const terminal=45*scale;
 const before=position-side*terminal;
 if(d.upstream){
  const x=center-side*39;
  g.line(face,y,x-side*terminal,y,'WIRE',id);
  symbol(g,x,y,'switch',id,horizontal,'fixed',false,d.poles,scale);
  g.line(x+side*terminal,y,before,y,'WIRE',id);
 }else g.line(face,y,before,y,'WIRE',id);
 for (const sign of [-1,1]) g.line(face+side*7,y,face,y+sign*4,'WIRE',id);
 symbol(g,position,y,d.kind,id,horizontal,d.mount,d.motor,d.poles,scale);
 g.line(position+side*terminal,y,busContact,y,'WIRE',id);
 g.line(busContact,y,busContact,busY,'WIRE',id);
 g.circle(busContact,busY,2.7,'NODE',id);
}

export function surveyScheme(p, {emptyCell='',extraParameters=[]}={}) {
 const slots=surveyOrder(p);
 const rows=deviceRows(p);
 const width=2*margin+leftColumn+Math.max(slots.length,2)*feederColumn;
 const gridY=98, busY=222, rowsY=345;
 const extraHeight=extraParameters.length?(extraParameters.length+1)*39+18:0;
 const height=rowsY+rows.length*rowHeight+95+extraHeight;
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
  const left=start+i*feederColumn;
  return {...slot,left,right:left+feederColumn,center:left+feederColumn/2};
 });
 const tie=cells.find(cell=>cell.d.role==='tie');
 for (const section of sections(p)) {
  const sectionCells=cells.filter(({d})=>d.role!=='tie'&&d.section===section);
  if (!sectionCells.length) continue;
  const first=sectionCells[0],last=sectionCells.at(-1);
  const x1=section===2&&tie?tie.center+45:first.left+12;
  const x2=section===1&&tie?tie.center-45:last.right-12;
  g.line(x1,busY,x2,busY,'BUS');
  g.text(first.left+13,busY-14,`Секция ${section} · ${p.settings.mainCurrent} А`,12,'SECTION');
 }
 for (const cell of cells) {
  const {d,label,left,right,center}=cell;
  const id=d.id;
  if(right<width-margin)g.line(right,gridY,right,bottom,'SHEET_GRID');
  g.rect(left+2,gridY+2,feederColumn-4,rowsY-gridY-4,'HIT',id);
  cellText(g,label,left,gridY+11,feederColumn,27,14,'SECTION',id);
  cellText(g,d.name,left,gridY+36,feederColumn,23,15,'NAME',id);
  if (d.role==='incoming') {
   horizontalInput(g,d,cell,busY);
  } else if (d.role==='tie') {
   symbol(g,center,busY,d.kind,id,true,d.mount,d.motor,d.poles);
  } else {
   const y=d.upstream?299:276, end=334;
   const scale=d.upstream?.53:1;
   const terminal=45*scale;
   g.circle(center,busY,2.7,'NODE',id);
   if(d.upstream){
    const up=248;
    g.line(center,busY,center,up-terminal,'WIRE',id);
    symbol(g,center,up,'switch',id,false,'fixed',false,d.poles,scale);
    g.line(center,up+terminal,center,y-terminal,'WIRE',id);
   }else g.line(center,busY,center,y-terminal,'WIRE',id);
   symbol(g,center,y,d.kind,id,false,d.mount,d.motor,d.poles,scale);
   g.line(center,y+terminal,center,end,'WIRE',id);
   for (const side of [-1,1]) g.line(center,end,center+side*5,end-8,'WIRE',id);
  }
 }
 rows.forEach(([label,value],i)=>{
  const y=rowsY+i*rowHeight;
  g.line(margin,y,right,y,'SHEET_GRID');
  cellText(g,label,margin,y,leftColumn);
  for (const {d,left} of cells) cellText(g,sheetText(value(d))||emptyCell,left,y,feederColumn,rowHeight,12,'TEXT',d.id);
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

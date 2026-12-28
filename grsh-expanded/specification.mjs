import {pmPlan} from './smart-pm.mjs';
import {ctByRef} from './dek-ct.mjs';
// Specification (2).dwg — A3 in millimetres. Table from proxy 1CA27D,
// cross-checked against 1CA2C6, 1CA30F & 1CA358. Values are from this project,
// never from the sample (its unit-mass cells include package masses and #N/A).
import {bom,clone,buildCabinetView} from './core.mjs';
import {drawing} from './drawing.mjs';
import {classifyBom} from './order-status.mjs';
import {ARTICLE_INDEX} from './article-index.mjs';
import {modularCatalog} from './modular.mjs';
import {buildThermalGeometry} from './thermomonitoring/geometry-adapter.mjs';
import {readThermoState,thermoCalculationOptions} from './thermomonitoring/board-state.mjs';
import {calculate as calculateThermo} from './thermomonitoring/solver.mjs';

export const specificationCategories=Object.freeze({
 equipment:'Оборудование',smart:'Умный щит',construct:'Конструктив · SystemeBlock',
});
function categoryOf(row,section){
 if(section==='materials'||row.engineeringKind==='construct')return 'construct';
 if(Object.hasOwn(specificationCategories,row.category))return row.category;
 const ref=text(row.ref),label=text(row.name);
 if(/^(?:SPC-(?:CM-|BSCM|CCBCORD-|TERMOD|SC-CM|MCOM-)|GW\d|NSET|SM(?:TER|\d)|RSXG|RSGZ|(?:SE|SYS)?PM\d)/i.test(ref))return 'smart';
 if(/(?:Systeme(?:PLC|Gate|Switch|Smart|Meters|PM|Sine|Set)|Systeme Meters|IO200|I\/O|\b(?:IFM|BSCM|ULP|PLC|PM\d+|S250|Modbus|Ethernet|EtherCAT|Zigbee|LoRa|DI|DO|RTU|TCP|MT-96D|MT-72D)\b|CCB cord|Motor COM|реле K|термомониторинг|контроллер АВР|сеть:|шлюз|[кК]оммутатор|измерител[ья] мощности)/iu.test(label))return 'smart';
 return 'equipment';
}
export const specificationHeaders=Object.freeze([
 'Поз.','Наименование и тех. характеристика','Тип, марка, обозначение','Код ОКП',
 'Завод изготовитель','Ед. изм.','Кол-во','Масса ед., кг','Примечание',
]);
export const specificationColumns=Object.freeze([20,130,60,36,46,20,20,26,37]);
const text=value=>String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim();
const number=n=>String(Number(Number(n).toFixed(6))).replace('.',',');
const positive=n=>Number.isFinite(Number(n))&&Number(n)>0;
const sku=v=>text(v).replace(/^(?:уточнить|нет артикула|не выбран|[-—]+)$/iu,'');
const cleanName=s=>text(s).replace(/,?\s*пакет (?:undefined|null)\b/giu,'').replace(/\b(?:undefined|null|NaN)\b/g,'').trim();
const unitLabel=s=>({шт:'шт.',компл:'компл.'})[text(s)]??text(s);
const ownSku=v=>/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(sku(v))&&!/(?:DEK|DEKraft)$/i.test(sku(v));
// Primary catalogues, kg per unit. Never use a package mass, an approximation
// from a neighbouring SKU, or the bare plug base for a PIK kit (PDF 91).
const massData=new Map();
const addMass=(ref,kg,source)=>massData.set(ref,{kg,source});
for(const [family,grams,page] of [
 ['S9FN',[140,280,420,560],21],['S9FH',[140,280,420,560],27],
 ['S9HH',[200,400,600,810],33],['S9D',[null,250],49],
])for(const r of modularCatalog[family]){
 const g=grams[r.poles-1];
 if(g)addMass(r.code,g/1000,'Каталог серии Systeme9, с. '+page);
}
for(const [ref,g] of Object.entries({S9A60001:43,S9A60002:43,S9A50004:73,S9A50005:73}))
 addMass(ref,g/1000,'Каталог серии Systeme9, с. 63, 65');
for(const ref of Object.keys(ARTICLE_INDEX)){
 const ccb=ref.match(/^SPC(100|160|250|400|630)\S+([34])DFC?$/);
 if(ccb&&!ref.includes('NA')){
  // The ratings (PDF 7) and masses (PDF 50) disagree on 160/250 4P,
  // both CCB400 versions and 630 3P. Leave these cells blank until reconciled.
  const kg={100:[2.05,2.4],160:[2.2,null],250:[2.4,null],630:[null,8.13]}[ccb[1]]?.[Number(ccb[2])-3];
  if(kg)addMass(ref,kg,'SystemePact CCB 11.2026, PDF 7 и 50 · без внешних аксессуаров');
 }
 if(/^SPC-MA[23]-(01-02|04-06)$/.test(ref))
  addMass(ref,ref.endsWith('04-06')?2.8:1.2,'SystemePact CCB 11.2026, PDF 50');
 const acb=ref.match(/^SPA(16|40|63)[NH]A?\d{2}([34])([DF])[HV]NN/);
 if(acb){
  const kg=({D3:[29,102,235],D4:[36,120,305],F3:[13,53,130],F4:[15,65,170]})[acb[3]+acb[2]][['16','40','63'].indexOf(acb[1])];
  if(kg)addMass(ref,kg,'SystemePact ACB & ВР 2026, PDF 13–14 · без коннекторов');
 }
}
function sourceText(row){
 const src=text(row.reason||row.message||row.source);
 if(/^CCB cord/i.test(row.name)&&/проекция/i.test(src)){
  const values=[...src.matchAll(/=\s*(\d+[,.]?\d*)\s*м/g)].map(m=>Number(m[1].replace(',','.'))).filter(Number.isFinite);
  const a=Math.min(...values),b=Math.max(...values);
  return 'Трасса с запасом'+(values.length?' '+number(a)+(a===b?'':'–'+number(b))+' м':'')+'. Проверить по месту с учётом глубины шкафа.';
 }
 if(/^SystemePLC IO200\b/i.test(row.name)&&/https:/.test(src))
  return text(row.positions)+' · Резерв и каналы учтены. Проверить питание и согласование входов/выходов.';
 // A long project may repeat the same catalogue link once per cabinet.
 if(src.length>550)return 'Сводная позиция. Разбивка и исходные данные в конфигураторе: '+src.slice(0,395)+'…';
 return src;
}

// Frame rows are originally tagged by column. Aggregate identical material only;
// placing the same type in two cabinets must add two units, never two SKU lines.
function frameItems(rows){
 const groups=new Map();
 for(const input of rows){
  const [,panel='',label]=text(input.name).match(/^(?:(C\d+)\s*·\s*)?(.*)$/u);
  const item={...input,name:cleanName(label),engineeringKind:input.engineeringKind||'construct'};
  const key=JSON.stringify([item.ref,item.name,item.unit,item.engineeringKind,item.orderConfirmed,item.status,item.unitMassKg]);
  if(!groups.has(key))groups.set(key,{...item,qty:0,locations:new Set()});
  const group=groups.get(key);
  group.qty+=Number(input.qty);
  if(panel||input.positions)group.locations.add(panel||text(input.positions));
 }
 return [...groups.values()].map(({locations,qty,...item})=>({...item,qty:+qty.toFixed(6),positions:[...locations].join(', ')}));
}
function designation(row){
 const family=/^(?:Systeme9\s+)?(?:CCB\d+|ACB\d+|SD\d+|S9[\w-]+|IFM|BSCM|SystemeGate\s+\d+|SystemePLC\s+\S+)\b/i.exec(row.name)?.[0];
 return text(row.designation||row.typeLabel||family||(row.engineeringKind==='construct'?'SystemeBlock':''));
}
function orderName(row){
 const n=cleanName(row.name);
 if(/^(?:ACB|CCB)\d+[, ]/i.test(n)&&/выключатель-разъединитель/i.test(n))
  return 'Выключатель-разъединитель SystemePact '+n.replace(/,\s*выключатель-разъединитель/iu,'');
 if(/^ACB\d+[, ]/i.test(n))return 'Воздушный автоматический выключатель SystemePact '+n;
 if(/^CCB\d+[, ]/i.test(n))return 'Автоматический выключатель SystemePact '+n;
 if(/^SD\d+[, ]/i.test(n))return 'Выключатель-разъединитель SystemePact '+n;
 return n;
}
function makeRow(row,position,section,reason=''){
 const approved=section==='rows';
 const ref=approved?sku(row.ref):'';
 const manufacturer=approved?'Systeme Electric':'';
 const candidateRef=section==='issues'&&ownSku(row.ref)&&(row.orderConfirmed===false||['calculated','planned'].includes(row.status))?sku(row.ref):'';
 const label=cleanName(row.name);
 const name=approved?orderName(row):candidateRef&&!label.includes(candidateRef)?candidateRef+' · '+label:label;
 const positions=text(row.positions||row.position);
 const type=designation(row);
 const unit=unitLabel(row.unit);
 const qty=positive(row.qty)?Number(row.qty):null;
 const matched=approved?massData.get(ref):null;
 const mass=approved&&positive(row.unitMassKg)?Number(row.unitMassKg):matched?.kg??null;
 const massSource=mass===null?'':positive(row.unitMassKg)?text(row.massSource||row.source):matched.source;
 const note=mass!==null&&qty!==null?number(mass*qty):'';
 const cells=[position,name,type,ref,manufacturer,unit,qty===null?'':number(qty),mass===null?'':number(mass),note];
 const category=categoryOf(row,section);
 const status=approved?'ready':section==='materials'||candidateRef||row.orderConfirmed===false?'engineering':'blocked';
 return {position,name,designation:type,ref,candidateRef,manufacturer,unit,qty,mass,massSource,note,cells,positions,reason,section,category,status,source:text(row.source)};
}

// This function is intentionally pure and shared by HTML, DWG and tests.
// "Код ОКП" is the historical column name in the user's form: holds catalogue SKUs.
export function specificationFromBom(equipment,construct=[]){
 const classified=classifyBom([...equipment,...frameItems(construct)]);
 const rows=[],materials=[],issues=[];
 const issue=(row,why)=>issues.push(makeRow(row,'П.'+(issues.length+1),'issues',why));
 for(const item of classified.ready){
  if(!positive(item.qty)||!text(item.unit)||!cleanName(item.name)){
   issue(item,'Нет наименования, количества или единицы измерения');continue;
  }
  if(!ownSku(item.ref)){
   issue(item,'Нет подтверждённого артикула Systeme Electric');continue;
  }
  rows.push(makeRow(item,'1.'+(rows.length+1),'rows'));
 }
 for(const item of classified.engineering){
  if(['construct','material'].includes(item.engineeringKind)){
   materials.push(makeRow(item,'М.'+(materials.length+1),'materials','Расчётное количество, не для заказа'));
  }else issue(item,sourceText(item)||'Расчётная позиция, нет подтверждённого исполнения');
 }
 for(const item of classified.blocked)issue(item,sourceText(item)||'Нет подтверждённого артикула');
 // Keep excluded brand names and catalogue numbers out of every rendered sheet.
 if(classified.foreign.length)issue({name:'Исключены позиции вне линейки Systeme Electric',qty:classified.foreign.length,unit:'поз.'},'Нет подтверждённой замены');
 const rank=Object.keys(specificationCategories);
 const order=(a,b)=>rank.indexOf(a.category)-rank.indexOf(b.category);
 const counts={equipment:0,smart:0,construct:0};
 for(const row of rows.sort(order))row.cells[0]=row.position=(rank.indexOf(row.category)+1)+'.'+(++counts[row.category]);
 for(const [i,row] of issues.sort(order).entries())row.cells[0]=row.position='П.'+(i+1);
 return {rows,materials,issues};
}
// A construction assembly has one commercial scope but no single catalogue
// number. Keep its description in the final form without smuggling ES frame
// articles, copper estimates or fitting sets into the list of orderable SKUs.
// Details remain available via bom(project,'construct') in the engineering tab.
function entrySide(devices,property,fallback){
 const values=devices.length?devices.map(d=>d[property]??fallback):[fallback];
 const sides=new Set(values);
 const direction=sides.has('top')&&sides.has('bottom')?'сверху и снизу':
  sides.has('top')?'сверху':sides.has('bottom')?'снизу':'не задан';
 const unknown=values.some(v=>v!=='top'&&v!=='bottom');
 return direction+(direction!=='не задан'&&unknown?' (частично)':!devices.length&&direction!=='не задан'?' (по настройке)':'');
}
export function constructionAssembly(project){
 const p=clone(project);
 if(!p.devices.length&&!p.columns.length)return null;
 const inputs=p.devices.filter(d=>d.role==='incoming'),feeders=p.devices.filter(d=>d.role==='feeder');
 const inputTypes=new Set(inputs.map(d=>d.inputLink==='busway'?'шинопровод':'кабель'));
 const inputType=inputTypes.size===2?'кабель и шинопровод':inputTypes.size===1?[...inputTypes][0]:'';
 const incoming=entrySide(inputs,'supply',p.settings.incoming),outgoing=entrySide(feeders,'outlet',p.settings.outgoing);
 const form=['2b','3b','4b'].includes(p.settings.form)?p.settings.form:'не задана';
 const model=p.columns.length?buildCabinetView(p):null;
 const measured=model&&[model.width,model.height,model.depth].every(positive);
 const dimensions=measured?[model.width,model.height,model.depth]:null;
 const size=measured?'Ш × В × Г: '+dimensions.map(number).join(' × ')+' мм':'Габариты после компоновки';
 const count=p.columns.length;
 const ip=/^IP\d\d[A-Z]?$/i.test(text(p.settings.ip))?text(p.settings.ip).toUpperCase():'IP не задан';
 const description=['Конструктив · SystemeBlock','форма '+form,ip, 'ввод '+(inputType?'('+inputType+') ':'')+incoming,'вывод '+outgoing].join('; ');
 const name=description+(measured&&model.plinthHeight?'; цоколь '+number(model.plinthHeight)+' мм включён':'');
 const reason='Проектный комплект. '+(measured?'По внешнему виду, панелей: '+count+'. ':'Требуется компоновка. ')+'Состав в разделе «Конструктив». Не является заказным артикулом.';
 const row=makeRow({name,designation:size,unit:'компл.',qty:1,source:'Габариты и присоединения из модели текущего щита'},'М.1','materials',reason);
 row.note='';row.cells[8]='';
 row.manufacturer='Systeme Electric';row.cells[4]=row.manufacturer;
 return {...row,dimensions,form,ip,incoming,outgoing,panelCount:count,orderConfirmed:false};
}
export function specificationRows(project){
 const p=clone(project);
 const spec=specificationFromBom(bom(p,'summary'));
 const groups=new Map();
 for(const m of pmPlan(p).meters){
  if(!m.ct.item||!m.ct.qty)continue;
  const a=m.ct.item;
  if(!groups.has(a.ref))groups.set(a.ref,{a,qty:0,locations:[]});
  const g=groups.get(a.ref);g.qty+=m.ct.qty;g.locations.push(m.position);
 }
 for(const {a,qty,locations} of groups.values()){
  const name='Трансформатор тока '+a.family+' · '+a.primaryA+'/5 А · '+a.classLabel+' · '+a.va+' В·А';
  const position='П.'+(spec.issues.length+1),ct=makeRow({name,qty,unit:'шт',category:'smart',positions:locations.join(', '),orderConfirmed:false,designation:a.family+(a.window?'-'+a.window:'')},position,'issues');
  ct.candidateRef=a.ref;ct.manufacturer='DEKraft';ct.status='engineering';ct.measurementCt=true;
  spec.issues.push(ct);
 }
 // Thermomonitoring belongs to the project budget, not the approved order.
 // Derive from the live board, not a stored BOM or the R8 demo fixture.
 const thermalState=readThermoState(p);
 if(thermalState.enabled){
  const geometry=buildThermalGeometry(p), state=readThermoState(p,geometry);
  const result=calculateThermo(geometry,state.selectedIds,thermoCalculationOptions(state));
  for(const item of result.bom){
   if(!ownSku(item.ref)||!positive(item.qty))continue;
   const name=('Термомониторинг - '+item.name).replace(/[·–—]/g,'-').replace(/×/g,'x');
   const row=makeRow({name,ref:item.ref,qty:item.qty,unit:item.unit||'шт',category:'smart',orderConfirmed:false},'П.'+(spec.issues.length+1),'issues',item.note);
   // Keep budget catalogue reference in its own column, not duplicated in the name.
   row.name=name;row.cells[1]=name;row.cells[3]=row.candidateRef;
   row.thermomonitoring=true;
   if(item.kind==='cabinet'){row.thermalCabinet=true;row.cabinetId=item.cabinetId;}
   spec.issues.push(row);
  }
  if(result.cabinetPlan?.enabled&&result.cabinetPlan.status==='unresolved')spec.issues.push(makeRow({name:'Шкаф термомониторинга - проектная разбивка',qty:1,unit:'компл.',category:'smart'},'П.'+(spec.issues.length+1),'issues',result.cabinetPlan.warnings[0]));
  if(result.summary.unresolved)spec.issues.push(makeRow({name:'Точки термомониторинга без подбора',qty:result.summary.unresolved,unit:'шт',category:'smart'},'П.'+(spec.issues.length+1),'issues','Не включены в количество датчиков'));
 }
 const assembly=constructionAssembly(p);
 if(assembly)spec.materials.push(assembly);
 return spec;
}

// The issued nine-column form is a list of products. Validation details and
// procurement readiness belong to specificationRows(), never to print cells.
// An interface that could not be matched to the actual motor is not a product
// selection. A converter CT is a quantity requirement, not a guessed catalogue code.
export function specificationPrintRows(project,spec=specificationRows(project)){
 const result=[];
 const rank=Object.keys(specificationCategories);
 const alternate=project.settings.smartPanel&&project.smartExtras?.some(e=>e.active!==false&&['b107','b159'].includes(e.type)&&
  ['auto',e.id].includes(project.settings.smartAvrController??'auto'));
 const avr=!alternate&&project.settings.avr&&project.settings.scheme!=='one'&&/^(?:Systeme\s*PLC(?:\s*(?:SR[12]|S250))?)?$/i.test(text(project.survey?.avrType));
 const items=[...spec.rows,...spec.issues,...spec.materials];
 if(avr)items.push({name:'АВР SystemePLC',ref:'АВР на SystemePLC',category:'equipment',qty:1,unit:'компл.',designation:'',section:'rows',status:'engineering',avrKit:true});
 for(const category of rank){
  let seq=0;
  for(const item of items){
   if(item.category!==category||!positive(item.qty)||!item.unit)continue;
   const assembly=category==='construct'&&item.section==='materials';
   const ref=item.ref||item.candidateRef||'';
   if(avr&&['ZR2PP11BD','SM252MESC'].includes(ref)&&/АВР/.test(item.name))continue;
   if(!assembly&&!item.avrKit&&!ref)continue;
   const allowedCt=item.measurementCt===true&&item.manufacturer==='DEKraft'&&ctByRef.has(ref)&&category==='smart';
   if(item.section==='issues'&&(item.status!=='engineering'||!ownSku(ref)&&!allowedCt))continue;
   if(item.section==='issues'&&(/^SPC-(?:MCOM-BOX|MA[23]-)/iu.test(ref)||/несовместим|не совместим/iu.test(item.reason)))continue;
   let name=item.name;
   if(item.candidateRef&&name.startsWith(item.candidateRef+' · '))name=name.slice(item.candidateRef.length+3);
   if(assembly)name=name.replace(/^Конструктив · SystemeBlock;\s*/u,'SystemeBlock · ').replace(/ \(по настройке\)| \(частично\)/gu,'')
    .split('; ').filter(s=>!s.includes('не задан')).join('; ');
   const type=assembly&&!item.dimensions?'':item.designation;
   const qty=Number(item.qty),unit=item.unit;
   const manufacturer=allowedCt?'DEKraft':item.manufacturer||'Systeme Electric';
   const mass=item.mass??massData.get(ref)?.kg??null;
   const position=(rank.indexOf(category)+1)+'.'+(++seq);
   const note='';
   const cells=[position,name,type,ref,manufacturer,unit,number(qty),mass===null?'':number(mass),note];
   result.push({position,name,designation:type,ref,manufacturer,unit,qty,mass,note,cells,category,
    section:item.section,status:item.status,orderConfirmed:item.status==='ready',positions:item.positions});
  }
 }
 return result;
}

// Advance/cap-height ratios measured for the GOST A face already used by the
// survey exporter. Extra 6% clearance for the renderer's bearings and kerning.
const widths=new Map();
for(const [width,chars] of [
 [.43,' 1ft'],[.22,"!',Iij·:|"],[.36,'";l{}'],[.29,'()[]'],[.18,'.'],
 [.5,'+=JL^r'],[.58,'-35<>CEF_abcdeghknopqsuvxyzГЕСабвгдеийклнопрсухчьэяЁёз'],
 [.65,'$*0246789BDGHKNOPRSTUZ~БВЗИЙКНОПРТУЧЬЭЯмцыю?'],
 [.72,'AQVXYАДЛХЦЫЮжъ'],[.79,'&/M\\mЖМШЪтфш'],[.86,'wЩщ#'],[.93,'Ф'],[1.22,'%@'],
])for(const c of chars)widths.set(c,width);
const span=(s,size)=>[...s].reduce((w,c)=>w+(widths.get(c)??1.02),0)*size*1.06;
const xGrid=[20,40,170,230,266,312,332,352,378,415];
const rowHeight=8,bodyTop=50,bodySlots=22;
const splits={normal:[1,2,3,4,5,6,7,8]};
const content=value=>text(value).replace(/[–—−]/g,'-').replaceAll('×','x').replaceAll('→','-').replaceAll('↔','-');
function wrap(value,width){
 const label=content(value);
 if(!label)return [];
 const fits=s=>s.length<=150&&span(s,2.5)*.8<=width-3;
 if(fits(label))return [label];
 const out=[];
 let line='';
 for(let word of label.split(' ')){
  if(line&&fits(line+' '+word)){line+=' '+word;continue;}
  if(line)out.push(line);
  line='';
  for(const c of word){
   if(!fits(line+c)){out.push(line);line='';}
   line+=c;
  }
 }
 if(line)out.push(line);
 return out;
}
function measured(row){
 const cells=row.cells.map((value,i)=>[i,i+1,value]);
 const data=cells.map(([start,end,value])=>{
  const w=xGrid[end]-xGrid[start];
  // Codes on a single line remain searchable/editable as one DWG entity.
  const lines=(start===3&&value)?[content(value)]:wrap(value,w);
  return {start,end,w,lines};
 });
 const slots=Math.max(1,Math.ceil(Math.max(...data.map(cell=>cell.lines.length))/2));
 if(slots>bodySlots-1)throw new Error('Слишком длинное поле спецификации: '+row.position);
 return {row,data,slots,grid:splits.normal};
}
function paginate(rows){
 const pages=[[]];
 let left=bodySlots;
 for(const [category,label] of Object.entries(specificationCategories)){
  let heading=true;
  const items=rows.filter(r=>r.category===category);
  for(const item of items){
   const entry=measured(item);
   if(entry.slots+(heading?1:0)>left){pages.push([]);left=bodySlots;heading=true;}
   if(heading){
    pages.at(-1).push({section:'category',category,slots:1,label});
    left--;heading=false;
   }
   pages.at(-1).push(entry);left-=entry.slots;
  }
 }
 return pages;
}
function drawPage(project,spec,entries,index,count){
 const g=drawing(420,297);
 const details={index:index+1,count,rows:[],slots:0,orderCount:spec.rows.length,materialCount:spec.materials.length,issueCount:spec.issues.length};
 g.specification=details;
 const label=(x,y,target,size,width,layer='SPEC_TEXT',left=false)=>{
  const s=content(target);if(!s)return;
  // TEXT in the shared writer uses baseline left or middle centre.
  const factor=Math.min(1,(width-3)/span(s,size));
  g.text(left?x+1.5:x+width/2,left?y+size/2:y,s,size,layer,null,!left,factor);
 };
 const hline=(y,layer='SPEC_ROW')=>g.line(20,y,415,y,layer);
 const grid=(y,end,cuts=splits.normal,layer='SPEC_GRID')=>{
  for(const k of cuts)g.line(xGrid[k],y,xGrid[k],end,layer);
 };
 // Outer edges are the inner border of UnShtamp. Do not double-stroke it.
 grid(5,50);hline(40,'SPEC_GRID');hline(50,'SPEC_GRID');
 for(const [i,title] of specificationHeaders.entries()){
  const x=xGrid[i],w=specificationColumns[i];
  label(x,22.5,title,3,w,'SPEC_HEADER');
  label(x,45,String(i+1),3,w,'SPEC_HEADER');
 }
 let y=bodyTop;
 for(const entry of entries){
  const h=rowHeight*entry.slots;
  if(entry.label){
   label(20,y+h/2,entry.label,3,395,'SPEC_HEADER',true);
  }else{
   const {row}=entry;
   grid(y,y+h,entry.grid);
   for(const cell of entry.data){
    const isName=cell.start===1;
    const layer=row.section==='materials'?'SPEC_MATERIAL':cell.start===3?'SPEC_SKU':'SPEC_TEXT';
    for(const [line,s] of cell.lines.entries()){
     const centre=y+h/2+(line-(cell.lines.length-1)/2)*3.65;
     label(xGrid[cell.start],centre,s,2.5,cell.w,layer,isName);
    }
   }
   details.rows.push({category:row.category,status:row.status,section:row.section,position:row.position,ref:row.ref,qty:row.qty,top:y,height:h});
  }
  y+=h;details.slots+=entry.slots;hline(y,entry.label?'SPEC_GRID':'SPEC_ROW');
 }
 grid(y,bodyTop+bodySlots*rowHeight,y<bodyTop+bodySlots*rowHeight?splits.normal:[]);
 while(y<bodyTop+bodySlots*rowHeight){y+=rowHeight;hline(y);}
 label(295,242,'SystemeBlock',3.5,120,'SPEC_STAMP');
 label(295,254,content(project.name).slice(0,120),3,120,'SPEC_STAMP');
 label(295,269.5,project.settings.smartPanel?'Умный щит':'НКУ',3,70,'SPEC_STAMP');
 label(380,272,String(index+1),3.5,15,'SPEC_STAMP');
 label(395,272,String(count),3.5,20,'SPEC_STAMP');
 label(295,284.5,'Спецификация',3.5,70,'SPEC_STAMP');
 label(365,284.5,'Systeme Electric',3.4,50,'SPEC_STAMP');
 return g;
}

export function specificationDrawings(project,spec=specificationRows(project)){
 const pages=paginate(specificationPrintRows(project,spec));
 return pages.map((entries,i)=>drawPage(project,spec,entries,i,pages.length));
}

import {ctSettings,selectDekCt} from './dek-ct.mjs';
// Independent panel metering. Pure projection: never save a meter as an extra,
// never promote the incoming breaker's telemetry or auxiliaries to a meter.
export const pmSources=Object.freeze({
 product:'https://systeme.ru/product/PM5302',
 brochure:'https://static.systeme.ru/catalog/docs/51549198.pdf',
 manual:'https://static.systeme.ru/catalog/docs/56459802.pdf',
 modbus:'https://static.systeme.ru/catalog/docs/56459803.pdf',
});
// PM5300 brochure pp. 2–3, 6–7, 11; operating manual pp. 18, 120–121.
// One RJ45 is used; RS-485 is an alternative, not another active polling route.
export const pm5302=Object.freeze({
 ref:'PM5302',series:'SystemeMeters PM5300',model:'SystemeMeters PM5300',brand:'Systeme Electric',
 width:96,height:96,depth:83.6,cutoutWidth:92,cutoutHeight:92,
 powerW:4,supply:'54–275 В AC, 47–63 Гц / 21,6–275 В DC',supplyPlan:'24 В DC',
 activeEnergyClass:'0,5S',voltageBurdenVA:0.02,currentBurdenVA:0.15,
 port:'tcp',interface:'Modbus TCP',medium:'Ethernet 100BaseT · RJ45',
 alternate:'Modbus RTU · RS-485 (вместо TCP, не задействован)',
 signals:'ТИ',readOnly:true,commandsEnabled:false,orderConfirmed:false,
 measurements:Object.freeze(['Токи фаз','Фазные и линейные напряжения','Частота',
  'Мощность P, Q, S','Коэффициент мощности','Активная и реактивная энергия',
  'Искажения THD U/I','Гармоники до 63-й','Несимметрия']),
});
const validId=id=>typeof id==='string'&&id.trim()===id&&id.length>0;
const increment=(m,k)=>m.set(k,(m.get(k)||0)+1);
function transformers(project,d){
 // Design basis: one CT per phase. A four-pole breaker is not a request
 // for a fourth neutral CT. Do not equate breaker In and CT primary rating.
 const qty=[3,4].includes(d.poles)?3:[1,2].includes(d.poles)?1:null;
 const input=ctSettings(project,d.id);
 const selection=qty===3?selectDekCt(input):{item:null,code:'phase'};
 const a=selection.item;
 return {qty,secondaryA:5,primaryA:a?.primaryA??null,accuracyClass:a?.classLabel??null,ref:a?.ref??null,ratio:a?a.primaryA+'/5':null,item:a,selectionCode:selection.code,input,
  phaseCount:qty,neutralQty:0,orderConfirmed:false,
  meterBurdenVA:pm5302.currentBurdenVA,
  check:'Проверить первичный ток по рабочей нагрузке, класс точности, окно под шины, стойкость при КЗ и нагрузку вторичной цепи (прибор ≤0,15 ВА при 5 А плюс провода и зажимы).'};
}
function equipment(m){
 const position=m.label+' · '+m.position+' · секция '+m.section+' · '+m.deviceId+' · '+m.panelId;
 const base={position,panelId:m.panelId,deviceId:m.deviceId,meterId:m.id,unit:'шт',
  status:'calculated',orderConfirmed:false,engineeringKind:'smart'};
 const name='SystemeMeters PM5302 · измеритель на вводе, 5 А, 0,5S по активной энергии, Modbus TCP';
 const rows=[{...base,positionId:m.id,ref:m.ref,name,summaryName:name,qty:1,
  key:JSON.stringify(['article',m.ref,'шт']),
  source:'Проект: проверить питание 24 В DC (≤4 Вт), цепи измерения и место в двери 96×96 мм. '+pmSources.product}];
 if(m.ct.qty&&!m.ct.item){
  const ctName='Трансформатор тока для PM5302 · вторичный ток 5 А'+(m.rating?' · ввод '+m.rating+' А':'');
  rows.push({...base,positionId:m.id+'-ct',ref:'',name:ctName,summaryName:ctName,qty:m.ct.qty,
   key:JSON.stringify(['pmCT',m.rating,m.ct.secondaryA,m.ct.accuracyClass,m.ct.phaseCount]),
   source:'Номинал ввода не задаёт коэффициент ТТ. '+m.ct.check});
 }
 return rows;
}
export function pmPlan(project){
 // The interactive app promotes Smart projects to policy 2. A raw v1/API
 // replay must retain its old signal and BOM projections until upgraded.
 const enabled=project?.settings?.smartPanel===true&&project.settings.smartAutomationPolicy===2;
 const meters=[],rows=[],pending=[],warnings=[];
 const plan={enabled,meters,rows,pending,warnings};
 if(!enabled)return plan;
 const devices=project.devices??[],columns=project.columns??[];
 const deviceCount=new Map(),panelCount=new Map(),hostCount=new Map(),host=new Map();
 for(const d of devices)increment(deviceCount,d.id);
 for(const c of columns){
  increment(panelCount,c.id);
  for(const id of c.devices??[]){increment(hostCount,id);host.set(id,c.id);}
 }
 let ordinal=0;
 for(const d of devices){
  if(d.role!=='incoming')continue;
  const label='PM'+(++ordinal),position=d.name||d.id||'Ввод';
  const reason=!validId(d.id)||deviceCount.get(d.id)!==1?'нет однозначного ID ввода':
   !validId(d.columnId)||panelCount.get(d.columnId)!==1?'панель не определена':
   hostCount.get(d.id)!==1||host.get(d.id)!==d.columnId?'размещение ввода не подтверждено':'';
  if(reason){
   pending.push({deviceId:d.id??null,panelId:d.columnId??null,label,position,reason});
   warnings.push(label+' · '+position+': '+reason+'. PM и ТТ не включены до размещения.');
   continue;
  }
  const ct=transformers(project,d);
  const meter={...pm5302,id:'pm-'+d.id,deviceId:d.id,panelId:d.columnId,section:d.section,
   label,name:label+' · '+pm5302.ref,position,ct,rating:Number.isFinite(d.rating)&&d.rating>0?d.rating:null,
   poles:d.poles,statusText:(ct.qty?ct.qty+' ТТ, вторичный ток 5 А. ':'Число ТТ не установлено. ')+
    'Проверить коэффициент и класс ТТ, питание 24 В DC (≤4 Вт), цепи напряжения, место на двери и адрес.',
   placed:false,cutoutConfirmed:false,connectionConfirmed:false};
  if(!ct.qty)warnings.push(label+': не указана фазность, число ТТ не определено.');
  if(ct.qty===1)warnings.push(label+': однофазная цепь, подтвердить схему измерения и совместимость прибора.');
  meters.push(meter);rows.push(...equipment(meter));
 }
 if(meters.length)warnings.push('PM5302: независимый опрос по Modbus TCP. Согласовать питание, защиту цепей напряжения, размещение и вырез в двери. '+meters[0].ct.check);
 return plan;
}

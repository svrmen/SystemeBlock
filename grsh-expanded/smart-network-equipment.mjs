// Derived from the very same physical signal schedule as the drawings.
// Candidates stay in the engineering appendix. They never satisfy an order,
// confirm a supply, commission an address or issue an actuator command.
import {planSmartNetwork} from './smart-network.mjs';
import {io200Sources,viaRelay} from './smart-io-selection.mjs';
import {motorSelection,voltageRelease} from './references.mjs';

const product=ref=>'https://api.systeme.ru/catalog/view/'+ref;
export const s250Source='https://api.systeme.ru/product/media/download/988890.pdf#page=8';
const s250Checks='Проверить программу, ресурсы, возможность разделения задач, питание 24 В DC и монтаж. ';
const coilChecks='Катушка 24 В DC: проверить ток DO, защиту, пусковой ток и категорию коммутируемой нагрузки. ';

function voltageSuitable(d,r){
 if(!d||!/^CCB/.test(d.frame)||!r.name.includes('CCB'))return false;
 const trip=(r.via||'').includes('MX');
 const part=trip?voltageRelease(d,'MX'):motorSelection(d);
 if(part.blocked||!part.ref)return false;
 const v=Number((trip?d.mxVoltage:null)??d.controlVoltage??220);
 const current=String((trip?d.mxCurrent:null)??d.controlCurrent??'AC').trim().toUpperCase();
 // RSXG catalogue: 240 V AC or 28 V DC. These are upper screening
 // limits only, not a proof of inductive duty or a direct motor power path.
 return v>=5&&(current==='AC'&&v<=240||current==='DC'&&v<=28);
}

export function networkEquipmentRows(project,schedule){
 if(!project.settings.smartPanel)return [];
 const rows=[];
 const add=(ref,name,qty,position,source,unit='шт')=>{
  if(!qty)return;
  rows.push({ref,name,summaryName:name,qty,unit,position,source,
   status:'calculated',orderConfirmed:false,planningOnly:true,brand:'Systeme Electric',
   key:JSON.stringify(['network-proposal',ref||name,unit])});
 };
 const panelNames=new Map(schedule.panels.map(p=>[p.id,p.name]));
 const host=new Map(schedule.panels.map(p=>[p.id,p]));
 for(const p of schedule.routing.panels){
  const selection=p.ioSelection;
  if(!selection)continue;
  if(selection.truncated){
   add('','Увеличить число панелей: расчёт превышает предел эскиза',selection.stationCount,
    p.name,selection.warnings[0],'станций');continue;
  }
  for(const r of selection.requirements){
   if(r.kind==='contactInterface')add('',r.name+' · мин. '+r.minCurrentMa+' мА при 24 В DC',r.qty,p.name,
    'Ток на DI не подтверждён: требуется проверка согласования. '+r.source,r.unit);
   if(r.kind==='supply')add('',r.name,r.qty,p.name,'Две линии, система и поле. Подобрать источник по нагрузкам. Не количество источников.',r.unit);
  }
  if(!selection.relayCount)continue;
  let candidates=0;
  for(const {d,rows:inputs} of host.get(p.id)?.devices??[]){
   for(const r of inputs)if(viaRelay(r)&&voltageSuitable(d,r))candidates+=r.qty;
  }
  add('RSXG25BD','Промежуточное реле K, 2CO, катушка 24 В DC',candidates,p.name,coilChecks+io200Sources.relay);
  add('RSGZE1S48M','Розетка реле K, 2CO, винтовой зажим',candidates,p.name,coilChecks+io200Sources.relay);
  add('RSGZR215','Скоба для винтовой розетки реле K',candidates,p.name,'SystemeSig EMR, c. 11: выбрать способ фиксации. '+io200Sources.relay);
  add('','Промежуточное реле K с колодкой, цепь нагрузки не подтверждена',Math.max(0,selection.relayCount-candidates),p.name,
   'Исполнение зависит от входа управления. '+coilChecks,'компл');
 }
 // Avoid expanding an unbounded imported list into millions of per-unit nodes.
 if(schedule.extras.reduce((a,e)=>a+(e.active?e.qty:0),0)>10000){
  add('','Сеть: разделить расчёт по физическим сборкам',1,'НКУ','Превышено 10 000 дополнительных устройств. Сетевой состав не сформирован.','расчёт');
  return rows;
 }
 const network=planSmartNetwork(project,schedule);
 for(const n of network.nodes){
  if(!n.proposed)continue;
  if(n.kind==='gateway'){
   add('GW0101','SystemeGate 100, Modbus RTU/TCP, питание 12–36 В DC',1,panelNames.get(n.panelId)||'Без панели',
    'Проект 24 В DC. Проверить место, питание, трассы, порты и настройки. '+product('GW0101'));
  }else if(n.kind==='plc'){
   add(n.overloaded?'':n.candidateRef,'SystemePLC S250 · '+(n.purpose||'контроллер верхнего уровня'),1,'Автоматика',
    (n.overloaded?'Превышен предел 128 ведомых EtherCAT с запасом. ':'')+s250Checks+s250Source);
  }else if(n.kind==='switch'){
   add(n.candidateRef||'',n.candidateRef?'SystemeSwitch · '+n.portCount+' портов 10/100BaseT':'Коммутаторы · разделить сеть Ethernet',
    1,'Автоматика','Портов: '+n.portsUsed+', с запасом: '+n.portsRequired+'. '+(n.candidateRef?product(n.candidateRef):'Задать топологию и межкоммутаторные линии.'),
    n.candidateRef?'шт':'сеть');
  }
 }
 const jumpers=network.links.filter(v=>v.kind==='rtu'&&v.jumper).length;
 if(jumpers)add('SPC-SC-CM','Соединители IFM для монтажа в ряд, 10 шт.',Math.ceil(jumpers/10),'IFM',
  'Стыков соседних IFM одной рейки и сегмента: '+jumpers+'. Питание и цепи проверить. https://api.systeme.ru/product/media/download/990154.pdf#page=92','упак.');
 return rows;
}

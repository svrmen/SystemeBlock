// Engineering proposal, not a wiring diagram, stock check or purchase authorisation.
// The three source tables deliberately keep module consumption separate from channel load.
// https://static.systeme.ru/catalog/docs/39645605.pdf  | РЭ v1.3, табл. 2, 4, 5, 13, 14; рис. 3-1, 4-12…18
// https://static.systeme.ru/catalog/docs/4862575.pdf  | каталог, с. 6, 13–15, 27, 28
// https://systeme9.systeme.ru/docs/catalog.pdf#page=63 | OF/SD: 10 mA minimum at 24 V DC
import {DIN_WIDTH} from './modular.mjs';
export const io200Sources=Object.freeze({
 manual:'https://static.systeme.ru/catalog/docs/39645605.pdf',
 catalog:'https://static.systeme.ru/catalog/docs/4862575.pdf',
 ccb:'https://api.systeme.ru/product/media/download/990154.pdf#page=44',
 relay:'https://api.systeme.ru/product/media/download/988893.pdf#page=10',
 contacts:'https://systeme9.systeme.ru/docs/catalog.pdf#page=63'
});
export const io200Clearance=Object.freeze({left:40,right:30,top:20,bottom:20});
const part=(code,port,channels,w,name,manualMa,catalogMa=manualMa)=>Object.freeze({
 code,ref:code,port,channels,w,h:90,depth:67,manualMa,catalogMa,
 electrical:channels?'PNP 24 В DC':null,name:'SystemePLC IO200 · '+name,label:name,
 source:io200Sources.manual+'#page='+(port==='ethercat'?5:port==='terminal'?10:6)
});
export const IO200=Object.freeze({
 SM110204:part('SM110204','ethercat',0,34,'Коммуникационный модуль EtherCAT',219,null),
 SM210802:part('SM210802','di',8,14,'DI8 · PNP 24 В DC',24),
 SM210H04:part('SM210H04','di',16,14,'DI16 · PNP 24 В DC',25),
 // The revised manual and the earlier selection guide disagree on the two 32-channel modules.
 SM213S18:part('SM213S18','di',32,34,'DI32 · PNP 24 В DC',14,25),
 SM310802:part('SM310802','do',8,14,'DO8 · PNP 24 В DC',50),
 SM310H04:part('SM310H04','do',16,14,'DO16 · PNP 24 В DC',72),
 SM313S19:part('SM313S19','do',32,34,'DO32 · PNP 24 В DC',19,72),
 SMTER0100:part('SMTER0100','terminal',0,9,'Терминальный модуль',null)
});
const families={
 di:{8:IO200.SM210802,16:IO200.SM210H04,32:IO200.SM213S18},
 do:{8:IO200.SM310802,16:IO200.SM310H04,32:IO200.SM313S19}
};
const head=IO200.SM110204,terminal=IO200.SMTER0100;
const reserve=(n,pct)=>Math.ceil(n*(100+pct)/100);
const count=(n,max=100000000)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const sum=(list,fn)=>list.reduce((s,t)=>s+fn(t),0);
const isDiscrete=card=>card.port==='di'||card.port==='do';
const maxDrawn=16;
export const s9SignalRef=row=>['S9A60001','S9A60002'].includes(row?.ref)?row.ref:
 String(row?.via??'').match(/\bS9A6000[12]\b/)?.[0]??null;
export const viaRelay=row=>row?.port==='do'&&/реле|\bK\b/i.test(row.via??'');
// The existing general panel profile allows 432 mm of rail except in narrower cabinets.
// Reserve applies to DISTINCT channel counts on each panel, not to the grand total.
export function ioRailWidth(width){
 return Number.isFinite(width)?Math.min(DIN_WIDTH,Math.max(0,width-130)):DIN_WIDTH;
}
export function ioEnvelope(occupiedMM,reservePct){
 const reserveMM=Math.ceil(occupiedMM*reservePct/100);
 return {occupiedMM,totalOccupiedMM:occupiedMM,reserveMM,need:occupiedMM+reserveMM+io200Clearance.left+io200Clearance.right,
  clearance:io200Clearance};
}
export function selectIO200({di=0,do:dout=0,reservePct=20,requestedStations=0,panelWidth,
 s9Contacts=0,ccbContacts=0,relayCount=0}={}){
 if(![di,dout,requestedStations].every(v=>count(v))||!count(reservePct,100)||
    !count(s9Contacts,di)||!count(ccbContacts,di-s9Contacts)||!count(relayCount,dout))throw RangeError('Проверьте количество каналов, станций и запас IO200.');
 const diRequired=reserve(di,reservePct),doRequired=reserve(dout,reservePct);
 // Round each direction up to an 8-channel increment. A pair of DI16 (28 mm)
 // takes LESS space than DI32 (34 mm). First minimise islands with the narrow
 // solution. Merge pairs on each rail only if the manufacturer's gaps and
 // project reserve remain satisfied. No DI is converted into DO or vice versa.
 const railWidth=ioRailWidth(panelWidth);
 const maxOccupied=Math.floor((railWidth-io200Clearance.left-io200Clearance.right)*100/(100+reservePct));
 const fixed=head.w+terminal.w;
 const allowance=maxOccupied>=fixed+72+34?72:0; // a space allocation only, never a specified PSU
 const sliceWidth=maxOccupied-fixed-allowance;
 const perStation=Math.max(1,Math.min(32,Math.floor(sliceWidth/14)));
 const parts={di:Math.ceil(diRequired/16),do:Math.ceil(doRequired/16)};
 const ends={di:diRequired%16>0&&diRequired%16<=8,do:doRequired%16>0&&doRequired%16<=8};
 let remaining=parts.di+parts.do;
 const stationCount=Math.max(requestedStations,Math.ceil(remaining/perStation));
 const stations=[],warnings=[],requirements=[],byRef=new Map();
 function add(item){
  if(!byRef.has(item.ref))byRef.set(item.ref,{...item,qty:0,
   status:'calculated',orderConfirmed:false,planningOnly:true,brand:'Systeme Electric'});
  byRef.get(item.ref).qty++;
 }
 for(let i=0;i<Math.min(stationCount,maxDrawn);i++){
  const n=Math.ceil(remaining/(stationCount-i));
  const slices=[];
  let space=sliceWidth-14*n;
  const slots={di:0,do:0};
  // Keep the two directions local to the same panel, avoid drawing an extra
  // card for a trailing 8, and keep source order stable from one export to the next.
  let take=n;
  while(take>0){
   const canPair=key=>parts[key]-Number(ends[key])>=2;
   let type;
   if(take>1&&(canPair('di')||canPair('do'))){
    type=canPair('di')?'di':'do';
    if(space>=6){slices.push(families[type][32]);space-=6;}
    else slices.push(families[type][16],families[type][16]);
    parts[type]-=2;take-=2;
   }else{
    type=parts.di%2?'di':parts.do%2?'do':parts.di?'di':'do';
    const short=parts[type]===1&&ends[type];
    slices.push(families[type][short?8:16]);
    parts[type]--;take--;
   }
  }
  remaining-=n;
  slices.sort((a,b)=>a.port===b.port?b.channels-a.channels:a.port==='di'?-1:1);
  const items=[head,...slices,terminal].map((v,index)=>{
   add(v);
   if(isDiscrete(v))slots[v.port]+=v.channels;
   return {...v,stationIndex:i,ioIndex:index,stationProposed:i>=requestedStations,status:'estimate',
    uid:'io-'+i+'-'+index,channelConfirmed:false};
  });
  const widthMM=sum(items,v=>v.w);
  const envelope=ioEnvelope(widthMM+allowance,reservePct);
  const moduleMa=sum(slices,x=>Math.max(x.manualMa,x.catalogMa));
  const station={index:i,items,diCapacity:slots.di,doCapacity:slots.do,sliceCount:slices.length,
   diBytes:slots.di/8,doBytes:slots.do/8,widthMM,spaceMM:allowance,railWidth,...envelope,
   fitsRail:envelope.need<=railWidth,proposed:i>=requestedStations,systemModuleCurrentMa:moduleMa,
   power:{voltageV:24,headCurrentMa:head.manualMa,systemLimitMa:2000,fieldLimitMa:10000,
    fieldCurrentMa:null,psuRef:null,confirmed:false},
   logicalReady:slices.length>0&&slices.length<=32&&slots.di/8<=1024&&slots.do/8<=1024,
   orderConfirmed:false,readyForWiring:false};
  stations.push(station);
 }
 const truncated=stationCount>stations.length;
 const diCapacity=sum(stations,v=>v.diCapacity),doCapacity=sum(stations,v=>v.doCapacity);
 const projectedRows=[...byRef.values()].sort((a,b)=>{
  const order=['ethercat','di','do','terminal'];
  return order.indexOf(a.port)-order.indexOf(b.port)||b.channels-a.channels;
 });
 const label=port=>projectedRows.filter(r=>r.port===port)
  .map(r=>(r.qty>1?r.qty+' × ':'')+port.toUpperCase()+r.channels).join(' + ')||'—';
 const fitsRail=stations.every(s=>s.fitsRail);
 if(truncated)warnings.push('IO200: требуется '+stationCount+' станций. Эскиз ограничен '+maxDrawn+'; неполный состав не переносится в спецификацию.');
 if(!fitsRail)warnings.push('IO200: не помещается на рейку с монтажными зазорами и запасом. Пересмотрите ширину или компоновку.');
 if(stations.some(s=>!s.logicalReady))warnings.push('IO200: задана станция без карт сигналов. Проверьте число островов.');
 if(stationCount&&!allowance)warnings.push('IO200: место под источник питания и клеммы выделить отдельно.');
 if(s9Contacts){
  requirements.push({kind:'contactInterface',qty:s9Contacts,unit:'цепей',ref:null,
   name:'Проверка согласования OF/SD с DI',minCurrentMa:10,voltageV:24,source:io200Sources.contacts});
  warnings.push('ДК/СК: '+s9Contacts+' цепей, минимум 10 мА на контакт при 24 В DC. Ток канала DI в РЭ не указан. Прямое подключение не подтверждено: проверить нагрузку и согласование.');
 }
 if(ccbContacts){
  requirements.push({kind:'contactInterface',qty:ccbContacts,unit:'цепей',ref:null,
   name:'Проверка согласования контактов CCB с DI',minCurrentMa:100,voltageV:24,source:io200Sources.ccb});
  warnings.push('CCB: '+ccbContacts+' цепей OF/SD/SDE, минимум 100 мА при 24 В DC. Подтвердить согласование с DI; прямое подключение не принято.');
 }
 if(di>s9Contacts+ccbContacts)warnings.push('Прочие DI: проверить напряжение, общий провод и коммутационную способность контактов для входов PNP 24 В DC.');
 if(relayCount){
  requirements.push({kind:'relay',qty:relayCount,unit:'шт',ref:null,name:'Промежуточные реле K с колодками для DO'});
  warnings.push('Реле K с колодками: '+relayCount+'. Кандидат RSXG25BD + RSGZE1S48M для подходящих цепей. Проверить ток катушки 24 В DC, допустимое напряжение, пусковой ток и категорию нагрузки.');
 }
 if(dout)warnings.push('DO PNP 24 В DC: не более 0,5 А на выход и 2 А на 8 последовательных выходов. Проверить нагрузки, защиту и блокировки.');
 if(stationCount){
  requirements.push({kind:'supply',qty:stationCount,unit:'островов',ref:null,name:'Проверка питания системы и I/O, 24 В DC'});
  warnings.push('IO200: раздельные линии питания системы и I/O от 24 В DC. БП и дополнительный модуль питания выбираются по нагрузке, не по числу каналов.');
  if(projectedRows.some(r=>r.channels===32))warnings.push('Для карт 32 канала токи модулей в РЭ и каталоге расходятся. В оценке взято большее значение; это не ток канала.');
 }
 return {di,do:dout,diRequired,doRequired,diCapacity,doCapacity,
  diSpare:Math.max(0,diCapacity-di),doSpare:Math.max(0,doCapacity-dout),reservePct,requestedStations,
  diLabel:label('di'),doLabel:label('do'),s9Contacts,ccbContacts,relayCount,minWetCurrentMa:s9Contacts*10+ccbContacts*100,
  requiresInterface:s9Contacts+ccbContacts>0||relayCount>0,stationCount,stations,rows:truncated?[]:projectedRows,
  railWidth,fitsRail,truncated,warnings,requirements,planningOnly:true,orderConfirmed:false,
  directConnectionConfirmed:false,readyForWiring:false,
  channelCapacityMet:!truncated&&diCapacity>=diRequired&&doCapacity>=doRequired,
  powerConfirmed:false,psuRef:null,relayRef:null,perInputCurrentMa:null};
}
// No recursion into the project builder. The same selection feeds BOM, diagram and rails.
export function ioEquipmentRows(project,schedule){
 if(!project?.settings?.smartPanel)return [];
 return (schedule.routing?.panels??[]).flatMap(panel=>(panel.ioSelection?.rows??[]).map(r=>({
  ...r,summaryName:r.name,unit:'шт',position:panel.name,panelId:panel.id,
  source:'Расчёт IO200 · '+panel.name+' · '+r.source,
  status:'calculated',orderConfirmed:false,key:JSON.stringify(['article',r.ref,'шт'])
 })));
}

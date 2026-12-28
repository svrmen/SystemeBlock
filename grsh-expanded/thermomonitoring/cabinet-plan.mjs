// R11: Separate thermomonitoring cabinet, based on the supplier's own D3 drawing.
// Local X/Y are actual front-plane millimetres, origin upper left, Y positive DOWN.
// Depth of enclosure is documented. Component Z/depth are visual envelopes only;
// an engineering 3D installation/clearance certificate is not implied by this plan.
export const CABINET_SOURCE=Object.freeze({
 drawing:'ВО_шкаф_термомониторинга_ver_Presc_A03.dwg',
 sha256:'9208923b76e2cb3b18a07c36bfaaf717467143733b86c2e78ad1946efba71bf5',
 drawingScale:5,
 frontOrigin:[22137.60496722591,26930.6738786864],
 plateOrigin:[22321.51,26930.6738786864],
 references:['ТТ термомониторинга, таблицы 8, 11, 12','Конфигуратор термомониторинга НКУ Rev.A01, спецификация Q34','D3 AD42B / AEF9B / AEFCF / ADE17']
});
export const CABINET_LIMITS=Object.freeze({sensors:500,receivers:10});
export const CABINET_TYPES=Object.freeze({
 main:Object.freeze({ref:'LVBOX-C-STM10-B0',bodyRef:'32501DEK',width:400,height:500,depth:200,ip:'IP55',hmiRef:'HMISGU101MEA',hmiInches:10}),
 // The 7-inch alternative is explicitly listed in D3; the available dimensioned front
 // is the 10-inch version. Do not silently substitute a different mechanical layout.
 seven:Object.freeze({ref:'LVBOX-C-STM07-B0',bodyRef:'32501DEK',width:400,height:500,depth:200,ip:'IP55',hmiRef:'HMISGU70PEA',hmiInches:7,geometryVerified:false}),
 extension:Object.freeze({ref:'LVBOX-C-STM-EXT',bodyRef:'32496DEK',width:300,height:300,depth:200,ip:'IP55',status:'unresolved',sourceConflict:'D3 AB099 and BOM 300x300x200; note 979D5 gives 400x300x200. Do not auto-select by receiver count.'})
});
const P={shell:'#d8dad7',plate:'#c5c6c3',rail:'#9fa9ae',duct:'#b3bbc0',electric:'#e7e9e9',plc:'#263b48',green:'#26a269',yellow:'#f5c542',red:'#c23b3b',blue:'#40566a',silver:'#a9afb2',copper:'#b88342'};
function part(id,kind,mount,x,y,w,h,depth,z,ref,name,color,sourceHandles=[],extra={}){
 return {id,role:kind,kind,mount,x,y,w,h,depth,z,ref,name,color,sourceHandles,depthVerified:false,sourcePlacement:true,includedInKit:true,...extra};
}
function sourceParts(){
 const d=(id,k,x,y,w,h,dp,z,ref,name,color,handles,extra)=>part(id,k,'door',x,y,w,h,dp,z,ref,name,color,handles,extra);
 const m=(id,k,x,y,w,h,dp,z,ref,name,color,handles,extra)=>part(id,k,'plate',x,y,w,h,dp,z,ref,name,color,handles,extra);
 const parts=[
  d('door-title','label',95,15.6,210,50,1,199,'','Шкаф термомониторинга','#f0f2f1',['AD42C','AC064']),
  d('HMI1','hmi',63.5,143.5,273,213,50,150,'HMISGU101MEA','Systeme HMI 10"',P.blue,['FE6100M-TC_DXF_CONTINUOUS_LINE','AD416','ADD05']),
  d('HLG1','lamp',108.7,418.9,22.3,22.3,25,175,'SB7EV03BP','Температура в норме',P.green,['ACBBD','AE1CE']),
  d('HLY1','lamp',148.8,418.9,22.3,22.3,25,175,'SB7EV08BP','Перегрев',P.yellow,['ACBBE','AE1D2']),
  d('HLR1','lamp',188.8,418.9,22.3,22.3,25,175,'SB7EV04BP','Авария',P.red,['ACBBF','AE1D0']),
  d('HLY2','lamp',228.8,418.9,22.3,22.3,25,175,'SB7EV08BP','Резерв',P.yellow,['ACBC3','AE1D2']),
  d('SB1','button',268.8,418.9,22.3,22.3,25,175,'25012DEK','Квитирование','#262d34',['ACBC6','AE356']),
  // Source drawing shows the door locks on the LEFT (two separate circles).
  d('door-lock-top','handle',41,87,26,26,4,196,'','Замок',P.silver,['ABAE8','ABAE9']),
  d('door-lock-bottom','handle',41,387,26,26,4,196,'','Замок',P.silver,['ABB41','ABB42']),
  m('mount-plate','mounting-plate',9.5,35,381,430,2,18,'','Монтажная панель',P.plate,['ABC33','ABC34','ABC38','ABC3A']),
  m('duct-top','duct',16.3,64.8,370.7,25,40,20,'','Короб 25x40',P.duct,['ACFCC']),
  m('duct-right','duct',362,89.8,25,302,40,20,'','Короб 25x40',P.duct,['ACFCA']),
  m('duct-middle','duct',16.3,257.4,345.7,40,40,20,'','Короб 40x40',P.duct,['ACBCD']),
  m('duct-bottom','duct',16.3,391.8,370.7,40,40,20,'','Короб 40x40',P.duct,['ACFC7']),
  m('rail1','din-rail',19.2,152,324.3,35,7.5,20,'','DIN-рейка 35 мм',P.rail,['AD46E']),
  m('rail2','din-rail',23.4,328.5,315,35,7.5,20,'','DIN-рейка 35 мм',P.rail,['AD46B']),
  m('SF1','breaker',19.2,130.4,36,85,70,27.5,'12282DEK','SF1 - 2P 3A C',P.electric,['ACED6','AE3BA'],{sourceBlock:'City9 Set_АВ_2P'}),
  m('SF2','breaker',55.2,130.4,36,85,70,27.5,'12282DEK','SF2 - 2P 3A C',P.electric,['ACED9','AE3BA'],{sourceBlock:'City9 Set_АВ_2P'}),
  // The D3 sample shows a local receiver at x116.1/y127.9. Omitted intentionally:
  // SM02003 count and placement belong to the separate radio zones in this NKU.
  m('UG1','psu',143.7,112.2,34,114.6,75,27.5,'SM3PWR2','UG1 - питание ПЛК 24 В 48 Вт',P.plc,['ACFDB','10C53','ADD1F'],{sourceBlock:'SM3PWR2'}),
  m('PLC1.1','plc',177.7,112.2,34,114.6,75,27.5,'SM252MESC','PLC1.1 - SystemePLC',P.plc,['ACFDE','837F0','ADD19'],{sourceBlock:'SM252'}),
  m('PLC1.2','di',211.7,112.2,34,114.6,75,27.5,'SM3DI8','PLC1.2 - DI 8',P.plc,['ACFD8','10C24','ADD2C'],{sourceBlock:'SM3D'}),
  m('PLC1.3','do',245.7,112.2,34,114.6,75,27.5,'SM3DQ8R','PLC1.3 - DO 8',P.plc,['AD473','10C24','ADD35'],{sourceBlock:'SM3D'}),
  m('SC1','switch',289.2,121.5,26,103,75,27.5,'NSETU105T05X00B','SC1 - Ethernet 5x10/100',P.plc,['AD0C9','AD0E5','ADD42']),
  m('XB1','connector',324.3,135.3,19,70.4,40,27.5,'','XB1 - интерфейсный разъем',P.electric,['AD00D','AD452']),
  m('earth-bar','earth-bar',140,445.8,120,8,10,20,'','Шина заземления',P.copper,['AD419','AD460'])
 ];
 // Source inserts preserve actual pitch and their grouping. Terminal quantity and labels
 // are for the cabinet as a kit, not independent budget items.
 for(const [id,count,start,pitch,ref,name,block,col] of [
  ['XT1',7,37.6,6.5,'32400DEK','Проходная клемма','ЗН101-4-35A-07',P.electric],
  ['XT1-PE',4,92.6,6.5,'32412DEK','Клемма PE','ЗН101-4-35A-PEN','#6fa963'],
  ['XT1-end',4,128.1,6.5,'32400DEK','Проходная клемма','ЗН101-4-35A-07',P.electric],
  ['XT2',10,163.6,6,'32420DEK','Проходная клемма','ЗН101-2-24A-07',P.electric],
  ['XT3',15,233.1,6,'32420DEK','Проходная клемма','ЗН101-2-24A-07',P.electric]
 ]){
  for(let i=0;i<count;i++)parts.push(m(id+'-'+(i+1),'terminal',start+i*pitch,325.9,pitch,40,40,27.5,ref,name,col,['ACEDC..ACF56'],{sourceBlock:block,groupId:id}));
 }
 for(const [i,x] of [28.1,83.1,118.6,154.1,223.6,323.1].entries())
  parts.push(m('rail-stop'+(i+1),'rail-stop',x,325.5,9.5,41.1,40,27.5,'32057DEK','Стопор концевой',P.rail,['ACF09..ACF59'],{sourceBlock:'ФК102-01'}));
 return parts;
}
const finiteCount=n=>Number.isFinite(+n)&&+n>=0?Math.floor(+n):0;
/** Build a single standard central cabinet. Does not change the NKU geometry
 * or duplicate the independent receivers; returns one conservative order candidate.
 * Only explicit live-board enable opts into this R11 feature.
 */
export function buildThermalCabinetPlan(geometry={},result={},options={}){
 const opt=options||{},summary=result?.summary||{};
 const enabled=opt.separateCabinet===true&&opt.enabled!==false;
 const sensors=finiteCount(summary.sensors),receivers=Array.isArray(result?.receivers)?result.receivers:[],rx=receivers.length;
 const base={version:1,enabled,cabinets:[],bom:[],warnings:[],reference:'',status:enabled?'provisional':'not-required',
  capacity:{sensors,receivers:rx,maxSensors:CABINET_LIMITS.sensors,maxReceivers:CABINET_LIMITS.receivers},
  externalReceivers:enabled?receivers.map(r=>({id:r.id,ref:r.ref||'SM02003',columnId:r.columnId,pointIds:[...(r.pointIds||[])]})):[],
  source:CABINET_SOURCE,availableAlternatives:[CABINET_TYPES.seven,CABINET_TYPES.extension]};
 if(!enabled)return base;
 const fits=sensors<=CABINET_LIMITS.sensors&&rx<=CABINET_LIMITS.receivers;
 const t=CABINET_TYPES.main,ref=fits?t.ref:'',status=fits?'provisional':'unresolved';
 const name='Шкаф термомониторинга - SystemePLC + HMI 10", IP55, 500x400x200 мм (ВxШxГ)';
 const cabinet={id:'TM-CAB-01',role:'thermal-cabinet',kind:'separate-cabinet',ref,reference:ref,candidateRef:t.ref,name,
  bodyRef:t.bodyRef,width:t.width,height:t.height,depth:t.depth,ip:t.ip,hmiRef:t.hmiRef,hmiInches:t.hmiInches,
  x:0,y:0,z:0,status,installation:'wall-mounted',color:P.shell,geometryVerified:true,depthVerified:true,roomPlacementVerified:false,
  dimensions:{width:t.width,height:t.height,depth:t.depth},parts:sourceParts(),
  // Included but not assigned a fake 3D position: local source does not locate all items.
  unlocatedIncludedParts:[{id:'KL1',ref:'SXM4AB2BD',name:'Реле промежуточное 24 В 6 А 4ПК (или аналог)',qty:1,sourceHandle:'AF09A',includedInKit:true},
  {id:'glands',ref:'',name:'Кабельные вводы КВ101-21-IP54',qty:3,sourceHandle:'976D3',includedInKit:true}],
  remoteReceivers:base.externalReceivers,source:CABINET_SOURCE,qty:1,unit:'компл.',orderConfirmed:false,
  placementNote:'Отдельный навесной шкаф. Позиция рядом с НКУ условна; место установки согласовать на объекте.',
  engineeringNote:'Референс типового комплекта по источнику. Уточнить фактическое исполнение, программу, питание и радиозоны перед заказом.'};
 base.cabinets=[cabinet];base.reference=ref;base.ref=ref;base.status=status;
 if(fits)base.bom.push({ref,name,qty:1,unit:'компл.',kind:'cabinet',cabinetId:cabinet.id,note:cabinet.engineeringNote,orderConfirmed:false});
 else base.warnings.push('Шкаф: превышено ограничение исходной архитектуры 500 датчиков / 10 ресиверов на ПЛК. Референс стандартного комплекта не выбран; требуется проектная разбивка.');
 if(!sensors)base.warnings.push('Шкаф предусмотрен; датчики и ресиверы пока не выбраны.');
 if(fits)base.warnings.push('Шкаф LVBOX-C-STM10-B0 учитывается одной комплектной позицией; HMI, ПЛК, питание, аппараты и конструктив отдельно не добавляются.');
 if(rx)base.warnings.push('SM02003 размещаются в назначенных колоннах НКУ и считаются отдельно. Источник разрешает внешнее размещение; питание и радиопокрытие проверить по месту.');
 return base;
}

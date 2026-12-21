import {DIN_ROW_HEIGHT,isModular,modularFamilies,modularReference,modularSize} from './modular.mjs';
import {ARTICLE_INDEX} from './article-index.mjs';

// Transcribed directly from SystemeBlock assembly manual, PDF pp.31–32, B3–B5.
export const SOURCE_BUS='Инструкция по сборке SystemeBlock, стр. B-5/B-6 (PDF 31–32), таблицы B3–B5';
const main=[
 [1,1,60,850,750,800,700,750,650,700,600],
 [1,1,80,1100,950,1050,900,1000,850,950,800],
 [1,1,100,1200,1100,1150,1050,1100,1000,1050,950],
 [1,1,125,1500,1350,1450,1300,1400,1250,1300,1200],
 [1,2,60,1500,1250,1450,1200,1400,1150,1300,1100],
 [1,2,80,1800,1600,1750,1550,1650,1500,1550,1350],
 [1,2,100,2150,1900,2050,1800,1900,1750,1850,1650],
 [1,2,125,2550,2300,2450,2200,2350,2100,2200,2000],
 [1,3,100,2750,2500,2650,2400,2550,2300,2400,2150],
 [1,3,125,3250,2850,3100,2700,3000,2600,2800,2450],
 [1,4,100,3300,3000,3150,2900,3000,2750,2850,2600],
 [1,4,125,3800,3500,3650,3350,3500,3200,3300,3000],
 [1,5,100,3600,3300,3450,3150,3300,3000,3150,2800],
 [1,5,125,4100,3800,3900,3650,3800,3450,3550,3300],
 [2,3,100,5100,4400,4900,4250,4700,4100,4550,3900],
 [2,4,100,6000,5200,5800,5000,5550,4800,5250,4500],
 [2,5,100,6600,5800,6350,5600,6100,5300,5800,5100]
];
const vent=[[900,870,800,750],[1200,1100,1050,1000],[1300,1250,1200,1100],[1600,1550,1500,1400],[1600,1550,1500,1400],[1950,1900,1800,1650],[2300,2200,2100,2000],[2700,2650,2500,2350],[3000,2850,2750,2600],[3500,3350,3250,3050],[3500,3400,3250,3100],[4100,3950,3800,3550],[3900,3700,3600,3300],[4450,4250,4100,3850],[5550,5300,5100,4800],[6500,6300,6000,5650],[7000,6900,6600,6200]];
const vertical=[[1,60,850,750,800,700,750,650,700,600],[1,80,1100,950,1050,900,1000,850,950,800],[2,60,1500,1250,1450,1200,1400,1150,1300,1100],[2,80,1800,1600,1750,1550,1650,1500,1550,1350],[3,80,2350,2150,2250,2050,2150,1950,2050,1850],[4,80,2800,2550,2700,2450,2550,2350,2400,2200],[5,80,3250,2950,3100,2850,3000,2700,2800,2550]];
export function busOptions({temperature=40,ip='IP31',ventilated=false}={},type='main'){
 const ti=[35,40,45,50].findIndex(t=>t>=temperature);if(ti<0||temperature< -5||!['IP31','IP54'].includes(ip))return [];
 // IP54 is never credited with the ventilated-roof table without confirmed applicability.
 return (type==='main'?main:vertical.map(r=>[1,...r])).map((r,i)=>({id:`${type}-${r[0]}-${r[1]}-${r[2]}`,rows:r[0],count:r[1],width:r[2],thickness:5,area:r[0]*r[1]*r[2]*5,rating:type==='main'&&ventilated&&ip==='IP31'?vent[i][ti]:r[3+ti*2+(ip==='IP54'?1:0)],temperature:[35,40,45,50][ti],table:type==='main'?(ventilated&&ip==='IP31'?'B4':'B3'):'B5',source:SOURCE_BUS}));
}
export function selectBus(current,conditions,type='main',requested='auto'){
 const options=busOptions(conditions,type);const b=requested==='auto'?options.filter(b=>b.rating>=current).sort((a,b)=>a.area-b.area||a.rows-b.rows||a.count-b.count)[0]:options.find(b=>b.id===requested);
 return b?{...b,required:current,adequate:b.rating>=current}:null;
}
export const busLabel=b=>b?`${b.rows>1?b.rows+' ряда × ':''}${b.count} × ${b.width} × ${b.thickness} мм`:'Нет подходящего пакета';
// Nominal ranges are separate from the mounting and derating checks.
export const FAMILIES={
 ACB1:{family:'ACB',ratings:[400,630,800,1000,1250,1600],trips:['SystemeLogic 6.0E','SystemeLogic 6.0H','SystemeLogic X'],mounts:['fixed','drawout'],size:[288,322,334.7],model:'ACB1',source:'ACB 2026, PDF 10; размер по STEP 3P'},
 ACB2:{family:'ACB',ratings:[800,1000,1250,1600,2000,2500,3200,4000],trips:['SystemeLogic 6.0E','SystemeLogic 6.0H','SystemeLogic X'],mounts:['fixed','drawout'],size:[500,500,450],model:null,source:'ACB 2026, PDF 10; геометрия ожидает повторного импорта'},
 ACB3:{family:'ACB',ratings:[4000,5000,6300],trips:['SystemeLogic 6.0H'],mounts:['fixed','drawout'],size:[786,480.1,430.3],model:'ACB3',source:'ACB 2026, стр. 76 · размер по STEP 3P'},
 CCB100:{family:'CCB',ratings:[16,25,32,40,50,63,80,100],trips:['TM-D','SystemeLogic 2.2','SystemeLogic 5.2E'],mounts:['fixed','plug','drawout'],size:[105,161,125],model:null},
 CCB160:{family:'CCB',ratings:[125,160],trips:['TM-D','SystemeLogic 2.2','SystemeLogic 5.2E'],mounts:['fixed','plug','drawout'],size:[105,161,125],model:null},
 CCB250:{family:'CCB',ratings:[200,250],trips:['TM-D','SystemeLogic 2.2','SystemeLogic 5.2E'],mounts:['fixed','plug','drawout'],size:[105,161,125],model:'CCB250'},
 CCB400:{family:'CCB',ratings:[250,320,400],trips:['SystemeLogic 2.3','SystemeLogic 5.3E'],mounts:['fixed','plug','drawout'],size:[139.7,255,161.4],model:'CCB630'},
 CCB630:{family:'CCB',ratings:[500,600,630],trips:['SystemeLogic 2.3','SystemeLogic 5.3E'],mounts:['fixed','plug','drawout'],size:[139.7,255,161.4],model:'CCB630'},
 SD:{family:'SD',ratings:[160,250,400,630,800,1000,1250],trips:['Без расцепителя'],mounts:['fixed'],size:[250,250,180],model:null},
 ...modularFamilies,
};
export const roleLabel={incoming:'Ввод',tie:'Секционный',feeder:'Отходящая линия'};
export const mountLabel={fixed:'Стационарный',plug:'Втычной',drawout:'Выкатной / выдвижной'};
export const ccbLevels={36:'F',50:'N',100:'S',150:'L'};
const ccbTripCodes={'TM-D':'L','SystemeLogic 2.2':'22L','SystemeLogic 2.3':'23L',
 'SystemeLogic 1.3M':'13M','SystemeLogic 2.3M':'23M','SystemeLogic 5.2E':'52E','SystemeLogic 5.3E':'53E'};
// SystemePact CCB pp. 15, 73, 75. rating/tripRating retain the circuit current / Ir.
export function logicIn(d,ir=d.tripRating){
 if(d.kind!=='breaker'||!FAMILIES[d.frame]?.ratings.includes(ir))return;
 if(d.trip==='SystemeLogic 5.2E')return d.frame==='CCB100'?(ir<=40?40:100):({CCB160:160,CCB250:250})[d.frame];
 if(d.trip==='SystemeLogic 5.3E')return ({CCB400:400,CCB630:630})[d.frame];
}
export function releaseIn(d){
 return d.logicIn&&d.logicIn===logicIn(d)?d.logicIn:d.tripRating;
}
export function ccbCatalogCode(d,rating=releaseIn(d)){
 const level=ccbLevels[d.icu??50],trip=ccbTripCodes[d.trip];
 if(d.kind!=='breaker'||!level||!trip)return;
 const code=`SPC${d.frame.slice(3)}${level}${String(rating).padStart(3,'0')}${trip}${d.poles}DF`;
 return [code+'C',code].find(value=>Object.hasOwn(ARTICLE_INDEX,value));
}
export function ccbRatedCurrents(d){
 return FAMILIES[d.frame].ratings.filter(rating=>ccbCatalogCode(d,rating));
}
export function ccbCatalogTrips(d){
 const f=FAMILIES[d.frame];
 const options=new Set([...f.trips,...f.ratings.flatMap(rating=>deviceTripTypes({...d,rating}))]);
 return [...options].filter(trip=>ccbRatedCurrents({...d,trip}).length);
}
export const supportsIfmTelemetry=d=>FAMILIES[d.frame]?.family==='CCB'&&d.kind==='breaker'&&
 ['SystemeLogic 5.2E','SystemeLogic 5.3E'].includes(d.trip);
export const supportsIfm=d=>supportsIfmTelemetry(d)||(FAMILIES[d.frame]?.family==='CCB'&&d.kind==='breaker'&&
 ['TM-D','SystemeLogic 2.2','SystemeLogic 2.3'].includes(d.trip));
// BSCM occupies one OF and the only SDE position (CCB catalogue, PDF pp. 40, 42, 44).
export const bscmContactConflict=d=>FAMILIES[d.frame]?.family==='CCB'&&(Boolean(d.sde)||Number(d.of||0)>(['CCB400','CCB630'].includes(d.frame)?3:1));
// SystemePact CCB, PDF pp. 87–88. Motor trips are separate 3P assemblies.
export function deviceTripTypes(d){
 const options=FAMILIES[d.frame]?.trips??[];
 if(d.logicIn&&d.logicIn===logicIn(d)&&d.rating===d.tripRating)return deviceTripTypes({...d,logicIn:null,rating:d.logicIn});
 if(d.frame==='CCB400'&&d.rating===320)return d.poles===3?['SystemeLogic 1.3M','SystemeLogic 2.3M']:[];
 if(d.frame==='CCB400'&&d.rating===400)return [...options,'TM-D'];
 if(d.frame==='CCB630'&&d.rating===500)return d.poles===3?['TM-D','SystemeLogic 1.3M','SystemeLogic 2.3M']:['TM-D'];
 if(d.frame==='CCB630'&&d.rating===600)return ['TM-D'];
 return options;
}
export function deviceSize(d){if(isModular(d))return modularSize(d);const a=[...(d.customSize||FAMILIES[d.frame].size)];if(d.poles===4&&!d.customSize)a[0]*=4/3;if(d.orientation==='horizontal'&&FAMILIES[d.frame].family!=='ACB')[a[0],a[1]]=[a[1],a[0]];return a;}
export function deviceIssues(d){if(isModular(d))return modularReference(d)?[]:['Выберите точный референс модульного автомата'];const a=[],f=FAMILIES[d.frame];if(!f)return ['Неизвестный тип аппарата'];if(!f.ratings.includes(d.rating))a.push('Номинал отсутствует в справочнике типоразмера');if(d.kind==='breaker'&&(d.tripRating>d.rating||d.tripRating<=0))a.push('Номинал расцепителя должен быть больше нуля и не выше номинала аппарата');if(d.kind==='breaker'&&!deviceTripTypes(d).includes(d.trip))a.push('Для выбранного номинала нет такого расцепителя. Доступны '+deviceTripTypes(d).join(', '));if(d.comm&&!supportsIfm(d))a.push('Проверьте поддержку IFM выбранным CCB');if(d.frame==='CCB630'&&d.trip==='TM-D'&&d.rating===630)a.push('TM-D CCB630: в справочнике 500/600 А; 630 А — электронное исполнение');if(d.frame==='CCB400'&&d.trip==='TM-D'&&d.rating===250)a.push('250 А в CCB400 требует проверки электронного исполнения');if(f.family==='ACB'&&d.orientation!=='vertical')a.push('Горизонтальная установка ACB не подтверждена');if(d.frame==='SD'&&d.kind!=='switch')a.push('SD — выключатель-разъединитель');if(!f.mounts.includes(d.mount))a.push('Неподдерживаемое монтажное исполнение');if(d.comm&&d.ifmSignals!=='ti'&&bscmContactConflict(d))a.push('BSCM занимает места OF/SDE. Снимите конфликтующие контакты или уточните комплект');return a;}
export function moduleRule(d,form){
 if(d.motorChain?.inline)return {m:3,capacity:1,verified:false,source:'Общая плата MP_Mf_3M · QF + KM по примеру проекта'};
 if(isModular(d))return {m:DIN_ROW_HEIGHT,capacity:1,verified:true,source:'Плата 150 мм · проектный запас по 1М (50 мм) сверху и снизу'};
 const f=FAMILIES[d.frame];if(f.family==='ACB')return {m:Math.ceil((deviceSize(d)[1]+200)/50),capacity:1,verified:false,source:'Отдельная колонна по ТЗ; монтажный запас требует проверки'};
 if(d.frame==='SD'||d.kind==='switch')return {m:Math.ceil((deviceSize(d)[1]+100)/50),capacity:1,verified:false,source:'Монтажная плата по заданным габаритам; разделение требует проверки'};
 const board=d.motorChain?.integrated&&d.motorChain.plateLayout?.qf;
 if(board&&Number.isInteger(board.m)&&board.m>0&&board.m<=32){
  const base=moduleRule({...d,motorChain:null},form);
  if(board.m===base.m)return {...base,capacity:1};
  return {m:board.m,capacity:1,verified:false,source:'Индивидуальная монтажная плата пусковой линии'};
 }
 const small=['CCB100','CCB160','CCB250'].includes(d.frame),horizontal=d.orientation==='horizontal';
 if(horizontal)return {m:small?(d.poles===3?3:4):(d.poles===3?4:6),capacity:1,verified:d.mount==='fixed',source:small?'SystemeBlock, стр.149–150':'SystemeBlock, стр.160–161',plate:small?(d.poles===3?'ES07100':'ES07101'):(d.poles===3?'ES07107':'ES07108')};
 if(small&&form==='2b')return {m:6,capacity:d.poles===3?4:3,verified:['fixed','plug'].includes(d.mount),source:'SystemeBlock 700-60 / SB250, стр.147'};
 return {m:Math.ceil((deviceSize(d)[1]+100)/50),capacity:1,verified:false,source:'Нестандартное размещение: требуется монтажная проверка'};
}

import {retainMotorCopies} from './motor-copies.mjs';
// Power branch QF → line KM → optional soft starter; unrelated to a QF motor operator.
// Dimensions (W,H,D mm): SystemePact M 988325.pdf pp.64,77; SystemeStart 22/22X
// 989661.pdf pp. 9,12,17,49. 22X has integral bypass; line KM is NOT a bypass.
// A drawn envelope or manually selected catalogue SKU is not a coordination study.
const frame=(ref,a,w,h,d,extra)=>Object.freeze({ref,a,w,h,d,...extra});
import {motorContactors,motorStarters,motorExternalStarters} from './motor-catalog.mjs';
export {motorContactors,motorStarters,motorProduct,motorByRef,motorExternalStarters} from './motor-catalog.mjs';
const defaults={Km:frame('',0,169,215,231.5),Uz:frame('',0,300,684,235)};
const catalog={Km:motorContactors,Uz:motorStarters};
const resolve=(k,r)=>catalog[k].find(item=>r&&item.ref===r.ref);
import {deviceSize,moduleRule,FAMILIES,selectBus} from './catalog.mjs';
import {article} from './references.mjs';
import {mountingModules} from './layout-rules.mjs';
const eligible=d=>d.role==='feeder'&&d.kind==='breaker'&&d.poles>=3;
function compactPair(d,km){
 const product=resolve('Km',km);
 return eligible(d)&&d.poles===3&&d.mount==='fixed'&&!d.customSize&&!d.upstream&&
  ['CCB100','CCB160','CCB250'].includes(d.frame)&&product?.compactPlate===true&&
  ['w','h','d'].every(k=>product[k]===km[k]);
}
// Co-located QF occupies real mounting modules in a 32M frame, never
// a copied symbol or a second equipment list entry. Width excludes side bays.
const canCombine=d=>FAMILIES[d.frame]?.family==='CCB'&&d.kind==='breaker';
const freeFor=(p,c,d,combined=false)=>c.role==='feeder'&&c.section===d.section&&
 c.devices.every(id=>combined&&id===d.id)&&!c.integratedIncomer&&!c.sharedIncomers&&
 !p.smartExtras?.some(e=>e.panelId===c.id)&&!p.devices.some(other=>other.id!==d.id&&other.motorChain?.columnId===c.id);
const pairedWith=(p,id)=>id&&p.devices.find(d=>d.motorChain?.pairWith===id);
const partner=(p,d,id)=>p.devices.find(x=>x.id!==d.id&&x.section===d.section&&
 x.motorChain&&x.motorChain.columnId===id&&!x.motorChain.pairWith&&(!pairedWith(p,id)||pairedWith(p,id).id===d.id));
const areaTop=300,pitch=50,airGap=200;
// STS22X installation clearance is >100 mm above/below (126SE0055i, PDF p.17).
// The 2M grid is 100 mm. Use 102 mm at the UZ to satisfy the strict >100 mm clearance.
const compactAirGap=102;
const motorGap=m=>m?.directFeed===true?compactAirGap:airGap;
const motorPad=m=>m?.directFeed===true?100:0;
export const isDirectMotorFeed=(p,d,c)=>Boolean(d&&c&&d.motorChain?.directFeed===true&&d.motorChain.integrated===true&&
 d.motorChain.columnId===c.id&&d.columnId===c.id&&d.role==='feeder'&&canCombine(d)&&!d.upstream&&
 c.role==='feeder'&&c.section===d.section&&!c.integratedIncomer&&!c.sharedIncomers&&c.devices.length===1&&c.devices[0]===d.id);
// Separate mounting boards share a 50 mm rail grid, not a common opaque
// background. Positions are counted from the bus end, after its reservation.
const sideOf=(p,d)=>d.motorChain?.integrated?p.settings.mainPosition==='bottom':false;
const busReserve=(p,d)=>d.motorChain?.directFeed===true&&selectBus(p.settings.mainCurrent,p.settings,'main',p.settings.mainPackage)?.rows===2?2:0;
const rowFacing=d=>d.motorChain?.directFeed||d.orientationManual?(d.orientation==='horizontal'?'horizontal':'vertical'):'horizontal';
const bareQf=(p,d)=>{
 const q={...d,orientation:rowFacing(d),motorChain:null};
 const fixed100=q.frame==='CCB100'&&q.poles===3&&q.mount==='fixed'&&q.orientation==='vertical'&&!q.customSize;
 return fixed100?5:moduleRule(q,p.settings.form).m;
};
const simple45=d=>d.frame==='CCB100'&&d.mount==='fixed'&&d.orientation==='vertical'&&d.poles===3&&!d.customSize&&
 d.motorChain?.starter&&d.motorChain?.softStarter?.h===265&&d.motorChain?.contactor?.h<=180;
export function suggestMotorPlates(p,d,{tight=false}={}){
 const m=d.motorChain,rows={};if(!m)return rows;
 const q=canCombine(d)?bareQf(p,d):0;
 if(m.integrated)rows.qf={s:0,m:q};
 const kh=Math.max(4,Math.ceil((m.contactor.h+20)/pitch));
 const km=tight?kh:Math.max(kh,m.contactor.h>180?6:4);
 const uz=m.starter?Math.ceil((m.softStarter.h+180)/pitch):0;
 // An old separate plate leaves space for its own QF when it fits. The
 // QF stays in its original panel until the user actually drops/attaches it.
 const start=(m.integrated||q+km+uz<=mountingModules)?q:0;
 rows.km={s:start,m:km};
 if(m.starter){
  rows.uz={s:start+km,m:uz};
  // Respect the actual edge-to-edge clearance, not the metal plate seam.
  if((km*pitch-m.contactor.h+uz*pitch-m.softStarter.h)/2<=100)rows.uz.m++;
 }
 return rows;
}
function plateErrors(p,d,rows){
 const m=d.motorChain;
 if(!rows||typeof rows!=='object'||Array.isArray(rows))return ['Укажите высоту и положение монтажных плат.'];
 const list=[...(m.integrated?[['qf','QF',bareQf(p,d)]]:[]),['km','КМ',Math.max(3,Math.ceil((m.contactor.h+20)/pitch))],
  ...(m.starter?[['uz','УПП',Math.ceil((m.softStarter.h+20)/pitch)]]:[])];
 let end=0;
 for(const [key,name,min] of list){
  const row=rows[key];
  if(!Number.isInteger(row?.m)||!Number.isInteger(row?.s)||row.m<min||row.s<0)
   return ['Плата '+name+': минимум '+min+'М. Укажите целые модули.'];
  if(row.s<end)return ['Платы пересекаются. Сдвиньте '+name+' не ближе позиции '+end+'М.'];
  end=row.s+row.m;
  if(end>mountingModules)return ['Плата '+name+' выходит за границу рамы на '+(end-mountingModules)+'М.'];
 }
 if(m.starter){
  const k=rows.km,u=rows.uz,gap=((u.s+u.m/2)-(k.s+k.m/2))*pitch-(m.contactor.h+m.softStarter.h)/2;
  if(gap<=100)return ['Между корпусами КМ и УПП '+gap+' мм. Увеличьте зазор до значения более 100 мм.'];
  // Check real frame obstructions as well as the 32M usable span. The
  // two-row HBB shifts that span 100 mm inward, not through the vent.
  // Distances measured in top-down frame coordinates (2200 + plinth).
  const center=(busReserve(p,d)+u.s+u.m/2)*pitch,bottom=sideOf(p,d);
  const tail=(bottom?1900-102.5:2075-areaTop)-center-m.softStarter.h/2;
  if(tail<=100)return ['За корпусом УПП должно оставаться более 100 мм до препятствия.'];
 }
 return [];
}
export function setMotorPlates(p,id,rows){
 const d=p.devices.find(q=>q.id===id);
 if(!d?.motorChain)throw Error('Пусковая линия не найдена.');
 const c=p.columns.find(x=>x.id===d.motorChain.columnId);
 const next={...d.motorChain,plateLayout:structuredClone(rows)};delete next.plateOffsetMm;
 const q={...d,motorChain:next},issue=errors(p,q,c)[0];
 if(issue)throw Error(issue);
 d.motorChain=next;
 if(next.integrated){const {orientation,slot}=qfRow(p,d);Object.assign(d,{orientation,slot,lane:0});}
 return p;
}
function qfRow(p,d){
 if(!d.motorChain?.integrated||!canCombine(d))return {reserved:0};
 // A horizontal carrier is the default in all forms. Leave an explicit
 // mounting orientation untouched, including the guards of a 2b row.
 const direct=d.motorChain?.directFeed===true;
 const orientation=direct||d.orientationManual?(d.orientation==='horizontal'?'horizontal':'vertical'):'horizontal';
 const q={...d,orientation},rule=moduleRule(q,p.settings.form);
 const guard=rule.capacity>1?1:0,depth=rule.m+2*guard;
 const bottom=p.settings.mainPosition==='bottom';
 const bus=direct?selectBus(p.settings.mainCurrent,p.settings,'main',p.settings.mainPackage):null;
 const offsetModules=bus?.rows===2?2:0;
 const gap=Number.isInteger(d.motorChain.plateLayout?.qf?.s)?d.motorChain.plateLayout.qf.s:0;
 const slot=bottom?mountingModules-depth+guard-offsetModules-gap:guard+offsetModules+gap;
 return {orientation,slot,bottom,reserved:depth*pitch,offset:offsetModules*pitch,center:areaTop+(slot+rule.m/2)*pitch,size:deviceSize(q)};
}
export const motorQfRow=qfRow;
export function syncMotorColumns(p){
 if(!p.columns.length)return;
 for(const d of p.devices){
  const m=d.motorChain;
  // A legacy drawing may keep the launch plate detached from its own QF.
  // Reserve the QF's future seat; never reassign or add it on file open.
  if(m&&!m.integrated&&canCombine(d)&&!m.plateLayout&&!Number.isFinite(m.plateOffsetMm)&&m.starter&&
    (m.contactor?.h===210&&m.softStarter?.h===684||m.contactor?.h===121&&m.softStarter?.h===265)){
   const pending=suggestMotorPlates(p,{...d,motorChain:{...m,directFeed:true}});
   if(!plateErrors(p,d,pending).length)m.plateLayout=pending;
  }
  if(!m?.integrated||!canCombine(d))continue;
  const c=p.columns.find(x=>x.id===m.columnId);if(!c)continue;
  if(!freeFor(p,c,d,true))throw Error('Для '+d.name+' нужна отдельная рама с монтажной платой.');
  if(m.pairWith){
   const first=p.columns.find(x=>x.id===m.pairWith);
   if(!first||!partner(p,d,first.id))delete m.pairWith;
   else if(p.columns.indexOf(c)!==p.columns.indexOf(first)+1){
    p.columns.splice(p.columns.indexOf(c),1);
    p.columns.splice(p.columns.indexOf(first)+1,0,c);
   }
  }
  const old=p.columns.find(x=>x.id===d.columnId);
  if(old&&old!==c)old.devices=old.devices.filter(id=>id!==d.id);
  if(!c.devices.includes(d.id))c.devices.push(d.id);
  if(!m.plateLayout&&m.directFeed===true&&!Number.isFinite(m.plateOffsetMm)&&simple45(d))
   m.plateLayout=suggestMotorPlates(p,d);
  const {orientation,slot}=qfRow(p,d);
  Object.assign(d,{columnId:c.id,orientation,slot,lane:0});
 }
}
export const motorOwner=(p,c)=>p.devices.find(d=>d.motorChain?.columnId===c.id);
export const motorLabel=(d,kind)=>(kind==='starter'?'UZ':'KM')+(String(d.name||d.id).trim().replace(/^QF\s*/i,'')||d.id);
function errors(p,d,c,preview=false){
 const m=d.motorChain;
 if(!m)return [];
 if(!eligible(d))return ['Выберите отходящий трёх- или четырёхполюсный выключатель.'];
 if(m.inline)return compactPair(d,m.contactor)&&d.orientation==='horizontal'&&!m.starter&&!m.columnId&&!m.directFeed&&!m.integrated
  ?[]:['Для общей платы 3М нужен горизонтальный стационарный CCB100–250 3P и контактор MC1D40–65 без УПП.'];
 if(m.integrated!=null&&typeof m.integrated!=='boolean')return ['Неверный тип установки выключателя.'];
 if(m.integrated&&!canCombine(d))return ['На общей раме с пусковой платой ставится автомат SystemePact CCB.'];
 if(m.integrated&&d.upstream)return ['Для дополнительного аппарата перед QF выберите отдельную пусковую раму.'];
 if(!c||!freeFor(p,c,d,m.integrated)||!m.integrated&&d.columnId===c.id)return ['Для пуска двигателя выберите свободную отходящую колонну этой секции.'];
 if(m.integrated&&!preview&&(d.columnId!==c.id||!c.devices.includes(d.id)))return ['Выключатель и пусковая плата должны быть в одной раме.'];
 if(m.directFeed===true&&(!m.integrated||d.columnId!==c.id||!c.devices.includes(d.id)))
  return ['Сначала разместите этот автомат в своей свободной отходящей раме.'];
 if(m.directFeed===true){
  if(d.poles===4&&!p.settings.neutral)return ['Для прямого подключения четырёхполюсного QF включите шину N.'];
  const bus=selectBus(p.settings.mainCurrent,p.settings,'main',p.settings.mainPackage);
  const current=Number(d.tripRating||d.rating);
  if(!bus?.adequate||!Number.isFinite(current)||current>p.settings.mainCurrent)
   return ['Для прямого подключения задайте главные шины на рабочий ток QF или выше.'];
 }
 if(m.integrated&&m.directFeed!==true&&c.compartments?.busLeft===0&&c.compartments?.busRight===0)
  return ['Оставьте шинный отсек слева или справа от выключателя.'];
 if(m.pairWith&&(!m.integrated||m.pairWith===m.columnId||!partner(p,d,m.pairWith)))
  return ['Вторую линию можно добавить рядом с одной пусковой панелью своей секции.'];
 const row=qfRow(p,d);
 if(row.size&&(row.size.length!==3||!row.size.every(n=>Number.isFinite(n)&&n>0)||row.size[0]>c.width-100||row.size[1]>row.reserved||row.size[2]>450))
  return ['Габарит выключателя превышает выделенное монтажное место.'];
 if(typeof m.starter!=='boolean')return ['Выберите состав пусковой линии.'];
 const items=[['Km',m.contactor,'KM'],...(m.starter?[['Uz',m.softStarter,'УПП']]:[])];
 for(const [k,v,name] of items){
  if(!v||typeof v.ref!=='string'||(v.ref&&!resolve(k,v)))return ['Выберите исполнение '+name+' заново.'];
  if(['w','h','d'].some(key=>!Number.isFinite(v[key])||v[key]<=0||v.ref&&v[key]!==resolve(k,v)[key]))
   return ['Задайте габариты '+name+' в миллиметрах.'];
  if(v.d>450)return ['Глубина '+name+' превышает 450 мм зоны компоновки.'];
  if(v.w>c.width-100||k==='Uz'&&(v.w+200>c.width||m.directFeed===true&&v.w+200===c.width))return ['Для '+name+' выберите более широкую колонну или уменьшите ширину контура.'];
 }
 if(m.plateLayout!=null)return plateErrors(p,d,m.plateLayout);
 const available=mountingModules*pitch-row.reserved;
 const required=motorPad(m)+m.contactor.h+(m.starter?m.softStarter.h+2*motorGap(m):0);
 if(required>available)return ['С учётом зазоров нужно '+required+' мм по высоте. Для пусковой платы доступно '+available+' мм.'+
   (m.integrated?' Выберите отдельную плату или горизонтальное положение выключателя.':'')];
 return [];
}
// An existing detached plate accepts its own QF without rewiring any other
// feeder. Preview is pure; only commitMountingPosition confirms this move.
export function motorDropPlan(p,d,c,slot){
 const prev=d.motorChain,inside=prev.integrated&&prev.columnId===c.id;
 if(inside&&(!Number.isInteger(slot)||slot<0||slot>=mountingModules))throw Error('Для QF укажите позицию внутри своей рамы.');
 const legacy={...d,motorChain:{...prev,integrated:true}};
 const prior=errors(p,legacy,c,true)[0];
 // Preserve non-direct legacy horizontal/paired carriers when already
 // compatible. Only an explicit drop of their own QF can change that path.
 const adapt=prev.plateLayout||inside||prior||simple45(d)||prev.contactor?.h===210&&prev.softStarter?.h===684;
 if(!adapt){
  const row=qfRow(p,legacy);return {...row,motorChain:legacy.motorChain};
 }
 const m={...prev,integrated:true,...(!inside?{directFeed:true}:{})};
 const probe={...d,columnId:c.id,motorChain:m};
 const frame={...c,devices:[d.id]};
 const layout=structuredClone(prev.plateLayout??suggestMotorPlates(p,probe));
 if(!layout.qf){
  const q=bareQf(p,probe);
  const delta=Math.max(0,q-layout.km.s);
  layout.qf={s:0,m:q};
  layout.km.s+=delta;if(layout.uz)layout.uz.s+=delta;
 }
 if(inside){
  const pos=(sideOf(p,probe)?mountingModules-slot-layout.qf.m:slot)-busReserve(p,probe);
  layout.qf.s=pos;
  if(pos<0)throw Error('В начале рамы оставлено место под главные шины.');
 }else if(!prev.plateLayout&&d.orientation==='horizontal'&&!d.orientationManual&&simple45({...d,orientation:'vertical'})){
  probe.orientation='vertical';Object.assign(layout,suggestMotorPlates(p,probe));
 }
 m.plateLayout=layout;delete m.plateOffsetMm;
 const problem=errors(p,probe,frame,true)[0];
 if(problem)throw Error(problem);
 return {...qfRow(p,probe),motorChain:m};
}
import {withMotorCopies,motorCopyIssues} from './motor-copies.mjs';
export function motorIssues(p){
 const out=[];
 for(const d of p.devices)if(d.motorChain){
  const c=p.columns.find(x=>x.id===d.motorChain.columnId);
  out.push(...errors(p,d,c).map(t=>d.name+': '+t));
 }
 if(!out.length)out.push(...motorCopyIssues(p));
 return out;
}
export function assertMotorChains(p){
 const problem=motorIssues(p)[0];if(problem)throw Error(problem);
}
function platePlan(p,d){
 const m=d.motorChain,row=qfRow(p,d),offset=row.offset??0;
 const available=mountingModules*pitch-row.reserved;
 const groupHeight=motorPad(m)+m.contactor.h+(m.starter?m.softStarter.h+2*motorGap(m):100);
 const h=Math.min(available,groupHeight),max=Math.max(0,Math.floor(available-h));
 const base=areaTop+(row.bottom?-offset:(row.reserved+offset));
 const raw=m.plateOffsetMm,compact=m.directFeed===true||Number.isFinite(raw);
 const defaultOffset=m.directFeed===true?0:Math.min(max,Math.max(0,Math.round((available-groupHeight)/2)));
 const shift=Number.isFinite(raw)?Math.max(0,Math.min(max,Math.round(raw))):defaultOffset;
 return {row,available,h,max,base,shift,compact,direction:row.bottom?-1:1};
}
export function motorPlateTravel(p,d,kind){
 const c=p.columns.find(x=>x.id===d?.motorChain?.columnId);
 if(!d?.motorChain||!c||errors(p,d,c).length)return null;
 const rows=d.motorChain.plateLayout;
 if(rows){
  const part=kind==='uz'&&rows.uz?'uz':'km';
  const keys=kind?[part]:['km',...(rows.uz?['uz']:[])],steps=[];
  for(let i=0;i<mountingModules;i++){
   const trial={...rows},delta=i-rows[part].s;
   for(const k of keys)trial[k]={...rows[k],s:rows[k].s+delta};
   if(!plateErrors(p,d,trial).length)steps.push(i*pitch);
  }
  return {min:steps[0],max:steps.at(-1),offset:rows[part].s*pitch,direction:sideOf(p,d)?-1:1,steps,keys,part};
 }
 const r=platePlan(p,d);
 return {min:0,max:r.max,offset:r.shift,direction:r.direction};
}
export function moveMotorPlate(p,id,offsetMm,kind){
 const d=p.devices.find(x=>x.id===id),range=motorPlateTravel(p,d,kind);
 if(!range)throw Error('Монтажная плата пуска не размещена.');
 if(!Number.isFinite(offsetMm)||offsetMm<range.min||offsetMm>range.max)
  throw Error('Положение платы: '+range.min+'–'+range.max+' мм. Сохраняются зазоры между аппаратами.');
 if(range.steps){
  if(!range.steps.includes(offsetMm))throw Error('Позиция платы задаётся по шагу 50 мм.');
  const rows=structuredClone(d.motorChain.plateLayout);
  for(const key of range.keys)rows[key].s+=(offsetMm-range.offset)/pitch;
  return setMotorPlates(p,id,rows);
 }
 d.motorChain.plateOffsetMm=Math.round(offsetMm);return p;
}
// One datum on the FRONT of the steel board, measured from the door.
 // An integrated feeder follows the board, not the common front bezel plane.
export function motorBoardProfile(c,d){
 const m=d?.motorChain;if(!m||m.columnId!==c?.id)return null;
 const depth=[m.contactor,...(m.starter?[m.softStarter]:[]),
  ...(Array.isArray(m.softStarterCopies)?m.softStarterCopies:[])].map(v=>Number(v?.d)).filter(Number.isFinite);
 if(m.integrated&&canCombine(d))depth.push(deviceSize(d)[2]);
 return {x:50,w:c.width-100,motorPlane:Math.max(385,...depth.map(h=>h+63)),dep:4};
}
export function rawMotorPlate(p,c){
 const d=motorOwner(p,c);
 if(!d||errors(p,d,c).length)return [];
 const m=d.motorChain,plan=platePlan(p,d),{row}=plan;
 const h=plan.compact?plan.h:plan.available;
 const shift=plan.compact?(row.bottom?plan.available-h-plan.shift:plan.shift):0;
 const board=motorBoardProfile(c,d),plate={...board,y:plan.base+shift,h};
 const gap=motorGap(m),extra=plate.h-m.contactor.h-(m.starter?m.softStarter.h+2*gap:0);
 let breaker;
 if(row.size){
  const [w,h,depth]=row.size;
  breaker={deviceId:d.id,label:d.name,ref:article(d)?.code||'',rating:d.tripRating||d.rating,poles:d.poles,orientation:row.orientation,w,h,d:depth,x:(c.width-w)/2,y:row.center-h/2};
  const modules=m.plateLayout?.qf?.m??moduleRule({...d,orientation:row.orientation},p.settings.form).m;
  const height=modules*pitch-(row.orientation==='horizontal'?0:8);
  breaker.plate={...board,kind:'qf',y:row.center-height/2,h:height,modules};
 }
 let y=plan.compact?motorPad(m):extra/2;
 function item(kind,v){
  const {w,h,d:depth,ref}=v,starter=kind==='starter';
  const part=resolve(starter?'Uz':'Km',v);
  const key=starter?'uz':'km',r=m.plateLayout?.[key],origin=busReserve(p,d);
  const face=r?{...board,kind:key,y:areaTop+(sideOf(p,d)?mountingModules-origin-r.s-r.m:origin+r.s)*pitch,h:r.m*pitch}:plate;
  return {id:d.id+(starter?':UZ':':KM'),deviceId:d.id,kind,ref,label:motorLabel(d,kind),...(part?{a:part.a,kw:part.kw,block:part.block}:{}),
   title:(starter?'УПП':'Контактор')+(ref?' · '+ref:''),x:(c.width-w)/2,
   y:r?face.y+(face.h-h)/2:plate.y+(row.bottom?plate.h-y-h:y),w,h,d:depth,plate:face,...(breaker?{breaker}:{}),lane:0};
 }
 const result=[item('contactor',m.contactor)];
 if(m.starter){y+=m.contactor.h+gap;result.push(item('starter',m.softStarter));}
 return result;
}
export function motorPlate(p,c){
 const items=rawMotorPlate(p,c);
 return items.length?withMotorCopies(p,c,motorOwner(p,c),items):[];
}
export function motorProducts(d){
 const m=d.motorChain;
 if(!m||!eligible(d))return [];
 return [resolve('Km',m.contactor),m.starter&&resolve('Uz',m.softStarter)].filter(Boolean);
}
export function restoreMotorColumns(p,oldColumns){
 const used=new Map(p.devices.filter(d=>d.motorChain).map(d=>[d.motorChain.columnId,d]));
 for(const [index,c] of oldColumns.entries()){
  const d=used.get(c.id);
  if(!d||p.columns.some(n=>n.id===c.id))continue;
  const before=oldColumns.slice(0,index).filter(a=>a.role==='feeder'&&a.section===c.section).length;
  const current=p.columns.filter(a=>a.role==='feeder'&&a.section===d.section);
  const target=current[before];
  const at=target?p.columns.indexOf(target):current.length?p.columns.indexOf(current.at(-1))+1:p.columns.length;
  p.columns.splice(at,0,{...c,devices:[],section:d.section});
 }
}
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const opt=(v,selected,text)=>'<option value="'+esc(v)+'"'+(selected===v?' selected':'')+'>'+esc(text)+'</option>';
const mcNum=n=>String(n).replace('.',',');
const mcDimensions=a=>a.map(mcNum).join(' × ')+' мм';
function bypassList(){
 const row=items=>'<tr>'+items.map(value=>'<td style="padding:5px 8px;white-space:nowrap">'+esc(value)+'</td>').join('')+'</tr>';
 return '<details data-mc-bypass style="margin-top:10px;font-size:13px"><summary style="cursor:pointer">STS22 с внешним байпасом · 20 исполнений</summary>'+
  '<p>Для STS22 нужен отдельный байпасный контактор. Линейный KM его не заменяет. Таблица для сравнения, без добавления в проект.</p>'+
  '<div style="overflow:auto;max-height:225px"><table style="width:100%;font-size:12px"><thead style="position:sticky;top:0;background:#f4f6f7;font-weight:600">'+
  row(['Референс','кВт','А','Ш × В × Г','Контактор байпаса'])+'</thead><tbody>'+
  motorExternalStarters.map(a=>row([a.ref,mcNum(a.kw),a.a,mcDimensions([a.w,a.h,a.d]),a.bypassRef||'По запросу'])).join('')+
  '</tbody></table></div></details>';
}
function productFields(k,current){
 const v=current||defaults[k],km=k==='Km',name=km?'Линейный контактор KM · референс':'Устройство плавного пуска UZ · референс';
 const manual=opt('',v.ref,'Габаритный контур · без артикула');
 const select=manual+(km?[...new Set(motorContactors.map(a=>a.coil))].map(coil=>
  '<optgroup label="Катушка '+esc(coil)+'">'+motorContactors.filter(a=>a.coil===coil).map(a=>
   opt(a.ref,v.ref,a.ref+' · '+a.a+' А (AC-3) · '+(a.kw?a.kw+' кВт · ':'')+coil)).join('')+'</optgroup>').join(''):
  motorStarters.map(a=>opt(a.ref,v.ref,a.ref+' · '+a.a+' А · '+mcNum(a.kw)+' кВт · 400 В · встроенный байпас')).join(''));
 return '<div class="full" style="min-width:0" data-mc-group="'+k+'"><label>'+name+
  '<select name="mc'+k+'Ref" style="min-width:0;max-width:100%">'+select+'</select></label>'+
  '<div data-mc-size style="display:'+(resolve(k,v)?'none':'grid')+';grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:8px">'+
  ['w','h','d'].map((key,i)=>'<label style="min-width:0">'+['Ширина','Высота','Глубина'][i]+', мм<input name="mc'+k+key.toUpperCase()+
   '" type="number" step="any" value="'+esc(v[key])+'"></label>').join('')+'</div>'+(km?'':bypassList())+'</div>';
}
export function motorTab(d){
 return d.role==='feeder'||d.motorChain?'<button type="button" data-device-tab="motorChain">Пуск двигателя</button>':'';
}
export function motorFields(p,d){
 if(!motorTab(d))return '';
 const m=d.motorChain,mode=m?m.starter?'kmUz':'km':'';
 return '<div class="form-grid device-pane" data-pane="motorChain"><label class="full">Состав пуска'+
  '<select name="mcMode">'+opt('',mode,'Без аппаратов')+opt('km',mode,'Контактор KM')+opt('kmUz',mode,'Контактор KM → УПП')+'</select></label>'+
  productFields('Km',m?.contactor)+productFields('Uz',m?.softStarter)+
  '<small class="full">Стационарный CCB100–250 3P с MC1D40/50/65 без УПП размещается горизонтально на общей плате 3М. Согласование аппаратов и зазоры проверьте отдельно.</small>'+
  '</div>';
}
export function bindMotorFields(p,d,body){
 const pane=body.querySelector('[data-pane="motorChain"]');if(!pane)return;
 const get=k=>pane.querySelector('[name="mc'+k+'"]');
 const mode=get('Mode');
 if(d.motorChain?.softStarterCopies?.length){
  for(const option of mode.options)option.disabled=option.value!=='kmUz';
  const note=document.createElement('small');
  note.textContent='Чтобы убрать основной УПП, сначала удалите резервные аппараты на этой плате.';
  mode.parentElement.append(note);
 }
 function refresh(){
  const active=!!mode.value;
  for(const k of ['Km','Uz']){
   const enabled=active&&(k==='Km'||mode.value==='kmUz');
   const group=pane.querySelector('[data-mc-group="'+k+'"]');
   group.hidden=!enabled;
   const ref=get(k+'Ref');ref.disabled=!enabled;
   const item=resolve(k,{ref:ref.value});
   group.querySelector('[data-mc-size]').style.display=item?'none':'grid';
   for(const key of ['w','h','d']){
    const el=get(k+key.toUpperCase());el.disabled=!enabled;el.readOnly=!!item;
    if(item)el.value=item[key];
   }
  }
 }
 for(const field of [mode,get('KmRef'),get('UzRef')])field.addEventListener('change',refresh);
 refresh();
}
export function readMotorFields(d,data,options){
 const prev=d.motorChain;
 try{
  readMotorFieldsBase(d,data,options);
  if(prev!==d.motorChain)retainMotorCopies(prev,d.motorChain);
 }catch(e){if(prev)d.motorChain=prev;else delete d.motorChain;throw e;}
}
function readMotorFieldsBase(d,data,{apply=false}={}){
 if(!Object.hasOwn(data,'mcMode'))return;
 const read=k=>{const ref=data['mc'+k+'Ref'],a=resolve(k,{ref});
  return a?{ref,w:a.w,h:a.h,d:a.d}:{ref:'',w:Number(data['mc'+k+'W']),h:Number(data['mc'+k+'H']),d:Number(data['mc'+k+'D'])};
 };
 if(data.mcMode&&!Object.hasOwn(data,'mcColumn')){
  // A new line belongs to the QF's actual frame, never a new or guessed column.
  // readDevice runs on unrelated fields too: do not move a legacy plate just by
  // editing the breaker name, its accessories, or opening and saving a project.
  const prev=d.motorChain,starter=data.mcMode==='kmUz',contactor=read('Km'),softStarter=read('Uz');
  const same=(a,b)=>a&&['ref','w','h','d'].every(k=>a[k]===b[k]);
  const unchanged=prev&&prev.starter===starter&&same(prev.contactor,contactor)&&(!starter||same(prev.softStarter,softStarter));
  const onHost=prev?.directFeed===true&&prev.integrated&&prev.columnId===d.columnId;
  // Applying the motor pane is an explicit placement action, including a
  // legacy detached line that still has the same two catalogue references.
  if(!unchanged||apply&&!onHost){
   if(!starter&&compactPair(d,contactor)){
    d.orientation='horizontal';d.orientationManual=true;
    d.motorChain={inline:true,starter:false,contactor};
    return;
   }
   const keep=onHost&&Number.isFinite(prev.plateOffsetMm);
   d.motorChain={columnId:d.columnId,integrated:true,directFeed:true,starter,contactor,softStarter,
    ...(keep?{plateOffsetMm:prev.plateOffsetMm}:{})};
  }
 }else if(data.mcMode){
  // Compatibility with explicit saved placement choices from pre-direct-feed clients.
  const choice=String(data.mcColumn??''),pair=/^pair(Wide)?:/.test(choice);
  const integrated=pair||choice.startsWith('combined:');
  const columnId=pair?(choice.startsWith('pairWide:')?'newWide':'new'):integrated?choice.slice(9):choice;
  const pairWith=pair?choice.slice(choice.indexOf(':')+1):integrated&&columnId===d.motorChain?.columnId?d.motorChain?.pairWith:null;
  d.motorChain={columnId,...(integrated?{integrated:true}:{}),...(pairWith?{pairWith}:{}),starter:data.mcMode==='kmUz',contactor:read('Km'),softStarter:read('Uz')};
 }
 else delete d.motorChain;
 for(const k of Object.keys(data))if(k.startsWith('mc'))delete data[k];
}
export function motorFormErrors(p,d,amount){
 const m=d.motorChain;if(!m)return [];
 if(amount!==1)return ['Пусковая линия задаётся для одного отходящего аппарата.'];
 if(m.directFeed){
  const frame=p.columns.find(c=>c.id===d.columnId);
  if(!frame||!frame.devices.includes(d.id))return ['Сначала разместите выключатель в раме в разделе «Компоновка НКУ».'];
  if(frame.devices.some(id=>id!==d.id)||p.devices.some(other=>other.id!==d.id&&other.motorChain?.columnId===frame.id))
   return ['Для пуска двигателя перенесите выключатель в свободную раму своей секции.'];
 }
 const c=['new','newWide'].includes(m.columnId)?{id:m.columnId,role:'feeder',section:d.section,width:m.columnId==='new'?700:1200,devices:[]}
 :p.columns.find(n=>n.id===m.columnId);
 return errors(p,d,c,true);
}
export function allocateMotorColumn(p,d,newColumn,configureColumn){
 const m=d.motorChain;
 if(!m||!['new','newWide'].includes(m.columnId))return;
 const c=newColumn({...p},'feeder',d.section,m.columnId==='new'?700:1200);
 if(m.pairWith){
  c.compartments={busLeft:200,busRight:0,cableLeft:0,cable:0};
  c.feederBayProfile='distribution';
 }
 configureColumn(p,c);
 m.columnId=c.id;
}

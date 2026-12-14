// Physical spares on the UZ mounting plate. These records are deliberately not
// p.devices: no second feeder, assigned motor, bypass, bus or invented I/O link.
// Coordinates in the saved file are local to the plate at placement time (mm).
// Its origin follows the plate; resizing preserves offsets relative to its centre.
import {rawMotorPlate} from './motor-chain.mjs';
import {motorStarters} from './motor-catalog.mjs';
const catalog=new Map(motorStarters.map(r=>[r.ref,r]));
const spareList=d=>d?.motorChain?.softStarterCopies??[];
const rounded=v=>Math.round(v*1000)/1000;
const bounded=(x,min,max)=>Math.max(min,Math.min(x,max));
const mm=v=>Number.isFinite(v)&&v>0;
const distinct=(a,b)=>a.x+a.w+100<b.x||b.x+b.w+100<a.x||a.y+a.h+100<b.y||b.y+b.h+100<a.y;
const validId=s=>typeof s==='string'&&/^UZC[1-9]\d{0,8}$/.test(s);
const validMark=s=>typeof s==='string'&&/^UZR[1-9]\d{0,8}$/.test(s);
const reservation='Резерв · без подключения';
const missing='Выберите размещённое УПП на монтажной плате.';
const impossible='На этой плате нет места для второго УПП с зазорами более 100 мм. Увеличьте свободную зону или ширину рамы.';
function checkProduct(a){
 const part=catalog.get(a.ref);
 if(![a.w,a.h,a.d].every(mm)||a.d>450||typeof a.ref!=='string'||
   (a.ref&&(!part||['w','h','d'].some(k=>a[k]!==part[k]))))
  throw Error('Уточните артикул и габариты резервного УПП.');
 return part;
}
function itemFromRecord(r,d,plate){
 if(!r||!validId(r.id)||!validMark(r.label)||![r.x,r.y].every(Number.isFinite)||
    !mm(r.plateW)||!mm(r.plateH)||r.connected!==false)
  throw Error('Проверьте идентификатор, координаты и статус резервного УПП.');
 const part=checkProduct(r);
 return {id:r.id,copyId:r.id,label:r.label,kind:'starter',copy:true,connected:false,
  ownerId:d.id,deviceId:d.id,plate,lane:0,ref:r.ref,w:r.w,h:r.h,d:r.d,
  ...(part?{a:part.a,kw:part.kw,block:part.block}:{}),
  x:rounded(plate.x+r.x+(plate.w-r.plateW)/2),y:rounded(plate.y+r.y+(plate.h-r.plateH)/2),
  title:'УПП · '+(r.ref||'контур без артикула')+' · '+reservation};
}
function limits(c,plate,a){
 // 100 mm is measured to equipment/frame, not to the edge of a steel plate.
 return {left:Math.max(plate.x,101),right:Math.min(plate.x+plate.w-a.w,c.width-a.w-101),
  top:plate.y,bottom:plate.y+plate.h-a.h};
}
function problem(c,plate,a,blockers){
 const r=limits(c,plate,a);
 if(![a.x,a.y].every(Number.isFinite)||a.x<r.left-.0001||a.x>r.right+.0001||a.y<r.top-.0001||a.y>r.bottom+.0001)
  return 'УПП должно быть на своей плате с боковым зазором до рамы более 100 мм.';
 const conflict=blockers.find(b=>!distinct(a,b));
 if(conflict)return 'Недостаточный зазор до '+(conflict.label||'аппарата')+'. Оставьте более 100 мм.';
 return '';
}
const obstacles=items=>{
 const qf=items.find(a=>a.breaker)?.breaker;
 return qf?[...items,qf]:items.slice();
};
export function withMotorCopies(p,c,d,items){
 const list=spareList(d);
 if(!Array.isArray(list)||list.length>32)throw Error('Проверьте количество резервных УПП.');
 if(!list.length)return items;
 const original=items.find(a=>a.kind==='starter'&&!a.copy);
 if(!original?.plate)throw Error('Плата с резервными УПП отсутствует. Сначала удалите или перенесите резервы.');
 const dx=d.motorChain.starterOffsetXmm??0;
 if(!Number.isFinite(dx))throw Error('Проверьте смещение основного УПП.');
 const primary={...original,x:rounded(original.x+dx)};
 const result=items.map(a=>a===original?primary:a);
 if(dx){
  const why=problem(c,primary.plate,primary,obstacles(result).filter(a=>a!==primary));
  if(why)throw Error('Основное УПП: '+why);
 }
 for(const r of list){
  const a=itemFromRecord(r,d,primary.plate),why=problem(c,primary.plate,a,obstacles(result));
  if(why)throw Error(a.label+': '+why);
  result.push(a);
 }
 return result;
}
function ownerContext(p,d){
 const c=p.columns.find(a=>a.id===d?.motorChain?.columnId);
 if(!d?.motorChain?.starter||!c)throw Error(missing);
 const raw=rawMotorPlate(p,c);
 const original=raw.find(a=>a.kind==='starter'&&!a.copy&&a.deviceId===d.id);
 if(!original?.plate)throw Error(missing);
 const items=withMotorCopies(p,c,d,raw),primary=items.find(a=>a.id===original.id);
 return {d,c,items,primary,plate:primary.plate,raw,original};
}
export function motorCopyIssues(p){
 const errors=[],ids=new Set(p.devices.map(d=>d.id)),marks=new Set(p.devices.flatMap(d=>[
  d.name,'UZ'+(String(d.name||d.id).trim().replace(/^QF\s*/i,'')||d.id)]));
 for(const d of p.devices){
  const list=spareList(d);if(Array.isArray(list)&&!list.length)continue;
  try{
   if(!Array.isArray(list)||list.length>32)throw Error('Проверьте список резервных УПП.');
   for(const a of list){
    if(!a||ids.has(a.id)||marks.has(a.label))throw Error('Повтор идентификатора или обозначения резервного УПП.');
    ids.add(a.id);marks.add(a.label);
   }
   ownerContext(p,d);
  }catch(e){errors.push(d.name+': '+e.message);}
 }
 return errors;
}
function locate(p,id){
 const d=p.devices.find(q=>spareList(q).some(a=>a.id===id));
 if(!d)throw Error('Резервное УПП не найдено.');
 const state=ownerContext(p,d),copy=state.items.find(i=>i.copyId===id);
 if(!copy)throw Error(missing);
 return {...state,copy};
}
function identity(p){
 const ids=new Set(),marks=new Set();
 for(const d of p.devices){
  ids.add(d.id);marks.add(d.name);marks.add('UZ'+(String(d.name||d.id).trim().replace(/^QF\s*/i,'')||d.id));
  for(const a of spareList(d)){ids.add(a.id);marks.add(a.label);}
 }
 let serial=Number.isSafeInteger(p.nextMotorCopy)&&p.nextMotorCopy>0?p.nextMotorCopy:1;
 while(ids.has('UZC'+serial)||marks.has('UZR'+serial))serial++;
 if(serial>999999999)throw Error('Не удалось выделить номер резервного УПП.');
 return {id:'UZC'+serial,label:'UZR'+serial,next:serial+1};
}
function proposedLocation(s,source){
 const {c,plate,items,primary,original}=s,blocks=obstacles(items);
 const position=(x,y)=>({...source,x:rounded(x),y:rounded(y)});
 const options=(xs,ys,obs=blocks)=>{
  for(const y of ys)for(const x of xs){
   const b=position(x,y);
   if(!problem(c,plate,b,obs))return b;
  }
 };
 // If an empty slot exists beside the original, do not move any existing item.
 const near=options([source.x+source.w+114,source.x-source.w-114,source.x+source.w+101,source.x-source.w-101],[source.y]);
 if(near)return {slot:near};
 // A 700 mm frame with a centred 150 mm UZ has no single-side clearance.
 // Share the central free width once; e.g. two 150s centred at 218 / 482.
 if(source===primary&&!items.some(a=>a.copy)){
  const least=limits(c,plate,primary),obstaclesOther=blocks.filter(a=>a!==primary);
  const mid=(least.left+least.right)/2;
  for(const gap of [114,102,101]){
   const x=mid-(source.w+gap)/2,a=position(x,source.y);
   if(problem(c,plate,a,obstaclesOther))continue;
   const slot=options([x+source.w+gap],[source.y],[...obstaclesOther,a]);
   if(slot)return {slot,primaryOffset:rounded(x-original.x)};
  }
 }
 // Exact obstacle boundaries suffice for orthogonal rectangular packing.
 // Nearest free row/column first; no manual positions are overwritten.
 const r=limits(c,plate,source),xs=[r.left,r.right,source.x],ys=[r.top,r.bottom,source.y];
 for(const a of blocks){
  xs.push(a.x+a.w+101,a.x-source.w-101);
  ys.push(a.y+a.h+101,a.y-source.h-101);
 }
 const sorted=(v,min,max,base)=>[...new Set(v.map(x=>bounded(x,min,max)))]
  .sort((a,b)=>Math.abs(a-base)-Math.abs(b-base)||b-a);
 const slot=options(sorted(xs,r.left,r.right,source.x),sorted(ys,r.top,r.bottom,source.y));
 if(!slot)throw Error(impossible);
 return {slot};
}
function local(plate,a){
 return {x:rounded(a.x-plate.x),y:rounded(a.y-plate.y),plateW:plate.w,plateH:plate.h};
}
export function copyMotorStarter(p,ownerId,sourceCopyId=null){
 const problem=motorCopyIssues(p)[0];if(problem)throw Error(problem);
 const d=p.devices.find(a=>a.id===ownerId),s=ownerContext(p,d);
 const source=sourceCopyId?s.items.find(a=>a.copyId===sourceCopyId):s.primary;
 if(!source)throw Error(missing);
 checkProduct(source);
 const {slot,primaryOffset}=proposedLocation(s,source),key=identity(p);
 const record={id:key.id,label:key.label,ref:source.ref,w:source.w,h:source.h,d:source.d,
  ...local(s.plate,slot),connected:false};
 const m={...d.motorChain,softStarterCopies:[...spareList(d),record]};
 if(primaryOffset!==undefined)m.starterOffsetXmm=primaryOffset;
 // Commit only after the complete placement has passed the same checks as a reload.
 const projected=withMotorCopies(p,s.c,{...d,motorChain:m},s.raw);
 d.motorChain=m;p.nextMotorCopy=key.next;
 return projected.find(a=>a.id===key.id);
}
export function motorCopyInfo(p,id){
 const {copy,c,d,plate}=locate(p,id),r=limits(c,plate,copy);
 return {...copy,columnId:c.id,columnIndex:p.columns.indexOf(c),ownerId:d.id,
  localX:rounded(copy.x-plate.x),localY:rounded(copy.y-plate.y),
  minX:rounded(r.left-plate.x),maxX:rounded(r.right-plate.x),minY:0,maxY:rounded(r.bottom-plate.y)};
}
export function motorCopyDrop(p,id,x,y){
 const {copy,c,plate,items}=locate(p,id);
 if(![x,y].every(Number.isFinite))throw Error('Укажите координаты в миллиметрах.');
 const candidate={...copy,x:rounded(plate.x+x),y:rounded(plate.y+y)};
 const reason=problem(c,plate,candidate,obstacles(items).filter(a=>a!==copy));
 return {x:rounded(x),y:rounded(y),dx:rounded(candidate.x-copy.x),dy:rounded(candidate.y-copy.y),error:reason};
}
export function moveMotorStarterCopy(p,id,x,y){
 const at=motorCopyDrop(p,id,x,y);if(at.error)throw Error(at.error);
 const {d,plate}=locate(p,id);
 const r=spareList(d).find(a=>a.id===id);
 Object.assign(r,{x:at.x,y:at.y,plateW:plate.w,plateH:plate.h});
 return motorCopyInfo(p,id);
}
export function removeMotorStarterCopy(p,id){
 const {d}=locate(p,id),m=d.motorChain;
 m.softStarterCopies=m.softStarterCopies.filter(a=>a.id!==id);
 if(!m.softStarterCopies.length){delete m.softStarterCopies;delete m.starterOffsetXmm;}
 return p;
}
export function retainMotorCopies(before,after){
 if(!before)return;
 if(after&&Boolean(before.integrated)===Boolean(after.integrated)&&before.plateLayout&&['contactor','softStarter'].every(k=>
   ['w','h','d'].every(dim=>before[k]?.[dim]===after[k]?.[dim]))&&before.starter===after.starter)
  after.plateLayout=structuredClone(before.plateLayout);
 if(!before.softStarterCopies?.length)return;
 if(!after?.starter)throw Error('На плате есть резервные УПП. Сначала удалите их в компоновке.');
 after.softStarterCopies=structuredClone(before.softStarterCopies);
 if(before.starterOffsetXmm!==undefined)after.starterOffsetXmm=before.starterOffsetXmm;
}
export function motorCopyProducts(p,d){
 if(!spareList(d).length)return [];
 const {items,c}=ownerContext(p,d);
 return items.filter(a=>a.copy).map(a=>{
  const product=checkProduct(a),name=product?.name||'УПП · габаритный контур '+[a.w,a.h,a.d].join(' × ')+' мм';
  const position=a.label+' · панель '+(p.columns.indexOf(c)+1)+' · без подключения';
  return {ref:a.ref||'Уточнить',name,summaryName:name,qty:1,unit:'шт',position,positionId:a.id,
   source:reservation+' · '+(a.ref?'Systeme Electric':'артикул не выбран')+' · проверить условия монтажа и тепловой режим.',
   key:JSON.stringify(a.ref?['article',a.ref,'шт']:['reserve-uz',a.w,a.h,a.d]),orderConfirmed:false};
 });
}

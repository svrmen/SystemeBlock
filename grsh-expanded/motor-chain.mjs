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
import {deviceSize,moduleRule,FAMILIES} from './catalog.mjs';
import {article} from './references.mjs';
import {mountingModules} from './layout-rules.mjs';
const eligible=d=>d.role==='feeder'&&d.kind==='breaker'&&d.poles>=3;
// Co-located QF occupies real mounting modules in a 32M frame, never
// a copied symbol or a second equipment list entry. Width excludes side bays.
const canCombine=d=>FAMILIES[d.frame]?.family==='CCB'&&d.kind==='breaker';
const freeFor=(p,c,d,combined=false)=>c.role==='feeder'&&c.section===d.section&&
 c.devices.every(id=>combined&&id===d.id)&&!c.integratedIncomer&&!c.sharedIncomers&&
 !p.smartExtras?.some(e=>e.panelId===c.id)&&!p.devices.some(other=>other.id!==d.id&&other.motorChain?.columnId===c.id);
const pairedWith=(p,id)=>id&&p.devices.find(d=>d.motorChain?.pairWith===id);
const partner=(p,d,id)=>p.devices.find(x=>x.id!==d.id&&x.section===d.section&&
 x.motorChain&&x.motorChain.columnId===id&&!x.motorChain.pairWith&&(!pairedWith(p,id)||pairedWith(p,id).id===d.id));
const areaTop=300,pitch=50,airGap=200; // minimum free space above and below STS
function qfRow(p,d){
 if(!d.motorChain?.integrated||!canCombine(d))return {reserved:0};
 // A horizontal carrier is the default in all forms. Leave an explicit
 // mounting orientation untouched, including the guards of a 2b row.
 const orientation=d.orientationManual?d.orientation:'horizontal';
 const q={...d,orientation},rule=moduleRule(q,p.settings.form);
 const guard=rule.capacity>1?1:0,depth=rule.m+2*guard;
 const bottom=p.settings.mainPosition==='bottom',slot=bottom?mountingModules-depth+guard:guard;
 return {orientation,slot,bottom,reserved:depth*pitch,center:areaTop+(slot+rule.m/2)*pitch,size:deviceSize(q)};
}
export function syncMotorColumns(p){
 if(!p.columns.length)return;
 for(const d of p.devices){
  const m=d.motorChain;if(!m?.integrated||!canCombine(d))continue;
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
 if(m.integrated!=null&&typeof m.integrated!=='boolean')return ['Неверный тип установки выключателя.'];
 if(m.integrated&&!canCombine(d))return ['На общей раме с пусковой платой ставится автомат SystemePact CCB.'];
 if(m.integrated&&d.upstream)return ['Для дополнительного аппарата перед QF выберите отдельную пусковую раму.'];
 if(!c||!freeFor(p,c,d,m.integrated)||!m.integrated&&d.columnId===c.id)return ['Для пуска двигателя выберите свободную отходящую колонну этой секции.'];
 if(m.integrated&&!preview&&(d.columnId!==c.id||!c.devices.includes(d.id)))return ['Выключатель и пусковая плата должны быть в одной раме.'];
 if(m.integrated&&c.compartments?.busLeft===0&&c.compartments?.busRight===0)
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
  if(v.w>c.width-100||k==='Uz'&&v.w+200>c.width)return ['Для '+name+' выберите более широкую колонну или уменьшите ширину контура.'];
 }
 const available=mountingModules*pitch-row.reserved;
 const required=m.contactor.h+(m.starter?m.softStarter.h+2*airGap:0);
 if(required>available)return ['С учётом зазоров нужно '+required+' мм по высоте. Для пусковой платы доступно '+available+' мм.'+
   (m.integrated?' Выберите отдельную плату или горизонтальное положение выключателя.':'')];
 return [];
}
// An existing detached plate accepts its own QF without rewiring any other
// feeder. Preview is pure; only commitMountingPosition confirms this move.
export function motorDropPlan(p,d,c){
 const q={...d,motorChain:{...d.motorChain,integrated:true}};
 const problem=errors(p,q,c,true)[0];if(problem)throw Error(problem);
 return qfRow(p,q);
}
export function motorIssues(p){
 const out=[];
 for(const d of p.devices)if(d.motorChain){
  const c=p.columns.find(x=>x.id===d.motorChain.columnId);
  out.push(...errors(p,d,c).map(t=>d.name+': '+t));
 }
 return out;
}
export function assertMotorChains(p){
 const problem=motorIssues(p)[0];if(problem)throw Error(problem);
}
export function motorPlate(p,c){
 const d=motorOwner(p,c);
 if(!d||errors(p,d,c).length)return [];
 const m=d.motorChain,row=qfRow(p,d),plate={x:50,y:areaTop+(row.bottom?0:row.reserved),w:c.width-100,h:mountingModules*pitch-row.reserved};
 const gap=airGap,extra=plate.h-m.contactor.h-(m.starter?m.softStarter.h+2*gap:0);
 let breaker;
 if(row.size){
  const [w,h,depth]=row.size;
  breaker={deviceId:d.id,label:d.name,ref:article(d)?.code||'',rating:d.tripRating||d.rating,poles:d.poles,orientation:row.orientation,w,h,d:depth,x:(c.width-w)/2,y:row.center-h/2};
 }
 let y=extra/2;
 function item(kind,v){
  const {w,h,d:depth,ref}=v,starter=kind==='starter';
  const part=resolve(starter?'Uz':'Km',v);
  return {id:d.id+(starter?':UZ':':KM'),deviceId:d.id,kind,ref,label:motorLabel(d,kind),...(part?{a:part.a,kw:part.kw,block:part.block}:{}),
   title:(starter?'УПП':'Контактор')+(ref?' · '+ref:''),x:(c.width-w)/2,
   y:plate.y+(row.bottom?plate.h-y-h:y),w,h,d:depth,plate,...(breaker?{breaker}:{}),lane:0};
 }
 const result=[item('contactor',m.contactor)];
 if(m.starter){y+=m.contactor.h+gap;result.push(item('starter',m.softStarter));}
 return result;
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
function columns(p,d,value){
 const free=p.columns.filter(c=>freeFor(p,c,d)&&c.id!==d.columnId);
 const title=c=>'Панель '+(p.columns.indexOf(c)+1)+' · '+c.id+' · '+c.width+' мм';
 const dedicated=free.map(c=>opt(c.id,value,title(c))).join('')+
  opt('new',value,'Новая колонна · 700 мм')+opt('newWide',value,'Новая колонна · 1200 мм');
 if(!canCombine(d))return dedicated;
 const available=p.columns.filter(c=>freeFor(p,c,d,true));
 const paired=pairedWith(p,d.motorChain?.columnId)?[]:p.columns.filter(c=>partner(p,d,c.id)&&
  d.motorChain?.columnId!==c.id&&(d.motorChain?.pairWith!==c.id||['new','newWide'].includes(d.motorChain.columnId)));
 const combined=available.map(c=>opt('combined:'+c.id,value,title(c)+' · с QF')).join('')+
  opt('combined:new',value,'Новая · 700 мм · с QF')+opt('combined:newWide',value,'Новая · 1200 мм · с QF');
 const pair=paired.map(c=>{
  const label='Рядом с '+motorOwner(p,c).name+' · '+c.id+' · ';
  return opt('pair:'+c.id,value,label+'700 + 200 мм')+opt('pairWide:'+c.id,value,label+'1200 + 200 мм');
 }).join('');
 return '<optgroup label="Отдельная плата · QF в другой панели">'+dedicated+'</optgroup>'+
  '<optgroup label="QF со стороны шин · монтажная плата в той же раме">'+combined+'</optgroup>'+
  (pair?'<optgroup label="Второй пуск · соседняя рама с QF">'+pair+'</optgroup>':'');
}
function selectedColumn(m){
 if(!m)return;
 if(m.pairWith&&m.columnId==='new')return 'pair:'+m.pairWith;
 if(m.pairWith&&m.columnId==='newWide')return 'pairWide:'+m.pairWith;
 return (m.integrated?'combined:':'')+m.columnId;
}
const mcNum=n=>String(n).replace('.',',');
const mcDimensions=a=>a.map(mcNum).join(' × ')+' мм';
const mcCard=(ref,main,extra)=>'<div style="border-left:3px solid #00977f;border-radius:4px;padding:7px 10px;background:#eef8f6;line-height:1.55;font-size:13px;overflow-wrap:anywhere">'+
 '<strong style="color:#006b5d">'+esc(ref)+'</strong> · '+esc(main)+'<br>'+esc(extra)+'</div>';
function breakerDetails(p,d,column,uz){
 if(!d.frame||d.kind!=='breaker')return '';
 const ref=article(d)?.code;
 const integrated=/^(combined|pair|pairWide):/.test(column);
 const row=qfRow(p,{...d,motorChain:{...d.motorChain,integrated}});
 const dims=row.size||deviceSize(d);
 const pose=row.size?' · QF '+(row.bottom?'снизу':'сверху')+' · высота платы '+(mountingModules*pitch-row.reserved)+' мм':'';
 const rated=d.frame.startsWith('CCB')?d.tripRating||d.rating:d.rating;
 const protection=uz?.recommendedQf?'<div style="font-size:12px;line-height:1.55;padding:5px 10px 0;overflow-wrap:anywhere" data-mc-protection>'+
  'Рекомендуемая защита УПП по РЭ: <strong>'+esc(uz.recommendedQf)+'</strong> · '+esc(uz.ref)+'</div>':'';
 return mcCard(d.name||d.id,[ref,d.frame,d.poles+'P',rated+' А',d.trip].filter(Boolean).join(' · '),
  'Выключатель · Ш × В × Г в компоновке: '+mcDimensions(dims)+pose)+protection;
}
function motorDetails(a){
 if(!a)return '';
 const km=a.kind==='contactor';
 return mcCard(a.ref,km?'Контактор SystemePact MC1G · 3P · '+a.a+' А (AC-3) · '+a.kw+' кВт при 400 В':
  'Устройство плавного пуска SystemeStart 22X · '+a.a+' А · '+mcNum(a.kw)+' кВт при 400 В',
  km?'Катушка '+a.coil+' · 2НО + 2НЗ · AC-1: '+a.ac1+' А':
  'Встроенный байпас · охлаждение '+a.cooling+' · RS-485 / Modbus');
}
function bypassList(){
 const row=items=>'<tr>'+items.map(value=>'<td style="padding:5px 8px;white-space:nowrap">'+esc(value)+'</td>').join('')+'</tr>';
 return '<details data-mc-bypass style="margin-top:10px;font-size:13px"><summary style="cursor:pointer;color:#006b5d">STS22 с внешним байпасом · 20 исполнений</summary>'+
  '<p>Для STS22 нужен отдельный байпасный контактор. Линейный KM его не заменяет. Таблица для сравнения, без добавления в проект.</p>'+
  '<div style="overflow:auto;max-height:225px"><table style="width:100%;font-size:12px"><thead style="position:sticky;top:0;background:#eef8f6;font-weight:600">'+
  row(['Референс','кВт','А','Ш × В × Г','Контактор байпаса'])+'</thead><tbody>'+
  motorExternalStarters.map(a=>row([a.ref,mcNum(a.kw),a.a,mcDimensions([a.w,a.h,a.d]),a.bypassRef||'По запросу'])).join('')+
  '</tbody></table></div></details>';
}
function productFields(k,current){
 const v=current||defaults[k],km=k==='Km',name=km?'Линейный контактор KM · референс':'Устройство плавного пуска UZ · референс';
 const manual=opt('',v.ref,'Габаритный контур · без артикула');
 const select=manual+(km?[...new Set(motorContactors.map(a=>a.coil))].map(coil=>
  '<optgroup label="MC1G · катушка '+esc(coil)+'">'+motorContactors.filter(a=>a.coil===coil).map(a=>
   opt(a.ref,v.ref,a.ref+' · '+a.a+' А (AC-3) · '+a.kw+' кВт · '+coil)).join('')+'</optgroup>').join(''):
  motorStarters.map(a=>opt(a.ref,v.ref,a.ref+' · '+a.a+' А · '+mcNum(a.kw)+' кВт · 400 В · встроенный байпас')).join(''));
 return (km?'<div class="full" data-mc-qf></div>':'')+'<div class="full" style="min-width:0" data-mc-group="'+k+'"><label>'+name+
  '<select name="mc'+k+'Ref" style="min-width:0;max-width:100%">'+select+'</select></label>'+
  '<div data-mc-details="'+k+'" style="margin-top:7px" aria-live="polite"></div>'+
  '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:8px">'+
  ['w','h','d'].map((key,i)=>'<label style="min-width:0">'+['Ширина','Высота','Глубина'][i]+', мм<input name="mc'+k+key.toUpperCase()+
   '" type="number" step="any" value="'+esc(v[key])+'"></label>').join('')+'</div>'+(km?'':bypassList())+'</div>';
}
export function motorTab(d){
 return d.role==='feeder'||d.motorChain?'<button type="button" data-device-tab="motorChain">Пуск двигателя</button>':'';
}
export function motorFields(p,d){
 if(!motorTab(d))return '';
 const m=d.motorChain,mode=m?m.starter?'kmUz':'km':'';
 return '<div class="form-grid device-pane" data-pane="motorChain"><label class="full">После выключателя '+esc(d.name)+
  '<select name="mcMode">'+opt('',mode,'Без аппаратов')+opt('km',mode,'Контактор KM')+opt('kmUz',mode,'Контактор KM → УПП')+'</select></label>'+
  '<label class="full" data-mc-location>Колонна для монтажной платы<select name="mcColumn">'+columns(p,d,selectedColumn(m))+'</select></label>'+
  productFields('Km',m?.contactor)+productFields('Uz',m?.softStarter)+
  '<div class="note full" data-mc-hint></div></div>';
}
export function bindMotorFields(p,d,body){
 const pane=body.querySelector('[data-pane="motorChain"]');if(!pane)return;
 const get=k=>pane.querySelector('[name="mc'+k+'"]');
 const mode=get('Mode'),column=get('Column'),hint=pane.querySelector('[data-mc-hint]');
 const qf=pane.querySelector('[data-mc-qf]');
 const showQf=()=>{
  qf.hidden=!mode.value;
  const uz=mode.value==='kmUz'&&resolve('Uz',{ref:get('UzRef').value});
  qf.innerHTML=qf.hidden?'':breakerDetails(p,d,column.value,uz);
 };
 column.addEventListener('change',showQf);
 body.querySelector('[data-device-tab="motorChain"]')?.addEventListener('click',showQf);
 function refresh(){
  const active=!!mode.value;
  showQf();
  pane.querySelector('[data-mc-location]').hidden=!active;
  column.disabled=!active;
  for(const k of ['Km','Uz']){
   const enabled=active&&(k==='Km'||mode.value==='kmUz');
   const group=pane.querySelector('[data-mc-group="'+k+'"]');
   group.hidden=!enabled;
   const ref=get(k+'Ref');ref.disabled=!enabled;
   const item=resolve(k,{ref:ref.value});
   const info=group.querySelector('[data-mc-details]');
   info.hidden=!item;info.innerHTML=motorDetails(item);
   for(const key of ['w','h','d']){
    const el=get(k+key.toUpperCase());el.disabled=!enabled;el.readOnly=!!item;
    if(item)el.value=item[key];
   }
  }
  hint.hidden=!active;
  hint.textContent='Выбирайте KM и УПП по току двигателя при 400 В. В спецификацию попадут только выбранные артикулы; габаритный контур останется на чертеже.';
 }
 for(const field of [mode,get('KmRef'),get('UzRef')])field.addEventListener('change',refresh);
 body.querySelector('[name="section"]')?.addEventListener('change',e=>{
  column.innerHTML=columns(p,{...d,section:Number(e.target.value)},column.value);showQf();
 });
 refresh();
}
export function readMotorFields(d,data){
 if(!Object.hasOwn(data,'mcMode'))return;
 const read=k=>{const ref=data['mc'+k+'Ref'],a=resolve(k,{ref});
  return a?{ref,w:a.w,h:a.h,d:a.d}:{ref:'',w:Number(data['mc'+k+'W']),h:Number(data['mc'+k+'H']),d:Number(data['mc'+k+'D'])};
 };
 if(data.mcMode){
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

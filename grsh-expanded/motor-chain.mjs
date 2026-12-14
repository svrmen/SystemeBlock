// Power branch QF → line KM → optional soft starter; unrelated to a QF motor operator.
// Dimensions (W,H,D mm): SystemePact M 988325.pdf pp.64,77; SystemeStart 22/22X
// 989661.pdf pp. 9,12,17,49. 22X has integral bypass; line KM is NOT a bypass.
// A drawn envelope or manually selected catalogue SKU is not a coordination study.
const frame=(ref,a,w,h,d,extra)=>Object.freeze({ref,a,w,h,d,...extra});
export const motorContactors=Object.freeze([120,160,185,225,265,330,400,500,630].map(a=>
 frame('MC1G'+a+'KUE',a,...(a<=225?[120,168.5,161]:a<=400?[154,210,208]:[169,215,231.5]),
  {name:'Контактор SystemePact MC1G, 3P, AC-3 '+a+' А, катушка 100–250 В AC/DC'})));
// The D11–D45 product sheets specify H265, larger than H264 in the manual.
const sizes=[[150,265,170],[200,384,226],[255,579,230],[300,684,235],[520,810,240]];
export const motorStarters=Object.freeze([
 ['D11',11,25,0],['D15',15,32,0],['D18',18.5,37,0],['D22',22,45,0],['D30',30,60,0],['D37',37,75,0],['D45',45,90,0],
 ['D55',55,110,1],['D75',75,152,1],['D90',90,176,2],['C11',110,210,2],['C13',132,253,2],['C16',160,300,2],
 ['C20',200,380,3],['C25',250,480,3],['C32',320,600,3],['C40',400,750,4],['C45',450,892,4],['C50',500,930,4],['C60',600,1100,4]
].map(([key,kw,a,i])=>frame('STS22'+key+'N4X',a,...sizes[i],
 {kw,name:'Устройство плавного пуска SystemeStart 22X, 400 В, '+String(kw).replace('.',',')+' кВт, '+a+' А, встроенный байпас'})));
const defaults={Km:frame('',0,169,215,231.5),Uz:frame('',0,300,684,235)};
const catalog={Km:motorContactors,Uz:motorStarters};
const resolve=(k,r)=>catalog[k].find(item=>r&&item.ref===r.ref);
const eligible=d=>d.role==='feeder'&&d.kind==='breaker'&&d.poles>=3;
const bare=(p,c,d)=>c.role==='feeder'&&c.section===d.section&&!c.devices.length&&!c.integratedIncomer&&!c.sharedIncomers&&
 !p.smartExtras?.some(e=>e.panelId===c.id)&&!p.devices.some(other=>other.id!==d.id&&other.motorChain?.columnId===c.id);
export const motorOwner=(p,c)=>p.devices.find(d=>d.motorChain?.columnId===c.id);
export const motorLabel=(d,kind)=>(kind==='starter'?'UZ':'KM')+(String(d.name||d.id).trim().replace(/^QF\s*/i,'')||d.id);
function errors(p,d,c){
 const m=d.motorChain;
 if(!m)return [];
 if(!eligible(d))return ['Выберите отходящий трёх- или четырёхполюсный выключатель.'];
 if(!c||!bare(p,c,d)||d.columnId===c.id)return ['Для пуска двигателя выберите свободную отходящую колонну этой секции.'];
 if(typeof m.starter!=='boolean')return ['Выберите состав пусковой линии.'];
 const items=[['Km',m.contactor,'KM'],...(m.starter?[['Uz',m.softStarter,'УПП']]:[])];
 for(const [k,v,name] of items){
  if(!v||typeof v.ref!=='string'||(v.ref&&!resolve(k,v)))return ['Выберите исполнение '+name+' заново.'];
  if(['w','h','d'].some(key=>!Number.isFinite(v[key])||v[key]<=0||v.ref&&v[key]!==resolve(k,v)[key]))
   return ['Задайте габариты '+name+' в миллиметрах.'];
  if(v.d>450)return ['Глубина '+name+' превышает 450 мм зоны компоновки.'];
  if(v.w>c.width-100||k==='Uz'&&v.w+200>c.width)return ['Для '+name+' выберите более широкую колонну или уменьшите ширину контура.'];
 }
 if(m.contactor.h+(m.starter?m.softStarter.h+400:0)>1600)return ['Для размещения по высоте доступно 1600 мм с учётом зазоров.'];
 return [];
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
 const m=d.motorChain,plate={x:50,y:300,w:c.width-100,h:1600};
 const gap=200,extra=plate.h-m.contactor.h-(m.starter?m.softStarter.h+2*gap:0);
 let y=plate.y+extra/2;
 function item(kind,v){
  const {w,h,d:depth,ref}=v,starter=kind==='starter';
  return {id:d.id+(starter?':UZ':':KM'),deviceId:d.id,kind,ref,label:motorLabel(d,kind),
   title:(starter?'УПП':'Контактор')+(ref?' · '+ref:''),x:(c.width-w)/2,y,w,h,d:depth,plate};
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
  p.columns.splice(at,0,{...c,section:d.section});
 }
}
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const opt=(v,selected,text)=>'<option value="'+esc(v)+'"'+(selected===v?' selected':'')+'>'+esc(text)+'</option>';
function columns(p,d,value){
 const free=p.columns.filter(c=>bare(p,c,d)&&c.id!==d.columnId);
 return free.map(c=>opt(c.id,value,'Панель '+(p.columns.indexOf(c)+1)+' · '+c.id+' · '+c.width+' мм')).join('')+
  opt('new',value,'Новая колонна · 700 мм')+opt('newWide',value,'Новая колонна · 1200 мм');
}
function productFields(k,current){
 const v=current||defaults[k],name=k==='Km'?'Контактор KM · линейный':'УПП · встроенный байпас';
 const select=opt('',v.ref,'Габаритный контур')+catalog[k].map(a=>opt(a.ref,v.ref,
   a.ref+' · '+a.a+' А · '+(k==='Km'?'3P · 100–250 В AC/DC':String(a.kw).replace('.',',')+' кВт · 400 В'))).join('');
 return '<div class="full" data-mc-group="'+k+'"><label>'+name+'<select name="mc'+k+'Ref">'+select+'</select></label>'+
  '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:10px">'+
  ['w','h','d'].map((key,i)=>'<label>'+['Ширина','Высота','Глубина'][i]+', мм<input name="mc'+k+key.toUpperCase()+
   '" type="number" step="any" value="'+esc(v[key])+'"></label>').join('')+'</div></div>';
}
export function motorTab(d){
 return d.role==='feeder'||d.motorChain?'<button type="button" data-device-tab="motorChain">Пуск двигателя</button>':'';
}
export function motorFields(p,d){
 if(!motorTab(d))return '';
 const m=d.motorChain,mode=m?m.starter?'kmUz':'km':'';
 return '<div class="form-grid device-pane" data-pane="motorChain"><label class="full">После выключателя '+esc(d.name)+
  '<select name="mcMode">'+opt('',mode,'Без аппаратов')+opt('km',mode,'Контактор KM')+opt('kmUz',mode,'Контактор KM → УПП')+'</select></label>'+
  '<label class="full" data-mc-location>Колонна для монтажной платы<select name="mcColumn">'+columns(p,d,m?.columnId)+'</select></label>'+
  productFields('Km',m?.contactor)+productFields('Uz',m?.softStarter)+
  '<div class="note full" data-mc-hint></div></div>';
}
export function bindMotorFields(p,d,body){
 const pane=body.querySelector('[data-pane="motorChain"]');if(!pane)return;
 const get=k=>pane.querySelector('[name="mc'+k+'"]');
 const mode=get('Mode'),column=get('Column'),hint=pane.querySelector('[data-mc-hint]');
 function refresh(){
  const active=!!mode.value;
  pane.querySelector('[data-mc-location]').hidden=!active;
  column.disabled=!active;
  for(const k of ['Km','Uz']){
   const enabled=active&&(k==='Km'||mode.value==='kmUz');
   const group=pane.querySelector('[data-mc-group="'+k+'"]');
   group.hidden=!enabled;
   const ref=get(k+'Ref');ref.disabled=!enabled;
   const item=resolve(k,{ref:ref.value});
   for(const key of ['w','h','d']){
    const el=get(k+key.toUpperCase());el.disabled=!enabled;el.readOnly=!!item;
    if(item)el.value=item[key];
   }
  }
  hint.hidden=!active;
  hint.textContent='Выбранные артикулы входят в проектную спецификацию. Контуры без артикула показаны только на чертеже. Подбор по двигателю и включение в заказ не выполняются.';
 }
 for(const field of [mode,get('KmRef'),get('UzRef')])field.addEventListener('change',refresh);
 body.querySelector('[name="section"]')?.addEventListener('change',e=>{
  column.innerHTML=columns(p,{...d,section:Number(e.target.value)},column.value);
 });
 refresh();
}
export function readMotorFields(d,data){
 if(!Object.hasOwn(data,'mcMode'))return;
 const read=k=>{const ref=data['mc'+k+'Ref'],a=resolve(k,{ref});
  return a?{ref,w:a.w,h:a.h,d:a.d}:{ref:'',w:Number(data['mc'+k+'W']),h:Number(data['mc'+k+'H']),d:Number(data['mc'+k+'D'])};
 };
 if(data.mcMode)d.motorChain={columnId:data.mcColumn,starter:data.mcMode==='kmUz',contactor:read('Km'),softStarter:read('Uz')};
 else delete d.motorChain;
 for(const k of Object.keys(data))if(k.startsWith('mc'))delete data[k];
}
export function motorFormErrors(p,d,amount){
 const m=d.motorChain;if(!m)return [];
 if(amount!==1)return ['Пусковая линия задаётся для одного отходящего аппарата.'];
 const c=['new','newWide'].includes(m.columnId)?{id:m.columnId,role:'feeder',section:d.section,width:m.columnId==='new'?700:1200,devices:[]}
 :p.columns.find(n=>n.id===m.columnId);
 return errors(p,d,c);
}
export function allocateMotorColumn(p,d,newColumn,configureColumn){
 const m=d.motorChain;
 if(!m||!['new','newWide'].includes(m.columnId))return;
 const c=newColumn({...p},'feeder',d.section,m.columnId==='new'?700:1200);
 configureColumn(p,c);
 m.columnId=c.id;
}

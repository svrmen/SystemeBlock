// Independent SVG from the solver's actual assignments, not a second equipment calculator.
// R8: embed the same physical front projection used by the assembly drawing/export.
import {buildFacadeView,renderFacadeFragment} from './facade-view.mjs';
import {thermalText} from './thermal-text.mjs';
import {sheetFacts} from './placement.mjs';
const txt = v => String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
const xml = v => txt(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const arr = x => Array.isArray(x)?x:[];
const n = v => Number.isFinite(v)?v:0;
const sort = (a,b)=>a.localeCompare(b,'ru',{numeric:true});
const categories = {'before':'до автомата','after':'после автомата','hbb-joint':'стык колонн (HBB)','hbb-vbb':'переход HBB–VBB','busduct':'ввод шинопровода','cable':'кабельная клемма','ambient':'воздух'};
function countRef(pts) {
  const sums=new Map();
  for(const p of pts)sums.set(txt(p.sensorRef),1+(sums.get(txt(p.sensorRef))||0));
  return [...sums].sort((a,b)=>sort(a[0],b[0])).map(([ref,qty])=>({ref,qty}));
}
const summaryRef=refs=>refs.map(v=>v.qty+'x '+v.ref).join(' / ');
function groupTitle(p) {
  let name=categories[p.category]||txt(p.category)||'место контроля';
  if(p.deviceLabel||p.deviceId)return txt(p.deviceLabel||p.deviceId)+' · '+name;
  if(p.category==='ambient')return 'Температура и влажность воздуха';
  const l=txt(p.label).split(' · ')[0];
  return (l||name)+(p.jointBand?' · '+(p.jointBand==='upper'?'верх':'низ'):'')+(p.variantKind==='adjacent-joint-tap'?' · доп.':'');
}
// R11 presentation index: physical columns and apparatus are authoritative; receiver assignments
// are attributes of each unique physical group, never separate duplicated apparatus cards.
function physicalStructureColumns(g,pointList,receiverByPhysical,colMap){
 const unique=new Map();for(const p of pointList){const key=txt(p.physicalId||p.physicalPointId||p.physicalKey||p.id);if(!unique.has(key))unique.set(key,{...p,actualReceiver:receiverByPhysical.get(key)||''})}
 const rows=new Map([...colMap].sort((a,b)=>a[1].order-b[1].order||sort(a[0],b[0])).map(([id,c],i)=>[id,{id,index:i+1,label:txt(c.label||'Колонна '+(i+1)),section:c.section??c.sectionId,x:c.x,width:c.width,groups:[]}]));
 const grouped=new Map();
 for(const p of unique.values()){
  const cid=txt(p.columnId)||'без-колонны',id=txt(p.groupId||p.id),key=JSON.stringify([cid,id,txt(p.deviceId),txt(p.category),txt(p.side),p.scenarioOnly===true]);
  if(!rows.has(cid))rows.set(cid,{id:cid,index:rows.size+1,label:txt(p.columnLabel||cid),groups:[]});
  if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(p)
 }
 for(const [key,pts] of grouped){
  const p=pts[0],valid=pts.filter(v=>v.sensorRef&&v.status!=='unresolved'),counts=new Map();
  for(const v of valid)if(v.actualReceiver)counts.set(v.actualReceiver,(counts.get(v.actualReceiver)||0)+1);
  const receivers=[...counts].sort((a,b)=>sort(a[0],b[0])).map(([id,qty])=>({id,qty}));
  rows.get(txt(p.columnId)||'без-колонны').groups.push({id:txt(p.groupId||p.id),key,deviceId:txt(p.deviceId),deviceLabel:txt(p.deviceLabel||p.deviceId),label:groupTitle(p),category:txt(p.category),side:txt(p.side),qty:valid.length,selectedQty:pts.length,refs:countRef(valid),receivers,receiverIds:receivers.map(v=>v.id),pointIds:pts.map(v=>txt(v.id)).sort(sort),scenarioOnly:pts.some(v=>v.scenarioOnly===true),provisional:pts.some(v=>v.status!=='verified'),unresolved:pts.length-valid.length,unassigned:valid.filter(v=>!v.actualReceiver).length});
 }
 const devMap=new Map(arr(g.solids).filter(v=>v.category==='device').map(v=>[txt(v.deviceId||v.id),v]));
 const orderGroup=(a,b)=>(['before','after','cable','busduct'].indexOf(a.category)+4)%4-(['before','after','cable','busduct'].indexOf(b.category)+4)%4||sort(a.label,b.label);
 return [...rows.values()].map(c=>{
  const byDevice=new Map(),otherGroups=[];
  for(const group of c.groups){if(group.deviceId){if(!byDevice.has(group.deviceId))byDevice.set(group.deviceId,[]);byDevice.get(group.deviceId).push(group)}else otherGroups.push(group)}
  const devices=[...byDevice].map(([id,groups])=>{const b=devMap.get(id)||{},p=groups[0];return {id,label:txt(b.deviceLabel||p.deviceLabel||id),frame:txt(b.frame||''),rating:b.rating,x:Number.isFinite(b.x)?b.x:0,y:Number.isFinite(b.y)?b.y:0,orientation:b.orientation,groups:groups.sort(orderGroup)}}).sort((a,b)=>b.y-a.y||a.x-b.x||sort(a.label,b.label)||sort(a.id,b.id));
  otherGroups.sort((a,b)=>sort(a.label,b.label)||sort(a.id,b.id));
  const groups=[...devices.flatMap(d=>d.groups),...otherGroups],qty=groups.reduce((n,g)=>n+g.qty,0);
  return {...c,devices,otherGroups,groups,qty,selectedQty:groups.reduce((n,g)=>n+g.selectedQty,0),receiverIds:[...new Set(groups.flatMap(g=>g.receiverIds))].sort(sort)};
 });
}


export function buildStructure(geometry={},result={},options={}) {
  const g=geometry||{},r=result||{},opt=options||{},summary=r.summary||{};
  const pointList=arr(r.points).filter(p=>p&&p.id!=null),points=new Map(),receiverByPhysical=new Map();
  for(const p of pointList){
    if(!points.has(txt(p.id)))points.set(txt(p.id),p);
    for(const alias of arr(p.aliasIds))if(!points.has(txt(alias)))points.set(txt(alias),p);
  }
  const colMap=new Map(arr(g.columns).filter(c=>c&&c.id!=null).map((c,i)=>[txt(c.id),{...c,order:Number.isFinite(c.x)?c.x:i}]));
  const receivers=[], notices=[], invalidReceiverIds=new Set(), duplicateIds=new Set(), unknownIds=new Set(), receiverIds=new Set();
  for(const rx of arr(r.receivers)) {
    if(!rx||rx.id==null)continue;const rid=txt(rx.id);
    if(receiverIds.has(rid)){invalidReceiverIds.add(rid);continue}receiverIds.add(rid);
    const grouped=new Map(), assigned=[];
    for(const id of arr(rx.pointIds)) {
      const p=points.get(txt(id));
      if(!p||!p.sensorRef||p.status==='unresolved'){unknownIds.add(txt(id));continue}
      const physical=txt(p.physicalId||p.physicalPointId||p.physicalKey||p.id);
      if(receiverByPhysical.has(physical)){duplicateIds.add(physical);continue}
      receiverByPhysical.set(physical,rid);
      assigned.push(p);
      const cid=txt(p.columnId)||'без-колонны';
      if(!grouped.has(cid))grouped.set(cid,[]);
      grouped.get(cid).push(p);
    }
    const columns=[...grouped].sort((a,b)=>(colMap.get(a[0])?.order??Infinity)-(colMap.get(b[0])?.order??Infinity)||sort(a[0],b[0])).map(([id,pts])=>{
      const sites=new Map();
      for(const p of pts) {
        const key=JSON.stringify([txt(p.groupId||p.id),txt(p.deviceId),txt(p.category),txt(p.side),p.scenarioOnly===true]);
        if(!sites.has(key))sites.set(key,[]);
        sites.get(key).push(p);
      }
      const groups=[...sites].map(([key,m])=>({id:key,label:groupTitle(m[0]),category:txt(m[0].category),refs:countRef(m),qty:m.length,pointIds:m.map(p=>txt(p.id)).sort(sort),scenarioOnly:m.some(p=>p.scenarioOnly===true),provisional:m.some(p=>p.status==='provisional')})).sort((a,b)=>sort(a.label,b.label)||sort(a.id,b.id));
      return {id,label:txt(colMap.get(id)?.label||pts[0].columnLabel||id),qty:pts.length,groups,refs:countRef(pts)};
    });
    receivers.push({id:rid,ref:txt(rx.ref||'SM02003'),columnId:txt(rx.columnId),columnLabel:txt(colMap.get(txt(rx.columnId))?.label||rx.columnId||'Место не задано'),qty:assigned.length,pointIds:assigned.map(p=>txt(p.id)).sort(sort),columns,refs:countRef(assigned),coverageStatus:txt(rx.coverageStatus||'provisional')});
  }
  const orphanPoints=new Set(pointList.filter(p=>p.sensorRef&&p.status!=='unresolved'&&!receiverByPhysical.has(txt(p.physicalId||p.physicalPointId||p.physicalKey||p.id))).map(p=>txt(p.physicalId||p.physicalPointId||p.physicalKey||p.id)));
  const unresolved=new Set(pointList.filter(p=>!p.sensorRef||p.status==='unresolved').map(p=>txt(p.physicalId||p.physicalPointId||p.physicalKey||p.id))).size;
  if(orphanPoints.size)notices.push('Подобрано, но не связано с ресивером: '+orphanPoints.size+'.');
  if(unresolved)notices.push('Не подобрано датчиков: '+unresolved+'. Эти точки не показаны подключёнными.');
  if(invalidReceiverIds.size||duplicateIds.size||unknownIds.size)notices.push('Обнаружена несогласованная привязка. Дубли и неизвестные точки не повторяются на схеме.');
  const assigned=receivers.reduce((s,rx)=>s+rx.qty,0);
  let control={kind:'none',name:'Оборудование не выбрано',detail:'Выберите места контроля.'};
  const knownHmi=arr(r.bom).find(b=>['HMISGUSTM10A0','HMISGUIDM128T'].includes(b?.ref)&&b.qty>0);
  if(receivers.length){
    if(summary.architecture==='plc')control={kind:'plc',name:'ПЛК · проектный вариант',detail:'Исполнение и референс не выбраны; требуется подбор.'};
    else if(summary.architectureStatus==='unresolved')control={kind:'unresolved',name:'Интерфейс не подобран',detail:'Нужен подтверждённый вариант ПЛК / панели.'};
    else if(summary.reusedHmi&&opt.existingHmiVerified&&opt.existingHmiRef)control={kind:'hmi',name:'Существующая HMI',detail:txt(opt.existingHmiRef)+' · без дублирования'};
    else if(knownHmi)control={kind:'hmi',name:'Панель оператора HMI',detail:txt(knownHmi.ref)};
    else control={kind:'unresolved',name:'Внешний верхний интерфейс',detail:'Панель не включена; требуется согласование.'};
  }
  if(r.cabinetPlan?.enabled===true){const cab=arr(r.cabinetPlan.cabinets)[0],ref=txt(r.cabinetPlan.reference||cab?.ref);if(ref){const parts=arr(cab?.parts),refs=parts.filter(p=>['plc','hmi'].includes(p.kind)&&p.ref).map(p=>p.ref);control={kind:'plc',name:'Шкаф термомониторинга',detail:[ref,...refs].join(' / ')}}else control={kind:'unresolved',name:'Шкаф термомониторинга не подобран',detail:'Исполнение требует проверки по допустимым пределам.'}}
  if(receivers.length>31)notices.push('Более 31 ресивера: проверить сегментацию RS-485 и допустимое число узлов с контроллером.');
  const facts=sheetFacts(g,r,opt);
  if(facts.variantLabel)notices.push(facts.variantLabel+'. Включено в расчёт.');
  if(r.cabinetPlan?.status==='unresolved')notices.push('Превышена вместимость шкафа. Согласовать деление системы.');
  if(opt.dryContact)notices.push('Сухой контакт по заданию. Уточнить назначение и клеммы выхода.');
  const upper=receivers.length>0&&(opt.integrateSmart===true||opt.upperLevel===true||opt.modbusTcp===true);
  return {selected:n(summary.selected)||pointList.length,assigned,unresolved,orphanPoints:[...orphanPoints],receivers,physicalColumns:physicalStructureColumns(g,pointList,receiverByPhysical,colMap),control,upper,notices};
}
const P={navy:'#142b37',muted:'#607580',line:'#2b4551',border:'#d7e2e6',blue:'#287aab',purple:'#7960a7',teal:'#158273',slate:'#526875',ivory:'#f5f8fa',green:'#167555',panel:'#fff',warn:'#91612c'};
function crop(s,num){const a=[...txt(s)];return a.length>num?a.slice(0,num-1).join('')+'…':a.join('')}
const line=(x1,y1,x2,y2,stroke=P.line,dash='',width=1.8)=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+stroke+'" stroke-width="'+width+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+' stroke-linecap="round"/>';
const path=(d,stroke=P.line,dash='',width=1.8)=>'<path d="'+d+'" stroke="'+stroke+'" stroke-width="'+width+'" fill="none"'+(dash?' stroke-dasharray="'+dash+'"':'')+' stroke-linejoin="round" stroke-linecap="round"/>';
const rect=(x,y,w,h,fill=P.panel,stroke=P.border,r=7)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'"/>';
const label=(x,y,v,size=13,color=P.navy,weight=400,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+xml(v)+'</text>';
const circle=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
const titled=(content,title,attrs='')=>'<g'+(attrs?' '+attrs:'')+'><title>'+xml(title)+'</title>'+content+'</g>';
const cardsHeight=c=>48+c.groups.length*42;

// R10 single-source primitive emission. SVG and editable native views use the same
// layout/data, with only logical card lanes packed horizontally for the stock drawing.
const svgMarkup={line,path,rect,label,circle};
const dashValues=d=>d?String(d).split(/\s+/).map(Number).filter(v=>Number.isFinite(v)&&v>0):undefined;
function mapFacadeEntity(source,k,dx,dy){
 const e={...source,structureRole:'embedded-facade'},X=v=>v*k+dx,Y=v=>v*k+dy,D=v=>v*k;
 for(const n of ['x','x1','x2','cx'])if(Number.isFinite(e[n]))e[n]=X(e[n]);
 for(const n of ['y','y1','y2','cy'])if(Number.isFinite(e[n]))e[n]=Y(e[n]);
 for(const n of ['w','h','width','height','r','lineWidth','textHeight','fontSize','cornerRadius','rx'])if(Number.isFinite(e[n]))e[n]=D(e[n]);
 if(Array.isArray(e.points))e.points=e.points.map(([x,y])=>[X(x),Y(y)]);
 if(Array.isArray(e.dash))e.dash=e.dash.map(D);
 return e;
}
function refsOfGroups(groups){const m=new Map();for(const g of groups)for(const r of g.refs)m.set(r.ref,(m.get(r.ref)||0)+r.qty);return [...m].sort((a,b)=>sort(a[0],b[0])).map(([ref,qty])=>({ref,qty}))}
// R11 physical column layout. Each cabinet column has one card, each selected QF one row,
// with its before/after groups side by side. Actual receiver assignments are links/attributes.
function groupLines(p,full=false){
 const title=(p.scenarioOnly?'Опция - ':'')+(p.category==='before'?'До автомата':p.category==='after'?'После автомата':p.label);
 const refs=p.refs.length?p.refs.map(r=>r.qty+'x '+r.ref):['Не подобрано'];
 const rx=p.receivers.map(v=>v.id+(p.receivers.length>1?' ('+v.qty+')':''));
 const chunks=[];let current='';for(const id of rx){const next=current?current+' / '+id:id;if(next.length>(full?44:23)&&current){chunks.push(current);current=id}else current=next}if(current)chunks.push(current);
 if(!chunks.length)chunks.push(p.qty?'Без привязки ПУ':'-');
 if(p.unassigned)chunks.push('Без ПУ: '+p.unassigned);
 if(p.unresolved)chunks.push('Не подобрано: '+p.unresolved);
 return {title,refs,rx:chunks,h:15+(refs.length+chunks.length)*12+3};
}
function deviceBlock(device){
 const before=device.groups.filter(z=>z.category==='before'),after=device.groups.filter(z=>z.category==='after'),extra=device.groups.filter(z=>!['before','after'].includes(z.category));
 const sideH=Math.max(23,...[before,after].map(gs=>gs.reduce((n,g)=>n+groupLines(g).h,0))),otherH=extra.reduce((n,g)=>n+groupLines(g,true).h,0);
 return {kind:'device',device,before,after,extra,sideH,height:19+sideH+otherH+5};
}
function columnPlan(c,limit){
 const blocks=[...c.devices.map(deviceBlock),...c.otherGroups.map(group=>({kind:'site',group,height:groupLines(group,true).h+4}))],lanes=[];let lane=[],h=0;
 for(const block of blocks){if(lane.length&&h+block.height>limit){lanes.push({blocks:lane,height:h});lane=[];h=0}lane.push(block);h+=block.height}
 if(lane.length||!lanes.length)lanes.push({blocks:lane,height:h});
 const laneW=300,cardW=lanes.length*laneW,cardH=45+Math.max(28,...lanes.map(z=>z.height))+8;
 return {column:c,lanes,laneW,w:cardW,h:cardH};
}
function structureLayout(geometry={},result={},options={},collect=false){
 const g=geometry||{},r=result||{},opt=options||{},d=buildStructure(g,r,opt),stock=opt.stockLayout===true;
 const physical=Number.isFinite(g.width)&&g.width>0&&Number.isFinite(g.height)&&g.height>0&&arr(g.columns).length&&arr(g.solids).length;
 const facade=physical?buildFacadeView(g,r,{...opt,mode:'inside',compact:true}):null;
 const aspect=facade&&facade.width>0&&facade.height>0?facade.width/facade.height:0;
 const plans=d.physicalColumns.map(c=>columnPlan(c,stock?570:660)),gap=12,margin=22,cardsW=plans.reduce((n,p)=>n+p.w,0)+Math.max(0,plans.length-1)*gap;
 const rxCardW=172,rxGap=14,rxW=d.receivers.length*rxCardW+Math.max(0,d.receivers.length-1)*rxGap;
 const wide=Math.ceil(Math.max(850,2*margin+cardsW,2*margin+rxW,(aspect>=1.25?Math.min(1900,facade.width*1.35+66):0)));
 let run=(wide-cardsW)/2;for(const p of plans){p.x=run;run+=p.w+gap}
 const fh=facade&&aspect?Math.floor(Math.min(stock?270:340,(wide-70)/aspect)):0,fw=fh?Math.floor(fh*aspect):0,fx=(wide-fw)/2,fy=71;
 const facadeBottom=facade?fy+fh+27:50,controlY=facadeBottom+10,controlH=r.cabinetPlan?.enabled?56:44;
 const hasControl=!!d.receivers.length||r.cabinetPlan?.enabled===true;
 const busY=controlY+controlH+18,rxY=busY+13,rxH=41,radioStart=rxY+rxH+13,radioStep=12;
 const cardY=hasControl?(d.receivers.length?radioStart+(d.receivers.length-1)*radioStep+22:controlY+controlH+18):controlY+24;
 const cardsH=Math.max(0,...plans.map(p=>p.h)),legendY=cardY+cardsH+15,height=Math.ceil(legendY+76+d.notices.length*18);
 const entities=[],body=[];let meta={role:'structure-head'};
 const layer=()=>meta.role==='structure-rtu'?'STRUCT_RTU':meta.role==='structure-lora'?'STRUCT_LORA':meta.role==='structure-upper'?'STRUCT_UPPER':meta.role==='structure-control'?'STRUCT_CONTROL':meta.role==='structure-point-group'?'STRUCT_POINTS':meta.role==='structure-receiver'?'STRUCT_RECEIVERS':meta.role==='structure-device'?'STRUCT_DEVICES':meta.role==='structure-column'?'STRUCT_COLUMNS':meta.role==='structure-legend'?'STRUCT_LEGEND':'STRUCT_LAYOUT';
 function emit(e,color,stroke,fill,lineWidth,extra={}){if(collect)entities.push({...e,...meta,layer:layer(),color,stroke,fill,lineWidth,...extra})}
 function line(x1,y1,x2,y2,stroke=P.line,dash='',width=.95){if(x1===x2&&y1===y2)return '';emit({type:'line',x1,y1,x2,y2},stroke,stroke,null,width,dash?{dash:dashValues(dash)}:{});return svgMarkup.line(x1,y1,x2,y2,stroke,dash,width)}
 function rect(x,y,w,h,fill=P.panel,stroke=P.border,r=5){emit({type:'rect',x,y,w,h,width:w,height:h,cornerRadius:r},stroke,stroke,fill,.72);return svgMarkup.rect(x,y,w,h,fill,stroke,r)}
 function label(x,y,v,size=13,color=P.navy,weight=400,anchor='start'){
  const t=thermalText(txt(v)),align=anchor==='middle'?'center':anchor==='end'?'right':'left';emit({type:'text',x,y,text:t,textHeight:size*.72,fontSize:size*.72,align,anchor,rotation:0,font:'GOST_A',textWidthFactor:1},color,undefined,null,.12);return svgMarkup.label(x,y,t,size,color,weight,anchor)
 }
 function circle(x,y,r,fill){emit({type:'circle',x,y,cx:x,cy:y,r},fill,fill,fill,.12);return svgMarkup.circle(x,y,r,fill)}
 function renderGroup(sg,x,y,w,full,col){
  const k=groupLines(sg,full),fill=sg.scenarioOnly?'#F5F0FA':sg.unresolved?'#FFF5E5':'#F5FAF8',accent=sg.scenarioOnly?P.purple:sg.unresolved||sg.provisional?P.warn:P.green;
  meta={role:'structure-point-group',columnId:col.id,deviceId:sg.deviceId,groupId:sg.id,category:sg.category,side:sg.side,quantity:sg.qty,selectedQuantity:sg.selectedQty,pointIds:sg.pointIds,receiverIds:sg.receiverIds,receivers:sg.receivers,refs:sg.refs};
  let c=rect(x,y,w,k.h-2,fill,P.border,4)+circle(x+8,y+10,2.4,accent)+label(x+15,y+13,crop(k.title,full?42:19),11.5,P.navy,600);
  let yy=y+25;for(const t of k.refs){c+=label(x+7,yy,t,11.5,P.navy,500);yy+=12}
  for(const t of k.rx){c+=label(x+7,yy,t,10.5,P.teal,500);yy+=12}
  const attrs='data-point-group="true" data-group-id="'+xml(sg.id)+'" data-category="'+xml(sg.category)+'" data-quantity="'+sg.qty+'" data-selected-quantity="'+sg.selectedQty+'" data-point-ids="'+xml(JSON.stringify(sg.pointIds))+'" data-receiver-ids="'+xml(JSON.stringify(sg.receiverIds))+'"';
  return {svg:titled(c,sg.label+' - '+summaryRef(sg.refs)+' - '+sg.receivers.map(v=>v.id+': '+v.qty).join(' / '),attrs),h:k.h}
 }
 meta={role:'structure-page-background'};body.push(rect(.5,.5,wide-1,height-1,P.ivory,P.border,9));
 meta={role:'structure-head'};body.push(label(margin,28,'СХЕМА ТЕРМОМОНИТОРИНГА',17,P.navy,700));body.push(label(wide-margin,27,['Датчиков: '+d.assigned,'ПУ: '+d.receivers.length,sheetFacts(g,r,opt).neutralLabel].filter(Boolean).join(' / '),13,P.navy,600,'end'));body.push(line(margin,38,wide-margin,38,P.border,'',.7));
 if(facade&&fw>0){
  const panelX=fx-11,panelW=fw+22;meta={role:'structure-facade-panel'};
  let view=rect(panelX,46,panelW,facadeBottom-46-2,P.panel,P.border,7)+label(panelX+11,63,'ФАКТИЧЕСКИЙ ВНЕШНИЙ ВИД НКУ',12.5,P.navy,700);
  view+='<svg x="'+fx+'" y="'+fy+'" width="'+fw+'" height="'+fh+'" viewBox="0 0 '+facade.width+' '+facade.height+'" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Вид спереди без дверей">'+renderFacadeFragment(facade)+'</svg>';
  if(collect){const k=Math.min(fw/facade.width,fh/facade.height),dx=fx+(fw-facade.width*k)/2,dy=fy+(fh-facade.height*k)/2;for(const e of facade.entities)entities.push(mapFacadeEntity(e,k,dx,dy))}
  view+=label(panelX+11,facadeBottom-10,'Без дверей - датчики и распределение по ПУ',10.5,P.muted);body.push(titled(view,'Внешний вид реальной компоновки НКУ с отдельным шкафом при наличии комплекта.','data-structure-facade="true"'));
 }
 const logicStart=body.length;
 if(hasControl){
  const plan=r.cabinetPlan,ck=plan?.enabled?'cabinet':d.control.kind,controlName=d.control.name,detail=plan?.enabled?txt(plan.reference||arr(plan.cabinets)[0]?.ref)||'Исполнение не подобрано':d.control.detail,controlRefs=plan?.enabled&&detail!=='Исполнение не подобрано'?arr(plan.cabinets).flatMap(c=>arr(c.parts).filter(p=>['plc','hmi'].includes(p.kind)&&p.ref).map(p=>p.ref)).join(' / '):'';
  const cw=340,cx=wide/2,controlX=cx-cw/2;meta={role:'structure-control',controlKind:d.control.kind,cabinetControl:plan?.enabled===true};
  body.push(titled(rect(controlX,controlY,cw,controlH,P.panel,d.control.kind==='unresolved'?P.warn:P.green,6)+label(cx,controlY+18,crop(controlName,48),14,P.navy,700,'middle')+label(cx,controlY+34,crop(detail,55),11.5,P.slate,400,'middle')+(controlRefs?label(cx,controlY+47,controlRefs,10.5,P.slate,500,'middle'):''),controlName+' - '+detail+(controlRefs?' - '+controlRefs:''),'data-control="'+xml(d.control.kind)+'" data-cabinet-control="'+String(ck==='cabinet')+'"'));
  if(d.upper){const ux=controlX+cw+24,uw=178;meta={role:'structure-upper'};body.push(titled(rect(ux,controlY+3,uw,38,P.panel,P.purple,5)+label(ux+uw/2,controlY+18,'АСУ ТП',13,P.purple,700,'middle')+label(ux+uw/2,controlY+31,'Верхний уровень',10.5,P.muted,400,'middle'),'Запрашиваемый внешний интерфейс.','data-upper-level="true"'));body.push(line(controlX+cw,controlY+22,ux,controlY+22,P.purple,'5 4',1))}
  if(d.receivers.length){
   // One native receiver symbol for each actual receiver; the RTU line is common.
   const start=(wide-rxW)/2,centers=d.receivers.map((_,i)=>start+i*(rxCardW+rxGap)+rxCardW/2);
   meta={role:'structure-rtu'};let trunk=line(cx,controlY+controlH,cx,busY,P.line,'',1.25)+line(Math.min(cx,...centers),busY,Math.max(cx,...centers),busY,P.line,'',1.25)+label(cx+8,busY-4,'RS-485 Modbus RTU',10.5,P.line,700);
   centers.forEach((v,i)=>{meta={role:'structure-rtu',receiverId:d.receivers[i].id};trunk+=circle(v,busY,2.1,P.line)+line(v,busY,v,rxY,P.line,'',1.15)});
   body.push('<g data-bus="rs485-modbus-rtu">'+trunk+'</g>');
   for(let i=0;i<d.receivers.length;i++){
    const rx=d.receivers[i],x=start+i*(rxCardW+rxGap),rc=centers[i];meta={role:'structure-receiver',receiverId:rx.id,quantity:rx.qty};
    body.push(titled(rect(x,rxY,rxCardW,rxH,P.panel,P.blue,6)+label(x+9,rxY+16,rx.id+' - '+rx.ref,12.5,P.navy,700)+label(x+9,rxY+31,rx.qty+' / 96 датч.',10.5,P.blue,600),rx.id+' - '+rx.ref+' - '+rx.qty+' датчиков','data-receiver-id="'+xml(rx.id)+'" data-quantity="'+rx.qty+'"'));
    const targets=plans.filter(p=>p.column.receiverIds.includes(rx.id)).map(p=>{const ids=p.column.receiverIds,index=ids.indexOf(rx.id),port=p.x+p.w/2+(index-(ids.length-1)/2)*10;return {p,port}});
    if(!targets.length)continue;
    const ty=radioStart+i*radioStep,lo=Math.min(rc,...targets.map(t=>t.port)),hi=Math.max(rc,...targets.map(t=>t.port)),tone=P.teal;meta={role:'structure-lora',receiverId:rx.id};
    body.push(line(rc,rxY+rxH,rc,ty,tone,'5 4',1.02));
    if(hi>lo)body.push(line(lo,ty,hi,ty,tone,'5 4',1.02));
    for(const t of targets){meta={role:'structure-lora',receiverId:rx.id,columnId:t.p.column.id};body.push(line(t.port,ty,t.port,cardY,tone,'5 4',1.02))}
   }
  }else{meta={role:'structure-empty'};body.push(label(wide/2,controlY+controlH+14,'Нет подключённых датчиков или ПУ',11.5,P.muted,400,'middle'))}
 }else{meta={role:'structure-empty'};body.push(label(wide/2,controlY+12,'Нет подключённых датчиков',16,P.navy,700,'middle'))}
 for(const p of plans){
  const c=p.column,x=p.x,y=cardY,cm={role:'structure-column',columnId:c.id,quantity:c.qty,selectedQuantity:c.selectedQty,receiverIds:c.receiverIds,physicalIndex:c.index};meta=cm;
  let card=rect(x,y,p.w,p.h,P.panel,P.border,6)+rect(x+.6,y+.6,p.w-1.2,38,'#EEF4F2',P.border,4)
      +label(x+10,y+17,'Колонна '+c.index+(c.section?' - секция '+c.section:''),13.5,P.navy,700)+label(x+p.w-9,y+17,c.qty+' датч.',11.5,P.green,700,'end')
      +label(x+10,y+31,c.receiverIds.length?'ПУ: '+c.receiverIds.join(' / '):'ПУ: -',10.5,P.teal,500);
  if(!c.groups.length)card+=label(x+12,y+62,'Нет выбранных точек',11.5,P.muted);
  for(let i=0;i<p.lanes.length;i++){
   const lane=p.lanes[i],lx=x+i*p.laneW+5,lw=p.laneW-10;let yy=y+43;
   if(i){meta=cm;card+=line(x+i*p.laneW,y+41,x+i*p.laneW,y+p.h-5,P.border,'',.7)}
   for(const block of lane.blocks){
    if(block.kind==='site'){const gr=renderGroup(block.group,lx,yy,lw,true,c);card+=gr.svg;yy+=block.height;continue}
    const dev=block.device,dm={role:'structure-device',columnId:c.id,deviceId:dev.id,quantity:dev.groups.reduce((n,g)=>n+g.qty,0),physicalX:dev.x,physicalY:dev.y};meta=dm;
    let row=rect(lx,yy,lw,block.height-2,P.panel,P.border,5)+label(lx+8,yy+15,crop([dev.label,dev.frame.replace(/^CCB/,'SPC').replace(/^ACB/,'SPA'),dev.rating?dev.rating+' A':''].filter(Boolean).join(' - '),45),12.5,P.navy,700);
    const half=(lw-12)/2;let ly=yy+19,ry=yy+19;
    if(!block.before.length){meta=dm;row+=label(lx+8,ly+13,'До -',10.5,P.muted)}else for(const sg of block.before){const gr=renderGroup(sg,lx+5,ly,half,false,c);row+=gr.svg;ly+=gr.h}
    if(!block.after.length){meta=dm;row+=label(lx+half+13,ry+13,'После -',10.5,P.muted)}else for(const sg of block.after){const gr=renderGroup(sg,lx+half+7,ry,half,false,c);row+=gr.svg;ry+=gr.h}
    let ey=yy+19+block.sideH;for(const sg of block.extra){const gr=renderGroup(sg,lx+5,ey,lw-10,true,c);row+=gr.svg;ey+=gr.h}
    card+=titled(row,dev.label+' - '+dev.groups.map(g=>g.label).join(' / '),'data-physical-device="'+xml(dev.id)+'" data-device-id="'+xml(dev.id)+'"');yy+=block.height
   }
  }
  body.push(titled(card,c.label+' - '+c.qty+' датчиков','data-physical-column="'+xml(c.id)+'" data-column="'+xml(c.id)+'" data-quantity="'+c.qty+'" data-receiver-ids="'+xml(JSON.stringify(c.receiverIds))+'"'));
 }
 meta={role:'structure-legend'};body.push(line(margin,legendY-3,wide-margin,legendY-3,P.border,'',.7));body.push(label(margin,legendY+12,'УСЛОВНЫЕ ОБОЗНАЧЕНИЯ',11,P.muted,700));
 body.push(line(22,legendY+25,59,legendY+25,P.line,'',1.25)+label(67,legendY+29,'RS-485 Modbus RTU',11.5,P.navy));
 body.push(line(233,legendY+25,270,legendY+25,P.teal,'5 4',1.02)+label(278,legendY+29,'LoRa 2,4 ГГц - радиосвязь',11.5,P.navy));
 if(d.upper)body.push(line(495,legendY+25,532,legendY+25,P.purple,'5 4',1.02)+label(540,legendY+29,'Связь с АСУ ТП по заданию',11.5,P.navy));
 body.push(circle(22,legendY+45,2.9,P.warn)+label(33,legendY+49,'Проверить место установки и радиосвязь. Пересечение линий без точки - без соединения.',10.5,P.warn,500));
 d.notices.forEach((s,i)=>body.push(label(22,legendY+66+i*18,crop(s,Math.floor(wide/7.2)),10.5,P.warn,500)));
 const logic=body.splice(logicStart).join('');body.push('<g data-structure-network="true">'+logic+'</g>');
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+wide+'" height="'+height+'" viewBox="0 0 '+wide+' '+height+'" role="img" aria-label="Структурная схема термомониторинга" font-family="Segoe UI, Arial, sans-serif"><title>Структурная схема термомониторинга</title><desc>Фактические привязки расчёта. '+xml(d.assigned+' датчиков; '+d.receivers.length+' ресиверов.')+'</desc>'+body.join('')+'</svg>';
 return {width:wide,height,svg,entities,assigned:d.assigned,receiverCount:d.receivers.length,groupCount:d.physicalColumns.flatMap(z=>z.groups).length,layout:stock?'stock':'screen',laneCount:plans.reduce((n,p)=>n+p.lanes.length,0),physicalColumns:d.physicalColumns,facadeViewport:facade?{x:fx,y:fy,w:fw,h:fh}:null};
}
export function structureSvg(g={},r={},o={}){return structureLayout(g,r,{...o,stockLayout:false},false).svg}
export function buildStructureVector(g={},r={},o={}){return structureLayout(g,r,o,true)}

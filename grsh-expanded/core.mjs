import {ccbConnectionSolids} from './ccb-connections.mjs';
import {ccbInputGroup,ccbGroupPose,ccbGroupRoutes,ccbEdgeLevels} from './ccb-inputs.mjs';
import {faceDepth,COMMON_FACE_DEPTH} from './plastrons.mjs';
import {article,accessoryRows} from './references.mjs';
import {FAMILIES,moduleRule,deviceSize,deviceIssues,selectBus,busLabel,busOptions,mountLabel} from './catalog.mjs';
import {DIN_PLATE_HEIGHT,DIN_PLATE_WIDTH,DIN_RAIL_DEPTH,DIN_RAIL_HEIGHT,DIN_WIDTH,isModular,
 modularDevice,modularReference,modularSpan,polePitch} from './modular.mjs';
export const MOUNTING_MODULES=32;
export const FORMAT='nku-project';
export function rearTerminal(pos,phase,upper){const styled=pos.d.frame.startsWith('ACB')&&pos.d.poles===3&&pos.d.mount==='drawout',exact=styled&&pos.d.frame==='ACB1'&&pos.d.connection==='H',scaled=styled&&pos.d.frame!=='ACB1',sx=scaled?pos.size[0]/288:1,sy=scaled?pos.size[1]/322:1,sz=scaled?pos.size[2]/334.6878425990718:1;return {x:pos.x+(styled?(-86.5+phase*70)*sx:(phase-(pos.d.poles-1)/2)*pos.size[0]/pos.d.poles),y:pos.y+(styled?(upper?37.0035:-112.9965)*sy:(upper?pos.size[1]/2:-pos.size[1]/2)),z:pos.z+(styled?167.343975*sz:pos.size[2]/2),exact};}
export function createProject(){return {format:FORMAT,version:1,name:'Новый проект НКУ',settings:{avr:false,busPositionMode:'auto',scheme:'two-tie',ip:'IP31',form:'2b',poles:3,temperature:40,depth:1000,service:'rear',incoming:'top',outgoing:'bottom',mainPosition:'top',mainCurrent:1600,mainPackage:'auto',ventilated:false,icw:50,order:'center',neutral:true},devices:[],columns:[],next:1,notes:''};}
export const clone=v=>JSON.parse(JSON.stringify(v));
export function nextDeviceName(p,role,section){
 const prefix=role==='feeder'?`QF${section}.`:role==='incoming'?'QFв':'QFс';
 const nums=p.devices.filter(d=>d.name?.startsWith(prefix)).map(d=>Number(d.name.slice(prefix.length))).filter(Number.isFinite);
 return prefix+(Math.max(0,...nums)+1);
}
export function normalizeDeviceNames(p){
 const incoming=new Set(p.devices.filter(d=>d.role==='incoming'&&!d.autoName).map(d=>d.name));
 for(const d of p.devices.filter(d=>d.role==='incoming'&&d.autoName)){
  if(incoming.has(d.name))d.name=nextDeviceName(p,'incoming',d.section);
  incoming.add(d.name);
 }
 for(const d of p.devices){if(d.role!=='feeder')continue;
 if(d.autoName===undefined)d.autoName=/^QF\d+$/.test(d.name);
 if(d.autoName&&!d.name.startsWith(`QF${d.section}.`))d.name=nextDeviceName(p,'feeder',d.section);
 }
}
export function isStandaloneAcb(p,c){const ds=columnDevices(p,c);return c.role==='feeder'&&ds.length===1&&ds[0].frame.startsWith('ACB');}
export function riserX(p,c){const r=c.riser;if(!r)return null;const host=p.columns.find(v=>v.id===r.columnId);if(!host)return null;return r.side==='left'?host.x+100:host.x+host.busLeft+host.width+100;}
export function planRisers(p){
 const group=ccbInputGroup(p);
 if(group&&p.columns.some(c=>c.devices.includes(group.tie.id)&&c.devices.includes(group.first.id))){
  for(const c of p.columns){
   delete c.riser;
   if(c.role!=='incoming')continue;
   c.busLeft=c.busRight=0;
   if(p.settings.order==='edges'){
    const {firstRiser,tieTurn}=ccbEdgeLevels(p,group);
    c.busLeft=c.section===2||firstRiser?200:0;
    c.busRight=c.section===1&&tieTurn?200:0;
   }else{
    const mixed=p.settings.incoming!==p.settings.outgoing;
    if(c.section===1)c.busLeft=!group.small||mixed?200:0;
    else if(mixed){
     const next=p.columns[p.columns.indexOf(c)+1];
     if(next?.role==='feeder'&&next.section===c.section&&next.busLeft===200)c.riser={columnId:next.id,side:'left',shared:true};
     else c.busRight=200;
    }
   }
  }
  normalizeColumns(p);
  return;
 }
 for(const c of p.columns){delete c.riser;if(c.role==='incoming'||c.role==='tie'){c.busLeft=0;c.busRight=0;}}
 for(let i=0;i<p.columns.length;i++){const c=p.columns[i],d=columnDevices(p,c)[0];if(!d||!['incoming','tie'].includes(c.role))continue;
 const needs=c.role==='tie'||(d.supply==='top'?'bottom':'top')!==p.settings.mainPosition;if(!needs)continue;
 if(c.role==='tie'){const input=columnDevices(p,p.columns.find(v=>v.role==='incoming'&&v.section===1)||{devices:[]})[0],level=p.settings.order==='center'&&input?(input.supply==='top'?'bottom':'top'):p.settings.mainPosition,side=level==='bottom'?'left':'right';c[side==='left'?'busLeft':'busRight']=200;c.riser={columnId:c.id,side,shared:false};continue;}
 if(c.role==='incoming'&&p.settings.order==='center'){const side=c.section===1?'left':'right',neighbor=p.columns[i+(c.section===1?-1:1)];if(c.section===2&&neighbor?.role==='feeder'&&neighbor.section===c.section&&neighbor.busLeft===200)c.riser={columnId:neighbor.id,side:'left',shared:true};else{c[side==='left'?'busLeft':'busRight']=200;c.riser={columnId:c.id,side,shared:false};}continue;}
 const targetSection=c.role==='tie'?2:c.section,prev=p.columns[i-1],next=p.columns[i+1];
 if(next&&next.section===targetSection&&next.busLeft===200)c.riser={columnId:next.id,side:'left',shared:true};
 else if(prev&&prev.section===targetSection&&prev.busRight===200&&!prev.cable)c.riser={columnId:prev.id,side:'right',shared:true};
 else{const side=c.role==='incoming'&&c.section===2?'left':'right';c[side==='left'?'busLeft':'busRight']=200;c.riser={columnId:c.id,side,shared:false};}
 }
 normalizeColumns(p);
}
export function newDevice(p,role='feeder',section=1){const nominal=role==='feeder'?250:Number(p.settings.mainCurrent),frame=role==='feeder'?'CCB250':nominal>=4000?'ACB3':nominal>1600?'ACB2':'ACB1',verticalFeeder=role==='feeder'&&p.settings.form==='2b'&&nominal<=250;return {id:'Q'+p.next++,name:nextDeviceName(p,role,section),autoName:true,role,section,frame,kind:'breaker',rating:nominal,tripRating:nominal,trip:role==='feeder'?'TM-D':'SystemeLogic 6.0E',poles:p.settings.poles,mount:role==='feeder'?'fixed':'drawout',orientation:role==='feeder'?(verticalFeeder?'vertical':'horizontal'):'vertical',supply:p.settings.incoming,outlet:p.settings.outgoing,motor:p.settings.avr&&['incoming','tie'].includes(role),controlVoltage:220,mx:false,mn:false,of:p.settings.avr&&['incoming','tie'].includes(role)?2:0,sd:false,sde:false,comm:false,upstream:false,upstreamFrame:'SD',upstreamRating:250,columnId:null,slot:0,lane:0,article:'',icu:50,connection:nominal===6300?'V':'H',customSize:null};}
export function applyDeviceDefaults(p){
 for(const d of p.devices){
  if(isModular(d)){
   const record=modularReference(d);
   if(record)Object.assign(d,modularDevice(record));
   continue;
  }
  if(['CCB400','CCB630'].includes(d.frame)&&d.trip==='TM-D')d.trip='SystemeLogic 2.3';
  if(p.settings.avr&&['incoming','tie'].includes(d.role)){d.motor=true;d.controlVoltage??=220;d.of=Math.max(2,Number(d.of)||0);}
 }
}
export function applyEngineeringSettings(p){
 applyDeviceDefaults(p);
 p.settings.order??='center';
 if(p.settings.busPositionMode!=='manual')p.settings.mainPosition=p.settings.outgoing==='top'?'bottom':'top';
 // Split legacy mixed columns so every outgoing ACB has its own main frame.
 for(const c of [...p.columns]){if(c.role!=='feeder')continue;const ds=columnDevices(p,c);for(const d of ds.filter(d=>d.frame.startsWith('ACB'))){if(c.devices.length>1){c.devices=c.devices.filter(id=>id!==d.id);const own=newColumn(p,'feeder',d.section,d.frame==='ACB3'?1200:700);own.devices=[d.id];d.columnId=own.id;d.slot=12;p.columns.splice(p.columns.indexOf(c)+1,0,own);}}}
 for(const c of p.columns)if(c.role==='feeder'){const acb=isStandaloneAcb(p,c);c.cable=acb?0:p.settings.service==='front'?400:0;if(acb){c.busLeft=0;c.busRight=0;}else if(columnDevices(p,c).length)c.busLeft=200;}
 normalizeDeviceNames(p);planRisers(p);
 normalizeColumns(p);return p;
}
export function setService(p,service){p.settings.service=service;p.settings.depth=service==='rear'?1000:600;applyEngineeringSettings(p);}
export function setMainCurrent(p,current){p.settings.mainCurrent=Number(current);p.settings.mainPackage='auto';}
export function sections(p){return ['two-tie','three-tie'].includes(p.settings.scheme)?[1,2]:[1];}
export function requiredInputs(p,s){return s===1&&['two-one','three-tie'].includes(p.settings.scheme)?2:1;}
export function setForm(p,form){
 if(p.settings.form===form){if(['3b','4b'].includes(form))autoLayout(p);return;}
 p.settings.form=form;
 for(const d of p.devices){if(FAMILIES[d.frame]?.family!=='CCB')continue;
  if(d.role==='incoming')d.orientation='vertical';else if(['3b','4b'].includes(form))d.orientation='horizontal';
  else if(form==='2b'&&d.role==='feeder'&&d.rating<=250&&['CCB100','CCB160','CCB250'].includes(d.frame))d.orientation='vertical';
 }
 if(p.columns.length)autoLayout(p);
}
export function setScheme(p,scheme){
 if(!['one','two-one','two-tie','three-tie'].includes(scheme))throw Error('Неизвестная схема');
 p.settings.scheme=scheme;
 const reserve=p.schemeReserve||[],pool=[...p.devices.filter(d=>d.role!=='feeder'),...reserve],used=new Set();
 const slots=sections(p).flatMap(section=>Array.from({length:requiredInputs(p,section)},()=>({role:'incoming',section})));
 if(sections(p).length===2)slots.push({role:'tie',section:1});
 // First preserve matching sections, then reuse spare incomers for missing slots.
 for(const slot of slots){slot.device=pool.find(d=>!used.has(d.id)&&d.role===slot.role&&d.section===slot.section);if(slot.device)used.add(slot.device.id);}
 for(const slot of slots){if(!slot.device){slot.device=pool.find(d=>!used.has(d.id)&&d.role===slot.role)||newDevice(p,slot.role,slot.section);used.add(slot.device.id);}slot.device.section=slot.section;}
 p.schemeReserve=pool.filter(d=>!used.has(d.id)).map(d=>({...d,columnId:null}));
 p.devices=[...p.devices.filter(d=>d.role==='feeder'),...slots.map(s=>s.device)];
 for(const d of p.devices.filter(d=>d.role==='feeder')){
  if(sections(p).length===1&&d.section===2){d.previousSection=2;d.section=1;}
  else if(sections(p).length===2&&d.previousSection===2){d.section=2;delete d.previousSection;}
 }
 const active=new Map(p.devices.map(d=>[d.id,d]));
 for(const c of p.columns){c.devices=c.devices.filter(id=>active.has(id));if(c.devices.length)c.section=active.get(c.devices[0]).section;}
 p.columns=p.columns.filter(c=>c.role==='feeder'||c.devices.length);
 for(const d of p.devices)if(!p.columns.some(c=>c.id===d.columnId&&c.devices.includes(d.id)))d.columnId=null;
 return applyEngineeringSettings(p);
}
export function mainBus(p){return selectBus(p.settings.mainCurrent,p.settings,'main',p.settings.mainPackage);}
export function columnWidth(c){return c.busLeft+c.width+c.busRight+c.cable;}
export function normalizeColumns(p){let x=0;for(const c of p.columns){c.x=x;x+=columnWidth(c);}return x;}
export function newColumn(p,role='feeder',section=1,width=700){return {id:'C'+p.next++,role,section,width,busLeft:role==='feeder'?200:0,busRight:role==='tie'?200:0,cable:role==='feeder'&&p.settings.service==='front'?400:0,devices:[],x:0,manualCurrent:null};}
export function columnLabel(p,c){if(c.role==='incoming')return `Ввод ${p.columns.filter(x=>x.role==='incoming').indexOf(c)+1}`;if(c.role==='tie')return 'Секционная колонна';const n=p.columns.filter(x=>x.role==='feeder'&&x.section===c.section).indexOf(c)+1;return `Секция ${c.section} · отходящая ${n}`;}
export function columnDevices(p,c){return c.devices.map(id=>p.devices.find(d=>d.id===id)).filter(Boolean);}
export function columnDemand(p,c){const total=columnDevices(p,c).reduce((s,d)=>s+Number(d.rating),0);return c.role==='feeder'&&!isStandaloneAcb(p,c)?Math.min(total,Number(p.settings.mainCurrent),2500):c.manualCurrent??total;}
export function verticalBus(p,c){return selectBus(columnDemand(p,c),p.settings,'vertical');}
function rowKey(p,d){
 if(isModular(d))return 'DIN';
 const r=moduleRule(d,p.settings.form);
 return [p.settings.form==='2b'&&r.capacity>1?'SB250':d.frame,d.poles,d.orientation,d.mount,r.m].join(':');
}
function pack(p,devices){
 const rows=[],spaced=p.settings.form==='2b'&&devices.some(d=>moduleRule(d,p.settings.form).capacity>1);
 for(const d of devices){
  const rule=moduleRule(d,p.settings.form),key=rowKey(p,d),din=isModular(d);
  const span=din?modularSpan(d):0;
  let row=rows.find(r=>r.key===key&&(din?r.span+span<=DIN_WIDTH:r.devices.length<rule.capacity));
  if(!row){row={key,din,devices:[],m:rule.m,span:0};rows.push(row);}
  row.devices.push(d);
  row.span+=span;
 }
 rows.sort((a,b)=>Number(a.din)-Number(b.din));
 let position=0;
 rows.forEach((r,i)=>{
  if(spaced&&!r.din&&!rows[i-1]?.din)position++;
  r.slot=position;
  position+=r.m;
 });
 if(spaced&&rows.length&&!rows.at(-1).din)position++;
 return {rows,position,spaced};
}
export function placeRows(p,c){
 const {rows}=pack(p,columnDevices(p,c));
 for(const row of rows)row.devices.forEach((d,lane)=>Object.assign(d,{slot:row.slot,lane,columnId:c.id}));
}
export function fits(p,c,d){
 const others=columnDevices(p,c).filter(x=>x.id!==d.id);
 if(c.role!==d.role)return false;
 if((d.role!=='feeder'||FAMILIES[d.frame].family==='ACB'||others.some(x=>x.frame.startsWith('ACB')))&&others.length)return false;
 if(c.section!==d.section&&d.role!=='tie')return false;
 const all=[...others,d],{position,spaced}=pack(p,all);
 return position<=MOUNTING_MODULES&&(!spaced||all.filter(x=>!isModular(x)).length<=16);
}

function arrangeIncomerColumns(p) {
 const by=(role,section)=>p.columns.filter(c=>c.role===role&&(section===undefined||section===c.section));
 const first=by('incoming',1),second=by('incoming',2),ties=by('tie');
 const left=by('feeder',1),right=by('feeder',2);
 const known=new Set([...first,...second,...ties,...left,...right]);
 const remaining=p.columns.filter(c=>!known.has(c));
 p.columns=p.settings.order==='edges'?[...first,...left,...ties,...right,...second,...remaining]:[...left,...first,...ties,...second,...right,...remaining];
 if(p.settings.order==='edges'&&ccbInputGroup(p))p.settings.compactEdgeOrderRevision=1;
}

export function setIncomerOrder(p,order) {
 if(!['center','edges'].includes(order))throw Error('Неизвестное расположение вводных аппаратов');
 if(p.settings.order===order)return p;
 p.settings.order=order;
 arrangeIncomerColumns(p);
 return applyEngineeringSettings(p);
}

export function autoLayout(p){
 for(const d of p.devices)if(d.role==='incoming'&&d.frame.startsWith('CCB'))d.orientation='vertical';
 const compact=ccbInputGroup(p);
 p.settings.mountingLayoutRevision=4;
 if(['3b','4b'].includes(p.settings.form)){for(const d of p.devices)if(FAMILIES[d.frame]?.family==='CCB')d.orientation=d.role==='incoming'?'vertical':'horizontal';p.settings.individualDoorLayoutRevision=1;}
 if(compact)compact.tie.orientation='vertical';
 applyEngineeringSettings(p);
 const by=(role,s)=>p.devices.filter(d=>d.role===role&&(s===undefined||d.section===s));p.columns=[];p.devices.forEach(d=>d.columnId=null);
 const inputs=s=>by('incoming',s).map(d=>{const c=newColumn(p,'incoming',s,d.frame==='ACB3'?1200:700);const load=d.supply==='top'?'bottom':'top';if(load!==p.settings.mainPosition)c.busRight=200;c.devices=[d.id];placeRows(p,c);d.slot=12;return c});
 const feeders=s=>{const cs=[];for(const d of by('feeder',s)){let c=cs.find(candidate=>fits(p,candidate,d));if(!c){c=newColumn(p,'feeder',s,d.frame==='ACB3'?1200:700);cs.push(c)}c.devices.push(d.id);placeRows(p,c);if(d.frame.startsWith('ACB'))d.slot=12;}return cs};
 const a=inputs(1),b=sections(p).length===2?inputs(2):[],f1=feeders(1),f2=sections(p).length===2?feeders(2):[];
 const ties=!compact&&sections(p).length===2?by('tie').map(d=>{const c=newColumn(p,'tie',1,d.frame==='ACB3'?1200:700);c.devices=[d.id];placeRows(p,c);d.slot=12;return c}):[];
 if(compact){a[0].devices.push(compact.tie.id);compact.tie.columnId=a[0].id;compact.tie.slot=6;}
 p.columns=[...f1,...a,...ties,...b,...f2];
 arrangeIncomerColumns(p);
 return applyEngineeringSettings(p);
}
export function removeDevice(p,id){p.devices=p.devices.filter(d=>d.id!==id);p.columns.forEach(c=>c.devices=c.devices.filter(x=>x!==id));}
export function removeColumn(p,id){const c=p.columns.find(c=>c.id===id);if(!c)return p;for(const deviceId of c.devices){const d=p.devices.find(d=>d.id===deviceId);if(d)d.columnId=null;}p.columns=p.columns.filter(c=>c.id!==id);return autoLayout(p);}
export function moveDevice(p,id,columnId,slot){
 const d=p.devices.find(d=>d.id===id),c=p.columns.find(c=>c.id===columnId);
 if(!d||!c)throw Error('Аппарат или колонна отсутствует');
 if(!fits(p,c,d))throw Error('Колонна не подходит по назначению, секции или заполнению');
 const rule=moduleRule(d,p.settings.form),compact=p.settings.form==='2b'&&rule.capacity>1,din=isModular(d);
 const s=Math.max(compact?1:0,Math.round(slot));
 if(!Number.isFinite(s)||s+rule.m>MOUNTING_MODULES-(compact?1:0))throw Error('Аппарат выходит за монтажную зону');
 const others=columnDevices(p,c).filter(x=>x.id!==id);
 if(compact&&others.some(x=>!isModular(x)&&x.slot!==s&&s<x.slot+moduleRule(x,p.settings.form).m+1&&s+rule.m+1>x.slot))
  throw Error('Для подключения оставьте между рядами минимум 1М');
 const overlaps=others.filter(x=>s<x.slot+moduleRule(x,p.settings.form).m&&s+rule.m>x.slot);
 if(overlaps.some(x=>x.slot!==s||rowKey(p,x)!==rowKey(p,d)))throw Error('Занятое место: выберите свободный ряд');
 if(din){
  if(modularSpan(d)+overlaps.reduce((sum,x)=>sum+modularSpan(x),0)>DIN_WIDTH)throw Error('На DIN-рейке недостаточно места');
 }else if(overlaps.length>=rule.capacity)throw Error('Занятое место: выберите свободный ряд');
 const occupied=new Set(overlaps.map(x=>x.lane));let lane=0;
 while(occupied.has(lane))lane++;
 p.columns.forEach(x=>x.devices=x.devices.filter(v=>v!==id));
 c.devices.push(id);
 Object.assign(d,{columnId:c.id,slot:s,lane});
}
export function placements(p){
 const result=[];
 for(const c of p.columns){
  const ds=columnDevices(p,c),rows=new Map();
  for(const d of ds){
   if(!rows.has(d.slot))rows.set(d.slot,[]);
   rows.get(d.slot).push(d);
  }
  for(const row of rows.values()){
   row.sort((a,b)=>a.lane-b.lane);
   const din=isModular(row[0]),center=c.x+c.busLeft+c.width/2;
   const rear=din?COMMON_FACE_DEPTH+Math.max(...row.map(d=>deviceSize(d)[2])):0;
   let railX=center-DIN_WIDTH/2;
   for(const [index,d] of row.entries()){
    const rule=moduleRule(d,p.settings.form),size=deviceSize(d);
    const y=1900-d.slot*50-rule.m*25,slotHeight=rule.m*50;
    if(din){
     const span=modularSpan(d);
     result.push({d,c,size,x:railX+span/2,y,z:rear-size[2]/2,slotHeight,rule});
     railX+=span;
     continue;
    }
    const x=rule.capacity>1?c.x+c.busLeft+100+size[0]/2+d.lane*size[0]:c.x+c.busLeft+c.width*(index+.5)/row.length;
    const z=p.settings.form==='2b'?COMMON_FACE_DEPTH-faceDepth({z:0,frame:d.frame,poles:d.poles,dep:size[2]}):180;
    result.push({d,c,size,x,y,z,slotHeight,rule,...ccbGroupPose(p,d,c)});
   }
  }
 }
 return result;
}
// Shared solid records: millimetres, X width, Y height, Z depth. No screen exaggeration of copper.
export function buildGeometry(p){
 normalizeColumns(p);const solids=[],routes=[],bus=mainBus(p),n=p.settings.neutral?4:3,D=p.settings.depth;
 const box=(category,id,x,y,z,w,h,dep,extra={})=>{if([x,y,z,w,h,dep].every(Number.isFinite)&&w>0&&h>0&&dep>0)solids.push({category,id,x,y,z,w,h,dep,...extra})};
for(const c of p.columns){let xx=c.x;for(const [w,type]of [[c.busLeft,'bus'],[c.width,'main'],[c.busRight,'bus'],[c.cable,'cable']]){if(!w)continue;for(const x of [xx+15,xx+w-15])for(const z of (D===1000?[15,585,985]:[15,585]))box('frame',c.id,x,1100,z,30,2200,30);for(const y of [100,2110,2190]){for(const z of (D===1000?[15,585,985]:[15,585]))box('frame',c.id,xx+w/2,y,z,w,25,30);for(const x of [xx+15,xx+w-15])box('frame',c.id,x,y,D/2,30,25,D)}box('plinth',c.id,xx+w/2,50,D/2,w,100,D);box('roof',c.id,xx+w/2,2198,D/2,w-4,4,D-4,{part:type});box('vent',c.id,xx+w/2,62.5,0,w-8,125,3,{part:type});if(['3b','4b'].includes(p.settings.form)&&type==='main'){
 const blocks=placements(p).filter(q=>q.c.id===c.id).sort((a,b)=>a.y-b.y);let bottom=125;
 for(const q of blocks){
  const peers=blocks.filter(v=>v.y===q.y),index=peers.indexOf(q),din=isModular(q.d);
  if(din&&index>0)continue;
  const dw=din?w-8:(w-8)/peers.length,dx=din?xx+w/2:xx+4+dw*(index+.5);
  const low=Math.max(125,q.y-q.slotHeight/2),high=Math.min(2115,q.y+q.slotHeight/2);
  if(low>bottom)box('door',c.id,xx+w/2,(bottom+low)/2,0,w-8,low-bottom-2,3,{part:type,blank:true,individual:true});
  const devices=din?{deviceIds:peers.map(v=>v.d.id),modular:true}:{deviceId:q.d.id};
  box('door',c.id,dx,(low+high)/2,0,dw-2,high-low-2,3,{part:type,...devices,individual:true});bottom=high;
 }
 if(bottom<2115)box('door',c.id,xx+w/2,(bottom+2115)/2,0,w-8,2115-bottom-2,3,{part:type,blank:true,individual:true});
 }else box('door',c.id,xx+w/2,1120,0,w-8,1990,3,{part:type});box('back',c.id,xx+w/2,1120,D,w-8,1990,3);xx+=w}}
 const plateRows=new Set(),mountPoses=placements(p);
 for(const pos of mountPoses){
  const {d,c,x,y,z,size,slotHeight,rule}=pos,key=c.id+':'+y;
  const rear=z+(d.frame==='CCB250'&&d.poles===3?124.85:size[2])/2;
  if(isModular(d)){
   const center=c.x+c.busLeft+c.width/2;
   if(!plateRows.has(key)){
    plateRows.add(key);
    box('plate',c.id,center,y,rear+DIN_RAIL_DEPTH+1.5,DIN_PLATE_WIDTH,DIN_PLATE_HEIGHT,3,{modular:true});
    box('dinRail',c.id,center,y,rear+DIN_RAIL_DEPTH/2,DIN_WIDTH,DIN_RAIL_HEIGHT,DIN_RAIL_DEPTH);
   }
   box('device',d.id,x,y,z,...size,{frame:d.frame,poles:d.poles,orientation:'vertical',mount:d.mount,modular:true});
   continue;
  }
  const plateZ=Math.max(...mountPoses.filter(q=>q.c.id===c.id&&q.y===y).map(q=>q.z+(q.d.frame==='CCB250'&&q.d.poles===3?124.85:q.size[2])/2))+1.5;
  if(!plateRows.has(key)){plateRows.add(key);if(rule.capacity>1){const center=c.x+c.busLeft+c.width/2;box('plate',d.id,center,y,plateZ,c.width-70,size[1]+30,3);for(const side of [-1,1])box('plate',d.id,center+side*(c.width/2-70),y,plateZ,70,size[1]+160,3);}else box('plate',d.id,c.x+c.busLeft+c.width/2,y,plateZ,c.width-70,slotHeight-8,3);}if(plateZ-1.5-rear>.01)for(const side of [-1,1])box('plate',d.id,x+side*size[0]*.3,y,(rear+plateZ-1.5)/2,12,size[1]*.6,plateZ-1.5-rear,{mountSpacer:true});box('device',d.id,x,y,z,...size,{frame:d.frame,poles:d.poles,orientation:d.orientation,mount:d.mount});if(d.upstream)box('upstream',d.id,x,y+size[1]/2+75,z,150,100,100);
 }
 // Cable route envelopes are illustrative; electrical cable sizing is separate.
 for(const pos of mountPoses){const {d,c,x,y,size}=pos,top=d.role==='incoming'?d.supply==='top':d.outlet==='top';if(d.role==='tie')continue;
 const din=isModular(d),pitch=din?polePitch(d):28,lead=din?8:18;
 const end=top?2250:80,terminal=(din||d.role==='incoming'||d.frame.startsWith('ACB'))?y+(top?size[1]/2:-size[1]/2):y;
 for(let phase=0;phase<d.poles;phase++){const xx=x+(phase-(d.poles-1)/2)*pitch;
 if(d.frame.startsWith('ACB')){const pad=rearTerminal(pos,phase,top);box('cable',d.id,pad.x,(pad.y+end)/2,pad.z,18,Math.abs(end-pad.y),18,{columnId:c.id,terminalBound:true,terminalVerified:pad.exact});}else if(d.role==='incoming')box('cable',d.id,x+(phase-(d.poles-1)/2)*size[0]/d.poles,(terminal+end)/2,pos.z,18,Math.abs(end-terminal),18,{columnId:c.id,terminalBound:true});
 else if(din){const exitX=p.settings.service==='front'?c.x+columnWidth(c)-180+xx-x:xx,zz=(p.settings.service==='rear'?800:200)+(pos.z-180);
  if(exitX!==xx)box('cable',d.id,(xx+exitX)/2,terminal,zz,Math.abs(exitX-xx),lead,lead,{columnId:c.id});
  box('cable',d.id,exitX,(terminal+end)/2,zz,lead,Math.abs(end-terminal),lead,{columnId:c.id});
 }
 else{const exitX=p.settings.service==='front'?c.x+columnWidth(c)-180:x,zz=(p.settings.service==='rear'?800:200)+(pos.z-180);
 box('cable',d.id,(x+exitX)/2,y,zz,Math.max(18,Math.abs(exitX-x)),18,18,{columnId:c.id});box('cable',d.id,exitX+(phase-(d.poles-1)/2)*28,(y+end)/2,zz,18,Math.abs(end-y),18,{columnId:c.id});}}
 }
 if(p.settings.avr){const group=ccbInputGroup(p),c=group?p.columns.find(c=>c.devices.includes(group.second.id)):p.columns.find(c=>c.role==='tie');if(c){const avrStart=solids.length,x=c.x+c.busLeft+c.width/2;box('avrDisplay',c.id,x,1660,-12,240,150,18,{doorMounted:true});for(let i=0;i<8;i++)box(i%3===0?'avrRed':i%3===1?'avrGreen':'avrSwitch',c.id,x-175+i*50,1830,-12,24,24,18,{doorMounted:true});for(let row=0;row<3;row++){box('plate',c.id,x,1580+row*150,340,c.width-90,120,3);box('avrRail',c.id,x,1580+row*150,290,c.width-130,25,15);for(let i=0;i<(row===0?4:12);i++)box('avrControl',c.id,x-220+i*(row===0?105:36),1580+row*150,260,row===0?85:28,90,45);}if(group){const parts=solids.slice(avrStart);if(p.settings.incoming==='top')for(const solid of parts)solid.y=2200-solid.y;if(!group.small){const tie=placements(p).find(q=>q.d.id===group.tie.id),rails=parts.filter(s=>s.category==='avrRail'),center=rails.reduce((sum,s)=>sum+s.y,0)/rails.length;for(const solid of parts)solid.y+=tie.y-center;}}}}
const addPath=(id,points,b,type='main',extra={})=>{if(!b)return;routes.push({id,points,b,type,...extra});const ccb=type==='connection'?ccbConnectionSolids(id,points,b,placements(p),extra.poles||n):null;if(ccb){for(const solid of ccb)box('copper',id,solid.x,solid.y,solid.z,solid.w,solid.h,solid.dep,{...extra,phase:solid.phase,terminalBound:solid.terminalBound,routeType:type,review:true});return;}for(let phase=0;phase<(extra.poles||n);phase++)for(let row=0;row<b.rows;row++)for(let strip=0;strip<b.count;strip++){const z=Math.max(COMMON_FACE_DEPTH+20,90+phase*125+strip*10);const apparatus=type==='connection'?placements(p).find(q=>id.endsWith('-'+q.d.id)&&q.d.frame.startsWith('ACB')):null;const pitch=apparatus?Math.max(b.width+20,apparatus.size[0]/(extra.poles||n)):0;const shift=apparatus?rearTerminal(apparatus,phase,true).x-apparatus.x:0;let lineSkip=-1;const exact=apparatus&&apparatus.d.frame==='ACB1'&&apparatus.d.poles===3&&apparatus.d.mount==='drawout'&&apparatus.d.connection==='H';if(apparatus){const terminalIndex=points.findIndex(q=>Math.abs(q[0]-apparatus.x)<.01&&Math.abs(q[1]-apparatus.y)<apparatus.size[1]);const ti=terminalIndex===0?0:points.length-1,upper=points[ti][1]>apparatus.y,pad=rearTerminal(apparatus,phase,upper),cx=pad.x,cy=pad.y,cz=pad.z;const neighbor=points[ti===0?1:points.length-2];const endY=neighbor[1];box('copper',id,cx,(cy+endY)/2,cz,44,Math.abs(endY-cy),5,{phase:'L'+(phase+1),package:b.id,routeType:type,area:b.area,source:b.source,...extra,terminalBound:true});const depthLength=Math.abs(z-cz);if(depthLength)box('copper',id,cx,endY,(z+cz)/2,44,5,depthLength,{phase:'L'+(phase+1),package:b.id,routeType:type,area:b.area,source:b.source,...extra,terminalBound:true});lineSkip=ti===0?1:points.length-1;}const point=q=>apparatus&&Math.abs(q[0]-apparatus.x)<.01?[q[0]+shift,q[1]]:q;for(let j=1;j<points.length;j++){if(j===lineSkip)continue;const a=point(points[j-1]),v=point(points[j]),dx=Math.abs(v[0]-a[0]),dy=Math.abs(v[1]-a[1]);if(dx===0&&dy===0)continue;box('copper',id,(a[0]+v[0])/2,(a[1]+v[1])/2+row*150,z,dx||b.width,dy||b.width,b.thickness,{phase:phase===3?'N':'L'+(phase+1),package:b.id,routeType:type,area:b.area,source:b.source,...extra})}}};
 const compactRoutes=ccbGroupRoutes(p,placements(p));if(bus&&compactRoutes.length){for(const r of compactRoutes)addPath(r.id,r.points,r.device?selectBus(r.device.rating,p.settings):bus,r.type,{section:r.section,poles:r.device?.poles||n,review:true});for(const c of p.columns)if(c.role==='feeder'&&c.busLeft){const vb=verticalBus(p,c);addPath('VBB-'+c.id,[[c.x+100,175],[c.x+100,2025]],vb,'vertical',{section:c.section});}}
 if(bus&&!compactRoutes.length){const top=p.settings.mainPosition==='top',by=top?(bus.rows===2?1875:2025):175;const tie=p.columns.find(c=>c.role==='tie');const poses=placements(p);
 const sectionLevel=s=>{const input=poses.find(q=>q.d.role==='incoming'&&q.d.section===s);return p.settings.order==='center'&&input?(input.d.supply==='top'?175:2025):by;};
 for(const section of sections(p)){const anchors=[];for(const q of poses){const {d,c,x}=q;if(d.role==='tie'){anchors.push((section===1)===(c.riser?.side==='left')?riserX(p,c):x);}else if(d.section===section){if(d.role==='incoming')anchors.push(riserX(p,c)??x);else anchors.push(isStandaloneAcb(p,c)?x:c.x+100);}}
 const xs=anchors.filter(Number.isFinite);if(xs.length){let points=[[Math.min(...xs),by],[Math.max(...xs),by]];const level=sectionLevel(section),input=poses.find(q=>q.d.role==='incoming'&&q.d.section===section);if(level!==by&&input&&p.settings.order==='center'){const rx=riserX(p,input.c);if(Number.isFinite(rx))points=section===1?[[Math.min(...xs),by],[rx,by],[rx,level],[Math.max(...xs),level]]:[[Math.min(...xs),level],[rx,level],[rx,by],[Math.max(...xs),by]];}addPath('HBB-'+section,points,bus,'main',{section});}}
  for(const c of p.columns){const ps=placements(p).filter(x=>x.c.id===c.id);if(c.role==='feeder'&&c.busLeft&&ps.length){const selected=verticalBus(p,c),fallback=busOptions(p.settings,'vertical').sort((a,b)=>b.rating-a.rating)[0],vb=selected||(fallback?{...fallback,required:columnDemand(p,c),adequate:false}:null);addPath('VBB-'+c.id,[[c.x+100,175],[c.x+100,2025]],vb,'vertical',{section:c.section,review:!selected,source:vb?.source+(!selected?' · СЕЧЕНИЕ НЕ ПОДТВЕРЖДЕНО: показан максимальный пакет B5':'')});}
   for(const pos of ps){const {d,x,y,size}=pos;
 if(d.role==='incoming'){const lower=d.supply==='top',terminal=y+(lower?-size[1]/2:size[1]/2),xx=riserX(p,c),turn=lower?175:2025;
 const points=p.settings.order==='center'?[[x,terminal],[x,sectionLevel(d.section)]]:xx===null?[[x,terminal],[x,by]]:[[x,terminal],[x,turn],[xx,turn],[xx,by]];
 addPath('INPUT-'+d.id,points,selectBus(d.rating,p.settings),'connection',{section:d.section,poles:d.poles,review:true,riser:c.riser});}
 if(d.role==='tie'){const inputTerminal=y+(top?size[1]/2:-size[1]/2),outputTerminal=y+(top?-size[1]/2:size[1]/2),turn=top?175:2025,endX=riserX(p,c);
 const level1=sectionLevel(1),level2=sectionLevel(2);
 addPath('TIE-IN-'+d.id,c.riser?.side==='left'?[[endX,level1],[endX,2025],[x,2025],[x,y+size[1]/2]]:[[x,level1],[x,y+size[1]/2]],bus,'connection',{section:1,poles:d.poles,review:true,riser:c.riser});
 addPath('TIE-OUT-'+d.id,c.riser?.side==='right'?[[x,y-size[1]/2],[x,175],[endX,175],[endX,level2]]:[[x,y-size[1]/2],[x,level2]],bus,'connection',{section:2,poles:d.poles,review:true,riser:c.riser});}
 if(d.role==='feeder'&&d.frame.startsWith('ACB')){const terminal=y+(d.outlet==='top'?-size[1]/2:size[1]/2);addPath('FEEDER-'+d.id,[[x,by],[x,terminal]],selectBus(d.rating,p.settings),'connection',{section:d.section,poles:d.poles,review:true});}
   }
  }
 }
 for(const b of solids)if(b.category!=='plinth')b.y+=100;for(const r of routes)r.points=r.points.map(([x,y])=>[x,y+100]);return {solids,routes,width:normalizeColumns(p),height:2300,frameHeight:2200,plinthHeight:100,depth:D};
}
export function issues(p){const a=[];for(const s of sections(p)){const n=p.devices.filter(d=>d.role==='incoming'&&d.section===s).length;if(n!==requiredInputs(p,s))a.push(`Секция ${s}: нужно ${requiredInputs(p,s)} вводных аппарата, добавлено ${n}`)}if(sections(p).length===2&&p.devices.filter(d=>d.role==='tie').length!==1)a.push('Добавьте один секционный аппарат');const bus=mainBus(p);if(!bus||!bus.adequate)a.push('Пакет главных шин не обеспечивает заданный ток при выбранной температуре/IP');for(const d of p.devices){a.push(...deviceIssues(d).map(s=>d.name+': '+s));if(!d.columnId)a.push(d.name+': не размещён');if(d.upstream)a.push(d.name+': монтаж выключателя-разъединителя и разделение требуют проверки');}for(const c of p.columns){if(c.role==='feeder'&&!isStandaloneAcb(p,c)&&!verticalBus(p,c))a.push(c.id+': ток превышает таблицу вертикальных шин');if(columnDevices(p,c).some(d=>d.slot+moduleRule(d,p.settings.form).m>MOUNTING_MODULES))a.push(c.id+': превышена монтажная высота')}
 if(p.settings.mainPosition==='bottom')a.push('Нижние главные шины: нужны дополнительные перегородки 2b; проверить нагрев аппаратов выше шин (B-8)');a.push('Стойкость при КЗ и комплект шинодержателей проверяются отдельно от токового подбора');a.push('Маршруты подключения к выводам аппаратов требуют монтажной привязки; отходящие перемычки и PE ещё не рассчитаны');return a;}
function equipmentRows(p) {
 const rows=[];
 for (const d of p.devices) {
  const resolved=article(d);
  const trip=d.kind==='switch'?'выключатель-разъединитель':d.trip+' / '+(d.tripRating??d.rating)+' A';
  const name=isModular(d)&&resolved?`${resolved.label}, ${d.poles}P ${resolved.curve}${d.rating}, Icn ${resolved.icn} кА`:`${d.frame}, ${d.rating} A, ${d.poles}P, ${trip}`;
  const ref=resolved?.code||d.article;
  const mount=isModular(d)?'DIN-рейка':mountLabel[d.mount]||d.mount;
  const configuration=[d.frame,d.kind,d.rating,d.poles,d.mount,d.icu,d.trip,d.tripRating,d.connection];
  rows.push({
   ref:ref||'Уточнить',name,summaryName:`${name} · ${mount}`,qty:1,unit:'шт',position:d.name,
   key:JSON.stringify(['device',ref||'',configuration]),
   source:resolved?resolved.source+' · '+resolved.included:'Нет точной строки каталога для этого сочетания',
  });
  const addAccessory=(ref,label,qty,unit,source)=>{
   const key=ref&&ref!=='Уточнить'?['article',ref,unit]:['unknown',label,d.frame,d.poles,d.mount,unit];
   rows.push({ref:ref||'Уточнить',name:label,summaryName:label,qty,unit,source,position:d.name,key:JSON.stringify(key)});
  };
  for (const part of accessoryRows(d)) addAccessory(part.ref,part.name.slice(d.name.length+3),part.qty,part.unit,part.source);
  if (d.upstream) addAccessory('',`${d.upstreamFrame}, ${d.upstreamRating} А перед автоматом`,1,'шт','Отдельный выключатель-разъединитель');
  if (d.comm&&FAMILIES[d.frame].family==='CCB') {
   addAccessory('SPC-CM-01-06','IFM, ULP → Modbus',1,'шт','CCB 2026, PDF 20–23');
   addAccessory('SPC-BSCM','BSCM',1,'шт','Занимает места OF/SDE: проверить конфликт');
   addAccessory('SPC-CCBCORD-1.3','CCB cord 1,3 м',1,'шт','Длину проверить');
   addAccessory('','источник 24 В DC, ULP-терминатор',1,'компл','Источник может быть общим; SPC-TERMOD упаковка 10 шт.');
  }
 }
 return rows;
}

function summaryEquipment(p) {
 const groups=new Map();
 for (const item of equipmentRows(p)) {
  if (!groups.has(item.key)) groups.set(item.key,{ref:item.ref,names:new Set(),qty:0,unit:item.unit,sources:new Set(),positions:new Set()});
  const group=groups.get(item.key);
  group.qty+=item.qty;
  group.names.add(item.summaryName);
  if (item.source) group.sources.add(item.source);
  group.positions.add(item.position);
 }
 return [...groups.values()].map(group=>({
  ref:group.ref,name:[...group.names].join(' / '),qty:group.qty,unit:group.unit,
  source:[...group.sources].join(' · '),positions:[...group.positions].join(', '),
 }));
}

export function bom(p,kind){const rows=[];const add=(ref,name,qty,unit,source)=>rows.push({ref:ref||'Уточнить',name,qty,unit,source});
 if(kind==='devices')return equipmentRows(p).map(({ref,name,qty,unit,source,position})=>({ref,name:`${position} · ${name}`,qty,unit,source}));
 if(kind==='summary')return summaryEquipment(p);
 else{for(const c of p.columns){add(c.width===700?'ES00002':'ES00003',c.id+` · основная рама ${c.width} × 2200 × 600`,1,'шт','SystemeBlock, стр.19');for(const [w,n]of [[200,(c.busLeft?1:0)+(c.busRight?1:0)],[400,c.cable?1:0]])if(n)add('',c.id+' · боковая рама '+w+' мм',n,'шт','SystemeBlock, стр.19');if(p.settings.depth===1000)add('',c.id+' · заднее расширение 400 мм',1,'компл','SystemeBlock, стр.23');const seen=new Set();for(const d of columnDevices(p,c)){const r=moduleRule(d,p.settings.form);if(!seen.has(d.slot)){if(isModular(d)){add('',c.id+' · плата 600 × 150 мм для модульных аппаратов',1,'шт','Blokset.SB config · 3М');add('',c.id+' · DIN-рейка 35 мм, 432 мм',1,'шт',r.source);}else add(r.plate,c.id+' · монтажная плата '+d.frame+' / '+r.m+'M',1,'шт',r.source);seen.add(d.slot)}}}
 const g=buildGeometry(p),by=new Map();for(const b of g.solids.filter(s=>s.category==='copper')){const length=Math.max(b.w,b.h)/1000;const key=b.routeType+'|'+b.package;const r=by.get(key)||{b,len:0};r.len+=length;by.set(key,r)}for(const {b,len}of by.values())add('',`Cu-ETP · ${b.routeType==='vertical'?'распределительные':b.routeType==='main'?'главные':'соединительные'} шины, пакет ${b.package}`,+len.toFixed(3),'м полосы',b.source+(b.review?' · соединения предварительные':''));add('','Двери, перегородки, шинодержатели и крепёж',1,'компл','Комплектность требует дальнейшего подбора');}return rows;}
export function serialize(p){return JSON.stringify(p,null,2);}
export function parseProject(raw){if(raw.length>5e6)throw Error('Файл слишком большой');const p=JSON.parse(raw);if(p.format!==FORMAT||p.version!==1)throw Error('Неизвестный формат проекта');if(!p.settings||!Array.isArray(p.devices)||!Array.isArray(p.columns)||p.devices.length>1000)throw Error('Повреждённая структура');const ids=new Set(),placed=new Set();for(const d of p.devices){if(!d.id||ids.has(d.id)||!FAMILIES[d.frame]||!(isModular(d)?[1,2,3,4].includes(d.poles)&&modularReference(d):[3,4].includes(d.poles))||!Number.isFinite(d.rating)||!Number.isFinite(d.slot))throw Error('Некорректный аппарат');ids.add(d.id)}const cs=new Set();for(const c of p.columns){if(cs.has(c.id)||![700,1200].includes(c.width)||![0,200].includes(c.busLeft)||![0,200].includes(c.busRight)||![0,400].includes(c.cable)||!Array.isArray(c.devices))throw Error('Некорректная колонна');cs.add(c.id);for(const id of c.devices){if(!ids.has(id)||placed.has(id)||p.devices.find(d=>d.id===id).columnId!==c.id)throw Error('Повреждены связи размещения');placed.add(id)}}for(const d of p.devices)if(d.columnId&&!placed.has(d.id))throw Error('Колонна аппарата отсутствует');if(![600,1000].includes(p.settings.depth)||!['one','two-one','two-tie','three-tie'].includes(p.settings.scheme))throw Error('Некорректные параметры');applyDeviceDefaults(p);p.next=Math.max(Number(p.next)||1,...[...ids,...cs].map(s=>(Number(s.slice(1))||0)+1));normalizeColumns(p);if(p.columns.length&&p.settings.mountingLayoutRevision!==4)autoLayout(p);if(p.devices.some(d=>d.columnId&&d.slot+moduleRule(d,p.settings.form).m>MOUNTING_MODULES))autoLayout(p);if(['3b','4b'].includes(p.settings.form)&&(p.settings.individualDoorLayoutRevision!==1||p.devices.some(d=>FAMILIES[d.frame]?.family==='CCB'&&d.orientation!==(d.role==='incoming'||(d.role==='tie'&&ccbInputGroup(p))?'vertical':'horizontal'))))autoLayout(p);
 p.settings.order??='center';
 if(p.columns.length&&p.settings.order==='edges'&&ccbInputGroup(p)&&!p.settings.compactEdgeOrderRevision){
  arrangeIncomerColumns(p);
  applyEngineeringSettings(p);
 }
 return p;
}

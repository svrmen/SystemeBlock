import {motorCopyProducts} from './motor-copies.mjs';
import {buildSmartAvrProfile} from './smart-avr.mjs';
import {withMotorSolids} from './motor-plate-view.mjs';
import {motorBoardProfile,isDirectMotorFeed,motorOwner,motorProducts,motorIssues,restoreMotorColumns,assertMotorChains,syncMotorColumns,motorPlate,motorDropPlan} from './motor-chain.mjs';
import {directMotorPads,directMotorBranch,ccbConnectionSolids,ccbPhaseOffset,horizontalCcbPad} from './ccb-connections.mjs';
import {ccbInputGroup,ccbGroupPose,ccbGroupRoutes,ccbEdgeLevels,ccbEdgeArrangement,
 sharedInputGroup,canShareCcb,isSmallSharedCcb} from './ccb-inputs.mjs';
import {busCompartmentX,busStripZ,cableCompartmentX,columnWidth,compartmentChoices,frameParts,mainFrameX,planMainBuses,prepareCompartments,reserveBus,riserPosition} from './cabinet-routing.mjs';
export {columnWidth,compartmentChoices};
import {faceDepth,COMMON_FACE_DEPTH} from './plastrons.mjs';
import {isForeignBomRow} from './order-status.mjs';
import {selectUlpCord} from './ulp-selection.mjs';
import {ccbControlPlan} from './smart-remote.mjs';
import {IO200,ioEnvelope,ioRailWidth} from './smart-io-selection.mjs';
import * as motorCatalogue from './references.mjs';
import {modularContactSpan,modularContactBodies,maximumSignalProfile} from './smart-modular.mjs';
import {hasIfmSelection,remapSmartExtras,smartEquipmentRows,validateSmartProject,usesSmartBscm,signalSchedule} from './smart-panel.mjs';
import {planSmartNetwork} from './smart-network.mjs';
import {article,accessoryRows,breakingCapacity} from './references.mjs';
import {transformerBreaker,transformerData} from './power-source.mjs';
import {logicIn,releaseIn,FAMILIES,moduleRule,deviceSize,deviceIssues,deviceTripTypes,selectBus,busLabel,busOptions,mountLabel,supportsIfm,supportsIfmTelemetry,ccbLevels} from './catalog.mjs';
import {DIN_ROW_HEIGHT,DIN_PLATE_HEIGHT,DIN_PLATE_WIDTH,DIN_RAIL_DEPTH,DIN_RAIL_HEIGHT,DIN_WIDTH,isModular,
 modularDevice,modularReference,modularSpan,polePitch} from './modular.mjs';
import {horizontalIntegratedIncomer,mixedAcb1BusWidth,mixedAcb1Feeder,mixedAcb1UsesLeft,stackedAcb1Feeder,
 mountingModules,sharedIncomerLayout,singleIncomerLayout,ifmLayout,ifmOffset,ifmRailCapacity} from './layout-rules.mjs';
import {eligibleIncomerHost,eligibleSingleIncomer,horizontalIncomerCable,incomingRow} from './single-incomer-layout.mjs';
export const MOUNTING_MODULES=mountingModules;
export const FORMAT='nku-project';
export function rearTerminal(pos,phase,upper){const styled=pos.d.frame.startsWith('ACB')&&pos.d.poles===3&&pos.d.mount==='drawout',exact=styled&&pos.d.frame==='ACB1'&&pos.d.connection==='H',scaled=styled&&pos.d.frame!=='ACB1',sx=scaled?pos.size[0]/288:1,sy=scaled?pos.size[1]/322:1,sz=scaled?pos.size[2]/334.6878425990718:1;return {x:pos.x+(styled?(-86.5+phase*70)*sx:(phase-(pos.d.poles-1)/2)*pos.size[0]/pos.d.poles),y:pos.y+(styled?(upper?37.0035:-112.9965)*sy:(upper?pos.size[1]/2:-pos.size[1]/2)),z:pos.z+(styled?167.343975*sz:pos.size[2]/2),exact};}
export {requiresSmart5E,smartTrip,smartMeasurement,smartMeasurementPlan,applySmartMeasurements} from './smart-measurement.mjs';
import {requiresSmart5E,smartMeasurement,syncPlainIfm} from './smart-measurement.mjs';

export function createProject(){return {format:FORMAT,version:1,name:'Новый проект НКУ',settings:{dinRowModules:DIN_ROW_HEIGHT,smartPanel:false,feederTrip:'',avr:false,busPositionMode:'auto',scheme:'two-tie',ip:'IP31',form:'2b',poles:3,temperature:40,depth:1000,service:'rear',incoming:'top',outgoing:'bottom',mainPosition:'top',mainCurrent:1600,mainPackage:'auto',ventilated:false,icw:50,order:'center',neutral:true},devices:[],columns:[],next:1,notes:''};}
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
const directAcbFeeder=(p,c)=>isStandaloneAcb(p,c)||c.role==='feeder'&&stackedAcb1Feeder(columnDevices(p,c));
const hasCompactCcbInputLayout=(p,group=ccbInputGroup(p))=>Boolean(group&&
 p.columns.some(c=>c.devices.includes(group.tie.id)&&c.devices.includes(group.first.id)));
export function riserX(p,c){return riserPosition(p,c.riser);}
export function planRisers(p){
 const group=ccbInputGroup(p);
 const compact=hasCompactCcbInputLayout(p,group);
 const first=new Map(p.columns.map(c=>{const ds=columnDevices(p,c);return [c.id,ds.find(d=>d.role==='incoming')??ds[0]];}));
 const directMotors=new Set(p.columns.filter(c=>isDirectMotorFeed(p,first.get(c.id),c)).map(c=>c.id));
 const distribution=new Set(p.columns.filter(c=>c.role==='feeder'&&!directMotors.has(c.id)&&(c.devices.length||!motorOwner(p,c))&&!directAcbFeeder(p,c)||hasIncomerFeeders(p,c)).map(c=>c.id));
 const mixed=new Map();
 for(const c of p.columns){
  if(c.role!=='feeder'||!c.mixedAcb1)continue;
  const devices=columnDevices(p,c);
  if(mixedAcb1Feeder(devices))mixed.set(c.id,!compact&&mixedAcb1UsesLeft(p,c,devices)?'left':'right');
 }
 const problems=prepareCompartments(p,distribution,mixed,directMotors),bus=mainBus(p);
 let plans=[];
 if(compact){
  const width=bus?.rows===2?400:200;
  const edges=ccbEdgeArrangement(p,group);
  const {firstRiser,tieTurn}=ccbEdgeLevels(p,group);
  function choose(column,side,shared=null,exclude=null){
   const other=side==='left'?'right':'left';
   const candidates=shared?[[shared,'left'],[column,side]]:[[column,side]];
   if(!exclude)candidates.push([column,other]);
   for(const [host,nextSide]of candidates){
    if(exclude?.side===nextSide&&exclude.columnId===host.id)continue;
    const chosen=reserveBus(host,nextSide,width);
    if(chosen)return {...chosen,shared:chosen.columnId!==column.id};
   }
   problems.push(`${column.id} · Для подъёма шин нужен отсек ${width} мм.`);
   return null;
  }
  for(const [index,c] of p.columns.entries()){
   if(c.role!=='incoming')continue;
   const next=p.columns[index+1];
   if(edges){
    if(c.section===2||firstRiser)c.riser=choose(c,'left');
    if(c.section===1&&tieTurn)c.transferRiser=choose(c,'right',null,c.riser);
   }else{
    const incoming=c.section===1?group.first:group.second;
    const load=incoming.supply==='bottom'?'top':'bottom';
    if(c.section===1&&!group.small&&group.first.supply!==group.second.supply)c.transferRiser=choose(c,'right');
    if((c.section!==1||group.small)&&load===p.settings.mainPosition)continue;
    const prefer=c.section===1?'left':'right',opposite=prefer==='left'?'right':'left';
    const feeders=p.columns.map((v,i)=>({column:v,index:i})).filter(({column:v})=>v.role==='feeder'&&v.section===c.section&&v.devices.length);
    const preferredSide=feeders.some(v=>prefer==='left'?v.index<index:v.index>index);
    const otherSide=feeders.some(v=>prefer==='left'?v.index>index:v.index<index);
    const side=!preferredSide&&otherSide?opposite:prefer;
    const shared=side==='right'&&next?.section===c.section&&
     (c.transferRiser||next.distributionSide==='left'&&next.busLeft>=width)?next:null;
    c.riser=choose(c,side,shared,c.transferRiser);
    if(preferredSide&&otherSide)c.extraRiser=choose(c,opposite,opposite==='right'?next:null,c.transferRiser||c.riser);
   }
  }
 }else{
  const plan=planMainBuses(p,sections(p),first,bus);
  plans=plan.plans;
  problems.push(...plan.problems);
 }
 normalizeColumns(p);
 return {plans,compact,problems,directMotors};
}
export function newDevice(p,role='feeder',section=1){
 const feeder=role==='feeder',nominal=feeder?250:Number(p.settings.mainCurrent);
 const frame=feeder?'CCB250':nominal>=4000?'ACB3':nominal>1600?'ACB2':'ACB1';
 const avr=p.settings.scheme!=='one'&&p.settings.avr&&['incoming','tie'].includes(role);
 const d={id:'Q'+p.next++,name:nextDeviceName(p,role,section),autoName:true,role,section,frame,kind:'breaker',
  rating:nominal,tripRating:nominal,trip:FAMILIES[frame].trips[0],poles:p.settings.poles,mount:feeder?'fixed':'drawout',
  orientation:feeder&&p.settings.form!=='2b'?'horizontal':'vertical',supply:p.settings.incoming,outlet:p.settings.outgoing,
  motor:avr,controlVoltage:220,mx:false,mn:false,of:avr?2:0,...(avr?{avrDefaults:{motor:false,of:0}}:{}),
  sd:false,sde:false,comm:false,upstream:false,upstreamFrame:'SD',upstreamRating:250,columnId:null,slot:0,lane:0,
  article:'',icu:50,connection:nominal===6300?'V':'H',customSize:null};
 if(feeder)setDeviceFrame(p,d,frame);
 return d;
}

// Project preferences are seeds, never a migration of stored or manually edited apparatus.
export function setDeviceFrame(p,d,frame){
 const f=FAMILIES[frame],ccb=f.family==='CCB';
 const rating=ccb?Number(frame.slice(3)):f.ratings[0];
 const saved=p.devices.some(item=>item.id===d.id);
 const sameCcb=ccb&&FAMILIES[d.frame]?.family==='CCB';
 const priorIcu=sameCcb?d.icu:50;
 const priorMount=(saved||sameCcb)&&f.mounts.includes(d.mount)?d.mount:f.mounts[0];
 Object.assign(d,{frame,poles:d.poles===4?4:3,rating,tripRating:rating,kind:frame==='SD'?'switch':'breaker',
  trip:ccb?(rating<=250?'SystemeLogic 2.2':'SystemeLogic 2.3'):f.trips[0],
  mount:priorMount,icu:ccb&&Object.hasOwn(ccbLevels,priorIcu)?Number(priorIcu):50,article:''});
 if(f.family==='ACB')d.orientation='vertical';
 delete d.catalogCode;
 if(!saved)Object.assign(d,feederSelection(p,d).patch);
 if(p.settings.smartPanel&&p.settings.smartMeasurementPolicy===1&&requiresSmart5E(d)){
  const plan=smartMeasurement(d,{project:p});
  if(plan.patch)Object.assign(d,plan.patch);
 }
}

export const feederTrips={
 '':'—', 'TM-D':'TM-D', sl2:'SystemeLogic 2.2 / 2.3', sl5:'SystemeLogic 5.2E / 5.3E',
 ...Object.fromEntries(['2.2','2.3','5.2E','5.3E','6.0E','6.0H','X'].map(v=>['SystemeLogic '+v,'SystemeLogic '+v])),
 'SystemeLogic 1.3M':'SystemeLogic 1.3M · двигатель', 'SystemeLogic 2.3M':'SystemeLogic 2.3M · двигатель',
};

function preferredTrip(frame,choice){
 const small=['CCB100','CCB160','CCB250'].includes(frame);
 if(choice==='sl2')return small?'SystemeLogic 2.2':'SystemeLogic 2.3';
 if(choice==='sl5')return small?'SystemeLogic 5.2E':'SystemeLogic 5.3E';
 return choice;
}

export function feederSelection(p,d){
 const patch={},skipped=[],family=FAMILIES[d.frame]?.family;
 if(d.role!=='feeder'||d.kind!=='breaker'||!['CCB','ACB'].includes(family))return {patch,skipped};
 const {feederIcu:icu,feederMount:mount,feederTrip:choice}=p.settings;
 const voltage=p.survey?.voltage||400;
 if(icu&&Object.hasOwn(ccbLevels,icu)){
  const variant=family==='CCB'?{...d,icu:Number(icu)}:d;
  if(breakingCapacity(variant,voltage)!==Number(icu)||!article(variant))skipped.push('Icu');
  else if(family==='CCB'&&d.icu!==Number(icu))patch.icu=Number(icu);
 }
 if(mount&&mount!==d.mount&&Object.hasOwn(mountLabel,mount)){
  const variant={...d,...patch,mount};
  if(!FAMILIES[d.frame].mounts.includes(mount)||!article(variant)||
     (family==='CCB'&&mount!=='fixed'&&accessoryRows(variant).some(r=>r.ref==='Уточнить')))skipped.push('исполнение');
  else patch.mount=mount;
 }
 const automatic=p.settings.smartPanel&&p.settings.smartMeasurementPolicy===1&&family==='CCB';
 if(automatic&&choice==='sl5'){
  const plan=smartMeasurement({...d,...patch},{project:p});
  if(plan.issue||plan.statusOnly)skipped.push('нет совместимого 5E');
  if(plan.patch)Object.assign(patch,plan.patch);
 }
 if(choice&&Object.hasOwn(feederTrips,choice)&&!automatic){
  const trip=preferredTrip(d.frame,choice);
  const variant={...d,...patch,trip};
  if(d.rating===d.tripRating&&logicIn(variant)&&!d.trip.endsWith('M'))variant.logicIn=logicIn(variant);
  // A preference never uprates a feeder, replaces a lower trip rating or disconnects its IFM.
  if(d.comm&&(!supportsIfm(variant)||(supportsIfmTelemetry(d)&&!supportsIfmTelemetry(variant)&&['ti','both','all'].includes(d.ifmSignals??'both'))))skipped.push('расцепитель, выбран IFM');
  else if((d.trip.endsWith('M')&&logicIn(variant))||!deviceTripTypes(variant).includes(trip)||!article(variant))skipped.push('расцепитель');
  else if(trip!==d.trip){
   patch.trip=trip;
   if(variant.logicIn&&variant.logicIn!==d.tripRating&&logicIn(variant))patch.logicIn=variant.logicIn;
  }
 }
 if(Object.keys(patch).length)patch.article='';
 return {patch,skipped};
}

export function feederSelectionPlan(p){
 const choices=[],blockedRows=new Set();
 if(!p.settings.feederIcu&&!p.settings.feederMount&&!p.settings.feederTrip)return {changes:[],skipped:[]};
 for(const d of p.devices){
  const {patch,skipped}=feederSelection(p,d);
  if(!skipped.length&&!Object.keys(patch).length)continue;
  const row=d.columnId&&moduleRule(d,p.settings.form).capacity>1?d.columnId+':'+d.slot:null;
  if(row&&skipped.includes('исполнение'))blockedRows.add(row);
  choices.push({d,patch,skipped,row});
 }
 const changes=[],skipped=[];
 for(const {d,patch,skipped:fields,row} of choices){
  // A shared plate cannot end up with incompatible mounting types.
  if(patch.mount&&blockedRows.has(row)){
   delete patch.mount;
   fields.push('исполнение общей платы');
  }
  if(fields.length)skipped.push(d.name+' ('+fields.join(', ')+')');
  if(Object.keys(patch).some(k=>k!=='article'))changes.push({d,patch});
 }
 return {changes,skipped};
}

export function applyFeederSelection(p){
 const {changes,skipped}=feederSelectionPlan(p);
 for(const {d,patch} of changes)Object.assign(d,patch);
 return {changed:changes.length,skipped};
}
export function applyDeviceDefaults(p){
 syncPlainIfm(p);
 if(p.settings.scheme==='one')p.settings.avr=false;
 for(const d of p.devices){
  d.supply??=p.settings.incoming;
  d.outlet??=p.settings.outgoing;
  if(d.comm&&!supportsIfm(d))d.comm=false;

  if(d.role==='incoming'&&d.transformerKva!=null)d.transformerKva=transformerData(d.transformerKva)?.kva??null;
  if(isModular(d)){
   const record=modularReference(d);
   if(record)Object.assign(d,modularDevice(record));
   continue;
  }
  if(!p.settings.smartPanel&&['CCB400','CCB630'].includes(d.frame)&&d.trip==='TM-D'&&!deviceTripTypes(d).includes(d.trip))d.trip='SystemeLogic 2.3';
  if(!p.settings.smartPanel&&d.kind==='breaker'&&d.frame==='CCB250'&&d.trip==='SystemeLogic 2.2'&&d.rating===200){
   d.rating=250;
   d.tripRating=250;
   d.article='';
  }
  if(d.frame==='ACB3'&&d.kind==='breaker')d.trip=FAMILIES.ACB3.trips[0];
  if(d.frame.startsWith('ACB')){
   d.connection=article(d)?.connection??(d.rating===6300?'V':'H');
   if(d.kind==='breaker')d.tripRating=d.rating;
  }
  if(p.settings.avr&&['incoming','tie'].includes(d.role)){
   if(!d.motor||Number(d.of)<2)d.avrDefaults??={motor:d.motor??false,of:Number(d.of)||0};
   d.motor=true;d.controlVoltage??=220;d.of=Math.max(2,Number(d.of)||0);
  }else if(d.avrDefaults){
   if(d.motor===true)d.motor=d.avrDefaults.motor;
   if(d.of===2)d.of=d.avrDefaults.of;
   delete d.avrDefaults;
  }
 }
}
export function applyEngineeringSettings(p,{repackSingle=false}={}){
 applyDeviceDefaults(p);
 p.settings.order??='center';
 if(p.settings.busPositionMode!=='manual')p.settings.mainPosition=p.settings.outgoing==='top'?'bottom':'top';
 syncMotorColumns(p);
 if(needsSharedLayout(p))return autoLayout(p);
 if(overfilledModularRails(p))repackModularRails(p);
 // Preserve supported ACB1 combinations. Split other legacy mixtures.
 for(const c of [...p.columns]){
  if(c.role!=='feeder')continue;
  const ds=columnDevices(p,c);
  if(c.mixedAcb1&&mixedAcb1Feeder(ds))continue;
  delete c.mixedAcb1;
  if(stackedAcb1Feeder(ds))continue;
  for(const d of ds.filter(d=>d.frame.startsWith('ACB'))){
   if(c.devices.length<=1)break;
   c.devices=c.devices.filter(id=>id!==d.id);
   const own=newColumn(p,'feeder',d.section,d.frame==='ACB3'?1200:700);
   own.devices=[d.id];
   d.columnId=own.id;
   d.slot=12;
   p.columns.splice(p.columns.indexOf(c)+1,0,own);
  }
 }
 normalizeDeviceNames(p);planRisers(p);
 if(placeSingleIncomer(p,repackSingle))planRisers(p);
 normalizeColumns(p);return p;
}
export function setService(p,service){p.settings.service=service;p.settings.depth=service==='rear'?1000:600;applyEngineeringSettings(p);}
export function setMainCurrent(p,current){p.settings.mainCurrent=Number(current);p.settings.mainPackage='auto';}
export function sections(p){return ['two-tie','three-tie','four-tie'].includes(p.settings.scheme)?[1,2]:[1];}
export function requiredInputs(p,s){return p.settings.scheme==='four-tie'||s===1&&['two-one','three-tie'].includes(p.settings.scheme)?2:1;}
export function setForm(p,form){
 if(p.settings.form===form){if(['3b','4b'].includes(form))autoLayout(p);return;}
 p.settings.form=form;
 for(const d of p.devices){if(FAMILIES[d.frame]?.family!=='CCB'||d.role==='incoming'||d.orientationManual||d.motorChain?.directFeed)continue;
  if(['3b','4b'].includes(form))d.orientation='horizontal';
  else if(form==='2b'&&d.role==='feeder'&&d.rating<=250&&['CCB100','CCB160','CCB250'].includes(d.frame))d.orientation='vertical';
 }
 if(p.columns.length)autoLayout(p);
}
export function setScheme(p,scheme){
 if(!['one','two-one','two-tie','three-tie','four-tie'].includes(scheme))throw Error('Неизвестная схема');
 const wasFour=p.settings.scheme==='four-tie';
 p.settings.scheme=scheme;
 if(scheme==='one')p.settings.avr=false;
 const reserve=p.schemeReserve||[],pool=[...p.devices.filter(d=>d.role!=='feeder'),...reserve],used=new Set();
 const slots=sections(p).flatMap(section=>Array.from({length:requiredInputs(p,section)},()=>({role:'incoming',section})));
 if(sections(p).length===2)slots.push({role:'tie',section:1});
 // First preserve matching sections, then reuse spare incomers for missing slots.
 for(const slot of slots){slot.device=pool.find(d=>!used.has(d.id)&&d.role===slot.role&&d.section===slot.section);if(slot.device)used.add(slot.device.id);}
 for(const slot of slots){if(!slot.device){slot.device=pool.find(d=>!used.has(d.id)&&d.role===slot.role)||newDevice(p,slot.role,slot.section);used.add(slot.device.id);}slot.device.section=slot.section;}
 if(scheme==='four-tie'||wasFour){
  const incoming=slots.filter(s=>s.role==='incoming');
  if(incoming.every(s=>s.device.autoName))incoming.forEach(({device},i)=>{
   device.name='QFв'+(scheme==='four-tie'?[1,4,3,2][i]:i+1);
  });
 }
 p.schemeReserve=pool.filter(d=>!used.has(d.id)).map(d=>({...d,columnId:null}));
 p.devices=[...p.devices.filter(d=>d.role==='feeder'),...slots.map(s=>s.device)];
 if(p.settings.smartPanel&&p.settings.smartMeasurementPolicy===1){
  for(const s of slots)if(reserve.some(r=>r.id===s.device.id)){
   const plan=smartMeasurement(s.device,{project:p});
   if(plan.patch)Object.assign(s.device,plan.patch);
  }
 }
 for(const d of p.devices.filter(d=>d.role==='feeder')){
  if(sections(p).length===1&&d.section===2){d.previousSection=2;d.section=1;}
  else if(sections(p).length===2&&d.previousSection===2){d.section=2;delete d.previousSection;}
 }
 const active=new Map(p.devices.map(d=>[d.id,d]));
 let movedMotor=false;
 for(const c of p.columns){const owner=motorOwner(p,c);if(owner&&c.section!==owner.section){c.section=owner.section;movedMotor=true;}}
 for(const c of p.columns){c.devices=c.devices.filter(id=>active.has(id));if(c.devices.length)c.section=active.get(c.devices[0]).section;}
 p.columns=p.columns.filter(c=>c.role==='feeder'||c.devices.length);
 if(movedMotor)arrangeIncomerColumns(p);
 for(const d of p.devices)if(!p.columns.some(c=>c.id===d.columnId&&c.devices.includes(d.id)))d.columnId=null;
 if(p.columns.length&&sharedInputGroup(p,mainBus(p))&&p.devices.some(d=>d.role==='incoming'&&!d.columnId))
  return autoLayout(p);
 return applyEngineeringSettings(p);
}
export function mainBus(p){return selectBus(p.settings.mainCurrent,p.settings,'main',p.settings.mainPackage);}
export function normalizeColumns(p){let x=0;for(const c of p.columns){c.x=x;x+=columnWidth(c);}return x;}
export function newColumn(p,role='feeder',section=1,width=700){return {id:'C'+p.next++,role,section,width,busLeft:role==='feeder'?200:0,busRight:role==='tie'?200:0,cableLeft:0,cable:role==='feeder'&&p.settings.service==='front'?400:0,devices:[],x:0,manualCurrent:null};}
export function columnLabel(p,c){const owner=motorOwner(p,c);if(owner){const half=owner.motorChain.pairWith?' 2/2':p.devices.some(d=>d.motorChain?.pairWith===c.id)?' 1/2':'';return 'Пуск двигателя'+half+' · '+owner.name;}if(c.sharedIncomers)return p.settings.avr?'Вводы 1 и 2 · АВР':'Вводы 1 и 2';if(c.role==='incoming'&&p.settings.scheme==='four-tie'){
 const n=p.devices.filter(d=>d.role==='incoming').findIndex(d=>d.columnId===c.id);
 if(n>=0&&n<4)return 'Ввод '+[1,4,3,2][n]+(n===1||n===2?' · ДГУ':'');
}if(c.role==='incoming')return `Ввод ${p.columns.filter(x=>x.role==='incoming').indexOf(c)+1}`;if(c.role==='tie')return 'Секционная колонна';const n=p.columns.filter(x=>x.role==='feeder'&&x.section===c.section).indexOf(c)+1;return `Секция ${c.section} · отходящая ${n}`;}
export function columnDevices(p,c){return c.devices.map(id=>p.devices.find(d=>d.id===id)).filter(Boolean);}
export function columnDemand(p,c){if(c.sharedIncomers||c.integratedIncomer||hasIncomerFeeders(p,c))return Number(p.settings.mainCurrent);const total=columnDevices(p,c).reduce((s,d)=>s+Number(d.rating),0);return c.role==='feeder'&&!directAcbFeeder(p,c)?Math.min(total,Number(p.settings.mainCurrent),2500):c.manualCurrent??total;}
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
  const span=din?modularContactSpan(p,d):0;
  let row=rows.find(r=>r.key===key&&(din?r.span+span<=DIN_WIDTH:r.devices.length<rule.capacity));
  if(!row){row={key,din,devices:[],m:rule.m,span:0,clearance:p.settings.form==='2b'&&rule.capacity>1};rows.push(row);}
  row.devices.push(d);
  row.span+=span;
 }
 rows.sort((a,b)=>Number(a.din)-Number(b.din));
 let position=0;
 rows.forEach((r,i)=>{
  if(!r.din&&(r.clearance&&!rows[i-1]?.din||rows[i-1]?.clearance))position++;
  r.slot=position;
  position+=r.m;
 });
 if(rows.at(-1)?.clearance)position++;
 return {rows,position,spaced};
}
export function placeRows(p,c){
 const {rows}=pack(p,columnDevices(p,c));
 for(const row of rows)row.devices.forEach((d,lane)=>Object.assign(d,{slot:row.slot,lane,columnId:c.id}));
}
function acceptsDevice(c,d,others){
 if(c.sharedIncomers||c.role!==d.role||d.frame==='ACB3'&&c.width<1200)return false;
 if((d.role!=='feeder'||FAMILIES[d.frame].family==='ACB'||others.some(x=>x.frame.startsWith('ACB')))&&others.length)return false;
 return c.section===d.section||d.role==='tie';
}
export function fits(p,c,d){
 if(motorOwner(p,c))return false;
 const others=columnDevices(p,c).filter(x=>x.id!==d.id);
 if(!acceptsDevice(c,d,others))return false;
 const all=[...others,d],{position,spaced}=pack(p,all);
 if(p.settings.smartPanel&&localIfmOnly(p)){
  const modules=all.filter(q=>hasIfmSelection(q,p)).length;
  const reserve=Math.ceil(modules/railCapacityFor(p))*ifmLayout.rowModules;
  if(position+reserve>MOUNTING_MODULES)return false;
 }
 return position<=MOUNTING_MODULES&&(!spaced||all.filter(x=>!isModular(x)).length<=16);
}

function arrangeIncomerColumns(p) {
 const by=(role,section)=>p.columns.filter(c=>c.role===role&&(section===undefined||section===c.section));
 const first=by('incoming',1),second=by('incoming',2),ties=by('tie');
 const left=by('feeder',1),right=by('feeder',2);
 const known=new Set([...first,...second,...ties,...left,...right]);
 const remaining=p.columns.filter(c=>!known.has(c));
 p.columns=p.settings.order==='edges'&&!first.some(c=>c.sharedIncomers)?[...first,...left,...ties,...right,...second,...remaining]:[...left,...first,...ties,...second,...right,...remaining];
 if(p.settings.order==='edges'&&ccbInputGroup(p))p.settings.compactEdgeOrderRevision=1;
}

export function setIncomerOrder(p,order) {
 if(!['center','edges'].includes(order))throw Error('Неизвестное расположение вводных аппаратов');
 if(p.settings.order===order)return p;
 p.settings.order=order;
 arrangeIncomerColumns(p);
 return applyEngineeringSettings(p);
}

const columnRank=c=>c.role==='tie'?1.5:c.section;
function replaceColumns(p,columns) {
 if(columns.some((c,i)=>i>0&&columnRank(c)<columnRank(columns[i-1])))throw Error('Перемещайте рамы внутри их секции. Секционная рама должна стоять между секциями.');
 const original=p.columns;
 p.columns=columns;
 const {problems}=planRisers(p);
 if(problems.length){p.columns=original;planRisers(p);throw Error(problems[0]);}
 return p;
}

export function moveColumn(p,id,index){
 const oldIndex=p.columns.findIndex(c=>c.id===id);
 if(oldIndex<0||!Number.isInteger(index)||index<0||index>=p.columns.length)throw Error('Позиция рамы недоступна.');
 if(oldIndex===index)return p;
 const columns=[...p.columns];
 const [column]=columns.splice(oldIndex,1);
 columns.splice(index,0,column);
 return replaceColumns(p,columns);
}
export function canMoveColumn(p,id,index){
 const current=p.columns.find(c=>c.id===id),target=p.columns[index];
 return Boolean(current&&target&&columnRank(current)===columnRank(target));
}

export function configureColumn(p,column){
 const columns=[...p.columns];
 const index=columns.findIndex(c=>c.id===column.id);
 if(hasIncomerFeeders(p,columns[index])&&!canAddIncomerFeeders(p,column))throw Error('Для отходящих аппаратов под АВР оставьте вводную раму 700 мм с шинным и кабельным отсеками.');
 if(columns[index]?.sharedIncomers&&(column.width!==sharedIncomerLayout.frameWidth||Object.keys(column.compartments??{}).length))
  throw Error('Для общей колонны АВР используются отсеки 200 / 700 / 400 мм.');
 if(![700,1200].includes(column.width)||!validCompartments(column.compartments))throw Error('Проверьте размеры рамы и боковых отсеков.');
 if(p.devices.some(d=>column.devices.includes(d.id)&&d.frame==='ACB3')&&column.width<1200)throw Error('Для ACB3 нужна основная рама шириной 1200 мм.');
 if(index>=0) columns[index]=column;
 else{
  const next=columns.findIndex(c=>columnRank(c)>columnRank(column));
  columns.splice(next<0?columns.length:next,0,column);
 }
 replaceColumns(p,columns);
 if(index<0){
  p.next++;
  // A hand-built new frame already uses the current 32M layout. Do not
  // migrate it through autoLayout() on first reload, undo or failed add.
  if(columns.length===1){
   p.settings.mountingLayoutRevision=4;
   if(['3b','4b'].includes(p.settings.form))p.settings.individualDoorLayoutRevision=1;
  }
 }
 return p;
}

function needsSharedLayout(p){
 const current=p.columns.find(c=>c.sharedIncomers),shared=sharedInputGroup(p,mainBus(p));
 if(!current)return Boolean(shared?.every(d=>d.columnId&&p.columns.some(c=>c.devices.includes(d.id))));
 if(!shared||current.width!==sharedIncomerLayout.frameWidth||!shared.every(d=>current.devices.includes(d.id)&&d.orientation==='horizontal'))return true;
 const rows=shared.map(d=>[d.slot,d.slot+moduleRule(d,p.settings.form).m]).sort((a,b)=>a[0]-b[0]);
 if(rows[0][0]<0||rows[0][1]>rows[1][0]||rows[1][1]>MOUNTING_MODULES)return true;
 const avr=Number.isInteger(current.avrSlot);
 if(avr!==Boolean(p.settings.avr)||avr&&(current.avrSlot<rows[1][1]||current.avrSlot+sharedIncomerLayout.avrModules>MOUNTING_MODULES))return true;
 const feederStart=avr?current.avrSlot+sharedIncomerLayout.avrModules:rows[1][1];
 return columnDevices(p,current).some(d=>d.role==='feeder'&&
  (d.section!==1||d.slot<feederStart||!canShareCcb(d)&&!isModular(d)));
}

function placeSharedIncomers(p,inputs){
 const c=newColumn(p,'incoming',1,sharedIncomerLayout.frameWidth);
 c.sharedIncomers=true;
 let slot=0;
 const place=(d,at,lane=0)=>{
  Object.assign(d,{columnId:c.id,slot:at,lane});
  c.devices.push(d.id);
 };
 for(const d of inputs){
  d.orientation='horizontal';
  place(d,slot);
  slot+=moduleRule(d,p.settings.form).m;
 }
 if(p.settings.avr){
  c.avrSlot=slot;
  slot+=sharedIncomerLayout.avrModules;
 }
 const candidates=p.devices.filter(d=>d.role==='feeder'&&d.section===1&&!d.motorChain?.integrated&&canShareCcb(d));
 const first=candidates[0];
 if(first){
  const vertical=p.settings.form==='2b'&&isSmallSharedCcb(first);
  const pose={...first,orientation:vertical?'vertical':'horizontal'};
  const rows=[];
  for(const d of candidates){
   if(isSmallSharedCcb(d)!==isSmallSharedCcb(first)||d.orientationManual&&d.orientation!==pose.orientation)continue;
   const next={...d,orientation:pose.orientation},rule=moduleRule(next,p.settings.form);
   if(vertical&&(rows.length>=moduleRule(pose,p.settings.form).capacity||rowKey(p,next)!==rowKey(p,pose)))continue;
   if(!vertical&&rows.length===sharedIncomerLayout.horizontalFeederLimit)break;
   const gap=vertical?sharedIncomerLayout.verticalFeederClearance:0;
   const at=slot+gap;
   if(at+rule.m+gap>MOUNTING_MODULES)continue;
   d.orientation=pose.orientation;
   place(d,at,vertical?rows.length:0);
   rows.push(d);
   if(!vertical)slot+=rule.m;
  }
  if(vertical&&rows.length)slot+=moduleRule(pose,p.settings.form).m+2*sharedIncomerLayout.verticalFeederClearance;
 }
 const modular=p.devices.filter(d=>d.role==='feeder'&&d.section===1&&isModular(d));
 for(const row of pack(p,modular).rows){
  if(slot+row.m>MOUNTING_MODULES)break;
  row.devices.forEach((d,lane)=>place(d,slot,lane));
  slot+=row.m;
 }
 return c;
}

function placeSingleIncomer(p,repack){
 const current=p.columns.find(c=>c.integratedIncomer);
 const inputs=p.devices.filter(d=>d.role==='incoming');
 const d=inputs.find(device=>device.id===current?.integratedIncomer)??inputs[0];
 if(!d?.columnId&&!current)return false;
 if(!current&&p.columns.some(c=>c.id===d.columnId&&c.keepSeparateInput))return false;
 if(eligibleSingleIncomer(p,d)){
  const candidates=current?[current,...p.columns.filter(c=>c!==current).reverse()]:[...p.columns].reverse();
  for(const c of candidates){
   const others=columnDevices(p,c).filter(x=>x.id!==d.id);
   if(motorOwner(p,c))continue;
   const plan=incomingRow(p,d,c,others,{current:c===current,repack});
   if(!plan)continue;
   const {slot,shift}=plan;
   const former=p.columns.find(column=>column.id===d.columnId);
   if(former!==c){
    if(former){former.devices=former.devices.filter(id=>id!==d.id);delete former.integratedIncomer;
     if(former.role==='incoming'&&!former.devices.length)p.columns=p.columns.filter(column=>column!==former);}
    c.devices.push(d.id);
   }
   if(current&&current!==c)delete current.integratedIncomer;
   const changed=former!==c||c.integratedIncomer!==d.id||d.slot!==slot||shift>0;
   for(const feeder of others)feeder.slot+=shift;
   c.integratedIncomer=d.id;
   Object.assign(d,{columnId:c.id,slot,lane:0});
   return changed;
  }
 }
 if(!current)return false;
 delete current.integratedIncomer;
 if(d&&current.devices.includes(d.id)){
  current.devices=current.devices.filter(id=>id!==d.id);
  const c=newColumn(p,'incoming',d.section,d.frame==='ACB3'?1200:700);
  c.devices=[d.id];p.columns.push(c);
  Object.assign(d,{columnId:c.id,slot:12,lane:0});
  arrangeIncomerColumns(p);
 }
 return true;
}

export function autoLayout(p){
 const oldColumns=p.columns;
 p.columns=[];
 for(const d of p.devices)d.columnId=null;
 const compact=ccbInputGroup(p);
 p.settings.mountingLayoutRevision=4;
 p.settings.dinRowModules=DIN_ROW_HEIGHT;
 if(['3b','4b'].includes(p.settings.form)){for(const d of p.devices)if(FAMILIES[d.frame]?.family==='CCB'&&d.role!=='incoming'&&!d.orientationManual&&!d.motorChain?.directFeed)d.orientation='horizontal';p.settings.individualDoorLayoutRevision=1;}
 if(compact)for(const d of [compact.first,compact.second,compact.tie])d.orientation='vertical';
 applyEngineeringSettings(p);
 const by=(role,s)=>p.devices.filter(d=>d.role===role&&(s===undefined||d.section===s));
 const inputs=s=>by('incoming',s).map(d=>{const c=newColumn(p,'incoming',s,d.frame==='ACB3'?1200:700);c.devices=[d.id];placeRows(p,c);d.slot=12;return c});
 const feeders=s=>{
  const cs=[];
  for(const d of by('feeder',s).filter(device=>!device.columnId&&!device.motorChain?.integrated)){
   let c=cs.find(candidate=>{
    if(!fits(p,candidate,d))return false;
    // On explicit repack only, leave a 3M island for wired motor control
    // if the IFM row cannot accommodate the minimum output island.
    if(!p.settings.smartPanel||!localIfmOnly(p))return true;
    const all=[...columnDevices(p,candidate),d];
    const count=all.filter(q=>hasIfmSelection(q,p)).length;
    if(!count||!all.some(q=>q.motor&&ccbControlPlan(p,q)?.automated))return true;
    const span=ifmOffset(count-1)+ifmLayout.width;
    const minimum=IO200.SM110204.w+IO200.SM310802.w+IO200.SMTER0100.w;
    if(ioEnvelope(span+minimum,p.settings.smartReservePct??20).need<=ioRailWidth(candidate.width))return true;
    return pack(p,all).position+(Math.ceil(count/railCapacityFor(p))+1)*ifmLayout.rowModules<=MOUNTING_MODULES;
   });
   if(!c){c=newColumn(p,'feeder',s,d.frame==='ACB3'?1200:700);cs.push(c);}
   c.devices.push(d.id);placeRows(p,c);if(d.frame.startsWith('ACB'))d.slot=12;
  }
  return cs;
 };
 const shared=sharedInputGroup(p,mainBus(p));
 const a=shared?[placeSharedIncomers(p,shared)]:inputs(1),b=sections(p).length===2?inputs(2):[],f1=feeders(1),f2=sections(p).length===2?feeders(2):[];
 const ties=!compact&&sections(p).length===2?by('tie').map(d=>{const c=newColumn(p,'tie',1,d.frame==='ACB3'?1200:700);c.devices=[d.id];placeRows(p,c);d.slot=12;return c}):[];
 if(compact){a[0].devices.push(compact.tie.id);compact.tie.columnId=a[0].id;compact.tie.slot=6;}
 p.columns=[...f1,...a,...ties,...b,...f2];
 restoreMotorColumns(p,oldColumns);
 arrangeIncomerColumns(p);
 applyEngineeringSettings(p,{repackSingle:true});
 remapSmartExtras(p,oldColumns);
 return p;
}
export function setInputSource(project,id,settings){
 const device=project.devices.find(d=>d.id===id&&d.role==='incoming');
 if(!device)throw Error('Вводной аппарат не найден.');
 const source=transformerData(settings.transformerKva);
 if(Number(settings.transformerKva)&&!source)throw Error('Выберите мощность из таблицы трансформаторов.');
 if(!['cable','busway'].includes(settings.inputLink)||!['top','bottom'].includes(settings.supply))throw Error('Проверьте тип и сторону присоединения.');
 const apply=project.settings.smartPanel&&project.settings.smartMeasurementPolicy===1;
 const choice=source&&settings.selectBreaker&&transformerBreaker(device,source.kva,project.survey?.voltage||400,{smartPanel:apply});
 if(apply&&source&&settings.selectBreaker&&!choice)throw Error('Для этого ввода нет подтверждённого подбора. Отключите автоподбор, чтобы сохранить источник без смены автомата.');
 const move=choice&&(choice.config.frame!==device.frame||
  moduleRule(choice.config,project.settings.form).m!==moduleRule(device,project.settings.form).m);
 if(choice){
  if(apply&&project.settings.smartAutomationPolicy===2&&requiresSmart5E(choice.config)&&device.plainIfm===undefined)
   device.plainIfm=device.comm?device.ifmSignals??'both':'off';
  Object.assign(device,choice.config,{article:choice.reference.code});
 }
 device.transformerKva=source?.kva??null;
 device.inputLink=settings.inputLink;
 device.supply=settings.supply;
 if(move&&project.columns.length)autoLayout(project);
 return device;
}
export function removeDevice(p,id){
 if(p.devices.find(d=>d.id===id)?.motorChain?.softStarterCopies?.length)
  throw Error('На плате есть резервные УПП. Удалите их перед удалением линии.');
 const panel=p.devices.find(d=>d.id===id)?.motorChain?.columnId;
 p.devices=p.devices.filter(d=>d.id!==id);
 p.columns.forEach(c=>c.devices=c.devices.filter(x=>x!==id));
 if(panel)for(const d of p.devices)if(d.motorChain?.pairWith===panel)delete d.motorChain.pairWith;
}
export function removeColumn(p,id){
 const c=p.columns.find(c=>c.id===id);
 if(!c)return p;
 const owner=motorOwner(p,c);if(owner)throw Error('Сначала переместите или удалите пусковую линию в карточке '+owner.name+'.');
 p.columns=p.columns.filter(x=>x!==c);
 if(!c.devices.length)return applyEngineeringSettings(p);
 return autoLayout(p);
}
function preserveDedicatedInput(p){
 const input=p.devices.find(d=>d.role==='incoming');
 const former=p.columns.find(c=>c.id===input?.columnId);
 if(former?.role==='incoming'&&eligibleSingleIncomer(p,input))former.keepSeparateInput=true;
}
// Check after accessory/engineering normalization, before committing to browser storage.
export function assertPlacementRetained(before,after){
 const byId=new Map(after.devices.map(d=>[d.id,d]));
 for(const d of before.devices){
  if(!d.columnId)continue;
  const now=byId.get(d.id);
  if(!now||['columnId','slot','lane','orientation'].some(key=>now[key]!==d[key]))
   throw Error('Добавление потребовало бы переместить '+d.name+'. Прежняя компоновка сохранена. Выберите другую раму.');
 }
}
// Incremental placement uses the same clearance and compatibility checks as a drop.
// Never pass an occupied column through pack(): its lane and slot numbers belong to the user.
export function placeAddedDevices(p,ids){
 if(!p.columns.length)return;
 preserveDedicatedInput(p);
 const reserved=ifmPlacement(p).rows;
 for(const id of ids){
  const d=p.devices.find(x=>x.id===id);
  if(!d||d.columnId||d.motorChain?.integrated)continue;
  const rule=moduleRule(d,p.settings.form),din=isModular(d);
  const gap=p.settings.form==='2b'&&rule.capacity>1?1:0;
  const hosts=p.columns.filter(c=>c.section===d.section&&!motorOwner(p,c)&&
    (c.role===d.role||d.role==='feeder'&&canAddIncomerFeeders(p,c)));
  let plan;
  // Fill matching plates across the section before using a new row.
  for(const join of [true,false]){
   if(join&&!din&&rule.capacity===1)continue;
   for(const c of hosts){
    const others=columnDevices(p,c);
    if(d.role!=='feeder'&&others.length)continue;
    if(d.frame==='ACB3'&&c.width<1200)continue;
    if(!c.mixedAcb1&&others.some(o=>o.frame.startsWith('ACB')!==d.frame.startsWith('ACB')))continue;
    const seats=join?[...new Set(others.filter(x=>x.id!==c.integratedIncomer&&rowKey(p,x)===rowKey(p,d)).map(x=>x.slot))].sort((a,b)=>a-b):
      Array.from({length:MOUNTING_MODULES-rule.m+1},(_,i)=>i);
    for(const slot of seats){
     if(!join&&others.some(x=>x.slot===slot))continue;
     if(reserved.some(r=>r.c.id===c.id&&slot-gap<r.slot+ifmLayout.rowModules&&slot+rule.m+gap>r.slot))continue;
     try{plan=checkMountingPosition(p,d,c,slot,[d]);}
     catch(error){if(!(error instanceof Error))throw error;continue;}
     if(din)plan.lane=Math.max(-1,...others.filter(x=>x.slot===plan.s).map(x=>x.lane))+1;
     break;
    }
    if(plan)break;
   }
   if(plan)break;
  }
  if(plan){commitMountingPosition(p,plan);continue;}
  const c=newColumn(p,d.role,d.section,d.frame==='ACB3'?1200:700);
  // Follow the centre/edge order without sorting any of the user's columns.
  const edges=p.settings.order==='edges'&&!p.columns.some(x=>x.sharedIncomers);
  const feedersFirst=(d.section===1)!==edges;
  const next=p.columns.findIndex(x=>columnRank(x)>columnRank(c)||
   (x.section===d.section&&x.role==='incoming'&&d.role==='feeder'&&feedersFirst));
  p.columns.splice(next<0?p.columns.length:next,0,c);
  c.devices=[id];placeRows(p,c);
  if(d.frame.startsWith('ACB'))d.slot=12;
 }
 normalizeColumns(p);
}

// Dry-run the whole batch against the same constraints as manual movement first.
export function placeInSelectedColumn(p,columnId,ids){
 const c=p.columns.find(x=>x.id===columnId);
 if(!c)throw Error('Колонна не найдена. Выберите раму ещё раз.');
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw Error('Выберите новые аппараты.');
 const devices=ids.map(id=>p.devices.find(d=>d.id===id));
 if(devices.some(d=>!d||d.columnId!=null||d.role!=='feeder'||c.role!=='feeder'&&!canAddIncomerFeeders(p,c)||c.section!==d.section))
  throw Error('Для отходящих аппаратов выберите раму своей секции.');
 const trial=clone(p),target=trial.columns.find(x=>x.id===columnId),slots=[];
 for(const id of ids){
  const d=trial.devices.find(x=>x.id===id),rule=moduleRule(d,trial.settings.form);
  const candidates=new Set();
  if(rule.capacity>1||isModular(d)){
   const compatible=columnDevices(trial,target).filter(x=>x.id!==target.integratedIncomer&&rowKey(trial,x)===rowKey(trial,d));
   for(const at of compatible.map(x=>x.slot).sort((a,b)=>a-b))candidates.add(at);
  }
  for(let at=0;at+rule.m<=MOUNTING_MODULES;at++)candidates.add(at);
  let plan,firstError;
  for(const at of candidates){
   try{plan=deviceMovePlan(trial,id,columnId,at);break;}
   catch(error){if(!(error instanceof Error))throw error;firstError??=error;}
  }
  if(!plan){
   if(firstError&&/по назначению|шинный отсек|предел аппаратов|для двух ACB1/i.test(firstError.message))throw firstError;
   const prefix=ids.length>1?'В этой раме помещается '+slots.length+' из '+ids.length+'. ':'';
   throw Error(prefix+columnLabel(p,c)+': нет свободного места для '+d.frame+' ('+rule.m+'М). Выберите другую раму или освободите место.');
  }
  slots.push(plan.s);
  commitMountingPosition(trial,plan);
 }
 preserveDedicatedInput(p);
 ids.forEach((id,index)=>moveDevice(p,id,columnId,slots[index]));
 return slots;
}
export function deviceMovePlan(p,id,columnId,slot){
 const d=p.devices.find(d=>d.id===id),c=p.columns.find(c=>c.id===columnId);
 if(!d||!c)throw Error('Аппарат или колонна отсутствует');
 return checkMountingPosition(p,d,c,slot,[d]);
}
function checkMountingPosition(p,d,c,slot,members,plate=false){
 const owner=motorOwner(p,c);
 if(members.some(x=>x.motorChain?.integrated)&&owner?.id!==d.id)
  throw Error('Выключатель установлен со стороны шин. Для переноса всей сборки потяните за верхнюю кромку рамы. Отдельно перенести выключатель можно после отключения «Пуск двигателя».');
 if(owner){
  if(owner.id!==d.id)throw Error('Плата подключена к '+owner.name+'. Перенесите '+owner.name+' или выберите свободную раму для '+d.name+'.');
  if(members.length!==1)throw Error('Перетащите отдельно '+d.name+', без общей монтажной платы.');
  const motorRow=motorDropPlan(p,d,c,slot);
  return {d,c,s:motorRow.slot,lane:0,members,plate,motorRow,modules:motorRow.motorChain.plateLayout?.qf?.m};
 }
 const others=columnDevices(p,c).filter(x=>!members.includes(x));
 const all=[...others,...members],sameSection=c.role==='feeder'&&all.every(member=>member.section===c.section);
 const mixed=sameSection&&mixedAcb1Feeder(all),stacked=sameSection&&stackedAcb1Feeder(all);
 const integrated=d.orientation==='horizontal'&&eligibleSingleIncomer(p,d)&&eligibleIncomerHost(p,c,d,others,{allowEmpty:true});
 const sharedFeeder=d.role==='feeder'&&canAddIncomerFeeders(p,c)&&
  members.every(q=>q.role==='feeder'&&q.section===c.section&&(canShareCcb(q)||isModular(q)));
 const sharedInput=(c.sharedIncomers||hasIncomerFeeders(p,c))&&d.role==='incoming'&&d.columnId===c.id;
 if(!integrated&&d.role==='incoming'&&p.columns.some(column=>column.integratedIncomer===d.id))
  throw Error('Место совмещённого ввода определяется стороной входа кабеля.');
 if(!sharedInput&&members.some(member=>member.role==='incoming'&&p.columns.some(column=>column.sharedIncomers&&column.devices.includes(member.id))))
  throw Error('Для раздельного размещения вводов переключите компоновку в настройках.');
 if(!integrated&&!sharedFeeder&&!sharedInput&&!mixed&&!stacked&&!acceptsDevice(c,d,others)){
  if(sameSection&&all.length===2&&all.every(member=>member.frame==='ACB1'))
   throw Error('Для двух ACB1 в одной колонне выберите вертикальную установку и одинаковый выход кабеля.');
  throw Error('Колонна не подходит по назначению, секции или типоразмеру.');
 }
 if(mixed&&c.compartments?.busRight!==undefined&&c.compartments.busRight!==mixedAcb1BusWidth&&
  (!mixedAcb1UsesLeft(p,c,all)||hasCompactCcbInputLayout(p)))
  throw Error('Для ACB1 и CCB задайте шинный отсек 200 мм справа или выберите «Авто».');
 const rule=moduleRule(d,p.settings.form),compact=p.settings.form==='2b'&&rule.capacity>1,din=isModular(d);
 if(!din&&!integrated&&p.settings.form==='2b'&&others.filter(x=>!isModular(x)&&x.id!==c.integratedIncomer).length+members.length>16&&
  (compact||others.some(x=>moduleRule(x,p.settings.form).capacity>1)))throw Error('Достигнут предел аппаратов в колонне 2b.');
 const s=Math.max(compact?1:0,Math.round(slot));
 if(sharedInput&&Math.round(slot)<0)throw Error('Выше первого монтажного модуля аппарат поставить нельзя.');
 if(!Number.isFinite(s)||s+rule.m>MOUNTING_MODULES-(compact?1:0))throw Error('Аппарат выходит за монтажную зону');
 if(sharedFeeder||sharedInput){
  const panel=avrAssemblyPlan(p),avr=panel?.columnId===c.id?panel:null;
  if(sharedFeeder){
   const firstFree=Math.max(0,avr?avr.slot+avr.modules:0,
    ...others.filter(x=>x.role==='incoming').map(x=>x.slot+moduleRule(x,p.settings.form).m));
   if(s-(compact?1:0)<firstFree)throw Error('Оставьте место для вводов, АВР и подключения под ними.');
   const end=s+rule.m+(compact?1:0);
   if(ifmPlacement(p).rows.some(row=>row.c.id===c.id&&s-(compact?1:0)<row.slot+ifmLayout.rowModules&&end>row.slot))
    throw Error('Эта зона занята рейкой IFM.');
  }else{
   const firstFree=Math.min(MOUNTING_MODULES,...others.filter(x=>x.role==='feeder').map(x=>avrEnvelope(p,x)[0]));
   if(s+rule.m>firstFree||avr&&(c.sharedIncomers?s+rule.m>avr.slot:s<avr.slot+avr.modules&&s+rule.m>avr.slot))
    throw Error('Ввод должен помещаться выше панели АВР и отходящих аппаратов.');
  }
 }
 const input=others.find(x=>x.id===c.integratedIncomer);
 if(input&&input.orientation!=='horizontal'&&(input.supply==='top'?s<input.slot+moduleRule(input,p.settings.form).m:s+rule.m>input.slot))
  throw Error('Эта зона нужна для ввода кабеля и подключения вводного автомата.');
 // The DIN row already reserves 1M on either side, including when
 // an individual breaker joins an existing rail next to a CCB row.
 const existingDin=din&&others.some(x=>x.slot===s&&isModular(x));
 if(!(din&&plate||existingDin)&&others.some(x=>!isModular(x)&&x.slot!==s&&(compact||moduleRule(x,p.settings.form).capacity>1)&&
  s<x.slot+moduleRule(x,p.settings.form).m+1&&s+rule.m+1>x.slot))
  throw Error('Для подключения оставьте между рядами минимум 1М');
 const overlaps=others.filter(x=>s<x.slot+moduleRule(x,p.settings.form).m&&s+rule.m>x.slot);
 if(overlaps.some(x=>integrated||plate||x.id===c.integratedIncomer||x.slot!==s||rowKey(p,x)!==rowKey(p,d))){
  if(din)throw Error(`Занятое место. Для DIN-ряда нужно ${rule.m}М, включая зазоры над платой и под ней.`);
  throw Error('Занятое место: выберите свободный ряд');
 }
 if(din){
  if([...members,...overlaps].reduce((sum,x)=>sum+modularContactSpan(p,x),0)>DIN_WIDTH)throw Error('На DIN-рейке недостаточно места');
 }else if(overlaps.length+members.length>rule.capacity)throw Error('Занятое место: выберите свободный ряд');
 const occupied=new Set(overlaps.map(x=>x.lane));let lane=0;
 while(occupied.has(lane))lane++;
 if(p.settings.smartPanel&&localIfmOnly(p)&&all.some(q=>hasIfmSelection(q,p))){
  // Test the target with the moved members already in place. A drop must
  // not silently evict either its own IFM or another breaker's whole rail.
  const ids=new Set(members.map(q=>q.id));
  const trial={...p,columns:p.columns.map(q=>({...q,devices:q.devices.filter(id=>!ids.has(id)).concat(q===c?[...ids]:[])})),
   devices:p.devices.map(q=>ids.has(q.id)?{...q,columnId:c.id,slot:s}:q)};
  const missing=ifmPlacement(trial).unplaced.filter(q=>q.columnId===c.id);
  if(missing.length&&missing.length>ifmPlacement(p).unplaced.filter(q=>q.columnId===c.id).length)throw Error(ifmSpaceError);
 }
 return {d,c,s,lane,members,integrated,plate,mixed};
}

// A manual inter-panel drop is not an invitation to repack the rest of the board.
// Keep the two incoming electrical identities, rotate only for the approved
// shared layout, and reserve the complete AVR envelope before proposing a row.
function sharedInputDrop(p,d,c,slot){
 const origin=p.columns.find(x=>x.id===d.columnId);
 const fail=error=>({d,c,s:slot,error});
 const other=columnDevices(p,c).find(x=>x.role==='incoming');
 if(p.settings.scheme!=='two-one'||!other||d.section!==1||other.section!==1||c.section!==1||origin?.section!==1)
  return fail('Совместить можно два ввода одной секции. Перенос между электрическими секциями не меняет схему.');
 if(origin.role!=='incoming'||c.devices.length!==1||origin.devices.length!==1||
    c.devices[0]!==other.id||origin.devices[0]!==d.id||other.id===d.id||other.columnId!==c.id||
    [c,origin].some(x=>x.width!==sharedIncomerLayout.frameWidth||x.sharedIncomers||x.integratedIncomer||motorOwner(p,x)))
  return fail('Нужны две вводные рамы 700 мм, по одному автомату в каждой.');
 const bays={busLeft:sharedIncomerLayout.busWidth,busRight:0,cableLeft:0,cable:p.settings.service==='rear'?0:sharedIncomerLayout.cableWidth};
 if([c,origin].some(x=>Object.entries(x.compartments??{}).some(([k,v])=>k in bays&&v!==bays[k])))
  return fail('Отсеки заданы вручную. Для общей вводной рамы переключите отсеки в режим «Авто».');
 const devices=[other,d];
 if(devices.some(q=>!/^CCB(100|160|250|400|630)$/.test(q.frame)||q.kind!=='breaker'))
  return fail('Общая вводная рама рассчитана на два автоматических выключателя CCB100–630. Для воздушного выключателя нужна своя рама.');
 if(devices.some(q=>q.customSize||q.upstream))
  return fail('Для общей рамы нужны штатные габариты CCB без аппарата перед вводом.');
 if(devices.some(q=>q.inputLink&&q.inputLink!=='cable'))
  return fail('Для общей рамы оба ввода должны быть кабельными. Ввод шинопроводом остаётся в своей раме.');
 const bus=mainBus(p);
 if(bus?.rows!==sharedIncomerLayout.mainBusRows)
  return fail('Общая рама двух вводов рассчитана на однорядные главные шины.');
 const next=devices.map(q=>({...q,orientation:'horizontal',mount:q.mount==='drawout'?'fixed':q.mount}));
 const inputs=sharedInputGroup({settings:{...p.settings,incomerAssembly:'auto'},devices:p.devices.map(q=>next.find(x=>x.id===q.id)??q)},bus);
 if(!inputs)return fail('Установите два CCB стационарного или втычного исполнения с кабельным вводом.');
 const heights=next.map(q=>moduleRule(q,p.settings.form).m);
 const reserve=p.settings.avr?sharedIncomerLayout.avrModules:0;
 const limit=MOUNTING_MODULES-reserve;
 const [fixed,moving]=heights;
 const refit=next.filter((q,i)=>devices[i].mount!==q.mount).map(q=>q.id);
 const rotate=next.filter((q,i)=>devices[i].orientation!==q.orientation).map(q=>q.id);
 if(!Number.isFinite(slot)||fixed+moving>limit)return fail('Недостаточно места для двух вводов и панели АВР.');
 // Preserve the host position whenever possible. A tie goes below the host.
 const desired=Math.max(0,Math.min(limit-moving,Math.round(slot)));
 const host=Math.max(0,Math.min(limit-fixed,Math.round(other.slot)));
 const candidates=[];
 for(let a=0;a+fixed<=limit;a++){
  const up=Math.min(desired,a-moving),down=Math.max(desired,a+fixed);
  for(const s of [down,up])if(s>=0&&s+moving<=limit)candidates.push({a,s});
 }
 candidates.sort((x,y)=>Math.abs(x.a-host)-Math.abs(y.a-host)||Math.abs(x.s-desired)-Math.abs(y.s-desired));
 if(!candidates.length)return fail('Не удалось разместить обе монтажные платы без перекрытий.');
 const {a,s}=candidates[0];
 return {d,c,s,slot,join:{other:other.id,hostSlot:a,source:origin.id,refit,rotate,avrSlot:reserve?Math.max(a+fixed,s+moving):null}};
}
function placeInputDrop(p,drop){
 const {d,c,s,join}=drop;
 const target=p.columns.find(x=>x.id===c.id);
 const host=p.devices.find(x=>x.id===join.other),moving=p.devices.find(x=>x.id===d.id);
 for(const q of [host,moving]){
  if(join.refit.includes(q.id))q.mount='fixed';
  Object.assign(q,{columnId:target.id,lane:0,slot:q===host?join.hostSlot:s,orientation:'horizontal'});
 }
 target.sharedIncomers=true;
 target.devices=[host,moving].sort((a,b)=>a.slot-b.slot).map(q=>q.id);
 delete target.avrManualSlot;delete target.avrManual;
 if(join.avrSlot!==null)target.avrSlot=join.avrSlot;else delete target.avrSlot;
 p.settings.incomerAssembly='auto';
 p.columns=p.columns.filter(x=>x.id!==join.source);
 for(const e of p.smartExtras??[])if(e.panelId===join.source)e.panelId=target.id;
 if(needsSharedLayout(p))throw Error('Размещение изменилось. Повторите перенос.');
 planRisers(p);
}

// A draw-out set is a real BOM change, not a graphics option. Compare exact
// per-device components using stable IDs (display names can be identical).
export function reviewDeviceDrop(p,drop){
 if(drop?.error)throw Error(drop.error);
 if(!drop?.join)return '';
 const {join}=drop,next=clone(p);
 placeInputDrop(next,drop);
 const beforeUnplaced=new Set(ifmPlacement(p).unplaced.map(q=>q.id));
 if(ifmPlacement(next).unplaced.some(q=>!beforeUnplaced.has(q.id)))
  throw Error('Для общей рамы не остаётся места под рейку IFM.');
 const prompts=[];
 if(join.refit.length){
  const before=equipmentRows(clone(p)),after=equipmentRows(next);
  const items=(rows,id)=>rows.filter(r=>r.positionId===id);
  for(const id of join.refit){
   const q=p.devices.find(x=>x.id===id),adjusted=next.devices.find(x=>x.id===id);
   const from=article(q),to=article(adjusted),old=items(before,id),replacement=items(after,id);
   const invalid=()=>{throw Error(q.name+': не удалось подтвердить замену выдвижного комплекта. Проверьте исполнение и артикул в карточке ввода.');};
   if(!from?.code||!to?.code||from.code!==to.code||to.baseMount!=='fixed'||q.article&&q.article!==from.code||
      q.mount!=='drawout'||adjusted.mount!=='fixed'||old[0]?.ref!==from.code||replacement[0]?.ref!==to.code||
      [...old,...replacement].some(x=>!x.ref||x.ref==='Уточнить'||!Number.isFinite(x.qty)))invalid();
   const removed=old.filter(x=>/^SPC-(DOK|A9PF-|A9PM-|A9PS-)/.test(x.ref));
   if(removed.some(r=>r.orderConfirmed===false)||removed.filter(r=>r.ref.startsWith('SPC-DOK')&&r.qty===1).length!==1)invalid();
   const key=rows=>JSON.stringify(rows.map(r=>[r.ref,r.qty,r.unit,r.orderConfirmed]).sort());
   // ULP routing is recalculated from actual positions. Never turn its
   // provisional cable length into a confirmed purchase part.
   const cord=r=>/^SPC-CCBCORD-(0\.35|1\.3|3)$/.test(r.ref);
   const fromCord=old.filter(cord),toCord=replacement.filter(cord);
   if(fromCord.length!==toCord.length||fromCord.length>1||fromCord.concat(toCord).some(r=>r.qty!==1))invalid();
   if(key(old.filter(r=>!removed.includes(r)&&!cord(r)))!==key(replacement.filter(r=>!cord(r))))invalid();
   if(fromCord[0]?.ref!==toCord[0]?.ref)prompts.push(q.name+' ['+id+'] · ULP по новой трассе: '+fromCord[0].ref+' → '+toCord[0].ref+' (расчётная длина).');
   prompts.push(q.name+' ['+id+'] · '+q.rating+' А, '+q.poles+'P\n'+
    'Выдвижной '+from.code+' → стационарный '+to.code+'.\n'+
    'Снять из комплектации: '+removed.map(r=>r.ref+' × '+r.qty).join(', ')+'.');
  }
 }
 if(join.rotate.length)prompts.push('Повернуть горизонтально: '+join.rotate.map(id=>p.devices.find(q=>q.id===id).name+' ['+id+']').join(', ')+'.');
 if(!prompts.length)return '';
 return ['Объединить два ввода в одной раме 700 мм?',...prompts,
  'Номиналы, расцепители и отключающая способность сохранятся. Отмена оставит обе рамы без изменений.'].join('\n\n');
}

// Strict slot setters remain strict. Only pointer transfers to another panel
// can snap to a neighbouring free row, using the very same placement validator.
export function deviceDragPlan(p,d,c,slot,plate=false,{snap=true}={}){
 if(!d||!c)return {d,c,s:slot,error:'Сначала выберите аппарат и колонну для переноса.'};
 const cross=d.columnId!==c.id;
 if(cross&&d.role==='incoming'&&c.role==='incoming'&&c.devices.length)
  return sharedInputDrop(p,d,c,slot);
 const checked=s=>{
  try{return plate?mountingPlateMovePlan(p,d.id,c.id,s):deviceMovePlan(p,d.id,c.id,s);}
  catch(e){return {d,c,s,error:e.message};}
 };
 const initial=plate||!snap?checked(slot):deviceDropPlan(p,d,c,slot);
 if(!cross&&snap&&initial.error===ifmSpaceError){
  for(let offset=1;offset<=ifmLayout.rowModules;offset++)for(const s of [slot-offset,slot+offset]){
   const next=checked(s);
   if(!next.error&&next.s!==d.slot)return next;
  }
 }
 if(!initial.error||!snap||!cross||d.role!=='feeder'||d.section!==c.section||
   !Number.isFinite(slot)||d.motorChain?.integrated||motorOwner(p,c)||c.role!=='feeder'&&!canAddIncomerFeeders(p,c))return initial;
 const rows=Array.from({length:MOUNTING_MODULES},(_,i)=>i);
 rows.sort((a,b)=>Math.abs(a-slot)-Math.abs(b-slot)||b-a);
 for(const s of rows){
  const result=checked(s);
  if(!result.error)return result;
 }
 return initial;
}
export function commitDeviceDrop(p,drop,approval=''){
 if(drop.error)throw Error(drop.error);
 if(!drop.join)return (drop.plate?moveMountingPlate:moveDevice)(p,drop.d.id,drop.c.id,drop.s);
 const d=p.devices.find(q=>q.id===drop.d.id),c=p.columns.find(x=>x.id===drop.c.id);
 if(!d||!c)throw Error('Состав вводов изменился. Повторите перенос.');
 const current=sharedInputDrop(p,d,c,drop.slot);
 if(current.error||current.s!==drop.s||JSON.stringify(current.join)!==JSON.stringify(drop.join))
  throw Error(current.error||'Размещение изменилось. Повторите перенос.');
 if(reviewDeviceDrop(p,current)!==approval)throw Error('Подтвердите изменение исполнения вводов.');
 placeInputDrop(p,current);
}

export function deviceDropPlan(p,d,c,slot){
 const rule=moduleRule(d,p.settings.form),slots=new Set();
 if(rule.capacity>1||isModular(d)){
  const key=rowKey(p,d);
  const nearby=columnDevices(p,c).filter(x=>x.id!==d.id&&x.id!==c.integratedIncomer&&
   (c.id!==d.columnId||x.slot!==d.slot)&&Math.abs(x.slot-slot)<=Math.floor(rule.m/2)&&rowKey(p,x)===key);
  nearby.sort((a,b)=>Math.abs(a.slot-slot)-Math.abs(b.slot-slot));
  for(const x of nearby)slots.add(x.slot);
 }
 slots.add(slot);
 if(isModular(d))for(const delta of [-1,1,-2,2])
  if(c.id!==d.columnId||slot+delta!==d.slot)slots.add(slot+delta);
 let error;
 for(const candidate of slots){
  try{return deviceMovePlan(p,d.id,c.id,candidate);}
  catch(e){error??=e.message;}
 }
 return {d,c,s:slot,error};
}
export function moveDevice(p,id,columnId,slot){
 commitMountingPosition(p,deviceMovePlan(p,id,columnId,slot));
}
export function mountingPlateMovePlan(p,id,columnId,slot){
 const d=p.devices.find(d=>d.id===id),c=p.columns.find(c=>c.id===columnId);
 const source=p.columns.find(x=>x.id===d?.columnId);
 if(!d||!c||!source)throw Error('Монтажная плата или колонна отсутствует.');
 const members=columnDevices(p,source).filter(x=>x.slot===d.slot).sort((a,b)=>a.lane-b.lane);
 return checkMountingPosition(p,d,c,slot,members,true);
}
export function moveMountingPlate(p,id,columnId,slot){
 commitMountingPosition(p,mountingPlateMovePlan(p,id,columnId,slot));
}
function commitMountingPosition(p,{d,c,s,lane,members,integrated,plate,mixed,motorRow}){
 if(motorRow){
  d.motorChain=motorRow.motorChain;d.orientation=motorRow.orientation;
  syncMotorColumns(p);planRisers(p);normalizeColumns(p);
  return;
 }
 const source=p.columns.find(x=>x.id===d.columnId);
 if(source!==c){
  for(const column of [source,c]){
   if(column?.role==='feeder')column.feederBayProfile??=directAcbFeeder(p,column)?'bare':'distribution';
  }
 }
 const ids=new Set(members.map(member=>member.id));
 const previousAvr=c.role==='incoming'&&d.role==='feeder'&&!c.sharedIncomers?separateAvrPlan(p):null;
 for(const x of p.columns)x.devices=x.devices.filter(id=>!ids.has(id));
 if(integrated){
  if(source&&source!==c){
   delete source.integratedIncomer;
   if(source.role==='incoming'&&!source.devices.length)p.columns=p.columns.filter(x=>x!==source);
  }
  c.integratedIncomer=d.id;
 }
 if(mixed){
  c.mixedAcb1=true;
  c.feederBayProfile='mixed';
 }
 for(const member of members){
  c.devices.push(member.id);
  Object.assign(member,{columnId:c.id,slot:s,lane:plate?member.lane:lane});
 }
 // A legacy join leaves the old gap when its two incomers are raised
 // independently. Follow them until the user positions the assembly.
 if(c.sharedIncomers&&d.role==='incoming'&&Number.isInteger(c.avrSlot)&&!c.avrManual){
  const top=avrMoveOptions(p,c.id)?.slots[0];
  if(Number.isInteger(top)&&top<c.avrSlot)c.avrSlot=top;
 }
 if(previousAvr?.columnId===c.id)c.avrManualSlot=previousAvr.slot;
 if(c.role==='incoming'||source?.role==='incoming')planRisers(p);
}
export function repositionEditedDevice(p,d,before){
 if(d.motorChain?.integrated)return applyEngineeringSettings(p);
 const current=p.columns.find(c=>c.id===before.columnId);
 if(!current)return;
 if(current.sharedIncomers&&d.role==='incoming'||before.role!==d.role||before.section!==d.section||d.role==='tie'||
  d.role==='incoming'&&(ccbInputGroup(p)||current.devices.length>1&&!current.integratedIncomer))return autoLayout(p);
 if(d.role==='incoming'){
  if(d.frame==='ACB3'&&current.width<1200&&!current.integratedIncomer)current.width=1200;
  return applyEngineeringSettings(p);
 }
 const candidates=[current,...p.columns.filter(c=>c!==current&&c.role==='feeder'&&c.section===d.section)];
 const slots=Array.from({length:MOUNTING_MODULES},(_,i)=>i).sort((a,b)=>Math.abs(a-before.slot)-Math.abs(b-before.slot));
 for(const c of candidates){
  if(motorOwner(p,c)||d.frame==='ACB3'&&c.width<1200)continue;
  const others=columnDevices(p,c).filter(x=>x.id!==d.id);
  const members=[...others,d];
  if(!acceptsDevice(c,d,others)&&!canAddIncomerFeeders(p,c)&&!(c.role==='feeder'&&c.section===d.section&&
   (mixedAcb1Feeder(members)||stackedAcb1Feeder(members))))continue;
  for(const slot of slots){
   try{moveDevice(p,d.id,c.id,slot);return;}catch(e){if(!(e instanceof Error))throw e;}
  }
 }
 const own=newColumn(p,'feeder',d.section,d.frame==='ACB3'?1200:700);
 current.devices=current.devices.filter(id=>id!==d.id);
 own.devices=[d.id];
 if(current.devices.length)p.columns.splice(p.columns.indexOf(current)+1,0,own);
 else p.columns.splice(p.columns.indexOf(current),1,own);
 placeRows(p,own);
 if(d.frame.startsWith('ACB'))d.slot=12;
}
export function updateEditedAccessories(p,d,before){
 if(p.settings.scheme==='one'&&d.role==='incoming'&&before.motor&&!d.motor&&
  before.of===2&&d.of===2&&!d.ofManual&&!before.avrDefaults)d.of=0;
}
export function overfilledModularRails(p){
 for(const c of p.columns){
  const spans=new Map();
  for(const d of columnDevices(p,c))if(isModular(d)){
   const width=(spans.get(d.slot)??0)+modularContactSpan(p,d);
   if(width>DIN_WIDTH)return true;
   spans.set(d.slot,width);
  }
 }
 return false;
}
// Accessory widths must not collapse, reorder or rename existing cabinet columns.
export function repackModularRails(p){
 const changes=[];
 for(const c of [...p.columns]){
  const original=columnDevices(p,c),slots=new Map();
  for(const d of original)if(isModular(d)){
   if(!slots.has(d.slot))slots.set(d.slot,[]);
   slots.get(d.slot).push(d);
  }
  if(![...slots.values()].some(list=>list.reduce((sum,d)=>sum+modularContactSpan(p,d),0)>DIN_WIDTH))continue;
  const usable=(slot,m)=>{
   if(slot<0||slot+m>MOUNTING_MODULES)return false;
   if(c.role==='incoming'){
    const panel=avrAssemblyPlan(p);
    if(panel?.columnId===c.id&&slot<panel.slot+panel.modules)return false;
    if(original.some(d=>d.role==='incoming'&&slot<d.slot+moduleRule(d,p.settings.form).m))return false;
    if(ifmPlacement(p).rows.some(r=>r.c.id===c.id&&slot<r.slot+ifmLayout.rowModules&&slot+m>r.slot))return false;
   }
   const input=original.find(x=>x.id===c.integratedIncomer);
   if(input&&input.orientation!=='horizontal'&&(input.supply==='top'?
     slot<input.slot+moduleRule(input,p.settings.form).m:slot+m>input.slot))return false;
   return columnDevices(p,c).every(d=>slot+m<=d.slot||slot>=d.slot+moduleRule(d,p.settings.form).m);
  };
  let insertAt=p.columns.indexOf(c)+1;
  for(const [slot,list] of [...slots].sort(([x],[y])=>x-y)){
   const sorted=[...list].sort((a,b)=>a.lane-b.lane);
   if(sorted.reduce((sum,d)=>sum+modularContactSpan(p,d),0)<=DIN_WIDTH)continue;
   const groups=[];let used=0;
   for(const d of sorted){
    const width=modularContactSpan(p,d);
    if(!groups.length||used+width>DIN_WIDTH){groups.push([]);used=0;}
    groups.at(-1).push(d);used+=width;
   }
   groups[0].forEach((d,lane)=>{d.lane=lane;});
   for(const list of groups.slice(1)){
    const h=Math.max(...list.map(d=>moduleRule(d,p.settings.form).m));
    const moving=new Set(list.map(d=>d.id));
    const saved=c.devices;
    c.devices=saved.filter(id=>!moving.has(id));
    const preferred=[...Array.from({length:Math.max(0,MOUNTING_MODULES-slot-1)},(_,i)=>slot+i+1),
     ...Array.from({length:slot},(_,i)=>slot-i-1)];
    const pSlot=preferred.find(x=>usable(x,h));
    if(pSlot!==undefined){
     c.devices=saved;
     for(const [lane,d] of list.entries())Object.assign(d,{slot:pSlot,lane});
     changes.push({columnId:c.id,slot:pSlot,ids:[...moving]});
    }else{
     const forwarded=list.filter(d=>d.role==='feeder');
     if(forwarded.length){
      const f=newColumn(p,'feeder',forwarded[0].section,c.width);
      f.devices=forwarded.map(d=>d.id);p.columns.splice(insertAt++,0,f);placeRows(p,f);
      changes.push({columnId:f.id,slot:0,ids:f.devices});
     }
     for(const d of list)if(d.role!=='feeder')Object.assign(d,{columnId:null,slot:0,lane:0});
    }
   }
  }
 }
 normalizeColumns(p);
 return changes;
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
   const din=isModular(row[0]),left=mainFrameX(c),center=left+c.width/2;
   const rear=din?COMMON_FACE_DEPTH+Math.max(...row.map(d=>deviceSize(d)[2])):0;
   let railX=center-DIN_WIDTH/2;
   for(const [index,d] of row.entries()){
    const rule=moduleRule(d,p.settings.form),size=deviceSize(d);
    const y=1900-d.slot*50-rule.m*25,slotHeight=rule.m*50;
    if(din){
     const base=modularSpan(d),span=modularContactSpan(p,d),bodyLeft=railX+(span-base);
     result.push({d,c,size,x:bodyLeft+base/2,y,z:rear-size[2]/2,slotHeight,rule,
      modularContacts:modularContactBodies(p,d,bodyLeft)});
     railX+=span;
     continue;
    }
    const x=d.motorChain?.inline?left+c.width/2-150:
     rule.capacity>1&&!d.motorChain?.integrated&&d.id!==c.integratedIncomer?left+100+size[0]/2+d.lane*size[0]:left+c.width*(index+.5)/row.length;
    // Change the placement itself so terminal positions, copper paths, 2D
    // projections and all 3D representations use the same depth.
    const board=d.motorChain?.integrated&&d.columnId===c.id&&d.role==='feeder'&&
     d.frame.startsWith('CCB')&&d.kind==='breaker'&&!d.upstream&&c.devices.length===1&&motorBoardProfile(c,d);
    if(board){
     if(d.frame==='CCB250'&&d.poles===3&&!d.customSize)size[2]=124.85;
     result.push({d,c,size,x,y,z:board.motorPlane-size[2]/2,slotHeight,rule,motorBoard:board});
     continue;
    }
    const z=p.settings.form==='2b'?COMMON_FACE_DEPTH-faceDepth({z:0,frame:d.frame,poles:d.poles,dep:size[2]}):180;
    result.push({d,c,size,x,y,z,slotHeight,rule,...ccbGroupPose(p,d,c)});
   }
  }
 }
 return result;
}
// One assembly occupies three 3M plates. Position is a 50 mm slot, not
// screen coordinates: geometry, model persistence and CAD use this value.
function hasIncomerFeeders(p,c){
 return c?.role==='incoming'&&!c.sharedIncomers&&columnDevices(p,c).some(d=>d.role==='feeder');
}
export function canAddIncomerFeeders(p,c){
 if(!c||c.role!=='incoming'||c.width!==sharedIncomerLayout.frameWidth||p.settings.scheme!=='two-one')return false;
 if(c.sharedIncomers)return true;
 const input=columnDevices(p,c).find(d=>d.role==='incoming');
 if(!input||!/^CCB(100|160|250|400|630)$/.test(input.frame)||input.orientation!=='horizontal'||
    input.customSize||input.upstream||input.inputLink==='busway'||mainBus(p)?.rows!==1||
    c.compartments?.busLeft===0||c.compartments?.cableLeft||p.settings.service==='front'&&c.compartments?.cable===0)return false;
 return hasIncomerFeeders(p,c)||separateAvrPlan(p)?.columnId===c.id;
}
function avrEnvelope(p,d){
 const rule=moduleRule(d,p.settings.form),h=rule.m*50,body=deviceSize(d)[1];
 const pad=Math.max(rule.capacity>1?1:0,Math.ceil(Math.max(0,body+(rule.capacity>1?160:0)-h)/100));
 const upper=d.upstream?Math.max(pad,Math.ceil((body/2+125-h/2)/50)):pad;
 return [d.slot-upper,d.slot+rule.m+pad];
}
function avrSlots(p,c,extra=[]){
 const modules=sharedIncomerLayout.avrModules,ds=columnDevices(p,c);
 const occupied=ds.map(d=>avrEnvelope(p,d)).concat(extra);
 const reserve=mainBus(p)?.rows>1?4:0;
 const start=c.sharedIncomers?Math.max(reserve,...ds.filter(d=>d.role==='incoming').map(d=>avrEnvelope(p,d)[1])):reserve;
 const end=Math.min(MOUNTING_MODULES-reserve,...ds.filter(d=>d.role==='feeder').map(d=>avrEnvelope(p,d)[0]));
 const slots=[];
 for(let s=start;s+modules<=end;s++)if(occupied.every(([a,b])=>s+modules<=a||s>=b))slots.push(s);
 return slots;
}
export function avrAssemblyPlan(p){
 if(!p.settings.avr||p.settings.scheme!=='two-one')return null;
 const shared=p.columns.find(c=>c.sharedIncomers);
 if(!shared)return separateAvrPlan(p);
 if(!Number.isInteger(shared.avrSlot))return null;
 const title=String(p.survey?.avrType??'').trim();
 return {columnId:shared.id,slot:shared.avrSlot,modules:sharedIncomerLayout.avrModules,
  label:!title||title==='Systeme PLC'?'SystemePLC':title};
}
export function avrMoveOptions(p,columnId){
 const panel=avrAssemblyPlan(p);
 if(!panel?.columnId||panel.columnId!==columnId)return null;
 const c=p.columns.find(q=>q.id===columnId);
 const rails=ifmPlacement(p).rows.filter(r=>r.c.id===c.id).map(r=>[r.slot,r.slot+ifmLayout.rowModules]);
 const slots=avrSlots(p,c,rails);
 const below=panel.slot+panel.modules;
 const ds=columnDevices(p,c),intervals=ds.map(d=>avrEnvelope(p,d)).concat(rails).sort((a,b)=>a[0]-b[0]);
 let freeBelow=0,cursor=below;
 for(const [a,b] of intervals){freeBelow=Math.max(freeBelow,a-cursor);cursor=Math.max(cursor,b);}
 freeBelow=Math.max(freeBelow,MOUNTING_MODULES-cursor);
 const rows=new Map();
 for(const d of ds.filter(q=>q.role==='feeder'&&q.slot>=below)){
  const {capacity}=moduleRule(d,p.settings.form);
  if(capacity>1)rows.set(d.slot,(rows.get(d.slot)??capacity)-1);
 }
 const spareCcb=[...rows.values()].reduce((sum,n)=>sum+Math.max(n,0),0);
 return {...panel,c,slots,freeBelow,spareCcb};
}
export function moveAvrAssembly(p,columnId,slot){
 const plan=avrMoveOptions(p,columnId);
 if(!plan)throw Error('Выберите панель АВР на вводной раме.');
 if(!Number.isInteger(slot)||!plan.slots.includes(slot))
  throw Error('Для АВР нужны 9М без пересечения с вводами, отходящими аппаратами и рейкой IFM.');
 if(plan.c.sharedIncomers){plan.c.avrSlot=slot;plan.c.avrManual=true;}
 else plan.c.avrManualSlot=slot;
 return slot;
}

// Two independent incomers feeding one section have no tie cubicle.
// Resolve one nine-module assembly, never a third breaker or a second PLC.
// Recompute on move/load so no cached slot can cover an apparatus or an IFM.
export function separateAvrPlan(p){
 if(!p.settings.avr||p.settings.scheme!=='two-one'||p.columns.some(c=>c.sharedIncomers))return null;
 const inputs=p.devices.filter(d=>d.role==='incoming');
 const hosts=inputs.map(d=>p.columns.find(c=>c.id===d.columnId&&c.devices.includes(d.id)&&c.role==='incoming'));
 if(inputs.length!==2||hosts.some(c=>!c)||hosts[0]===hosts[1])return {reason:'АВР: разместите оба вводных аппарата.'};
 const profile=buildSmartAvrProfile(p),chosen=profile.controller;
 const manual=profile.enabled&&(profile.controllers.length||(p.settings.smartAvrController??'auto')!=='auto');
 if(manual&&!chosen.panelId)return {reason:'АВР: назначьте одному контроллеру вводную колонну.'};
 const modules=sharedIncomerLayout.avrModules;
 const options=manual?hosts.filter(c=>c.id===chosen.panelId):hosts.slice().reverse();
 options.sort((a,b)=>Number(Number.isInteger(b.avrManualSlot))-Number(Number.isInteger(a.avrManualSlot)));
 const value=String(p.survey?.avrType??'').trim();
 const label=chosen.panelId?chosen.label:(!value||value==='Systeme PLC'?'SystemePLC':value);
 for(const c of options){
  if(c.width<sharedIncomerLayout.frameWidth||motorOwner(p,c))continue;
  const free=avrSlots(p,c);
  if(free.includes(c.avrManualSlot))return {columnId:c.id,slot:c.avrManualSlot,modules,label};
  if(!free.length)continue;
  // Prefer the side opposite the cable entry for vertical incomers.
  const input=inputs[hosts.indexOf(c)],above=input.orientation==='vertical'&&input.supply==='top';
  const slot=(above?free.find(s=>s>=input.slot):undefined)??free[0];
  return {columnId:c.id,slot,modules,label};
 }
 return {reason:'АВР не размещён: освободите 9М (450 мм) подряд в одной вводной колонне.'};
}
// Existing legacy projects retain the section-wide fallback unless explicitly changed.
const localIfmOnly=p=>!(p.settings.smartRemoteIfm??(p.settings.smartRtuMode!=='column'));
// A 12-IFM jumper group is not a DIN rail. Both routing policies use the
// physical width, gaps between groups and the configured reserve.
const railCapacityFor=p=>p.settings.smartPanel?
 ifmRailCapacity(p.settings.smartReservePct??20):ifmLayout.groupCapacity;
const ifmSpaceError='В колонне не остаётся 3М для собственной рейки IFM. Освободите место или разрешите вынос IFM в настройках умного щита.';
export function ifmPlacement(p,avrPanel=separateAvrPlan(p)){
 const enabled=p.devices.filter(d=>hasIfmSelection(d,p)),rows=[],unplaced=[];
 if(!enabled.length)return {rows,unplaced};
 const {rowModules}=ifmLayout,rowCapacity=railCapacityFor(p),lowest=MOUNTING_MODULES-rowModules;
 const slots=[lowest,0,...Array.from({length:lowest-1},(_,i)=>lowest-1-i)];
 const occupied=new Map();
 for(const c of p.columns){
  const intervals=columnDevices(p,c).map(d=>{
   const rule=moduleRule(d,p.settings.form),end=d.slot+rule.m;
   if(c.integratedIncomer===d.id&&d.orientation!=='horizontal')return d.supply==='top'?[0,end]:[d.slot,MOUNTING_MODULES];
   const gap=p.settings.form==='2b'&&!isModular(d)&&rule.capacity>1?1:0;
   return [d.slot-gap,end+gap];
  });
  if(p.settings.avr&&c.sharedIncomers&&Number.isInteger(c.avrSlot))intervals.push([c.avrSlot,c.avrSlot+sharedIncomerLayout.avrModules]);
  if(c.id===avrPanel?.columnId)intervals.push([avrPanel.slot,avrPanel.slot+avrPanel.modules]);
  occupied.set(c,intervals);
 }
 const order=new Map(p.columns.map((c,i)=>[c.id,i])),pending=[];
 const hosts=p.columns.filter(c=>!motorOwner(p,c)&&!directAcbFeeder(p,c));
 // Fill each home panel first. Physical sequence, not creation order, sets the
 // sequence of the one-to-one cords. Do not sort the project device array.
 enabled.sort((a,b)=>(order.get(a.columnId)??Infinity)-(order.get(b.columnId)??Infinity)||a.slot-b.slot||a.lane-b.lane);
 function place(d,c){
   if(!c||c.section!==d.section)return false;
   const existing=rows.find(row=>row.c===c&&row.devices.length<rowCapacity);
   if(existing){existing.devices.push(d);return true;}
   const intervals=occupied.get(c);
   const slot=slots.find(s=>intervals.every(([from,to])=>s+rowModules<=from||s>=to));
   if(slot===undefined)return false;
   intervals.push([slot,slot+rowModules]);
   rows.push({c,slot,devices:[d]});
   return true;
 }
 for(const d of enabled)if(!place(d,hosts.find(c=>c.id===d.columnId)))pending.push(d);
 for(const d of pending){
  const origin=order.get(d.columnId);
  const distance=c=>Math.abs(order.get(c.id)-origin);
  if(origin==null||localIfmOnly(p)||![...hosts].sort((a,b)=>distance(a)-distance(b)).some(c=>place(d,c)))unplaced.push(d);
 }
 // In an IFM-only panel keep the right side clear for the gateway uplink.
 // Mixed panels need the left side for the dry contact fan.
 // Keep the banks in one section facing the same way when a long bank
 // replaces a remote group. Other legacy sections keep their original order.
 const multiGroup=new Set(rows.filter(r=>r.devices.length>ifmLayout.groupCapacity).map(r=>r.c.section));
 for(const row of rows){
  if(p.settings.smartRtuMode!=='column'&&!multiGroup.has(row.c.section))continue;
  const middle=row.devices.some(d=>d.slot>row.slot);
  if(row.devices.every(d=>d.columnId===row.c.id)&&row.devices.some(d=>d.slot<row.slot)&&
    (middle||!columnDevices(p,row.c).some(d=>isModular(d)||d.frame==='SD'||d.motor||d.smartTuWired)))
   row.devices.sort((a,b)=>Number(a.slot>row.slot)-Number(b.slot>row.slot)||b.slot-a.slot||a.lane-b.lane);
 }
 return {rows,unplaced};
}
// Routing uses the order on the rail, independently of X. Only after routing
// can we place the visual gaps and split the supply rows at the same joints.
function groupIfmRows(p,placement,{supplies=false}={}){
 const {width,groupCapacity}=ifmLayout;
 const assigned=new Map(),jumpers=new Map();
 // A compact rail has no spare gap to position. Only the BOM needs its
 // segment boundaries. Avoid routing twice on ordinary cabinet projections.
 if(p.settings.smartPanel&&placement.rows.some(r=>r.devices.length>(supplies?1:groupCapacity))){
  const net=planSmartNetwork(p,signalSchedule(p,placement));
  for(const n of net.nodes)if(n.kind==='ifm'&&n.segmentId)assigned.set(n.deviceId,n.id);
  for(const e of net.links)if(e.jumper)jumpers.set(e.from,e.to);
 }
 return placement.rows.map(row=>{
  const groups=[],bank=[];
  for(const [i,d] of row.devices.entries()){
   const prev=assigned.get(row.devices[i-1]?.id),next=assigned.get(d.id);
   // Unassigned spans retain the mechanical limit without inventing links.
   const together=(!prev&&!next)||(prev&&next&&jumpers.get(prev)===next);
   if(!i||!together||groups.at(-1).length>=groupCapacity)groups.push([]);
   groups.at(-1).push(d.id);
   bank.push(groups.length-1);
  }
  // Redistribute only the existing mechanical allowance. Expanding a short
  // rail can evict IO200 or a gateway already mounted at the right end.
  const last=row.devices.length-1,space=ifmOffset(last)-last*width;
  const offsets=bank.map((group,i)=>i*width+Math.round(space*group/Math.max(1,groups.length-1)));
  return {...row,supplyGroups:groups,offsets};
 });
}
// Shared solid records: millimetres, X width, Y height, Z depth. No screen exaggeration of copper.
export function buildGeometry(p,{diagramOverflow=false}={}){
 const routing=planRisers(p),solids=[],routes=[],bus=mainBus(p),n=p.settings.neutral?4:3,D=p.settings.depth;
 const box=(category,id,x,y,z,w,h,dep,extra={})=>{if([x,y,z,w,h,dep].every(Number.isFinite)&&w>0&&h>0&&dep>0)solids.push({category,id,x,y,z,w,h,dep,...extra})};
for(const c of p.columns){let xx=c.x;for(const [w,type]of frameParts(c)){if(!w)continue;for(const x of [xx+15,xx+w-15])for(const z of (D===1000?[15,585,985]:[15,585]))box('frame',c.id,x,1100,z,30,2200,30);for(const y of [100,2110,2190]){for(const z of (D===1000?[15,585,985]:[15,585]))box('frame',c.id,xx+w/2,y,z,w,25,30);for(const x of [xx+15,xx+w-15])box('frame',c.id,x,y,D/2,30,25,D)}box('plinth',c.id,xx+w/2,50,D/2,w,100,D);box('roof',c.id,xx+w/2,2198,D/2,w-4,4,D-4,{part:type});box('vent',c.id,xx+w/2,62.5,0,w-8,125,3,{part:type});if(['3b','4b'].includes(p.settings.form)&&type==='main'){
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
 const shaftFedHorizontalCcb=({d,c})=>c.role==='feeder'&&c.distributionSide&&d.role==='feeder'&&
  d.orientation==='horizontal'&&d.frame.startsWith('CCB')&&!d.upstream&&!horizontalIntegratedIncomer(p,c);
 for(const pos of mountPoses){
  const {d,c,x,y,z,size,slotHeight,rule}=pos,key=c.id+':'+y;
  if(pos.motorBoard){
   const {x:margin,w,dep,motorPlane}=pos.motorBoard;
   const height=slotHeight-(d.orientation==='horizontal'?0:8);
   box('plate',d.id,mainFrameX(c)+margin+w/2,y,motorPlane+dep/2,w,height,dep,{motorPlane});
   box('device',d.id,x,y,z,...size,{frame:d.frame,poles:d.poles,orientation:d.orientation,role:d.role,mount:d.mount,
    motorPlane,motorPlateHeight:height});
   continue;
  }
  const rear=z+(d.frame==='CCB250'&&d.poles===3?124.85:size[2])/2;
  if(isModular(d)){
   const center=mainFrameX(c)+c.width/2;
   if(!plateRows.has(key)){
    plateRows.add(key);
    box('plate',c.id,center,y,rear+DIN_RAIL_DEPTH+1.5,DIN_PLATE_WIDTH,DIN_PLATE_HEIGHT,3,{modular:true,rowDeviceId:d.id});
    box('dinRail',c.id,center,y,rear+DIN_RAIL_DEPTH/2,DIN_WIDTH,DIN_RAIL_HEIGHT,DIN_RAIL_DEPTH,{rowDeviceId:d.id});
   }
   box('device',d.id,x,y,z,...size,{frame:d.frame,poles:d.poles,orientation:'vertical',mount:d.mount,modular:true,modularContacts:pos.modularContacts});
   continue;
  }
  const plateZ=Math.max(...mountPoses.filter(q=>q.c.id===c.id&&q.y===y).map(q=>q.z+(q.d.frame==='CCB250'&&q.d.poles===3?124.85:q.size[2])/2))+1.5;
  if(d.motorChain?.inline){
   const km=d.motorChain.contactor,kmX=x+200,plane=plateZ-1.5;
   plateRows.add(key);
   box('plate',d.id,x+150,y,plateZ,600,150,3,{rowDeviceId:d.id});
   box('dinRail',d.id,kmX,y,plane-DIN_RAIL_DEPTH/2,35,150,DIN_RAIL_DEPTH,{rowDeviceId:d.id});
   box('inlineKM',d.id,kmX,y,plane-DIN_RAIL_DEPTH-km.d/2,km.h,km.w,km.d,{ref:km.ref});
  }
  if(!plateRows.has(key)){plateRows.add(key);if(rule.capacity>1){const center=mainFrameX(c)+c.width/2;box('plate',d.id,center,y,plateZ,c.width-70,size[1]+30,3);for(const side of [-1,1])box('plate',d.id,center+side*(c.width/2-70),y,plateZ,70,size[1]+160,3);}else box('plate',d.id,mainFrameX(c)+c.width/2,y,plateZ,c.width-70,d.orientation==='horizontal'?slotHeight:slotHeight-8,3);}if(plateZ-1.5-rear>.01)for(const side of [-1,1])box('plate',d.id,x+side*size[0]*.3,y,(rear+plateZ-1.5)/2,12,size[1]*.6,plateZ-1.5-rear,{mountSpacer:true});box('device',d.id,x,y,z,...size,{frame:d.frame,poles:d.poles,orientation:d.orientation,role:d.role,mount:d.mount});if(d.upstream)box('upstream',d.id,x,y+size[1]/2+75,z,150,100,100);
 }
 const avrPanel=separateAvrPlan(p),communications=ifmPlacement(p,avrPanel);
 // Only the functional drawing can show unresolved IFMs outside the cabinet.
 if(diagramOverflow)for(const c of p.columns){
  const pending=communications.unplaced.filter(d=>d.columnId===c.id&&c.devices.includes(d.id));
  for(let slot=44;pending.length;slot+=7)
   communications.rows.push({c,slot,devices:pending.splice(0,railCapacityFor(p)),diagramOnly:true});
 }
 for(const {c,slot,devices,offsets} of groupIfmRows(p,communications)){
  const center=mainFrameX(c)+c.width/2,y=1900-(slot+ifmLayout.rowModules/2)*50;
  box('plate',c.id,center,y,281.5,DIN_PLATE_WIDTH,DIN_PLATE_HEIGHT,3,{communication:true});
  box('dinRail',c.id,center,y,280-DIN_RAIL_DEPTH/2,DIN_WIDTH,DIN_RAIL_HEIGHT,DIN_RAIL_DEPTH,{communication:true});
  devices.forEach((d,i)=>box('ifm',c.id,center-DIN_WIDTH/2+offsets[i]+ifmLayout.width/2,y,280-DIN_RAIL_DEPTH-ifmLayout.depth/2,
   ifmLayout.width,ifmLayout.height,ifmLayout.depth,{deviceId:d.id,label:d.name}));
 }
 // Cable route envelopes are illustrative; electrical cable sizing is separate.
 const cableDepths=new Map();
 for(const c of p.columns.filter(c=>c.mixedAcb1&&c.distributionSide==='left'&&c.cable)){
  const outgoing=mountPoses.filter(q=>q.c===c&&q.d.role==='feeder'&&q.d.outlet==='top').sort((a,b)=>b.y-a.y||a.x-b.x);
  outgoing.forEach(({d},index)=>cableDepths.set(d.id,D-39-index*28));
 }
 const terminalCable=(d,c,pad,end,phase,feeder=false)=>{
  const exit=c.integratedIncomer===d.id?null:cableCompartmentX(c);
  const terminal={columnId:c.id,terminalBound:true,terminalVerified:pad.exact};
  if(exit===null&&!feeder&&!(c.integratedIncomer===d.id&&p.settings.service==='rear')){
   box('cable',d.id,pad.x,(pad.y+end)/2,pad.z,18,Math.abs(end-pad.y),18,terminal);
   return;
  }
  const sign=Math.sign(end-pad.y);
  const length=feeder?35+phase*9:Math.min(Math.abs(end-pad.y)*.65,95+phase*28);
  const turn=pad.y+sign*length;
  const exitX=exit===null?pad.x:exit+(phase-(d.poles-1)/2)*28,back=cableDepths.get(d.id)??(feeder?D-125:D-39);
  box('cable',d.id,pad.x,(pad.y+turn)/2,pad.z,18,length,18,terminal);
  if(Math.abs(pad.z-back)>1)box('cable',d.id,pad.x,turn,(pad.z+back)/2,18,18,Math.abs(pad.z-back),{columnId:c.id});
  box('cable',d.id,(pad.x+exitX)/2,turn,back,Math.abs(pad.x-exitX),18,18,{columnId:c.id});
  box('cable',d.id,exitX,(turn+end)/2,back,18,Math.abs(turn-end),18,{columnId:c.id});
 };
 for(const pos of mountPoses){const {d,c,x,y,size}=pos,top=d.role==='incoming'?d.supply==='top':d.outlet==='top';if(d.role==='tie'||d.motorChain?.integrated)continue;
 const din=isModular(d),pitch=din?polePitch(d):28,lead=din?8:18;
 const end=top?2250:80,terminal=(din||d.role==='incoming'||d.frame.startsWith('ACB'))?y+(top?size[1]/2:-size[1]/2):y;
 for(let phase=0;phase<d.poles;phase++){const xx=x+(phase-(d.poles-1)/2)*pitch;
 if(d.frame.startsWith('ACB'))terminalCable(d,c,rearTerminal(pos,phase,top),end,phase);
 else if((c.mixedAcb1&&d.frame.startsWith('CCB'))||shaftFedHorizontalCcb(pos)){
  const pad=d.orientation==='horizontal'?horizontalCcbPad(pos,phase,c.distributionSide==='left'?1:-1):
   {x:x+(phase-(d.poles-1)/2)*size[0]/d.poles,y:y+(top?1:-1)*size[1]/2,z:pos.z};
  terminalCable(d,c,pad,end,phase,true);
 }
 else if(d.orientation==='horizontal'&&d.frame.startsWith('CCB')&&(d.role==='incoming'||c.sharedIncomers||hasIncomerFeeders(p,c)||horizontalIntegratedIncomer(p,c))){
  const pad=horizontalCcbPad(pos,phase,1);
  const {exit,back}=c.sharedIncomers||hasIncomerFeeders(p,c)||horizontalIntegratedIncomer(p,c)||p.settings.service==='rear'?horizontalIncomerCable(pos,phase,D):
   {exit:pad.x+50+phase*28,back:pad.z};
  const depth=back-(c.sharedIncomers||hasIncomerFeeders(p,c)?columnDevices(p,c).filter(q=>q.orientation==='horizontal'&&!isModular(q)).sort((a,b)=>a.slot-b.slot).indexOf(d)*42:d.role==='feeder'&&c.integratedIncomer?75:0);
  const tail=pad.x+22+phase*9;
  const details={columnId:c.id,terminalBound:true,review:true};
  box('cable',d.id,(pad.x+tail)/2,pad.y,pad.z,tail-pad.x,18,18,details);
  box('cable',d.id,tail,pad.y,(pad.z+depth)/2,18,18,Math.abs(depth-pad.z),details);
  box('cable',d.id,(tail+exit)/2,pad.y,depth,Math.abs(exit-tail),18,18,details);
  box('cable',d.id,exit,(pad.y+end)/2,depth,18,Math.abs(pad.y-end),18,details);
 }
 else if(d.role==='incoming')terminalCable(d,c,{x:x+(phase-(d.poles-1)/2)*size[0]/d.poles,y:terminal,z:pos.z},end,phase);
 else if(d.frame.startsWith('CCB')&&(c.sharedIncomers||hasIncomerFeeders(p,c)||horizontalIntegratedIncomer(p,c)))
  terminalCable(d,c,{x:x+(phase-(d.poles-1)/2)*size[0]/d.poles,y:y-size[1]/2,z:pos.z},end,phase,true);
 else if(din){const exitX=(cableCompartmentX(c)??x)+xx-x,zz=(p.settings.service==='rear'?800:200)+(pos.z-180);
  if(exitX!==xx)box('cable',d.id,(xx+exitX)/2,terminal,zz,Math.abs(exitX-xx),lead,lead,{columnId:c.id});
  box('cable',d.id,exitX,(terminal+end)/2,zz,lead,Math.abs(end-terminal),lead,{columnId:c.id});
 }
 else{const exitX=cableCompartmentX(c)??x,zz=(p.settings.service==='rear'?800:200)+(pos.z-180);
 box('cable',d.id,(x+exitX)/2,y,zz,Math.max(18,Math.abs(exitX-x)),18,18,{columnId:c.id});box('cable',d.id,exitX+(phase-(d.poles-1)/2)*28,(y+end)/2,zz,18,Math.abs(end-y),18,{columnId:c.id});}}
 }
 if(p.settings.avr){
  const group=ccbInputGroup(p),shared=p.columns.find(c=>c.sharedIncomers);
  const c=avrPanel?p.columns.find(c=>c.id===avrPanel.columnId):shared??(group?p.columns.find(c=>c.devices.includes(group.second.id)):p.columns.find(c=>c.role==='tie'));
  if(c){
   const avrStart=solids.length,x=mainFrameX(c)+c.width/2;
   const slot=shared?.avrSlot??avrPanel?.slot;
   const shift=Number.isInteger(slot)?1900-(slot+sharedIncomerLayout.avrModules/2)*50-1730:0;
   const door=solids.find(b=>b.category==='door'&&b.part==='main'&&b.id===c.id&&Math.abs(b.y-(1730+shift))<b.h/2);
   const face={doorMounted:true,...(door&&!group?{doorY:door.y+100}:{})};
   box('avrDisplay',c.id,x,1660+shift,-12,240,150,18,face);
   for(let i=0;i<8;i++)box(i%3===0?'avrRed':i%3===1?'avrGreen':'avrSwitch',c.id,x-175+i*50,1830+shift,-12,24,24,18,face);
   for(let row=0;row<3;row++){
    const y=1580+row*150+shift;
    box('plate',c.id,x,y,340,c.width-90,120,3,{avrRow:row});
    box('avrRail',c.id,x,y,290,c.width-130,25,15,{avrRow:row});
    for(let i=0;i<(row===0?4:12);i++)box('avrControl',c.id,x-220+i*(row===0?105:36),y,260,row===0?85:28,90,45,{avrRow:row,avrIndex:i});
   }
   if(group){
    const parts=solids.slice(avrStart);
    if(p.settings.incoming==='top')for(const solid of parts)solid.y=2200-solid.y;
    if(!group.small){
     const tie=mountPoses.find(q=>q.d.id===group.tie.id),rails=parts.filter(s=>s.category==='avrRail');
     const center=rails.reduce((sum,s)=>sum+s.y,0)/rails.length;
     for(const solid of parts)solid.y+=tie.y-center;
    }
   }
  }
 }
 const addPath=(id,points,b,type='main',extra={},junction=b,tap=null)=>{
  if(!b||points.length<2)return;
  routes.push({id,points,b,type,...extra});
  const poles=extra.poles||n;
  const ccb=type==='connection'?ccbConnectionSolids(id,points,b,mountPoses,poles,extra.toShaft):null;
  if(ccb){
   for(const {x,y,z,w,h,dep,...strip} of ccb)box('copper',id,x,y,z,w,h,dep,{...extra,...strip,routeType:type,review:true});
   return;
  }
  const apparatus=type==='connection'?mountPoses.find(q=>id.endsWith('-'+q.d.id)&&q.d.frame.startsWith('ACB')):null;
  const metadata=phase=>({phase:phase===3?'N':'L'+(phase+1),package:b.id,routeType:type,area:b.area,source:b.source,...extra});
  if(apparatus){
   const first=points[0],terminalAtStart=Math.abs(first[0]-apparatus.x)<.01&&Math.abs(first[1]-apparatus.y)<apparatus.size[1];
   const terminal=points[terminalAtStart?0:points.length-1];
   const remaining=terminalAtStart?points.slice(1):points.slice(0,-1).reverse();
   for(let phase=0;phase<poles;phase++){
    const pad=rearTerminal(apparatus,phase,terminal[1]>apparatus.y),shift=pad.x-apparatus.x;
    const meta=metadata(phase),turn=remaining[0][1],lastTurn=turn+(junction.rows-1)*150;
    const upper=terminal[1]>apparatus.y,near=upper?turn:lastTurn,far=upper?lastTurn:turn;
    // Change depth before the bundle reaches the crossbars of the other phases.
    const offset=Math.min(junction.width/2+18,Math.abs(near-pad.y)/2);
    const elbow=near+(upper?-offset:offset);
    const minZ=Math.min(pad.z,busStripZ(phase))-2.5,maxZ=Math.max(pad.z,busStripZ(phase,junction.count-1))+2.5;
    box('copper',id,pad.x,(pad.y+elbow)/2,pad.z,44,Math.abs(elbow-pad.y),5,{...meta,terminalBound:true});
    box('copper',id,pad.x,elbow,(minZ+maxZ)/2,44,5,maxZ-minZ,{...meta,terminalBound:true});
    for(let strip=0;strip<junction.count;strip++){
     box('copper',id,pad.x,(elbow+far)/2,busStripZ(phase,strip),44,Math.abs(far-elbow),5,meta);
    }
    for(let row=0;row<b.rows;row++)for(let strip=0;strip<b.count;strip++){
     const positions=remaining.map(([x,y])=>[Math.abs(x-apparatus.x)<.01?x+shift:x,y+row*150]);
     for(let i=1;i<positions.length;i++){
      const [x,y]=positions[i-1],[u,v]=positions[i],dx=Math.abs(u-x),dy=Math.abs(v-y);
      if(dx||dy)box('copper',id,(x+u)/2,(y+v)/2,busStripZ(phase,strip),dx||Math.min(b.width,70),dy||b.width,b.thickness,meta);
     }
    }
   }
   return;
  }
  // Parallel bus rows follow the local normal, not a fixed left/right order.
  // On a left-to-right rise the upper row turns first (left shaft); on a
  // descent the lower row turns first. Both ends of a riser need the same X.
  const travel=Math.sign(points.at(-1)[0]-points[0][0])||1;
  const axis=points.map(([x,y],i)=>{
   const prev=points[i-1],next=points[i+1],adjacent=[prev,next].filter(Boolean);
   const rise=next?.[0]===x&&next[1]!==y?next[1]-y:prev?.[0]===x?y-prev[1]:0;
   return {
    rowSide:type==='main'&&b.rows>1&&rise?-travel*Math.sign(rise):1,
    vertical:adjacent.some(([a,v])=>a===x&&v!==y),
    horizontal:adjacent.some(([a,v])=>v===y&&a!==x),
   };
  });
  for(let phase=0;phase<poles;phase++)for(let row=0;row<b.rows;row++)for(let strip=0;strip<b.count;strip++){
   const z=busStripZ(phase,strip),meta=metadata(phase);
   const rowY=row*150,rowX=(row-(b.rows-1)/2)*150;
   const placed=points.map(([x,y],i)=>{
    const offset=tap&&phase<tap.poles&&x===tap.x&&y===tap.y&&axis[i].horizontal&&!axis[i].vertical
     ?ccbPhaseOffset(phase,tap.poles):0;
    return [x+(axis[i].vertical?rowX*axis[i].rowSide:0)+offset,y+(axis[i].horizontal?rowY:0)];
   });
   for(let j=1;j<placed.length;j++){
    const a=placed[j-1],v=placed[j],dx=Math.abs(v[0]-a[0]),dy=Math.abs(v[1]-a[1]);
    if(dx||dy)box('copper',id,(a[0]+v[0])/2,(a[1]+v[1])/2,z,dx||b.width,dy||b.width,b.thickness,meta);
   }
  }
 };

 const topFeed=p.settings.mainPosition==='top';
 const directPoses=mountPoses.filter(q=>routing.directMotors.has(q.c.id));
 // HBB at the edge of a lineup must reach every phase tap, not just
 // the centreline of the breaker. Do the same in compact tie layouts.
 const directAnchors=new Map(directPoses.map(q=>[q.d.id,
  directMotorPads(q,topFeed).flatMap(({at})=>[at-12,at+12])]));
 if(bus&&routing.compact){
  for(const r of ccbGroupRoutes(p,mountPoses,directAnchors)){
   addPath(r.id,r.points,r.device?selectBus(r.device.rating,p.settings):bus,r.type,
    {section:r.section,poles:r.device?.poles||n,review:true},undefined,r.tap);
  }
 }
 const incomerShaft=c=>c.sharedIncomers||horizontalIntegratedIncomer(p,c)||c.role==='incoming'&&c.distributionSide;
 const acbsToShaft=new Set();
 if(bus&&!routing.compact){
  const upper=bus.rows===2?1875:2025,lower=175;
  const poses=new Map(mountPoses.map(pos=>[pos.d.id,pos]));
  for(const {section,nodes} of routing.plans){
   if(nodes.length===1&&(incomerShaft(nodes[0].column)||nodes[0].column.integratedIncomer))continue;
   const anchors=nodes.map(node=>{
    const {column,device,level}=node;
    const pos=poses.get(device.id),y=level==='top'?upper:lower;
    const x=column.role==='tie'?mainFrameX(column)+(section===1?45:column.width-45)
     :column.distributionSide?busCompartmentX(column,column.distributionSide):pos.x;
    const leftFeed=column.mixedAcb1&&column.distributionSide==='left';
    let direct=leftFeed||directAcbFeeder(p,column)
     ?column.devices.map(id=>poses.get(id)).filter(q=>q?.d.frame.startsWith('ACB')):[];
    if(leftFeed&&direct.length){
     const [acb]=direct,sign=level==='top'?1:-1;
     if(column.devices.some(id=>(poses.get(id)?.y-acb.y)*sign>0)){
      acbsToShaft.add(acb.d.id);
      direct=[];
     }
    }
    const pairShaft=direct.length===2&&column.compartments?.busLeft===mixedAcb1BusWidth
     ?busCompartmentX(column,'left'):null;
    const pairBypass=mainFrameX(column)+column.width-65;
    const ends=[x,...direct.flatMap(q=>Array.from({length:q.d.poles},(_,phase)=>rearTerminal(q,phase,level==='top').x))];
    if(direct.length>1)ends.push(pairShaft??pairBypass);
    if(directAnchors.has(device.id))ends.push(...directAnchors.get(device.id));
    if(!direct.length&&device.frame.startsWith('ACB')&&column.role==='incoming'&&!column.distributionSide){
     for(let phase=0;phase<device.poles;phase++)ends.push(rearTerminal(pos,phase,level==='top').x);
    }
    return {...node,x,y,pos,direct,leftFeed,pairShaft,pairBypass,left:Math.min(...ends)-18,right:Math.max(...ends)+18};
   });
   const first=anchors[0];
   let points=[[first.left,first.y]];
   let part=0;
   for(const [index,anchor] of anchors.entries()){
    if(!index)continue;
    const previous=anchors[index-1];
    if(previous.level===anchor.level)continue;
    const x=riserPosition(p,anchor.rise);
    if(x===null){
     points.push([previous.right,previous.y]);
     addPath('HBB-'+section+(part?'-'+part:''),points,bus,'main',{section,review:true});
     points=[[anchor.left,anchor.y]];
     part++;
    }else{
     points.push([x,previous.y],[x,anchor.y]);
    }
   }
   const last=anchors.at(-1);
   points.push([last.right,last.y]);
   addPath('HBB-'+section+(part?'-'+part:''),points,bus,'main',{section});
   for(const anchor of anchors){
    const {column,device:d,pos,y,x,level,direct,leftFeed,pairShaft,pairBypass}=anchor;
    if(direct.length){
     const sign=level==='top'?1:-1;
     const nearest=direct.reduce((a,b)=>a.y*sign>b.y*sign?a:b);
     for(const q of direct){
      const terminal=q.y+sign*q.size[1]/2,takeoff=terminal+sign*45;
      let points=[[q.x,terminal],[q.x,y]],junction=bus;
      if(q!==nearest){
       if(pairShaft!==null){
        junction=selectBus(q.d.rating,p.settings,'vertical')||bus;
        addPath('VBB-'+column.id,[[pairShaft,lower],[pairShaft,level==='top'?y:2025]],junction,'vertical',{section});
        points=[[q.x,terminal],[q.x,takeoff],[pairShaft,takeoff]];
       }else{
        points=[[q.x,terminal],[q.x,takeoff],[pairBypass,takeoff],[pairBypass,y]];
       }
      }
      addPath('FEEDER-'+q.d.id,points,selectBus(q.d.rating,p.settings)||bus,'connection',
       {section,poles:q.d.poles,review:true,reviewBranch:leftFeed||pairShaft!==null},junction);
     }
     continue;
    }
    if(column.distributionSide||column.sharedIncomers||column.role==='feeder')continue;
    const terminal=pos.y+(level==='top'?1:-1)*pos.size[1]/2;
    const extra={section,poles:d.poles,review:true};
    if(column.role==='tie'){
     const path=[[pos.x,terminal],[pos.x,y],[x,y]];
     const points=section===1?path.reverse():path;
     addPath((section===1?'TIE-IN-':'TIE-OUT-')+d.id,points,bus,'connection',extra);
    }else if(d.frame.startsWith('CCB')&&d.orientation==='horizontal'){
     const edge=pos.x-pos.size[0]/2,turn=edge-65;
     addPath('INPUT-'+d.id,[[edge,pos.y],[turn,pos.y],[turn,y],[pos.x,y]],selectBus(d.rating,p.settings)||bus,'connection',extra,bus);
    }else{
     addPath((column.role==='incoming'?'INPUT-':'FEEDER-')+d.id,[[pos.x,terminal],[pos.x,y]],selectBus(d.rating,p.settings)||bus,'connection',extra,bus);
    }
   }
  }
 }
 // An exclusive motor frame has a real HBB tap, not a fictitious vertical
 // bus at its side. Resolve the actual bank above/below this exact device,
 // including staggered main routes and the nearer bank of a double row.
 if(bus?.adequate)for(const pos of directPoses){
  const {d,c}=pos;
  const amps=Number(d.tripRating||d.rating);
  if(d.poles>n||!Number.isFinite(amps)||amps>Number(p.settings.mainCurrent))continue;
  const ends=directAnchors.get(d.id),left=Math.min(...ends),right=Math.max(...ends);
  const runs=solids.filter(b=>b.category==='copper'&&b.routeType==='main'&&b.section===c.section&&
   b.w>b.h&&b.x-b.w/2<=left+.01&&b.x+b.w/2>=right-.01&&
   (topFeed?b.y>pos.y:b.y<pos.y));
  const banks=[...new Set(runs.map(b=>b.y))].sort((a,b)=>Math.abs(a-pos.y)-Math.abs(b-pos.y));
  const y=banks.find(y=>new Set(runs.filter(b=>b.y===y).map(b=>b.phase)).size>=d.poles);
  if(!Number.isFinite(y))continue;
  const branch=directMotorBranch(pos,topFeed,y,bus),b=selectBus(d.rating,p.settings,'vertical');
  if(!branch||!b?.adequate)continue;
  const id='FEEDER-'+d.id,meta={section:c.section,poles:d.poles,directFeed:true,review:true};
  routes.push({id,points:branch.points,b,type:'connection',...meta});
  for(const {x,y,z,w,h,dep,...strip} of branch.pieces)box('copper',id,x,y,z,w,h,dep,
   {...meta,...strip,routeType:'connection',package:b.id,area:b.area,source:b.source});
 }
 if(bus)for(const c of p.columns){
  if(!c.distributionSide||!c.devices.length)continue;
  const x=busCompartmentX(c,c.distributionSide);
  const selected=verticalBus(p,c),fallback=busOptions(p.settings,'vertical').sort((a,b)=>b.rating-a.rating)[0];
  const vb=selected||(fallback?{...fallback,required:columnDemand(p,c),adequate:false}:null);
  addPath('VBB-'+c.id,[[x,175],[x,2025]],vb,'vertical',{section:c.section,review:!selected});
  for(const pos of mountPoses.filter(q=>q.c===c)){
   const horizontalFeeder=shaftFedHorizontalCcb(pos);
   if(!c.mixedAcb1&&!horizontalFeeder)continue;
   const {d,y,size}=pos,horizontal=d.orientation==='horizontal',sign=d.outlet==='top'?-1:1;
   const left=c.distributionSide==='left';
   const air=d.frame==='ACB1';
   if(left&&air&&!acbsToShaft.has(d.id))continue;
   const edge=pos.x+(left?-1:1)*size[0]/2,terminal=y+sign*size[1]/2,elbow=terminal+sign*(air&&left?45:22);
   const points=horizontal?[[edge,y],[x,y]]:[[pos.x,terminal],[pos.x,elbow],[x,elbow]];
   addPath('FEEDER-'+d.id,points,selectBus(d.rating,p.settings)||bus,'connection',
    {section:c.section,poles:d.poles,review:true,toShaft:true,reviewBranch:left||horizontalFeeder},vb??bus);
  }
  if(incomerShaft(c)||c.integratedIncomer)for(const pos of mountPoses.filter(q=>q.c===c&&q.d.frame.startsWith('CCB')&&
   (c.sharedIncomers||hasIncomerFeeders(p,c)||horizontalIntegratedIncomer(p,c)||q.d.id===c.integratedIncomer||c.role==='incoming'&&q.d.orientation==='horizontal'))){
   const {d,y,size}=pos,horizontal=d.orientation==='horizontal';
   const sign=d.role==='incoming'&&d.supply==='top'?-1:1,terminal=y+sign*size[1]/2;
   const elbow=terminal+sign*(c.integratedIncomer?singleIncomerLayout.terminalLeg:22);
   const points=horizontal?[[pos.x-size[0]/2,y],[x,y]]:[[pos.x,terminal],[pos.x,elbow],[x,elbow]];
   const id=(d.role==='incoming'?'INPUT-':'FEEDER-')+d.id;
   addPath(id,points,selectBus(d.rating,p.settings)||bus,'connection',{section:c.section,poles:d.poles,review:true,toShaft:true});
  }
 }
 // Only translate a tie-mounted AVR if an actual 3D overlap was found.
 // Keep the 3 rails, plates and their controls together, leaving the door trim
 // at its original depth. The 50 mm grid is geometric, not an insulation rating.
 if(p.settings.avr&&bus?.rows===2){
  const tie=mountPoses.find(pos=>pos.c.role==='tie'&&pos.d.frame.startsWith('ACB'));
  const pack=tie?solids.filter(b=>b.id===tie.c.id&&b.avrRow!=null):[];
  if(pack.length){
   const fixed=solids.filter(b=>b.avrRow==null);
   const intersects=(a,b,dz)=>Math.abs(a.x-b.x)<(a.w+b.w)/2&&
    Math.abs(a.y-b.y)<(a.h+b.h)/2&&Math.abs(a.z+dz-b.z)<(a.dep+b.dep)/2;
   if(pack.some(a=>fixed.some(b=>b.category==='copper'&&intersects(a,b,0)))){
    const plate=pack.find(a=>a.category==='plate');
    const beforeCopper=busStripZ(0)-(bus.thickness+plate.dep)/2;
    const dz=Math.floor(beforeCopper/50)*50-plate.z;
    if(dz<0&&pack.every(a=>a.z+dz>a.dep/2&&!fixed.some(b=>intersects(a,b,dz))))
     for(const a of pack)a.z+=dz;
   }
  }
 }
 for(const b of solids)if(b.category!=='plinth')b.y+=100;for(const r of routes)r.points=r.points.map(([x,y])=>[x,y+100]);return {solids,routes,communications,avrPanel,width:normalizeColumns(p),height:2300,frameHeight:2200,plinthHeight:100,depth:D};
}
export function buildCabinetView(p,model=buildGeometry(p),{reviewBranches=false,reviewFeederCables=false}={}){
 const feeders=new Set(p.devices.filter(d=>d.role==='feeder').map(d=>d.id));
 const hiddenFeeder=r=>r.id.startsWith('FEEDER-')&&!r.directFeed&&!(reviewBranches&&r.reviewBranch);
 return withMotorSolids(p,{...model,
  solids:model.solids.filter(b=>!(b.category==='copper'&&hiddenFeeder(b)||b.category==='cable'&&!reviewFeederCables&&feeders.has(b.id))),
  routes:model.routes.filter(r=>!hiddenFeeder(r)),
 });
}
export function issues(p){const a=planRisers(p).problems;for(const s of sections(p)){const n=p.devices.filter(d=>d.role==='incoming'&&d.section===s).length;if(n!==requiredInputs(p,s))a.push(`Секция ${s}: нужно ${requiredInputs(p,s)} вводных аппарата, добавлено ${n}`)}if(sections(p).length===2&&p.devices.filter(d=>d.role==='tie').length!==1)a.push('Добавьте один секционный аппарат');const bus=mainBus(p);if(!bus||!bus.adequate)a.push('Пакет главных шин не обеспечивает заданный ток при выбранной температуре/IP');for(const d of p.devices){a.push(...deviceIssues(d).map(s=>d.name+': '+s));if(!d.columnId)a.push(d.name+': не размещён');if(d.upstream)a.push(d.name+': монтаж аппарата перед автоматом и разделение требуют проверки');}for(const c of p.columns){if((c.devices.length||!motorOwner(p,c))&&(c.sharedIncomers||c.role==='feeder'&&!directAcbFeeder(p,c)&&!isDirectMotorFeed(p,motorOwner(p,c),c))&&!verticalBus(p,c))a.push(c.id+': ток превышает таблицу вертикальных шин');if(columnDevices(p,c).some(d=>d.slot+moduleRule(d,p.settings.form).m>MOUNTING_MODULES))a.push(c.id+': превышена монтажная высота')}
 a.push(...motorIssues(p));
 const avrIssue=separateAvrPlan(p)?.reason;if(avrIssue)a.push(avrIssue);
 const unresolved=new Map();
 for(const d of ifmPlacement(p).unplaced){
  const key=d.columnId||d.name;
  unresolved.set(key,(unresolved.get(key)||0)+1);
 }
 for(const [key,n] of unresolved)a.push(key+' · IFM × '+n+' · уточните место установки DIN-рейки.');
 if(p.settings.mainPosition==='bottom')a.push('Нижние главные шины: нужны дополнительные перегородки 2b; проверить нагрев аппаратов выше шин (B-8)');a.push('Стойкость при КЗ и комплект шинодержателей проверяются отдельно от токового подбора');a.push('Маршруты подключения к выводам аппаратов требуют монтажной привязки; отходящие перемычки и PE ещё не рассчитаны');return a;}
function equipmentRows(p) {
 const rows=[];
 const placement=ifmPlacement(p);
 const grouped=groupIfmRows(p,placement,{supplies:true});
 const ifmSlots=new Map(),poses=new Map();
 if(placement.rows.length){
  for(const a of placements(p))poses.set(a.d.id,a);
  for(const {c,slot,devices,offsets} of grouped){
   const y=1900-(slot+ifmLayout.rowModules/2)*50,left=mainFrameX(c)+c.width/2-DIN_WIDTH/2;
   for(const [i,d] of devices.entries())ifmSlots.set(d.id,{x:left+offsets[i]+ifmLayout.width/2,y});
  }
 }
 const ulpTerms=[];
 const panelNumbers=new Map(p.columns.map((c,i)=>[c.id,i+1]));
 const tag=d=>String(d.name??'').trim().normalize('NFC').toUpperCase();
 const tagCounts=new Map();
 for(const d of p.devices)tagCounts.set(tag(d),(tagCounts.get(tag(d))??0)+1);
 for (const d of p.devices) {
  const panel=panelNumbers.get(d.columnId);
  const position=tag(d)&&tagCounts.get(tag(d))===1?d.name:
   (tag(d)?d.name:'Без обозначения')+' [секция '+(d.section??'?')+' / '+(panel?'панель '+panel:'без панели')+' / '+d.id+']';
  const resolved=article(d);
  const trip=d.kind==='switch'?'выключатель-разъединитель':d.trip+' / '+(releaseIn(d)??d.rating)+' A'+(releaseIn(d)!==d.tripRating?' · Ir '+d.tripRating+' A':'');
  const name=isModular(d)&&resolved?[
   resolved.label,`${resolved.poleLabel??d.poles+'P'} ${resolved.curve}${d.rating}`,
   resolved.residualMa&&`${resolved.residualType} ${resolved.residualMa} мА`,`Icn ${resolved.icn} кА`,
  ].filter(Boolean).join(', '):`${d.frame}, ${releaseIn(d)!==d.tripRating?releaseIn(d):d.rating} A, ${d.poles}P, ${trip}`;
  // A stale/imported manual article is not evidence that the present configuration is compatible.
  const ref=resolved?.code;
  const mount=isModular(d)?'DIN-рейка':mountLabel[d.mount]||d.mount;
  const configuration=[d.frame,d.kind,d.rating,d.poles,d.mount,d.icu,d.trip,d.tripRating,d.connection];
  rows.push({
   ref:ref||'Уточнить',name,summaryName:`${name} · ${mount}`,qty:1,unit:'шт',position,positionId:d.id,
   key:JSON.stringify(['device',ref||'',configuration]),
   source:resolved?resolved.source+' · '+resolved.included:'Нет точной строки каталога для этого сочетания',
  });
  const addAccessory=(ref,label,qty,unit,source,meta={})=>{
   const key=ref&&ref!=='Уточнить'?['article',ref,unit]:['unknown',label,d.frame,d.poles,d.mount,unit];
   rows.push({ref:ref||'Уточнить',name:label,summaryName:label,qty,unit,source,position,positionId:d.id,key:JSON.stringify(key),...meta});
  };
  // The drawing, channel budget and parts list share one mutually exclusive path.
  const control=ccbControlPlan(p,d),wantsNetwork=control?.mode==='network';
  const wantsWired=wantsNetwork?'':control?.mode||'';
  const provisional=control?.projectedOnly?{orderConfirmed:false}:{};
  if(wantsWired==='trip'&&!d.mx&&FAMILIES[d.frame]?.family==='CCB'){
   const mx=control.mx;
   addAccessory(mx.ref,mx.name,1,'шт',[mx.source,mx.reason,...control.reasons].filter(Boolean).join(' · '),provisional);
  }
  const networkPack=control?.box;
  if((wantsWired==='both'||wantsNetwork)&&!d.motor&&FAMILIES[d.frame]?.family==='CCB'){
   const motor=control.motor;
   addAccessory(motor.ref,motor.name,1,'шт',
     [motor.source,...control.reasons].filter(Boolean).join(' · '),
     wantsNetwork&&networkPack?.blocked!==false?{orderConfirmed:false}:provisional);
  }
  for(const part of accessoryRows(d)){
   const pending=part.motorDrive&&(wantsNetwork&&networkPack?.blocked!==false||control?.unknownBody)||
    control?.unknownBody&&control.mx?.ref===part.ref;
   addAccessory(part.ref,part.name.slice(d.name.length+3),part.qty,part.unit,
    pending&&control?.unknownBody?[part.source,...control.reasons].join(' · '):part.source,pending?{orderConfirmed:false}:{});
  }
  const feedback=control?.feedback??[];
  for(const part of feedback)if(part.needed)addAccessory(part.ref,part.name,1,'шт',
   'SystemePact CCB, PDF 44 · минимум 100 мА при 24 В DC. Прямое подключение к DI без проверки не подтверждено.',provisional);
  for(const part of motorCatalogue.secondaryConnectionRows(d,control?.projectedOnly?{}:{wired:wantsWired,network:wantsNetwork,feedback}))
   addAccessory(part.ref,part.name,part.qty,part.unit,part.source,control?.unknownBody?provisional:{});
  for(const item of motorProducts(d))addAccessory(item.ref,item.name,1,'шт','Systeme Electric',{orderConfirmed:false});
  rows.push(...motorCopyProducts(p,d));
  if (d.upstream) addAccessory('',`${d.upstreamFrame}, ${d.upstreamRating} А перед автоматом`,1,'шт',d.upstreamFrame==='KM'?'Контактор':'Отдельный выключатель-разъединитель');
  if (hasIfmSelection(d,p)) {
   addAccessory('SPC-CM-01-06','IFM, ULP → Modbus',1,'шт','CCB 2026, PDF 20–23');
   if(usesSmartBscm(p,d))addAccessory('SPC-BSCM','BSCM',1,'шт','Занимает места OF/SDE: проверить конфликт');
   const cable=selectUlpCord(poses.get(d.id),ifmSlots.get(d.id));
   addAccessory(cable.code,cable.code?'CCB cord · '+cable.length+' м':'Кабель ULP · длина не подобрана',1,'шт',cable.source??cable.blocked,
    cable.code&&cable.orderConfirmed===false?{orderConfirmed:false}:{});
   ulpTerms.push(position);
   if(wantsNetwork) {
    const remote=networkPack;
    addAccessory(remote?.ref??'SPC-MCOM-BOX','Motor COM Box · управление по Modbus',1,'шт',
     [remote?.source,remote?.reason??'До включения в заказ проверяются совместимость модуля и моторного привода'].filter(Boolean).join(' · '),
     remote?.blocked===false?{}:{orderConfirmed:false});
   }
  }
 }
 if(ulpTerms.length){
  const qty=Math.ceil(ulpTerms.length/10),name='Терминатор свободного разъёма IFM ULP, упаковка 10 шт.';
  rows.push({ref:'SPC-TERMOD',name,summaryName:name,qty,unit:'упак.',position:ulpTerms.join(', '),key:'["article","SPC-TERMOD","упак."]',
   source:'Каталог CCB, PDF 21 и 92: '+ulpTerms.length+' IFM, по одному терминатору в свободный разъём ULP. Это не терминатор RS-485.'});
 }
 for(const {c,supplyGroups} of grouped)for(const ids of supplyGroups){
  const name='Линия питания IFM 24 В DC · '+ids.length+' мод., '+(ids.length*30)+' мА для IFM';
  rows.push({ref:'Уточнить',name,summaryName:name,qty:1,unit:'цепь',position:c.id,source:'Общий источник допускается по расчёту. Ток IFM указан без нагрузок BSCM/5E и без резерва. Проверить питание и согласование групп.',
   key:JSON.stringify(['ifm-power',c.id,ids]),orderConfirmed:false});
 }
 return rows.concat(smartEquipmentRows(p,placement)).filter(row=>!isForeignBomRow(row));
}

function summaryEquipment(p) {
 const groups=new Map();
 for (const item of equipmentRows(p)) {
  const groupKey=JSON.stringify([item.key,item.orderConfirmed===false]);
  if (!groups.has(groupKey)) groups.set(groupKey,{ref:item.ref,names:new Set(),qty:0,unit:item.unit,sources:new Set(),positions:new Map()});
  const group=groups.get(groupKey);
  group.qty+=item.qty;
  group.names.add(item.summaryName);
  if (item.source) group.sources.add(item.source);
  group.positions.set(item.positionId??item.position,item.position);
  if(item.orderConfirmed===false)group.orderConfirmed=false;
 }
 return [...groups.values()].map(group=>({
  ref:group.ref,name:[...group.names].join(' / '),qty:group.qty,unit:group.unit,
  source:[...group.sources].join(' · '),positions:[...group.positions.values()].join(', '),
  ...(group.orderConfirmed===false?{orderConfirmed:false}:{}),
 }));
}

export function bom(p,kind){
 if(kind==='devices')return equipmentRows(p).map(({ref,name,qty,unit,source,position,positionId,orderConfirmed})=>({ref,name:`${position} · ${name}`,qty,unit,source,position,positionId,...(orderConfirmed===false?{orderConfirmed:false}:{})}));
 if(kind==='summary')return summaryEquipment(p);
 const g=buildCabinetView(p),rows=[];
 const add=(ref,name,qty,unit,source)=>rows.push({ref:ref||'Уточнить',name,qty,unit,source,engineeringKind:'construct'});
 for(const c of p.columns){
  add(c.width===700?'ES00002':'ES00003',c.id+` · основная рама ${c.width} × 2200 × 600`,1,'шт','SystemeBlock, стр.19');
  const compartments=new Map();
  for(const [width,part] of frameParts(c)){
   if(!width||part==='main')continue;
   const label=`боковая рама ${width} мм · ${part==='bus'?'шинный':'кабельный'} отсек`;
   compartments.set(label,(compartments.get(label)??0)+1);
  }
  for(const [label,qty] of compartments)add('',c.id+' · '+label,qty,'шт','SystemeBlock, стр.19');
  if(p.settings.depth===1000)add('',c.id+' · заднее расширение 400 мм',1,'компл','SystemeBlock, стр.23');
  const starterPlates=new Map();
  for(const {plate} of motorPlate(p,c))starterPlates.set([plate.x,plate.y,plate.w,plate.h].join(':'),plate);
  for(const board of starterPlates.values()){
   const who=board.kind==='km'?' КМ':board.kind==='uz'?' УПП':'';
   add('',c.id+' · монтажная плата пуска двигателя'+who+' '+board.w+' × '+board.h+' мм',1,'шт','Габаритная компоновка');
  }
  const seen=new Set();
  for(const d of columnDevices(p,c)){
   if(seen.has(d.slot))continue;
   seen.add(d.slot);
   const rule=moduleRule(d,p.settings.form);
   if(isModular(d)){
    add('',c.id+' · плата 600 × 150 мм для модульных аппаратов',1,'шт','Blokset.SB config · 3М');
    add('',c.id+' · DIN-рейка 35 мм, 432 мм',1,'шт',rule.source);
   }else if(d.motorChain?.inline){
    add('',c.id+' · общая плата 600 × 150 мм для QF и KM',1,'шт',rule.source);
    add('',c.id+' · вертикальная DIN-рейка 35 мм, 150 мм',1,'шт',rule.source);
   }else add(rule.plate,c.id+' · монтажная плата '+d.frame+' / '+rule.m+'M',1,'шт',rule.source);
  }
 }
 for(const {c} of g.communications.rows){
  add('',c.id+' · плата 600 × 150 мм для оборудования связи',1,'шт','Blokset.SB config · 3М');
  add('',c.id+' · отдельная DIN-рейка для оборудования связи',1,'шт','IFM Modbus · до '+ifmLayout.groupCapacity+' модулей в группе, на рейке возможны несколько групп');
 }
 const by=new Map(),routePackages=new Map(g.routes.map(r=>[r.id,r.b]));
 for(const b of g.solids.filter(s=>s.category==='copper')){
  const dims=[b.w,b.h,b.dep].filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b);
  if(dims.length!==3)continue;
  const length=Number.isFinite(b.length)&&b.length>0?b.length:dims[2];
  const exactLength=dims.findIndex(x=>Math.abs(x-length)<.01);
  const section=exactLength<0?dims.slice(0,2):dims.filter((_,i)=>i!==exactLength);
  const dimensions=section.map(x=>+x.toFixed(1)).join('×');
  const label=b.package||routePackages.get(b.id)?.id||'по геометрии';
  const key=[b.routeType||'connection',label,dimensions].join('|');
  const entry=by.get(key)||{b,len:0,label,dimensions,rule:routePackages.get(b.id)?.source};
  entry.len+=length/1000;by.set(key,entry);
 }
 for(const {b,len,label,dimensions,rule} of by.values()){
  const type=b.routeType==='vertical'?'распределительные':b.routeType==='main'?'главные':'соединительные';
  add('',`Cu-ETP · ${type} шины · полоса ${dimensions} мм · ${label}`,+len.toFixed(3),'м полосы',
   [b.source||rule,'Расчёт длины по геометрии; не ведомость раскроя',b.review?'соединения предварительные':null].filter(Boolean).join(' · '));
 }
 add('','Двери, перегородки, шинодержатели и крепёж',1,'компл','Комплектность требует дальнейшего подбора');
 return rows;
}
export function serialize(p){return JSON.stringify(p,null,2);}
function validCompartments(values){return values===undefined||Boolean(values&&typeof values==='object'&&!Array.isArray(values)&&Object.entries(values).every(([key,value])=>Object.hasOwn(compartmentChoices,key)&&compartmentChoices[key].includes(value)));}
export function parseProject(raw){if(raw.length>5e6)throw Error('Файл слишком большой');const p=JSON.parse(raw);if(p.format!==FORMAT||p.version!==1)throw Error('Неизвестный формат проекта');if(!p.settings||!Array.isArray(p.devices)||!Array.isArray(p.columns)||p.devices.length>1000)throw Error('Повреждённая структура');validateSmartProject(p);const ids=new Set(),placed=new Set();for(const d of p.devices){if(!d.id||ids.has(d.id)||!FAMILIES[d.frame]||!(isModular(d)?[1,2,3,4].includes(d.poles)&&modularReference(d):[3,4].includes(d.poles))||!Number.isFinite(d.rating)||!Number.isFinite(d.slot))throw Error('Некорректный аппарат');ids.add(d.id)}const cs=new Set();for(const c of p.columns){if(cs.has(c.id)||![700,1200].includes(c.width)||!compartmentChoices.busLeft.includes(c.busLeft)||!compartmentChoices.busRight.includes(c.busRight)||!compartmentChoices.cable.includes(c.cable)||!compartmentChoices.cableLeft.includes(c.cableLeft??0)||!validCompartments(c.compartments)||!Array.isArray(c.devices))throw Error('Некорректная колонна');cs.add(c.id);for(const id of c.devices){if(!ids.has(id)||placed.has(id)||p.devices.find(d=>d.id===id).columnId!==c.id)throw Error('Повреждены связи размещения');placed.add(id)}}for(const d of p.devices)if(d.columnId&&!placed.has(d.id))throw Error('Колонна аппарата отсутствует');if(![600,1000].includes(p.settings.depth)||!['one','two-one','two-tie','three-tie','four-tie'].includes(p.settings.scheme))throw Error('Некорректные параметры');assertMotorChains(p);applyDeviceDefaults(p);syncMotorColumns(p);p.next=Math.max(Number(p.next)||1,...[...ids,...cs].map(s=>(Number(s.slice(1))||0)+1));normalizeColumns(p);if(p.columns.length&&p.settings.mountingLayoutRevision!==4)autoLayout(p);if(p.devices.some(d=>d.columnId&&d.slot+moduleRule(d,p.settings.form).m>MOUNTING_MODULES))autoLayout(p);if(overfilledModularRails(p))repackModularRails(p);if(['3b','4b'].includes(p.settings.form)&&(p.settings.individualDoorLayoutRevision!==1||p.devices.some(d=>FAMILIES[d.frame]?.family==='CCB'&&d.role!=='incoming'&&!d.orientationManual&&!d.motorChain?.directFeed&&d.orientation!==(d.role==='tie'&&ccbInputGroup(p)?'vertical':'horizontal'))))autoLayout(p);
 // Old slots describe the top of a 7M envelope. Keep the physical rail
 // centre fixed when opening those layouts, including manually spaced rows.
 if(p.settings.dinRowModules==null&&p.settings.mountingLayoutRevision===4){
  for(const d of p.devices)if(isModular(d)&&d.columnId)d.slot+=(7-DIN_ROW_HEIGHT)/2;
 }
 p.settings.dinRowModules=DIN_ROW_HEIGHT;
 p.settings.order??='center';
 if(p.columns.length&&p.settings.order==='edges'&&ccbInputGroup(p)&&!p.settings.compactEdgeOrderRevision){
  arrangeIncomerColumns(p);
  applyEngineeringSettings(p);
 }
 if(needsSharedLayout(p))return autoLayout(p);
 planRisers(p);
 if(placeSingleIncomer(p,true))planRisers(p);
 return p;
}

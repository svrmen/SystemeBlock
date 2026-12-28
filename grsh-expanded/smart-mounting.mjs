import {ioEnvelope,io200Clearance} from './smart-io-selection.mjs';
// Smart automation mounting envelope: physical proposal, no wiring/clearance approval.
import {mainFrameX} from './cabinet-routing.mjs';
import {ifmLayout,ifmRailCapacity,mountingModules} from './layout-rules.mjs';
import {DIN_WIDTH,DIN_RAIL_HEIGHT,DIN_PLATE_HEIGHT,DIN_ROW_HEIGHT} from './modular.mjs';
import {networkHostLoads} from './smart-network.mjs';
export const SMART_IFM_BLOCK='SPC-CM-01-06_IFM Modbus';
export const IFM_FRONT=Object.freeze({width:17.994835007039,minY:-42.5,maxY:57.03010962146});
const make=(code,label,w,h,depth=67)=>({code,label,w,h,depth});
// SystemeGate 100: https://systeme.ru/products/kachestvo-elektroenergii/systemegate-100
// Layout uses frontal W × H and depth; the catalogue gives W × D × H = 36 × 65 × 90.
const gate=make('GW0101/GW0102','SystemeGate 100',36,90,65);
const head=make('SM110204','IO200 / EtherCAT',34,90);
const di=make('SM210H04','DI16 · PNP 24 В',14,90);
const dout=make('SM310H04','DO16 · PNP 24 В',14,90);
// Use the conservative catalogue width, not the smaller 6.5 mm detail drawing.
const terminal=make('SMTER0100','Терминальный модуль IO200 · габарит 9 мм',9,90);
const optional=make('','Место под питание / клеммы',72,90,0);
const occupancy=new Set(['plate','upstream','device','dinRail','ifm','avrRail','avrControl']);
const near=(a,b)=>a.x+a.w/2>b.x-b.w/2&&a.x-a.w/2<b.x+b.w/2&&a.y+a.h/2>b.y-b.h/2&&a.y-a.h/2<b.y+b.h/2;
const panelEntry=(p,x)=>p.columns.find(c=>c.id===x);
const skipType=new Set(['gw101','gw102','io']);
const boundedQty=(x,cap=1000)=>Math.max(0,Math.min(cap,Number(x)||0));
// These margins are layout allowances, not manufacturer's isolation distances.
const edge=16,gateGap=4,step=50,firstY=2000;
const bottomSlot=mountingModules-ifmLayout.rowModules;
const atY=slot=>firstY-(slot+ifmLayout.rowModules/2)*step;
const same=(a,b)=>Math.abs(a-b)<.01;
const left=b=>b.x-b.w/2,right=b=>b.x+b.w/2;
const supplyNote=code=>code==='GW0102'?'95–250 В AC/DC: отдельно от IFM. Проверить источник и разделение цепей.':
 code==='GW0101'?'12–36 В DC: проверить источник, нагрузку и разделение цепей. Питание от IFM не предусмотрено.':
 'Выбрать питание шлюза: GW0101 (12–36 В DC) или GW0102 (95–250 В AC/DC).';
function pick(s,pl,host,width){
 const out=[],open=[];
 const entries=s.extras.filter(x=>x.active&&x.panelId===pl.id);
 const used=[];
 for(const g of pl.gateways){
  if(g.invalid||!['GW0101','GW0102'].includes(g.ref)){
   open.push({panelId:pl.id,type:'gw',uid:g.id+'#0',gatewayId:null,code:g.ref,name:g.ref,qty:g.qty,
    reason:'Проверьте артикул и идентификатор шлюза'});continue;
  }
  for(let i=0;i<boundedQty(g.qty);i++)used.push({...gate,code:g.ref,uid:g.id+'#'+i,status:'specified',
   gatewayId:g.id,gatewayIndex:i,label:g.ref});
 }
 // A remote IFM is counted at its actual rail. Never move a specified gateway to another panel.
 const specified=pl.gateways.reduce((n,g)=>n+boundedQty(g.qty),0);
 const qty=boundedQty(host?.gatewaysProposed??Math.max(0,(host?.gatewaysRecommended??pl.gatewaysRecommended)-specified));
 const candidates=Array.from({length:qty},(_,i)=>({...gate,
  ...(s.routing.assumptions.smartIoSelection?{code:'GW0101'}:{}),uid:'reserve-gw-'+i,status:'estimate',
  gatewayId:null,gatewayIndex:i,label:s.routing.assumptions.smartIoSelection?'GW0101 · расчёт 24 В DC':'GW100 · выбор питания'}));
 if(used.length||qty)out.push({type:'gw',items:[...used,...candidates],atomic:false});
 if(pl.ioSelection){
  const selection=pl.ioSelection;
  for(const station of selection.stations){
   const items=station.items.map(v=>({...v,supplyConfirmed:false,supplyNote:'24 В DC · система и поле раздельно, нагрузку проверить'}));
   if(station.spaceMM)items.push({...optional,w:station.spaceMM,status:'space',stationIndex:station.index,
    stationProposed:station.proposed,uid:'io-'+station.index+'-'+items.length});
   out.push({type:'io',items,atomic:true,io200:true});
  }
  if(selection.truncated)open.push({panelId:pl.id,type:'io',name:'Дополнительные острова IO200',
   qty:selection.stationCount-selection.stations.length,reason:'Не показаны на эскизе; пересмотрите распределение по панелям'});
 }else if(pl.di||pl.do||pl.ioStations){
  // IO200 catalogue pp. 6, 13–15, 27, 35 (PDF 8, 15–17, 29, 37):
  // contiguous island, max 32 I/O slices, one terminating SMTER0100.
  // Never split an island across rails. A second head is a proposal, not an order.
  const inputs=pl.di16??Math.ceil((pl.di||0)/16),outputs=pl.do16??Math.ceil((pl.do||0)/16);
  const fixed=head.w+terminal.w+optional.w;
  let cap=0;
  while(cap<32&&fit({},fixed+(cap+1)*di.w,s.routing.assumptions.reservePct).need<=width)cap++;
  const stations=Math.max(1,pl.ioStations||0,Math.ceil((inputs+outputs)/Math.max(1,cap)));
  const limit=16; // More than the physical 32М/3М envelope. Bound malformed/imported projects.
  if(stations>limit)open.push({panelId:pl.id,type:'io',name:'Дополнительные острова IO200',qty:stations-limit,
    reason:'Не помещаются в одной панели: проверьте число островов и распределение сигналов'});
  for(let i=0;i<Math.min(stations,limit);i++){
   // Distribute the two remainders from opposite ends to avoid a needless extra station.
   const nIn=Math.floor(inputs/stations)+(i<inputs%stations?1:0);
   const nOut=Math.floor(outputs/stations)+(i>=stations-(outputs%stations)?1:0);
   const codes=[head,...Array(nIn).fill(di),...Array(nOut).fill(dout),terminal,optional];
   out.push({type:'io',items:codes.map((v,n)=>({...v,status:n===codes.length-1?'space':'estimate',
    stationIndex:i,stationProposed:i>=(pl.ioStations||0),uid:'io-'+i+'-'+n})),atomic:true});
  }
 }
 for(const e of entries)if(!skipType.has(e.type))open.push({panelId:pl.id,name:e.spec.name,qty:e.qty,reason:'Нужны артикул и монтажные размеры'});
 for(const a of s.panels.find(x=>x.id===pl.id)?.devices??[]){
  if(a.rows.some(r=>r.port==='rtu'&&r.via?.includes('Motor COM')))open.push({panelId:pl.id,name:a.d.name+' · Motor COM / привод',qty:1,reason:'Не подтверждены исполнение привода и его монтаж'});
 }
 return {out,open};
}

// Use the actual occupied IFM span, not the number of logical routes. Only the free area
// after the last IFM can be reused: a gateway must never break an IFM jumper group.
function sharedZones(geometry,blocks,col,depth=gate.depth){
 const zones=[],frameLeft=mainFrameX(col),frameRight=frameLeft+col.width;
 for(const rail of blocks){
  if(rail.category!=='dinRail'||!rail.communication||rail.id!==col.id)continue;
  const slot=Math.round((firstY-rail.y)/step-ifmLayout.rowModules/2);
  if(slot<0||(slot>bottomSlot&&!geometry.communications?.rows.some(r=>r.diagramOnly&&r.c.id===col.id&&r.slot===slot))||!same(atY(slot),rail.y)||!(rail.h>=DIN_RAIL_HEIGHT)||
     !(rail.w>0)||left(rail)<frameLeft||right(rail)>frameRight)continue;
  const onRow=b=>b.id===col.id&&same(b.y,rail.y);
  const plate=blocks.find(b=>b.category==='plate'&&b.communication&&onRow(b)&&
   left(b)<=left(rail)&&right(b)>=right(rail)&&b.h>=DIN_PLATE_HEIGHT);
  const modules=blocks.filter(b=>b.category==='ifm'&&onRow(b)).sort((a,b)=>a.x-b.x);
  if(!plate||!modules.length||modules.length>ifmRailCapacity()||
   modules.some((b,i)=>!(b.w>=IFM_FRONT.width)||!Number.isFinite(b.x)||left(b)<left(rail)||
    right(b)>right(rail)||i&&left(b)<right(modules[i-1])-.01))continue;
  const start=right(modules.at(-1)),ifmOccupiedMM=start-left(rail);
  let stop=right(rail);
  const z=rail.z-(rail.dep+depth)/2;
  const area={x:(stop+start)/2,y:rail.y,w:stop-start,h:DIN_PLATE_HEIGHT};
  for(const b of geometry.solids){
   if(b===rail||b===plate||!near(area,b))continue;
   // smartFacadeDrawing also includes the same native MP_Mf_3M as an anonymous exact plate.
   if(b.category==='plate'&&b.id==null&&!b.modular&&same(b.x,plate.x)&&same(b.y,plate.y)&&
     same(b.w,plate.w)&&same(b.h,plate.h))continue;
   // Back-plane busbars and cables only obstruct when they intersect the actual gateway depth.
   if(!occupancy.has(b.category)&&!(['copper','cable','frame'].includes(b.category)&&
    Number.isFinite(z)&&Math.abs(b.z-z)<(b.dep+depth)/2))continue;
   stop=Math.min(stop,left(b));
  }
  if(stop-start<gate.w+2*edge)continue;
  zones.push({...area,x:(stop+start)/2,w:stop-start,slot,sharedIfm:true,railW:rail.w,
   ifmOccupiedMM,ifmCount:modules.length,...(Number.isFinite(z)?{z}:{})});
 }
 return zones.sort((a,b)=>b.slot-a.slot||a.x-b.x);
}

// The full occupied span (including the existing IFM row) carries the project reserve.
// "w" is only the newly available portion; "railW" is the entire supporting DIN rail.
function fit(b,sum,reserve){
 const totalOccupiedMM=sum+(b.ifmOccupiedMM??0);
 const reserveMM=Math.ceil(totalOccupiedMM*reserve/100);
 return {occupiedMM:sum,totalOccupiedMM,reserveMM,need:sum+reserveMM+2*edge};
}
function gateCapacity(b,reserve){
 let n=0;
 while(n<DIN_WIDTH/gate.w&&fit(b,(n+1)*gate.w+n*gateGap,reserve).need<=b.w)n++;
 return n;
}
export function planSmartMounting(project,geometry,schedule,{diagramOverflow=false}={}){
 const rails=[],items=[],unplaced=[];
 if(!project.settings.smartPanel)return {rails,items,unplaced};
 const startPhys=geometry.solids.filter(b=>occupancy.has(b.category)).map(b=>
  b.category==='plate'&&b.modular?{...b,h:DIN_ROW_HEIGHT*step}:b);
 const reserve=schedule.routing.assumptions.reservePct;
 const loads=networkHostLoads(schedule,project);
 for(const pl of schedule.routing.panels){
  const col=panelEntry(project,pl.id);if(!col)continue;
  const x=mainFrameX(col)+col.width/2,w=Math.min(DIN_WIDTH,col.width-130);
  const {out,open}=pick(schedule,pl,loads.get(pl.id),w);unplaced.push(...open);
  const candidates=Array.from({length:bottomSlot+1},(_,i)=>({slot:bottomSlot-i,x,y:atY(bottomSlot-i),
   w,h:DIN_PLATE_HEIGHT,railW:w,sharedIfm:false})).filter(c=>c.w>=100&&!startPhys.some(b=>near(c,b)));
  const free=b=>!rails.some(r=>r.panelId===pl.id&&(r.slot===b.slot||near(r,b)));
  // Only after exhausting dedicated 3М positions, reserve the free right
  // end of an actual LV communications rail. One complete IO island remains
  // contiguous, after IFM and (if present) GW0101; never on an AC gateway rail.
  // Reserve applies to the whole occupied span; the IO200 clearances are extra.
  function shareLowVoltageTail(devs){
   const zones=sharedZones(geometry,startPhys,col,head.depth).filter(z=>z.y>=0&&z.slot<=bottomSlot);
   for(const keepSpace of [true,false]){
    if(!keepSpace&&!devs.some(v=>v.status==='space'))break;
    const bank=keepSpace?devs:devs.filter(v=>v.status!=='space');
    const size=bank.reduce((q,d)=>q+d.w,0);
    for(const z of zones){
     const old=rails.find(r=>r.panelId===pl.id&&r.slot===z.slot);
     if(old&&(!old.sharedIfm||old.type!=='gw'||old.hasIO)||!old&&!free(z))continue;
     const placed=items.filter(d=>d.panelId===pl.id&&d.railSlot===z.slot);
     if(placed.some(v=>v.type!=='gw'||v.code!=='GW0101'))continue;
     const start=Math.max(left(z),...placed.map(v=>right(v)));
     // Reserve applies once to equipment widths. Preserve the full actual
     // IFM→GW separation (including any inter-gateway gaps) and the IO200
     // clearances independently. Empty millimetres are not equipment.
     const gwWidth=placed.reduce((sum,d)=>sum+d.w,0);
     const gapMM=Math.max(0,start-left(z)-gwWidth);
     const occupiedMM=gwWidth+size;
     const totalOccupiedMM=z.ifmOccupiedMM+occupiedMM;
     const reserveMM=Math.ceil(totalOccupiedMM*reserve/100);
     const clearanceMM=gapMM+io200Clearance.left+io200Clearance.right;
     const need=occupiedMM+clearanceMM+reserveMM;
     if(need>z.w||z.h<head.h+io200Clearance.top+io200Clearance.bottom)continue;
     const sharedRail={...z,panelId:pl.id,type:old?.type??'io',hasIO:true,hasGateway:placed.length>0,
      occupiedMM,totalOccupiedMM,reserveMM,gapMM,clearanceMM,need,spanMM:z.ifmOccupiedMM+need,freeMM:z.w-need,clearance:io200Clearance,
      separateSupplySpace:!keepSpace||!bank.some(v=>v.status==='space')};
     if(old)Object.assign(old,sharedRail);else rails.push(sharedRail);
     let at=start+io200Clearance.left;
     for(const d of bank){
      if(d.status==='space')at+=io200Clearance.right;
      items.push({...d,panelId:pl.id,type:'io',x:at+d.w/2,y:z.y,railSlot:z.slot,sharedIfm:true,
       ...(Number.isFinite(z.z)?{z:z.z}:{}),supplyConfirmed:false,
       supplyNote:d.supplyNote+(sharedRail.separateSupplySpace?' · питание/клеммы разместить отдельно':'')});
      at+=d.w;
     }
     return true;
    }
   }
   return false;
  }
  function stack(devs,type,shared,io200=false){
   const gap=type==='io'?0:gateGap; // IO200 slices mate through the side bus.
   const sum=devs.reduce((n,d)=>n+d.w,0)+Math.max(0,devs.length-1)*gap;
   const sizing=io200?ioEnvelope(sum,reserve):fit(shared??{},sum,reserve);
   let b=shared??candidates.find(b=>b.w>=sizing.need&&free(b)&&
    (!io200||b.h>=90+io200Clearance.top+io200Clearance.bottom));
   if(!b&&io200&&shareLowVoltageTail(devs))return;
   // A virtual IO island below the cabinet must not appear physically wired.
   // Keep the planned station and its channels in the network/BOM instead.
   if(!b&&diagramOverflow&&type!=='io'&&sizing.need<=w){
    let slot=44;
    while(geometry.communications.rows.some(r=>r.c.id===pl.id&&r.slot===slot)||rails.some(r=>r.panelId===pl.id&&r.slot===slot))slot+=7;
    b={slot,x,y:atY(slot),w,h:DIN_PLATE_HEIGHT,railW:w,sharedIfm:false};
   }
   if(!b){
    const ifmHere=type==='gw'&&startPhys.some(v=>v.category==='ifm'&&v.id===pl.id);
    for(const d of devs){
     let reason=sizing.need>w?'Сборка с запасом шире рейки':'Нет свободной зоны 3М';
     if(ifmHere)reason=d.code==='GW0102'
      ?'GW0102 (95–250 В AC/DC): не совмещён с IFM без проверки разделения цепей. Нет отдельной зоны 3М.'
      :'Рейка IFM занята или не проходит проверку с запасом '+reserve+'%. Нет отдельной зоны 3М.';
     const power=type==='gw'?{supplyConfirmed:false,supplyNote:supplyNote(d.code)}:{};
     unplaced.push({...d,...power,panelId:pl.id,type,name:d.label,qty:1,reason});
    }
    return;
   }
   const rail={...b,panelId:pl.id,type,...sizing,freeMM:b.w-sizing.need};
   let at=left(b)+(io200?io200Clearance.left:edge);
   for(const d of devs){
    if(io200&&d.status==='space')at+=io200Clearance.right;
    const a={...d,panelId:pl.id,railSlot:b.slot,x:at+d.w/2,y:b.y,type,sharedIfm:b.sharedIfm};
    if(type==='gw'){
     if(shared&&a.status==='estimate'){
      a.code='GW0101';a.label='GW0101 · предложение, питание проверить';
     }
     if(Number.isFinite(b.z))a.z=b.z;
     a.supplyConfirmed=false;a.supplyNote=supplyNote(a.code);
    }
    items.push(a);at+=d.w+gap;
   }
   rails.push(rail);
  }
  for(const g of out){
   if(g.atomic){stack(g.items,g.type,null,g.io200);continue;}
   // GW0102 and unknown high-voltage variants never share a low-voltage IFM rail.
   // An auto GW0101 is only a provisional footprint; no BOM, power feed or port is added.
   const low=g.items.filter(d=>d.code==='GW0101'||d.status==='estimate');
   const zones=low.length?sharedZones(geometry,startPhys,col)
    .map(b=>({b,cap:gateCapacity(b,reserve)})).filter(a=>a.cap>0):[];
   const sharedItems=new Set();
   let index=0;
   for(const [i,{b,cap}] of zones.entries()){
    if(index>=low.length)break;
    if(!free(b))continue;
    // Prefer a local gateway at each populated rail before packing a second one beside it.
    const n=Math.min(cap,Math.max(1,low.length-index-(zones.length-i-1)));
    const part=low.slice(index,index+n);
    stack(part,g.type,b);index+=part.length;
    for(const d of part)sharedItems.add(d);
   }
   const groups=new Map();
   for(const d of g.items)if(!sharedItems.has(d)){
    if(!groups.has(d.code))groups.set(d.code,[]);
    groups.get(d.code).push(d);
   }
   const usable=Math.max(1,gateCapacity({w},reserve));
   for(const group of groups.values())for(let i=0;i<group.length;i+=usable)
    stack(group.slice(i,i+usable),g.type);
  }
 }
 for(const p of schedule.routing.unassigned??[])if(p.rtu||p.di||p.do||p.gateways.length||p.ioStations)unplaced.push({panelId:null,name:'Неназначенные устройства',qty:1,reason:'Сначала назначить физическую панель'});
 return {rails,items,unplaced,reservePct:reserve,planningOnly:true};
}

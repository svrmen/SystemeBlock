import {motorDoorColumns,closedMotorCopper} from './motor-facade.mjs';
import {paintMotorDetails,paintMotorPlan} from './motor-plate-view.mjs';
import {isDirectMotorFeed,motorPlate} from './motor-chain.mjs';
import {avrAssemblyPlan,buildCabinetView,buildGeometry,clone,columnLabel,columnWidth,mainBus,placements} from './core.mjs';
import {frameParts,mainFrameX} from './cabinet-routing.mjs';
import {drawMeter} from './smart-pm-drawing.mjs';
import {cabinetProjection,drawInlineKM} from './layout-drawing.mjs';
import {avrControllerName,drawing} from './drawing.mjs';
import {moduleRule} from './catalog.mjs';
import {DIN_WIDTH,isModular,modularSpan} from './modular.mjs';
import {sharedIncomerLayout,ifmLayout} from './layout-rules.mjs';
import {ccbGroupPose,ccbIncomerDoorColumns} from './ccb-inputs.mjs';
import {IFM_FRONT,SMART_IFM_BLOCK,planSmartMounting} from './smart-mounting.mjs';
import {signalSchedule} from './smart-panel.mjs';

const acbBlocks={
 ACB1:{fixed:['DF_SPA1_3P_F_9M','Door SPA1_F_9M',450,'Door'],
  drawout:['DF_SPA1_3P_9M','Door SPA1_9M',450,'Door']},
 ACB2:{fixed:['DF_SPA2_3P_F_12M','Door SPA2_F_12M',600,null],
  drawout:['DF_SPA2_3P_12M','Door SPA2_12M',600,'IP31']},
};
const acb3Facade=['DF SPA3_3P_13M_1','Door SPA3_13M_W1200_D',650,'IP31'];
const acbFourPoleBlocks={
 ACB1:{fixed:['DF_SPA1_4P_F_9M','Door SPA1_F_9M_2',450,'Door'],
  drawout:['DF_SPA1_4P_9M','Door SPA1_9M_2',450,'Door']},
 ACB2:{drawout:['DF_SPA2_4P_12M_F','Door SPA2_12M_2',600,'IP31']},
};
const acbAssembly=d=>d.frame==='ACB3'?acb3Facade:(d.poles===4?acbFourPoleBlocks:acbBlocks)[d.frame]?.[d.mount];
const plinthWidths=new Set([400,600,700,800,900,1000,1100,1200,1300]);
const busbarLengths={60:1924.118130786628,80:1924.048040721829,100:1924.329292860615,125:1924.048040721829};
const transferBases={60:1962.059065393313,80:1961.988975328515,100:1962.270227467301,125:1961.988975328515};
const smallCcb=new Set(['CCB100','CCB160','CCB250']);
const largeCcb=new Set(['CCB400','CCB630']);
const ccbTripStates={
 'TM-D':'TMD','SystemeLogic 2.2':'22L','SystemeLogic 5.2E':'52E',
 'SystemeLogic 1.2M':'12M','SystemeLogic 2.2M':'22M','SystemeLogic 2.3':'23L',
 'SystemeLogic 5.3E':'53E','SystemeLogic 1.3M':'13M','SystemeLogic 2.3M':'23M',
};
const doorSizes=[40,36,32,24,20,16,15,13,12,11,10,9,8,6,5,4,2,1];
const plainStates=new Set([3,4,6,8,9,10,11,12]);
const verticalStates={3:'3M Top Bpttom',4:'4M Top Bottom',6:'6M Top-Bottom',8:'8M Top Bottom',
 9:'9M Top Bottom',10:'10M Top-Bpttom',11:'11M Top-Bottom',12:'12M Top-Bottom'};
const buswayPlan={800:'800',1000:'1000',1250:'1250',1600:'1600',2000:'2000',2500:'2500',
 3200:'3200',4000:'4000',5000:'5000',6300:'6300 CU'};
const dinFamilies={
 CITY9:'City9 Set_АВ',S9FN:'Systeme9_MCB',S9FH:'Systeme9_MCB',S9HH:'Systeme9_MCB 125',
};
const rcboBlocks={C9D:'City9 Set_Dif_2P',S9D:'Systeme9_АВДТ_2P'};

function isBreaker(d){
 return d.kind==='breaker'&&[3,4].includes(d.poles)&&!d.customSize;
}

function catalogCcb(d){
 return [3,4].includes(d.poles)&&!d.customSize&&(smallCcb.has(d.frame)||largeCcb.has(d.frame));
}

function ccbHorizontalModules(d){
 return smallCcb.has(d.frame)?(d.poles===4?4:3):(d.poles===4?6:4);
}

function horizontalCcbPlate(d){
 if(d.orientation!=='horizontal'||!['fixed','plug'].includes(d.mount))return null;
 const modules=ccbHorizontalModules(d);
 const name=`MP_SPC${smallCcb.has(d.frame)?250:630}_${d.poles}P_${modules}M_H`;
 return {name,state:d.mount==='fixed'?'Fixed':'Plug-In',w:600,h:modules*50};
}

// An actual W700, 2b breaker row only. A null name means the same geometric
// envelope as buildGeometry, NOT a catalogue plate, an SKU or a WD chassis.
// Each projection centres it on its own QF datum; do not move other rows.
export function ordinaryCcbPlate2b(project,d,c,slotHeight){
 if(project.settings.form!=='2b'||c?.width!==700||!d||d.columnId!==c.id||!c.devices.includes(d.id)||
    d.kind!=='breaker'||![3,4].includes(d.poles)||!largeCcb.has(d.frame)||d.motorChain||
    !['vertical','horizontal'].includes(d.orientation)||!['fixed','plug','drawout'].includes(d.mount))return null;
 const stock=catalogCcb(d)?horizontalCcbPlate(d):null;
 if(stock)return stock;
 const height=slotHeight??ccbGroupPose(project,d,c)?.slotHeight??moduleRule(d,'2b').m*50;
 return {name:null,state:null,w:c.width-70,h:height-(d.orientation==='horizontal'?0:8)};
}

function addBlock(g,name,x,y,{state=null,sx=1,sy=1,angle=0,layer='NKU_FACADE_BLOCK'}={}){
 g.shapes.push({type:'insert',name,x,y,state,sx,sy,angle,layer});
}

function feederDoorModules(modules,preferred){
 const other=preferred===3?4:3;
 for(let remainder=0;remainder<=Math.min(2,modules);remainder++){
  for(let n=Math.floor((modules-remainder)/preferred);n>=0;n--){
   const left=modules-remainder-n*preferred;
   if(left%other===0)return [
    ...Array(n).fill(preferred),...Array(left/other).fill(other),...(remainder?[remainder]:[]),
   ];
  }
 }
 return [];
}

function facadeBusTrace(g,model){
 const {left,bottom}=g.frontBounds,vertical=[],levels=new Map();
 for(const {points,b,section} of model.routes){
  for(let i=1;i<points.length;i++){
   const [ax,ay]=points[i-1],[bx,by]=points[i];
   const x0=left+Math.min(ax,bx),x1=left+Math.max(ax,bx);
   const y0=bottom-Math.max(ay,by),y1=bottom-Math.min(ay,by);
   if(x0===x1&&y0!==y1)vertical.push({x:x0,y0,y1,section});
   else if(y0===y1&&x0!==x1){
    const key=`${section}:${y0}`;
    if(!levels.has(key))levels.set(key,[]);
    levels.get(key).push({x0,x1,y:y0,section,rows:b.rows});
   }
  }
 }
 const horizontal=[];
 for(const level of levels.values()){
  for(const segment of level.sort((a,b)=>a.x0-b.x0)){
   const previous=horizontal.at(-1);
   if(previous?.section===segment.section&&previous.y===segment.y&&segment.x0<=previous.x1+.01){
    previous.x1=Math.max(previous.x1,segment.x1);
    previous.rows=Math.max(previous.rows,segment.rows);
   }else horizontal.push(segment);
  }
 }
 return (x,y,w,h)=>{
  const end=x+w,base=y+h;
  const uprights=vertical.filter(v=>v.x>x+5&&v.x<end-5&&Math.min(v.y1,base)-Math.max(v.y0,y)>12);
  const bands=horizontal.filter(l=>l.y>=y&&l.y<base&&Math.min(l.x1,end)-Math.max(l.x0,x)>12);
  let turn;
  for(const l of bands){
   const side=l.x0<x+5?'Left':l.x1>end-5?'Right':null;
   if(!side||l.x0<x+5&&l.x1>end-5)continue;
   const joint=side==='Left'?l.x1:l.x0;
   const v=uprights.find(v=>Math.abs(v.x-joint)<.01&&v.section===l.section&&(Math.abs(v.y0-l.y)<.01||Math.abs(v.y1-l.y)<.01));
   if(v)turn={side,position:Math.abs(v.y0-l.y)<.01?'Top':'Bottom'};
  }
  const rise=Math.max(0,...uprights.map(v=>Math.min(v.y1,base)-Math.max(v.y0,y)));
  return {vertical:rise>0,shortRise:rise>0&&rise<h*.72,upper:bands.some(l=>l.y<y+h/2),
   lower:bands.some(l=>l.y>=y+h/2),rows:Math.max(1,...bands.map(l=>l.rows??1)),turn};
 };
}

function narrowDoorState(size,trace){
 if(trace.turn&&([3,4].includes(size)||size===6&&trace.turn.side==='Left')){
  return `${size}M ${trace.turn.side} ${trace.turn.position}`;
 }
 return trace.vertical&&verticalStates[size]|| (plainStates.has(size)?`${size}M`:null);
}

function wideDoorState(size,{upper,lower,vertical,rows}){
 if(upper&&size===13&&rows===2)return vertical?'HBx2 Top':'HBx2';
 if(lower&&size===14&&rows===2)return vertical?'HB2 Bottom':'HBx2';
 if(upper&&[10,16].includes(size))return vertical?'HB Top':'HB';
 if(lower&&size===11)return vertical?'HB Bottom':'HB';
 if(lower&&size===17&&vertical)return 'HB Bottom';
 return 'Door';
}

function plainDoors(g,x,y,width,height,trace,preferred){
 if(height<=0)return;
 if(width===1200){
  const modules=height/50,available=[17,16,14,13,11,10];
  const size=available.find(n=>n===modules)||available.reduce((best,n)=>Math.abs(n-modules)<Math.abs(best-modules)?n:best);
  addBlock(g,'Door W1200_'+size+'M',x,y,{sy:modules/size,state:wideDoorState(size,trace(x,y,width,height))});
  return;
 }
 const panel=size=>{
  const shape=trace(x,y,width,size*50);
  if(size===5&&shape.vertical)addBlock(g,'Door W700_5M - 5M Top-Bottom',x,y);
  else addBlock(g,'Door W700_'+size+'M',x,y,{state:narrowDoorState(size,shape)});
  y+=size*50;
 };
 if(preferred){
  for(const size of feederDoorModules(Math.round(height/50),preferred))panel(size);
  return;
 }
 for(const size of doorSizes)while(height>=size*50){
  if(size===6&&trace(x,y,width,300).turn?.side==='Right'){
   panel(3);
   panel(3);
  }else panel(size);
  height-=size*50;
 }
}

function capDoor(g,x,y,position,trace,defaultBand=false,incomer=false){
 const shape=trace(x,y,700,200);
 const hasBand=shape.upper||shape.lower||defaultBand;
 if(shape.turn||!hasBand&&(shape.vertical||incomer)){
  addBlock(g,'Door W700_4M',x,y,{state:narrowDoorState(4,shape)});
 }else{
  const state=shape.vertical?`HB ${position}`:hasBand?'HB':'Door';
  addBlock(g,`Door_V700_4M_HB ${position}`,x,y,{state});
 }
}

function doubleBusDoor(g,x,y,position,shape){
 const state=shape.vertical?`HBx2 ${position}`:'HBx2';
 addBlock(g,`Door_V700_8M_HB - ${state}`,x,y);
}

function wideTieMnemonic(g,x,row,avr,routes){
 const {left,top,bottom}=g.frontBounds,center=x+600;
 const {height,top:deviceTop,poses}=row,id=poses[0].d.id;
 const stroke=(x1,y1,x2,y2)=>{
  const horizontal=y1===y2,length=horizontal?Math.abs(x2-x1):Math.abs(y2-y1);
  if(!length)return;
  addBlock(g,'Bar mnemo - Straight',Math.min(x1,x2),Math.min(y1,y2),
   {sy:length/125,angle:horizontal?90:0,layer:'NKU_BUSBAR_MNEMONIC'});
 };
 for(const route of routes.filter(r=>r.id===`TIE-IN-${id}`||r.id===`TIE-OUT-${id}`)){
  const [a,turn,b]=route.points;
  const edgePoint=a[1]===turn[1]?a:b;
  const side=Math.sign(left+edgePoint[0]-center),edge=side<0?x:x+1200;
  const upper=bottom-turn[1]<top+1100,double=route.b.rows===2;
  for(let i=0;i<route.b.rows;i++){
   // Match the bar heights on the adjoining W200/W400 door.
   const y=top+(upper?212.188+i*200:2012-i*200);
   const end=upper?deviceTop:deviceTop+height;
   const port=center+(double?side*(32.5+i*65):0);
   if(avr&&Math.min(y,end)<avr[1]&&Math.max(y,end)>avr[0]){
    const lane=center+side*(245+i*65);
    const clearance=upper?avr[1]:avr[0];
    const jog=clearance+(end-clearance)*(i+1)/(route.b.rows+1);
    stroke(edge,y,lane,y);
    stroke(lane,y,lane,jog);
    stroke(lane,jog,port,jog);
    stroke(port,jog,port,end);
   }else{
    stroke(edge,y,port,y);
    stroke(port,y,port,end);
   }
  }
 }
}

function sideDoor(g,x,y,width,side,trace){
 const shape=trace(x,y,width,2000),double=shape.rows===2;
 const {upper,lower,vertical}=shape,level=upper?'Top':'Bottom',bank=double?'HBx2':'HB';
 let state=side,sx=1;
 if(vertical&&upper&&lower){
  if(width===400){
   state=`Right ${double?'HBx2 ':''}Transfer`;
   if(side==='Left')sx=-1;
  }else state=double?`${side}${side==='Left'?'  ':' '}HBx2 Transfer`:`${side} Transfer`;
 }else if(width===200&&vertical){
  state=upper||lower?`${side} VB ${bank} ${level}${shape.shortRise?' Coup':''}`:`${side} VB`;
 }else if(upper||lower){
  if(width===200&&side==='Left'){
   state=`Right ${bank} ${level}`;
   sx=-1;
  }else state=`${side} ${bank} ${level}`;
 }
 addBlock(g,'Door W'+width,sx===1?x:x+width,y,{state,sx});
}

function barBlock(g,x,y,width,length,horizontal){
 const available=Object.keys(busbarLengths).map(Number);
 const stock=available.reduce((best,n)=>Math.abs(n-width)<Math.abs(best-width)?n:best);
 addBlock(g,'Busbar '+stock,horizontal?x-length/2:x,horizontal?y:y+length/2,
  {sx:width/stock,sy:length/busbarLengths[stock],angle:horizontal?-90:0,layer:'NKU_BUSBAR'});
}

function addCopper(g,model,planTop=null){
 const localBusOnly=planTop!==null&&!model.routes.some(r=>r.type==='main');
 for(const b of model.solids){
  if(b.category!=='copper'||localBusOnly&&b.routeType==='connection')continue;
  const second=planTop===null?b.h:b.dep,horizontal=b.w>second;
  const width=Math.min(b.w,second),length=Math.max(b.w,second);
  const x=g.frontBounds.left+b.x,y=planTop===null?g.frontBounds.bottom-b.y:planTop+model.depth-b.z;
  const base=busbarLengths[width];
  if(planTop===null&&base&&!horizontal&&b.routeType==='main'){
   const sy=length/base;
   addBlock(g,'Vertical Transfer',x-width/2-3,y+length/2-transferBases[width]*sy,
    {state:String(width),sy,layer:'NKU_BUSBAR'});
  }else if(b.routeType!=='connection'||b.dep===5||b.bend&&planTop===null)barBlock(g,x,y,width,length,horizontal);
 }
}

function ccbAssembly(g,pose,start,cx,cy,drawPlate=true){
 const {d}=pose,small=smallCcb.has(d.frame),horizontal=d.orientation==='horizontal',four=d.poles===4;
 const w=small?(four?140:105):(four?185:140),h=small?161:256;
 const plate=drawPlate&&horizontalCcbPlate(d);
 if(plate)addBlock(g,plate.name,start+50,cy-plate.h/2,{state:plate.state});
 const name=small?`SPC250_${d.poles}p`:four?'SPC630_4p_180':'SPC630_3p';
 const state=d.kind==='switch'?'NA':ccbTripStates[d.trip]??(small?'TMD':'23L');
 const direction=d.role==='incoming'?-1:1;
 addBlock(g,name,horizontal?cx+direction*h/2:cx-w/2,horizontal?cy+direction*w/2:cy+h/2,
  {state,angle:(horizontal?direction*90:0)-(four&&!small?90:0)});
 return horizontal?[cx+h/2+22,cy+7,26,false]:[cx,cy-h/2-12,22,true];
}

function dinRail(g,x,y,length=DIN_WIDTH){
 addBlock(g,'Din rail',x,y,{angle:-90,sy:length/1600,layer:'NKU_DIN_RAIL'});
}

function avrPanel(g,x,y,width,caption){
 const plateX=x+(width-600)/2,center=x+width/2;
 for(let row=0;row<3;row++){
  addBlock(g,'MP_Mf_3M',plateX,y+row*150,{layer:'NKU_AVR_INTERNAL'});
  dinRail(g,plateX+84,y+75+row*150);
 }
 const devices=(name,row,positions)=>positions.forEach(at=>
  addBlock(g,name,plateX+at,y+75+row*150,{layer:'NKU_AVR_INTERNAL'}));
 const series=(start,count,pitch)=>Array.from({length:count},(_,i)=>start+i*pitch);
 devices('DP102-C10_1P',0,series(84.5,9,18));
 devices('DP102-C10_2P',0,series(246.5,3,36));
 devices('Клеммник1-1s',0,[407]);
 devices('NSYTRV42',0,series(416.5,15,6));
 devices('NSYTRAABV35',0,[506.5]);
 devices('SystemeSig EMR 4CO',1,series(84,6,27));
 devices('SystemeSig EMR 2CO',1,series(246,6,14.5));
 devices('NSYTRAABV35',2,[84,141.5,196,341.5]);
 devices('PK-101-02',2,[93.5,117.5]);
 for(const [name,at] of [['MC1D09-38',151],['MAFN22',151],['SM3PWR2',205.5],['SM252',239.5],['SM3D',273.5],['SM3D',307.5]])devices(name,2,[at]);
 g.avrFace={x,y,width,center,caption};
}

// The HMI block origin is at the bottom centre (204 x 145 mm front).
function avrFront(g,project){
 const {x,y,width,center,caption}=g.avrFace;
 const {left,top:origin}=g.frontBounds,top=origin+100;
 const title='АВР · '+(caption||avrControllerName(project));
 g.text(center,top+49,title,26,'AVR_LABEL',null,true);
 const control=(name,at,offset)=>addBlock(g,name,center+at,top+offset,{layer:'NKU_AVR_FRONT'});
 for(const [i,name] of ['XB4BVM4','XB4BVM5','XB4BVM4','XB4BVM3','XB4BVM5','XB4BVM4','XB4BVM3','XB4BVM5','XB4BVM4','XB4BVM3'].entries())control(name,-117+i*35,105);
 for(let i=0;i<6;i++)control(i%2?'XB4BA21':'XB4BA42',23+i*35,165);
 control('XB4BD25',-190,105);
 control('XB4BD25',-190,165);

 const targets=[];
 const air=project.devices.some(d=>['incoming','tie'].includes(d.role)&&d.frame.startsWith('ACB'));
 for(const c of project.columns){
  let at=left+c.x;
  for(const [w,part] of frameParts(c)){
   if(part==='cable'&&w>=400)targets.push({x:at+w/2,y:origin+875,rank:air?1:0});
   at+=w;
  }
 }
 for(const door of g.shapes){
  if(door.type!=='insert'||door.x!==x)continue;
  const match=door.name.match(/^Door W(?:700|1200)_(\d+)M(?: - 5M Top-Bottom)?$/);
  const height=match?Number(match[1])*50:door.name==='Door_V700_4M_HB Bottom'?200:
   door.name.startsWith('Door_V700_8M_HB - ')?400:0;
  if(height<200||door.y<top+200||door.y<y+450&&door.y+height>y)continue;
  const cy=door.y+height/2;
  if(g.shapes.some(s=>s.layer==='APPARATUS_MARK'&&Math.abs(s.x-center)<width/2&&Math.abs(s.y-cy)<height/2))continue;
  targets.push({x:center,y:cy+72.5,rank:(air?0:2)+(height<250?2:0)});
 }
 const score=t=>t.rank*1e5+Math.abs(t.x-center)+Math.abs(t.y-origin-1050);
 const target=targets.filter(t=>!(g.pmMeters??[]).some(m=>t.x+115>m.x&&t.x-115<m.x+m.w&&t.y>m.y&&t.y-160<m.y+m.h))
  .sort((a,b)=>score(a)-score(b))[0];
 if(target)addBlock(g,'HMISGU70',target.x,target.y,{layer:'NKU_AVR_FRONT'});
 else throw Error('Для HMI АВР нет свободной двери. Добавьте кабельный отсек 400 мм.');
}

function nativeRows(installed,bottom){
 const groups=new Map();
 for(const pose of installed){
  if(!groups.has(pose.y))groups.set(pose.y,[]);
  groups.get(pose.y).push(pose);
 }
 return [...groups].map(([y,poses])=>{
  const {d,slotHeight}=poses[0],acb=acbAssembly(d),din=isModular(d);
  const height=acb?.[2]??(din?150:catalogCcb(d)&&d.orientation==='horizontal'?ccbHorizontalModules(d)*50:slotHeight),cy=bottom-y;
  return {poses,acb,din,height,cy,top:cy-height/2};
 }).sort((a,b)=>a.top-b.top);
}

function nativeColumn(g,project,c,rows,cutaway,avr,labels,trace,routes,incomerCutaway,openQf=false){
 const {left,top}=g.frontBounds,start=left+mainFrameX(c),center=start+c.width/2;
 const doors=[],reserved=[];
 const tieRow=c.width===1200&&rows.find(row=>row.poses[0].d.role==='tie');
 const doorTrace=tieRow?()=>({}):trace;
 const outgoing=project.settings.form==='4b'&&c.role==='feeder';
 const preferred=outgoing?(rows.some(row=>row.height===200)?4:3):null;
 for(const row of rows){
  const {poses,acb,din,height,cy,top:y}=row,d=poses[0].d;
  const ordinary=ordinaryCcbPlate2b(project,d,c,poses[0].slotHeight);
  if(ordinary&&!ordinary.name)g.rect(center-ordinary.w/2,cy-ordinary.h/2,ordinary.w,ordinary.h,'MOUNT',d.id);
  if(acb&&isBreaker(d)&&c.width===(d.frame==='ACB3'?1200:700)){
   const [face,door,,doorState]=acb;
   addBlock(g,face,start+50,y,{state:c.width===700?(d.trip==='SystemeLogic X'?'SL X':'ACB'):null});
   doors.push(()=>addBlock(g,door,start,y,{state:d.frame==='ACB3'&&project.settings.ip==='IP54'?'IP54':doorState}));
   const labelX=d.frame==='ACB3'?start+665:center;
   labels.push([labelX,y+33,d.name,30,'APPARATUS_MARK',d.id,true]);
  }else if(din){
   addBlock(g,'MP_Mf_3M',center-300,y);
   dinRail(g,center-DIN_WIDTH/2,cy);
   for(const p of poses){
    const cx=left+p.x;
    const name=rcboBlocks[p.d.frame]??`${dinFamilies[p.d.frame]}_${p.d.poles}P`;
    addBlock(g,name,cx-modularSpan(p.d)/2,cy+42.5);
    // Native source inserts at the upper-right latch, while the breaker
    // block inserts at its lower left. Keep CAD anchors separate from the
    // 9/18 mm DIN footprints used by the layout and channel routing.
    for(const aux of p.modularContacts??[]){
     const x=left+aux.cadRight,y=cy-aux.height/2;
     addBlock(g,aux.block,x,y,{layer:'SMART_CONTACT'});
     Object.assign(g.shapes.at(-1),{id:p.d.id,key:aux.key,ref:aux.ref,
      envelope:{x:left+aux.x,y,w:aux.width,h:aux.height}});
    }
    labels.push([cx,cy-59,p.d.name,Math.min(15,Math.max(7,p.size[0]/(p.d.name.length*.59))),'APPARATUS_MARK',p.d.id,true]);
   }
  }else if(c.width===700&&catalogCcb(d)){
   const horizontal=d.orientation==='horizontal';
   // The template's MP_SPC250_V is 600 x 300 mm. Its 6M footprint
   // must not overlap a 5M motor feeder's next (KM) mounting plate.
   const board=d.motorChain?.integrated&&d.motorChain.columnId===c.id
    ?motorPlate(project,c).find(a=>a.breaker)?.breaker?.plate:null;
   const stock=horizontal?ccbHorizontalModules(d)*50:smallCcb.has(d.frame)?300:0;
   const custom=board&&(board.w!==600||board.h!==stock);
   if(custom)g.rect(start+board.x,top+board.y,board.w,board.h,'MOUNT',d.id);
   else if(!horizontal&&smallCcb.has(d.frame))addBlock(g,'MP_SPC250_V',start+50,board?top+board.y:cy-125);
   const spacing=poses[0].size[0];
   for(const [i,p] of poses.entries()){
    const inline=p.d.motorChain?.inline;
    if(inline){
     addBlock(g,'MP_Mf_3M',center-300,cy-75);
     g.rect(center+32.5,cy-75,35,150,'DIN_RAIL',d.id);
     drawInlineKM(g,d,center+50,cy);
    }
    const [x,labelY,size,centered]=ccbAssembly(g,p,start,inline?center-150:center+(i-(poses.length-1)/2)*spacing,cy,!custom&&!inline);
    labels.push(inline?[center-150,cy-59,p.d.name,15,'APPARATUS_MARK',p.d.id,true]:
     [x,labelY,p.d.name,size,'APPARATUS_MARK',p.d.id,centered]);
   }
   if(horizontal&&!cutaway&&!d.motorChain?.inline){
    const door=`Door Cut-out _SPC${smallCcb.has(d.frame)?250:630}_${d.poles}P_ W700_${ccbHorizontalModules(d)}M_H`;
    doors.push(()=>addBlock(g,door,start,y));
   }else if(!cutaway&&!openQf&&outgoing&&height===400&&poses.every(({d})=>
     d.role==='feeder'&&isBreaker(d)&&largeCcb.has(d.frame)&&d.orientation==='vertical'&&!d.motorChain?.integrated)){
    // One static 8M door per physical row. The open view needs no overlaid leaf.
    doors.push(()=>addBlock(g,'Door W700_8M_2',start,y));
   }else if(!cutaway&&poses.length===4&&d.poles===3&&smallCcb.has(d.frame)){
    doors.push(()=>addBlock(g,'Door Cut-out _SPC250_3P W700_6M_V',start,y));
   }
  }else{
   doors.push(()=>plainDoors(g,start,y,c.width,height,doorTrace));
   labels.push([center,cy,d.name,27,'APPARATUS_MARK',d.id,true]);
  }
  reserved.push([y,y+height]);
 }
 const mainTop=top+100,mainBottom=top+2100;
 const incomer=c.role==='incoming'&&rows.length===1&&rows[0].acb&&c.width===700;
 const distributionFeeder=c.role==='feeder'&&Boolean(c.distributionSide);
 let startFill=mainTop,endFill=mainBottom,avrBounds;
 if(c.width===700&&(!rows.length||rows[0].top>=mainTop+200)){
  const shape=trace(start,mainTop,700,400);
  if(shape.rows===2&&(!rows.length||rows[0].top>=mainTop+400)){
   doubleBusDoor(g,start,mainTop,'Top',shape);
   startFill+=400;
  }else{
   capDoor(g,start,mainTop,'Top',trace,distributionFeeder&&project.settings.mainPosition==='top',incomer);
   startFill+=200;
  }
 }
 if(c.width===700&&!cutaway&&(!rows.length||reserved.at(-1)[1]<=mainBottom-200)){
  const shape=trace(start,mainBottom-400,700,400);
  if(shape.rows===2&&(!rows.length||reserved.at(-1)[1]<=mainBottom-400)){
   doors.push(()=>doubleBusDoor(g,start,mainBottom-400,'Bottom',shape));
   endFill-=400;
  }else{
   doors.push(()=>capDoor(g,start,mainBottom-200,'Bottom',trace,distributionFeeder&&project.settings.mainPosition==='bottom'));
   endFill-=200;
  }
 }
 if(avr&&(c.sharedIncomers||avr.columnId)){
  const y=mainTop+200+(c.sharedIncomers?c.avrSlot:avr.slot)*50;
  if(y>=startFill&&y+450<=endFill&&!reserved.some(([a,b])=>y+450>a&&y<b)){
   avrPanel(g,start,y,c.width,avr.label);
   avrBounds=[y,y+sharedIncomerLayout.avrModules*50];
   reserved.push(avrBounds);
   reserved.sort((a,b)=>a[0]-b[0]);
  }
 }else if(avr){
  let at=startFill;
  for(const [from,to] of reserved){
   if(from-at>=450)break;
   at=Math.ceil((to-mainTop)/50)*50+mainTop;
  }
  if(at+450>endFill){
   at=mainTop;
   for(const [from,to] of reserved){
    if(from-at>=450)break;
    at=Math.ceil((to-mainTop)/50)*50+mainTop;
   }
  }
  if(at>=startFill&&at+450<=endFill){
   avrPanel(g,start,at,c.width);
   avrBounds=[at,at+450];
   reserved.push(avrBounds);
   reserved.sort((a,b)=>a[0]-b[0]);
  }
 }
 if(incomerCutaway&&reserved.every(([from,to])=>from>=mainTop+200&&to<=mainBottom-200)){
  if(!avr?.inside)addBlock(g,'Door W700_32M_2',start,mainTop+200);
  capDoor(g,start,mainBottom-200,'Bottom',trace);
  return;
 }
 if(cutaway){
  addBlock(g,startFill===mainTop+400?'Door W700_32M_2':'Door W700_36M_2',start,startFill);
  return;
 }
 for(const [from,to] of reserved){
  const gap=Math.max(0,c.width===1200?from-startFill:Math.floor((from-startFill)/50)*50);
  if(c.role==='tie'&&c.width===700&&gap===750){
   plainDoors(g,start,startFill,700,450,trace);
   plainDoors(g,start,startFill+450,700,300,trace);
  }else plainDoors(g,start,startFill,c.width,gap,doorTrace,preferred);
  startFill=Math.max(startFill,to);
 }
 const gap=endFill-startFill;
 if(incomer&&gap===650){
  plainDoors(g,start,startFill,700,250,trace);
  plainDoors(g,start,startFill+250,700,400,trace);
 }else plainDoors(g,start,startFill,c.width,gap,doorTrace,preferred);
 for(const draw of doors)draw();
 if(tieRow)wideTieMnemonic(g,start,tieRow,avrBounds,routes);
}

export function nativeFacadeDrawing(project,{showAutomationInternal=false,includeGateways=true}={}){
 // Match the reference door stack before calculating the copper connected to its apparatus.
 const double=mainBus(project)?.rows===2;
 const defaults=new Map();
 for(const d of project.devices){
  if(d.slot!==12||!isBreaker(d)||!acbAssembly(d))continue;
  if(project.settings.scheme==='two-one'&&project.settings.avr&&d.role==='incoming')continue;
  if(d.frame==='ACB3'){
   const externalSide=d.role==='incoming'?d.supply:d.outlet;
   if(project.settings.avr&&d.role==='tie')defaults.set(d.id,1050);
   else defaults.set(d.id,double||d.role==='tie'?750:externalSide==='top'?900:600);
  }else if(d.role==='incoming')defaults.set(d.id,800);
 }
 if(defaults.size){
  project=clone(project);
  for(const d of project.devices){
   if(!defaults.has(d.id))continue;
   const deviceCenter=2300-defaults.get(d.id)-acbAssembly(d)[2]/2;
   d.slot=(1900-moduleRule(d,project.settings.form).m*25-deviceCenter)/50;
  }
 }
 const geometry=buildGeometry(project),model=buildCabinetView(project,geometry),g=cabinetProjection(project,model,'sheet',drawing);
 const incomerCutaways=new Set(project.settings.incomerDoorMode!=='segmented'&&!double?ccbIncomerDoorColumns(project):[]);
 // Share the native ACB datum only with its matching internal elevation.
 // The original project and other projections retain their saved slots.
 if(defaults.size&&!showAutomationInternal&&project.devices.some(d=>d.motorChain))
  g.motorViewSlots=[];
 const poses=placements(project);
 const {left,top,bottom}=g.frontBounds,planTop=bottom+350;
 const trace=facadeBusTrace(g,geometry);
 const labels=[];
 const tie=poses.find(p=>p.d.role==='tie');
 const avrAssembly=geometry.avrPanel??avrAssemblyPlan(project);
 const avrColumn=project.settings.avr?(project.columns.find(c=>c.sharedIncomers)?.id??(tie?.c.role==='incoming'
  ?poses.find(p=>p.d.role==='incoming'&&p.d.section===2)?.c.id:tie?.c.id)):null;
 const overlay=g.shapes.filter(s=>s.type==='text'&&['TITLE','COLUMN_TEXT'].includes(s.layer));
 g.shapes.length=0;
 // Frame components go in first, followed by copper and then removable door inserts.
 for(const c of project.columns){
  let x=left+c.x;
  for(const [index,[width,part]] of frameParts(c).entries()){
   if(!width)continue;
   const flip=(width===200&&index>2)||(width===400&&index<2);
   addBlock(g,part==='main'?'Cubicle W'+width:'Compartment W'+width,flip?x+width:x,top,
    {state:part==='main'?'Grid':width===200?'Grid_left':'Grid_Right',sx:flip?-1:1});
   x+=width;
  }
  const width=columnWidth(c);
  if(plinthWidths.has(width))addBlock(g,'Plinth 100_'+width,left+c.x,top+2200);
  else{
   let start=left+c.x;
   for(const [partWidth] of frameParts(c).filter(([w])=>w)){
    const size=Math.max(400,partWidth);
    addBlock(g,'Plinth 100_'+size,start,top+2200,{sx:partWidth/size});
    start+=partWidth;
   }
  }
 }
 const motorDoors=showAutomationInternal?[]:motorDoorColumns(project);
 const openings=new Map();
 addCopper(g,closedMotorCopper(model,motorDoors));
 for(const c of project.columns){
  let x=left+c.x;
  for(const [index,[width,part]] of frameParts(c).entries()){
   if(!width)continue;
   if(part!=='main'){
    sideDoor(g,x,top+100,width,index<2?'Left':'Right',trace);
   }
   x+=width;
  }
  if(motorDoors.includes(c)){
   // Full-height 40M door, native 700/1200 x 2000, no inner hardware on the front.
   addBlock(g,'Door W'+c.width+'_40M',left+mainFrameX(c),top+100);
   continue;
  }
  const installed=poses.filter(p=>p.c.id===c.id);
  const individual=project.settings.scheme==='two-one'&&geometry.avrPanel?.columnId&&c.role==='incoming';
  // Placement offsets are measured above the plinth. The motor plate and
  // the 3D breaker both use this datum; do not lower their native QF by 100.
  const integratedMotor=installed.some(({d,motorBoard})=>motorBoard||isDirectMotorFeed(project,d,c));
  const frameDatum=c.sharedIncomers||individual||integratedMotor||
   (showAutomationInternal&&project.settings.smartPanel&&project.settings.form==='2b'&&c.role==='feeder');
  let rows=nativeRows(installed,bottom-(frameDatum?model.plinthHeight:0));
  // Preserve accepted native offsets unless a plate would cross an IFM
  // rail. In a tight 2b stack use the frame datum for the entire stack.
  if(!frameDatum&&project.settings.smartPanel&&project.settings.form==='2b'&&c.role==='feeder'){
   const overlapsRail=stack=>model.communications.rows.some(r=>{
    if(r.c.id!==c.id)return false;
    const start=bottom-2000+r.slot*50,end=start+ifmLayout.rowModules*50;
    return stack.some(a=>a.top<end&&a.top+a.height>start);
   });
   if(overlapsRail(rows)){
    const aligned=nativeRows(installed,bottom-model.plinthHeight);
    if(!overlapsRail(aligned))rows=aligned;
   }
  }
  // Vertical W700 8M rows use the mounting datum, not the bottom of the plinth.
  // Shift only a closed row, including its labels and its complete door.
  if(!showAutomationInternal&&project.settings.form==='4b'&&c.role==='feeder'&&c.width===700&&
    !c.sharedIncomers&&!individual&&!integratedMotor&&model.plinthHeight){
   const shifted=new Set(rows.filter(r=>r.height===400&&r.poses.every(({d})=>
    d.role==='feeder'&&isBreaker(d)&&catalogCcb(d)&&largeCcb.has(d.frame)&&d.orientation==='vertical'&&!d.motorChain?.integrated)));
   for(const row of shifted){
    const y=row.top-model.plinthHeight;
    if(rows.some(r=>r!==row&&r.top<y+row.height&&r.top+r.height>y))continue;
    row.cy-=model.plinthHeight;
    row.top=y;
   }
  }
  if(g.motorViewSlots)for(const row of rows)for(const {d,y} of row.poses){
   if(!defaults.has(d.id))continue;
   // An internal solid includes the plinth offset; native rows may already deduct it.
   const delta=row.cy-(bottom-model.plinthHeight-y);
   g.motorViewSlots.push([d.id,d.slot+delta/50]);
  }
  const avr=c.id===avrAssembly?.columnId?{...avrAssembly,inside:showAutomationInternal}:c.id===avrColumn;
  const cutaway=!avr&&c.width===700&&project.settings.form==='2b'&&c.role==='feeder'&&
   installed.length>0&&
   installed.every(({d})=>isModular(d)||catalogCcb(d))&&
   !rows.some(row=>row.top<top+300);
  nativeColumn(g,project,c,rows,cutaway,avr,labels,trace,model.routes,incomerCutaways.has(c.id),showAutomationInternal);
  const door=g.shapes.at(-1);
  if(cutaway&&/^Door W700_(32|36)M_2$/.test(door?.name))
   openings.set(c.id,{door,end:door.y+(door.name.includes('32M')?1600:1800)});
 }
 g.shapes.push(...overlay);
 // Render the actual rack behind an opening. Never include schematic overflow.
 if(showAutomationInternal||openings.size){
  const gateways=includeGateways&&project.settings.smartPanel?
   planSmartMounting(project,model,signalSchedule(project,model.communications)).items.filter(a=>a.type==='gw'):[];
  const racks=model.communications.rows.slice();
  const ifmLeft=new Map(geometry.solids.filter(b=>b.category==='ifm').map(b=>[b.deviceId,b.x-b.w/2]));
  for(const a of gateways)if(!racks.some(r=>r.c.id===a.panelId&&r.slot===a.railSlot))
   racks.push({c:project.columns.find(c=>c.id===a.panelId),slot:a.railSlot,devices:[]});
  for(const {c,slot,devices} of racks){
   const opening=openings.get(c.id),x=left+mainFrameX(c)+(c.width-600)/2,y=bottom-2000+slot*50;
   if(!showAutomationInternal&&(!opening||y<opening.door.y||y+150>opening.end))continue;
   const first=g.shapes.length;
   addBlock(g,'MP_Mf_3M',x,y,{layer:'NKU_AVR_INTERNAL'});
   dinRail(g,x+84,y+75);
   devices.forEach(d=>addBlock(g,SMART_IFM_BLOCK,left+ifmLeft.get(d.id),y+75+(IFM_FRONT.maxY+IFM_FRONT.minY)/2,{layer:'SMART_IFM_BLOCK'}));
   for(const a of gateways.filter(a=>a.panelId===c.id&&a.railSlot===slot)){
    const ref=['GW0101','GW0102'].includes(a.code)?a.code:'100';
    addBlock(g,'NKU_SystemeGate_'+ref,left+a.x,bottom-a.y,{layer:'NKU_GATE'});
   }
   if(showAutomationInternal&&devices.length)g.text(x+84,y+18,`IFM · ${devices.map(d=>d.name).join(', ')}`,15,'NKU_AVR_INTERNAL');
   if(opening)g.shapes.splice(g.shapes.indexOf(opening.door),0,...g.shapes.splice(first));
  }
 }
 // Place only the faceplate in front of the closed door. In cutaway
 // mode consume the same projection as an anchor, not a second insert.
 if(!showAutomationInternal)for(const meter of g.pmMeters??[])drawMeter(g,meter);
 for(const label of labels)g.text(...label);
 if(g.avrFace&&!showAutomationInternal)avrFront(g,project);
 addCopper(g,model,planTop);
 for(const c of project.columns){
  let x=left+c.x;
  for(const [index,[width,part]] of frameParts(c).entries()){
   if(!width)continue;
   const flip=(width===200&&index>2)||(width===400&&index<2);
   if(model.depth>600){
    if(part==='main')addBlock(g,'Cubicle W'+width+'_Top_D400',x,planTop);
    if(part==='bus'){
     const side=index<2?'Left':'Right';
     addBlock(g,`Compartment W${width}_Top_${side}_D400`,x,planTop);
    }
   }
   const name=(part==='main'?'Cubicle W':'Compartment W')+width+'_Top_D600';
   addBlock(g,name,flip?x+width:x,planTop+model.depth-600,
    {state:part==='main'?null:width===200?'Left':'Right',sx:flip?-1:1});
   x+=width;
  }
 }
 if(!showAutomationInternal){
  paintMotorPlan(g,project,model,left,planTop);
  if(!motorDoors.length)paintMotorDetails(g,project,model,columnLabel);
  else if(g.motorDetailX!=null){g.width=g.motorDetailX;delete g.motorDetailX;}
 }
 for(const {d,x} of poses){
  const size=buswayPlan[d.rating];
  if(d.role==='incoming'&&d.inputLink==='busway'&&size)addBlock(g,`SL B ${size}_Top`,left+x,planTop+model.depth-300);
 }
 return g;
}

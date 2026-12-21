import {paintInternalMotors,paintMotorDetails,paintMotorPlan} from './motor-plate-view.mjs';
import {modularReference,modularSpan} from './modular.mjs';
import {modularContactBodies,modularContactSpan} from './smart-modular.mjs';
import {modularAuxGeometry} from './smart-modular.mjs';
import {meterProjection,drawMeter} from './smart-pm-drawing.mjs';
import {columnLabel,columnWidth} from './core.mjs';
import {frameParts,mainFrameX} from './cabinet-routing.mjs';
import {inputEntryName} from './power-source.mjs';
import {horizontalIntegratedIncomer,sharedIncomerLayout} from './layout-rules.mjs';

const left=150;
const top=185;

function horizontalDimension(g,x,width,edge,y,label) {
 g.dimensions.push({from:[x,edge],to:[x+width,edge],at:[x+width/2,y],axis:'_Horizontal'});
 for (const at of [x,x+width]) {
  g.line(at,edge,at,y+20,'DIM_LINE');
  g.line(at-10,y+10,at+10,y-10,'DIM_TICK');
 }
 g.line(x,y,x+width,y,'DIM_LINE');
 g.text(x+width/2,y-27,label,36,'DIM_TEXT',null,true);
}

function verticalDimension(g,right,y,height) {
 const x=right+76;
 g.dimensions.push({from:[right,y],to:[right,y+height],at:[x,y+height/2],axis:'_Vertical'});
 for (const at of [y,y+height]) {
  g.line(right,at,x+21,at,'DIM_LINE');
  g.line(x-10,at+10,x+10,at-10,'DIM_TICK');
 }
 g.line(x,y,x,y+height,'DIM_LINE');
 g.text(x+24,y+height/2,height,37,'DIM_TEXT');
}

function doorHardware(g,x,y,w,h,id) {
 const grip=Math.min(h*.48,102);
 const ox=x+w-31,oy=y+h/2-grip/2;
 g.rect(ox-4,oy-4,22,grip+8,'HANDLE_SOCKET',id);
 g.rect(ox,oy,13,grip,'HANDLE',id);
 g.circle(x+w-25,oy-18,5.5,'LOCK',id);
}

// The sketch follows the mouldings in Systeme9_OF / _SD / _MX. Names and
// selection belong to the owning apparatus, not additional breaker positions.
function auxiliaryFace(g,a,y){
 const {w,h,id,kind,short}=a,x=left+a.x-w/2,t=y-h/2,c=x+w/2,mx=kind==='mx';
 g.rect(x,t,w,h,'MCB_AUX_CASE',id);
 Object.assign(g.shapes.at(-1),{ref:a.ref,block:a.block,key:kind});
 for(const offset of [20,65.38])g.line(x,t+offset,x+w,t+offset,'MCB_AUX_SEAM',id);
 const terminal=(cx,cy)=>{
  g.circle(cx,cy,2.8,'MCB_SCREW',id);
  g.line(cx-1.6,cy+1.6,cx+1.6,cy-1.6,'MCB_AUX_SLOT',id);
 };
 if(mx){
  for(const off of [-3.85,3.85])terminal(c+off,t+73.1);
  g.line(x,t+78,x+w,t+78,'MCB_AUX_SEAM',id);
  g.rect(c-3.15,t+32.26,6.3,3,'MCB_AUX_WINDOW',id);
 }else{
  for(const offset of [15.45,69.55])terminal(c,t+offset);
  for(const offset of [5.4,10.3,74.75,79.7])g.line(c-2.55,t+offset,c+2.55,t+offset,'MCB_AUX_SEAM',id);
  g.rect(c-1.05,t+32.26,2.1,7.9,'MCB_AUX_WINDOW',id);
  g.circle(c,t+40.4,1.8,kind==='sk'?'MCB_AUX_RESET':'MCB_AUX_TEST',id);
 }
 g.rect(x+.6,t+20.4,w-1.2,1.45,'MCB_AUX_'+kind.toUpperCase(),id);
 g.text(c,t+26.8,short,mx?5.4:4.15,'MCB_AUX_MARK',id,true);
 g.rect(x+.85,t+44.39,w-1.7,13.9,'MCB_AUX_SOCKET',id);
 g.rect(c-w*.285,t+46.64,w*.57,6.74,'MCB_AUX_LEVER',id);
 g.rect(x+.7,t+53.38,w-1.4,4.91,'MCB_AUX_LEVER',id);
 g.line(x+1.2,t+56.38,x+w-1.2,t+56.38,'MCB_AUX_SEAM',id);
}

export function modularPreview(project,d,createDrawing){
 const span=modularContactSpan(project,d),record=modularReference(d);
 if(!record)return null;
 const [w,h,dep]=record.size,bodyLeft=span-modularSpan(d)+4-left,g=createDrawing(span+8,95);
 breakerFace(g,{category:'device',x:bodyLeft+modularSpan(d)/2,y:0,z:100,w,h,dep,modular:true,poles:d.poles,
  modularContacts:modularContactBodies(project,d,bodyLeft),id:d.id},47.5,true,d);
 g.shapes=g.shapes.filter(s=>s.layer!=='HIT');for(const s of g.shapes)s.id=null;
 return g;
}

function breakerFace(g,b,y,interior,d) {
 if(b.modular){
  const {w,h,id,poles}=b,leftEdge=left+b.x-w/2,step=w/poles;
  const aux=modularAuxGeometry(b);
  for(const a of aux)auxiliaryFace(g,a,y);
  g.rect(leftEdge,y-h/2,w,h,'MCB_CASE',id);
  const t=y-h/2,record=modularReference(d);
  for(let i=0;i<poles;i++){
   const x=leftEdge+(i+.5)*step;
   if(i)g.line(x-step/2,t,x-step/2,t+h,'MCB_SEAM',id);
   for(const at of [t+12,t+h-12]){
    g.circle(x,at,3.8,'MCB_SCREW',id);
    g.line(x-2.7,at,x+2.7,at,'MCB_AUX_SLOT',id);
    g.line(x,at-2.7,x,at+2.7,'MCB_AUX_SLOT',id);
   }
   g.rect(x-3,t+34.5,6,2.9,'MCB_AUX_WINDOW',id);
   g.rect(x-step*.395,t+44.39,step*.79,13.9,'MCB_AUX_SOCKET',id);
   g.rect(x-step*.285,t+46.64,step*.57,6.74,'MCB_AUX_LEVER',id);
  }
  g.rect(leftEdge+.6,t+20.4,w-1.2,1.45,'MCB_AUX_DK',id);
  g.rect(leftEdge+1,t+53.38,w-2,4.91,'MCB_AUX_LEVER',id);
  g.line(leftEdge+1.5,t+56.38,leftEdge+w-1.5,t+56.38,'MCB_AUX_SEAM',id);
  const mark=record?[record.curve+record.rating,poles>1?(record.poleLabel||poles+'P'):null].filter(Boolean).join(' · '):'';
  if(mark)g.text(left+b.x,t+27.5,mark,Math.min(5.5,(w-2)/(.65*mark.length)),'MCB_AUX_MARK',id,true);
  const grip=aux.length?left+aux.at(-1).railLeft:leftEdge;
  g.rect(grip,y-h/2,leftEdge+w-grip,h,'HIT',id);
  return;
 }
 const id=b.id,acb=b.frame?.startsWith('ACB'),horizontal=!acb&&b.orientation==='horizontal';
 const w=b.w*(interior?1:acb?.85:.84);
 const h=b.h*(interior?1:acb?.82:.76);
 const cx=left+b.x;
 g.rect(cx-w/2,y-h/2,w,h,'DEVICE',id);
 const part=(u,v,a,t,layer)=>{
  const [x0,y0,x1,y1]=horizontal?(b.role==='incoming'?[1-v-t,u,t,a]:[v,1-u-a,t,a]):[u,v,a,t];
  g.rect(cx+w*(x0-.5),y+h*(y0-.5),w*x1,h*y1,layer,id);
 };
 if (acb) {
  part(.06,.06,.88,.14,'DEVICE_CAP');
  part(.14,.20,.72,.70,'HANDLE_SOCKET');
  part(.20,.26,.60,.56,'FACE_PANEL');
  part(.26,.32,.24,.24,'SCREEN');
  part(.59,.32,.13,.43,'HANDLE');
  part(.28,.67,.08,.08,'RED');
  part(.40,.67,.08,.08,'GREEN');
  part(.20,.92,.60,.05,'DEVICE_CAP');
 } else {
  part(.07,.06,.86,.16,'DEVICE_CAP');
  part(.12,.27,.76,.46,'FACE_PANEL');
  part(.33,.32,.34,.33,'HANDLE_SOCKET');
  part(.39,.41,.22,.13,'TOGGLE');
  part(.07,.80,.86,.14,'DEVICE_CAP');
  for (let i=0;i<b.poles;i++) {
   const u=.2+(i+.5)*.6/b.poles;
   part(u-.035,.10,.07,.065,'LOCK');
   part(u-.035,.83,.07,.065,'LOCK');
  }
 }
 g.rect(cx-w/2-12,y-h/2-12,w+24,h+24,'HIT',id);
}

function projectedServices(g,p,model,y,plan,frontTaps=false) {
 const localBusOnly=plan&&!model.routes.some(r=>r.type==='main');
 const feeders=new Set(p.devices.filter(d=>d.role==='feeder').map(d=>d.id));
 for (const b of model.solids) {
  if (b.category!=='copper'&&b.category!=='cable') continue;
  if (!plan&&Boolean(b.directFeed)!==frontTaps) continue;
  if(plan&&(b.category==='cable'||localBusOnly&&b.routeType==='connection'))continue;
  const layer=b.category==='copper'?'COPPER':feeders.has(b.id)?'FEEDER_CABLE':'CABLE';
  const offset=plan?model.depth-b.z-b.dep/2:model.height-b.y-b.h/2;
  const height=plan?b.dep:b.h;
  for (const c of p.columns) {
   const start=Math.max(c.x,b.x-b.w/2),end=Math.min(c.x+columnWidth(c),b.x+b.w/2);
   if (end>start) g.rect(left+start,y+offset,end-start,height,layer,c.id);
  }
 }
}

function frontView(g,p,model,devices,mode) {
 const bottom=top+model.height,right=left+model.width,inside=mode==='internal';
 const busways=new Set(p.devices.filter(d=>d.role==='incoming'&&d.inputLink==='busway').map(d=>d.id));
 g.frontBounds={left,top,bottom};
 g.text(left,65,inside?'Внутренний вид':'Фасад',56,'TITLE');
 for (const c of p.columns) {
  const x=left+c.x,width=columnWidth(c);
  g.text(x+width/2,top-74,columnLabel(p,c)+(model.avrPanel?.columnId===c.id?' · АВР':''),36,'COLUMN_TEXT',c.id,true);
  g.rect(x,top,width,model.height,inside?'CABINET_INTERIOR':'CABINET_OUTLINE',c.id);
 }
 if (inside) projectedServices(g,p,model,top,false);
 for (const b of model.solids) {
  const x=left+b.x-b.w/2,y=bottom-b.y-b.h/2,id=b.id;
  if (b.category==='plinth') {
   g.rect(x,y,b.w,b.h,'PLINTH',id);
   g.line(x+6,y+19,x+b.w-6,y+19,'BEAM_HIGHLIGHT',id);
   for (const bx of [x+25,x+b.w-25]) g.circle(bx,y+b.h*.55,7,'LOCK',id);
  }
  if (b.category==='vent') {
   g.rect(x,y,b.w,b.h,'FASCIA',id);
   for (let vx=x+18;vx<x+b.w-18;vx+=38) g.line(vx,y+22,vx+12,y+42,'VENT_MARK',id);
  }
  if (b.category==='roof') {
   g.rect(x,top+6,b.w,72,'FASCIA',id);
   for (let vx=x+18,i=0;vx<x+b.w-20;vx+=38,i++) {
    const dy=i%2?19:0;
    g.line(vx,top+31+dy,vx+23,top+50-dy,'VENT_MARK',id);
   }
  }
  if (inside&&b.category==='frame'&&b.z<40) g.rect(x,y,b.w,b.h,'JAMB',id);
  if (inside&&(b.category==='dinRail'||b.category==='plate'&&!b.motorMount&&!b.mountSpacer)){
   g.rect(x,y,b.w,b.h,b.category==='plate'?'MOUNT':'DIN_RAIL',id);
   if(b.rowDeviceId)g.shapes.at(-1).rowDeviceId=b.rowDeviceId;
  }
  if(inside&&b.category==='inlineKM')drawInlineKM(g,p.devices.find(d=>d.id===id),left+b.x,bottom-b.y);
  if (inside&&b.category==='ifm'){
   g.rect(x,y,b.w,b.h,'DEVICE_CAP',id);
   g.text(x+b.w/2,y+7,b.label,17,'APPARATUS_MARK',null,'right');
  }
  if (inside&&b.category==='avrRail') g.rect(x,y,b.w,b.h,'JAMB',id);
  if (inside&&!b.motorMount&&b.category==='avrControl') {
   const wide=b.avrRow===0;
   g.rect(x,y,b.w,b.h,wide?'DEVICE':'MCB_CASE',id);
   g.rect(x+2,y+14,b.w-4,6,'MCB_STRIPE',id);
   if(wide){
    g.rect(x+10,y+28,b.w-20,30,'SCREEN',id);
    for(let i=0;i<4;i++)g.rect(x+9+i*18,y+69,11,7,'DEVICE_CAP',id);
   }else{
    g.rect(x+5,y+34,b.w-10,23,b.avrRow===2?'HANDLE_SOCKET':'DEVICE_CAP',id);
    g.circle(x+b.w/2,y+76,4,'MCB_SCREW',id);
   }
  }
  if (!inside&&b.category==='door') {
   const layer=b.part==='main'?'DOOR_PANEL':'SERVICE_PANEL';
   g.rect(x,y,b.w,b.h,layer,id);
   if (!b.blank) doorHardware(g,x,y,b.w,b.h,id);
  }
  if (!inside&&b.category==='cable'&&!busways.has(id)&&y<top) g.rect(x,y,b.w,top-y,'ENTRY',id);
  if (!inside&&b.category==='cable'&&!busways.has(id)&&y+b.h>bottom) g.rect(x,bottom,b.w,y+b.h-bottom,'ENTRY',id);
 }
 // Show the HBB take-off to the breaker terminals in front of the metal
 // backing plate, but behind the breaker. Other conductors stay in back.
 if(inside)projectedServices(g,p,model,top,false,true);
 const sharedEntries=new Set();
 for(const d of p.devices.filter(d=>d.role==='incoming')){
  const body=devices.find(b=>b.id===d.id);
  if(!body)continue;
  const shared=p.columns.find(c=>c.id===d.columnId&&(c.sharedIncomers||horizontalIntegratedIncomer(p,c)));
  if(shared){
   if(sharedEntries.has(d.supply))continue;
   sharedEntries.add(d.supply);
   const x=left+mainFrameX(shared)+shared.width+(shared.cable?shared.cable/2:-118);
   const y=d.supply==='bottom'?bottom+31:top-21;
   g.text(x,y,inputEntryName(d)+(shared.cable?'':' · сзади'),24,'COLUMN_TEXT',null,true);
   continue;
  }
  if(!d.inputLink&&!p.columns.some(c=>c.integratedIncomer===d.id))continue;
  const down=d.supply==='bottom',x=left+body.x,y=down?bottom:top-52;
  if(busways.has(d.id)){
   g.rect(x-63,y,126,52,'ENTRY');
   g.line(x-54,y+10,x+54,y+42,'DEVICE_EDGE');
   g.line(x+54,y+10,x-54,y+42,'DEVICE_EDGE');
  }
  g.text(x+79,y+31,inputEntryName(d),24,'COLUMN_TEXT');
 }
 for (const c of p.columns) g.rect(left+c.x,top,columnWidth(c),model.height,'COLUMN_HIT',c.id);
 if(inside){
  for(const b of model.solids.filter(b=>b.category==='plate'&&!b.mountSpacer)){
   const device=p.devices.find(d=>d.id===(b.rowDeviceId??b.id));
   if(!device)continue;
   g.rect(left+b.x-b.w/2,bottom-b.y-b.h/2,b.w,b.h,'PLATE_HIT',device.id);
   if(b.rowDeviceId)g.shapes.at(-1).rowDeviceId=b.rowDeviceId;
  }
 }
 for (const b of model.solids) {
  const x=left+b.x-b.w/2,y=bottom-b.y-b.h/2,id=b.id;
  if (!inside&&b.doorMounted) {
   const layer=b.category==='avrRed'?'RED':b.category==='avrGreen'?'GREEN':b.category==='avrDisplay'?'SCREEN':'HANDLE';
   g.rect(x,y,b.w,b.h,layer,id);
  }
  if (inside&&!b.motorMount&&b.category==='upstream') g.rect(x,y,b.w,b.h,'DEVICE_CAP',id);
 }
 if (inside||p.settings.form==='2b') {
  for (const b of devices) {
   const y=bottom-b.y,d=p.devices.find(d=>d.id===b.id);
   breakerFace(g,b,y,inside,d);
   const extra=b.modularContacts?.reduce((sum,a)=>sum+a.width,0)??0;
   const size=b.modular?Math.min(10,(b.w+extra-2)/Math.max(1,d.name.length*.63)):34;
   if(inside&&d.motorChain?.directFeed&&model.routes.some(r=>r.directFeed&&r.id==='FEEDER-'+d.id)){
    const space=300-b.w/2-24;
    g.text(left+b.x+b.w/2+12+space/2,y+7,d.name,Math.min(size,space/(.72*Math.max(1,d.name.length))),'APPARATUS_MARK',b.id,true);
   }else g.text(left+b.x-extra/2,y-b.h/2-(b.modular?11:25),d.name,size,'APPARATUS_MARK',b.id,true);
  }
 } else {
  for (const b of model.solids) {
   if (b.category!=='door'||!b.deviceId) continue;
   const cx=left+b.x,cy=bottom-b.y,size=Math.min(52,b.h*.46);
   g.rect(cx-size/2,cy-size/2,size,size,'HANDLE_SOCKET',b.deviceId);
   g.rect(cx-6,cy-size*.36,12,size*.72,'TOGGLE',b.deviceId);
   g.rect(cx-46,cy-42,92,84,'HIT',b.deviceId);
   g.text(cx+56,cy+10,p.devices.find(d=>d.id===b.deviceId)?.name,34,'APPARATUS_MARK',b.deviceId);
  }
 }
 // A single ATS remains addressable in both projections, including
 // switchboards without a tie. A missing allocation is not a mounted PLC.
 const screen=model.solids.find(b=>b.category==='avrDisplay'&&b.doorMounted);
 if(screen){
  const rail=model.solids.find(b=>b.category==='avrRail'&&b.id===screen.id&&b.avrRow===1);
  const title=String(p.survey?.avrType??'').trim();
  const controller=model.avrPanel?.label||(!title||title==='Systeme PLC'?'SystemePLC':title);
  const label=inside?'АВР · '+controller:'АВР';
  const y=inside&&rail?bottom-rail.y+75:bottom-screen.y;
  g.text(left+screen.x,y,label,inside?Math.min(37,830/label.length):42,'APPARATUS_MARK',screen.id,true);
  // Interaction metadata only: no hit rectangle is exported to CAD.
  const host=p.columns.find(c=>c.id===screen.id);
  if(rail&&p.settings.scheme==='two-one'&&(host?.sharedIncomers||model.avrPanel?.columnId===screen.id)){
   const h=sharedIncomerLayout.avrModules*50;
   g.avrGrip={id:screen.id,x:left+mainFrameX(host)+30,y:bottom-rail.y-h/2,w:host.width-60,h};
  }
 }
 // Meter front is visible only on the closed view. Its projected
 // location does not make the PM an internal DIN rail component.
 if(!inside)for(const m of meterProjection(g,p,model)){
  drawMeter(g,m);
  g.rect(m.x,m.y,m.w,m.h,'HIT',m.deviceId);
 }
 for (const c of p.columns) {
  let x=left+c.x;
  for (const [width] of frameParts(c)) {
   if(!width)continue;
   horizontalDimension(g,x,width,bottom,bottom+88,width);
   x+=width;
  }
 }
 horizontalDimension(g,left,model.width,bottom+88,bottom+168,model.width);
 verticalDimension(g,right,top,model.height);
}

function planView(g,p,model,devices,y) {
 const right=left+model.width;
 g.text(left,y-58,'Вид сверху',56,'TITLE');
 for (const c of p.columns) {
  const x=left+c.x,width=columnWidth(c);
  g.rect(x,y,width,model.depth,'PLAN_BODY',c.id);
  if (model.depth>600) g.rect(x,y,width,model.depth-600,'PLAN_REAR',c.id);
 }
 projectedServices(g,p,model,y,true);
 for (const b of model.solids) {
  if (b.category!=='roof') continue;
  const x=left+b.x-b.w/2;
  g.rect(x,y+4,b.w,model.depth-8,'PLAN_FRAME',b.id);
  for (const z of [4,model.depth-34,...(model.depth>600?[model.depth-615]:[])]) {
   g.rect(x,y+z,b.w,30,'JAMB',b.id);
  }
 }
 for (const c of p.columns) g.rect(left+c.x,y,columnWidth(c),model.depth,'COLUMN_HIT',c.id);
 for (const b of devices) {
  const x=left+b.x-b.w/2,z=y+model.depth-b.z-b.dep/2,w=b.w,h=b.dep;
  const aux=modularAuxGeometry(b);
  for(const a of aux){
   const gx=left+a.x-a.w/2,gz=y+model.depth-a.z-a.dep/2;
   g.rect(gx,gz,a.w,a.dep,'MCB_AUX_CASE',b.id);
   g.rect(gx+.65,gz+a.dep-4,a.w-1.3,2,'MCB_AUX_'+a.kind.toUpperCase(),b.id);
   g.text(gx+a.w/2,gz+a.dep-11,a.short,4.15,'MCB_AUX_MARK',b.id,true);
  }
  g.rect(x,z,w,h,'DEVICE',b.id);
  g.rect(x+w*.12,z+h*.15,w*.76,h*.64,'PLAN_FRAME',b.id);
  g.line(x+w*.12,z+h*.15,x+w*.88,z+h*.79,'DEVICE_EDGE',b.id);
  g.line(x+w*.88,z+h*.15,x+w*.12,z+h*.79,'DEVICE_EDGE',b.id);
  if(b.modular){
   const grip=aux.length?left+aux.at(-1).railLeft:x;
   g.rect(grip,z,x+w-grip,h,'HIT',b.id);
  }else g.rect(x-10,z-10,w+20,h+20,'HIT',b.id);
 }
 g.text(left,y+model.depth+67,'Сторона фасада',35,'COLUMN_TEXT');
 verticalDimension(g,right,y,model.depth);
}

export function cabinetProjection(p,model,mode,createDrawing) {
 const front=mode!=='top',plan=mode==='top'||mode==='sheet';
 const planY=front?top+model.height+350:top;
 const height=plan?planY+model.depth+130:top+model.height+244;
 const g=createDrawing(left+Math.max(model.width,1000)+280,height);
 g.layout=true;
 g.dimensions=[];
 g.objectLabels=new Map([...p.columns.map(c=>[c.id,columnLabel(p,c)]),...p.devices.map(d=>[d.id,d.name])]);
 g.columnGroups=p.columns.map(c=>({id:c.id,ids:[c.id,...c.devices],x:left+c.x,width:columnWidth(c)}));
 g.columnGrip={top:front?top:planY,bottom:front?top+model.height:planY+model.depth,left};
 const devices=model.solids.filter(b=>b.category==='device');
 for(const b of devices)if(b.modularContacts?.length){
  const suffix=[...b.modularContacts].reverse().map(c=>c.short+' '+c.ref).join(' · ');
  g.objectLabels.set(b.id,(g.objectLabels.get(b.id)||b.id)+' · слева: '+suffix);
 }
 if (front) frontView(g,p,model,devices,mode);
 if (plan) planView(g,p,model,devices,planY);
 if (mode==='internal')paintInternalMotors(g,p);
 if (plan)paintMotorPlan(g,p,model,left,planY);
 if (mode==='sheet')paintMotorDetails(g,p,model,columnLabel);
 return g;
}
import {motorLabel} from './motor-chain.mjs';
import {stockContactorBlock} from './motor-catalog.mjs';
// The working template has no MC1D40-65 insert. Keep the actual envelope at 1:1.
export function drawInlineKM(g,d,cx,cy,smart=false){
 const first=g.shapes.length;
 const {h:w,w:h}=d.motorChain.contactor,x=cx-w/2,y=cy-h/2;
 const body=smart?'SMART_RACK_FILL':'DEVICE',detail=smart?'SMART_MUTED':'DEVICE_CAP';
 g.rect(x,y,w,h,body,d.id);
 g.rect(cx-20,y+4,40,h-8,detail,d.id);
 for(const side of [-1,1]){
  for(const delta of [-18,0,18])g.circle(cx+side*(w/2-10),cy+delta,4,detail,d.id);
 }
 const name=stockContactorBlock(d.motorChain.contactor);
 if(name==='MC1D40-65'){
  for(const s of g.shapes.slice(first))s.kmOutline=true;
  g.shapes[first].kmInsert={name,x:cx,y:cy+h/2,angle:Math.PI/2};
 }
 g.text(cx,y-12,motorLabel(d,'contactor'),15,smart?'SMART_MUTED':'COLUMN_TEXT',d.id,true);
}

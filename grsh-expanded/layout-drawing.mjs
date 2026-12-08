import {columnLabel,columnWidth} from './core.mjs';
import {frameParts,mainFrameX} from './cabinet-routing.mjs';
import {inputEntryName} from './power-source.mjs';
import {horizontalIntegratedIncomer} from './layout-rules.mjs';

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

function breakerFace(g,b,y,interior) {
 if(b.modular){
  const {w,h,id,poles}=b,leftEdge=left+b.x-w/2,step=w/poles;
  g.rect(leftEdge,y-h/2,w,h,'MCB_CASE',id);
  g.rect(leftEdge,y-h*.26,w,2.4,'MCB_STRIPE',id);
  for(let i=0;i<poles;i++){
   const x=leftEdge+(i+.5)*step;
   if(i)g.line(x-step/2,y-h/2,x-step/2,y+h/2,'MCB_SEAM',id);
   for(const at of [y-h*.37,y+h*.37])g.circle(x,at,step*.19,'MCB_SCREW',id);
   g.rect(x-step*.29,y-h*.08,step*.58,h*.20,'HANDLE_SOCKET',id);
   g.rect(x-step*.24,y+h*.01,step*.48,h*.09,'TOGGLE',id);
  }
  g.rect(leftEdge,y-h/2,w,h,'HIT',id);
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

function projectedServices(g,p,model,y,plan) {
 const localBusOnly=plan&&!model.routes.some(r=>r.type==='main');
 const feeders=new Set(p.devices.filter(d=>d.role==='feeder').map(d=>d.id));
 for (const b of model.solids) {
  if (b.category!=='copper'&&b.category!=='cable') continue;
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
  g.text(x+width/2,top-74,columnLabel(p,c),36,'COLUMN_TEXT',c.id,true);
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
  if (inside&&b.category==='plate'&&!b.mountSpacer) g.rect(x,y,b.w,b.h,'MOUNT',id);
  if (inside&&b.category==='dinRail') g.rect(x,y,b.w,b.h,'DIN_RAIL',id);
  if (inside&&b.category==='ifm'){
   g.rect(x,y,b.w,b.h,'DEVICE_CAP',id);
   g.text(x+b.w/2,y+7,b.label,17,'APPARATUS_MARK',null,'right');
  }
  if (inside&&b.category==='avrRail') g.rect(x,y,b.w,b.h,'JAMB',id);
  if (inside&&b.category==='avrControl') g.rect(x,y,b.w,b.h,'DEVICE_CAP',id);
  if (!inside&&b.category==='door') {
   const layer=b.part==='main'?'DOOR_PANEL':'SERVICE_PANEL';
   g.rect(x,y,b.w,b.h,layer,id);
   if (!b.blank) doorHardware(g,x,y,b.w,b.h,id);
  }
  if (!inside&&b.category==='cable'&&!busways.has(id)&&y<top) g.rect(x,y,b.w,top-y,'ENTRY',id);
  if (!inside&&b.category==='cable'&&!busways.has(id)&&y+b.h>bottom) g.rect(x,bottom,b.w,y+b.h-bottom,'ENTRY',id);
 }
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
   const device=p.devices.find(d=>d.id===b.id);
   if(!device)continue;
   g.rect(left+b.x-b.w/2,bottom-b.y-b.h/2,b.w,b.h,'PLATE_HIT',device.id);
  }
 }
 for (const b of model.solids) {
  const x=left+b.x-b.w/2,y=bottom-b.y-b.h/2,id=b.id;
  if (!inside&&b.doorMounted) {
   const layer=b.category==='avrRed'?'RED':b.category==='avrGreen'?'GREEN':b.category==='avrDisplay'?'SCREEN':'HANDLE';
   g.rect(x,y,b.w,b.h,layer,id);
  }
  if (inside&&b.category==='upstream') g.rect(x,y,b.w,b.h,'DEVICE_CAP',id);
 }
 if (inside||p.settings.form==='2b') {
  for (const b of devices) {
   const y=bottom-b.y,d=p.devices.find(d=>d.id===b.id);
   breakerFace(g,b,y,inside);
   const size=b.modular?Math.min(16,b.w/Math.max(1,d.name.length*.6)):34;
   g.text(left+b.x,y-b.h/2-(b.modular?11:25),d.name,size,'APPARATUS_MARK',b.id,true);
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
  g.rect(x,z,w,h,'DEVICE',b.id);
  g.rect(x+w*.12,z+h*.15,w*.76,h*.64,'PLAN_FRAME',b.id);
  g.line(x+w*.12,z+h*.15,x+w*.88,z+h*.79,'DEVICE_EDGE',b.id);
  g.line(x+w*.88,z+h*.15,x+w*.12,z+h*.79,'DEVICE_EDGE',b.id);
  g.rect(x-10,z-10,w+20,h+20,'HIT',b.id);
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
 if (front) frontView(g,p,model,devices,mode);
 if (plan) planView(g,p,model,devices,planY);
 return g;
}

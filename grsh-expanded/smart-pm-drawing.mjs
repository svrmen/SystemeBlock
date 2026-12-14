// Shared 1:1 face and planning envelope. Dimensions: SystemeMeters PM5300,
// https://static.systeme.ru/catalog/docs/56459802.pdf and 51549198.pdf, p. 11.
// Coordinates below are NOT a drilling template or installation clearance.
import {pmPlan,pm5302} from './smart-pm.mjs';
export const PM_FACE=Object.freeze({width:pm5302.width,height:pm5302.height,depth:pm5302.depth,front:7,rear:pm5302.depth-7,cut:pm5302.cutoutWidth});
export const meterTitle=m=>[m.label,m.ref].filter(Boolean).join(' · ');
export const meterNote='На двери · 96×96×83,6 мм. За плоскостью 76,6 мм. Место проектное; проверить вырез по РЭ, зазор и гибкий переход.';
// Both views consume the same validated, read-only path. No inference
// from a label or a similar instrument, and no duplicate RS-485 branch.
export function confirmedMeterLink(e,nodes){
 const a=nodes.get(e.from),b=nodes.get(e.to);
 if(a?.kind!=='pm'&&b?.kind!=='pm')return true;
 return a?.kind==='pm'&&a.meter?.ref==='PM5302'&&a.meter.port==='tcp'&&a.interface==='tcp'&&
  e.kind==='tcp'&&b?.kind==='switch'&&a.readOnly===true&&e.commandsEnabled===false;
}
const collides=(a,b,pad)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+pad&&Math.abs(a.y-b.y)<(a.h+b.h)/2+pad;
export function placeMeters(project,model){
 const meters=pmPlan(project).meters??[],placed=[],unplaced=[];
 const obstacles=model.solids.filter(b=>b.doorMounted||['device','ifm','avrControl','avrRail','plate','upstream','dinRail'].includes(b.category)||
  ['copper','cable'].includes(b.category)&&b.z-b.dep/2<PM_FACE.rear);
 const faces=model.solids.filter(b=>b.category==='door'&&b.part==='main'&&!b.deviceId&&!b.individual);
 for(const m of meters){
  const source=model.solids.find(b=>b.category==='device'&&b.id===m.deviceId);
  const candidates=[];
  if(source&&m.ref==='PM5302')for(const door of faces.filter(d=>d.id===m.panelId)){
   // 150 mm planning zone. Prefer above the input, to one side of the
   // central supply and off the lock. Never move a breaker to fit a meter.
   for(let fromTop=375;fromTop<model.height-425;fromTop+=50){
    const y=model.height-fromTop;
    if(Math.abs(y-door.y)+78>door.h/2)continue;
    for(const ratio of [-.25,.25,0]){
     const x=door.x+Math.round(door.w*ratio/25)*25;
     if(Math.abs(x-door.x)+99>door.w/2)continue;
     const b={...m,x,y,w:m.width,h:m.height,doorY:door.y,doorZ:door.z-door.dep/2,dep:m.depth,provisional:true,projected:true};
     if(obstacles.some(o=>collides(o,b,35))||placed.some(o=>collides(o,b,68)))continue;
     const score=Math.abs(fromTop-575)+Math.abs(x-source.x)*.02+(ratio===0?100:0)+(y<source.y?180:0);
     candidates.push({b,score});
    }
   }
  }
  candidates.sort((a,b)=>a.score-b.score);
  if(candidates.length)placed.push(candidates[0].b);
  else unplaced.push({...m,reason:!source?'Не назначена вводная панель':m.ref!=='PM5302'?'Не подтверждён габарит':'Не найдено свободное место на двери'});
 }
 return {placed,unplaced};
}
export function meterProjection(g,project,model){
 const {placed,unplaced}=placeMeters(project,model);
 g.unplacedMeters=unplaced;
 g.pmMeters=placed.map(b=>({...b,x:g.frontBounds.left+b.x-b.w/2,y:g.frontBounds.bottom-b.y-b.h/2}));
 return g.pmMeters;
}
// A door-mounted instrument stays with its door, not with the backplate.
// No hole geometry: actual cutout, bend radius, segregation to be checked.
export function withDoorMeters(p,model){
 const {placed,unplaced}=placeMeters(p,model);
 const solids=model.solids.slice();
 for(const m of placed){
  const body=(category,x,y,w,h,near,far)=>solids.push({category,id:m.panelId,meterId:m.id,deviceId:m.deviceId,
   doorMounted:true,doorY:m.doorY,x:m.x+x,y:m.y+y,z:m.doorZ+(near+far)/2,w,h,dep:far-near});
  body('pmBody',0,0,92,92,0,76.6);
  body('pmBezel',0,0,96,96,-6.5,0);
  body('pmScreen',0,3,63,61,-7,-6.5);
  for(const x of [-13,12])body('pmLed',x,40,3,3,-7,-6.5);
  for(const x of [-28,-9,10,29])body('pmButton',x,-38,12,5,-7,-6.5);
 }
 return {...model,solids,pmMeters:placed,unplacedMeters:unplaced};
}
export function drawMeter(g,b,style='facade',id=b.id){
 const {x,y,w}=b,k=w/96,smart=style!=='facade',icon=style==='icon';
 const face=smart?'SMART_DEVICE_FILL':'DEVICE',rim=smart?'SMART_FRAME':'DEVICE_EDGE';
 const screen=smart?'SMART_TCP_FILL':'SCREEN',keys=smart?'SMART_MUTED':'DEVICE_CAP';
 const rect=(u,v,a,h,l)=>g.rect(x+k*u,y+k*v,k*a,k*h,l,id);
 rect(0,0,96,96,face);rect(0,0,96,96,rim);
 rect(16.5,14.5,63,61,screen);rect(16.5,14.5,63,61,rim);
 for(const u of [35,60])g.circle(x+k*u,y+k*8,1.8*k,smart?'SMART_TCP':'GREEN',id);
 for(const u of [20,39,58,77])rect(u-6,83,12,5,keys);
 if(icon)return;
 const line=(v,s,h,l)=>g.text(x+48*k,y+v*k,s,h*k,l,id,true,.84);
 // Labels, not simulated readings. A telegram is never a terminal.
 line(28,b.label,14,smart?'SMART_HEAD':'APPARATUS_MARK_PM');
 line(45,b.ref,10.5,smart?'SMART_TEXT':'APPARATUS_MARK_PM');
 line(62,smart?(b.port==='tcp'?'ТИ · TCP':'ТИ · ?'):'Systeme',9.5,smart?(b.port==='tcp'?'SMART_TCP':'SMART_WARN'):'APPARATUS_MARK_PM');
}

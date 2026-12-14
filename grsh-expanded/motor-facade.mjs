// DWG front and internal sheets are two projections of the same assembly.
// Door changes never modify form, layout, sectioning, BOM or the physical model.
import {buildCabinetView,clone} from './core.mjs';
import {mainFrameX} from './cabinet-routing.mjs';
import {drawing} from './drawing.mjs';
import {cabinetProjection} from './layout-drawing.mjs';
import {motorPlate} from './motor-chain.mjs';

export function motorDoorColumns(p){
 if(p.settings.form!=='4b')return [];
 const ids=new Set(p.devices.filter(d=>d.role==='feeder'&&d.motorChain).map(d=>d.motorChain.columnId));
 return p.columns.filter(c=>ids.has(c.id)&&c.role==='feeder'&&(c.width===700||c.width===1200));
}

// Clip only the closed-front projection. A continuous main bar can cross
// more than one cabinet; keep both ends and all side compartments intact.
export function closedMotorCopper(model,bays){
 if(!bays.length)return model;
 const limits=bays.map(c=>[mainFrameX(c),mainFrameX(c)+c.width]);
 const solids=[];
 for(const b of model.solids){
  if(b.category!=='copper')continue;
  const x=b.x-b.w/2,r=b.x+b.w/2;
  if(!limits.some(([l,h])=>r>l&&x<h)){solids.push(b);continue;}
  let spans=[[x,r]];
  for(const [l,h] of limits){
   spans=spans.flatMap(([a,z])=>z<=l||a>=h?[[a,z]]:[
    ...(a<l?[[a,l]]:[]),...(z>h?[[h,z]]:[])]);
  }
  for(const [a,z] of spans)if(z-a>.001)solids.push({...b,x:(a+z)/2,w:z-a});
 }
 return {...model,solids};
}

export function withoutMotorDetail(g){
 if(g.motorDetailX==null)return g;
 const x=g.motorDetailX;
 const out={...g,width:x,shapes:g.shapes.filter(s=>s.x<x)};
 delete out.motorDetailX;
 return out;
}

// Non-native survey preview only. Do not write to the user's door solids.
export function motorFrontDrawing(p){
 const project=clone(p),model=buildCabinetView(project),bays=motorDoorColumns(project);
 const ids=new Set(bays.map(c=>c.id));
 const solids=model.solids.filter(v=>!(ids.has(v.id)&&v.category==='door'&&v.part==='main'));
 for(const c of bays)solids.push({category:'door',part:'main',id:c.id,x:mainFrameX(c)+c.width/2,
  y:model.height-1100,z:0,w:c.width-8,h:2000,dep:3});
 return withoutMotorDetail(cabinetProjection(project,{...model,solids},'sheet',drawing));
}

function legend(g,c,items){
 const x=g.frontBounds.left+mainFrameX(c),w=c.width-58;
 const q=items.find(a=>a.breaker)?.breaker;
 const put=(y,s,h=27)=>{
  const t=String(s).replace(/[\x00-\x1f]/g,' ').trim();
  if(!t)return;
  g.text(x+c.width/2,y,t,Math.min(h,w/(.72*t.length)),'APPARATUS_MARK',c.id,true);
 };
 let y=g.frontBounds.bottom+280;
 const connected=items.filter(a=>a.connected!==false&&!a.copyId);
 const marks=[q?.label,...connected.map(a=>a.label)].filter(Boolean);
 put(y,marks.join(' → '),36);
 g.line(x+25,y+27,x+c.width-25,y+27,'MOUNT');
 for(const a of [q,...items].filter(Boolean)){
  const name=[a.label,a.ref||(!a.kind?'Автоматический выключатель':a.kind==='contactor'?'Контактор':'УПП'),
   a.copyId?'Резерв · без подключения':''].filter(Boolean).join(' · ');
  const dims=[a.w,a.h,a.d].map(n=>Number(n.toFixed(2))).join(' × ')+' мм';
  const rating=a.a??a.rating;
  y+=77;put(y,name,28);
  put(y+36,[rating?rating+' А':'',a.kind==='starter'&&a.kw?String(a.kw).replace('.',',')+' кВт':'',dims].filter(Boolean).join(' · '),22);
  y+=28;
 }
 g.height=Math.max(g.height,y+100);
}

// One continuous internal elevation directly following the front. Main
// bus rows, vertical taps and motor boards use the actual cabinet coordinates.
// Remove interactive zones (including PLATE_HIT), never real outlines.
export function motorInternalDrawing(p,face=null){
 const project=clone(p);
 for(const [id,slot] of face?.motorViewSlots??[]){
  const d=project.devices.find(a=>a.id===id);
  if(d&&Number.isFinite(slot))d.slot=slot;
 }
 const model=buildCabinetView(project);
 const g=cabinetProjection(project,model,'internal',drawing);
 const title=g.shapes.find(s=>s.layer==='TITLE'&&s.type==='text');
 if(title)title.text='Внутри · монтаж аппаратов и шин';
 const seen=new Set(),shapes=[];
 for(const s of g.shapes){
  if(s.layer==='HIT'||s.layer.endsWith('_HIT'))continue;
  // Only keep the embedded tag on the device. Side-by-side starters can
  // otherwise stamp two sets of descriptions into the same free space.
  if(s.motorTarget&&s.type==='text'&&!s.motorCadPart&&s.text.includes(' · '))continue;
  if(s.layer==='COPPER'&&s.type==='rect'){
   const k=[s.x,s.y,s.w,s.h].join(':');
   if(seen.has(k))continue;
   seen.add(k);
  }
  shapes.push(s);
 }
 g.shapes.length=0;
 for(const s of shapes)g.shapes.push(s);
 for(const c of project.columns){
  const items=motorPlate(project,c);
  if(items.length)legend(g,c,items);
 }
 g.motorInternal=true;
 return g;
}

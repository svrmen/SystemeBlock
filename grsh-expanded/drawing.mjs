import {modularAuxGeometry} from './smart-modular.mjs';
import {withDoorMeters} from './smart-pm-drawing.mjs';
import {writeDxf} from './dxf-writer.mjs';
import {cabinetProjection} from './layout-drawing.mjs';
import {sections,requiredInputs,buildCabinetView,mainBus,columnWidth} from './core.mjs';
import {releaseIn,busLabel,mountLabel} from './catalog.mjs';
import {isModular,modularReference} from './modular.mjs';
import {breakingLevel} from './references.mjs';
import {motorRequested} from './smart-remote.mjs';
import {inputLinkName} from './power-source.mjs';
import {motorLabel} from './motor-chain.mjs';
export const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const GOST_A_STYLE={name:'GOST A',font:'GOST_A.TTF'};
export function drawing(width,height){const shapes=[];return {width,height,shapes,line(x,y,x2,y2,layer='WIRE',id=null){shapes.push({type:'line',x,y,x2,y2,layer,id})},rect(x,y,w,h,layer='FRAME',id=null){shapes.push({type:'rect',x,y,w,h,layer,id})},text(x,y,text,size=12,layer='TEXT',id=null,alignment=false,widthFactor=1){shapes.push({type:'text',x,y,text,size,layer,id,centered:alignment===true,rightAligned:alignment==='right',widthFactor})},circle(x,y,r,layer='NODE',id=null){shapes.push({type:'circle',x,y,r,layer,id})}};}
// ГОСТ 2.755-87, табл. 1–3 и 6. Шевроны обозначают разъёмные контакты;
// конкретное монтажное исполнение указывается подписью.
export function conductorMarks(line,center,poles,scale=1){
 for(let pole=0;pole<poles;pole++){
  const at=center+(pole-(poles-1)/2)*2.5*scale;
  line(-4*scale,at+2.5*scale,4*scale,at-2.5*scale);
 }
}
export const tieHalfLength=60;
export function symbol(g,x,y,kind='breaker',id=null,horizontal=false,mount='fixed',motor=false,poles=3,scale=1,showPoleMarks=true,mirrorMotor=false){
 const point=(a,b)=>horizontal?[x+b*scale,y+a*scale]:[x-a*scale,y+b*scale];
 const line=(a,b,c,d)=>g.line(...point(a,b),...point(c,d),'UGO',id);
 const squareOuterTop=[-17.36,-2],squareOuterBottom=[-13.36,4.86];
 const reach=horizontal?tieHalfLength:45;
 line(0,-reach,0,-12);
 line(0,12,0,reach);
 line(-14,-12,0,12);
 if(kind==='breaker'){
  line(-4,-16,4,-8);
  line(-4,-8,4,-16);
  // The qualification square shares one edge with the moving contact.
  const a=[-10.5,-6],b=[-6.5,.86];
  line(...a,...squareOuterTop);line(...squareOuterTop,...squareOuterBottom);line(...squareOuterBottom,...b);
 }else{
  line(-6,-12,6,-12);
  g.circle(...point(0,-8.4),3.6*scale,'UGO',id);
 }
 for(const end of [-1,1]){
  if(showPoleMarks)conductorMarks(line,end*(reach-6),poles);
  if(mount==='plug'||mount==='drawout')for(const at of [38,44]){
   line(-5,end*(at-3.5),0,end*at);
   line(0,end*at,5,end*(at-3.5));
  }
 }
 if(motor){
  const side=mirrorMotor?-1:1,at=(squareOuterTop[1]+squareOuterBottom[1])/2;
  const [mx,my]=point(side*32,at);
  // On the square side the link starts at its outer edge and leaves its interior clear.
  const blade=-14+(at+12)*14/24;
  const attachment=mirrorMotor&&kind==='breaker'?(squareOuterTop[0]+squareOuterBottom[0])/2:blade;
  const distance=Math.abs(side*25-attachment),count=Math.max(2,Math.round(distance/6.5));
  const step=(distance-3.2)/(count-1);
  for(let i=0;i<count;i++){
   const start=attachment+side*i*step;
   line(start,at,start+side*3.2,at);
  }
  g.circle(mx,my,7*scale,'UGO',id);
  g.text(mx-4*scale,my+3.5*scale,'M',10*scale,'TEXT',id);
  return {x:mx,y:my,radius:7*scale};
 }
}
export function transformerSymbol(g,x,top,id){
 const r=10,y=top+r;
 g.circle(x,y,r,'UGO',id);
 g.circle(x,y+15,r,'UGO',id);
 g.line(x,y-5,x-5,y+4,'UGO',id);
 g.line(x-5,y+4,x+5,y+4,'UGO',id);
 g.line(x+5,y+4,x,y-5,'UGO',id);
 for(const [a,b] of [[-4,-3],[4,-3],[0,5]])g.line(x,y+15,x+a,y+15+b,'UGO',id);
 return top+35;
}

export function sourceLead(g,x,from,to,id,busway){
 g.line(x,from,x,to,'WIRE',id);
 if(busway)for(const side of [-1,1])g.line(x+side*2.7,from,x+side*2.7,to,'WIRE',id);
}
const shortMount=mount=>mount==='drawout'?'Выкатной':mountLabel[mount]||'';
export function breakerLabels(d,{separateRating=false}={}){
 const type=d.frame.startsWith('CCB')?'SPC'+d.frame.slice(3):d.frame.startsWith('ACB')?'SPA'+d.frame.slice(3):d.frame;
 const rated=`${d.rating} А`;
 const labels=(model,trip)=>separateRating?[model,rated,trip]:[`${model} · ${rated}`,trip];
 if(isModular(d)){
  const record=modularReference(d),poles=record?.poleLabel??`${d.poles}P`;
  const detail=[poles,record?.curve,record?.residualMa&&`${record.residualType} ${record.residualMa} мА`].filter(Boolean).join(' · ');
  return labels(type,detail);
 }
 const level=breakingLevel(d),trip=String(d.trip??'').replace(/^SystemeLogic /,'SL ');
 const tripRating=d.tripRating??d.rating;
 if(releaseIn(d)!==d.tripRating)return labels(type+(level??''),trip+' '+releaseIn(d)+' A · Ir '+tripRating+' A');
 return labels(`${type}${level??''}`,d.kind==='switch'?'NA':trip?
  (Number(tripRating)===Number(d.rating)?trip:`${trip} · ${tripRating} А`):'');
}

export function avrControllerName(project){
 const value=String(project.survey?.avrType??'').trim();
 return !value||value==='Systeme PLC'?'SystemePLC':value;
}

function dashPath(g,points){
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i],length=Math.hypot(u-x,v-y);
  for(let n=0;n<length;n+=10){
   const end=Math.min(n+5,length);
   g.line(x+(u-x)*n/length,y+(v-y)*n/length,x+(u-x)*end/length,y+(v-y)*end/length,'AVR_SIGNAL');
  }
 }
}
function avrBadge(g,p,x,inputs,drive=null){
 const label=avrControllerName(p),controlY=p.settings.scheme==='two-one'?285:278,height=28,mid=controlY+height/2;
 const maxHalf=drive?105:Math.min(105,...inputs.map(m=>Math.abs(m.x-x)-8));
 const half=Math.min(maxHalf,Math.max(68,label.length*4+10));
 if(half<22)return;
 g.rect(x-half,controlY,half*2,height,'AVR_PLC');
 g.text(x,mid,label,Math.min(13,(half*2-20)/(label.length*.65)),'NAME',null,true);
 if(drive){
  const lane=x+61,y=345;
  dashPath(g,[[lane,controlY+height],[lane,y-7]]);
  dashPath(g,[[drive.x+drive.radius,drive.y],[lane,drive.y],[lane,y+7]]);
 }
 for(const m of inputs){
  const side=m.x<x?-1:1;
  dashPath(g,[[x+side*half,mid],[m.x,mid],[m.x,m.y+m.radius]]);
 }
}
// Draw only the power path; this is not a control/energizing or bypass wiring diagram.
export function drawMotorPowerBranch(g,d,x,from,to){
 const chain=d?.role==='feeder'&&d.motorChain;
 if(!chain){g.line(x,from,x,to,'WIRE',d?.id);return;}
 const gap=(to-from)/(chain.starter?3:2),km=from+gap,head=8;
 let id='motor:'+d.id+':km';
 g.line(x,from,x,km-head,'WIRE',id);
 g.circle(x,km-head,1.3,'UGO',id);g.circle(x,km+head,1.3,'UGO',id);
 g.line(x,km+head,x-9,km-head,'UGO',id);
 g.text(x+17,km,motorLabel(d,'contactor'),9,'NAME',id);
 g.rect(x-14,km-12,105,24,'HIT',id);
 if(!chain.starter){g.line(x,km+head,x,to,'WIRE',id);return;}
 const uz=km+gap;
 id='motor:'+d.id+':uz';
 g.line(x,km+head,x,uz-11,'WIRE',id);g.rect(x-12,uz-11,24,22,'UGO',id);
 g.line(x-7,uz+6,x+7,uz-6,'UGO',id);
 g.text(x+17,uz,motorLabel(d,'starter')+' · УПП',9,'NAME',id);
 g.rect(x-14,uz-13,105,26,'HIT',id);
 g.line(x,uz+11,x,to,'WIRE',id);
}
export function schematic(p){
 const extra=p.devices.some(d=>d.role==='feeder'&&d.motorChain)?105:0;
 const secs=sections(p),pitch=p.devices.some(d=>d.role==='feeder'&&motorRequested(p,d))?162:120,widths=secs.map(s=>Math.max(370,p.devices.filter(d=>d.section===s&&d.role==='feeder').length*pitch+60));const W=widths.reduce((s,w)=>s+w,0)+(secs.length-1)*150+100,g=drawing(W,730+extra);g.text(45,40,p.name,21,'TITLE');g.text(45,65,'Однолинейная схема · 0,4 кВ · УГО ГОСТ 2.755-87',11);let start=50,inputIndex=0;const bounds=[],avrInputs=[];
 const dev=(d,x,y,role,section,mirrorMotor=false)=>{
  const id=d?.id||`add:${role}:${section}`,controlled=p.settings.avr&&role==='incoming';
  const motor=Boolean(d&&(motorRequested(p,d)||controlled));
  g.rect(x-(mirrorMotor?111:20),y-45,mirrorMotor?149:110,96,'HIT',id);
  const drive=symbol(g,x,y,d?.kind||'breaker',id,false,d?.mount||'fixed',motor,d?.poles||p.settings.poles,1,false,mirrorMotor);
  if(controlled&&drive)avrInputs.push(drive);
  g.text(x+26,y-25,d?.name||'+ Аппарат',11,'NAME',id);
  if(d){
   const [type,trip]=breakerLabels(d);
   const labelX=x+(mirrorMotor?-26:26),alignment=mirrorMotor?'right':false;
   g.text(labelX,y+1,type,10,'TEXT',id,alignment);
   if(trip)g.text(labelX,y+17,trip,9,'MUTED',id,alignment);
   if(!isModular(d))g.text(labelX,y+33,`${d.poles}P · ${shortMount(d.mount)}`,9,'MUTED',id,alignment);
  }
  if(d?.upstream){
   symbol(g,x,y-90,'switch',id,false,'fixed',false,d.poles,.6,false);
   g.text(x+19,y-87,`${d.upstreamFrame} · ${d.upstreamRating} А`,9,'MUTED',id);
   g.line(x,y-63,x,y-45,'WIRE',id);
  }
 };
 const marks=(x,y,poles,id)=>conductorMarks((a,b,c,d)=>g.line(x+a,b,x+c,d,'UGO',id),y,poles);
 secs.forEach((section,k)=>{const w=widths[k],right=start+w;bounds.push({left:start,right});const add=`add:feeder:${section}`;g.line(start+10,345,right-10,345,'BUS',add);g.line(start+10,345,right-10,345,'BUSHIT',add);g.text(right-165,327,`СЕКЦИЯ ${section} · ${p.settings.mainCurrent} A`,11,'SECTION',add);
 const ins=p.devices.filter(d=>d.role==='incoming'&&d.section===section),count=Math.max(ins.length,requiredInputs(p,section));
 for(let i=0;i<count;i++){
  const d=ins[i],x=start+w/2+(i-(count-1)/2)*160,y=240,source=d?`source:${d.id}`:`add:incoming:${section}`;
  inputIndex++;
  g.rect(x-17,79,128,45,'HIT',source);
  if(d?.transformerKva){
   const end=transformerSymbol(g,x,81,source);
   g.text(x+18,94,`Т${inputIndex} · ${d.transformerKva} кВА`,11,'NAME',source);
   g.text(x+18,110,inputLinkName(d),9,'MUTED',source);
   sourceLead(g,x,end,d.upstream?y-117:y-45,source,d.inputLink==='busway');
  }else{
   g.text(x-16,103,`ВВОД ${inputIndex}`,11,'NAME',source);
   if(d)g.text(x+10,121,d.inputLink==='busway'?'Шинопровод':'Источник ввода',9,'MUTED',source);
   sourceLead(g,x,112,d?.upstream?y-117:y-45,source,d?.inputLink==='busway');
  }
  dev(d,x,y,'incoming',section,Boolean(d&&p.settings.avr&&secs.length===2&&k===0));
  g.line(x,y+45,x,345);g.circle(x,345,3);
  marks(x,d?.upstream?y-54:145,d?.poles??p.settings.poles,d?.id);
  marks(x,327,d?.poles??p.settings.poles,d?.id);
 }
 const ds=p.devices.filter(d=>d.role==='feeder'&&d.section===section);
 for(let i=0;i<Math.max(ds.length,1);i++){
  const d=ds[i],x=start+35+i*pitch,y=d?.upstream?505:465;
  g.line(x,345,x,d?.upstream?y-117:y-45);g.circle(x,345,3);dev(d,x,y,'feeder',section);
  const bottom=590+extra;
  if(d?.motorChain)drawMotorPowerBranch(g,d,x,y+45,bottom);else g.line(x,y+45,x,bottom);
  g.line(x,bottom,x-4,bottom-8);g.line(x,bottom,x+4,bottom-8);
  marks(x,363,d?.poles??p.settings.poles,d?.id);
  marks(x,568+extra,d?.poles??p.settings.poles,d?.id);
  g.text(x-10,610+extra,d?.name||'Линия',10);
 }
 start=right+150;
 });if(secs.length===2){
  const x=(bounds[0].right+bounds[1].left)/2,y=345,d=p.devices.find(d=>d.role==='tie'),id=d?.id||'add:tie:1';
  g.line(bounds[0].right-10,y,x-tieHalfLength,y,'BUS');g.line(x+tieHalfLength,y,bounds[1].left+10,y,'BUS');
  g.rect(x-60,y-35,120,75,'HIT',id);
  const drive=symbol(g,x,y,d?.kind||'breaker',id,true,d?.mount||'fixed',Boolean(d&&(motorRequested(p,d)||p.settings.avr)),d?.poles||p.settings.poles);
  g.text(x,y-29,d?.name||'+ Секционный',11,'NAME',id,true);
  if(d){
   const [type,trip]=breakerLabels(d);
   g.text(x,y+54,type,10,'TEXT',id,true);
   if(trip)g.text(x,y+70,trip,9,'MUTED',id,true);
   g.text(x,y+86,shortMount(d.mount),9,'MUTED',id,true);
  }
  if(p.settings.avr)avrBadge(g,p,x,avrInputs,drive);
 }else if(p.settings.avr&&p.settings.scheme==='two-one'&&avrInputs.length===2){
  avrBadge(g,p,(avrInputs[0].x+avrInputs[1].x)/2,avrInputs);
 }
 g.text(45,668+extra,`Главные шины: Cu-ETP ${busLabel(mainBus(p))} / фазу`,11);return g;
}
export function elevation(p,mode='front') {
 return cabinetProjection(p,buildCabinetView(p),mode,drawing);
}
export function svg(g) {
 const elements=g.shapes.map(s=>{
  const target=s.id&&(!g.layout||['HIT','COLUMN_HIT'].includes(s.layer));
  const title=target&&g.layout?` aria-label="${escape(g.objectLabels.get(s.id)||s.id)}"`:'';
  if(s.layer==='PLATE_HIT'){
   const label=s.rowDeviceId?'Переместить DIN-рейку со всеми автоматами':'Переместить монтажную плату';
   return `<rect class="s-PLATE_HIT" data-plate="${escape(s.id)}" tabindex="0" role="button" aria-label="${label}" x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}"><title>${label}</title></rect>`;
  }
  const attrs=`class="s-${s.layer}"${s.motorTarget?' data-motor-part="'+escape(s.motorTarget)+'"':''}${target?` data-object="${escape(s.id)}" tabindex="0" role="button"${title}`:
   s.id&&g.layout?` data-layout-part="${escape(s.id)}"`:''}${s.rowDeviceId?` data-din-row="${escape(s.rowDeviceId)}"`:''}${s.layer==='THERMO_QF_MARK'&&s.role?` data-thermal-role="${escape(s.role)}"`:''}`;
  if(s.type==='line')return `<line ${attrs} x1="${s.x}" y1="${s.y}" x2="${s.x2}" y2="${s.y2}"/>`;
  if(s.type==='polyline'&&s.layer==='THERMO_QF_MARK')return `<polyline ${attrs} points="${s.points.map(p=>p.join(',')).join(' ')}"/>`;
  if(g.layout&&s.layer==='HIT'&&g.objectLabels?.get(s.id)?.includes(' · слева: ')){
   return `<rect ${attrs} x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}"><title>${escape(g.objectLabels.get(s.id))}</title></rect>`;
  }
  if(s.type==='rect')return `<rect ${attrs} x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}"/>`;
  if(s.type==='circle')return `<circle ${attrs} cx="${s.x}" cy="${s.y}" r="${s.r}"/>`;
  const alignment=s.centered?' text-anchor="middle" dominant-baseline="central"':s.rightAligned?' text-anchor="end"':'';
  const width=s.widthFactor<1?` transform="translate(${s.x} 0) scale(${s.widthFactor} 1) translate(${-s.x} 0)"`:'';
  return `<text ${attrs} x="${s.x}" y="${s.y}" font-size="${s.size}"${alignment}${width}>${escape(s.text)}</text>`;
 });
 if(g.avrGrip){
  const {id,x,y,w,h}=g.avrGrip;
  const label='Переместить сборку АВР · потяните вверх или вниз, либо нажмите ↑ / ↓';
  elements.push(`<rect class="s-PLATE_HIT s-AVR_GRIP" data-avr="${escape(id)}" tabindex="0" role="button" aria-label="${label}" x="${x}" y="${y}" width="${w}" height="${h}"><title>${label}</title></rect>`);
 }
 if(g.columnGrip){
  for(const column of g.columnGroups){
   const label=`Переместить раму «${g.objectLabels.get(column.id)}»`;
   elements.push(`<rect class="s-COLUMN_GRIP" data-object="${escape(column.id)}" tabindex="0" role="button" aria-label="${escape(label)}" x="${column.x+2}" y="${g.columnGrip.top}" width="${column.width-4}" height="55"><title>${escape(label)}. Потяните за кромку или нажмите ← / →.</title></rect>`);
  }
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.width} ${g.height}" role="img" aria-label="Инженерный чертёж">${elements.join('')}</svg>`;
}
function drawingEntities(g) {
 const entities=[];
 for (const s of g.shapes) {
  if (['HIT','BUSHIT','COLUMN_HIT','PLATE_HIT'].includes(s.layer)) continue;
  const group=g.columnGroups?.find(c=>c.ids.includes(s.id))?.id||null;
  const add=(type,...data)=>entities.push({type,layer:s.layer,data,group,...(s.layer==='THERMO_QF_MARK'?{color:3}:{})});
  const line=(x,y,a,b)=>add('LINE',10,x,20,-y,30,0,11,a,21,-b,31,0);
  if (s.type==='line') line(s.x,s.y,s.x2,s.y2);
  if(s.type==='polyline'&&s.layer==='THERMO_QF_MARK')for(let i=1;i<s.points.length;i++)line(...s.points[i-1],...s.points[i]);
  if (s.type==='rect') {
   const r=s.x+s.w,b=s.y+s.h;
   line(s.x,s.y,r,s.y);line(r,s.y,r,b);line(r,b,s.x,b);line(s.x,b,s.x,s.y);
  }
  if (s.type==='text') {
   const alignment=s.centered||s.rightAligned?[72,s.centered?1:2,11,s.x,21,-s.y,31,0]:[];
   const width=s.widthFactor<1?[41,s.widthFactor]:[];
   add('TEXT',10,s.x,20,-s.y,30,0,40,s.size,1,s.text,...width,...alignment);
   entities.at(-1).centered=s.centered;
  }
  if (s.type==='circle') add('CIRCLE',10,s.x,20,-s.y,30,0,40,s.r);
 }
 return entities;
}
export const dxf2d=g=>groupedDxf(drawingEntities(g),g.columnGroups||[],g.layout?GOST_A_STYLE:undefined);
export function groupedDxf(entities,columns,textStyle){const blocks=columns.map(c=>({name:'COLUMN_'+c.id,entities:entities.filter(e=>e.group===c.id)})).filter(b=>b.entities.length);const loose=entities.filter(e=>!e.group);for(const b of blocks)loose.push({type:'INSERT',layer:'0',data:[2,b.name,10,0,20,0,30,0]});return writeDxf(loose,blocks,textStyle);}
export function dxf3d(p,detailEdges={}){const entities=[],g=withDoorMeters(p,buildCabinetView(p)),line=(a,b,layer,group,color)=>entities.push({type:'LINE',layer,group,color,data:[10,a[0],20,a[1],30,a[2],11,b[0],21,b[1],31,b[2]]}),face=(points,layer,group,color)=>entities.push({type:'3DFACE',layer,group,color,data:points.flatMap((v,i)=>[10+i,v[0],20+i,v[1],30+i,v[2]])});
 const panel=(x,y,z,w,h,layer,group,color,edge=7)=>{const v=[[x-w/2,y,z-h/2],[x+w/2,y,z-h/2],[x+w/2,y,z+h/2],[x-w/2,y,z+h/2]];face(v,layer,group,color);for(let i=0;i<4;i++)line(v[i],v[(i+1)%4],layer,group,edge);};
 const button=(x,y,z,r,layer,group,color)=>{const v=Array.from({length:12},(_,i)=>[x+r*Math.cos(i*Math.PI/6),y,z+r*Math.sin(i*Math.PI/6)]);for(let i=0;i<12;i++){line(v[i],v[(i+1)%12],layer,group,color);face([[x,y,z],v[i],v[(i+1)%12],[x,y,z]],layer,group,color);}};
 const cols=p.columns;for(const b of g.solids.flatMap(s=>s.modularContacts?.length?[s,...modularAuxGeometry(s)]:[s])){if(['door','back','roof'].includes(b.category))continue;
 const owner=cols.find(c=>c.id===b.id||c.devices.includes(b.id))||cols.find(c=>b.x>=c.x&&b.x<c.x+columnWidth(c));
 if(b.category==='device'&&detailEdges[b.id]){for(const [a,z]of detailEdges[b.id])line(a,z,'APPARATUS',owner?.id,7);continue;}
 const pts=[];for(const z of [-1,1])for(const y of [-1,1])for(const x of [-1,1])pts.push([b.x+x*b.w/2,b.z+z*b.dep/2,b.y+y*b.h/2]);
 const fillColor=b.modular&&b.category==='device'?254:{device:8,mcbAux:254,plate:254,dinRail:253,ifm:250,copper:30,upstream:8,cable:250,avrDisplay:250,avrRed:1,avrGreen:3,avrSwitch:250,avrControl:8,avrRail:254,pmBody:8,pmBezel:250,pmScreen:254,pmLed:3,pmButton:8}[b.category];if(fillColor&&b.routeType!=='main')for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])face(ids.map(i=>pts[i]),b.category==='device'?'APPARATUS_BODY':b.category.toUpperCase(),owner?.id,fillColor);
 if(b.category==='mcbAux'){
  const front=b.z-b.dep/2-1,id=owner?.id,band='MCB_AUX_'+b.kind.toUpperCase(),color={dk:3,sk:30,mx:151}[b.kind];
  panel(b.x,front,b.y+21,b.w-.6,1.8,band,id,color,color);
  panel(b.x,front-1,b.y-11.5,b.w-1.6,6,'MCB_AUX_LEVER',id,250);
  for(const [dx,dy] of b.kind==='mx'?[[-3.85,-30.6],[3.85,-30.6]]:[[0,27.05],[0,-27.05]])button(b.x+dx,front,b.y+dy,2.5,'MCB_SCREW',id,8);
 }
 if(b.category==='device'){const d=p.devices.find(d=>d.id===b.id),acb=d.frame.startsWith('ACB'),front=b.z-b.dep/2-2,id=owner?.id;
 if(b.modular){
  const step=b.w/b.poles;
  panel(b.x,front,b.y+b.h*.25,b.w,2.5,'MCB_STRIPE',id,3,3);
  for(let i=0;i<b.poles;i++){
   const x=b.x+(i-(b.poles-1)/2)*step;
   panel(x,front-2,b.y-b.h*.09,step*.55,9,'HANDLE',id,250);
   for(const at of [b.y-b.h*.37,b.y+b.h*.37])button(x,front-1,at,step*.17,'MCB_SCREW',id,8);
  }
 }else{
 panel(b.x,front,b.y,b.w*.84,b.h*.82,'APPARATUS_BEZEL',id,250);
 panel(b.x-b.w*.15,front-1,b.y+b.h*.08,b.w*.38,b.h*.54,'TRIP_UNIT',id,253);
 panel(b.x-b.w*.15,front-2,b.y+b.h*.20,b.w*.28,b.h*.16,'DISPLAY',id,131);
 panel(b.x+b.w*.22,front-2,b.y,b.w*.14,b.h*.34,'HANDLE',id,250);
 if(acb){button(b.x-b.w*.24,front-3,b.y-b.h*.21,b.w*.035,'BUTTON_OFF',id,1);button(b.x-b.w*.07,front-3,b.y-b.h*.21,b.w*.035,'BUTTON_ON',id,3);}
 }
 }
 // Twelve edges instead of triangulated faces: clean wireframe in nanoCAD.
 for(const [a,z]of [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]]){
  if(b.routeType==='main'){
   for(const c of cols){const lo=c.x,hi=c.x+columnWidth(c),A=pts[a],B=pts[z];if(Math.max(A[0],B[0])<lo||Math.min(A[0],B[0])>hi)continue;const clip=v=>[Math.max(lo,Math.min(hi,v[0])),v[1],v[2]];const P=clip(A),Q=clip(B);if(P.some((v,i)=>v!==Q[i]))line(P,Q,'COPPER',c.id,30);}
  }else line(pts[a],pts[z],b.category==='device'?'APPARATUS':b.category.toUpperCase(),owner?.id,b.category==='device'?7:b.category==='copper'?30:['frame','plate','plinth'].includes(b.category)?254:8);
 }
 }
 for(const c of cols){const x=c.x+c.busLeft+c.width/2,w=c.width-24;for(const z of [160,2250]){panel(x,-8,z,w,64,'VENT_GRILLE',c.id,254,253);for(let dx=-w/2+12;dx<w/2-8;dx+=18)line([x+dx,-10,z-25],[x+dx,-10,z+25],'VENT_SLOTS',c.id,8);}panel(x+c.width*.29,-12,2250,Math.min(145,c.width*.23),25,'BRAND_BADGE',c.id,3,3);}
 return groupedDxf(entities,cols);}

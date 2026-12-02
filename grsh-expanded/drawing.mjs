import {writeDxf} from './dxf-writer.mjs';
import {cabinetProjection} from './layout-drawing.mjs';
import {sections,requiredInputs,buildGeometry,mainBus,columnWidth} from './core.mjs';
import {busLabel,mountLabel} from './catalog.mjs';
export const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const GOST_A_STYLE={name:'GOST A',font:'GOST_A.TTF'};
export function drawing(width,height){const shapes=[];return {width,height,shapes,line(x,y,x2,y2,layer='WIRE',id=null){shapes.push({type:'line',x,y,x2,y2,layer,id})},rect(x,y,w,h,layer='FRAME',id=null){shapes.push({type:'rect',x,y,w,h,layer,id})},text(x,y,text,size=12,layer='TEXT',id=null,centered=false){shapes.push({type:'text',x,y,text,size,layer,id,centered})},circle(x,y,r,layer='NODE',id=null){shapes.push({type:'circle',x,y,r,layer,id})}};}
// ГОСТ 2.755-87, табл. 1–3 и 6. Шевроны обозначают разъёмные контакты;
// конкретное монтажное исполнение указывается подписью.
export function symbol(g,x,y,kind='breaker',id=null,horizontal=false,mount='fixed',motor=false,poles=3,scale=1){
 const point=(a,b)=>horizontal==='reverse'?[x-b*scale,y+a*scale]:horizontal?[x+b*scale,y-a*scale]:[x+a*scale,y+b*scale];
 const line=(a,b,c,d)=>g.line(...point(a,b),...point(c,d),'UGO',id);
 line(0,-45,0,-12);
 line(0,12,0,45);
 line(-14,-12,0,12);
 if(kind==='breaker'){
  line(-4,-16,4,-8);
  line(-4,-8,4,-16);
  // The qualification square shares one edge with the moving contact.
  const a=[-10.5,-6],b=[-6.5,.86],c=[-13.36,4.86],d=[-17.36,-2];
  line(...a,...d);line(...d,...c);line(...c,...b);
 }else{
  line(-6,-12,6,-12);
  g.circle(...point(0,-8.4),3.6*scale,'UGO',id);
 }
 for(const end of [-1,1]){
  for(let pole=0;pole<poles;pole++){
   const at=end*(32+pole*3.2);
   line(-4,at+2.5,4,at-2.5);
  }
  if(mount==='plug'||mount==='drawout')for(const at of [20,26]){
   line(-5,end*(at-3.8),0,end*at);
   line(0,end*at,5,end*(at-3.8));
  }
 }
 if(motor){
  const [mx,my]=point(32,2);
  for(const at of [-5,2,9,16,23])line(at,2,at+3,2);
  g.circle(mx,my,7*scale,'UGO',id);
  g.text(mx-4*scale,my+3.5*scale,'M',10*scale,'TEXT',id);
 }
}
const shortMount=mount=>mount==='drawout'?'Выкатной':mountLabel[mount]||'';
export function schematic(p){
 const secs=sections(p),pitch=105,widths=secs.map(s=>Math.max(370,p.devices.filter(d=>d.section===s&&d.role==='feeder').length*pitch+60));const W=widths.reduce((s,w)=>s+w,0)+(secs.length-1)*150+100,g=drawing(W,730);g.text(45,40,p.name,21,'TITLE');g.text(45,65,'Однолинейная схема · 0,4 кВ · УГО ГОСТ 2.755-87',11);let start=50,inputIndex=0;const bounds=[];
 const dev=(d,x,y,role,section)=>{const id=d?.id||`add:${role}:${section}`,motor=p.settings.avr&&['incoming','tie'].includes(role);g.rect(x-20,y-45,90,90,'HIT',id);symbol(g,x,y,d?.kind||'breaker',id,false,d?.mount||'fixed',motor,d?.poles||p.settings.poles);g.text(x+15,y-22,d?.name||'+ Аппарат',11,'NAME',id);g.text(x+15,y+21,d?`${d.rating} A · ${d.poles}P`:'Добавить',10,'TEXT',id);if(d)g.text(x+15,y+36,d.kind==='switch'?d.frame:d.trip.replace('SystemeLogic ','SL '),9,'MUTED',id);if(d)g.text(x+15,y+52,shortMount(d.mount),9,'MUTED',id);if(d?.upstream){symbol(g,x,y-110,'switch',id,false,'fixed',false,d.poles);g.text(x+15,y-100,d.upstreamFrame+' '+d.upstreamRating+' A',9);g.line(x,y-65,x,y-45)}return id};
 secs.forEach((section,k)=>{const w=widths[k],right=start+w;bounds.push({left:start,right});const add=`add:feeder:${section}`;g.line(start+10,345,right-10,345,'BUS',add);g.line(start+10,345,right-10,345,'BUSHIT',add);g.text(right-165,327,`СЕКЦИЯ ${section} · ${p.settings.mainCurrent} A`,11,'SECTION',add);
 const ins=p.devices.filter(d=>d.role==='incoming'&&d.section===section),count=Math.max(ins.length,requiredInputs(p,section));for(let i=0;i<count;i++){const x=start+w/2+(i-(count-1)/2)*150;inputIndex++;dev(ins[i],x,220,'incoming',section);g.line(x,ins[i]?.upstream?55:112,x,ins[i]?.upstream?65:175);g.text(x-22,ins[i]?.upstream?48:102,'ВВОД '+inputIndex,11);g.line(x,265,x,345);g.circle(x,345,3)}
 const ds=p.devices.filter(d=>d.role==='feeder'&&d.section===section);for(let i=0;i<Math.max(ds.length,1);i++){const x=start+35+i*pitch,y=ds[i]?.upstream?505:465;g.line(x,345,x,ds[i]?.upstream?y-155:y-45);g.circle(x,345,3);dev(ds[i],x,y,'feeder',section);g.line(x,y+45,x,590);g.line(x,590,x-4,582);g.line(x,590,x+4,582);g.text(x-10,610,ds[i]?.name||'Линия',10)}start=right+150;
 });if(secs.length===2){const x=(bounds[0].right+bounds[1].left)/2,y=345,d=p.devices.find(d=>d.role==='tie'),id=d?.id||'add:tie:1';g.line(bounds[0].right-10,y,x-45,y,'BUS');g.line(x+45,y,bounds[1].left+10,y,'BUS');g.rect(x-50,y-35,100,70,'HIT',id);symbol(g,x,y,d?.kind||'breaker',id,true,d?.mount||'fixed',p.settings.avr,d?.poles||p.settings.poles);g.text(x-35,y-55,d?.name||'+ Секционный',11,'NAME',id);g.text(x-35,y+58,d?d.rating+' A · '+d.poles+'P':'Настроить',10,'TEXT',id);if(d)g.text(x-35,y+74,shortMount(d.mount),9,'MUTED',id)}
 g.text(45,668,`Главные шины: Cu-ETP ${busLabel(mainBus(p))} / фазу`,11);g.text(45,693,'Нажмите на шину нужной секции, чтобы добавить отходящий аппарат.',10,'MUTED');return g;
}
export function elevation(p,mode='front') {
 return cabinetProjection(p,buildGeometry(p),mode,drawing);
}
export function svg(g) {
 const elements=g.shapes.map(s=>{
  const target=s.id&&(!g.layout||['HIT','COLUMN_HIT'].includes(s.layer));
  const title=target&&g.layout?` aria-label="${escape(g.objectLabels.get(s.id)||s.id)}"`:'';
  const attrs=`class="s-${s.layer}"${target?` data-object="${escape(s.id)}" tabindex="0" role="button"${title}`:''}`;
  if(s.type==='line')return `<line ${attrs} x1="${s.x}" y1="${s.y}" x2="${s.x2}" y2="${s.y2}"/>`;
  if(s.type==='rect')return `<rect ${attrs} x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}"/>`;
  if(s.type==='circle')return `<circle ${attrs} cx="${s.x}" cy="${s.y}" r="${s.r}"/>`;
  const alignment=s.centered?' text-anchor="middle" dominant-baseline="central"':'';
  return `<text ${attrs} x="${s.x}" y="${s.y}" font-size="${s.size}"${alignment}>${escape(s.text)}</text>`;
 });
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
  if (['HIT','BUSHIT','COLUMN_HIT'].includes(s.layer)) continue;
  const group=g.columnGroups?.find(c=>c.ids.includes(s.id))?.id||null;
  const add=(type,...data)=>entities.push({type,layer:s.layer,data,group});
  const line=(x,y,a,b)=>add('LINE',10,x,20,-y,30,0,11,a,21,-b,31,0);
  if (s.type==='line') line(s.x,s.y,s.x2,s.y2);
  if (s.type==='rect') {
   const r=s.x+s.w,b=s.y+s.h;
   line(s.x,s.y,r,s.y);line(r,s.y,r,b);line(r,b,s.x,b);line(s.x,b,s.x,s.y);
  }
  if (s.type==='text') {
   const alignment=s.centered?[72,1,11,s.x,21,-s.y,31,0]:[];
   add('TEXT',10,s.x,20,-s.y,30,0,40,s.size,1,s.text,...alignment);
   entities.at(-1).centered=s.centered;
  }
  if (s.type==='circle') add('CIRCLE',10,s.x,20,-s.y,30,0,40,s.r);
 }
 return entities;
}
export const dxf2d=g=>groupedDxf(drawingEntities(g),g.columnGroups||[],g.layout?GOST_A_STYLE:undefined);
export function groupedDxf(entities,columns,textStyle){const blocks=columns.map(c=>({name:'COLUMN_'+c.id,entities:entities.filter(e=>e.group===c.id)})).filter(b=>b.entities.length);const loose=entities.filter(e=>!e.group);for(const b of blocks)loose.push({type:'INSERT',layer:'0',data:[2,b.name,10,0,20,0,30,0]});return writeDxf(loose,blocks,textStyle);}
export function dxf3d(p,detailEdges={}){const entities=[],g=buildGeometry(p),line=(a,b,layer,group,color)=>entities.push({type:'LINE',layer,group,color,data:[10,a[0],20,a[1],30,a[2],11,b[0],21,b[1],31,b[2]]}),face=(points,layer,group,color)=>entities.push({type:'3DFACE',layer,group,color,data:points.flatMap((v,i)=>[10+i,v[0],20+i,v[1],30+i,v[2]])});
 const panel=(x,y,z,w,h,layer,group,color,edge=7)=>{const v=[[x-w/2,y,z-h/2],[x+w/2,y,z-h/2],[x+w/2,y,z+h/2],[x-w/2,y,z+h/2]];face(v,layer,group,color);for(let i=0;i<4;i++)line(v[i],v[(i+1)%4],layer,group,edge);};
 const button=(x,y,z,r,layer,group,color)=>{const v=Array.from({length:12},(_,i)=>[x+r*Math.cos(i*Math.PI/6),y,z+r*Math.sin(i*Math.PI/6)]);for(let i=0;i<12;i++){line(v[i],v[(i+1)%12],layer,group,color);face([[x,y,z],v[i],v[(i+1)%12],[x,y,z]],layer,group,color);}};
 const cols=p.columns;for(const b of g.solids){if(['door','back','roof'].includes(b.category))continue;
 const owner=cols.find(c=>c.id===b.id||c.devices.includes(b.id))||cols.find(c=>b.x>=c.x&&b.x<c.x+columnWidth(c));
 if(b.category==='device'&&detailEdges[b.id]){for(const [a,z]of detailEdges[b.id])line(a,z,'APPARATUS',owner?.id,7);continue;}
 const pts=[];for(const z of [-1,1])for(const y of [-1,1])for(const x of [-1,1])pts.push([b.x+x*b.w/2,b.z+z*b.dep/2,b.y+y*b.h/2]);
 const fillColor=b.modular&&b.category==='device'?254:{device:8,plate:254,dinRail:253,copper:30,upstream:8,cable:250,avrDisplay:250,avrRed:1,avrGreen:3,avrSwitch:250,avrControl:8,avrRail:254}[b.category];if(fillColor&&b.routeType!=='main')for(const ids of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])face(ids.map(i=>pts[i]),b.category==='device'?'APPARATUS_BODY':b.category.toUpperCase(),owner?.id,fillColor);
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

import {a03Svg} from './cabinet-a03.mjs';
// R11: physical cabinet elevation, derived from the same model as the 3D viewport.
import {thermalText} from './thermal-text.mjs';
import {sheetFacts} from './placement.mjs';
import {buildThermalCabinetView,translateCabinetEntity} from './cabinet-view.mjs';
// No inferred hardware, cable joints, receiver coordinates, or sensor contact surfaces.
// Coordinates in paper mm; X right, Y down. Source solids retain their identity and exact XY envelope.
// Device face accents are schematic vector glyphs, not a manufacturer's mechanical drawing.
const arr=v=>Array.isArray(v)?v:[];
const S=v=>String(v??'');
const n=(v,d=0)=>Number.isFinite(v)?v:d;
const q=v=>Math.round(v*1000)/1000;
const safe=(v)=>S(v).replace(/[\x00-\x1F]/g,' ');
const xml=v=>safe(v).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const ink='#263942',white='#FFFFFF',green='#007C55',gray='#687A83',dark='#33454D';
const colors={
 frame:['#627681','#8799A3'],plinth:['#334751','#415662'],roof:['#778B95','#BAC9CE'],
 vent:['#475A61','#63747B'],door:['#768A94','#BBC8CE'],back:['#B0BEC3','#E7ECEE'],
 plate:['#758B93','#B3C2C7'],dinRail:['#8699A1','#C9D3D7'],copper:['#A86432','#CA8955'],
 cable:['#25373E','#405159'],ifm:['#263941','#45606A'],upstream:['#4A616B','#7F969F'],
 avrDisplay:['#405B56','#71988C'],avrRed:['#824448','#CE6266'],avrGreen:['#287B58','#57AB84'],
 avrSwitch:['#2F4049','#53656D'],avrRail:['#708890','#B7C7CA'],avrControl:['#303D45','#586E76'],
 pmScreen:['#3B625B','#B1D1C8'],pmButton:['#3B4D55','#5E7680'],pmLed:['#205F49','#38A875']
};
const physicalCats=new Set(['frame','plinth','roof','vent','back','plate','device','copper','cable','dinRail','ifm','upstream','avrRail','avrControl']);
const shellCats=new Set(['frame','plinth','roof','vent','door']);
const closedControls=new Set(['avrDisplay','avrRed','avrGreen','avrSwitch','pmScreen','pmButton','pmLed']);
const sourceRole=c=>'facade-'+({dinRail:'din-rail',avrRail:'avr-rail',avrControl:'avr-control',avrDisplay:'avr-display',avrRed:'avr-red',avrGreen:'avr-green',avrSwitch:'avr-switch',pmScreen:'pm-screen',pmButton:'pm-button',pmLed:'pm-led'}[c]||c);
const layerName=c=>'FACADE_'+c.replace(/([a-z])([A-Z])/g,'$1_$2').toUpperCase();
const uniq=(xs,key)=>{let mp=new Map();for(let x of xs){const k=key(x);if(!mp.has(k))mp.set(k,x);}return [...mp.values()];};
export function buildFacadeView(geometry={},result={},options={}){
 const g=geometry||{},r=result||{},o=options||{},scale=10;
 if(!(Number.isFinite(g.width)&&g.width>0&&Number.isFinite(g.height)&&g.height>0))throw Error('Для внешнего вида требуются реальные габариты.');
 const mode=o.mode==='closed'?'closed':'inside', compact=o.compact===true, cols=arr(g.columns).filter(c=>n(c.width)>0).slice().sort((a,b)=>a.x-b.x);
 const src=arr(g.solids).filter(a=>a&&[a.x,a.y,a.w,a.h].every(Number.isFinite)&&a.w>0&&a.h>0);
 const selected=src.filter(a=>mode==='closed'?(shellCats.has(a.category)||a.doorMounted===true||closedControls.has(a.category)):physicalCats.has(a.category)&&!a.doorMounted);
 // Cabinet envelope itself stays fixed. Include actual protruding cable/roof components within page bounds.
 const leftExtra=Math.max(0,...selected.map(a=>-a.x+a.w/2))/scale;
 const rightExtra=Math.max(0,...selected.map(a=>a.x+a.w/2-g.width))/scale;
 const topExtra=Math.max(0,...selected.map(a=>a.y+a.h/2-g.height))/scale;
 const bottomExtra=Math.max(0,...selected.map(a=>a.h/2-a.y))/scale;
 const margin=compact?13:24,cabW=g.width/scale,cabH=g.height/scale;
 const x0=margin+leftExtra,y0=(compact?24:40)+topExtra,bottom=y0+cabH;
 const separate=buildThermalCabinetView(r.cabinetPlan,{mode,compact:true}),baseWidth=q(2*margin+cabW+leftExtra+rightExtra),cabinetX=baseWidth-margin+10,cabinetY=y0+8;
 const reserve=o.separateCabinet===true||separate.enabled?Math.max(70,separate.width+10):0;
 const width=q(Math.max(baseWidth+reserve,separate.enabled?cabinetX+separate.width+margin:0)),height=q(Math.max(bottom+bottomExtra+(compact?24:39),separate.enabled?cabinetY+separate.height+margin:0));
 const X=x=>q(x0+x/scale),Y=y=>q(bottom-y/scale);
 let entities=[];
 function emit(shape,layer,color,lw=.12,extra={}){entities.push({...shape,layer,color,stroke:shape.type==='text'?undefined:color,lineWidth:lw,fill:null,...extra});}
 function rect(x,y,w,h,layer,color,lw=.12,fill=null,extra={}){if(!(w>0&&h>0))return;emit({type:'rect',x:q(x),y:q(y),w:q(w),h:q(h),width:q(w),height:q(h)},layer,color,lw,{fill,...extra});}
 function line(x1,y1,x2,y2,layer,color,lw=.12,extra={}){if(Math.hypot(x1-x2,y1-y2)<.0005)return;emit({type:'line',x1:q(x1),y1:q(y1),x2:q(x2),y2:q(y2)},layer,color,lw,extra);}
 function poly(pts,layer,color,lw=.12,fill=null,closed=true,extra={}){if(pts.length<2)return;emit({type:'polyline',points:pts.map(a=>a.map(q)),closed},layer,color,lw,{fill,...extra});}
 function circle(x,y,rad,layer,color,lw=.12,fill=null,extra={}){emit({type:'circle',x:q(x),y:q(y),cx:q(x),cy:q(y),r:q(rad)},layer,color,lw,{fill,...extra});}
 function text(x,y,value,h=2.4,color=ink,align='left',layer='FACADE_TEXT',extra={}){const t=thermalText(safe(value)).slice(0,170);if(!t||!(h>0))return;emit({type:'text',x:q(x),y:q(y),text:t,textHeight:h,fontSize:h,align,anchor:align==='center'?'middle':align==='right'?'end':'start',rotation:0},layer,color,.1,{font:'GOST_A',...extra});}
 function bounds(b){return [X(b.x-b.w/2),Y(b.y+b.h/2),b.w/scale,b.h/scale];}
 function meta(b,c=b.category){return {role:sourceRole(c),category:b.category,sourceSolidIndex:b.solidIndex,modelId:S(b.id),columnId:b.columnId,deviceId:c==='device'?S(b.deviceId||b.id):b.deviceId,orientation:b.orientation,frame:b.frame,phase:b.phase};}
 // Full cabinet backdrop is explicitly a presentation canvas; actual structural pieces above it are source solids.
 rect(x0,y0,cabW,cabH,'FACADE_OUTLINE','#536971',.22,mode==='closed'?'#DDE4E7':'#F2F5F6',{role:'facade-envelope'});
 // Physical 3D face details, derived from envelope, orientation and poles. Rotate all normalized glyph parts together.
 function device(b){
  const [x,y,w,h]=bounds(b),m=meta(b,'device'),modular=b.modular||b.frame==='S9FN',acb=/^ACB/i.test(S(b.frame)),hor=b.orientation==='horizontal';
  const base=modular?'#DAE0DF':acb?'#40545F':'#384A52',edge=modular?'#788E94':'#24353E';
  rect(x,y,w,h,'FACADE_DEVICE',edge,.16,base,m);
  const local=(u,v)=>hor?[x+(1-v)*w,y+u*h]:[x+u*w,y+v*h];
  const d={role:'facade-device-detail',deviceId:S(b.deviceId||b.id),sourceSolidIndex:b.solidIndex,category:'device'};
  const shape=(u,v,ww,hh,stroke,fill)=>poly([local(u,v),local(u+ww,v),local(u+ww,v+hh),local(u,v+hh)],'FACADE_DEVICE_DETAIL',stroke,.09,fill,true,d);
  const seam=(u,v,a,b,stroke)=>{const [p1,p2]=[local(u,v),local(a,b)];line(...p1,...p2,'FACADE_DEVICE_DETAIL',stroke,.09,d);};
  const poles=Math.min(8,Math.max(1,Math.trunc(n(b.poles,1))));
  if(modular){
   shape(.07,.1,.86,.27,'#A7B7B6','#F3F4EF');
   shape(.055,.4,.89,.23,'#4A6068','#314850');
   shape(.075,.68,.85,.25,'#B3BFBE','#EDF1EB');
   for(let j=1;j<poles;j++)seam(j/poles,.09,j/poles,.91,'#879A9D');
   for(let j=0;j<poles;j++)shape((j+.2)/poles,.43,.6/poles,.12,'#273B43','#566B73');
   if(w>5.2&&h>8)text(x+w/2,y+2.55,S(b.deviceLabel||b.id),Math.min(1.35,w/(S(b.deviceLabel||b.id).length*.78||1)),'#304851','center','FACADE_DEVICE_TEXT',{...d,textWidthFactor:.85});
  }else{
   shape(.045,.065,.91,.20,'#253841','#566A72');
   shape(.045,.735,.91,.20,'#253841','#566A72');
   for(let j=1;j<poles;j++){seam(j/poles,.065,j/poles,.245,'#263A43');seam(j/poles,.755,j/poles,.935,'#263A43');}
   shape(.085,.29,.83,.40,'#263740',acb?'#4F626B':'#425861');
   if(acb){shape(.57,.34,.3,.16,'#1F3037','#C1D4D4');shape(.60,.54,.11,.08,'#182C32','#5E9A80');shape(.76,.54,.11,.08,'#182C32','#C5735D');shape(.18,.39,.29,.14,'#263841','#23343D');}
   else{shape(.38,.39,.24,.21,'#192C34','#1F343E');shape(.40,.39,.20,.075,'#22343B','#748A90');}
   const lab=S(b.deviceLabel||b.id),ref=S(b.frame).replace(/^CCB/,'SPC').replace(/^ACB/,'SPA');
   const font=Math.min(acb?2.45:1.75,Math.max(.7,(w-.7)/(Math.max(lab.length,ref.length)*.64)));
   // Only existing device identity; labels do not invent series/rating. Text is readable from the front.
   if(w>=5.2&&h>=6){text(x+w/2,y+h*.26,lab,font,white,'center','FACADE_DEVICE_TEXT',{...d,textWidthFactor:.84});if(acb||h>=10)text(x+w/2,y+h*.90,ref+(acb&&b.rating?' '+b.rating+' A':''),Math.min(font,1.9),white,'center','FACADE_DEVICE_TEXT',{...d,textWidthFactor:.82});}
  }
 }
 function glyph(b){
  if(b.category==='device'){device(b);return;}
  const [x,y,w,h]=bounds(b),m=meta(b),[stroke,fill]=colors[b.category]||['#6B828B','#A4B5BB'];
  const layer=layerName(b.category);
  rect(x,y,w,h,layer,stroke,b.category==='copper'||b.category==='cable'?.10:.12,fill,m);
  // Schematic detail only inside the actual envelope; never add a mounting component or accessory.
  if(b.category==='vent'&&w>3&&h>1.3){for(let i=1;i<=5;i++){const yy=y+h*i/6;line(x+w*.16,yy,x+w*.84,yy,'FACADE_DETAILS','#394A52',.13,{role:'facade-detail',sourceSolidIndex:b.solidIndex});}}
  if(b.category==='door'&&w>12&&h>15){line(x+w*.055,y+.8,x+w*.945,y+.8,'FACADE_DETAILS','#D3DDE0',.18,{role:'facade-detail',sourceSolidIndex:b.solidIndex});}
  if(b.category==='avrDisplay'&&w>3&&h>2){rect(x+w*.12,y+h*.14,w*.76,h*.64,'FACADE_DETAILS','#344E4C',.12,'#B0C7BD',{role:'facade-detail',sourceSolidIndex:b.solidIndex});}
 }
 // Sort all physical envelope projections by near-face depth. The actual simulated Z-order
 // conceals rear parts with front ones, just as their front view does; no phantom devices.
 const sorted=selected.map((b,i)=>({b,i,depth:n(b.z)-n(b.dep??b.d)/2})).sort((a,b)=>b.depth-a.depth||a.i-b.i).map(v=>v.b);
 // Render plinth, roof, structural solids and components using source attributes. Keep repeated real parallel bands,
 // even if two overlap in projection; hidden stripes are visually occluded rather than arbitrarily moved.
 for(const b of sorted)glyph(b);
 // Exact bay divisions and dimensions from geometry columns. The outer envelope does not replace door solids.
 for(let i=0;i<cols.length;i++){
  const c=cols[i],x=X(c.x),right=X(c.x+c.width),w=right-x;
  if(i)line(x,y0,x,bottom,'FACADE_COLUMN_LIMIT','#5A707A',.15,{role:'facade-column-boundary',columnId:c.id});
  const cm=c.compartments||{};let run=c.x;
  for(const [role,z] of [['cable',cm.cableLeft],['bus',cm.busLeft],['main',c.frameWidth],['bus',cm.busRight],['cable',cm.cableRight]]){
   const b=n(z);if(!(b>0))continue;run+=b;
   if(role==='cable'&&b>=120)text(X(run-b/2),bottom-4.1,'К.О.',2.0,white,'center','FACADE_COLUMN_TEXT',{role:'facade-cable-bay',columnId:c.id,textWidthFactor:.85});
  }
  const dimY=y0-topExtra-7.5;
  line(x,dimY,right,dimY,'FACADE_DIMENSION',gray,.1,{role:'facade-dimension',columnId:c.id});
  line(x,dimY-1.6,x,y0-1,'FACADE_DIMENSION',gray,.08);line(right,dimY-1.6,right,y0-1,'FACADE_DIMENSION',gray,.08);
  line(x-.65,dimY+.65,x+.65,dimY-.65,'FACADE_DIMENSION',gray,.13);line(right-.65,dimY+.65,right+.65,dimY-.65,'FACADE_DIMENSION',gray,.13);
  text(x+w/2,dimY-1.25,String(c.width),2.1,gray,'center','FACADE_DIMENSION',{role:'facade-column-dimension',columnId:c.id});
  text(x+w/2,bottom+bottomExtra+5.0,'Колонна '+(i+1),2.4,ink,'center','FACADE_COLUMN_TEXT',{role:'facade-column-title',columnId:c.id,textWidthFactor:.86});
 }
 const dimY=y0-topExtra-14;
 line(x0,dimY,x0+cabW,dimY,'FACADE_DIMENSION',gray,.13);
 line(x0-.8,dimY+.8,x0+.8,dimY-.8,'FACADE_DIMENSION',gray,.15);line(x0+cabW-.8,dimY+.8,x0+cabW+.8,dimY-.8,'FACADE_DIMENSION',gray,.15);
 text(x0+cabW/2,dimY-1.5,String(g.width),2.3,ink,'center','FACADE_DIMENSION',{role:'facade-width'});
 const hx=x0-leftExtra-6;
 line(hx,y0,hx,bottom,'FACADE_DIMENSION',gray,.13);
 line(hx-1.7,y0,x0-1,y0,'FACADE_DIMENSION',gray,.08);line(hx-1.7,bottom,x0-1,bottom,'FACADE_DIMENSION',gray,.08);
 line(hx-.7,y0+.7,hx+.7,y0-.7,'FACADE_DIMENSION',gray,.15);line(hx-.7,bottom+.7,hx+.7,bottom-.7,'FACADE_DIMENSION',gray,.15);
 text(hx-1.75,y0+cabH/2,String(g.height),2.3,ink,'center','FACADE_DIMENSION',{rotation:-90,role:'facade-height'});
 // Match result to actual, authorized model point IDs; deduplicate aliases by real physical point.
 const modelPoints=new Map(arr(g.locations).map(l=>[S(l.id),l])),allMembers=new Map();
 for(const p of arr(r.points)){
  const s=modelPoints.get(S(p?.id))||arr(p?.aliasIds).map(x=>modelPoints.get(S(x))).find(Boolean);if(!s)continue;
  const k=S(s.physicalId||s.id);if(!allMembers.has(k))allMembers.set(k,{...s,sensorRef:p.sensorRef,status:p.status,receiverId:p.receiverId});
 }
 const grouped=new Map();
 for(const p of allMembers.values()){const id=S(p.groupId||p.id);if(!grouped.has(id))grouped.set(id,[]);grouped.get(id).push(p);}
 const pointRx=new Map();
 for(const v of arr(r.receivers))for(const id of arr(v.pointIds))pointRx.set(S(id),S(v.id));
 const columns=cols.map((c,i)=>({id:S(c.id),index:i+1,section:c.section,sectionId:c.sectionId,label:S(c.label),x:X(c.x),y:y0,width:c.width/scale,height:cabH,markerCount:0,receiverIds:[]}));
 const cd=new Map(columns.map(c=>[c.id,c]));
 const groups=[],receiverPoints=[];
 for(const [id,pp] of grouped){
  const chosen=pp.filter(p=>p.sensorRef&&p.status!=='unresolved'),rep=chosen.find(p=>p.phase==='L2'&&p.mount?.verifiedGeometry)||chosen.find(p=>p.phase==='L2')||chosen[0]||pp[0];
  const v=Array.isArray(rep.mount?.center)&&rep.mount.center.length>=2?rep.mount.center:[rep.x,rep.y,rep.z];
  if(![v[0],v[1]].every(Number.isFinite))continue;
  const allVerified=chosen.length>0&&chosen.every(p=>p.mount?.verifiedGeometry===true&&(!p.scenarioOnly||p.variantKind==='adjacent-joint-tap'));
  const rx=[...new Set(chosen.map(p=>S(p.receiverId||pointRx.get(S(p.id)))).filter(Boolean))].sort();
  const group={id,columnId:S(rep.columnId),deviceId:rep.deviceId?S(rep.deviceId):null,side:rep.side,category:S(rep.category),quantity:chosen.length,x:X(v[0]),y:Y(v[1]),verifiedGeometry:allVerified,positionVerified:rep.mount?.verifiedGeometry===true,physicalMountVerified:chosen.length>0&&chosen.every(p=>p.mountVerified===true),scenarioOnly:pp.some(p=>p.scenarioOnly===true),pointIds:pp.map(p=>S(p.id)).sort(),receiverIds:rx};
  groups.push(group);const c=cd.get(group.columnId);if(c){c.markerCount++;c.receiverIds=[...new Set([...c.receiverIds,...rx])].sort();}
  if(mode==='closed')continue;
  const rad=rep.deviceId?1.95:2.4,col=chosen.length?green:'#647680',m={...group,role:'facade-marker',groupId:id,groupQuantity:chosen.length,provisional:!allVerified,sourcePointId:S(rep.id),...(allVerified?{}:{dash:[.65,.45]})};
  circle(group.x,group.y,rad,'FACADE_SENSOR_MARKER',col,.22,white,m);
  // Badge count does not depict a real sensor body or assert installability.
  text(group.x,group.y+.68,chosen.length?String(chosen.length):'?',1.58,col,'center','FACADE_SENSOR_TEXT',{role:'facade-marker-quantity',groupId:id,quantity:chosen.length,textWidthFactor:.85});
 }
 // Solver output currently assigns a receiver to a *column*, not a physical mounting coordinate.
 // Represent it by a caption outside the cabinet, and never put a fake physical receiver on the mounting plate.
 const rxByColumn=new Map();
 for(const v of arr(r.receivers)){
  const c=cd.get(S(v.columnId));if(!c)continue;
  const actual=[v.x,v.y,v.z].every(Number.isFinite);
  const physical=actual&&v.x>=0&&v.x<=g.width&&v.y>=0&&v.y<=g.height;
  const rp={id:S(v.id),columnId:c.id,x:physical?X(v.x):q(c.x+c.width/2),y:physical?Y(v.y):q(bottom+bottomExtra+9.3),qty:arr(v.pointIds).length,physical,placement:physical?'model':'column-assignment'};
  receiverPoints.push(rp);if(!rxByColumn.has(c.id))rxByColumn.set(c.id,[]);rxByColumn.get(c.id).push(rp);
  if(physical&&mode==='inside')rect(rp.x-3.4,rp.y-2.0,6.8,4,'FACADE_RECEIVER',green,.15,'#EBF7F1',{role:'facade-receiver-position',receiverId:rp.id,columnId:c.id});
 }
 for(const [id,rs] of rxByColumn){const c=cd.get(id);const words=rs.map(p=>p.id+' · '+p.qty+'/96').join(' / ');text(c.x+c.width/2,bottom+bottomExtra+9.3,words,Math.min(2.1,Math.max(1.2,c.width/(words.length*.65+1))),green,'center','FACADE_RECEIVER_TEXT',{role:'facade-receiver-assignment',columnId:id,receiverIds:rs.map(p=>p.id),textWidthFactor:.9});}
 const sects=new Map();for(const c of columns){const sid=S(c.sectionId??c.section??'');if(!sid)continue;if(!sects.has(sid))sects.set(sid,[]);sects.get(sid).push(c);}
 for(const [sid,cs] of sects){const a=cs[0],b=cs.at(-1),xx=(a.x+b.x+b.width)/2;text(xx,bottom+bottomExtra+14.2,'Секция '+sid,2.4,gray,'center','FACADE_COLUMN_TEXT',{role:'facade-section-title',sectionId:sid,textWidthFactor:.87});}
 if(!compact){
   text(width/2,5.1,mode==='closed'?'ВНЕШНИЙ ВИД ЩИТА · ДВЕРИ ЗАКРЫТЫ':'ВНЕШНИЙ ВИД ЩИТА · ВНУТРЕННЯЯ КОМПОНОВКА',3.3,ink,'center','FACADE_TITLE',{role:'facade-title',textWidthFactor:.86});
   text(width/2,11.1,safe(o.projectName||g.title||'Щит НКУ'),2.4,gray,'center','FACADE_TITLE');
   text(x0,bottom+bottomExtra+21.4,'Габариты '+g.width+' × '+g.height+(g.depth?' × '+g.depth:'')+' мм  ·  1:'+scale,2.55,ink,'left','FACADE_TEXT',{role:'facade-size-label'});
   if(mode==='inside'){
    circle(x0+1.5,bottom+bottomExtra+26.2,1.4,'FACADE_LEGEND',green,.18,white);text(x0+4.4,bottom+bottomExtra+27.0,'Число датчиков в группе. Пунктир - место уточнить.',2.2,gray,'left','FACADE_LEGEND',{textWidthFactor:.83});
   }
   const facts=sheetFacts(g,r,o);
   const detail=[facts.neutralLabel,facts.variantLabel,facts.missing?'Без датчика '+facts.missing:''].filter(Boolean).join(' / ');
   const caption=mode==='inside'&&detail?detail:'Габариты по 3D-модели. Размещение уточнить.';
   text(x0,bottom+bottomExtra+32.0,caption,Math.min(2.15,(width-x0-4)/(.62*caption.length)),gray,'left','FACADE_LEGEND',{textWidthFactor:.83,role:'facade-summary'});
 }
 if(separate.enabled)for(const e of separate.entities)entities.push(translateCabinetEntity(e,cabinetX,cabinetY));
 const thermalCabinetBounds=separate.cabinetBounds.map(b=>({...b,x:q(b.x+cabinetX),y:q(b.y+cabinetY)}));
 return {width,height,entities,scale,mode,compact,thermalCabinetBounds,units:'mm',sourceStyle:'SystemeBlock · физическая компоновка, XY-проекция',cabinetBounds:{x:x0,y:y0,width:cabW,height:cabH},columns,groups,receiverPoints,deviceCount:src.filter(b=>b.category==='device').length,visibleDeviceCount:mode==='inside'?src.filter(b=>b.category==='device'&&!b.doorMounted).length:0,selectedCount:groups.reduce((s,v)=>s+v.pointIds.length,0),sensorCount:groups.reduce((s,v)=>s+v.quantity,0),projection:'orthographic XY; no perspective',physicalMountVerified:false};
}
export function renderFacadeFragment(view){
 const backdrop='<rect x="0" y="0" width="'+view.width+'" height="'+view.height+'" fill="#FFFFFF"/>';
 const body=view.entities.map(e=>{
  const c=e.color||ink,st=e.stroke||c,fill=e.fill||'none',dash=Array.isArray(e.dash)?' stroke-dasharray="'+e.dash.join(' ')+'"':'';
  const base=' stroke="'+xml(st)+'" stroke-width="'+n(e.lineWidth,.12)+'" fill="'+xml(fill)+'"'+dash+' stroke-linejoin="miter" stroke-linecap="butt"';
  const attr=' data-facade-layer="'+xml(e.layer)+'"'+(e.role?' data-facade-role="'+xml(e.role)+'"':'')+(e.groupId?' data-facade-group-id="'+xml(e.groupId)+'"':'')+(e.deviceId?' data-facade-device-id="'+xml(e.deviceId)+'"':'')+(e.receiverId?' data-facade-receiver-id="'+xml(e.receiverId)+'"':'')+(Number.isInteger(e.sourceSolidIndex)?' data-source-solid-index="'+e.sourceSolidIndex+'"':'')+(e.columnId?' data-facade-column-id="'+xml(e.columnId)+'"':'')+(e.cabinetId?' data-cabinet-plan="'+xml(e.cabinetId)+'"':'')+(e.partId?' data-cabinet-part-id="'+xml(e.partId)+'"':'')+(e.cabinetView?' data-cabinet-view="'+xml(e.cabinetView)+'"':'');
  if(e.type==='a03-view')return a03Svg(e,attr);
  if(e.type==='line')return '<line x1="'+e.x1+'" y1="'+e.y1+'" x2="'+e.x2+'" y2="'+e.y2+'"'+base+attr+'/>';
  if(e.type==='polyline')return '<'+(e.closed?'polygon':'polyline')+' points="'+e.points.map(p=>p.join(',')).join(' ')+'"'+base+attr+'/>';
  if(e.type==='rect')return '<rect x="'+e.x+'" y="'+e.y+'" width="'+e.w+'" height="'+e.h+'"'+base+attr+(e.deviceId&&e.role==='facade-device'?'><title>'+xml(e.deviceId+' '+(e.frame||''))+'</title></rect>':'/>');
  if(e.type==='circle')return '<circle cx="'+e.x+'" cy="'+e.y+'" r="'+e.r+'"'+base+attr+(e.groupId?'><title>'+xml(e.groupId+' · '+e.quantity+' датч. · '+(e.verifiedGeometry?'поверхность на модели':'условная точка'))+'</title></circle>':'/>');
  if(e.type==='text'){const t=[];if(e.rotation)t.push('rotate('+e.rotation+' '+e.x+' '+e.y+')');if(e.textWidthFactor&&e.textWidthFactor!==1)t.push('translate('+e.x+' '+e.y+') scale('+e.textWidthFactor+' 1) translate('+(-e.x)+' '+(-e.y)+')');return '<text x="'+e.x+'" y="'+e.y+'" font-size="'+q(e.textHeight*(2048/1400))+'" text-anchor="'+e.anchor+'" fill="'+xml(c)+'" font-family="&quot;GOST type A&quot;,&quot;GOST_A&quot;,&quot;GOST 2.304&quot;,&quot;Arial Narrow&quot;,Arial,sans-serif" font-weight="400"'+(t.length?' transform="'+t.join(' ')+'"':'')+attr+'>'+xml(e.text)+'</text>';}
  return '';
 }).join('');
 return '<g data-facade-view="'+xml(view.mode)+'">'+backdrop+body+'</g>';
}
export function facadeSvg(g,r,o={}){const view=buildFacadeView(g,r,o);return '<svg xmlns="http://www.w3.org/2000/svg" width="'+view.width+'mm" height="'+view.height+'mm" viewBox="0 0 '+view.width+' '+view.height+'" role="img" aria-label="'+(view.mode==='closed'?'Закрытый фасад щита':'Внешний вид внутренней компоновки щита')+'">'+renderFacadeFragment(view)+'</svg>';}

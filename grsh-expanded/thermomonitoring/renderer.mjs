import {a03FaceImage,a03ProjectFace} from './cabinet-a03-image.mjs';
import * as T from 'three';
import {monitoredPhase} from './solver.mjs';
import {detailCamera} from './preview-mount.mjs';
import {makeConnectionPreview,connectionDetail} from './connection-preview.mjs';
import {labelLayout,drawCallouts} from './sensor-labels.mjs';
const modelFit=p=>p.status==='candidate-on-native-conductor'&&p.strapStatus==='schematic-strap-no-clasp';
const selectedMarkerColor='#0a8165';
// Selection and physical placement are separate: all selected points share one fill.
// A dashed outline retains the conditional placement/selection information.
function conditionalRing(ctx,x,y,r){ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.setLineDash([2,2]);ctx.strokeStyle=selectedMarkerColor;ctx.lineWidth=1.15;ctx.stroke();ctx.restore()}
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {makeStage,classify,visible as solidVisible,solidColor} from './renderer-stage.mjs';
import {thermalCabinetPreview,cabinetSolidVisible} from './cabinet-preview.mjs';
const CLAMP=(x,a,b)=>Math.max(a,Math.min(b,x));
const bits=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
const faces=[[[0,1,2,3],0,0,-1,.87],[[4,5,6,7],0,0,1,1],[[0,4,7,3],-1,0,0,.82],[[1,5,6,2],1,0,0,.85],[[0,1,5,4],0,-1,0,.75],[[3,2,6,7],0,1,0,1.08]];
function tint(c,k){const v=parseInt(c.slice(1),16);return 'rgb('+[v>>16,(v>>8)&255,v&255].map(n=>Math.round(CLAMP(n*k,0,255))).join(',')+')'}
function swShapes(geometry){
 return (geometry.solids||[]).filter(b=>[b.x,b.y,b.z,b.w,b.h,b.dep??b.d].every(Number.isFinite)).map(b=>{
  const x=b.x,y=b.y,z=-b.z,w=b.w/2,h=b.h/2,d=(b.dep??b.d)/2,c=b.conditional||b.role==='original-cable'?b.color:solidColor(b),kind=b.conditional?b.outer?'frame':'conductors':classify(b);
  if(b.round){
   const axis=b.round.axis,u=(axis+1)%3,v=(axis+2)%3,n=b.round.segments,half=[w,h,d],pts=[],polys=[];
   for(const s of [-1,1])for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,p=[x,y,z];p[axis]+=s*half[axis];p[u]+=Math.cos(a)*half[u];p[v]+=Math.sin(a)*half[v];pts.push(new T.Vector3(...p));
   }
   for(let i=0;i<n;i++){
    const j=(i+1)%n;polys.push([[i,j,n+j,n+i],tint(c,.9+.14*Math.sin((i+.5)*Math.PI*2/n))]);
   }
   for(let i=0;i<2;i++)polys.push([Array.from({length:n},(_,j)=>i*n+j),tint(c,.95)]);
   return {x,y,z,kind,pts,polys};
  }
  return {x,y,z,kind,thermoCabinet:b.thermoCabinet,thermoLayer:b.thermoLayer,a03View:b.a03View,pts:bits.map(([a,j,k])=>new T.Vector3(x+a*w,y+j*h,z+k*d)),colors:faces.map(f=>tint(c,f[4]))}
 })
}
function drawSoftware(ctx,W,H,camera,shapes,mode){
 const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#f3f6f5');bg.addColorStop(1,'#dfe8e7');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const draw=[],v=new T.Vector3();
 for(const b of shapes){if(!(b.thermoCabinet?cabinetSolidVisible(b,mode):solidVisible(b.kind,mode)))continue;
  const pts=b.pts.map(p=>{v.copy(p).project(camera);return [(v.x+1)*W/2,(1-v.y)*H/2,v.z]});
  if(pts.every(p=>p[0]<0)||pts.every(p=>p[0]>W)||pts.every(p=>p[1]<0)||pts.every(p=>p[1]>H)||pts.every(p=>p[2]>1||p[2]<-1))continue;
  if(b.polys){for(const [idx,color] of b.polys){
   const poly=idx.map(i=>pts[i]);if(poly.some(p=>p[2]<-1||p[2]>1))continue;
   draw.push([poly.reduce((n,p)=>n+p[2],0)/idx.length,poly,color]);
  }continue}
  faces.forEach(([idx,nx,ny,nz],fi)=>{const a=b.pts[idx[0]];if((camera.position.x-a.x)*nx+(camera.position.y-a.y)*ny+(camera.position.z-a.z)*nz<=0)return;const s=idx.map(i=>pts[i]);if(s.some(p=>p[2]<-1||p[2]>1))return;draw.push([s.reduce((x,p)=>x+p[2],0)/4,s,b.colors[fi],fi===1?b.a03View:null])})
 }
 draw.sort((a,b)=>b[0]-a[0]);ctx.lineWidth=.36;for(const [,p,c,art]of draw){ctx.beginPath();ctx.moveTo(...p[0].slice(0,2));for(let i=1;i<p.length;i++)ctx.lineTo(...p[i].slice(0,2));ctx.closePath();ctx.fillStyle=c;ctx.fill();ctx.strokeStyle=c;ctx.stroke();if(art)a03ProjectFace(ctx,p,a03FaceImage(art))}
}
// The non-WebGL viewer projects the silhouette of the same installed STEP vertices.
function convexHull(a){a.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]),lo=[],hi=[];for(const p of a){while(lo.length>1&&cross(lo.at(-2),lo.at(-1),p)<=0)lo.pop();lo.push(p)}for(let i=a.length-1;i>=0;i--){const p=a[i];while(hi.length>1&&cross(hi.at(-2),hi.at(-1),p)<=0)hi.pop();hi.push(p)}lo.pop();hi.pop();return lo.concat(hi)}
function drawSoftwareBands(ctx,W,H,camera,bands){
 if(!bands?.length)return;
 const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
 ctx.save();ctx.strokeStyle='#c2b9ae';
 for(const matrix of bands){
  v.setFromMatrixPosition(matrix).project(camera);
  if(v.z< -1||v.z>1||Math.abs(v.x)>1.05||Math.abs(v.y)>1.05)continue;
  a.set(-.5,0,0).applyMatrix4(matrix).project(camera);b.set(.5,0,0).applyMatrix4(matrix).project(camera);
  const midX=v.x,midY=v.y;v.set(0,0,.5).applyMatrix4(matrix).project(camera);
  const size=Math.hypot((v.x-midX)*W,(v.y-midY)*H);if(size<1.6)continue;
  ctx.lineWidth=size;ctx.beginPath();ctx.moveTo((a.x+1)*W/2,(1-a.y)*H/2);ctx.lineTo((b.x+1)*W/2,(1-b.y)*H/2);ctx.stroke();
 }
 ctx.restore();
}
function drawSoftwareSensors(ctx,W,H,camera,bodies,mode,xray,shapes){
 if(mode==='closed')return;const ray=new T.Ray(),p=new T.Vector3(),hit=new T.Vector3(),dir=new T.Vector3(),center=new T.Vector3(),screen=[];let count=0;
 const obstacles=xray?[]:shapes.filter(s=>solidVisible(s.kind,mode)).map(s=>new T.Box3().setFromPoints(s.pts));
 for(const b of bodies){center.setFromMatrixPosition(b.matrix);dir.copy(center).sub(camera.position);const distance=dir.length();ray.set(camera.position,dir.normalize());if(!xray&&obstacles.some(box=>ray.intersectBox(box,hit)&&hit.distanceTo(camera.position)<distance-1))continue;
  p.copy(center).project(camera);if(p.z<-1||p.z>1||Math.abs(p.x)>1.15||Math.abs(p.y)>1.15)continue;
  const path=[];for(const part of b.parts){const xyz=part.geometry.getAttribute('position');for(let i=0;i<xyz.count;i++){p.fromBufferAttribute(xyz,i).applyMatrix4(b.matrix).project(camera);if(p.z>=-1&&p.z<=1)path.push([(p.x+1)*W/2,(1-p.y)*H/2])}}
  const poly=convexHull(path);if(poly.length<3)continue;
  screen.push({poly,z:p.copy(center).project(camera).z});count++;
 }
 screen.sort((a,b)=>b.z-a.z);for(const {poly} of screen){ctx.beginPath();ctx.moveTo(...poly[0]);for(const q of poly.slice(1))ctx.lineTo(...q);ctx.closePath();ctx.fillStyle=xray?'rgba(0,155,105,.88)':'#139b71';ctx.fill();ctx.lineWidth=1.1;ctx.strokeStyle='#e2f6eb';ctx.stroke()}return count
}
export function createRenderer(container,geometry,onPick=()=>{}){
 if(!container||!Array.isArray(geometry?.solids))throw Error('Для 3D-вида нужна геометрия щита');
 const W=Number(geometry.width)||1800,H=Number(geometry.height)||2200,D=Number(geometry.depth)||600;
 let currentPreview=thermalCabinetPreview(null,W,H),displayW=W,planKey='',baseSoft=null;
 const base=document.createElement('canvas'),overlay=document.createElement('canvas');
 Object.assign(base.style,{display:'block',position:'absolute',inset:'0',width:'100%',height:'100%',cursor:'grab',touchAction:'none'});
 Object.assign(overlay.style,{display:'block',position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
 base.setAttribute('aria-label','Трёхмерная модель щита с точками контроля');overlay.setAttribute('aria-hidden','true');
 container.append(base,overlay);const oc=overlay.getContext('2d');const scene=new T.Scene();scene.background=new T.Color('#edf2f2');
 const camera=new T.PerspectiveCamera(32,1,2,200000);let renderer=null,soft=null,stage=null,swCanvas=null,swContext=null;
 try{renderer=new T.WebGLRenderer({canvas:base,antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setClearColor(0xeff4f3);renderer.outputColorSpace=T.SRGBColorSpace}
 catch(e){renderer=null}
 if(renderer===null){swCanvas=document.createElement('canvas');swCanvas.setAttribute('aria-hidden','true');Object.assign(swCanvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});container.insertBefore(swCanvas,overlay);swContext=swCanvas.getContext('2d');baseSoft=swShapes({solids:geometry.solids.filter(b=>!(b.category==='cable'&&b.terminalBound))});soft=baseSoft}
 const controls=new OrbitControls(camera,base);controls.enableDamping=false;controls.enablePan=true;controls.screenSpacePanning=true;controls.mouseButtons.LEFT=T.MOUSE.ROTATE;controls.mouseButtons.MIDDLE=T.MOUSE.PAN;controls.mouseButtons.RIGHT=T.MOUSE.PAN;controls.minDistance=42;controls.maxDistance=90000;controls.maxPolarAngle=Math.PI*.94;
 const p0=new T.Vector3(),worldTarget=new T.Vector3(W/2,H*.49,-D/2);
 let w=1,h=1,dpr=1,dead=false,raf=0,mode='inside',view='iso',hover=null,down=null,dragged=false,selected=new Set(),chosen=new Map(),projected=[],pointer=null,filtered=null,initial=true,autoFit=true;
 const locs=(geometry.locations||[]).filter(p=>p.frame!=='S9FN'&&!p.modular&&[p.x,p.y,p.z].every(Number.isFinite)).map(p=>({...p,groupId:p.groupId||p.id,wp:p.mount?.center?.length===3?new T.Vector3(p.mount.center[0],p.mount.center[1],-p.mount.center[2]):new T.Vector3(p.x,p.y,-p.z)})),byId=new Map(locs.map(p=>[p.id,p])),groups=new Map();
 let neutralMode,connection=makeConnectionPreview(geometry),connectionSignature=null,articleLabels=[],connectionFocus='',detail=null,overviewNote='',actors=[],recipients=[],outerBounds=[];
 const previewNote=document.createElement('span');previewNote.className='tm-preview-note';previewNote.hidden=true;container.append(previewNote);
 const markerPosition=p=>{
  const site=connection.sites.get(p.id);
  if(site&&!p.mount?.verifiedGeometry)return new T.Vector3(site.center[0],site.center[1],-site.center[2]);
  return p.mount?.center?.length===3?new T.Vector3(p.mount.center[0],p.mount.center[1],-p.mount.center[2]):new T.Vector3(p.x,p.y,-p.z);
 };
 function indexMarkers(options){
  neutralMode=options?.includeNeutral!==false;
  groups.clear();hover=null;projected=[];
  for(const p of locs){if(!monitoredPhase(p,options))continue;p.wp=markerPosition(p);if(!groups.has(p.groupId))groups.set(p.groupId,{...p,id:p.groupId,wp:new T.Vector3(),members:[],label:p.groupLabel||String(p.label||p.groupId).replace(/\s*·\s*(L[123]|N|PE)(?:\s*·\s*полоса\s*\d+)?$/i,'')});const g=groups.get(p.groupId);g.members.push(p);g.wp.add(p.wp)}
  for(const g of groups.values())g.wp.multiplyScalar(1/g.members.length);
 }
 indexMarkers({});
 const resolveGroup=id=>groups.get(id)||groups.get(byId.get(id)?.groupId);
 const selectedGroups=new Set();
 const tip=document.createElement('div');Object.assign(tip.style,{display:'none',position:'absolute',zIndex:'3',maxWidth:'275px',overflowWrap:'anywhere',pointerEvents:'none',font:'600 12px/1.4 system-ui,sans-serif',background:'#17352ff5',border:'1px solid #759e90',borderRadius:'7px',color:'#fff',padding:'6px 9px',boxShadow:'0 2px 6px #19332b26'});container.append(tip);
 const updateTip=()=>{if(!hover||!pointer||dragged){tip.style.display='none';return}const loc=groups.get(hover);if(!loc){tip.style.display='none';return}const refs=[...new Set(loc.members.map(p=>chosen.get(p.id)?.sensorRef).filter(Boolean))];const mounted=new Set(stage?.mountPlacements?.().filter(modelFit).map(p=>p.id)||[]),hasBody=loc.members.every(p=>mounted.has(p.id));tip.textContent=(loc.columnLabel?loc.columnLabel+' · ':'')+(loc.label||loc.id)+' · '+loc.members.length+' '+(loc.members.length===1?'позиция':'поз.')+(refs.length?' · '+refs.join(', '):'')+(selectedGroups.has(loc.id)?(loc.members.some(p=>chosen.get(p.id)?.status==='unresolved')?' · Условное место · Не подобрано':loc.scenarioOnly?(loc.members.some(m=>m.variantKind==='adjacent-joint-tap')?' · Дополнительно ГШ–РШ'+(hasBody?'':' · Условное место'):' · Вариант подключения · Условное место'):loc.members.some(p=>connection.sites.has(p.id))?' · Условное место':hasBody?' · Предварительная посадка на шине':loc.members.some(p=>p.mount?.strapReview==='collision-with-copper')?' · Условное место · Проверить крепление датчика':' · Условное место · Место установки уточнить'):'');tip.style.display='block';tip.style.left=CLAMP(pointer.x+13,5,Math.max(5,w-tip.offsetWidth-6))+'px';tip.style.top=CLAMP(pointer.y+15,4,Math.max(4,h-tip.offsetHeight-6))+'px'};
 let chooser=null;
 function closeChooser(){if(!chooser)return;chooser.remove();chooser=null}
 function chooseHere(x,y){
  const hits=projected.map(m=>({m,d:Math.hypot(m.x-x,m.y-y)})).filter(a=>a.d<=8.5).sort((a,b)=>a.d-b.d||a.m.z-b.m.z);if(!hits.length)return;const best=hits[0].d;
  // One marker selects all conductors at one physical location. Overlapping groups are distinct.
  const ambiguous=hits.filter(a=>a.d<=best+(best<.8?.55:1.55));
  if(ambiguous.length===1){onPick(hits[0].m.p.id);return}
  closeChooser();chooser=document.createElement('div');chooser.setAttribute('role','group');chooser.setAttribute('aria-label','Выберите точку контроля');Object.assign(chooser.style,{position:'absolute',zIndex:'5',padding:'8px',width:'min(300px,85%)',maxHeight:'170px',overflowY:'auto',font:'12px/1.35 system-ui',color:'#17392f',background:'#fff',border:'1px solid #9db8b1',boxShadow:'0 4px 16px #23433238',borderRadius:'8px'});
  const header=document.createElement('div');header.textContent='В проекции несколько мест';header.style.cssText='font-weight:700;margin-bottom:5px';chooser.append(header);
  for(const a of ambiguous){const b=document.createElement('button');b.type='button';b.textContent=(selectedGroups.has(a.m.p.id)?'✓ ':'')+(a.m.p.label||a.m.p.id);b.style.cssText='display:block;width:100%;text-align:left;padding:5px 7px;border:0;border-top:1px solid #e3ebe9;background:white;color:#1c4d42;font:inherit;cursor:pointer';b.onclick=()=>{closeChooser();onPick(a.m.p.id)};chooser.append(b)}
  container.append(chooser);chooser.style.left=CLAMP(x+7,2,Math.max(2,w-chooser.offsetWidth-4))+'px';chooser.style.top=CLAMP(y+8,2,Math.max(2,h-chooser.offsetHeight-4))+'px';chooser.addEventListener('keydown',e=>{if(e.key==='Escape')closeChooser()});chooser.querySelector('button').focus({preventScroll:true})
 }
 const obs=new ResizeObserver(()=>resize());obs.observe(container);
 function invalidate(){if(!dead&&!raf)raf=requestAnimationFrame(draw)}
 function resize(){if(dead)return;const nw=Math.max(1,container.clientWidth),nh=Math.max(1,container.clientHeight),nd=Math.min(window.devicePixelRatio||1,2);if(nw===w&&nh===h&&nd===dpr)return;
  w=nw;h=nh;dpr=nd;camera.aspect=w/h;camera.updateProjectionMatrix();renderer?.setPixelRatio(dpr);renderer?.setSize(w,h,false);overlay.width=Math.round(w*dpr);overlay.height=Math.round(h*dpr);if(swCanvas){swCanvas.width=overlay.width;swCanvas.height=overlay.height}if(w>2&&h>2&&detail&&!dragged)frameDetail();else if(w>2&&h>2&&(initial||autoFit)){aim(view);initial=false}invalidate()}
 function aim(v,keep=false){
  autoFit=true;view=v;const dir=v==='front'?new T.Vector3(0,0,1):new T.Vector3(.29,.28,1).normalize();if(!keep)controls.target.copy(worldTarget);
  camera.position.copy(controls.target).addScaledVector(dir,20000);camera.up.set(0,1,0);camera.lookAt(controls.target);camera.updateMatrixWorld(true);
  const inverse=camera.quaternion.clone().invert(),tanV=Math.tan(camera.fov*Math.PI/360),tanH=tanV*(w/h);let dist=1;
  const bounds=connection.limits;
  for(const [x,y,z]of bits){const local=new T.Vector3(x*displayW*.5,(y>0?bounds.top:bounds.bottom)-controls.target.y,z>0?-controls.target.z:-bounds.rear-controls.target.z).applyQuaternion(inverse);dist=Math.max(dist,Math.abs(local.x)*1.09/tanH+local.z,Math.abs(local.y)*1.19/tanV+local.z)}
  camera.position.copy(controls.target).addScaledVector(dir,dist);camera.updateMatrixWorld();controls.update();invalidate()
 }
 function fit(){leaveDetail();aim('iso')}
 stage=makeStage(scene,geometry,invalidate,()=>dead,!renderer);stage.setMode(mode);let sensorVisibility=true,softwareBodyCount=0;
 let lastSceneKey='';
 function draw(){
  raf=0;if(dead||!oc)return;camera.updateMatrixWorld();const key=camera.matrixWorld.elements.join('/')+'/'+mode+'/'+w+'/'+h+'/'+stage.revision();
  if(renderer)renderer.render(scene,camera);else if(swContext&&lastSceneKey!==key){swContext.setTransform(dpr,0,0,dpr,0,0);drawSoftware(swContext,w,h,camera,soft,mode);if(mode!=='closed'&&sensorVisibility)drawSoftwareBands(swContext,w,h,camera,stage.displayBands());softwareBodyCount=drawSoftwareSensors(swContext,w,h,camera,stage.sensorBodies(),mode,sensorVisibility,soft)||0}lastSceneKey=key;
  oc.setTransform(dpr,0,0,dpr,0,0);oc.clearRect(0,0,w,h);projected=[];
  const blocked=[];
  for(const corners of outerBounds){
   let x=w,y=h,X=0,Y=0;
   for(const c of corners){
    p0.copy(c).project(camera);if(p0.z< -1||p0.z>1)continue;
    const u=(p0.x+1)*w/2,v=(1-p0.y)*h/2;
    x=Math.min(x,u);y=Math.min(y,v);X=Math.max(X,u);Y=Math.max(Y,v);
   }
   if(X>x&&Y>y&&X-x<w*.65&&Y-y<h*.8)blocked.push({x,y,w:X-x,h:Y-y});
  }
  if(!detail&&mode!=='bus')for(const cabinet of currentPreview.cabinetPlacements){p0.set(cabinet.x+cabinet.width/2,cabinet.y+cabinet.height+85,-cabinet.z).project(camera);if(p0.z< -1||p0.z>1||Math.abs(p0.x)>1||Math.abs(p0.y)>1)continue;let sx=(p0.x+1)*w/2,sy=(1-p0.y)*h/2;const txt='Шкаф ТМ · '+(cabinet.ref||'вариант');oc.font='600 11px system-ui';oc.textAlign='center';oc.textBaseline='middle';const tw=oc.measureText(txt).width;sx=CLAMP(sx,tw/2+7,Math.max(tw/2+7,w-tw/2-7));sy=CLAMP(sy,11,Math.max(11,h-11));oc.fillStyle='#ffffffdf';oc.fillRect(sx-tw/2-5,sy-9,tw+10,18);oc.fillStyle='#244e43';oc.fillText(txt,sx,sy);blocked.push({x:sx-tw/2-5,y:sy-9,w:tw+10,h:18})}
  previewNote.hidden=!previewNote.textContent||(mode==='closed'&&!connection.busways.length);
  if(mode==='closed'){hover=null;articleLabels=[];updateTip();return}
  for(const p of groups.values()){if(detail&&!detail.groups.has(p.id))continue;if(p.scenarioOnly&&!selectedGroups.has(p.id))continue;if(!detail&&filtered&&!filtered.has(p.id))continue;p0.copy(p.wp).project(camera);if(p0.z>1||p0.z<-1)continue;const x=(p0.x+1)*w*.5,y=(1-p0.y)*h*.5;if(x<-8||x>w+8||y<-8||y>h+8)continue;projected.push({x,y,z:p0.z,p})}
  projected.sort((a,b)=>Number(selectedGroups.has(a.p.id))-Number(selectedGroups.has(b.p.id))||b.z-a.z);
  const installed=new Set(stage?.mountPlacements?.().filter(modelFit).map(p=>p.id)||[]);for(const m of projected){const active=selectedGroups.has(m.p.id),over=m.p.id===hover,problem=m.p.members.some(p=>chosen.get(p.id)?.status==='unresolved'),sketch=m.p.scenarioOnly,conditional=active&&!m.p.members.every(p=>installed.has(p.id));
    // Leave the actual bodies and straps uncovered in the detailed view.
    if(detail&&active){
     for(const member of m.p.members){
      p0.copy(member.wp).project(camera);
      const s=Math.max(4,17*h/(Math.max(1,camera.position.distanceTo(member.wp))*2*Math.tan(camera.fov*Math.PI/360)));
      blocked.push({x:(p0.x+1)*w/2-s,y:(1-p0.y)*h/2-s,w:s*2,h:s*2});
     }
     continue;
    }
    if(active||over){for(const member of m.p.members){p0.copy(member.wp).project(camera);if(p0.z>1||p0.z<-1)continue;const sx=(p0.x+1)*w/2,sy=(1-p0.y)*h/2;if(Math.hypot(sx-m.x,sy-m.y)<5)continue;oc.beginPath();oc.arc(sx,sy,active?2.8:2.1,0,Math.PI*2);oc.fillStyle=active?selectedMarkerColor:'#7da99c';oc.fill();oc.strokeStyle='#fff';oc.lineWidth=.85;oc.stroke();if(active&&!installed.has(member.id))conditionalRing(oc,sx,sy,4.35)}}
    const r=over?7:active?5.8:4.1;oc.beginPath();if(sketch){oc.moveTo(m.x,m.y-r-1);oc.lineTo(m.x+r+1,m.y);oc.lineTo(m.x,m.y+r+1);oc.lineTo(m.x-r-1,m.y);oc.closePath()}else oc.arc(m.x,m.y,r,0,Math.PI*2);
    oc.fillStyle=active?selectedMarkerColor:(sketch?'#f2e5cf':'#f4fcf8');oc.strokeStyle=active?'#fff':(sketch?'#966b32':'#43796e');oc.lineWidth=active?1.5:1.15;oc.fill();oc.stroke();
    if(active&&(problem||conditional))conditionalRing(oc,m.x,m.y,r+2.25);
    if(active&&!sketch){oc.font='600 8px system-ui';oc.textAlign='center';oc.textBaseline='middle';oc.fillStyle='#fff';oc.fillText(String(m.p.members.length),m.x,m.y+.35)}
    if(over){oc.beginPath();oc.arc(m.x,m.y,r+2.7,0,Math.PI*2);oc.strokeStyle='#204e40';oc.lineWidth=1.5;oc.stroke()}
  }
  oc.font='600 11px "Segoe UI",sans-serif';
  const targets=projected.map(({p,x,y})=>{
   const active=selectedGroups.has(p.id);
   const refs=active?[...new Set(p.members.map(m=>chosen.get(m.id)?.sensorRef).filter(Boolean))]:[];
   return {id:p.id,x,y,kind:p.category,lateral:detail?.type==='busway',ref:refs.join(' / '),focus:p.id===hover||!hover&&p.id===connectionFocus,conditional:!p.members.every(m=>installed.has(m.id))};
  });
  if(!previewNote.hidden)blocked.push({x:6,y:h-previewNote.offsetHeight-13,w:previewNote.offsetWidth+10,h:previewNote.offsetHeight+12});
  articleLabels=labelLayout(targets,w,h,t=>oc.measureText(t).width,blocked);
  drawCallouts(oc,articleLabels);updateTip()
 }
 function nearest(x,y){let hit=null,ds=Infinity;for(const m of projected){const score=(m.x-x)**2+(m.y-y)**2;if(score<ds||score===ds&&m.z<hit.z){hit=m;ds=score}}return ds<=72?hit?.p.id:null}
 function local(e){const rect=base.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top}}
 function pointerdown(e){closeChooser();if(e.button!==0){dragged=true;return}const p=local(e);down={...p,id:e.pointerId};dragged=false}
 function pointermove(e){const pt=local(e);pointer=pt;if(down&&Math.hypot(pt.x-down.x,pt.y-down.y)>4)dragged=true;const next=dragged||mode==='closed'?null:nearest(pt.x,pt.y);if(next!==hover){hover=next;invalidate()}else if(next)updateTip();base.style.cursor=dragged?'grabbing':next?'pointer':'grab'}
 function pointerup(e){const pt=local(e),ok=down&&down.id===e.pointerId&&e.button===0&&!dragged&&Math.hypot(pt.x-down.x,pt.y-down.y)<=4;down=null;dragged=false;if(ok&&mode!=='closed')chooseHere(pt.x,pt.y)}
 function leave(){hover=null;pointer=null;invalidate()}
 function cancel(){down=null;dragged=false;leave()}
 const events=[['pointerdown',pointerdown],['pointermove',pointermove],['pointerup',pointerup],['pointerleave',leave],['pointercancel',cancel]];
 events.forEach(([event,f])=>base.addEventListener(event,f));controls.addEventListener('change',invalidate);const manual=()=>{autoFit=false};controls.addEventListener('start',manual);resize();if(w<=2||h<=2)fit();invalidate();
 function update(ids,points=[],receivers=[],cabinetPlan=null,options={}){
  const sig=JSON.stringify([...new Set(points.map(p=>(p.groupId||p.id)+'/'+p.sensorRef))].sort());
  const changed=connectionSignature!==sig;
  if(changed){
   const oldBounds=connection.limits;
   connection=makeConnectionPreview(geometry,points);
   connectionSignature=sig;
   const {top,bottom,rear}=connection.limits;
   if(top!==oldBounds.top||bottom!==oldBounds.bottom||rear!==oldBounds.rear){
    worldTarget.y=(top+bottom)/2;worldTarget.z=-rear/2;if(autoFit)aim(view);
   }
   overviewNote=connection.variants.length?'Условно · вариант шинопровода '+connection.variants.join(', ')+'. В проекте ввод кабельный.':
    connection.busways.length?'Условно · шинопровод и присоединения':connection.sites.size?'Условно · присоединения к автоматам':'';
   previewNote.title='Монтажная иллюстрация. Детали присоединения в спецификацию не добавляются.';
  }
  if(changed||neutralMode!==(options.includeNeutral!==false)){closeChooser();indexMarkers(options)}
  const nextPlanKey=JSON.stringify(cabinetPlan||null);if(nextPlanKey!==planKey){planKey=nextPlanKey;const oldDisplayW=displayW;currentPreview=thermalCabinetPreview(cabinetPlan,W,H);container.dataset.thermoCabinets=String(currentPreview.cabinetPlacements.length);displayW=currentPreview.displayWidth||W;worldTarget.x=displayW/2;stage?.setCabinetPreview(currentPreview);if(swContext)for(const id of new Set(currentPreview.solids.map(b=>b.a03View).filter(Boolean)))a03FaceImage(id,()=>{lastSceneKey='';invalidate()});if(displayW!==oldDisplayW&&(!detail||!points.length))aim(view);}

  selected=new Set();selectedGroups.clear();for(const id of ids||[]){const g=resolveGroup(id);if(g){selectedGroups.add(g.id);for(const p of g.members)selected.add(p.id)}}
  chosen=new Map((points||[]).map(p=>[p.id||p.locationId,p]));
  const joined=Array.from(chosen,([id,p])=>({...p,...byId.get(id),sensorRef:p.sensorRef,status:p.status})).filter(p=>selected.has(p.id)&&(!p.scenarioOnly||p.variantKind==='adjacent-joint-tap'||connection.sites.has(p.id)));
  actors=joined;recipients=receivers||[];
  if(changed&&detail){
   const point=actors.find(a=>a.groupId===detail.groupId);
   detail=connectionDetail(geometry,connection,point);
   if(!detail){connectionFocus='';aim('iso')}
  }
  refreshView(changed||nextPlanKey!==lastCabinetKey);lastCabinetKey=nextPlanKey;
 }
 let lastCabinetKey='';
 function refreshView(rebuild=true){
  if(rebuild){
   const shown=detail?{...connection,detail,solids:detail.solids}:connection;
   stage.setConnectionPreview(shown);
   outerBounds=shown.solids.filter(b=>['busway-cut','busway-riser','entry-flange'].includes(b.role)).map(b=>bits.map(([i,j,k])=>new T.Vector3(b.x+b.w*i/2,b.y+b.h*j/2,-b.z+b.dep*k/2)));
   if(swContext)soft=detail?swShapes({solids:[detail.breaker,...detail.solids]}):[...baseSoft,...swShapes({solids:currentPreview.solids.concat(connection.solids)})];
   previewNote.textContent=detail?.note||overviewNote;
  }
  stage.placeActors(detail?actors.filter(p=>detail.groups.has(p.groupId)):actors,detail?[]:recipients);invalidate();
 }
 function leaveDetail(){connectionFocus='';if(!detail)return;detail=null;refreshView()}
 function frameDetail(){
  const group=groups.get(detail.groupId);if(!group)return;
  const pose=detailCamera(detail,group,camera);controls.target.copy(pose.target);camera.position.copy(pose.position);controls.update();
 }
 function setMode(m){closeChooser();const wasDetail=!!detail;leaveDetail();if(wasDetail&&m!=='iso'&&m!=='front')aim(view);if(m==='front'||m==='iso'){mode='inside';aim(m)}else if(['closed','inside','bus'].includes(m)){mode=m;if(m==='inside'&&view!=='front')aim('iso')}stage?.setMode(mode);hover=null;if(mode==='closed'){projected=[];oc?.setTransform(dpr,0,0,dpr,0,0);oc?.clearRect(0,0,w,h);updateTip()}invalidate()}
 function focus(id){
  const p=resolveGroup(id);if(!p)return false;
  const rep=byId.get(id)||p.members.find(q=>q.mount?.verifiedGeometry)||p.members[0];
  const next=selectedGroups.has(p.id)?connectionDetail(geometry,connection,rep):null;
  if(!next)leaveDetail();
  connectionFocus=p.id;autoFit=false;hover=null;closeChooser();
  if(next){
   detail=next;mode='inside';stage.setMode(mode);refreshView();frameDetail();invalidate();return true;
  }
  let dir=camera.position.clone().sub(controls.target).normalize();
  if(rep?.mount?.verifiedGeometry&&rep.mount.normal&&!(sensorVisibility&&view==='front')){const v=rep.mount.normal,n=new T.Vector3(v[0],v[1],-v[2]).normalize();if(dir.dot(n)<.27){const lateral=Math.abs(n.x)>.8?new T.Vector3(0,.18,.27):new T.Vector3(.26,.17,0);dir=n.clone().add(lateral).normalize()}}mode=mode==='closed'?'inside':mode;stage?.setMode(mode);controls.target.copy(p.wp);camera.position.copy(p.wp).addScaledVector(dir,p.category==='busduct'?850:connection.sites.has(rep?.id)?Math.min(740,Math.max(390,p.members.length*146)):Math.min(950,Math.max(650,H*.36)));controls.update();invalidate();return true}
 function focusCabinet(){const c=currentPreview.cabinetPlacements[0];if(!c)return false;leaveDetail();autoFit=false;const dir=camera.position.clone().sub(controls.target).normalize(),distance=Math.max(700,c.height*2.35,c.width*2.1);controls.target.set(c.x+c.width/2,c.y+c.height/2,-c.depth/2);camera.position.copy(controls.target).addScaledVector(dir,distance);controls.update();invalidate();return true}
 const ready=Promise.allSettled(stage?[stage.ready,stage.sensorReady]:[]);
 function highlight(id){
  const next=resolveGroup(id);
  if(detail&&detail.groupId!==next?.id){leaveDetail();aim('iso')}
  connectionFocus=next?.id||'';invalidate();
 }
 return {update,setMode,fit,focus,focusCabinet,highlight,ready,setSensorVisibility(enabled){sensorVisibility=Boolean(enabled);stage.setSensorVisibility(sensorVisibility);invalidate()},setVisibleIds(ids=null){filtered=ids==null?null:new Set([...ids].map(id=>resolveGroup(id)?.id).filter(Boolean));invalidate()},getStats(){return {backend:renderer?'WebGL2':'Canvas 3D',points:locs.length,groups:groups.size,visibleMarkers:projected.length,articleLabels:articleLabels.map(v=>v.ref),selected:selected.size,selectedGroups:selectedGroups.size,mode,softwareBodyCount,...stage?.stats()}},getMountPlacements(){return stage?.mountPlacements()||[]},getMarkerScreen(id){const gid=resolveGroup(id)?.id;const q=projected.find(v=>v.p.id===gid);return q?{x:q.x,y:q.y}:null},dispose(){if(dead)return;dead=true;closeChooser();cancelAnimationFrame(raf);obs.disconnect();events.forEach(([event,f])=>base.removeEventListener(event,f));controls.removeEventListener('start',manual);controls.dispose();stage?.dispose();renderer?.dispose();overlay.remove();swCanvas?.remove();base.remove();tip.remove();previewNote.remove()}}
}

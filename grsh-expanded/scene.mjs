import {modularAuxGeometry} from './smart-modular.mjs';
import {withDoorMeters} from './smart-pm-drawing.mjs';
import {opposedPreview} from './opposed-preview.mjs';
import {plastrons} from './plastrons.mjs';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {buildCabinetView} from './core.mjs';
import {CAD_AXES} from './coordinates.mjs';
import {FAMILIES} from './catalog.mjs';
const cadCache=new Map();
const DETAIL_TIMEOUT=16000;
function cad(model){
 if(cadCache.has(model))return cadCache.get(model);
 const controller=new AbortController();
 let timer;
 const deadline=new Promise((_,reject)=>{
  timer=setTimeout(()=>{controller.abort();reject(Error('CAD timeout: '+model));},DETAIL_TIMEOUT);
 });
 const asset=fetch('./models/'+model+'.json.gz',{signal:controller.signal}).then(async r=>{
  if(!r.ok)throw Error('Не удалось загрузить CAD '+model);
  const bytes=new Uint8Array(await r.arrayBuffer());
  // Some servers already decode the asset via Content-Encoding.
  const body=bytes[0]===31&&bytes[1]===139?new Response(bytes).body.pipeThrough(new DecompressionStream('gzip')):bytes;
  return new Response(body).json();
 });
 const pending=Promise.race([asset,deadline]).then(data=>{
  const group=new THREE.Group(),center=data.min.map((v,i)=>(v+data.max[i])/2),matrix=new THREE.Matrix4().set(...CAD_AXES[model]);for(const part of data.meshes){if(!part.position.length||!part.index.length)continue;const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(part.position,3));if(part.normal?.length)geo.setAttribute('normal',new THREE.Float32BufferAttribute(part.normal,3));geo.setIndex(part.index);geo.translate(-center[0],-center[1],-center[2]);geo.applyMatrix4(matrix);if(!part.normal?.length)geo.computeVertexNormals();const molded=model.startsWith('CCB')&&!/(BZ|BLUE|GREEN|RED|ORANGE|YELLOW|WHITE)/i.test(part.name||''),color=molded?new THREE.Color(0x343b40):part.color?.length===3?new THREE.Color(...part.color):new THREE.Color(0x747d80),mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,metalness:.08,roughness:.52}));mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.shared=true;group.add(mesh)}if(!group.children.length)throw Error('Пустая модель '+model);
  return group;
 }).catch(error=>{
  if(cadCache.get(model)===pending)cadCache.delete(model);
  throw error;
 }).finally(()=>clearTimeout(timer));
 cadCache.set(model,pending);
 return pending;
}
function labelTexture(text){const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');x.fillStyle='#e7eceb';x.fillRect(0,0,512,128);x.fillStyle='#193842';x.font='500 35px Segoe UI';x.fillText(text,20,58);x.fillStyle='#008d78';x.fillRect(20,88,105,7);return new THREE.CanvasTexture(c);}
function brandTexture(){const c=document.createElement('canvas');c.width=512;c.height=150;const x=c.getContext('2d');x.fillStyle='#303638';x.fillRect(0,0,512,150);x.fillStyle='#fff';x.font='600 47px Segoe UI';x.fillText('Systeme',28,66);x.font='600 42px Segoe UI';x.fillText('Electric',28,119);x.fillStyle='#12a88d';x.fillRect(350,23,125,10);return new THREE.CanvasTexture(c);}
export function createScene(container,p,onSelect,mode='inside',showLabels=false,showPlastrons=false,previewOptions={}){
 const originalGeometry=withDoorMeters(p,buildCabinetView(p)),opposed=previewOptions.opposed?opposedPreview(p,originalGeometry,previewOptions.aisle):null,g=opposed?{...originalGeometry,solids:opposed.solids}:originalGeometry,scene=new THREE.Scene();scene.background=new THREE.Color('#e8eef2');const canvas=document.createElement('canvas'),parameters={antialias:true,preserveDrawingBuffer:true};const context=canvas.getContext('webgl2',parameters);if(!context||context.isContextLost())throw Error('WebGL 2');const renderer=new THREE.WebGLRenderer({...parameters,canvas,context});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;container.append(renderer.domElement);
 const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();const env=pmrem.fromScene(room,.04);scene.environment=env.texture;room.dispose();pmrem.dispose();
 scene.add(new THREE.HemisphereLight(0xe9f4ff,0x9aa9a6,1.5));const sun=new THREE.DirectionalLight(0xfff7ec,3.1);sun.position.set(-3000,7000,-5000);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-10000;sun.shadow.camera.right=10000;sun.shadow.camera.top=6000;sun.shadow.camera.bottom=-6000;sun.shadow.camera.far=25000;sun.shadow.bias=-.0001;sun.shadow.normalBias=2;scene.add(sun);const fill=new THREE.DirectionalLight(0xddeeff,1.1);fill.position.set(5000,3000,4000);scene.add(fill);
 const camera=new THREE.PerspectiveCamera(35,1,10,100000);camera.position.set(g.width*.75,3400,Math.max(4500,g.width*1.1));const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(g.width/2,1000,-300);controls.enableDamping=true;controls.dampingFactor=.1;controls.maxPolarAngle=Math.PI*.49;controls.minDistance=350;controls.maxDistance=40000;controls.update();
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(90000,90000),new THREE.MeshStandardMaterial({color:0xe3e9eb,roughness:.96}));ground.rotation.x=-Math.PI/2;ground.position.y=-3;ground.receiveShadow=true;scene.add(ground);
 const rootModel=new THREE.Group();scene.add(rootModel);
 const group1=new THREE.Group(),group2=new THREE.Group();rootModel.add(group1,group2);
 if(opposed){group1.position.x=opposed.offset1;group2.rotation.y=Math.PI;group2.position.set(opposed.offset2+g.width,0,opposed.gap);}
 const groupFor=b=>opposed?(b.previewSection===2||b.x>=opposed.cut?group2:group1):rootModel;
 const materials={frame:new THREE.MeshStandardMaterial({color:0xa8b5ba,metalness:.65,roughness:.38}),plinth:new THREE.MeshStandardMaterial({color:0x383e42,metalness:.35,roughness:.5}),roof:new THREE.MeshStandardMaterial({color:0xc8cdcb,metalness:.28,roughness:.55}),vent:new THREE.MeshStandardMaterial({color:0x343a3d,metalness:.45,roughness:.52}),door:new THREE.MeshStandardMaterial({color:0xc5c7c4,metalness:.12,roughness:.38}),back:new THREE.MeshStandardMaterial({color:0xdde3df,metalness:.18,roughness:.45}),cable:new THREE.MeshStandardMaterial({color:0x303438,roughness:.86}),plate:new THREE.MeshStandardMaterial({color:0xaebbbf,metalness:.75,roughness:.4}),copper:new THREE.MeshStandardMaterial({color:0xc48650,metalness:.92,roughness:.28}),device:new THREE.MeshStandardMaterial({color:0xa7adae,metalness:.08,roughness:.55}),deviceMolded:new THREE.MeshStandardMaterial({color:0x4b5357,metalness:.1,roughness:.52}),deviceBlack:new THREE.MeshStandardMaterial({color:0x20282c,metalness:.05,roughness:.5}),deviceBlue:new THREE.MeshStandardMaterial({color:0x183b58,metalness:.08,roughness:.42}),upstream:new THREE.MeshStandardMaterial({color:0x8f9799,roughness:.55})};
 const dimensions=document.createElement('div');dimensions.className='scene-dimensions';dimensions.textContent=`Ширина ${g.width} · высота 2300 (2200 + цоколь 100) · глубина ${g.depth===1000?'600 + 400 = 1000':g.depth} мм | Фасад: секция 1 слева`;container.append(dimensions);const loading=document.createElement('div');loading.className='loading';loading.setAttribute('role','status');container.append(loading);let alive=true;const details=[];const pick=[];const doors=[];const labels=[];const plastronObjects=[];
 if(mode==='closed'||mode==='cutaway'){for(const range of opposed?opposed.groups:[{min:0,max:g.width,section:1}])for(const x of [range.min,range.max]){const panel=new THREE.Mesh(new THREE.BoxGeometry(3,2200,g.depth),materials.door);panel.position.set(x,1200,-g.depth/2);panel.castShadow=true;panel.receiveShadow=true;(opposed?(range.section===1?group1:group2):rootModel).add(panel)}}

 if(mode!=='bus')for(const b of plastrons(g)){
 const model=groupFor(b);
  const shape=new THREE.Shape();shape.moveTo(-b.w/2,-b.h/2);shape.lineTo(b.w/2,-b.h/2);shape.lineTo(b.w/2,b.h/2);shape.lineTo(-b.w/2,b.h/2);shape.closePath();
  for(const hole of b.holes){const h=new THREE.Path(),l=hole.x-hole.w/2,r=hole.x+hole.w/2,bottom=hole.y-hole.h/2,top=hole.y+hole.h/2;h.moveTo(l,bottom);h.lineTo(l,top);h.lineTo(r,top);h.lineTo(r,bottom);h.closePath();shape.holes.push(h)}
  const geo=new THREE.ExtrudeGeometry(shape,{depth:b.dep,bevelEnabled:false}),panel=new THREE.Mesh(geo,materials.door);panel.position.set(b.x,b.y,-b.z);panel.castShadow=true;panel.receiveShadow=true;panel.userData.id=b.id;panel.visible=showPlastrons;plastronObjects.push(panel);model.add(panel);pick.push(panel);
  const edge=new THREE.LineSegments(new THREE.EdgesGeometry(geo),new THREE.LineBasicMaterial({color:0x697b81}));edge.position.copy(panel.position);edge.visible=showPlastrons;plastronObjects.push(edge);model.add(edge);
 }
 Object.assign(materials,{avrDisplay:materials.deviceBlack,avrSwitch:materials.deviceBlack,avrControl:materials.deviceMolded,avrRail:materials.plate,avrRed:new THREE.MeshStandardMaterial({color:0xc33d36}),avrGreen:new THREE.MeshStandardMaterial({color:0x159861})});
 const modularCase=new THREE.MeshStandardMaterial({color:0xe3e6e1,roughness:.65});
 const auxTrim={dk:materials.avrGreen,sk:new THREE.MeshStandardMaterial({color:0xb55c27}),mx:materials.deviceBlue};
 const auxLabels=new Map();
 function auxMark(text){
  if(!auxLabels.has(text)){
   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=98;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#192e36';ctx.font='700 76px Segoe UI';
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,80,49,148);
   auxLabels.set(text,new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true}));
  }
  return auxLabels.get(text);
 }
 materials.dinRail=materials.frame;
 materials.pmBody=materials.deviceMolded;
 materials.pmBezel=materials.deviceBlack;
 materials.pmScreen=new THREE.MeshStandardMaterial({color:0xb8d5ca,metalness:.1,roughness:.5});
 materials.pmLed=new THREE.MeshStandardMaterial({color:0x0d9986,roughness:.5});
 materials.pmButton=materials.device;
 materials.ifm=materials.deviceBlack;
 for(const b of g.solids){const model=groupFor(b);if(mode==='bus'&&!['copper','frame','roof'].includes(b.category))continue;if(mode==='inside'&&(['door','back'].includes(b.category)||b.doorMounted))continue;
 const cable=b.category==='cable',radius=Math.min(b.w,b.h,b.dep)/2;
 let geo;
 if(b.bend){
  const outline=new THREE.Shape([...b.bend.outside,...b.bend.inside.slice().reverse()].map(([x,z])=>new THREE.Vector2(x,z)));
  geo=new THREE.ExtrudeGeometry(outline,{depth:b.h,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,-b.h/2,0);
 }else if(cable)geo=new THREE.CylinderGeometry(radius,radius,Math.max(b.w,b.h,b.dep),12);
 else if(['device','upstream'].includes(b.category))geo=new RoundedBoxGeometry(b.w,b.h,b.dep,2,Math.min(4,b.w/20));
 else geo=new THREE.BoxGeometry(b.w,b.h,b.dep);
 const mesh=new THREE.Mesh(geo,materials[b.category]||materials.frame);mesh.position.set(b.x,b.y,-b.z);if(cable){if(b.dep>Math.max(b.w,b.h))mesh.rotation.x=Math.PI/2;else if(b.w>b.h)mesh.rotation.z=Math.PI/2;}mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.id=b.motorTarget||b.id;model.add(mesh);pick.push(mesh);
 if(b.category==='door'){

  if(mode==='cutaway'&&b.part==='main'&&!b.individual){const shape=new THREE.Shape();shape.moveTo(-b.w/2,-b.h/2);shape.lineTo(b.w/2,-b.h/2);shape.lineTo(b.w/2,b.h/2);shape.lineTo(-b.w/2,b.h/2);shape.closePath();const hole=new THREE.Path(),left=-b.w*.33,right=b.w*.33,bottom=-b.h*.44,top=b.h*.44;hole.moveTo(left,bottom);for(let i=1;i<=32;i++)hole.lineTo(left+12*Math.sin(i*Math.PI/4),bottom+(top-bottom)*i/32);hole.lineTo(right,top);for(let i=31;i>=0;i--)hole.lineTo(right+12*Math.sin(i*Math.PI/4),bottom+(top-bottom)*i/32);hole.closePath();shape.holes.push(hole);mesh.geometry.dispose();mesh.geometry=new THREE.ExtrudeGeometry(shape,{depth:3,bevelEnabled:false});}
  const hinge=new THREE.Group();hinge.position.set(b.x-b.w/2,b.y,-b.z);model.add(hinge);hinge.add(mesh);mesh.position.set(b.w/2,0,0);
  mesh.material=materials.door.clone();mesh.material.transparent=false;mesh.material.opacity=1;mesh.material.depthWrite=true;
  if(b.individual&&b.deviceId){const base=new THREE.Mesh(new THREE.BoxGeometry(48,48,9),materials.deviceBlack);base.position.set(b.w/2,0,8);hinge.add(base);const grip=new THREE.Mesh(new THREE.BoxGeometry(12,38,16),materials.plinth);grip.position.set(b.w/2,0,19);hinge.add(grip);}
  hinge.userData.meterDoorY=b.y;mesh.userData.hinge=hinge;hinge.userData.open=false;hinge.userData.columnId=b.id;hinge.userData.main=b.part==='main';doors.push(hinge);
  const edge=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),new THREE.LineBasicMaterial({color:0x697b81}));edge.position.copy(mesh.position);hinge.add(edge);
 const h=new THREE.Mesh(new THREE.BoxGeometry(12,Math.min(105,b.h*.55),20),materials.plinth);h.position.set(b.w-25,0,12);h.userData.hinge=hinge;hinge.add(h);pick.push(h);
 }
 if(b.category==='avrControl'&&!b.motorMount){
  if(b.avrRow!==0)mesh.material=modularCase;
  const strip=new THREE.Mesh(new THREE.BoxGeometry(b.w-3,6,2),materials.avrGreen);
  strip.position.set(0,27,b.dep/2+1);mesh.add(strip);
  const window=new THREE.Mesh(new THREE.BoxGeometry(b.w*.68,25,3),b.avrRow===0?materials.pmScreen:materials.deviceBlack);
  window.position.set(0,-2,b.dep/2+1.5);mesh.add(window);
 }
 if(b.category==='avrRail'&&b.avrRow===1&&mode==='inside'){
  const caption='АВР · '+(g.avrPanel?.label||p.survey?.avrType||'SystemePLC');
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(460,49),new THREE.MeshBasicMaterial({map:labelTexture(caption),side:THREE.DoubleSide}));
  plaque.position.set(b.x,b.y-75,-225);plaque.visible=showLabels;labels.push(plaque);model.add(plaque);
 }
 if(b.category==='roof'){
 
  const topY=b.y+7,frontZ=8;
  for(let x=b.x-b.w/2+28;x<b.x+b.w/2-20;x+=52){const slat=new THREE.Mesh(new THREE.BoxGeometry(7,8,Math.max(30,b.dep-34)),materials.vent);slat.position.set(x,topY,-b.z);model.add(slat)}
  for(let z=35;z<b.dep-20;z+=72){const cross=new THREE.Mesh(new THREE.BoxGeometry(Math.max(30,b.w-28),8,6),materials.vent);cross.position.set(b.x,topY,-z);model.add(cross)}
  const fascia=new THREE.Mesh(new THREE.BoxGeometry(b.w,72,18),materials.vent);fascia.position.set(b.x,2258,frontZ);model.add(fascia);
  for(let x=b.x-b.w/2+24;x<b.x+b.w/2-22;x+=42){const tooth=new THREE.Mesh(new THREE.BoxGeometry(31,4,5),materials.roof);tooth.position.set(x,2258,frontZ+12);tooth.rotation.z=(Math.round(x/42)%2?1:-1)*.55;model.add(tooth)}
  if(b.part==='main'){const badge=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(220,b.w*.36),56),new THREE.MeshBasicMaterial({map:brandTexture(),side:THREE.DoubleSide}));badge.position.set(b.x+b.w*.28,2254,frontZ+12);model.add(badge)}
 }

 if(b.category==='copper'){if(b.routeType==='main'&&b.w>300){const tape=new THREE.Mesh(new THREE.BoxGeometry(12,b.h+1,b.dep+1),new THREE.MeshStandardMaterial({color:{L1:0xd5bc38,L2:0x4fa561,L3:0xbc5548,N:0x5a9dc7}[b.phase],roughness:.6}));tape.position.set(b.x-b.w/2+60,b.y,-b.z);model.add(tape)}}
 if(b.category==='device'){
  const device=p.devices.find(d=>d.id===b.id);if(!device)continue;if(FAMILIES[device.frame]?.family==='CCB')mesh.material=materials.deviceMolded;
  const edge=new THREE.LineSegments(new THREE.EdgesGeometry(geo,20),new THREE.LineBasicMaterial({color:0x101719}));edge.position.copy(mesh.position);model.add(edge);
  const holder=new THREE.Group();holder.position.copy(mesh.position);holder.userData.id=b.id;model.add(holder);
  const d=device,labelHeight=b.modular?14:42;
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(b.w,250),labelHeight),
   new THREE.MeshBasicMaterial({map:labelTexture(d.name+' · '+d.rating+'A'),side:THREE.DoubleSide}));
  plaque.position.set(b.x,b.y+b.h/2+labelHeight,5);plaque.visible=showLabels;labels.push(plaque);model.add(plaque);
  if(b.modular){
   mesh.material=modularCase;
   for(const a of modularAuxGeometry(b)){
    // Child meshes follow their breaker if the column is moved/rotated.
    const x=a.x-b.x,z=b.z-a.z,front=z+a.dep/2;
    const shell=new THREE.Mesh(new RoundedBoxGeometry(a.w,a.h,a.dep,1,.6),modularCase);
    shell.position.set(x,0,z);shell.castShadow=true;shell.receiveShadow=true;
    shell.userData.id=b.id;shell.userData.ref=a.ref;holder.add(shell);pick.push(shell);
    const trim=new THREE.Mesh(new THREE.BoxGeometry(a.w-.6,1.8,.6),auxTrim[a.kind]);
    trim.position.set(x,21,front+.3);holder.add(trim);
    const tag=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(a.w-.8,11),5),auxMark(a.short));
    tag.position.set(x,15.7,front+.4);holder.add(tag);
    const lever=new THREE.Mesh(new THREE.BoxGeometry(a.w-1.6,6,4.5),materials.deviceBlack);
    lever.position.set(x,-11.5,front+2.25);holder.add(lever);
    for(const [ox,oy] of a.kind==='mx'?[[-3.85,-30.6],[3.85,-30.6]]:[[0,27.05],[0,-27.05]]){
     const screw=new THREE.Mesh(new THREE.CylinderGeometry(2.5,2.5,1.6,12),materials.plinth);
     screw.rotation.x=Math.PI/2;screw.position.set(x+ox,oy,front+.8);holder.add(screw);
    }
   }
   const step=b.w/b.poles,atFront=b.dep/2;
   const trim=new THREE.Mesh(new THREE.BoxGeometry(b.w,2.5,1.5),materials.avrGreen);
   trim.position.set(0,b.h*.25,atFront+.75);holder.add(trim);
   for(let i=0;i<b.poles;i++){
    const x=(i-(b.poles-1)/2)*step;
    for(const y of [-b.h*.37,b.h*.37]){
     const screw=new THREE.Mesh(new THREE.CylinderGeometry(step*.17,step*.17,2,12),materials.plinth);
     screw.rotation.x=Math.PI/2;screw.position.set(x,y,atFront+1);holder.add(screw);
    }
    const lever=new THREE.Mesh(new THREE.BoxGeometry(step*.55,9,5),materials.deviceBlack);
    lever.position.set(x,-b.h*.09,atFront+2.5);holder.add(lever);
   }
   continue;
  }
  const bezel=new THREE.Mesh(new RoundedBoxGeometry(b.w*.58,b.h*.6,12,2,3),materials.deviceBlack);bezel.position.z=b.dep/2+7;holder.add(bezel);
  const panel=new THREE.Mesh(new RoundedBoxGeometry(b.w*.49,b.h*.5,8,2,3),materials.device);panel.position.z=b.dep/2+14;holder.add(panel);
  const display=new THREE.Mesh(new THREE.BoxGeometry(b.w*.23,b.h*.17,4),new THREE.MeshStandardMaterial({color:0xbad2cd,roughness:.3}));display.position.set(-b.w*.11,b.h*.11,b.dep/2+21);holder.add(display);
  const handle=new THREE.Mesh(new THREE.BoxGeometry(b.w*.105,b.h*.28,15),materials.deviceBlue);handle.position.set(b.w*.14,-b.h*.035,b.dep/2+24);holder.add(handle);
  for(const [i,col]of [0x159861,0xc33d36].entries()){const btn=new THREE.Mesh(new THREE.CylinderGeometry(Math.max(5,b.w*.029),Math.max(5,b.w*.029),6,18),new THREE.MeshStandardMaterial({color:col}));btn.rotation.x=Math.PI/2;btn.position.set(-b.w*.14+i*b.w*.14,-b.h*.16,b.dep/2+22);holder.add(btn)}
  const family=FAMILIES[d.frame],eligible=['ACB','CCB'].includes(family?.family)||Boolean(family?.model&&d.poles===3);
  const styledCCB=family?.family==='CCB';
  if(eligible)details.push(async()=>{const source=await cad(family.family==='ACB'?'ACB1':styledCCB?'CCB250':family.model);if(!alive)return;const detailed=source.clone(true);detailed.position.copy(mesh.position);if(family.family==='ACB'&&(d.frame!=='ACB1'||d.poles!==3))detailed.scale.set(b.w/288,b.h/322,b.dep/334.6878425990718);if(styledCCB&&!(d.frame==='CCB250'&&d.poles===3)){const horizontal=d.orientation==='horizontal';detailed.scale.set((horizontal?b.h:b.w)/105,(horizontal?b.w:b.h)/161,b.dep/124.85);}if(d.orientation==='horizontal'&&family.family!=='ACB')detailed.rotation.z=(d.role==='incoming'?-1:1)*Math.PI/2;detailed.traverse(o=>{if(o.isMesh){o.userData.id=d.id;o.userData.shared=true;pick.push(o)}});model.add(detailed);mesh.visible=false;edge.visible=false;holder.visible=false;requestPaint();});
 }
 
 }for(const model of [rootModel,group1,group2])for(const obj of [...model.children]){const record=g.solids.find(b=>b.doorMounted&&b.id===obj.userData.id&&b.x===obj.position.x&&b.y===obj.position.y);if(record){const hinge=doors.find(h=>h.userData.columnId===record.id&&h.userData.main&&(record.doorY==null||record.doorY===h.userData.meterDoorY));if(hinge){model.updateMatrixWorld(true);hinge.attach(obj);obj.userData.hinge=hinge;}}}
 // Keep the overview interactive even on a slow network. Retry only failed devices.
 const total=details.length;
 let running=false,loaded=0;
 function offerDetails(text,caption){
  if(!alive)return;
  loading.textContent=text+' ';
  const button=document.createElement('button');
  button.type='button';button.textContent=caption;button.className='scene-load-details';
  button.style.cssText='pointer-events:auto;font:inherit;font-weight:600;padding:5px 9px;margin-left:4px';
  button.onclick=loadDetails;loading.append(button);
 }
 async function loadDetails(){
  if(!alive||running||!details.length)return;
  running=true;
  const batch=details.splice(0);
  loading.textContent='Габаритный вид · загрузка деталей…';
  let done=0;
  await Promise.all(batch.map(async task=>{
   try{await task();loaded++;}catch{details.push(task);}
   done++;
   if(alive&&done<batch.length)loading.textContent='Загрузка деталей · '+done+' из '+batch.length;
  }));
  running=false;
  if(!alive)return;
  if(details.length)offerDetails('Габаритно показано: '+details.length+' из '+total+'.','Повторить загрузку');
  else loading.textContent='Детальные модели: '+loaded+' из '+total;
 }
 // Start exactly once, on the frame after the first actual overview paint.
 // Even a wide assembly or cached CAD must not block that initial preview.
 let startDetails=total>0,detailFrame=null;
 if(!total)loading.remove();
 else loading.textContent='Габаритный вид · подготовка деталей…';


 if(opposed){
  const drawPath=(points,size,material)=>{for(let i=1;i<points.length;i++){const a=new THREE.Vector3(...points[i-1]),b=new THREE.Vector3(...points[i]),delta=b.clone().sub(a),length=delta.length();if(length<.01)continue;const mesh=new THREE.Mesh(new THREE.BoxGeometry(size,size,length),material);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),delta.normalize());mesh.castShadow=true;rootModel.add(mesh);}};
  for(const lead of opposed.leads)drawPath(lead.path,18,materials.copper);
  const ductMaterial=new THREE.MeshStandardMaterial({color:0xa1b1bc,metalness:.55,roughness:.4});drawPath(opposed.path,180,ductMaterial);
  for(const point of [opposed.path[0],opposed.path.at(-1)]){
   const flange=new THREE.Mesh(new THREE.BoxGeometry(340,18,300),materials.plate);flange.position.set(point[0],2305,point[2]);rootModel.add(flange);
   const collar=new THREE.Mesh(new THREE.BoxGeometry(215,90,215),materials.vent);collar.position.set(point[0],2500,point[2]);rootModel.add(collar);
  }
  const zone=opposed.receivingZone,pos=opposed.transform(2,zone.x,zone.y,zone.z);
  const outline=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(zone.w,zone.h,zone.dep)),new THREE.LineBasicMaterial({color:0x008b85}));outline.position.set(...pos);rootModel.add(outline);
  for(const [caption,position] of [['Секция 1',[opposed.span/2,180,-g.depth-120]],['Секция 2',[opposed.span/2,180,opposed.gap+g.depth+120]],['Подключение · 4М',[pos[0],2400,pos[2]]]]){
   const label=new THREE.Sprite(new THREE.SpriteMaterial({map:labelTexture(caption),depthTest:false}));label.position.set(...position);label.scale.set(720,180,1);rootModel.add(label);
  }
  dimensions.textContent='Секции напротив · проход '+opposed.gap+' мм · шинопровод от секционника · верхняя зона подключения 4М';
 }
 let fitOnFirstFrame=true;
 function fitProject(){
  const u=camera.position.clone().sub(controls.target).normalize();
  const h=((opposed?.bounds.height||g.height||2300)/2)+55,w=((opposed?.bounds.width||g.width)/2)+40,d=((opposed?.bounds.depth||g.depth)/2)+40;
  const vertical=Math.tan(camera.fov*Math.PI/360),horizontal=vertical*camera.aspect;
  const right=new THREE.Vector3().crossVectors(camera.up,u).normalize(),top=new THREE.Vector3().crossVectors(u,right);
  let distance=0;
  for(const x of [-w,w])for(const y of [-h,h])for(const z of [-d,d]){
   const corner=new THREE.Vector3(x,y,z);
   distance=Math.max(distance,corner.dot(u)+Math.max(Math.abs(corner.dot(right))/horizontal,Math.abs(corner.dot(top))/vertical)*1.13);
  }
  if(!Number.isFinite(distance)||distance<350)return;
  controls.target.set(opposed?opposed.span/2:g.width/2,h-55,opposed?opposed.gap/2:-g.depth/2);
  controls.maxDistance=Math.max(40000,distance*3);camera.far=Math.max(100000,distance*5);
  camera.position.copy(controls.target).addScaledVector(u,distance);camera.updateProjectionMatrix();controls.update();
 }
 const setView=type=>{
  camera.up.set(0,1,0);
  if(opposed){
   const cx=opposed.span/2,cz=opposed.gap/2,extent=Math.max(opposed.span,opposed.bounds.depth,4000);
   controls.target.set(cx,1100,cz);
   if(type==='top'){camera.up.set(0,0,-1);camera.position.set(cx,extent*1.7,cz);}
   else if(type==='front'){camera.position.set(cx,1450,cz);controls.target.set(cx,1200,-g.depth/2);}
   else camera.position.set(cx+extent*.95,extent*.95,cz+extent*.95);
  }else{
   if(type==='top'){camera.up.set(0,0,-1);camera.position.set(g.width/2,Math.max(g.width*1.5,5000),-300);}
   if(type==='front')camera.position.set(g.width/2,1100,Math.max(g.width*1.6,4500));
   if(type==='iso')camera.position.set(g.width*.9,3300,Math.max(g.width,4200));
   controls.target.set(g.width/2,1100,-300);
  }
  controls.update();if(!(opposed&&type==='front'))fitProject();
 };
 if(opposed)setView('iso');
 controls.mouseButtons.MIDDLE=THREE.MOUSE.PAN;
 const ray=new THREE.Raycaster(),pt=new THREE.Vector2();
 let down=null;
 renderer.domElement.addEventListener('pointerdown',e=>{
  if(e.button===1)e.preventDefault();
  down=e.button===0?[e.clientX,e.clientY]:null;
 });
 renderer.domElement.addEventListener('pointerup',e=>{if(e.button!==0||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;const r=renderer.domElement.getBoundingClientRect();pt.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pt,camera);const hits=ray.intersectObjects(pick,false).filter(h=>h.object.visible);if(hits.length){const h=hits[0].object.userData.hinge;if(h){h.userData.open=!h.userData.open;h.rotation.y=h.userData.open?-Math.PI*.62:0;requestPaint();}else onSelect(hits[0].object.userData.id)}});
 let frame=null;
 function requestPaint(){if(alive&&frame===null)frame=requestAnimationFrame(paint);}
 function paint(){
  frame=null;if(!alive)return;
  controls.update();renderer.render(scene,camera);
  if(startDetails){
   startDetails=false;
   detailFrame=requestAnimationFrame(()=>{detailFrame=null;if(alive)void loadDetails();});
  }
 }
 controls.addEventListener('change',requestPaint);
 const resize=()=>{const w=container.clientWidth,h=container.clientHeight||600;if(w<1||h<1)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();if(fitOnFirstFrame){fitOnFirstFrame=false;fitProject();}requestPaint();};const observer=new ResizeObserver(resize);observer.observe(container);resize();
 return {setPlastrons(visible){plastronObjects.forEach(o=>o.visible=visible);requestPaint()},setLabels(visible){labels.forEach(label=>label.visible=visible);requestPaint()},toggleDoors(){const open=doors.some(h=>!h.userData.open);doors.forEach(h=>{h.userData.open=open;h.rotation.y=open?-Math.PI*.62:0});requestPaint()},view(type){setView(type);requestPaint()},png(){if(frame!==null){cancelAnimationFrame(frame);paint();}return renderer.domElement.toDataURL('image/png')},dispose(){alive=false;if(detailFrame!==null)cancelAnimationFrame(detailFrame);if(frame!==null)cancelAnimationFrame(frame);controls.removeEventListener('change',requestPaint);observer.disconnect();controls.dispose();scene.traverse(o=>{if(o.isMesh&&!o.userData.shared){o.geometry?.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{m.map?.dispose();m.dispose()})}});env.dispose();renderer.dispose();container.replaceChildren()}};
}

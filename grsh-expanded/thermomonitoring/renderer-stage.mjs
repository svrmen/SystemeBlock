import {compressedJson} from '../compressed-json.mjs';
import {a03FaceImage} from './cabinet-a03-image.mjs';
import * as T from 'three';
import {busBoxes,placeSensorOnBus} from './renderer-mount.mjs';
import {placePreviewSensor} from './preview-mount.mjs';
export const COLORS={frame:'#738692',plinth:'#334751',roof:'#9badb4',vent:'#3c515d',door:'#bac8cd',back:'#d2dde0',plate:'#a0b2b9',copper:'#ca8955',cable:'#38494f',device:'#394e59',dinRail:'#acbdc5',ifm:'#3a525c',upstream:'#566973',avrDisplay:'#73938c',avrSwitch:'#374755',avrRail:'#93a9b5',avrControl:'#425764',avrRed:'#c55756',avrGreen:'#48a782',pmScreen:'#a9cabb',pmButton:'#4d6370',pmLed:'#29816c',deviceBlue:'#446d89',deviceBlack:'#37464d',deviceMolded:'#4f5c64',modular:'#d6e0e0',L1:'#d1a738',L2:'#489266',L3:'#af5351',N:'#5687ad'};
const AXES={ACB1:[0,1,0,0,0,0,1,0,1,0,0,0,0,0,0,1],CCB250:[-1,0,0,0,0,0,1,0,0,1,0,0,0,0,0,1],CCB630:[0,-1,0,0,1,0,0,0,0,0,1,0,0,0,0,1]};
// The same local family models as main scene; non-exact frames are visual equivalents scaled to source envelopes.
export function visualFamilyModel(frame){if(AXES[frame])return frame;if(/^ACB/.test(frame||''))return 'ACB1';if(/^CCB(?:400|630)$/.test(frame||''))return 'CCB630';if(/^CCB/.test(frame||''))return 'CCB250';return null}
export const classify=b=>b.thermoLayer||(b.category==='door'||b.doorMounted?'door':b.category==='back'?'back':b.category==='copper'||b.category==='cable'?'conductors':['frame','roof','plinth'].includes(b.category)?'frame':'inside');
export function visible(group,mode){return mode==='closed'?group!=='back':mode==='bus'?group==='conductors'||group==='frame':group!=='door'&&group!=='back'}
export function solidColor(b){return b.thermoCabinet&&b.color?b.color:COLORS[b.modular||b.frame==='S9FN'?'modular':b.category]||'#7b909a'}
export function makeStage(scene,geometry,invalidate,isDead,software=false){
 const alloc={geos:new Set(),mats:new Set()},cache=new Map(),layers=Object.fromEntries(['inside','door','back','conductors','frame'].map(k=>{const g=new T.Group();scene.add(g);return [k,g]}));
 const mat=(color,metalness=.13)=>{const k=color+':'+metalness;if(!cache.has(k)){const m=new T.MeshStandardMaterial({color,metalness,roughness:.57});cache.set(k,m);alloc.mats.add(m)}return cache.get(k)};
 const unit=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(.5,.5,1,10);alloc.geos.add(unit);alloc.geos.add(cyl);
 const batches=new Map(),models=new Map(),modelBatches=new Map(),temp=new T.Object3D();
 function batch(layer,color,metal,g,x,y,z,w,h,d,rx=0,rz=0){
  const k=[layer,color,metal,g.uuid].join(':');if(!batches.has(k))batches.set(k,{g,m:mat(color,metal),items:[],layer});
  temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.set(rx,0,rz);temp.updateMatrix();batches.get(k).items.push(temp.matrix.clone())
 }
 function meshInstances(layer,g,m,matrices){
  if(!matrices.length)return null;
  const obj=new T.InstancedMesh(g,m,matrices.length);matrices.forEach((v,i)=>obj.setMatrixAt(i,v));obj.instanceMatrix.needsUpdate=true;obj.computeBoundingSphere();layer.add(obj);return obj
 }
 const sensorLayer=new T.Group(),xrayLayer=new T.Group();scene.add(sensorLayer,xrayLayer);
 const cabinetRoot=new T.Group(),cabinetLayers=Object.fromEntries(['inside','door','frame'].map(k=>{const layer=new T.Group();cabinetRoot.add(layer);return [k,layer]}));scene.add(cabinetRoot);let cabinetPreview={solids:[],cabinetPlacements:[]};
 let activeMode='inside',sensorVisibility=true,revision=0,bodies=[];
 const xrayMaterial=new T.MeshBasicMaterial({color:0x079a68,transparent:true,opacity:.83,depthTest:true,depthWrite:false,depthFunc:T.GreaterDepth,side:T.FrontSide});alloc.mats.add(xrayMaterial);
 function updateVisibility(){sensorLayer.visible=activeMode!=='closed';xrayLayer.visible=sensorVisibility&&activeMode!=='closed';for(const [k,l] of Object.entries(cabinetLayers))l.visible=activeMode==='closed'?k!=='inside':activeMode==='bus'?k==='frame':k!=='door'}
 const a03Textures=new Map();
 function materialForFace(b){
  if(!b.a03View)return mat(solidColor(b),.12);
  if(!a03Textures.has(b.a03View)){
   const tex=new T.Texture();tex.colorSpace=T.SRGBColorSpace;a03Textures.set(b.a03View,tex);
   const img=a03FaceImage(b.a03View,()=>{if(!isDead()){tex.image=img;tex.needsUpdate=true;revision++;invalidate()}});
   if(img.complete&&img.naturalWidth){tex.image=img;tex.needsUpdate=true}
  }
  const key='source:'+b.a03View;
  if(!cache.has(key)){const m=new T.MeshBasicMaterial({map:a03Textures.get(b.a03View),color:0xffffff});cache.set(key,m);alloc.mats.add(m)}
  const edge=mat(solidColor(b),.12);
  return [edge,edge,edge,edge,cache.get(key),edge];
 }
 function setCabinetPreview(preview){cabinetPreview=preview||{solids:[],cabinetPlacements:[]};for(const l of Object.values(cabinetLayers))l.clear();
  if(!software)for(const b of cabinetPreview.solids){const l=cabinetLayers[b.thermoLayer];if(!l)continue;const round=b.shape==='cylinder-front',m=new T.Mesh(round?cyl:unit,materialForFace(b));m.position.set(b.x,b.y,-b.z);if(round){m.rotation.x=Math.PI/2;m.scale.set(b.w,b.dep,b.h)}else m.scale.set(b.w,b.h,b.dep);m.userData.thermoCabinet=true;l.add(m)}
  updateVisibility();revision++;invalidate();
 }
 // Unverified connections remain in a separate display layer.
 let preview={sites:new Map(),solids:[],variants:[]},previewActors=[],displayBands=[];
 const rounds=new Map(),connectionLayer=new T.Group();scene.add(connectionLayer);
 const detailLayer=new T.Group(),partsByModel=new Map();
 scene.add(detailLayer);
 function showBreaker(){
  detailLayer.clear();
  const b=preview.detail?.breaker;
  cabinetRoot.visible=!b;grid.visible=ground.visible=!b;
  for(const [k,g] of Object.entries(layers))g.visible=!b&&visible(k,activeMode);
  if(!b||software)return;
  // Reuse the exact family model and transformation already used in the board.
  const name=visualFamilyModel(b.frame),asset=partsByModel.get(name);
  const i=models.get(name)?.findIndex(o=>o.b===b);
  if(asset&&i>=0){
   for(const [geo,material] of asset.parts){
    const mesh=new T.Mesh(geo,material);mesh.applyMatrix4(asset.matrices[i]);detailLayer.add(mesh);
   }
  }else{
   const mesh=new T.Mesh(unit,mat(solidColor(b)));mesh.position.set(b.x,b.y,-b.z);mesh.scale.set(b.w,b.h,b.dep??b.d);detailLayer.add(mesh);
  }
 }
 function setConnectionPreview(next){
  for(const a of previewActors){a.removeFromParent();a.dispose()}
  preview=next;previewActors=[];revision++;showBreaker();
  ground.position.y=next.limits.bottom-7;grid.position.y=next.limits.bottom-5;
  if(software)return;
  const pools=new Map();
  for(const b of preview.solids){
   const {w,h,dep}=b,axis=b.round?.axis,seg=b.round?.segments;
   if(seg&&!rounds.has(seg)){const g=new T.CylinderGeometry(.5,.5,1,seg);rounds.set(seg,g);alloc.geos.add(g)}
   const g=seg?rounds.get(seg):unit,tag=[g.uuid,b.color,b.outer].join('/');
   if(!pools.has(tag))pools.set(tag,{g,outer:b.outer,color:b.color,matrices:[]});
   temp.position.set(b.x,b.y,-b.z);
   temp.rotation.set(axis===2?Math.PI/2:0,0,axis===0?Math.PI/2:0);
   if(axis===0)temp.scale.set(h,w,dep);
   else if(axis===2)temp.scale.set(w,dep,h);
   else temp.scale.set(w,h,dep);
   temp.updateMatrix();pools.get(tag).matrices.push(temp.matrix.clone());
  }
  for(const {g,outer,color,matrices} of pools.values())previewActors.push(meshInstances(outer?connectionLayer:sensorLayer,g,mat(color,.27),matrices));
 }
 const placeholders=new Map();
 for(const b of geometry.solids||[]){
  if(b.category==='cable'&&b.terminalBound)continue;
  const [w,h,d,x,y,z]=[b.w,b.h,b.dep??b.d,b.x,b.y,-b.z].map(Number);if(![w,h,d,x,y,z].every(Number.isFinite)||w<=0||h<=0||d<=0)continue;
  const layer=classify(b),color=solidColor(b),name=visualFamilyModel(b.frame),metal=b.category==='copper'?.32:b.category==='frame'||b.category==='plate'?.25:.12;
  if(b.category==='device'&&name){
    if(!models.has(name)){models.set(name,[]);const group=new T.Group();placeholders.set(name,group);layers[layer].add(group)}
    models.get(name).push({b,w,h,d,x,y,z});
    const g=placeholders.get(name),m=new T.Mesh(unit,mat(color));m.scale.set(w,h,d);m.position.set(x,y,z);g.add(m);
    const face=new T.Mesh(unit,mat('#647780'));face.scale.set(w*.72,h*.45,4);face.position.set(x,y+h*.06,z+d/2+2);g.add(face);
    const lever=new T.Mesh(unit,mat('#283940'));lever.scale.set(w*.20,h*.17,6);lever.position.set(x,y-h*.09,z+d/2+6);g.add(lever);
  }else if(b.bend?.outside?.length&&b.bend?.inside?.length){
   const outline=new T.Shape([...b.bend.outside,...b.bend.inside.slice().reverse()].map(([a,c])=>new T.Vector2(a,c)));
   const g=new T.ExtrudeGeometry(outline,{depth:h,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,-h/2,0);alloc.geos.add(g);const mesh=new T.Mesh(g,mat(color,metal));mesh.position.set(x,y,z);layers[layer].add(mesh)
  }else if(b.category==='cable'){
    const diameter=Math.min(w,h,d),len=Math.max(w,h,d);batch(layer,color,metal,cyl,x,y,z,diameter,len,diameter,d===len?Math.PI/2:0,w===len?Math.PI/2:0);
  }else{
    batch(layer,color,metal,unit,x,y,z,w,h,d);
    if(b.modular||b.frame==='S9FN'){batch(layer,'#2d5160',.05,unit,x,y-h*.03,z+d/2+2,w*.81,h*.17,4);batch(layer,'#37987d',.02,unit,x,y+h*.22,z+d/2+1,w*.92,2,2)}
  }
  if(b.category==='copper'&&b.routeType==='main'&&w>220&&COLORS[b.phase])batch(layer,COLORS[b.phase],.03,unit,x-w/2+32,y,z,12,h+2,d+2)
 }
 for(const v of batches.values())meshInstances(layers[v.layer],v.g,v.m,v.items);
 const sky=new T.HemisphereLight(0xfbfdfd,0xc0c9c8,2.1);scene.add(sky);
 const key=new T.DirectionalLight(0xfff1de,2.35);key.position.set(-3400,7500,5300);scene.add(key);
 const rim=new T.DirectionalLight(0xd0e7f2,1.3);rim.position.set(3800,2900,-2800);scene.add(rim);
 const W=geometry.width||6000,D=geometry.depth||600;
 const ground=new T.Mesh(new T.PlaneGeometry(W*4,W*4),mat('#e6eceb',.02));alloc.geos.add(ground.geometry);ground.rotation.x=-Math.PI/2;ground.position.set(W/2,-7,-D/2);scene.add(ground);
 const grid=new T.GridHelper(Math.max(12000,W*2),Math.ceil(Math.max(12000,W*2)/250),0xb6c4c6,0xc9d2d3);
 grid.position.set(W/2,-5,-D/2);grid.material.transparent=true;grid.material.opacity=.6;scene.add(grid);alloc.mats.add(grid.material);alloc.geos.add(grid.geometry);
 // CAD sources are the same local family models as in the main configurator; every mesh is reused across devices.
 async function loadModel(name){
  const response=await fetch(new URL('../models/'+name+'.json.gz',import.meta.url));if(!response.ok)throw Error('CAD '+name);
  const data=await compressedJson(response);if(isDead())return;
  const center=data.min.map((v,i)=>(v+data.max[i])/2),matrix=new T.Matrix4().set(...AXES[name]),parts=[],bounds=new T.Box3();
  for(const p of data.meshes||[]){
   if(!p.position?.length||!p.index?.length)continue;
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.position,3));if(p.normal?.length===p.position.length)g.setAttribute('normal',new T.Float32BufferAttribute(p.normal,3));g.setIndex(p.index);g.translate(-center[0],-center[1],-center[2]);g.applyMatrix4(matrix);if(!g.attributes.normal)g.computeVertexNormals();g.computeBoundingBox();bounds.union(g.boundingBox);alloc.geos.add(g);
   let color=name.startsWith('CCB')&&!/(BZ|BLUE|GREEN|RED|ORANGE|YELLOW|WHITE)/i.test(p.name||'')?'#37454b':p.color?.length>=3?'#'+new T.Color(...p.color.slice(0,3)).getHexString():'#74858b';parts.push([g,mat(color,.10)])
  }
  if(!parts.length)return;
  const size=bounds.getSize(new T.Vector3()),mid=bounds.getCenter(new T.Vector3());if(![size.x,size.y,size.z].every(v=>v>0))return;
  const matrices=models.get(name).map(({b,x,y,z,w,h,d})=>{
   const horizontal=b.orientation==='horizontal'&&!/^ACB/.test(b.frame||'');const sx=(horizontal?h:w)/size.x,sy=(horizontal?w:h)/size.y,sz=d/size.z;
   temp.rotation.set(0,0,horizontal?(b.role==='incoming'?-1:1)*Math.PI/2:0);temp.scale.set(sx,sy,sz);const off=mid.clone().multiply(temp.scale).applyQuaternion(temp.quaternion);temp.position.set(x,y,z).sub(off);temp.updateMatrix();return temp.matrix.clone()
  });const modelLayer=layers.inside;for(const [g,m]of parts)meshInstances(modelLayer,g,m,matrices);
  partsByModel.set(name,{parts,matrices});
  if(preview.detail&&visualFamilyModel(preview.detail.breaker.frame)===name)showBreaker();
  placeholders.get(name).visible=false;modelBatches.set(name,matrices.length);invalidate()
 }
 const ready=software?Promise.resolve([]):Promise.allSettled([...models.keys()].map(loadModel));
 let liveActors=[],placements=[];const sensorCache=new Map(),assets=new Map(),copperBoxes=busBoxes(geometry.solids);
 async function loadSensors(){const r=await fetch(new URL('./sensors.json',import.meta.url));if(!r.ok)return;const [db,orientation]=await Promise.all([r.json(),fetch(new URL('./sensor-orientation.json',import.meta.url)).then(r=>r.ok?r.json():{}).catch(()=>({}))]);if(isDead())return;
  for(const [ref,data]of Object.entries(db)){if(!Array.isArray(data.meshes)||!data.min?.length)continue;const group=new T.Group();const c=data.min.map((v,i)=>(v+data.max[i])/2);
    for(const p of data.meshes){if(!p.position?.length||!p.index?.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.position,3));g.setIndex(p.index);g.translate(-c[0],-c[1],-c[2]);g.computeVertexNormals();alloc.geos.add(g);
      const color=p.color?.length>=3?'#'+new T.Color(...p.color.slice(0,3)).getHexString():'#37a889';group.add(new T.Mesh(g,mat(color,.12)))}
    if(group.children.length){sensorCache.set(ref,group);assets.set(ref,{...data,orientation:orientation[ref]})}
  }
  placeActors(lastPoints,lastReceivers);invalidate()
 }
 let lastPoints=[],lastReceivers=[];
 const sensorReady=loadSensors().catch(()=>{});
 function placeActors(points,receivers){
  lastPoints=points||[];lastReceivers=receivers||[];for(const a of liveActors){a.parent?.remove(a);if(a.isInstancedMesh)a.dispose()}liveActors=[];placements=[];bodies=[];revision++;
  const pointGroups=new Map(),strapMatrices=[],seen=new Set();for(const p of lastPoints){if(!p.sensorRef||(p.scenarioOnly&&p.variantKind!=='adjacent-joint-tap'&&!preview.sites.has(p.id))||![p.x,p.y,p.z].every(Number.isFinite)||seen.has(p.physicalId||p.id))continue;seen.add(p.physicalId||p.id);
    // Never let an illustration replace a confirmed native landing or enable an order line.
    const asset=assets.get(p.sensorRef);if(!asset&&p.mount?.verifiedGeometry){placements.push({id:p.id,ref:p.sensorRef,status:'asset-loading-or-missing',geometryVerified:true});continue}
    const placed=placePreviewSensor(p,asset,preview.sites.get(p.id))||placeSensorOnBus(p,asset,copperBoxes);placements.push(placed.info);if(!placed.matrix||!sensorCache.has(p.sensorRef))continue;
    if(!pointGroups.has(p.sensorRef))pointGroups.set(p.sensorRef,[]);pointGroups.get(p.sensorRef).push(placed.matrix);strapMatrices.push(...placed.strap);bodies.push({id:p.id,ref:p.sensorRef,matrix:placed.matrix,info:placed.info,parts:sensorCache.get(p.sensorRef).children})
  }
  for(const [k,ms] of pointGroups){for(const part of sensorCache.get(k).children){
   if(!software){liveActors.push(meshInstances(sensorLayer,part.geometry,part.material,ms));const highlight=meshInstances(xrayLayer,part.geometry,xrayMaterial,ms);highlight.renderOrder=99;liveActors.push(highlight)}
  }}
     displayBands=strapMatrices;
   if(strapMatrices.length&&!software)liveActors.push(meshInstances(sensorLayer,unit,mat('#beb5aa',.45),strapMatrices));
  // Placement of receivers is not inferred from a column index; only place one if coordinates are explicitly calculated upstream.
  for(const r of lastReceivers){if(![r.x,r.y,r.z].every(Number.isFinite))continue;const model=sensorCache.get(r.ref);if(!model)continue;const a=model.clone();a.position.set(r.x,r.y,-r.z);layers.inside.add(a);liveActors.push(a)}
 }
 return {ready,sensorReady,placeActors,setCabinetPreview,setConnectionPreview,displayBands:()=>displayBands,setMode(mode){activeMode=mode;for(const [k,g] of Object.entries(layers))g.visible=!preview.detail&&visible(k,mode);updateVisibility()},setSensorVisibility(enabled){sensorVisibility=!!enabled;updateVisibility();revision++;invalidate()},sensorBodies:()=>bodies,revision:()=>revision,mountPlacements:()=>placements.map(p=>({...p})),stats:()=>({detail:preview.detail?.groupId||null,thermalCabinetCount:cabinetPreview.cabinetPlacements.length,thermalCabinetParts:cabinetPreview.solids.filter(b=>b.thermoPart).length,thermalCabinetVisibleParts:cabinetPreview.solids.filter(b=>b.thermoPart&&(activeMode==='closed'?b.thermoLayer!=='inside':activeMode==='bus'?b.thermoLayer==='frame':b.thermoLayer!=='door')).length,a03Faces:cabinetPreview.solids.filter(b=>b.a03View).map(b=>b.a03View),thermalCabinetMode:activeMode==='closed'?'door':'inside',sensorVisibility,visibleBodyCount:activeMode==='closed'?0:bodies.length,previewBodyCount:placements.filter(p=>p.conditional).length,buswayCount:preview.busways?.length||0,xrayBodyCount:activeMode!=='closed'&&sensorVisibility?bodies.length:0,models:Object.fromEntries(modelBatches),sensors:[...sensorCache.keys()],mountedCandidates:placements.filter(p=>p.status==='candidate-on-native-conductor').length,mountCandidatesBlocked:placements.filter(p=>!p.conditional&&p.status!=='candidate-on-native-conductor').length,strapCount:placements.filter(p=>p.strapSegments>0).length}),dispose(){scene.traverse(o=>{if(o.isInstancedMesh)o.dispose()});for(const t of a03Textures.values())t.dispose();for(const g of alloc.geos)g.dispose();for(const m of alloc.mats)m.dispose();scene.clear()}}
}

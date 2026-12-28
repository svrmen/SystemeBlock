// Indicative fixing at an unconfirmed termination. The solver and the exported
// model never receive these transforms. Keep plant dimensions and status intact.
import * as T from 'three';
import {frameBasis,getMountFrame,toWorld} from './renderer-mount.mjs';
import {strapPath,contactGap} from './strap-profile.mjs';
const vect=a=>new T.Vector3(...a);
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));

// Keep the entire turn, flange and breaker inside the canvas, including on
// narrow screens. For a terminal instead frame all phases close to the strap.
export function detailCamera(detail,group,camera){
 const {lo,hi,type}=detail;
 const span=type==='busway',horizontal=group.side==='left'||group.side==='right';
 const dir=span?new T.Vector3(.93,.26,1):horizontal?new T.Vector3(.19,.62,1):new T.Vector3(.76,.19,1);
 dir.normalize();
 const target=span?toWorld(lo).lerp(toWorld(hi),.5):group.wp.clone();
 const probe=camera.clone();
 probe.position.copy(target).addScaledVector(dir,1000);probe.lookAt(target);
 const inverse=probe.quaternion.clone().invert();
 const tanV=Math.tan(camera.fov*Math.PI/360),tanH=tanV*camera.aspect;
 let dist=span?100:Math.max(260,62/tanV);
 function cover(pt){
  const v=pt.sub(target).applyQuaternion(inverse);
  dist=Math.max(dist,Math.abs(v.x)*1.12/tanH+v.z,Math.abs(v.y)*1.17/tanV+v.z);
 }
 if(span){
  for(const x of [lo[0],hi[0]])for(const y of [lo[1],hi[1]])for(const z of [lo[2],hi[2]])cover(toWorld([x,y,z]));
 }else{
  for(const m of group.members)for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
   cover(m.wp.clone().add(new T.Vector3(x*(horizontal?73:30),y*(horizontal?30:73),z*20)));
  }
 }
 return {target,position:target.clone().addScaledVector(dir,dist)};
}

function roundBand(radius,strap){
 const half=strap.exitHalfWidthMm,slot=strap.slotHeightMm+contactGap;
 const r=radius+.24+strap.thicknessMm/2;
 // Join the slot tangentially on either side, with the return part on the opposite face.
 const start=Math.atan2(radius+slot,half)-Math.acos(clamp(r/Math.hypot(radius+slot,half),0,1));
 const points=[[-half,slot],[half,slot]];
 const steps=18;
 for(let i=0;i<=steps;i++){
  const t=start-(Math.PI+2*start)*i/steps;
  points.push([r*Math.cos(t),r*Math.sin(t)-radius]);
 }
 points.push([-half,slot]);return points;
}
function wrapBand(site,wb,c,strap){
 if(!strap||site.type==='enclosure')return [];
 if(site.type==='bar'&&site.width<=strap.exitHalfWidthMm*2+.6)return [];
 const path=site.type==='cable'?roundBand(site.diameter/2,strap):strapPath(site.width,site.thick,strap);
 const world=([x,y])=>c.clone().addScaledVector(wb.x,x).addScaledVector(wb.n,y);
 const matrices=[];
 for(let i=1;i<path.length;i++){
  const a=world(path[i-1]),b=world(path[i]),len=a.distanceTo(b);
  if(len<.02)continue;
  const u=b.clone().sub(a).normalize(),v=wb.t.clone().cross(u).normalize();
  const mat=new T.Matrix4().makeBasis(u,v,wb.t).scale(new T.Vector3(len+.035,strap.thicknessMm,strap.widthMm));
  matrices.push(mat.setPosition(a.lerp(b,.5)));
 }
 return matrices;
}
export function placePreviewSensor(p,asset,site){
 if(!site?.conditional||!asset||p.mount?.verifiedGeometry)return null;
 if(!((p.sensorRef==='SM01001'&&['bar','cable'].includes(site.type))||(p.sensorRef==='SM01002'&&site.type==='enclosure')))return null;
 const af=getMountFrame(p.sensorRef,asset);if(!af)return null;
 const wb=frameBasis(toWorld(site.normal),toWorld(site.tangent)),lb=frameBasis(vect(af.normal),vect(af.tangent)),c=toWorld(site.center);
 const R=wb.matrix.clone().multiply(lb.matrix.clone().invert());
 const a=vect(af.contactCenter).sub(vect(asset.min).lerp(vect(asset.max),.5));
 const matrix=R.clone().setPosition(c.clone().addScaledVector(wb.n,contactGap).sub(a.clone().applyMatrix4(R)));
 const strap=wrapBand(site,wb,c,af.strap);
 return {matrix,strap,info:{id:p.id,groupId:p.groupId,ref:p.sensorRef,center:c.toArray(),normal:wb.n.toArray(),
  status:'conditional-'+site.type,conditional:true,variant:site.variant===true,mountVerified:false,geometryVerified:false,
  strapStatus:strap.length?'visual-wrap':'not-shown',strapSegments:strap.length,sourceSolidIndices:[]}};
}

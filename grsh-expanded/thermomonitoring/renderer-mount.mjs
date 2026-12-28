import * as T from 'three';
import {strapPath,contactGap} from './strap-profile.mjs';
export const toWorld=v=>new T.Vector3(v[0],v[1],-v[2]);
const v3=v=>new T.Vector3(...v);
const is3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const finiteFrame=m=>m&&is3(m.center)&&is3(m.normal)&&is3(m.tangent);
const z0=contactGap;
export function frameBasis(n,t){
 if(n.lengthSq()<.5||t.lengthSq()<.5)throw Error('Нулевой вектор крепления');
 n=n.clone().normalize();t=t.clone().addScaledVector(n,-t.dot(n));if(t.lengthSq()<1e-8)throw Error('Нормаль и касательная совпадают');t.normalize();
 const x=n.clone().cross(t).normalize();return {x,n,t,matrix:new T.Matrix4().makeBasis(x,n,x.clone().cross(n).normalize())}
}
// Positive local normal points from the thermal-contact plane into the sensor housing.
export const fallbackFrames={SM01001:{contactCenter:[0,4.75,0],normal:[0,-1,0],tangent:[0,0,1],assetVerified:true,source:'STEP SM01001 + РЭ Thermomonitoring v2, стр.2, шаги 5,7,13,14',strap:{widthMm:8,thicknessMm:.2,slotHeightMm:5.2,exitHalfWidthMm:10.646}},
 SM01016:{contactCenter:[0,-8,16.5],normal:[0,1,0],tangent:[0,0,1],assetVerified:true,source:'STEP SM01016 + РЭ A01 стр.10–12; плоскость корпуса, крепление проверить'},
 SM01010:{contactCenter:[0,-.3,10.5],normal:[0,1,0],tangent:[0,0,1],assetVerified:true,source:'STEP SM01010 + РЭ A01 стр.12–13, площадка контакта; крепление проверить'},
 };
export function getMountFrame(ref,data){const f=data.mountFrame;if(f?.assetVerified===true)return f;const o=data.orientation;if(o?.qualification?.startsWith('verifiedNativeAxes')&&is3(o.contactCenter)&&is3(o.outwardAxis)&&is3(o.tangentAxis)){const tape=o.tape;return {contactCenter:o.contactCenter,normal:o.outwardAxis,tangent:o.tangentAxis,assetVerified:true,source:o.source,strap:tape?.type==='metal'?{widthMm:tape.widthMm,thicknessMm:tape.thicknessMm,slotHeightMm:tape.offsetNormalMm,tangentOffsetMm:tape.offsetTangentMm||0,minRecommendedBusSectionMm:tape.minRecommendedBusSectionMm,exitHalfWidthMm:(data.max[0]-data.min[0])/2}:null}}return fallbackFrames[ref]||null;}
export function busBoxes(solids){return (solids||[]).filter(s=>s.category==='copper'&&[s.x,s.y,s.z,s.w,s.h,s.dep??s.d].every(Number.isFinite)).map(s=>{const c=new T.Vector3(s.x,s.y,-s.z),d=new T.Vector3(s.w,s.h,s.dep??s.d).multiplyScalar(.5);return {solidIndex:s.solidIndex,id:s.id,phase:s.phase,box:new T.Box3(c.clone().sub(d),c.clone().add(d))}})}
function overlaps(a,b,tol=.08){return Math.min(a.max.x,b.max.x)-Math.max(a.min.x,b.min.x)>tol&&Math.min(a.max.y,b.max.y)-Math.max(a.min.y,b.min.y)>tol&&Math.min(a.max.z,b.max.z)-Math.max(a.min.z,b.min.z)>tol}
const round=v=>Math.round(v*1e6)/1e6;
const arr=v=>v.toArray().map(round);
function segmentMatrix(a,b,t,width,thickness){const len=a.distanceTo(b),d=b.clone().sub(a).normalize(),side=d.clone().cross(t).normalize();return new T.Matrix4().makeBasis(d,t,side).scale(new T.Vector3(len,width,thickness)).setPosition(a.clone().lerp(b,.5))}
function strapGeometry(mount,basis,center,assetFrame,bodyBounds,boxes){
 const s=assetFrame.strap,w=mount.busWidthMm,d=mount.busThicknessMm;if(!s||!(w>0&&d>0&&s.widthMm>0&&s.thicknessMm>0&&s.slotHeightMm>0))return {strap:[],strapStatus:'not-characterized'};
 if(s.minRecommendedBusSectionMm&&(w<s.minRecommendedBusSectionMm[0]||d<s.minRecommendedBusSectionMm[1]))return {strap:[],strapStatus:'below-recommended-section'};
 if(!Number.isFinite(s.exitHalfWidthMm)||w/2<=s.exitHalfWidthMm+.3)return {strap:[],strapStatus:'insufficient-width'};
 const {x,n,t}=basis;
 // In the cross-section, the tape passes through the CAD opening, then runs to the front corners, around both edges and behind the copper.
 const uv=strapPath(w,d,s);
 const pts=uv.map(([u,v])=>center.clone().addScaledVector(x,u).addScaledVector(n,v).addScaledVector(t,s.tangentOffsetMm||0));
 const matrices=[];for(let i=1;i<pts.length;i++)matrices.push(segmentMatrix(pts[i-1],pts[i],t,s.widthMm,s.thicknessMm));
 const unitbox=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
 for(const m of matrices){const b=unitbox.clone().applyMatrix4(m);if(boxes.some(s=>overlaps(b,s.box,.09)))return {strap:[],strapStatus:'collision-with-copper'};}
 return {strap:matrices,strapStatus:'schematic-strap-no-clasp'};
}
export function placeSensorOnBus(point,asset,boxes=[]){
 const base={id:point.id,groupId:point.groupId||point.id,ref:point.sensorRef,geometryVerified:!!point.mount?.verifiedGeometry,mountVerified:false};
 if(point.sensorRef==='SM01002'||point.sensorRef==='SM01007')return {info:{...base,status:'surface-or-air-site-unverified'},matrix:null,strap:[]};
 if(point.scenarioOnly&&point.variantKind!=='adjacent-joint-tap')return {info:{...base,status:'scenario-only'},matrix:null,strap:[]};
 if(!point.mount?.verifiedGeometry||!finiteFrame(point.mount)||!asset)return {info:{...base,status:'unverified-conductor'},matrix:null,strap:[]};
 const m=point.mount,af=getMountFrame(point.sensorRef,asset);if(!af||!is3(af.contactCenter)||!is3(af.normal)||!is3(af.tangent))return {info:{...base,status:'unverified-contact-axis'},matrix:null,strap:[]};
 try{
  const c=toWorld(m.center),wb=frameBasis(toWorld(m.normal),toWorld(m.tangent)),lb=frameBasis(v3(af.normal),v3(af.tangent));
  const R=wb.matrix.clone().multiply(lb.matrix.clone().invert()),anchor=v3(af.contactCenter).sub(v3(asset.min).lerp(v3(asset.max),.5)),trans=c.clone().addScaledVector(wb.n,z0).sub(anchor.clone().applyMatrix4(R));const matrix=R.clone().setPosition(trans);
  const localBounds=new T.Box3(v3(asset.min).sub(v3(asset.min).lerp(v3(asset.max),.5)),v3(asset.max).sub(v3(asset.min).lerp(v3(asset.max),.5))),bounds=localBounds.clone().applyMatrix4(matrix);
  let minNormal=Infinity;for(let x of [bounds.min.x,bounds.max.x])for(let y of [bounds.min.y,bounds.max.y])for(let z of [bounds.min.z,bounds.max.z])minNormal=Math.min(minNormal,new T.Vector3(x,y,z).sub(c).dot(wb.n));
  const info={...base,center:arr(c),normal:arr(wb.n),tangent:arr(wb.t),contactGapMm:round(z0),bodyMinNormalMm:round(minNormal),normalAlignment:round(v3(af.normal).transformDirection(R).dot(wb.n)),tangentAlignment:round(v3(af.tangent).transformDirection(R).dot(wb.t)),orientationSource:af.source||asset.source,bounds:{min:arr(bounds.min),max:arr(bounds.max)},sourceSolidIndices:point.sourceSolidIndices||(m.sourceSolidIndex!=null?[m.sourceSolidIndex]:[])};
  if(minNormal<-.08)return {matrix:null,strap:[],info:{...info,status:'contact-plane-conflict'}};
  const collides=boxes.filter(s=>overlaps(bounds,s.box));if(collides.length)return {matrix:null,strap:[],info:{...info,status:'collision-with-copper',collisions:collides.map(s=>({solidIndex:s.solidIndex,id:s.id,phase:s.phase}))}};
  const strap=strapGeometry(m,wb,c,af,bounds,boxes);
  return {matrix,strap:strap.strap,info:{...info,status:'candidate-on-native-conductor',strapStatus:strap.strapStatus,strapSegments:strap.strap.length}};
 }catch(e){return {matrix:null,strap:[],info:{...base,status:'invalid-mount-frame',reason:String(e.message||e)}}}
}

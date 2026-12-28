// R9: read-only dynamic thermomonitoring bridge for the live SystemeBlock project.
// No demo data, no network and no manufactured copper. Core remains the only layout/model engine.
// A verifiedGeometry flag is a witnessed unobstructed face of an actual source solid, not installation approval.
import {buildGeometry,buildCabinetView,placements,rearTerminal,columnLabel,columnDemand} from '../core.mjs';
import {columnWidth,mainFrameX} from '../cabinet-routing.mjs';
import {horizontalCcbPad} from '../ccb-connections.mjs';
import {reviewStrap} from './strap-profile.mjs';
const a=v=>Array.isArray(v)?v:[], S=v=>String(v??''), q=v=>Math.round(v*1e6)/1e6, vec=v=>v.map(q);
const finite=v=>Number.isFinite(v), xyz=b=>[b.x,b.y,b.z], dim=b=>[b.w,b.h,b.dep??b.d];
const allFinite=v=>v.every(finite), eligible=b=>/^(?:CCB|ACB)/.test(S(b?.frame))&&!b.modular;
const phase=i=>i===3?'N':'L'+(i+1);
const opp=s=>({left:'right',right:'left',upper:'lower',lower:'upper'})[s];
const axis=s=>s==='left'||s==='right'?0:1, sign=s=>s==='left'||s==='lower'?-1:1;
const sideName=s=>({left:'слева',right:'справа',upper:'сверху',lower:'снизу'})[s];
const unique=xs=>[...new Set(xs)];
function copy(v){return typeof structuredClone==='function'?structuredClone(v):JSON.parse(JSON.stringify(v))}
function footprint(b){const c=xyz(b),d=dim(b);if(!allFinite([...c,...d])||d.some(v=>v<=0))return null;return {min:c.map((v,i)=>v-d[i]/2),max:c.map((v,i)=>v+d[i]/2)};}
function contains(b,p,t=.08){return b&&p.every((v,i)=>v>=b.min[i]-t&&v<=b.max[i]+t)}
function overlap(b,c,t=.08){return b&&c&&b.min.every((v,i)=>Math.min(b.max[i],c.max[i])-Math.max(v,c.min[i])>t);}
function centerlineDirection(b){if(b.bend)return -1;const d=dim(b);if(!allFinite(d)||d[2]>Math.min(d[0],d[1])+1e-6)return -1;const i=d[0]>=d[1]?0:1;return d[i]>=24&&d[i]>d[1-i]+.01?i:-1;}
const same=(a,b,t=.03)=>Math.abs(a-b)<=t;
function fallbackMount(c,why){return {center:vec(c),normal:null,tangent:null,verifiedGeometry:false,diagnostic:why}}
function identityKey(b){return [b.category,b.id,b.x,b.y,b.z,b.w,b.h,b.dep??b.d,b.phase,b.routeType,b.part,b.deviceId].join('|')}
function routeSide(route,pos,horizontal){
 const pts=a(route?.points), center=[pos.x,pos.y+100], d=pos.size, k=horizontal?0:1,j=1-k;
 let candidates=[];
 for(let i=0;i<pts.length;i++){
   const t=pts[i];if(!Array.isArray(t)||!allFinite(t))continue;
   if(!same(t[j],center[j],2))continue;const off=t[k]-center[k],err=Math.abs(Math.abs(off)-d[k]/2);
   if(err<=3)candidates.push({side:horizontal?(off<0?'left':'right'):(off<0?'lower':'upper'),err,i});
 }
 return candidates.sort((v,w)=>v.err-w.err||v.i-w.i)[0]?.side;
}
function sides(pos,routes){
 const {d,c}=pos,h=d.orientation==='horizontal'&&!d.frame.startsWith('ACB');
 const exact=id=>routes.find(r=>S(r.id)===id);
 if(d.role==='incoming'){
   const bus=routeSide(exact('INPUT-'+d.id),pos,h);
   const before=h?(bus?opp(bus):'right'):(d.supply==='bottom'?'lower':'upper');
   return {before,after:opp(before)};
 }
 if(d.role==='tie'){
   const outgoing=routeSide(exact('TIE-OUT-'+d.id),pos,h),incoming=routeSide(exact('TIE-IN-'+d.id),pos,h);
   const before=incoming||(outgoing?opp(outgoing):h?'left':'upper');
   return {before,after:opp(before)};
 }
 const source=routeSide(exact('FEEDER-'+d.id),pos,h);
 const before=source||(h?(c.distributionSide==='right'?'right':'left'):(d.outlet==='top'?'lower':'upper'));
 return {before,after:opp(before)};
}
function terminal(pos,b,s,i){
 const d=pos.d,k=axis(s),t=sign(s);
 if(d.frame.startsWith('ACB')&&k===1){
  const u=rearTerminal(pos,i,t>0);return {center:vec([u.x,u.y+100,u.z]),exact:u.exact===true};
 }
 if(k===0){
   const u=horizontalCcbPad(pos,i,t);return {center:vec([u.x,u.y+100,u.z]),exact:false};
 }
 return {center:vec([b.x+(i-(d.poles-1)/2)*b.w/d.poles,b.y+t*b.h/2,b.z]),exact:false};
}
function stripBodyBox(c,i,normal){
 const half=[10.7,10.7,.0];half[i]=12.2;
 const min=c.slice(),max=c.slice();for(let j=0;j<2;j++){min[j]-=half[j];max[j]+=half[j];}
 if(normal<0){min[2]-=8.65;max[2]-=.05;}else{min[2]+=.05;max[2]+=8.65;}
 return {min,max};
}
function makeMount(witness,at,i,obstacles,used,prefer=0,distance=0){
 const b=witness.b,bb=witness.box; if(centerlineDirection(b)!==i)return null;
 // The body needs a longitudinal support interval for the strap and a straight surface; cross-width is separately advisory.
 if(at[i]<bb.min[i]+12.2-.02||at[i]>bb.max[i]-12.2+.02)return null;
 const j=1-i,c=xyz(b);c[i]=at[i];c[j]=at[j];
 if(c[j]<bb.min[j]-.03||c[j]>bb.max[j]+.03)return null;
 const normals=prefer===1?[1,-1]:[-1,1];
 for(const z of normals){const point=c.slice();point[2]=z<0?bb.min[2]:bb.max[2];const body=stripBodyBox(point,i,z);
  if(obstacles.some(w=>w!==witness&&overlap(body,w.box))||used.some(w=>overlap(body,w)))continue;
  const tangent=[0,0,0];tangent[i]=1;
  used.push(body);return {center:vec(point),normal:[0,0,z],tangent,busWidthMm:q(dim(b)[j]),busThicknessMm:q(dim(b)[2]),sourceSolidIndex:b.solidIndex,straightLengthMm:q(dim(b)[i]),faceObstructions:[],verifiedGeometry:true,distanceToJointMm:q(distance)};
 }
 return null;
}
function terminalMount(center,s,device,ph,copper,obs,used){
 const i=axis(s),j=1-i,t=sign(s),candidates=copper.filter(w=>{
  const b=w.b;if(b.phase!==ph||b.routeType!=='connection'||b.terminalBound!==true||centerlineDirection(b)!==i)return false;
  // A true terminal-bound strip must meet the phase pad in XYZ. This also covers compact
  // tie connections whose shared route ID belongs to an adjacent breaker.
  if(!contains(w.box,center,1.05))return false;
  const edge=t>0?w.box.max[i]:w.box.min[i];return (edge-center[i])*t>=24;
 }).sort((u,v)=>{const a=S(u.b.id).endsWith('-'+device.id)?0:1,b=S(v.b.id).endsWith('-'+device.id)?0:1;return a-b||Math.abs(xyz(u.b)[j]-center[j])-Math.abs(xyz(v.b)[j]-center[j])||u.b.solidIndex-v.b.solidIndex;});
 for(const w of candidates){
  const edge=t>0?w.box.max[i]:w.box.min[i],len=Math.abs(edge-center[i]);
  // Use 45 mm where possible, 22.5 for a short demonstration strip, then try
  // the clear straight portion if the physical housing or another phase blocks it.
  const distances=unique([Math.min(45,len/2),Math.min(65,len/2),65,95,110,140,165,190,Math.min(200,len-12.25),len/2].filter(v=>v>=12.2&&v<=200&&v<=len-12.2+.02));
  for(const d of distances){const pt=center.slice();pt[i]+=t*d;
   const mount=makeMount(w,pt,i,obs,used,0,d);if(mount){mount.distanceFromTerminalMm=q(d);return mount;}}
 }
 return null;
}
function appendGroup(groups,point){
 let v=groups.get(point.groupId);if(!v){v={id:point.groupId,groupId:point.groupId,columnId:point.columnId,deviceId:point.deviceId,category:point.category,categories:point.categories,sectionId:point.sectionId,locationIds:[],memberIds:[],scenarioOnly:point.scenarioOnly===true,variantKind:point.variantKind,pairedGroupId:point.pairedGroupId,jointBand:point.jointBand,verifiedGeometries:0,center:null};groups.set(point.groupId,v);}
 v.locationIds.push(point.id);v.memberIds.push(point.id);if(point.mount?.verifiedGeometry)v.verifiedGeometries++;
 if(!v.center||point.phase==='L2'&&point.parallelIndex!==2)v.center=[point.x,point.y,point.z];
}
export function buildThermalGeometry(project,options={}){
 if(!project||typeof project!=='object'||!Array.isArray(project.devices)||!Array.isArray(project.columns)||!project.settings)throw Error('Неизвестный формат активного щита.');
 const p=copy(project),o=options||{};
 // buildGeometry/planRisers mutates its own project layout metadata; never run it on the live board object.
 const calculated=buildGeometry(p),raw=o.geometry??calculated,view=o.cabinetView??buildCabinetView(p,raw,{reviewBranches:o.reviewBranches===true,reviewFeederCables:o.reviewFeederCables===true});
 const columns=a(p.columns).map((c,i)=>({id:S(c.id),label:'Колонна '+(i+1)+' · '+columnLabel(p,c),index:i,order:i+1,x:numeric(c.x),width:columnWidth(c),mainX:mainFrameX(c),frameWidth:c.width,role:c.role,sectionId:S(c.section),section:c.section,devices:a(c.devices).map(S),compartments:{cableLeft:c.cableLeft??0,busLeft:c.busLeft??0,busRight:c.busRight??0,cableRight:c.cable??0},roomId:'room-1',rowId:'row-1'}));
 const col=new Map(columns.map(c=>[c.id,c])),dev=new Map(p.devices.map(d=>[S(d.id),d]));
 const rawMap=new Map(a(raw.solids).map((b,i)=>[b,i])),rawIdentity=new Map();a(raw.solids).forEach((b,i)=>{const k=identityKey(b);if(!rawIdentity.has(k))rawIdentity.set(k,i);});
 let vs=a(view.solids).slice();
 // Optional engineering review is explicitly different from installed hardware: include only source
 // bodies already emitted by the core model, never calculate a synthetic metal strip.
 if(o.reviewBranches===true||o.reviewFeederCables===true){
  const present=new Set(vs.map(b=>rawMap.get(b)??rawIdentity.get(identityKey(b))));
  const feeders=new Set(p.devices.filter(d=>d.role==='feeder').map(d=>S(d.id)));
  for(const [i,b] of a(raw.solids).entries()){
   const review=o.reviewBranches===true&&b.category==='copper'&&b.routeType==='connection'&&S(b.id).startsWith('FEEDER-')||o.reviewFeederCables===true&&b.category==='cable'&&feeders.has(S(b.id));
   if(review&&!present.has(i)){vs.push(b);present.add(i);}
  }
 }
 const alloc=new Set();let nextIndex=a(raw.solids).length;
 let solids=vs.map(b=>{
  let ix=rawMap.get(b)??rawIdentity.get(identityKey(b));
  if(!Number.isInteger(ix)||alloc.has(ix)){while(alloc.has(nextIndex))nextIndex++;ix=nextIndex++;}
  alloc.add(ix);
  const rec={...b,solidIndex:ix,d:b.dep??b.d};
  const d=dev.get(S(b.id))||dev.get(S(b.deviceId));
  if(b.category==='device'&&d){Object.assign(rec,{deviceId:S(d.id),deviceLabel:S(d.name||d.id),columnId:S(d.columnId),rating:d.rating,kind:d.kind,frame:d.frame,orientation:b.orientation||d.orientation,role:d.role,modular:b.modular===true});}
  if(!rec.columnId&&d?.columnId)rec.columnId=S(d.columnId);
  if(!rec.columnId&&col.has(S(b.id)))rec.columnId=S(b.id);
  if(!rec.columnId){const c=columns.find(c=>b.x>=c.x&&b.x<c.x+c.width);if(c)rec.columnId=c.id;}
  return rec;
 }).filter(b=>footprint(b));
 const witnesses=solids.map(b=>({b,box:footprint(b)}));
 const copper=witnesses.filter(v=>v.b.category==='copper'&&v.b.phase),obs=witnesses.filter(v=>!['door','back','vent','roof'].includes(v.b.category));
 const used=[], locations=[], groups=new Map(), ptsIds=new Set(), rr=a(raw.routes), posMap=new Map(placements(p).map(v=>[S(v.d.id),v]));
 const base=(c,category)=>({columnId:c.id,columnLabel:c.label,sectionId:c.sectionId,category,categories:[category],aliases:[],mountVerified:false,geometryStatus:'candidate',initialSelected:false,roomId:c.roomId,rowId:c.rowId});
 function add(v,m,reason){
  if(ptsIds.has(v.id))return;ptsIds.add(v.id);
  const verified=!!m?.verifiedGeometry,point={...v,physicalId:v.id,x:q(m.center[0]),y:q(m.center[1]),z:q(m.center[2]),mount:m,mountVerified:false,geometryStatus:verified?'conductor-surface':'candidate',reason:verified?reason+' Геометрическая поверхность полосы '+m.busWidthMm+'×'+m.busThicknessMm+' мм; направление '+v.axis+'. Монтаж, ток и крепёж не подтверждены.'+(m.busWidthMm<25||m.busThicknessMm<3?' Сечение посадки ниже рекомендации 25×3 мм; проверить крепление.':''):reason+' '+S(m.diagnostic),...(verified?{distanceToJointMm:m.distanceToJointMm}:{} )};
 if(verified){
  m.strapReview=reviewStrap(m,copper);
  if(m.strapReview==='collision-with-copper')point.reason+=' В модели лента пересекает медь. Проверить крепление.';
 }
 locations.push(point);appendGroup(groups,point);
 }
 const terminalWhy='Монтажная привязка требует подтверждения по документации аппарата и рабочему чертежу.';
 for(const b of solids.filter(v=>v.category==='device'&&eligible(v))){
  const pos=posMap.get(S(b.id));if(!pos)continue;const d=pos.d,c=col.get(S(d.columnId));if(!c)continue;
  const sidesFor=sides(pos,rr);
  for(const cat of ['before','after']){
   const side=sidesFor[cat],groupId='terminal:'+d.id+':'+side,k=axis(side),isCable=d.role==='incoming'&&cat==='before'&&d.inputLink!=='busway'||d.role==='feeder'&&cat==='after'&&!d.motorChain?.integrated&&!d.motorChain?.inline;
   for(let i=0;i<Math.min(4,Math.max(0,Number(d.poles)||0));i++){
    const ph=phase(i),term=terminal(pos,b,side,i),t=term.center;
     const mount=terminalMount(t,side,b,ph,copper,obs,used)||fallbackMount(t,'Площадка на выводе не подтверждена. Присоединение и крепление в 3D условные.');
    const data={...base(c,cat),id:groupId+':'+ph,groupId,deviceId:S(d.id),deviceLabel:S(d.name||d.id),frame:S(d.frame),role:d.role,side,phase:ph,nominalA:d.rating,axis:k===0?'X':'Y',terminalVerified:term.exact,terminalCenter:t,label:S(d.name||d.id)+' · '+(cat==='before'?'До автомата':'После автомата')+' · '+ph,...(d.role==='feeder'?{feederId:S(d.id)}:{}),...(isCable?{categories:[cat,'cable'],aliases:['cable']}:{}),...(mount.verifiedGeometry?{sourceSolidIndices:[mount.sourceSolidIndex]}:{})};
    add(data,mount,terminalWhy);
   }
  }
  // An incoming busway is a separately selectable location. No fictional external metal; a cable
  // incomer receives only the explicitly marked alternate scenario for the ACB family.
  if(d.role==='incoming'&&(d.inputLink==='busway'||S(d.frame).startsWith('ACB'))){
   const sc=d.inputLink!=='busway',gid='busway-option:'+d.id,side=sidesFor.before;
   for(let i=0;i<Math.min(4,Number(d.poles)||0);i++){
    const t=terminal(pos,b,side,i).center,pt=[t[0],d.supply==='bottom'?0:(view.height??2300),t[2]],ph=phase(i);
    add({...base(c,'busduct'),id:gid+':'+ph,groupId:gid,deviceId:S(d.id),deviceLabel:S(d.name||d.id),frame:S(d.frame),role:d.role,phase:ph,axis:'Y',nominalA:d.rating,scenarioOnly:sc,scope:sc?'scenario':'configured-connector',label:'Шинопровод · '+S(d.name||d.id)+' · '+ph},
     fallbackMount(pt,'На границе шкафа показано условное присоединение. Геометрию прямого участка, фланца и фазных полос сверить с изготовителем.'),sc?'Вариант для кабельного ввода.':'В проекте задан шинопровод. Внешнее присоединение уточнить.');
   }
  }
 }
 const main=copper.filter(v=>v.b.routeType==='main'&&centerlineDirection(v.b)===0),vertical=copper.filter(v=>v.b.routeType==='vertical'&&centerlineDirection(v.b)===1);
 const busCurrent=(id,fallback)=>{const r=rr.find(v=>S(v.id)===S(id));const v=r?.b?.required??fallback??r?.b?.rating;return finite(Number(v))&&Number(v)>0?Number(v):undefined};
 const mainA=Number(p.settings.mainCurrent);
 const isTouch=(w,z)=>z>=w.box.min[2]-.03&&z<=w.box.max[2]+.03;
 function bandGroups(candidates){
  const m=new Map();for(const t of candidates){const id=t.gid;if(!m.has(id))m.set(id,[]);m.get(id).push(t);}return m;
 }
 const listJoints=[];
 for(let i=0;i<columns.length-1;i++){
  const l=columns[i],r=columns[i+1],x=r.x;if(!same(l.x+l.width,x,.05))continue;
  const seen=new Set();
  for(const h of main){const b=h.b;
   // A real horizontal strip must continue across the actual neighbouring-column boundary.
   if(x<h.box.min[0]-.02||x>h.box.max[0]+.02)continue;
   if(!(x>h.box.min[0]+.02&&x<h.box.max[0]-.02)){
    const other=main.some(v=>v!==h&&S(v.b.id)===S(b.id)&&v.b.phase===b.phase&&same(v.b.y,b.y)&&same(v.b.z,b.z)&&v.box.min[0]<x-.02&&v.box.max[0]>x-.02)&&main.some(v=>S(v.b.id)===S(b.id)&&v.b.phase===b.phase&&same(v.b.y,b.y)&&same(v.b.z,b.z)&&v.box.max[0]>x+.02&&v.box.min[0]<x+.02);
    if(!other)continue;
   }
   const key=[b.id,b.phase,q(b.y),q(b.z)].join('|');if(seen.has(key))continue;seen.add(key);
   const gId='intercol:'+b.id+':'+l.id+':'+r.id;
   listJoints.push({gid:gId,kind:'hbb-joint',w:h,c:l,shared:[l.id,r.id],phase:b.phase,pt:[x,b.y,b.z],indices:[b.solidIndex],sec:S(b.section??l.section),nominal:busCurrent(b.id,mainA),row:b.y,depth:b.z,route:b.id,label:'Стык колонн '+(i+1)+'–'+(i+2)});
  }
 }
 // HBB–VBB requires actual metal overlap at a physical crossing, in the same section,
 // phase and depth band. Coincident XY alone does not establish an electrical connection.
 const seenT=new Set();
 for(const v of vertical){
  const b=v.b,c=col.get(S(b.id).replace(/^VBB-/,' ' ).trim())||col.get(S(b.columnId));if(!c)continue;
  for(const h of main){
   const z=h.b.z;
   if(S(h.b.section)!==S(b.section)||h.b.phase!==b.phase||!isTouch(v,z)||!isTouch(h,b.z))continue;
   const x=b.x,y=h.b.y;
   if(x<h.box.min[0]-.02||x>h.box.max[0]+.02||y<v.box.min[1]-.02||y>v.box.max[1]+.02)continue;
   const k=[h.b.id,b.id,b.phase,q(x),q(y),q(z)].join('|');if(seenT.has(k))continue;seenT.add(k);
   listJoints.push({gid:'hbb-vbb:'+h.b.id+':'+b.id,kind:'hbb-vbb',w:v,c,phase:b.phase,pt:[x,y,b.z],indices:[h.b.solidIndex,b.solidIndex],sec:S(b.section??c.section),nominal:busCurrent(b.id,columnDemand(p,p.columns.find(t=>S(t.id)===c.id))),row:y,depth:b.z,route:b.id,label:'ГШ–РШ · '+c.label});
  }
 }
 // R14: a left/right end bus compartment can put two distinct copper
 // connections (HBB-HBB and HBB-VBB) next to one another. Keep both physical
 // sites, but don't add the adjacent tap during default bulk selection.
 // Partition top and bottom routes; maintain the old per-phase point suffixes.
 const jointBand=j=>j.pt[1]>=(view.height??2300)/2?'upper':'lower';
 const jointSets=[];
 for(const [oldGid,all] of bandGroups(listJoints)){
  const byPhase=new Map();
  for(const j of all){if(!byPhase.has(j.phase))byPhase.set(j.phase,[]);byPhase.get(j.phase).push(j);}
  for(const items of byPhase.values())items.sort((u,v)=>u.row-v.row||u.depth-v.depth||u.w.b.solidIndex-v.w.b.solidIndex).forEach((j,i)=>{j.oldIndex=i+1;});
  const bands=unique(all.map(jointBand));
  for(const band of bands){
   const items=all.filter(j=>jointBand(j)===band);
   jointSets.push({oldGid,gid:bands.length===1?oldGid:oldGid+':'+band,band,items});
  }
 }
 function boundaryNextToTap(j){
  const c=j.c,bay=c.compartments||{},x=j.pt[0],left=Number(bay.busLeft)||0,right=Number(bay.busRight)||0;
  if(left>0&&!Number(bay.cableLeft)&&x>=c.x-.03&&x<=c.x+left+.03)return c.x;
  if(right>0&&!Number(bay.cableRight)&&x>=c.x+c.width-right-.03&&x<=c.x+c.width+.03)return c.x+c.width;
  return null;
 }
 const primarySets=jointSets.filter(g=>g.items[0]?.kind==='hbb-joint');
 for(const g of jointSets.filter(g=>g.items[0]?.kind==='hbb-vbb')){
  const paired=primarySets.filter(primary=>primary.band===g.band&&g.items.every(tap=>{
   const boundary=boundaryNextToTap(tap);if(boundary==null)return false;
   return primary.items.some(j=>j.sec===tap.sec&&j.shared?.includes(tap.c.id)&&same(j.pt[0],boundary,.05)&&
    j.phase===tap.phase&&same(j.pt[1],tap.pt[1],.05)&&same(j.pt[2],tap.pt[2],.03)&&j.indices[0]===tap.indices[0]);
  }));
  if(paired.length===1)g.pairedGroupId=paired[0].gid;
 }
 for(const {oldGid,gid,band,items,pairedGroupId} of jointSets){
  const byPhase=new Map();for(const j of items){if(!byPhase.has(j.phase))byPhase.set(j.phase,[]);byPhase.get(j.phase).push(j);}
  for(const [ph,parts] of byPhase){
   parts.sort((u,v)=>u.row-v.row||u.depth-v.depth||u.w.b.solidIndex-v.w.b.solidIndex);
   for(let i=0;i<parts.length;i++){
    const j=parts[i],d=j.kind==='hbb-joint'?0:1,bb=j.w.box;let m=null;
    const near=bb.max[d]-j.pt[d]<j.pt[d]-bb.min[d]?-1:1;
    const distances=j.kind==='hbb-joint'?[0,35,-35,55,-55,90,-90,140,-140]:[near*55,near*80,near*110,near*145,near*185,-near*55,-near*80];
    for(const delta of distances){const pt=j.pt.slice();pt[d]+=delta;m=makeMount(j.w,pt,d,obs,used,0,Math.abs(delta));if(m)break;}
    if(!m)m=fallbackMount(j.pt,'Контактная грань на этой полосе не подтверждена; физическая установка не изображается.');
    add({...base(j.c,j.kind),id:oldGid+':'+ph+':'+j.oldIndex,groupId:gid,jointBand:band,...(pairedGroupId?{scenarioOnly:true,variantKind:'adjacent-joint-tap',pairedGroupId,scope:'optional-adjacent-physical-contact'}:{}),sectionId:j.sec,phase:ph,parallelIndex:i+1,parallelCount:parts.length,axis:d===0?'X':'Y',nominalA:j.nominal,busRatingBasis:'Номинальный/требуемый ток всего пакета; ток отдельной полосы не измерен',metalRouteId:j.route,sourceSolidIndices:j.indices,jointCenter:vec(j.pt),...(j.shared?{sharedColumnIds:j.shared}:{}),label:j.label+' · '+(band==='upper'?'верх':'низ')+' · '+ph+' · полоса '+(i+1)},m,j.kind==='hbb-joint'?'Шина пересекает границу реальных колонн. Непрерывное тело CAD не доказывает наличие стыковой накладки именно здесь.':'Реальное совпадение ГШ и РШ в одной фазе и плоскости полосы; отдельную накладку и крепёж подтвердить.'+(pairedGroupId?' Рядом с основным межколонным стыком, но это отдельный контакт. Дополнительный контроль выбирается явно.':''));
   }
  }
 }
 // Ambient monitoring is one independent placement per actual column; never claim it is a
 // copper contact plane. Try a clear air-space in the main bay instead of a fixed fixture point.
 for(const c of columns){
  const candidates=[];for(const y of [1950,2000,2075,1825,1550,1250,850,500,300])for(const x of [.79,.65,.36,.19,.5])for(const z of [62,100,150,Math.min(250,(view.depth??600)-70)])candidates.push([c.mainX+c.frameWidth*x,y,z]);
  const pnt=candidates.find(v=>v[1]<(view.height??2300)-40&&!obs.some(w=>overlap({min:v.map(x=>x-26),max:v.map(x=>x+26)},w.box)))||[c.mainX+c.frameWidth*.79,Math.min(1950,(view.height??2300)-100),62];
  const id='air:'+c.id;
  add({...base(c,'ambient'),id,groupId:id,phase:'AIR',axis:'Z',scope:'candidate',label:'Температура и влажность · '+c.label},fallbackMount(pnt,'Контроль воздуха; свободный объём и условия размещения подтвердить.'),'Условная точка контроля воздуха в реальной колонне.');
 }
 return {schemaVersion:2,title:S(p.name||'НКУ'),width:Number(view.width??calculated.width),height:Number(view.height??calculated.height??2300),depth:Number(view.depth??calculated.depth??p.settings.depth),columns,solids,locations,groups:[...groups.values()],dimensions:{width:Number(view.width??calculated.width),height:Number(view.height??calculated.height??2300),depth:Number(view.depth??calculated.depth??p.settings.depth)},modelUnits:'mm',source:{project:S(p.name),boardId:S(o.boardId||''),engine:'SystemeBlock M · buildGeometry + buildCabinetView',dataset:'live-project-r9',form:p.settings.form,ip:p.settings.ip,units:'mm',coordinates:'X вправо, Y вверх, Z от фасада; WebGL [X,Y,−Z]',reviewBranches:o.reviewBranches===true,reviewFeederCables:o.reviewFeederCables===true,status:'Геометрическая поверхность не означает согласованный монтаж.'},demoSelectedIds:[]};
}
function numeric(v){return finite(Number(v))?Number(v):0}

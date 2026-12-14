import {busCompartmentX,mainFrameX,riserPosition} from './cabinet-routing.mjs';
import {sharedIncomerLayout} from './layout-rules.mjs';

export const isSmallSharedCcb=d=>['CCB100','CCB160','CCB250'].includes(d.frame);
export const canShareCcb=d=>/^CCB(100|160|250|400|630)$/.test(d.frame)&&d.kind==='breaker'&&
 ['fixed','plug'].includes(d.mount)&&!d.customSize&&!d.upstream;

export function sharedInputGroup(p,bus){
 if(p.settings.scheme!=='two-one'||p.settings.incomerAssembly==='separate'||
  bus?.rows!==sharedIncomerLayout.mainBusRows)return null;
 const inputs=p.devices.filter(d=>d.role==='incoming');
 return inputs.length===2&&inputs.every(d=>canShareCcb(d)&&(!d.inputLink||d.inputLink==='cable')&&
  (!d.orientationManual||d.orientation==='horizontal'))?inputs:null;
}

export function ccbInputGroup(p){
 const inputs=p.devices.filter(d=>d.role==='incoming'),ties=p.devices.filter(d=>d.role==='tie');
 if(p.settings.scheme!=='two-tie'||inputs.length!==2||ties.length!==1||
  ![...inputs,...ties].every(d=>d.frame.startsWith('CCB')&&(!d.orientationManual||d.orientation==='vertical')))return null;
 const first=inputs.find(d=>d.section===1),second=inputs.find(d=>d.section===2);if(!first||!second)return null;
 return {first,second,tie:ties[0],small:[first,second,ties[0]].every(d=>['CCB100','CCB160','CCB250'].includes(d.frame))};
}
export function ccbIncomerDoorColumns(p){
 if(p.settings.form!=='2b')return [];
 const ccbInputs=new Set(p.devices.filter(d=>d.role==='incoming'&&/^CCB(100|160|250|400|630)$/.test(d.frame)).map(d=>d.columnId));
 const airColumns=new Set(p.devices.filter(d=>d.frame.startsWith('ACB')).map(d=>d.columnId));
 return p.columns.filter(c=>c.role==='incoming'&&c.width===700&&ccbInputs.has(c.id)&&!airColumns.has(c.id)).map(c=>c.id);
}
export function ccbGroupPose(p,d,c){
 const g=ccbInputGroup(p);if(!g||![g.first.id,g.second.id,g.tie.id].includes(d.id))return null;
 const bottom=(d.role==='tie'?g.first.supply:d.supply)==='bottom',center=mainFrameX(c)+c.width/2;
 if(g.small)return {x:center+(d.id===g.first.id?-170:d.id===g.tie.id?170:70),y:1100,slotHeight:300};
 return {x:center,y:d.id===g.tie.id?(bottom?1500:700):(bottom?850:1350),slotHeight:450};
}

export function ccbEdgeLevels(p,group) {
 const load=group.first.supply==='bottom'?2025:175;
 const main=p.settings.mainPosition==='top'?2025:175;
 const transfer=2200-main;
 return {load,main,transfer,firstRiser:!group.small||load!==main,tieTurn:group.small===(transfer===load)};
}

export function ccbEdgeArrangement(p,group){
 if(p.settings.order!=='edges')return false;
 const active=p.columns.filter(c=>c.devices.length);
 return active[0]?.devices.includes(group.first.id)&&active.at(-1)?.devices.includes(group.second.id);
}

export function ccbGroupRoutes(p,poses,directAnchors=new Map()){
 const g=ccbInputGroup(p);if(!g)return [];
 const a=poses.find(q=>q.d.id===g.first.id),b=poses.find(q=>q.d.id===g.second.id),t=poses.find(q=>q.d.id===g.tie.id);if(!a||!b||!t)return [];
 const lower=g.first.supply==='bottom',lowerB=g.second.supply==='bottom';
 const load=lower?2025:175,loadB=lowerB?2025:175,main=p.settings.mainPosition==='top'?2025:175;
 const sign=lower?1:-1,signB=lowerB?1:-1;
 const ap=[a.x,a.y+sign*a.size[1]/2],bp=[b.x,b.y+signB*b.size[1]/2];
 const near=[t.x,t.y-sign*t.size[1]/2],far=[t.x,t.y+sign*t.size[1]/2];
 const out=[],add=(id,points,section,type='connection',device=null,tap=null)=>out.push({id,points,section,type,device,tap});
 const tap=(point,d)=>({x:point[0],y:point[1],poles:d.poles});
 const feederAnchors=section=>poses.filter(q=>q.d.role==='feeder'&&q.d.section===section)
  .flatMap(q=>directAnchors.get(q.d.id)??[q.c.distributionSide?busCompartmentX(q.c,q.c.distributionSide):q.x]);
 const branch=[a.x,g.small?load:(ap[1]+near[1])/2];
 const inputPoints=g.small?[ap,branch,[t.x,load],far]:[ap,branch,near];
 add('INPUT-'+a.d.id,inputPoints,1,'connection',a.d);
 add('INPUT-'+b.d.id,[bp,[b.x,loadB]],2,'connection',b.d);
 if (ccbEdgeArrangement(p,g)) {
  const {transfer,firstRiser,tieTurn}=ccbEdgeLevels(p,g);
  const firstShaft=riserPosition(p,a.c.riser)??a.x,secondShaft=riserPosition(p,b.c.riser)??b.x;
  const firstStart=firstRiser?firstShaft:t.x;
  const firstEnd=Math.max(firstStart,t.x,...feederAnchors(1));
  const secondEnd=Math.min(secondShaft,...feederAnchors(2));
  const terminal=g.small?near:far;
  // The transfer uses the reserved level opposite the two main bus sections.
  // Where the terminal faces away from that level, use the side bus compartment.
  const exitX=riserPosition(p,a.c.transferRiser)??t.x;
  const exitY=terminal[1]+(g.small?-sign:sign)*120;
  const fromTie=tieTurn?[terminal,[t.x,exitY],[exitX,exitY],[exitX,transfer]]:[terminal,[t.x,transfer]];
  add('TIE-OUT-'+t.d.id,[...fromTie,[secondShaft,transfer]],2,'connection',t.d);
  const firstRoute=firstRiser?[branch,[firstShaft,branch[1]],[firstShaft,main]]:[[firstStart,main]];
  add('HBB-1',[...firstRoute,[firstEnd,main]],1,'main',null,
   tap(firstRoute[0],firstRiser?a.d:t.d));
  add('HBB-2',[[secondShaft,transfer],[secondShaft,main],[secondEnd,main]],2,'main');
  add('HBB-2-IN',[[b.x,loadB],[secondShaft,loadB]],2,'main',null,tap([b.x,loadB],b.d));
  return out.map(r=>({...r,points:r.points.filter((pt,i)=>i===0||pt[0]!==r.points[i-1][0]||pt[1]!==r.points[i-1][1])})).filter(r=>r.points.length>1);
 }
 if (g.small) {
  const turn=near[1]-sign*120,transfer=mainFrameX(b.c)+70;
  const connection=lower===lowerB?[near,[t.x,turn],[transfer,turn],[transfer,loadB],[b.x,loadB]]
   :[near,[t.x,loadB],[b.x,loadB]];
  add('TIE-OUT-'+t.d.id,connection,2,'connection',t.d);
 }else{
  const shaft=riserPosition(p,a.c.transferRiser);
  const connection=lower===lowerB?[far,[t.x,loadB],[b.x,loadB]]
   :shaft===null?[]:[far,[t.x,load],[shaft,load],[shaft,loadB],[b.x,loadB]];
  if(connection.length)add('TIE-OUT-'+t.d.id,connection,2,'connection',t.d);
 }
 for(const [section,q,start] of [[1,a,branch],[2,b,[b.x,loadB]]]){
  const xs=feederAnchors(section);
  const slots=[q.c.riser,q.c.extraRiser].filter(Boolean);
  if(!slots.length){
   add('HBB-'+section,[[Math.min(start[0],...xs),main],[Math.max(start[0],...xs),main]],section,'main',null,tap(start,q.d));
   continue;
  }
  for(const [index,slot] of slots.entries()){
   const rx=riserPosition(p,slot);
   const left=rx<q.x,sideXs=xs.filter(x=>left?x<q.x:x>q.x);
   const end=left?Math.min(rx,...sideXs):Math.max(rx,...sideXs);
   const pts=[start,[rx,start[1]],[rx,main],[end,main]];
   add('HBB-'+section+(index?'-'+(index+1):''),pts.filter((pt,i)=>i===0||pt[0]!==pts[i-1][0]||pt[1]!==pts[i-1][1]),
    section,'main',null,tap(start,q.d));
  }
 }
 return out;
}

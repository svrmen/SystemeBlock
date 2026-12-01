export function ccbInputGroup(p){
 const inputs=p.devices.filter(d=>d.role==='incoming'),ties=p.devices.filter(d=>d.role==='tie');
 if(p.settings.scheme!=='two-tie'||inputs.length!==2||ties.length!==1||![...inputs,...ties].every(d=>d.frame.startsWith('CCB')))return null;
 const first=inputs.find(d=>d.section===1),second=inputs.find(d=>d.section===2);if(!first||!second)return null;
 return {first,second,tie:ties[0],small:[first,second,ties[0]].every(d=>['CCB100','CCB160','CCB250'].includes(d.frame))};
}
export function ccbGroupPose(p,d,c){
 const g=ccbInputGroup(p);if(!g||![g.first.id,g.second.id,g.tie.id].includes(d.id))return null;
 const bottom=p.settings.incoming==='bottom',center=c.x+c.busLeft+c.width/2;
 if(g.small)return {x:center+(d.id===g.first.id?-170:d.id===g.tie.id?170:70),y:1100,slotHeight:300};
 return {x:center,y:d.id===g.tie.id?(bottom?1500:700):(bottom?850:1350),slotHeight:450};
}

export function ccbEdgeLevels(p,group) {
 const load=p.settings.incoming==='bottom'?2025:175;
 const main=p.settings.mainPosition==='top'?2025:175;
 const transfer=2200-main;
 return {load,main,transfer,firstRiser:!group.small||load!==main,tieTurn:group.small===(transfer===load)};
}

export function ccbGroupRoutes(p,poses){
 const g=ccbInputGroup(p);if(!g)return [];
 const a=poses.find(q=>q.d.id===g.first.id),b=poses.find(q=>q.d.id===g.second.id),t=poses.find(q=>q.d.id===g.tie.id);if(!a||!b||!t)return [];
 const lower=p.settings.incoming==='bottom',load=lower?2025:175,main=p.settings.mainPosition==='top'?2025:175,sign=lower?1:-1;
 const ap=[a.x,a.y+sign*a.size[1]/2],bp=[b.x,b.y+sign*b.size[1]/2];
 const near=[t.x,t.y-sign*t.size[1]/2],far=[t.x,t.y+sign*t.size[1]/2];
 const out=[],add=(id,points,section,type='connection',device=null)=>out.push({id,points,section,type,device});
 const branch=[a.x,g.small?load:(ap[1]+near[1])/2];
 const inputPoints=g.small?[ap,branch,[t.x,load],far]:[ap,branch,near];
 add('INPUT-'+a.d.id,inputPoints,1,'connection',a.d);
 add('INPUT-'+b.d.id,[bp,[b.x,load]],2,'connection',b.d);
 if (p.settings.order==='edges') {
  const {transfer,firstRiser,tieTurn}=ccbEdgeLevels(p,g);
  const firstShaft=a.c.x+100,secondShaft=b.c.x+100;
  const firstStart=firstRiser?firstShaft:t.x;
  const feeders=section=>poses.filter(q=>q.d.role==='feeder'&&q.d.section===section).map(q=>q.c.busLeft?q.c.x+100:q.x);
  const firstEnd=Math.max(firstStart,t.x,...feeders(1));
  const secondEnd=Math.min(secondShaft,...feeders(2));
  const terminal=g.small?near:far;
  // The transfer uses the reserved level opposite the two main bus sections.
  // Where the terminal faces away from that level, use the side bus compartment.
  const exitX=a.c.x+a.c.busLeft+a.c.width+100;
  const exitY=terminal[1]+(g.small?-sign:sign)*120;
  const fromTie=tieTurn?[terminal,[t.x,exitY],[exitX,exitY],[exitX,transfer]]:[terminal,[t.x,transfer]];
  add('TIE-OUT-'+t.d.id,[...fromTie,[secondShaft,transfer]],2,'connection',t.d);
  const firstRoute=firstRiser?[branch,[firstShaft,branch[1]],[firstShaft,main]]:[[firstStart,main]];
  add('HBB-1',[...firstRoute,[firstEnd,main]],1,'main');
  add('HBB-2',[[secondShaft,transfer],[secondShaft,main],[secondEnd,main]],2,'main');
  add('HBB-2-IN',[[b.x,load],[secondShaft,load]],2,'main');
  return out.map(r=>({...r,points:r.points.filter((pt,i)=>i===0||pt[0]!==r.points[i-1][0]||pt[1]!==r.points[i-1][1])})).filter(r=>r.points.length>1);
 }
 if (g.small) {
  const turn=near[1]-sign*120,transfer=b.c.x+b.c.busLeft+70;
  add('TIE-OUT-'+t.d.id,[near,[t.x,turn],[transfer,turn],[transfer,load],[b.x,load]],2,'connection',t.d);
 } else add('TIE-OUT-'+t.d.id,[far,[t.x,load],[b.x,load]],2,'connection',t.d);
 for(const [section,q,start] of [[1,a,branch],[2,b,[b.x,load]]]){
  const host=q.c.riser?.shared?p.columns.find(c=>c.id===q.c.riser.columnId):null;
  const feeders=poses.filter(v=>v.d.role==='feeder'&&v.d.section===section),rx=host?host.x+100:section===1?q.c.x+100:q.c.x+q.c.busLeft+q.c.width+100;
  const side=host?200:section===1?q.c.busLeft:q.c.busRight,anchor=side?rx:start[0],xs=feeders.map(v=>v.c.busLeft?v.c.x+100:v.x),end=section===1?Math.min(anchor,...xs):Math.max(anchor,...xs);
  const pts=side?[start,[rx,start[1]],[rx,main],[end,main]]:[start,[end,main]];
  add('HBB-'+section,pts.filter((pt,i)=>i===0||pt[0]!==pts[i-1][0]||pt[1]!==pts[i-1][1]),section,'main');
  if(side)add('INPUT-RISER-'+q.d.id,[[rx,175],[rx,2025]],section,'main');
 }
 return out;
}

import {busStripZ} from './cabinet-routing.mjs';

export const ccbPhaseOffset=(phase,poles)=>(phase-(poles-1)/2)*35;

export function horizontalCcbPad(pos,phase,side){
 const {d,size,x,y,z}=pos,sign=d.role==='incoming'?-1:1;
 return {x:x+side*size[0]/2,y:y+sign*(phase-(d.poles-1)/2)*size[1]/d.poles,z};
}

function bentHorizontalStrip(pad,endX,endZ,turn,phase,thickness){
 const {x,z,y}=pad,dx=Math.sign(endX-x),dz=Math.sign(endZ-z),height=20;
 const radius=Math.min(12,Math.abs(turn-x)/2,Math.abs(endX-turn)/2,Math.abs(endZ-z)/3);
 const parts=[];
 const straight=(x1,z1,x2,z2)=>{
  const length=Math.abs(x1-x2)+Math.abs(z1-z2);
  if(length>0)parts.push({x:(x1+x2)/2,y,z:(z1+z2)/2,w:Math.abs(x1-x2)||thickness,
   h:height,dep:Math.abs(z1-z2)||thickness,phase,length,terminalBound:parts.length===0});
 };
 const appendBend=(outside,inside,length)=>{
  const points=[...outside,...inside];
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const px=(Math.min(...xs)+Math.max(...xs))/2,pz=(Math.min(...zs)+Math.max(...zs))/2;
  const face=path=>path.map(([xx,zz])=>[xx-px,zz-pz]);
  parts.push({x:px,y,z:pz,w:Math.max(...xs)-Math.min(...xs),h:height,dep:Math.max(...zs)-Math.min(...zs),
   phase,length,bend:{outside:face(outside),inside:face(inside)}});
 };
 if(!dz){
  straight(x,z,endX,endZ);
  return parts;
 }
 if(radius<=thickness/2){
  const span=Math.min(18,Math.abs(turn-x)/2,Math.abs(endX-turn)/2),from=turn-dx*span,to=turn+dx*span;
  const offset=side=>Array.from({length:9},(_,i)=>{
   const t=i/8,m=6*t*(1-t)*(endZ-z),n=to-from,scale=side*thickness/(2*Math.hypot(m,n));
   return [from+n*t-m*scale,z+(endZ-z)*t*t*(3-2*t)+n*scale];
  });
  straight(x,z,from,z);
  appendBend(offset(1),offset(-1),Math.hypot(to-from,endZ-z));
  straight(to,endZ,endX,endZ);
  return parts;
 }
 const arc=(cx,cz,a,b)=>{
  const curve=r=>Array.from({length:9},(_,i)=>{
   const t=i*Math.PI/16,u=Math.cos(t)*r,v=Math.sin(t)*r;
   return [cx+a[0]*u+b[0]*v,cz+a[1]*u+b[1]*v];
  });
  appendBend(curve(radius+thickness/2),curve(radius-thickness/2),radius*Math.PI/2);
 };
 straight(x,z,turn-dx*radius,z);
 arc(turn-dx*radius,z+dz*radius,[0,-dz],[dx,0]);
 straight(turn,z+dz*radius,turn,endZ-dz*radius);
 arc(turn+dx*radius,endZ-dz*radius,[-dx,0],[0,dz]);
 straight(turn+dx*radius,endZ,endX,endZ);
 return parts;
}

// Visual terminal adapters. Their manufacturing dimensions require mounting drawings.
export function ccbConnectionSolids(id,points,b,poses,poles,toShaft=false){
 const horizontal=poses.find(q=>q.d.frame.startsWith('CCB')&&q.d.orientation==='horizontal'&&id.endsWith('-'+q.d.id));
 const terminals=poses.filter(q=>q.d.frame.startsWith('CCB')&&(q.d.orientation!=='horizontal'||q===horizontal)&&
  (!toShaft||id.endsWith('-'+q.d.id)));
 const terminalAt=p=>terminals.find(q=>q.d.orientation==='horizontal'
  ?Math.abs(p[1]-q.y)<.01&&Math.abs(Math.abs(p[0]-q.x)-q.size[0]/2)<.01
  :Math.abs(p[0]-q.x)<.01&&Math.abs(Math.abs(p[1]-q.y)-q.size[1]/2)<.01);
 if(!points.some(terminalAt))return null;
 const out=[];
 for(let phase=0;phase<poles;phase++){
  const shift=ccbPhaseOffset(phase,poles),mainZ=busStripZ(phase);
  for(let j=1;j<points.length;j++){
   const a=points[j-1],v=points[j],at=terminalAt(a),vt=terminalAt(v),terminal=at||vt;
   if(terminal?.d.orientation==='horizontal'&&a[1]===v[1]){
    const pad=horizontalCcbPad(terminal,phase,at?Math.sign(a[0]-terminal.x):Math.sign(v[0]-terminal.x));
    const end=at?v:a,turn=pad.x+(end[0]-pad.x)*.35,joinY=toShaft?pad.y:end[1];
    const phaseName=phase===3?'N':'L'+(phase+1);
    if(toShaft){
     out.push(...bentHorizontalStrip(pad,end[0],mainZ,turn,phaseName,b.thickness));
     continue;
    }
    out.push(
     {x:(pad.x+turn)/2,y:pad.y,z:pad.z,w:Math.abs(turn-pad.x),h:20,dep:5,phase:phaseName,terminalBound:true},
     {x:turn,y:pad.y,z:(pad.z+mainZ)/2,w:20,h:5,dep:Math.abs(pad.z-mainZ),phase:phaseName,terminalBound:true},
     {x:turn,y:(pad.y+joinY)/2,z:mainZ,w:20,h:Math.abs(pad.y-joinY),dep:5,phase:phaseName},
     {x:(turn+end[0])/2,y:joinY,z:mainZ,w:Math.abs(turn-end[0]),h:20,dep:5,phase:phaseName});
   }else if(terminal&&a[0]===v[0]){
    const x=terminal.x+(phase-(poles-1)/2)*terminal.size[0]/terminal.d.poles,z=terminal.z;
    out.push({x,y:(a[1]+v[1])/2,z,w:20,h:Math.abs(v[1]-a[1]),dep:5,phase:phase===3?'N':'L'+(phase+1),terminalBound:true});
    const end=at?v:a;
    out.push({x,y:end[1],z:(z+mainZ)/2,w:20,h:5,dep:Math.abs(z-mainZ),phase:phase===3?'N':'L'+(phase+1),terminalBound:true});
    const nextX=end[0]+shift;
    out.push({x:(x+nextX)/2,y:end[1],z:mainZ,w:Math.abs(x-nextX)||20,h:5,dep:5,phase:phase===3?'N':'L'+(phase+1),terminalBound:true});
   }else{
    const startX=a[0]+(horizontal?0:shift);
    const endX=v[0]+(horizontal||toShaft&&j===points.length-1?0:shift);
    out.push({x:(startX+endX)/2,y:(a[1]+v[1])/2,z:mainZ,w:Math.abs(endX-startX)||b.width,
     h:Math.abs(v[1]-a[1])||b.width,dep:b.thickness,phase:phase===3?'N':'L'+(phase+1)});
   }
  }
 }
 return out.filter(s=>s.w>0&&s.h>0&&s.dep>0);
}

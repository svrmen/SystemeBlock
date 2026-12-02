import {busStripZ} from './cabinet-routing.mjs';

// Visual terminal adapters. Their manufacturing dimensions require mounting drawings.
export function ccbConnectionSolids(id,points,b,poses,poles){
 const terminals=poses.filter(q=>q.d.frame.startsWith('CCB'));
 const terminalAt=p=>terminals.find(q=>Math.abs(p[0]-q.x)<.01&&Math.abs(Math.abs(p[1]-q.y)-q.size[1]/2)<.01);
 if(!points.some(terminalAt))return null;
 const out=[];
 for(let phase=0;phase<poles;phase++){
  const shift=(phase-(poles-1)/2)*35,mainZ=busStripZ(phase);
  for(let j=1;j<points.length;j++){
   const a=points[j-1],v=points[j],at=terminalAt(a),vt=terminalAt(v),terminal=at||vt;
   if(terminal&&a[0]===v[0]){
    const x=terminal.x+(phase-(poles-1)/2)*terminal.size[0]/terminal.d.poles,z=terminal.z;
    out.push({x,y:(a[1]+v[1])/2,z,w:20,h:Math.abs(v[1]-a[1]),dep:5,phase:phase===3?'N':'L'+(phase+1),terminalBound:true});
    const end=at?v:a;
    out.push({x,y:end[1],z:(z+mainZ)/2,w:20,h:5,dep:Math.abs(z-mainZ),phase:phase===3?'N':'L'+(phase+1),terminalBound:true});
    const nextX=end[0]+shift;
    out.push({x:(x+nextX)/2,y:end[1],z:mainZ,w:Math.abs(x-nextX)||20,h:5,dep:5,phase:phase===3?'N':'L'+(phase+1),terminalBound:true});
   }else out.push({x:(a[0]+v[0])/2+shift,y:(a[1]+v[1])/2,z:mainZ,w:Math.abs(v[0]-a[0])||b.width,h:Math.abs(v[1]-a[1])||b.width,dep:b.thickness,phase:phase===3?'N':'L'+(phase+1)});
  }
 }
 return out.filter(s=>s.w>0&&s.h>0&&s.dep>0);
}

// Keep the SVG strokes for browser rendering. Only the producer knows where a
// route starts and stops: identical IDs, shared endpoints and crossings cannot
// be used to reconstruct wires. Register each uninterrupted run independently.
export function cadPath(g,first,points,{pitch=0,closed=false,openEnd=false,role='route'}={}){
 const shapes=g.shapes;
 if(first===shapes.length)return;
 const head=shapes[first],last=shapes.at(-1);
 const vertices=points.map(p=>Array.isArray(p)?[p[0],p[1]]:[p.x,p.y]);
 // A pending discrete connection stops SHORT of the I/O block. Do not snap its
 // last visible stroke to the notional terminal when replacing it in CAD.
 if(openEnd)vertices[vertices.length-1]=[last.x2,last.y2];
 const path=vertices.filter(([x,y],i)=>!i||x!==vertices[i-1][0]||y!==vertices[i-1][1]);
 if(path.length<(closed?3:2)||path.some(p=>!p.every(Number.isFinite)))throw Error('Некорректная геометрия трассы НКУ.');
 for(let i=first;i<shapes.length;i++){
  const s=shapes[i];
  if(s.type!=='line'||s.layer!==head.layer||s.id!==head.id||s.cadStroke)throw Error('Смешаны разные трассы НКУ.');
  s.cadStroke=true;
 }
 head.cadPolyline={points:path,pitch,closed,role};
}

// Work with complete cable runs, never individual dash strokes. Coordinates
// are in drawing units. The same signed bulge is used in SVG and in DWG.
export function markCrossings(g){
 const flat=[],upright=[],crossings=[];
 for(const s of g.shapes){
  const path=s.cadPolyline;
  if(path?.role!=='route')continue;
  delete path.bridges;
  for(let i=0;i+1<path.points.length;i++){
   const [x,y]=path.points[i],[u,v]=path.points[i+1],h=y===v;
   if((x===u)===h)continue;
   const a=h?x:y,b=h?u:v;
   (h?flat:upright).push({path,i,h,dir:Math.sign(b-a),lo:Math.min(a,b),hi:Math.max(a,b),axis:h?y:x,hits:[]});
  }
 }
 const inside=(v,s)=>v>s.lo+.001&&v<s.hi-.001;
 upright.sort((a,b)=>a.axis-b.axis);
 for(const h of flat)for(const v of upright){
  if(v.axis>=h.hi)break;
  if(h.path===v.path||!inside(v.axis,h)||!inside(h.axis,v))continue;
  h.hits.push(v.axis);v.hits.push(h.axis);crossings.push([h,v]);
 }
 if(!crossings.length)return;
 const blocks=[...(g.smart?.cards??[]),...(g.smart?.networkDrawing?.nodes??[])].map(n=>n.bbox).filter(Boolean);
 const placed=[];
 function candidate(s,at,sign){
  let half=Math.min(6.5,(at-s.lo)*.88,(s.hi-at)*.88);
  for(const x of s.hits)if(x!==at)half=Math.min(half,Math.abs(x-at)*.44);
  let rise=Math.min(4.5,half*.9);
  const avoid=(l,r,t,b)=>{
   if(r<at-half-.25||l>at+half+.25)return;
   const d=sign>0?t-s.axis:s.axis-b;
   if(d>=0)rise=Math.min(rise,d*.63);
   else if(sign>0?b>=s.axis:t<=s.axis)half=Math.min(half,Math.max(0,l-at,at-r)*.8);
  };
  for(const b of blocks){
   if(s.h)avoid(b.x,b.x+b.w,b.y,b.y+b.h);
   else avoid(b.y,b.y+b.h,b.x,b.x+b.w);
  }
  for(const p of s.h?flat:upright)if(p!==s&&p.axis!==s.axis)avoid(p.lo,p.hi,p.axis,p.axis);
  for(const p of s.h?upright:flat)if(p.axis!==at)avoid(p.axis,p.axis,p.lo,p.hi);
  for(const b of placed)if(s.h)avoid(b.l,b.r,b.t,b.b);else avoid(b.t,b.b,b.l,b.r);
  rise=Math.min(rise,half*.9);
  const score=rise*Math.min(half,5)*(s.path.ifmLink?.1:1)*(s.path.pitch?.96:1);
  return {s,at,half,rise,sign,score};
 }
 for(const [h,v] of crossings){
  // Prefer a horizontal arch above the run. In dense combs lift each
  // parallel line separately instead of stacking tiny jumps on a trunk.
  const choices=[candidate(h,v.axis,-1),candidate(v,h.axis,1),candidate(h,v.axis,1),candidate(v,h.axis,-1)];
  const {s,at,half,rise,sign}=choices.sort((a,b)=>b.score-a.score)[0];
  if(half<=.001||rise<=.001)continue;
  const a=at-half*s.dir,b=at+half*s.dir,tip=s.axis+rise*sign;
  const bulge=sign*s.dir*rise/half;
  (s.path.bridges??=[]).push({i:s.i,at,bulge,from:s.h?[a,s.axis]:[s.axis,a],to:s.h?[b,s.axis]:[s.axis,b]});
  const lo=Math.min(tip,s.axis),hi=Math.max(tip,s.axis);
  placed.push(s.h?{l:at-half,r:at+half,t:lo,b:hi}:{t:at-half,b:at+half,l:lo,r:hi});
 }
}

export function routeVertices(path){
 if(!path.bridges)return path.points;
 const out=[];
 for(const [i,a] of path.points.entries()){
  out.push(a);
  const group=path.bridges.filter(b=>b.i===i);
  if(!group.length)continue;
  const b=path.points[i+1],dir=Math.sign(b[0]-a[0]||b[1]-a[1]);
  for(const j of group.sort((p,q)=>dir*(p.at-q.at)))out.push([...j.from,j.bulge],j.to);
 }
 return out;
}

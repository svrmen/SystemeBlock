// Screen-space callouts for a perspective projection. Only the reference is
// printed. Dense groups of identical sensors share a nearby callout at overview zoom.
const overlaps=(a,b,g=0)=>a.x<b.x+b.w+g&&a.x+a.w+g>b.x&&a.y<b.y+b.h+g&&a.y+a.h+g>b.y;
export function labelLayout(targets,width,height,measure,blocked=[]){
 const inside=(a)=>a.x>=5&&a.y>=5&&a.x+a.w<=width-5&&a.y+a.h<=height-5;
 const fixed=targets.map(t=>({x:t.x-6,y:t.y-6,w:12,h:12})).concat(blocked);
 const priority=t=>t.focus?0:t.kind==='busduct'?1:t.kind==='before'||t.kind==='after'?2:3;
 const active=targets.filter(t=>t.ref&&t.x>=0&&t.x<=width&&t.y>=0&&t.y<=height);
 const dense=active.length>Math.max(7,width*height/39000);
 const placed=[],used=new Set();
 const work=active.slice().sort((a,b)=>priority(a)-priority(b)||a.y-b.y||a.x-b.x);
 // Give each distinct reference a chance before adding repeating labels.
 const unique=[],rest=[];
 for(const a of work){if(!used.has(a.ref))unique.push(a);else rest.push(a);used.add(a.ref)}
 for(const a of unique.concat(rest)){
  const w=Math.ceil(measure(a.ref))+13,h=19;
  if(!a.focus&&dense&&placed.some(p=>p.ref===a.ref&&Math.hypot(p.ax-a.x,p.ay-a.y)<Math.max(100,Math.min(width,height)*.26)))continue;
  const above=a.kind==='before'||a.kind==='busduct'?-1:1,side=a.x>width*.74?-1:1;
  const candidates=[];
  // Keep the 90° turn, flange and vertical drops between the two callouts clear.
  if(a.lateral||a.kind==='busduct'){
   for(const dist of [44,68,95])for(const s of [side,-side]){
    candidates.push([a.x+s*dist-(s<0?w:0),a.y-h/2]);
   }
  }
  for(const dist of (a.focus?[15,30,51,75,105,145,192]:[15,30,51])){
   for(const v of [above,-above]){
    candidates.push([a.x-w/2,a.y+v*dist-(v<0?h:0)]);
    for(const s of [side,-side])candidates.push([a.x+s*dist-(s<0?w:0),a.y+v*(dist*.74)-(v<0?h:0)]);
   }
   for(const s of [side,-side])candidates.push([a.x+s*dist-(s<0?w:0),a.y-h/2]);
  }
  for(const [x,y] of candidates){
   const b={x:Math.round(x),y:Math.round(y),w,h,ax:a.x,ay:a.y,ref:a.ref,id:a.id,conditional:a.conditional,focus:a.focus};
   if(!inside(b)||fixed.some(t=>overlaps(b,t,2))||placed.some(t=>overlaps(b,t,5)))continue;
   placed.push(b);break;
  }
 }
 return placed;
}
export function drawCallouts(ctx,items){
 ctx.save();ctx.font='600 11px "Segoe UI",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 for(const {x,y,w,h,ax,ay} of items){
  const px=Math.max(x+3,Math.min(x+w-3,ax)),py=Math.max(y+2,Math.min(y+h-2,ay));
  const dist=Math.max(1,Math.hypot(px-ax,py-ay));
  ctx.beginPath();ctx.moveTo(ax+6*(px-ax)/dist,ay+6*(py-ay)/dist);ctx.lineTo(px,py);
  ctx.strokeStyle='#ffffffed';ctx.lineWidth=2.8;ctx.stroke();
  ctx.strokeStyle='#61737a';ctx.lineWidth=1;ctx.stroke();
 }
 for(const {x,y,w,h,ref} of items){
  const ink='#26343b';
  ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x+.5,y+.5,w,h,4);else ctx.rect(x+.5,y+.5,w,h);
  ctx.fillStyle='#ffffff';ctx.fill();
  ctx.strokeStyle='#809096';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle=ink;ctx.fillText(ref,x+w/2+.5,y+h/2+.5);
 }
 ctx.restore();
}

// Mouse navigation shared by scheme, layout, survey and smart views.
// The latter have a scrollable virtual border so the pointer stays anchored
// even when the paper is smaller than the screen on one or both axes.
export function drawingViewport(surface, geometry, camera, signal, overview=false, {onScale, inset=32, reading}={}) {
 const drawing=surface.querySelector('.zoom-drawing');
 const floating=surface.classList.contains('sf-canvas');
 const fitWidth=()=>Math.max(1,surface.clientWidth-inset)/geometry.width;
 const fitHeight=()=>Math.max(1,surface.clientHeight-inset)/geometry.height;
 const fitScale=()=>Math.min(reading?1.5:1,fitWidth(),fitHeight());
 // Wide boards can shrink legends to a few pixels. Start at the left of the
 // row, using the available height. Full sheet remains a separate explicit fit.
 function readingScale(){
  if(reading==='survey')return Math.max(1,Math.min(1.15,fitWidth()));
  // A dense sheet must not make QF designations unreadable. Full fit remains explicit.
  return Math.max(fitScale(),reading==='layout'?.26:1.04,Math.min(reading==='layout'?.32:1.12,fitHeight()));
 }
 const paint=()=>{drawing.style.width=(geometry.width*camera.scale)+'px';onScale?.(camera.scale);};
 const room=()=>{
  if(floating)drawing.style.margin=Math.max(40,surface.clientHeight-46)+'px '+Math.max(40,surface.clientWidth-46)+'px';
 };
 const center=()=>{
  const canvas=surface.getBoundingClientRect(),paper=drawing.getBoundingClientRect();
  surface.scrollTo(surface.scrollLeft+paper.left+paper.width/2-canvas.left-surface.clientWidth/2,
   surface.scrollTop+paper.top+paper.height/2-canvas.top-surface.clientHeight/2);
 };
 let size=[surface.clientWidth,surface.clientHeight],pan=null;
 function remember() {
  camera.x=surface.scrollLeft;camera.y=surface.scrollTop;
  if(floating){
   const canvas=surface.getBoundingClientRect(),paper=drawing.getBoundingClientRect();
   camera.cx=(canvas.left+surface.clientWidth/2-paper.left)/camera.scale;
   camera.cy=(canvas.top+surface.clientHeight/2-paper.top)/camera.scale;
  }
 }
 function restore(){
  room();
  if(floating&&camera.mode!=='manual'){
   camera.scale=camera.mode==='wide'?Math.min(3.5,fitWidth()):fitScale();
   paint();center();
  }else if(floating&&Number.isFinite(camera.cx)&&Number.isFinite(camera.cy)){
   paint();
   const canvas=surface.getBoundingClientRect(),paper=drawing.getBoundingClientRect();
   surface.scrollTo(surface.scrollLeft+paper.left+camera.cx*camera.scale-canvas.left-surface.clientWidth/2,
    surface.scrollTop+paper.top+camera.cy*camera.scale-canvas.top-surface.clientHeight/2);
  }else{
   if(reading&&camera.mode==='read')camera.scale=readingScale();
   else if(reading&&camera.mode==='fit')camera.scale=fitScale();
   else if(reading&&camera.mode==='wide')camera.scale=Math.min(3.5,fitWidth());
   paint();
   // On a wide board the first feeder bank may be well below the title.
   // Set only the initial origin. Panning, explicit fit and saved views keep priority.
   if(reading==='scheme'&&camera.mode==='read'&&camera.y==null){
    const width=surface.clientWidth/camera.scale;
    const labels=(geometry.shapes||[]).filter(s=>s.type==='text'&&s.layer==='NAME'&&s.id&&s.x>=0&&s.x<width);
    const first=labels.reduce((best,s)=>!best||s.x<best.x?s:best,null);
    if(first)camera.y=Math.max(0,Math.min(geometry.height*camera.scale+inset-surface.clientHeight,first.y*camera.scale-.42*surface.clientHeight));
   }
   surface.scrollTo(camera.x||0,camera.y||0);
  }
  remember();
 }
 if(reading&&camera.scale==null)camera.mode='read';
 camera.scale??=overview?fitScale():Math.max(.88,Math.min(1,fitWidth()));
 restore();

 function zoom(scale,clientX,clientY) {
  const rect=drawing.getBoundingClientRect();
  const ratio=scale/camera.scale;
  const x=(clientX-rect.left)*ratio,y=(clientY-rect.top)*ratio;
  camera.scale=scale;
  if(floating||reading)camera.mode='manual';
  paint();
  const resized=drawing.getBoundingClientRect();
  surface.scrollTo(surface.scrollLeft+resized.left+x-clientX,surface.scrollTop+resized.top+y-clientY);
 }
 function step(factor,clientX,clientY) {
  const min=Math.min(.3,fitScale());
  zoom(Math.min(3.5,Math.max(min,camera.scale*factor)),clientX,clientY);
 }
 function fit(wide=false){
  if(floating){camera.mode=wide?'wide':'fit';restore();return;}
  if(reading)camera.mode=wide?'wide':'fit';
  camera.scale=wide?Math.min(3.5,fitWidth()):fitScale();paint();surface.scrollTo(0,0);remember();
 }
 if((floating||reading)&&typeof ResizeObserver!=='undefined'){
  // Width can change a scrollbar and thus the observed height. Paint after
  // observer delivery, not inside it; that would create a ResizeObserver loop.
  let resizeFrame=0;
  const observer=new ResizeObserver(()=>{
   if(resizeFrame||signal.aborted)return;
   resizeFrame=requestAnimationFrame(()=>{
    resizeFrame=0;
    if(!surface.isConnected||signal.aborted)return;
    const next=[surface.clientWidth,surface.clientHeight];
    if(size[0]===next[0]&&size[1]===next[1])return;
    size=next;
    if(size[0]&&size[1])restore();
   });
  });
  observer.observe(surface);
  signal.addEventListener('abort',()=>{observer.disconnect();cancelAnimationFrame(resizeFrame);},{once:true});
 }
 surface.addEventListener('scroll',remember,{passive:true,signal});
 surface.addEventListener('wheel',event=>{
  if (!event.deltaY||event.shiftKey) return;
  event.preventDefault();
  const units=event.deltaMode===1?16:event.deltaMode===2?surface.clientHeight:1;
  const delta=Math.min(240,Math.max(-240,event.deltaY*units));
  step(Math.exp(-delta*.002),event.clientX,event.clientY);
  remember();
 },{passive:false,signal});
 // On a smart drawing, leave a short click with its original SVG target.
 // Capture only when the user has really started dragging the sheet.
 let suppressClick=false;
 if(floating)surface.addEventListener('click',event=>{
  if(suppressClick&&event.detail!==0){event.preventDefault();event.stopPropagation();}
  suppressClick=false;
 },{capture:true,signal});
 function grab(){
  surface.setPointerCapture(pan.pointer);
  surface.classList.add('is-panning');
  pan.active=true;
 }
 surface.addEventListener('pointerdown',event=>{
  if(pan||event.button!==1&&!(floating&&event.button===0))return;
  suppressClick=false;
  pan={pointer:event.pointerId,x:event.clientX,y:event.clientY,left:surface.scrollLeft,top:surface.scrollTop};
  if(event.button===1){event.preventDefault();grab();}
 },{signal});
 surface.addEventListener('pointermove',event=>{
  if (event.pointerId!==pan?.pointer) return;
  const dx=event.clientX-pan.x,dy=event.clientY-pan.y;
  if(!pan.active){
   if(Math.hypot(dx,dy)<4)return;
   grab();
   suppressClick=true;
  }
  if(floating)camera.mode='manual';
  surface.scrollTo(pan.left-dx,pan.top-dy);
 },{signal});
 surface.addEventListener('pointerleave',()=>{if(pan&&!pan.active)pan=null;},{signal});
 const stop=()=>{pan=null;surface.classList.remove('is-panning');remember();};
 for (const type of ['pointerup','pointercancel','lostpointercapture']) surface.addEventListener(type,event=>{
  if (event.pointerId===pan?.pointer) stop();
 },{signal});
 surface.addEventListener('auxclick',event=>{if(event.button===1)event.preventDefault();},{signal});
 signal.addEventListener('abort',()=>surface.classList.remove('is-panning'),{once:true});
 return {
  step(factor){const rect=surface.getBoundingClientRect();step(factor,rect.left+rect.width/2,rect.top+rect.height/2);remember();},
  fit,
 };
}

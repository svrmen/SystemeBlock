// Keep the point under the pointer fixed while changing the drawing scale.
export function drawingViewport(surface, geometry, camera, signal, overview=false) {
 const drawing=surface.querySelector('.zoom-drawing');
 const fitWidth=()=>Math.max(1,surface.clientWidth-32)/geometry.width;
 const paint=()=>{drawing.style.width=`${geometry.width*camera.scale}px`;};
 const fitScale=()=>Math.min(1,fitWidth(),Math.max(1,surface.clientHeight-32)/geometry.height);
 camera.scale??=overview?fitScale():Math.max(.88,Math.min(1,fitWidth()));
 paint();
 surface.scrollTo(camera.x||0,camera.y||0);

 function zoom(scale,clientX,clientY) {
  const rect=drawing.getBoundingClientRect();
  const ratio=scale/camera.scale;
  const x=(clientX-rect.left)*ratio,y=(clientY-rect.top)*ratio;
  camera.scale=scale;
  paint();
  const resized=drawing.getBoundingClientRect();
  surface.scrollTo(surface.scrollLeft+resized.left+x-clientX,surface.scrollTop+resized.top+y-clientY);
 }
 function step(factor,clientX,clientY) {
  const min=Math.min(.3,fitScale());
  zoom(Math.min(3.5,Math.max(min,camera.scale*factor)),clientX,clientY);
 }

 function remember() {
  camera.x=surface.scrollLeft;
  camera.y=surface.scrollTop;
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

 let pan=null;
 surface.addEventListener('pointerdown',event=>{
  if (event.button!==1) return;
  event.preventDefault();
  pan={pointer:event.pointerId,x:event.clientX+surface.scrollLeft,y:event.clientY+surface.scrollTop};
  surface.setPointerCapture(event.pointerId);
  surface.classList.add('is-panning');
 },{signal});
 surface.addEventListener('pointermove',event=>{
  if (event.pointerId!==pan?.pointer) return;
  surface.scrollTo(pan.x-event.clientX,pan.y-event.clientY);
 },{signal});
 const stop=()=>{pan=null;surface.classList.remove('is-panning');remember();};
 for (const type of ['pointerup','pointercancel','lostpointercapture']) surface.addEventListener(type,event=>{
  if (event.pointerId===pan?.pointer) stop();
 },{signal});
 surface.addEventListener('auxclick',event=>{if(event.button===1)event.preventDefault();},{signal});
 signal.addEventListener('abort',()=>surface.classList.remove('is-panning'),{once:true});

 return {
  step(factor){const rect=surface.getBoundingClientRect();step(factor,rect.left+rect.width/2,rect.top+rect.height/2);remember();},
  fit(){camera.scale=fitScale();paint();surface.scrollTo(0,0);remember();},
 };
}

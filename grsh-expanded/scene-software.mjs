// Compact 3D renderer for machines without WebGL2. The z buffer comes from the
// very same project-space solids as the WebGL scene, never from a screenshot.
import {buildCabinetView} from './core.mjs';
import {withDoorMeters} from './smart-pm-drawing.mjs';
import {modularAuxGeometry} from './smart-modular.mjs';
import {opposedPreview} from './opposed-preview.mjs';
import {plastrons} from './plastrons.mjs';
const palette={frame:0xb1bfc5,plinth:0x374850,roof:0xc2cbcd,vent:0x45535b,door:0xd9dfdc,back:0xdde5e7,cable:0x42494d,plate:0xa9bbc0,copper:0xda8743,device:0x3c474d,modular:0xf8faf8,lever:0x234960,upstream:0x899aa3,avrDisplay:0x293d44,avrSwitch:0x32424b,avrControl:0x35424a,avrRail:0xa3b5bb,avrRed:0xd44940,avrGreen:0x189b74,dinRail:0xbfcacf,pmBody:0x434d52,pmBezel:0x222b31,pmScreen:0x9bd5c3,pmLed:0x11a67d,pmButton:0xb0c3c6,ifm:0x222d35,plastron:0xe1e7e5,mcbAux:0xe8edeb};
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function cut(x,y,w,h,holes=[]){
 // Remove apertures as non-overlapping rectangles, leaving actual openings.
 let pieces=[[x-w/2,y-h/2,x+w/2,y+h/2]];
 for(const k of holes){
  pieces=pieces.flatMap(([l,b,r,t])=>{
   const a=Math.max(l,x+k.x-k.w/2),c=Math.min(r,x+k.x+k.w/2);
   const v=Math.max(b,y+k.y-k.h/2),u=Math.min(t,y+k.y+k.h/2);
   if(a>=c||v>=u)return [[l,b,r,t]];
   return [[l,b,a,t],[c,b,r,t],[a,b,c,v],[a,u,c,t]].filter(([l,b,r,t])=>r>l&&t>b);
  });
 }
 return pieces.map(([l,b,r,t])=>({x:(l+r)/2,y:(b+t)/2,w:r-l,h:t-b}));
}
function blocks(p,g,mode,cover,open,opposed){
 const source=opposed?.solids||g.solids,solids=[];
 const doors=source.filter(s=>s.category==='door');
 function push(b){
  if(!(b.w>0&&b.h>0&&b.dep>0))return;
  if(opposed){
   const section=b.previewSection||(b.x>=opposed.cut?2:1);
   const [x,y,z]=opposed.transform(section,b.x,b.y,b.z);
   b={...b,x,y,z:-z};
  }
  solids.push(b);
 }
 for(const b of source){
  if(mode==='bus'&&!['copper','frame','roof'].includes(b.category))continue;
  if(mode==='inside'&&(b.doorMounted||['door','back'].includes(b.category)))continue;
  if(b.category==='door'||b.doorMounted){
   const parent=b.doorMounted?doors.find(d=>d.id===b.id&&d.part==='main'&&(b.doorY==null||d.y===b.doorY)):b;
   if(parent&&open.has(parent)){
    const hinge=parent.x-parent.w/2,dx=b.x-hinge;
    push({...b,x:hinge+b.z-parent.z,z:parent.z-dx,w:b.dep,dep:b.w});
    continue;
   }
   if(mode==='cutaway'&&b.category==='door'&&b.part==='main'&&!b.individual){
    for(const piece of cut(b.x,b.y,b.w,b.h,[{x:0,y:0,w:b.w*.66,h:b.h*.88}]))push({...b,...piece,door:b});
    continue;
   }
  }
  push(b);
  if(b.category==='avrControl'&&!b.motorMount){
   const face=b.z-b.dep/2;
   push({...b,y:b.y+27,z:face-1,w:b.w-3,h:6,dep:2,category:'avrGreen'});
   push({...b,y:b.y-2,z:face-1.5,w:b.w*.68,h:25,dep:3,category:b.avrRow===0?'pmScreen':'lever'});
  }
  if(b.category==='device'){
   const near=b.z-b.dep/2;
   push({...b,category:'lever',x:b.x,y:b.y,z:near-1,w:b.w*.62,h:b.h*.54,dep:2});
   push({...b,category:'avrGreen',x:b.x,y:b.y+b.h*.16,z:near-2.5,w:b.w*.45,h:Math.max(1,b.h*.04),dep:1});
   for(const a of modularAuxGeometry(b))push(a);
  }
  if(b.category==='door')push({...b,category:'vent',door:b,x:b.x+b.w/2-24,y:b.y,z:b.z-8,w:12,h:Math.min(100,b.h*.4),dep:13});
 }
 if(cover&&mode!=='bus')for(const b of plastrons(g))for(const r of cut(b.x,b.y,b.w,b.h,b.holes))push({...b,...r});
 if(opposed)for(let i=1;i<opposed.path.length;i++){
  const [x,y,z]=opposed.path[i-1],[u,v,w]=opposed.path[i];
  solids.push({category:'plate',x:(x+u)/2,y:(y+v)/2,z:-(z+w)/2,w:Math.abs(u-x)+180,h:Math.abs(y-v)+180,dep:Math.abs(w-z)+180});
 }
 return solids;
}
const faceIndices=[
 [[0,2,6,4],[1,3,7,5]],[[0,1,5,4],[2,3,7,6]],[[0,1,3,2],[4,5,7,6]]
];
const shade=(color,l)=>[color>>16,(color>>8)&255,color&255].map(n=>Math.min(255,Math.round(n*l)));
function triangle(img,depth,ids,id,a,b,c,rgb){
 const {width:w,height:h,data}=img;
 const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),x1=Math.min(w-1,Math.ceil(Math.max(a.x,b.x,c.x)));
 const y0=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),y1=Math.min(h-1,Math.ceil(Math.max(a.y,b.y,c.y)));
 if(x1<x0||y1<y0)return;
 const u=b.x-a.x,v=b.y-a.y,s=c.x-a.x,t=c.y-a.y,det=u*t-v*s;
 if(Math.abs(det)<.001)return;
 const ux=t/det,uy=-s/det,vx=-v/det,vy=u/det,db=b.z-a.z,dc=c.z-a.z;
 for(let y=y0;y<=y1;y++){
  let h0=(x0+.5-a.x)*ux+(y+.5-a.y)*uy,h1=(x0+.5-a.x)*vx+(y+.5-a.y)*vy;
  for(let x=x0,i=y*w+x0;x<=x1;x++,i++,h0+=ux,h1+=vx){
   if(h0<-.00001||h1<-.00001||h0+h1>1.00001)continue;
   const z=a.z+db*h0+dc*h1;
   if(z>depth[i])continue;
   depth[i]=z;ids[i]=id;
   const k=i*4;data[k]=rgb[0];data[k+1]=rgb[1];data[k+2]=rgb[2];data[k+3]=255;
  }
 }
}
export function createScene(container,p,onSelect,mode='inside',showLabels=false,showPlastrons=false,options={}){
 const g=withDoorMeters(p,buildCabinetView(p)),opp=options.opposed?opposedPreview(p,g,options.aisle):null;
 const actual=opp?.bounds||g,dims=actual,center={x:dims.width/2,y:dims.height/2,z:opp?-opp.gap/2:g.depth/2};
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw Error('Для отрисовки нужен Canvas 2D.');
 canvas.dataset.renderer='software';canvas.style.touchAction='none';canvas.style.cursor='grab';
 canvas.setAttribute('aria-label','Объёмная модель НКУ · вращение и масштабирование');
 const note=document.createElement('div');note.className='loading';note.style.pointerEvents='none';
 note.textContent='Габаритная 3D-модель НКУ · '+[actual.width,actual.height,actual.depth].join(' × ')+' мм';
 container.append(canvas,note);
 const open=new Set(),devs=new Map(p.devices.map(d=>[d.id,d]));
 let yaw=.43,pitch=.30,zoom=1,panX=0,panY=0,alive=true,ids,frame,shapes,ratio=1;
 const rebuild=()=>{shapes=blocks(p,g,mode,showPlastrons,open,opp)};
 function render(){
  if(!alive)return;
  frame=0;
  const w=canvas.width,h=canvas.height,co=Math.cos(yaw),si=Math.sin(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  const W=dims.width*Math.abs(co)+dims.depth*Math.abs(si);
  const H=dims.height*Math.abs(cp)+(dims.width*Math.abs(si)+dims.depth*Math.abs(co))*Math.abs(sp);
  const scale=zoom*Math.min(w/Math.max(W,1)*.92,h/Math.max(H,1)*.81);
  const project=(x,y,z)=>{
    x-=center.x;y-=center.y;z-=center.z;
    return {x:w/2+panX*ratio+scale*(x*co+z*si),y:h/2+panY*ratio-scale*(cp*y+sp*(z*co-x*si)),z:cp*(z*co-x*si)-sp*y};
  };
  const img=ctx.createImageData(w,h),depth=new Float32Array(w*h).fill(Infinity);
  ids=new Int32Array(w*h);
  const bg=new Uint32Array(img.data.buffer);bg.fill(0xfff3efeb);
  const lights=[.79,1.095,.99],view=[si*cp,sp,-co*cp];
  const labels=[];
  for(let j=0;j<shapes.length;j++){
    const b=shapes[j],color=palette[b.category==='device'&&b.modular?'modular':b.category]??palette.frame;
    const points=Array.from({length:8},(_,i)=>project(b.x+((i&1)-.5)*b.w,b.y+(((i>>1)&1)-.5)*b.h,b.z+(((i>>2)&1)-.5)*b.dep));
    for(let k=0;k<3;k++){
     if(Math.abs(view[k])<1e-6)continue;
     const [a,c,d,e]=faceIndices[k][view[k]>0?1:0].map(i=>points[i]);
     const rgb=shade(color,lights[k]);
     triangle(img,depth,ids,j+1,a,c,d,rgb);triangle(img,depth,ids,j+1,a,d,e,rgb);
    }
    if(showLabels&&b.category==='avrControl'&&b.avrRow===0&&b.avrIndex===2)labels.push([project(b.x,b.y+b.h/2,b.z-b.dep/2),'АВР · '+(g.avrPanel?.label||p.survey?.avrType||'SystemePLC'),j+1]);
    if(showLabels&&b.category==='device'&&devs.has(b.id))labels.push([project(b.x,b.y+b.h/2,b.z-b.dep/2),devs.get(b.id).name,j+1]);
  }
  for(let i=w;i<ids.length;i++){
   if(!ids[i]||ids[i]===ids[i-w]&&ids[i]===ids[i-1])continue;
   const k=i*4;for(let j=0;j<3;j++)img.data[k+j]*=.76;
  }
  ctx.putImageData(img,0,0);
  ctx.font='600 '+Math.max(9,Math.round(11*ratio))+'px Segoe UI, sans-serif';ctx.textAlign='center';
  const occupied=[];
  for(const [a,name,id] of labels){
   const x=Math.floor(a.x),y=Math.floor(a.y);
   if(x<0||x>=w||y<0||y>=h||![ids[y*w+x],ids[(y+1)*w+x],ids[(y+2)*w+x]].includes(id))continue;
   const width=ctx.measureText(name).width+8*ratio;
   if(occupied.some(r=>Math.abs(x-r.x)<(r.width+width)/2&&Math.abs(y-r.y)<17*ratio))continue;
   occupied.push({x,y,width});ctx.fillStyle='#f9ffffee';ctx.fillRect(x-width/2,y-15*ratio,width,15*ratio);
   ctx.fillStyle='#16464e';ctx.fillText(name,x,y-4*ratio);
  }
 }
 const schedule=()=>{if(alive&&!frame)frame=requestAnimationFrame(render)};
 const resize=()=>{
  const w=container.clientWidth,h=container.clientHeight;
  if(w<1||h<1)return;
  ratio=Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(2100000/(w*h)));
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  schedule();
 };
 const changeDoors=(obj=null)=>{
  const doors=(opp?.solids||g.solids).filter(b=>b.category==='door');
  const targets=obj?[obj]:doors;
  const opening=targets.some(b=>!open.has(b));
  for(const d of targets)opening?open.add(d):open.delete(d);
  rebuild();schedule();
 };
 let grab=null;
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onpointerdown=e=>{
  if(grab)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
  grab={x:e.clientX,y:e.clientY,yaw,pitch,panX,panY,button:e.button,id:e.pointerId};
 };
 canvas.onpointermove=e=>{
  if(grab?.id!==e.pointerId)return;
  const x=e.clientX-grab.x,y=e.clientY-grab.y;
  if(grab.button===0){yaw=grab.yaw+x*.008;pitch=clamp(grab.pitch+y*.007,-Math.PI/2,Math.PI/2);}
  else{panX=grab.panX+x;panY=grab.panY+y;}
  schedule();
 };
 canvas.onlostpointercapture=canvas.onpointercancel=()=>{grab=null;canvas.style.cursor='grab'};
 canvas.onpointerup=e=>{
  if(grab?.id!==e.pointerId)return;
  const click=grab.button===0&&Math.hypot(e.clientX-grab.x,e.clientY-grab.y)<4;
  grab=null;canvas.style.cursor='grab';
  if(click&&ids){
   const r=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*ratio),y=Math.floor((e.clientY-r.top)*ratio);
   const b=shapes[ids[x+y*canvas.width]-1];
   if(b?.door||b?.category==='door')changeDoors(b.door||b);
   else if(b?.id&&(devs.has(b.id)||devs.has(b.deviceId)||p.columns.some(c=>c.id===b.id)))onSelect(b.motorTarget||b.deviceId||b.id);
  }
 };
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  const next=clamp(zoom*Math.exp(-e.deltaY*.0011),.1,30);
  panX=x-(x-panX)*next/zoom;panY=y-(y-panY)*next/zoom;zoom=next;schedule();
 },{passive:false});
 const observer=new ResizeObserver(resize);observer.observe(container);rebuild();resize();
 return {
  view(type){zoom=1;panX=panY=0;yaw=type==='iso'?.43:0;pitch=type==='top'?Math.PI/2:type==='iso'?.30:0;schedule();},
  setLabels(value){showLabels=value;schedule();},
  setPlastrons(value){showPlastrons=value;rebuild();schedule();},
  toggleDoors(){changeDoors();},
  png(){if(frame){cancelAnimationFrame(frame);render();}return canvas.toDataURL('image/png');},
  dispose(){alive=false;if(frame)cancelAnimationFrame(frame);observer.disconnect();container.replaceChildren();ids=null;shapes=[];}
 };
}

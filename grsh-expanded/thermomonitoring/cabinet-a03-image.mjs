// WebGL and software projection use the same local vector original, sized for close inspection.
import {a03Asset} from './cabinet-a03.mjs';
const images=new Map();
export function a03FaceImage(key,ready){
 if(!images.has(key)){
  const a=a03Asset(key);if(!a)throw Error('Неизвестный вид шкафа A03.');
  const img=new Image(),svg=a.markup.trim().replace(/<svg\b[^>]*>/,m=>m.replace(/\bwidth="[^"]*"/,'width="1280"').replace(/\bheight="[^"]*"/,'height="'+Math.round(1280*a.h/a.w)+'"'));
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);images.set(key,img);
 }
 const img=images.get(key);if(!img.complete&&ready)img.addEventListener('load',ready,{once:true});return img;
}
export function a03ProjectFace(ctx,p,img){
 if(!img?.complete||!img.naturalWidth)return;
 const [bl,br,tr,tl]=p;
 const dx1=tr[0]-br[0],dx2=bl[0]-br[0],dx3=tl[0]-tr[0]+br[0]-bl[0];
 const dy1=tr[1]-br[1],dy2=bl[1]-br[1],dy3=tl[1]-tr[1]+br[1]-bl[1],det=dx1*dy2-dx2*dy1;
 if(Math.abs(det)<.01)return;
 const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 const ax=tr[0]*(1+g)-tl[0],bx=bl[0]*(1+h)-tl[0],ay=tr[1]*(1+g)-tl[1],by=bl[1]*(1+h)-tl[1];
 const point=(u,v)=>{const k=1/(u*g+v*h+1);return [(ax*u+bx*v+tl[0])*k,(ay*u+by*v+tl[1])*k]};
 // Approximate the true projective map by small affine patches instead of shearing
 // the whole door at one diagonal. Original straight CAD runs stay visually straight.
 const width=Math.max(Math.hypot(tr[0]-tl[0],tr[1]-tl[1]),Math.hypot(bl[0]-tl[0],bl[1]-tl[1]));
 const n=Math.max(1,Math.min(14,Math.ceil(Math.sqrt((Math.abs(g)+Math.abs(h))*width/1.2)))),w=img.naturalWidth/n,d=img.naturalHeight/n;
 function tri(a,b,c,flip,i,j){
  ctx.save();ctx.beginPath();
  const mx=(a[0]+b[0]+c[0])/3,my=(a[1]+b[1]+c[1])/3;
  const grow=p=>{const x=p[0]-mx,y=p[1]-my,k=.45/Math.max(1,Math.hypot(x,y));return [p[0]+x*k,p[1]+y*k]};
  ctx.moveTo(...grow(a));ctx.lineTo(...grow(b));ctx.lineTo(...grow(c));ctx.closePath();ctx.clip();
  if(!flip)ctx.transform(b[0]-a[0],b[1]-a[1],c[0]-a[0],c[1]-a[1],a[0],a[1]);
  else ctx.transform(a[0]-b[0],a[1]-b[1],a[0]-c[0],a[1]-c[1],b[0]+c[0]-a[0],b[1]+c[1]-a[1]);
  // Use slightly extended neighboring source data to close antialias seams.
  const du=Math.min(.025,1.25/Math.min(w,d));
  const l=Math.max(-i,-du),t=Math.max(-j,-du),r=Math.min(n-i,1+du),b0=Math.min(n-j,1+du);
  ctx.drawImage(img,(i+l)*w,(j+t)*d,(r-l)*w,(b0-t)*d,l,t,r-l,b0-t);ctx.restore();
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=point(i/n,j/n),b=point((i+1)/n,j/n),c=point(i/n,(j+1)/n),e=point((i+1)/n,(j+1)/n);tri(a,b,c,false,i,j);tri(e,c,b,true,i,j)}
}

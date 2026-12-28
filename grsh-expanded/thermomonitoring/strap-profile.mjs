// SM01001: sensor-orientation.json and the native body envelope in sensors.json.
// The strip remains a schematic check, not an approved fastening or clearance.
export const tape01001={widthMm:8,thicknessMm:.2,slotHeightMm:5.2,tangentOffsetMm:0,exitHalfWidthMm:10.646,minRecommendedBusSectionMm:[25,3]};
export const contactGap=.05;
export function strapPath(w,d,s){
 const half=w/2+s.thicknessMm/2+.24,gap=s.thicknessMm/2+.24,slot=s.slotHeightMm+contactGap,exit=s.exitHalfWidthMm;
 return [[-half,gap],[-exit,slot],[exit,slot],[half,gap],[half,-d-gap],[-half,-d-gap],[-half,gap]];
}

// Axis-aligned copper from the live NKU. Compare the same segment envelopes
// as renderer-mount without relying on WebGL or on a finished frame.
export function reviewStrap(mount,copper){
 const {busWidthMm:w,busThicknessMm:d,center:c,normal,tangent}=mount;
 const s=tape01001,t=tangent?.findIndex(v=>Math.abs(v)===1);
 if(!(w>=s.minRecommendedBusSectionMm[0]&&d>=s.minRecommendedBusSectionMm[1]))return 'below-recommended-section';
 if((t!==0&&t!==1)||Math.abs(normal?.[2])!==1)return 'unverified';
 const u=1-t,uv=strapPath(w,d,s);
 for(let i=1;i<uv.length;i++){
  const [a,b]=uv[i-1],[x,y]=uv[i],len=Math.hypot(x-a,y-b);
  const mid=c.slice(),half=[0,0,0];
  mid[u]+=(a+x)/2;mid[2]+=(b+y)*normal[2]/2;
  half[t]=s.widthMm/2;
  half[u]=(Math.abs(x-a)+s.thicknessMm*Math.abs(y-b)/len)/2;
  half[2]=(Math.abs(y-b)+s.thicknessMm*Math.abs(x-a)/len)/2;
  if(copper.some(({box})=>mid.every((v,k)=>Math.min(v+half[k],box.max[k])-Math.max(v-half[k],box.min[k])>.09)))return 'collision-with-copper';
 }
 return 'schematic-strap-no-clasp';
}

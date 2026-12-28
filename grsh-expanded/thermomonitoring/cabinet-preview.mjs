import {A03_B0} from './cabinet-a03.mjs';
// Visual-only solids for the separate thermomonitoring wall cabinet. The stock
// electrical geometry is never changed. Plan dimensions and part coordinates come from cabinet-plan.mjs.
const finite=v=>Number.isFinite(Number(v));const color=(x,fallback)=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x)?x:fallback;
export function thermalCabinetPreview(plan,boardWidth,boardHeight=2300){
 const solids=[],cabinetPlacements=[];let displayWidth=Number(boardWidth)||0;
 if(!plan?.enabled||!Array.isArray(plan.cabinets))return {solids,cabinetPlacements,displayWidth};
 const base=displayWidth+300,anchorY=Math.min(1000,Math.max(300,(Number(boardHeight)||2300)-700));
 for(const [index,c] of plan.cabinets.entries()){
  if(c.ref!==A03_B0)continue; // No substitute geometry for a variant that has not been selected.
  const w=Number(c.width),h=Number(c.height),d=Number(c.depth);if(![w,h,d].every(v=>Number.isFinite(v)&&v>0))continue;
  const x0=base+(finite(c.x)?Number(c.x):index*(w+40)),y0=anchorY+(finite(c.y)?-Number(c.y):0),top=y0+h;
  displayWidth=Math.max(displayWidth,x0+w);
  const id='thermocabinet:'+String(c.id||index),t=2.5;
  const box=(suffix,x,y,z,W,H,D,layer,category,hex,extra={})=>{
   if(![x,y,z,W,H,D].every(Number.isFinite)||W<=0||H<=0||D<=0)return;
   solids.push({id:id+':'+suffix,thermoCabinet:true,thermoLayer:layer,category,color:hex,x,y,z,w:W,h:H,dep:D,...extra})
  };
  // Sheet thickness and relief are schematic display details, not manufacturing dimensions.
  const shell='#adb9bb',door='#d1d8d6';
  box('rear',x0+w/2,y0+h/2,d-t/2,w,h,t,'frame','frame',shell);
  box('left',x0+t/2,y0+h/2,d/2,t,h,d,'frame','frame',shell);
  box('right',x0+w-t/2,y0+h/2,d/2,t,h,d,'frame','frame',shell);
  box('bottom',x0+w/2,y0+t/2,d/2,w,t,d,'frame','frame',shell);
  box('top',x0+w/2,top-t/2,d/2,w,t,d,'frame','frame',shell);
  // The supplier supplied orthogonal CAD views, not a 3D assembly. Apply their actual
  // projections to the matching surveyed faces; do not extrude invented components.
  box('door',x0+w/2,y0+h/2,t/2,w,h,t,'door','door',door,{a03View:'DOOR',thermoPart:true});
  box('plate',x0+w/2,y0+h/2,d-t-2,w,h,t,'inside','device','#eceeed',{a03View:'PLATE',thermoPart:true});
  cabinetPlacements.push({id,ref:String(c.ref||''),name:String(c.name||'Шкаф термомониторинга'),width:w,height:h,depth:d,x:x0,y:y0,z:0});
 }
 return {solids,cabinetPlacements,displayWidth}
}
export const cabinetSolidVisible=(b,mode)=>mode==='bus'?b.thermoLayer==='frame':mode==='closed'?b.thermoLayer!=='inside':b.thermoLayer!=='door';

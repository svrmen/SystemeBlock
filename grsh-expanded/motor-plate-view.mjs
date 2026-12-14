import {markMotorCad,motorCad} from './motor-cad-blocks.mjs';
import {mainFrameX} from './cabinet-routing.mjs';
import {motorPlate,motorByRef} from './motor-chain.mjs';

// The same input envelopes drive the elevation, mounting detail, smart
// projection, 3D and DXF. Icons are schematic; they are not hole patterns.
const clean=s=>String(s??'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim();
const mark=(a)=>clean(a.label);
const sizeTag=a=>[a.w,a.h,a.d].map(n=>Number(n.toFixed(1))).join(' × ')+' мм';
const ratingTag=a=>{
 const part=motorByRef(a.ref);
 if(!part)return sizeTag(a);
 return [part.a+' А',...(a.kind==='starter'?[String(part.kw).replace('.',',')+' кВт']:[]),sizeTag(a)].join(' · ');
};
const group=(project,c)=>motorPlate(project,c);
const plane=(items)=>Math.max(385,...items.map(a=>a.d+63));
const text=(g,x,y,w,s,h,id,smart=false)=>{
 const value=clean(s);if(!value)return;
 const len=[...value].length,sz=Math.min(h,w/(Math.max(1,len)*.65));
 g.text(x+w/2,y,value,sz,smart?'SMART_TEXT':'APPARATUS_MARK',id,true,Math.min(1,w/(len*sz*.86)));
};
// Physical geometry stays grouped by the cabinet in CAD. Click targets
// belong to the owning QF even when an old project has a detached plate.
function motorTarget(g,item){
 const key='motor:'+item.deviceId;
 g.objectLabels?.set(key,'Пуск двигателя · '+(g.objectLabels.get(item.deviceId)||item.deviceId));
 return key;
}
function plateGraphic(g,c,items,x,y,smart=false){
 if(!items.length)return;
 const id=c.id,p=items[0].plate,firstPart=g.shapes.length;
 const box=(a,b,w,h,k)=>g.rect(x+a,y+b,w,h,k,id);
 box(p.x,p.y,p.w,p.h,smart?'SMART_RACK_FILL':'MOUNT');
 for(const edge of [p.x+12,p.x+p.w-20])box(edge,p.y+9,8,p.h-18,smart?'SMART_FRAME':'JAMB');
 for(const a of items){
  const X=x+a.x,Y=y+a.y,W=a.w,H=a.h,isKm=a.kind==='contactor';
  const face=(u,v,w,h,l)=>g.rect(X+u*W,Y+v*H,w*W,h*H,l,id);
  const hole=(u,v,k=.024)=>g.circle(X+u*W,Y+v*H,k*Math.min(W,H),smart?'SMART_MUTED':'LOCK',id);
  if(smart){
   face(0,0,1,1,'SMART_DEVICE_FILL');
   const font=Math.min(32,H*.19);
   text(g,X+5,Y+H*.3,W-10,mark(a),font,id,true);
   text(g,X+5,Y+H*.5,W-10,a.title,font*.7,id,true);
   text(g,X+5,Y+H*.7,W-10,ratingTag(a),font*.6,id,true);
   continue;
  }
  const firstShape=g.shapes.length,profile=motorCad(a),size=profile?.index??2;
  face(0,0,1,1,'DEVICE');
  // Top/bottom three-pole terminal banks. The soft-starter display and
  // central three-part contactor moulding follow the supplied CAD examples.
  for(const v of [0,1]){
   const band=isKm ? [.137,.163,.186][size]:.084;
   for(const u of [.1667,.5,.8333]){
    face(u-.091,v?1-band:0,.182,band,'FACE_PANEL');
    hole(u,v?1-band*.47:band*.47,.029);
   }
  }
  if(isKm){
   const cap=[.139,.165,.188][size];
   face(.062,cap,.876,1-cap*2,'DEVICE_CAP');
   for(const u of [.035,.965])for(const v of [.34,.40,.6,.66])hole(u,v,.013);
   for(let j=0;j<=size;j++)face(.63,.262+j*.038,.177,.013,'DEVICE_EDGE');
   face(.116,.233,.22,.022,'GREEN');
   face(.355,.424,.29,.15,'HANDLE_SOCKET');
   for(let j=0;j<3;j++)face(.366+j*.094,.436,.079,.123,'DEVICE_CAP');
   face(.39,.481,.22,.032,'HANDLE');
   for(const u of [.095,.905])for(const v of [.232,.768])hole(u,v,.015);
   face(.765,.7,.075,.05,'GREEN');
  }else{
   face(.115,.087,.77,.825,'DEVICE_CAP');
   for(const u of [.065,.935])for(let i=0;i<12;i++)
    face(u-.025,.154+i*.056,.05,.009,'DEVICE_EDGE');
   face(.26,.205,.48,.452,'HANDLE_SOCKET');
   face(.326,.246,.348,.12,'SCREEN');
   face(.326,.246,.348,.022,'GREEN');
   for(let i=0;i<3;i++)for(let j=0;j<2;j++)
    face(.35+i*.115,.43+j*.066,.078,.042,'TOGGLE');
   face(.365,.564,.095,.044,'GREEN');
   face(.54,.564,.095,.044,'RED');
   face(.1,.833,.8,.059,'HANDLE');
   for(let i=0;i<12;i++)hole(.143+i*.065,.862,.012);
  }
  const h=Math.min(H*.12,38);
  face(.155,isKm ? .277:.715,.69,h/H,'MCB_CASE');
  text(g,X+W*.17,Y+H*(isKm ? .277:.715)+h/2,W*.66,mark(a),h*.65,id);
  markMotorCad(g,a,firstShape,X,Y);
  // On a bottom-fed plate the contactor ends flush against the QF zone.
  // Mirror both captions as a pair so they never share the same inter-device gap.
  if(!g.motorDetailPass){
   const above=a.breaker?.y>=p.y+p.h-.001;
   const free=above?
    a.y-Math.max(p.y,...items.filter(q=>q!==a&&q.y+q.h<=a.y+.001).map(q=>q.y+q.h)):
    Math.min(p.y+p.h,...items.filter(q=>q!==a&&q.y>=a.y+H-.001).map(q=>q.y))-a.y-H;
   if(free>82){
    const first=above?Y-66:Y+H+33;
    text(g,x+p.x+30,first,p.w-60,mark(a)+' · '+a.title,26,id);
    text(g,x+p.x+30,first+33,p.w-60,ratingTag(a),21,id);
   }
  }
 }
 if(!smart){
  const target=motorTarget(g,items[0]);
  for(let i=firstPart;i<g.shapes.length;i++)g.shapes[i].motorTarget=target;
  g.rect(x+p.x,y+p.y,p.w,p.h,'HIT',target);
  for(const a of items)g.rect(x+a.x,y+a.y,a.w,a.h,'HIT',target);
 }
}

export function paintInternalMotors(g,project){
 const {left,top}=g.frontBounds;
 for(const c of project.columns)plateGraphic(g,c,group(project,c),left+mainFrameX(c),top);
}

export function paintSmartMotors(g,project,c,main,top){
 const items=group(project,c);if(!items.length)return false;
 const plate=items[0].plate;
 (g.smart.motorObstacles??=[]).push({x:main+plate.x,y:top+plate.y,w:plate.w,h:plate.h});
 plateGraphic(g,c,items,main,top,true);
 return true;
}

// The facade remains closed. The separate mounting detail is drawn at the
// same scale on the same elongated sheet; never split or reorder panels.
export function paintMotorDetails(g,project,model,columnLabel){
 const start=g.motorDetailX??g.width;
 let offset=start;
 for(const c of project.columns){
  const items=group(project,c);
  if(!items.length)continue;
  const first=items[0],plate=first.plate,id=c.id;
  const x=offset+36,y=g.frontBounds.top;
  const d=project.devices.find(a=>a.id===first.deviceId);
  text(g,x,67,c.width,columnLabel(project,c),35,id);
  text(g,x,119,c.width,'Монтажная плата · '+plate.w+' × '+plate.h+' мм',29,id);
  text(g,x,y+136,c.width,[d?.name,...items.map(mark)].filter(Boolean).join(' → '),36,id);
  const q=first.breaker;
  if(q){
   const X=x+q.x,Y=y+q.y,W=q.w,H=q.h;
   const horizontal=(q.orientation??d?.orientation)==='horizontal';
   const poles=(q.poles??d?.poles)===4?4:3;
   // Rotate the breaker face with its terminals; labels stay upright.
   const rect=(u,v,w,h,l)=>horizontal?g.rect(X+v*W,Y+(1-u-w)*H,h*W,w*H,l,id)
    :g.rect(X+u*W,Y+v*H,w*W,h*H,l,id);
   rect(0,0,1,1,'DEVICE');
   rect(.09,.17,.82,.65,'DEVICE_CAP');
   rect(.36,.43,.28,.26,'HANDLE_SOCKET');
   rect(.388,.49,.224,.084,'HANDLE');
   rect(.12,.22,.19,.039,'GREEN');
   for(let i=0;i<poles;i++)for(const r of [.085,.915]){
    const slot=(i+.5)/poles;
    g.circle(X+W*(horizontal?r:slot),Y+H*(horizontal?1-slot:r),Math.min(W,H)*.028,'LOCK',id);
   }
   const side=q.x-24;
   if(side>=76){
    text(g,x+10,Y+H*.34,side,q.label,25,id);
    text(g,x+10,Y+H*.66,side,poles+'P · '+q.rating+' А',22,id);
    text(g,X+W+14,Y+H*.34,side,q.ref,20,id);
    text(g,X+W+14,Y+H*.66,side,sizeTag(q),18,id);
   }else text(g,X+W*.15,Y+H*.345,W*.7,q.label,Math.min(16,H*.115),id);
  }
  g.motorDetailPass=true;plateGraphic(g,c,items,x,y);delete g.motorDetailPass;
  // For bottom feeding the breaker can end below its own plate. Keep the
  // equipment schedule clear of its body and side labels on both projections.
  const z=y+Math.max(1900,plate.y+plate.h,q?q.y+q.h:0);
  for(const [i,item] of items.entries()){
   text(g,x,z+67+i*108,c.width,mark(item)+' · '+item.title,31,id);
   text(g,x,z+115+i*108,c.width,ratingTag(item),26,id);
   g.rect(x,z+43+i*108,c.width,95,'HIT',motorTarget(g,item));
  }
  offset+=c.width+170;
 }
 if(offset>start){g.motorDetailX=start;g.width=offset;}
}

// In plan the two vertically stacked units project onto each other.
// Draw a single combined outline (not two almost coincident outlines).
export function paintMotorPlan(g,project,model,left,y){
 for(const c of project.columns){
  const items=group(project,c);
  if(!items.length)continue;
  const p=items[0].plate,id=c.id,X=left+mainFrameX(c),Y=y+model.depth-plane(items);
  g.rect(X+p.x,Y-4,p.w,4,'MOUNT',id);
  const x=Math.min(...items.map(a=>a.x)),right=Math.max(...items.map(a=>a.x+a.w));
  const w=right-x,h=Math.max(...items.map(a=>a.d));
  g.rect(X+x,Y,w,h,'DEVICE_CAP',id);
  text(g,X+x+6,Y+h/2,w-12,items.map(mark).join(' / '),Math.min(25,h*.28),id);
  g.rect(X+p.x,Y-4,p.w,4,'HIT',motorTarget(g,items[0]));
  g.rect(X+x,Y,w,h,'HIT',motorTarget(g,items[0]));
 }
}

export function withMotorSolids(p,model){
 const solids=[];
 for(const c of p.columns){
  const items=group(p,c);if(!items.length)continue;
  const z=plane(items),p1=items[0].plate,x0=mainFrameX(c);
  const block=(a,key,x,y,w,h,near,far)=>solids.push({category:key,id:c.id,motorMount:true,
   motorTarget:'motor:'+items[0].deviceId,motorPart:a?.id??null,deviceId:a?.deviceId??null,x:x0+x+w/2,y:model.height-y-h/2,
   z:(near+far)/2,dep:far-near,w,h});
  block(null,'plate',p1.x,p1.y,p1.w,p1.h,z,z+4);
  for(const a of items){
   const f=z-a.d;
   const box=(k,u,v,w,h,lo,hi)=>block(a,k,a.x+a.w*u,a.y+a.h*v,w*a.w,h*a.h,f+a.d*lo,f+a.d*hi);
   const km=a.kind==='contactor';
   box('avrControl',0,0,1,1,.05,1);
   box('upstream',.09,.154,.82,.692,.028,.05);
   for(const u of [.08,.415,.75])for(const v of [0,.866])box('pmButton',u,v,.17,.134,.023,.05);
   if(km){
    for(let i=0;i<3;i++)box('avrControl',.333+i*.113,.411,.094,.149,0,.028);
    box('avrGreen',.15,.202,.24,.03,0,.028);
   }else{
    box('avrControl',.245,.24,.51,.46,.015,.028);
    box('pmScreen',.33,.27,.34,.11,.008,.015);
    box('pmLed',.33,.27,.34,.018,0,.008);
    box('avrGreen',.356,.581,.102,.056,0,.015);
    box('avrRed',.542,.581,.102,.056,0,.015);
   }
  }
 }
 return solids.length?{...model,solids:model.solids.filter(b=>!b.motorMount).concat(solids)}:model;
}

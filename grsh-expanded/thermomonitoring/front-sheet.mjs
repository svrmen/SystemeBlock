import {a03Svg} from './cabinet-a03.mjs';
//@revision R7: exact front projection of device envelopes and terminal sides, no reflow.
// Paper coordinates mm, X right Y down. Dashed orange = schematic connection (not proven copper).
import {buildStructure} from './structure.mjs';
import {sheetFacts} from './placement.mjs';
import {monitoredPhase} from './solver.mjs';
import {thermalText} from './thermal-text.mjs';
import {buildThermalCabinetView,translateCabinetEntity} from './cabinet-view.mjs';
const ink='#111111', gray='#707070', light='#D6D6D2', copper='#FF8000', green='#00FF00', rtu='#FF00FF', paper='#FFFFFF';
const arr=v=>Array.isArray(v)?v:[], S=v=>String(v??''), num=(x,d=0)=>Number.isFinite(x)?x:d, cmp=(a,b)=>a.localeCompare(b,'ru',{numeric:true});
const rr=x=>Math.round(x*1000)/1000, same=(a,b)=>Math.abs(a-b)<.002;
const categories={'before':'до','after':'после','hbb-joint':'стык колонн','hbb-vbb':'ГШ–РШ','busduct':'шинопровод','cable':'кабель','ambient':'воздух'};
const labelRef=(b)=>b.frame?.startsWith('CCB')?'SPC'+b.frame.slice(3):b.frame?.startsWith('ACB')?'SPA'+b.frame.slice(3):b.frame||'';
function uniq(xs,k){const m=new Map();for(const x of xs){const id=k(x);if(id!=null&&!m.has(id))m.set(id,x);}return [...m.values()];}
function xml(v){return S(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[x]));}
function plain(v,max=100){return thermalText(S(v).replace(/[\x00-\x1F]/g,' ')).slice(0,max);}
function isPoint(p){return !!p.sensorRef&&p.status!=='unresolved';}
function refsOf(xs){const m=new Map();for(const p of xs.filter(isPoint))m.set(S(p.sensorRef),(m.get(S(p.sensorRef))||0)+1);return [...m].sort((a,b)=>cmp(a[0],b[0])).map(([ref,qty])=>({ref,qty}));}
function pickMembers(g,r){
 const allow=new Map(arr(g.locations).map(l=>[S(l.id),l]));
 return uniq(arr(r.points).map(p=>{const a=allow.get(S(p.id))||arr(p.aliasIds).map(x=>allow.get(S(x))).find(Boolean);return a?{...a,...p,id:a.id}:null;}).filter(Boolean),p=>S(p.physicalId||p.id));
}
function selectedGroups(g,r){const m=new Map();for(const p of pickMembers(g,r)){const k=S(p.groupId||p.id)+'|'+S(p.category)+'|'+S(p.columnId)+'|'+S(p.deviceId);if(!m.has(k))m.set(k,[]);m.get(k).push(p);}
 return [...m].map(([key,points])=>{const v=points[0],refs=refsOf(points);const chosen=points.filter(isPoint),rep=(chosen.length?chosen:points).find(z=>z.phase==='L2')||(chosen[0]||points[0]);return {key,id:S(v.groupId||v.id),category:S(v.category),columnId:S(v.columnId),deviceId:S(v.deviceId),side:S(v.side),points,refs,rep,qty:chosen.length,missing:points.length-chosen.length,scenario:points.some(p=>p.scenarioOnly),provisional:points.some(p=>p.status==='provisional'||p.mountVerified!==true||p.scenarioOnly),pointIds:points.map(p=>S(p.id)).sort(cmp)};});}
export function buildFrontSheet(geometry={},result={},options={}){
 const g=geometry||{},r=result||{},opt=options||{},units=10;
 if(!(g.width>0&&g.height>0))throw Error('Требуются реальные габариты щита.');
 const separate=buildThermalCabinetView(r.cabinetPlan,{mode:'closed',compact:true}),baseWidth=Math.max(420,Math.ceil((g.width/units+70)/105)*105),height=Math.max(420,Math.ceil((g.height/units+190)/105)*105);
 const cabinetW=g.width/units,cabinetH=g.height/units,x0=(baseWidth-cabinetW)/2+5,y0=49,bottom=y0+cabinetH,cabinetX=x0+cabinetW+19,cabinetY=y0+18;
 const reserve=opt.separateCabinet===true||separate.enabled?Math.max(105,Math.ceil((separate.width+20)/105)*105):0,width=Math.max(baseWidth+reserve,separate.enabled?Math.ceil((cabinetX+separate.width+22)/105)*105:0);
 const X=x=>rr(x0+x/units),Y=y=>rr(bottom-y/units),entities=[];
 function emit(obj,layer,color,lineWidth=.15,extra={}){entities.push({...obj,layer,color,stroke:obj.type==='text'?undefined:color,lineWidth,fill:null,...extra, ...(color===green?{aci:3}:color===copper?{aci:30}:color===rtu?{aci:6}:{})});}
 function line(x1,y1,x2,y2,layer='OUTLINE',color=ink,lw=.15,extra={}){if(same(x1,x2)&&same(y1,y2))return;emit({type:'line',x1:rr(x1),y1:rr(y1),x2:rr(x2),y2:rr(y2)},layer,color,lw,extra);}
 function poly(points,layer,color,lw=.15,extra={}){if(points.length<2)return;emit({type:'polyline',points:points.map(v=>v.map(rr)),closed:!!extra.closed},layer,color,lw,extra);}
 function rect(x,y,w,h,layer='OUTLINE',color=ink,lw=.15,fill=null,extra={}){if(!(w>0&&h>0))return;emit({type:'rect',x:rr(x),y:rr(y),w:rr(w),h:rr(h),width:rr(w),height:rr(h)},layer,color,lw,{fill,...extra});}
 function circle(x,y,r,layer,color,lw=.18,fill=null,extra={}){emit({type:'circle',x:rr(x),y:rr(y),cx:rr(x),cy:rr(y),r:rr(r)},layer,color,lw,{fill,...extra});}
 function text(x,y,value,size=2.5,color=ink,align='left',layer='TEXT',extra={}){const t=plain(value,150);if(!t)return;emit({type:'text',x:rr(x),y:rr(y),text:t,textHeight:size,fontSize:size,align,anchor:align==='center'?'middle':align==='right'?'end':'start',rotation:0},layer,color,.12,{font:'GOST_A',...extra});}
 function arrow(x,y,dx,dy,color=copper,layer='BARS',size=2,extra={}){const nx=-dy,ny=dx,l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;const z=Math.hypot(nx,ny)||1;poly([[x-dx*size+nx/z*size*.48,y-dy*size+ny/z*size*.48],[x,y],[x-dx*size-nx/z*size*.48,y-dy*size-ny/z*size*.48]],layer,color,.28,extra);}
 // Canonical glyph sizes are CAD cap-heights; SVG em sizes are corrected for the actual GOST TTF.
 const copperW=.54,ringR=3.92,rfW=10.6,rfH=9.9;
 function rf(x,y,color=green,layer='SENSORS',extra={},k=1){circle(x,y,.27*k,layer,color,.12,color,extra);for(const radius of [1.35*k,2.7*k,4.05*k]){const a=[];for(let i=0;i<=12;i++){const t=-Math.PI/2+i*Math.PI/24;a.push([x+radius*Math.cos(t),y+radius*Math.sin(t)]);}poly(a,layer,color,.16,extra);}}
 function tempIcon(x,y,color,extra={},k=1){rect(x,y,rfW*k,rfH*k,'SENSORS',color,.17,paper,extra);text(x+rfW*k/2,y+7.5*k,'t°',5.0*k,color,'center','SENSORS',extra);rf(x+rfW*.43*k,y-.85*k,color,'SENSORS',extra,k);}
 function powerArrow(x,y,dx,dy,size,extra={}){const nx=-dy,ny=dx,hh=size*.48;poly([[x-dx*size+nx*hh,y-dy*size+ny*hh],[x,y],[x-dx*size-nx*hh,y-dy*size-ny*hh]],'BARS',copper,Math.min(copperW,size*.19),{...extra,closed:true,role:'feeder-arrow'});}
 const cols=arr(g.columns).slice().sort((a,b)=>a.x-b.x); const colMap=new Map(cols.map(c=>[S(c.id),c])); const solids=arr(g.solids);
 const buses=solids.filter(o=>o.category==='copper'),main=buses.filter(o=>o.routeType==='main'),vertical=buses.filter(o=>o.routeType==='vertical'),devices=solids.filter(o=>o.category==='device');
 const groups=selectedGroups(g,r),groupMap=new Map(groups.map(gr=>[gr.id,gr]));
 // Build every legitimate logical position, independently of selection; only selected groups produce exported entities.
 const allGroups=selectedGroups(g,{points:arr(g.locations)});const siteByDevice=new Map();for(const gr of allGroups){if(gr.deviceId&&['before','after','cable'].includes(gr.category)){if(!siteByDevice.has(gr.deviceId))siteByDevice.set(gr.deviceId,[]);siteByDevice.get(gr.deviceId).push(gr);}}
 // Standard frame (GOST left filing strip); compact stamp follows UnShtamp known bounds.
 rect(20,5,width-25,height-10,'SHEET_FRAME',ink,.3);
 text((width+15)/2,15,'ТЕРМОМОНИТОРИНГ · ВНЕШНИЙ ВИД',4.4,ink,'center','SHEET_TEXT');
 text((width+15)/2,21,plain(opt.projectName||g.title||g.source?.project,96),3.1,ink,'center','SHEET_TEXT');
 text(width-11,28,'Предварительный подбор',2.45,ink,'right','SHEET_TEXT');
 // Actual column and bay widths; image uses empty white interiors like reference.
 rect(x0,y0,cabinetW,cabinetH,'ENCLOSURE',ink,.29);
 for(let i=0;i<cols.length;i++){
  const c=cols[i],x=X(c.x),right=X(c.x+c.width),w=right-x;
  line(x,y0,x,bottom,'ENCLOSURE',ink,.24);
  const compartments=c.compartments||{};let run=c.x;
  for(const [role,wid] of [['cable',compartments.cableLeft],['bus',compartments.busLeft],['main',c.frameWidth],['bus',compartments.busRight],['cable',compartments.cableRight]]){
   const b=num(wid);if(!b)continue;run+=b;if(run<c.x+c.width-.01)line(X(run),y0,X(run),bottom,'ENCLOSURE',ink,.20);
   if(role==='cable'){text(X(run-b/2),bottom-4,'К.О.',3.8,ink,'center','COLUMN_NUMBER');}
  }
  text(x+2.0,bottom-4,S(i+1),4.3,ink,'left','COLUMN_NUMBER',{role:'column',columnId:c.id});
  // dimensions are paper-vector dimension lines, preserving actual values
  const dimY=y0-9;line(x,y0-1.5,x,dimY-2,'DIMENSION',gray,.1);line(right,y0-1.5,right,dimY-2,'DIMENSION',gray,.1);line(x,dimY,right,dimY,'DIMENSION',gray,.1);
  line(x-.8,dimY+.8,x+.8,dimY-.8,'DIMENSION',gray,.16);line(right-.8,dimY+.8,right+.8,dimY-.8,'DIMENSION',gray,.16);
  text(x+w/2,dimY-1.65,S(c.width),2.5,gray,'center','DIMENSION');
 }
 let dimY=y0-17;line(x0,dimY,x0+cabinetW,dimY,'DIMENSION',ink,.15);line(x0,dimY-2,x0,y0-1.5,'DIMENSION',gray,.10);line(x0+cabinetW,dimY-2,x0+cabinetW,y0-1.5,'DIMENSION',gray,.10);arrow(x0,dimY,-1,0,ink,'DIMENSION',1.8);arrow(x0+cabinetW,dimY,1,0,ink,'DIMENSION',1.8);text(x0+cabinetW/2,dimY-1.7,S(g.width),2.7,ink,'center','DIMENSION');
 const hy=x0-8;line(hy,y0,hy,bottom,'DIMENSION',ink,.12);line(hy-2,y0,x0-1,y0,'DIMENSION',gray,.1);line(hy-2,bottom,x0-1,bottom,'DIMENSION',gray,.1);arrow(hy,y0,0,-1,ink,'DIMENSION',1.8);arrow(hy,bottom,0,1,ink,'DIMENSION',1.8);text(hy-2,(bottom+y0)/2,S(g.height),2.7,ink,'center','DIMENSION',{rotation:-90});
 // Bus projection: collapse phase/parallel overlaps and draw the supplied DWG's orange single-line path.
 const trace=new Set();function traceSolid(b,extra={}){let x1,y1,x2,y2;if(b.w>=b.h){x1=X(b.x-b.w/2);x2=X(b.x+b.w/2);y1=y2=Y(b.y);}else{x1=x2=X(b.x);y1=Y(b.y+b.h/2);y2=Y(b.y-b.h/2);}
  if(same(x1,x2)&&same(y1,y2))return;const key=[x1,y1,x2,y2].join('|');if(trace.has(key))return;trace.add(key);line(x1,y1,x2,y2,'BARS',copper,copperW,{role:'bus',routeId:b.id,...extra});}
 for(const b of main.filter(b=>b.phase==='L2'||!b.phase))traceSolid(b);
 const aDev=devices.filter(b=>/^ACB/.test(b.frame||''));
 for(const b of buses.filter(b=>b.routeType==='connection'&&b.phase==='L2'&&aDev.some(a=>b.id.endsWith('-'+a.id))&&!b.bend&&b.dep<=Math.max(b.w,b.h)))traceSolid(b,{deviceId:aDev.find(d=>b.id.endsWith('-'+d.id)).id,role:'device-feed-route'});
 const anchors=new Map(),sym=[],incomingRatings=[];
 const devMap=new Map(devices.map(b=>[S(b.id),b]));
 function putGroup(g,x,y,style){anchors.set(g.key,{x,y,...style});}
 const sortedDevices=devices.slice().sort((a,b)=>a.columnId===b.columnId?(b.y-a.y||a.x-b.x||cmp(a.deviceLabel||a.id,b.deviceLabel||b.id)):cmp(S(a.columnId),S(b.columnId)));
 // Physical front projection of CCBs, including shared mounting rows.
 // Existing L2 copper is continuous orange; missing paths are dashed electrical schematics.
 const byId=new Map(solids.map(o=>[o.solidIndex,o]));
 const dirs={left:[-1,0],right:[1,0],upper:[0,-1],lower:[0,1]};
 const ccbStroke=.31,ccbDash=[1.45,.85],rowSites=new Map();
 function ccbLine(x1,y1,x2,y2,b,actual,role='device-feed-route'){line(x1,y1,x2,y2,'BARS',copper,ccbStroke,{role:actual?role:role==='device-branch'?role:'candidate-'+(role==='device-feed-route'?'feed':'terminal'),deviceId:b.id,...(!actual?{dash:ccbDash,schematicOnly:true}:{})});}
 function outward(b,gr){return dirs[gr.side]||dirs[gr.rep.side]||(b.orientation==='horizontal'?(gr.category==='before'?dirs.right:dirs.left):(gr.category==='before'?dirs.upper:dirs.lower));}
 function groupTerminal(b,gr){return gr.rep.terminalCenter||[gr.rep.x,gr.rep.y,gr.rep.z];}
 function isActualMount(gr){const k=gr.rep.mount?.sourceSolidIndex;return Number.isFinite(k)&&byId.get(k)?.category==='copper'&&gr.rep.mount.verifiedGeometry===true;}
 for(const c of cols){
  const cc=sortedDevices.filter(b=>S(b.columnId)===S(c.id)&&/^CCB/.test(b.frame||''));
  const v=vertical.find(b=>b.id==='VBB-'+c.id&&b.phase==='L2')||vertical.find(b=>b.section===c.section&&b.x>=c.x&&b.x<=c.x+c.width&&b.phase==='L2');
  if(v)traceSolid(v);
  for(const b of cc){
   const horizontal=b.orientation==='horizontal'||(!b.orientation&&b.w>b.h);
   const cx=X(b.x),cy=Y(b.y),boxW=b.w/units,boxH=b.h/units,tag=S(b.deviceLabel||b.id),title=labelRef(b);
   const sites=(siteByDevice.get(S(b.id))||[]).filter(gr=>gr.category==='before'||gr.category==='after');
   const pmin=horizontal?[cx-boxW/2,cy]:[cx,cy-boxH/2],pmax=horizontal?[cx+boxW/2,cy]:[cx,cy+boxH/2];
   ccbLine(...pmin,...pmax,b,true,'device-branch');
   const minDim=Math.min(boxW,boxH),r=Math.max(.75,Math.min(1.95,minDim*.185));
   const pitch=cc.filter(q=>q.id!==b.id&&Math.abs(q.y-b.y)<.8&&q.orientation===b.orientation).reduce((p,q)=>Math.min(p,Math.abs(X(q.x)-cx)),Infinity);
   const laneW=Number.isFinite(pitch)?pitch:Math.max(boxW,10.5);
   for(const gr of sites){
    const [dx,dy]=outward(b,gr),term=groupTerminal(b,gr);
    const tx=horizontal?X(term[0]):cx,ty=horizontal?cy:Y(term[1]);
    const bounds=horizontal?boxW/2:boxH/2,mp=gr.rep.mount?.center||term,actualMount=isActualMount(gr);
    // Verified mount centers follow the real L2 surface. Missing mounts get a visible
    // schematic marker just beyond the corresponding physical device terminal.
    const realAxis=horizontal?X(mp[0]):Y(mp[1]),centerAxis=horizontal?cx:cy;
    const projectedDist=Math.abs(realAxis-centerAxis),outDist=actualMount?Math.max(projectedDist,bounds+r+.12):bounds+r+.70;
    const ax=horizontal?cx+dx*outDist:cx,ay=horizontal?cy:cy+dy*outDist;
    const busConnected=(b.role==='incoming'?gr.category==='after':gr.category==='before');
    const realRoutes=buses.filter(z=>S(z.id).endsWith('-'+b.id)&&z.phase==='L2'&&z.routeType==='connection'&&!z.bend);
    const transverse=horizontal?null:realRoutes.filter(z=>z.w>z.h&&z.w>=60&&z.dep<z.w&&(!v||Math.abs((z.x-z.w/2)-v.x)<1.5||Math.abs((z.x+z.w/2)-v.x)<1.5)).sort((u,v)=>Math.abs(Y(u.y)-ay)-Math.abs(Y(v.y)-ay))[0];
    const actualRoute=actualMount&&busConnected&&!!v&&(horizontal?realRoutes.some(z=>z.w>z.h&&Math.abs(z.y-b.y)<.1):!!transverse);
    let farX=ax,farY=ay,labelLine=null;
    if(busConnected&&v&&(horizontal?Math.sign(X(v.x)-cx)===dx:true)){
     if(horizontal){farX=X(v.x);farY=cy;ccbLine(tx,ty,farX,farY,b,actualRoute);}
     else{
      farX=cx;farY=transverse?Y(transverse.y):ty+dy*5.15;
      ccbLine(tx,ty,cx,farY,b,actualRoute);ccbLine(cx,farY,X(v.x),farY,b,actualRoute);
      labelLine=farY;
     }
    }else{
     // Do not collapse independent outgoing cables into one common conductive line.
     const reach=horizontal?7.2:3.85;
     farX=ax+dx*reach;farY=ay+dy*reach;
     ccbLine(tx,ty,farX,farY,b,false,'device-terminal-route');
     const dir=gr.category==='before'?-1:1,sz=horizontal?3.4:2.55;
     const tipX=dir>0?farX:farX-dx*sz,tipY=dir>0?farY:farY-dy*sz;
     powerArrow(tipX,tipY,dx*dir,dy*dir,sz,{deviceId:b.id});
    }
    const groupStyle=horizontal?'ccb-h':'ccb-v';
    const series=gr.columnId+'|'+(horizontal?'H':'V')+'|'+gr.side;
    putGroup(gr,ax,ay,{style:groupStyle,r,col:c,dir:horizontal?dx:dy,side:gr.side,device:b,laneW,labelLine,farX,farY,series,actualMount});
    if(!rowSites.has(series))rowSites.set(series,[]);
    rowSites.get(series).push({gr,x:ax,y:ay});
   }
   rect(cx-boxW/2,cy-boxH/2,boxW,boxH,'DEVICE_LABEL_MASK','#A3A3A3',.13,paper,{role:'device-caption-mask',deviceId:b.id,orientation:horizontal?'horizontal':'vertical'});
   if(horizontal){
    text(cx,cy-.3,title,Math.min(3.2,boxW*.19),ink,'center','APPARATUS',{role:'device',deviceId:b.id,orientation:'horizontal'});
    text(cx,cy+3.1,tag+(b.rating?' '+b.rating+' А':''),Math.min(1.95,boxW/7.9),ink,'center','APPARATUS',{role:'device-tag',deviceId:b.id});
   }else{
    text(cx,cy-3.1,tag,Math.min(2.1,boxW/4.3),ink,'center','APPARATUS',{role:'device-tag',deviceId:b.id});
    text(cx,cy+.6,title,Math.min(2.4,boxW/4.25),ink,'center','APPARATUS',{role:'device',deviceId:b.id,orientation:'vertical'});
    if(b.rating)text(cx,cy+4.0,S(b.rating)+' А',Math.min(2.1,boxW/4.2),ink,'center','APPARATUS',{role:'device-rating',deviceId:b.id});
   }
  }
 }
 for(const b of aDev){
  const cx=X(b.x),cy=Y(b.y),boxW=b.w/units,boxH=b.h/units,x=cx-boxW/2,y=cy-boxH/2;
  const c=colMap.get(S(b.columnId)),sites=siteByDevice.get(S(b.id))||[];
  const be=sites.find(gr=>gr.category==='before'),af=sites.find(gr=>gr.category==='after');
  const pinX=gr=>X(gr?.rep.terminalCenter?.[0]??b.x);
  if(b.role==='incoming'){
   const upper=!be||be.side==='upper',endY=upper?y0+1:bottom-1,px=pinX(be);
   line(px,upper?y:y+boxH,px,endY,'BARS',copper,copperW,{role:'incoming-lead',deviceId:b.id,dash:[2.1,1.15],schematicOnly:true});
   const caption=S(b.rating||'')+' A',tx=px+2,ty=upper?y0+7:bottom-5;
   text(tx,ty,caption,3.0,ink,'left','APPARATUS',{deviceId:b.id});
   // The sensor text mask must also clear the printed current at the entry.
   incomingRatings.push({x:tx-.6,y:ty-3.65,w:caption.length*3*.78+1.2,h:4.3,kind:'incoming-rating'});
  }
  if(b.role==='feeder'){
   const down=!af||af.side==='lower',px=pinX(af);
   line(px,down?y+boxH:y,px,down?bottom-12:y0+10,'BARS',copper,copperW,{role:'outgoing-lead',deviceId:b.id,dash:[2.1,1.15],schematicOnly:true});
   arrow(px,down?bottom-12:y0+10,0,down?1:-1,copper,'BARS',2.7,{deviceId:b.id,role:'outgoing-arrow'});
  }
  // Verified L2 terminal center, not the midpoint of the representative ACB body
  // (the source device model can have an asymmetric terminal assembly).
  for(const gr of sites){
   const up=gr.side==='upper',gx=pinX(gr),proj=Y(gr.rep.mount?.center?.[1]??gr.rep.y);
   const edge=up?y:y+boxH,verified=isActualMount(gr);
   const gy=verified?proj:edge+(up?-1:1)*(ringR+.65);
   const radius=verified?Math.min(ringR,Math.max(.7,Math.abs(gy-edge)-.15)):ringR;
   line(gx,edge,gx,gy,'BARS',copper,copperW,{role:verified?'device-feed-route':'candidate-terminal',deviceId:b.id,...(!verified?{dash:[2.1,1.15],schematicOnly:true}:{})});
   putGroup(gr,gx,gy,{style:'acb',r:radius,labelSide:'right',preferAbove:up,col:c,actualMount:verified});
  }
  rect(x,y,boxW,boxH,'APPARATUS',ink,.26,paper,{role:'device',deviceId:b.id,orientation:'vertical'});
  text(cx,cy+.9,labelRef(b),5.1,ink,'center','APPARATUS',{deviceId:b.id});text(cx,cy+6.6,S(b.deviceLabel||b.id)+'  '+S(b.rating||'')+' А',2.55,ink,'center','APPARATUS',{role:'device-tag',deviceId:b.id});
 }
 // A configured physical busway always shows a straight symbolic cut beyond the entry plane.
 // The optional cable-to-busway scenario remains a sensor marker/legend in this physical sheet;
 // selecting it cannot change the cabinet's fixed conductor artwork. The 3D review still shows
 // the straight conditional variant.
 for(const gr of allGroups.filter(g=>g.category==='busduct'&&!g.scenario)){
  const term=allGroups.find(t=>t.deviceId===gr.deviceId&&t.category==='before');
  // Do not infer a vertical connector for a horizontal CCB terminal.
  if(term&&['left','right'].includes(term.side))continue;
  const px=X(gr.rep.mount?.center?.[0]??gr.rep.x),entry=gr.rep.y>=g.height/2?y0:bottom,ys=entry===y0?-1:1,tip=entry+ys*6;
  const meta={role:'busway-vertical-preview',deviceId:gr.deviceId,schematicOnly:true,groupId:gr.id};
  line(px-2.8,entry,px-2.8,tip,'BARS',copper,.30,meta);
  line(px+2.8,entry,px+2.8,tip,'BARS',copper,.30,meta);
  line(px-2.8,tip,px+2.8,tip,'BARS',copper,.30,{...meta,role:'busway-preview-cut'});
 }
 // Genuine HBB/VBB groups share one symbol at the real selected connection point;
 // use the actual joint coordinate for schematic, not overlapping phase centers.
 for(const gr of allGroups){
  if(anchors.has(gr.key))continue;const l=gr.rep,c=colMap.get(gr.columnId);if(!c)continue;
  const pt=l.jointCenter||l.mount?.center||[l.x,l.y,l.z],gx=X(num(pt[0],c.x+c.width/2)),gy=Y(num(pt[1],g.height/2));
  putGroup(gr,gx,gy,{style:'joint',labelSide:'right',preferAbove:gr.category==='ambient',col:c});
 }
 // Compute receiver reserve rectangles before laying out green annotations.
 const st=buildStructure(g,r,opt),rxList=st.receivers,rxY=bottom-26.1,rxW=40.2,rxH=16.1,ports=[];
 const byCol=new Map();for(const rx of rxList){if(!byCol.has(rx.columnId))byCol.set(rx.columnId,[]);byCol.get(rx.columnId).push(rx);}
 const receiverPlacements=[];
 for(const [id,rs] of byCol){const c=colMap.get(id);if(!c)continue;const C=X(c.x+c.width/2),w=num(c.width)/units;const spacing=Math.min(rxW+3,w/Math.max(rs.length,1));let first=C-(rs.length-1)*spacing/2;rs.forEach((v,i)=>receiverPlacements.push({v,cx:first+i*spacing}));}
 const reservations=[...incomingRatings];
 const occ=(x,y,w,h,kind='bbox')=>({x,y,w,h,kind}),touch=(a,b,pad=.35)=>a.x+a.w+pad>b.x&&b.x+b.w+pad>a.x&&a.y+a.h+pad>b.y&&b.y+b.h+pad>a.y;
 for(const e of entities){
  if(e.type==='rect'&&(['DEVICE_LABEL_MASK','MODULAR','APPARATUS'].includes(e.layer)))reservations.push(occ(e.x,e.y,e.w,e.h,e.layer));
  if(e.type==='line'&&e.layer==='BARS')reservations.push(occ(Math.min(e.x1,e.x2)-.45,Math.min(e.y1,e.y2)-.45,Math.abs(e.x2-e.x1)+.9,Math.abs(e.y2-e.y1)+.9,'bus'));
 }
 for(const c of cols){const cx=X(c.x+c.width/2);reservations.push(occ(cx-rxW/2-1,rxY-4.9,rxW+6.5,rxH+6,'receiver'));}
 function freeBox(box,ignore=null){return !reservations.some(a=>a!==ignore&&touch(a,box));}
 // Air sensor has no metallic terminal. Choose a free schematic air-space marker in its column,
 // separate from any orange power branch or assumed contact. Location remains tied to selected physical air point.
 for(const gr of allGroups.filter(g=>g.category==='ambient')){
  const a=anchors.get(gr.key),c=a?.col;if(!c)continue;
  const cl=X(c.x),cr=X(c.x+c.width),cx=(cl+cr)/2;
  const rxReserve=occ(cx-rxW/2-1,rxY-5,rxW+2,rxH+5);
  const others=[...anchors.entries()].filter(([id])=>id!==gr.key).map(([,v])=>v);
  for(const yy of [bottom-14,bottom-21,bottom-27,bottom-34,bottom-41,y0+12,y0+22]){let found=false;
   for(const xx of [cl+12,cr-12,cl+(cr-cl)*.2,cl+(cr-cl)*.78]){
    const box=occ(xx-3.6,yy-3.6,7.2,7.2);
    // Keep an independent stable pick target, even while receiver assignments change.
    if(!touch(rxReserve,box)&&!reservations.some(v=>v.kind!=='receiver'&&touch(v,box))&&others.every(v=>Math.hypot(v.x-xx,v.y-yy)>=8.4)){a.x=xx;a.y=yy;a.style='ambient';found=true;break;}
   }if(found)break;
  }
 }
 // Reserve all real sites, even when unchecked. Toggling a point never shifts another printed label.
 for(const a of anchors.values()){const q=a.r||ringR;reservations.push(occ(a.x-q-.12,a.y-q-.12,2*q+.24,2*q+.24,'marker'));}
 const sortedGroups=allGroups.slice().sort((u,v)=>{const a=anchors.get(u.key),b=anchors.get(v.key);const p=z=>z.style.startsWith('ccb-')?0:z.style==='acb'?1:z.style==='ambient'?3:2;return p(a)-p(b)||a.y-b.y||a.x-b.x||cmp(u.id,v.id);});
 const placements=new Map(),seriesPos=new Map(),labelBoxes=[];
 const cadWidth=(str,h)=>[...str].reduce((n,c)=>n+(c===' '?0.33:/[Iil1.]/.test(c)?0.30:c==='M'||c==='W'?0.79:0.605),0)*h;
 const defaultRef=gr=>gr.category==='ambient'?'SM01007':gr.category==='busduct'?'SM01002':'SM01001';
 function textRows(gr){const p=groupMap.get(gr.id);if(!p)return [S(gr.points.length)+'x '+defaultRef(gr)];const rows=p.refs.map(u=>u.qty+'x '+u.ref);if(p.missing)rows.push(p.missing+' не подобр.');return rows.length?rows:['не подобран'];}
 function reserveBox(q){reservations.push(q);return q;}
 function clear(q,ignoreBus=false){return !reservations.some(a=>!(ignoreBus&&a.kind==='bus')&&touch(a,q,.12));}
 for(const gr of sortedGroups){
  const a=anchors.get(gr.key),isCCB=a.style.startsWith('ccb-'),c=a.col,cl=X(c.x),cr=X(c.x+c.width),rows=[String(gr.points.length)+'x '+defaultRef(gr)];
  // Compact individual text within physical mounting lane; never move the apparatus to fit a text label.
  const textFactor=a.style==='ccb-v' ? .68 : .75;
  const h=a.style==='ccb-v'?Math.min(2.0,Math.max(1.35,(a.laneW-1.6)/(cadWidth(rows[0],1)*textFactor))):a.style==='ccb-h'?3.0:4.15;
  const ls=h+.8,tw=Math.max(...rows.map(t=>cadWidth(t,h)*textFactor))+.3,th=(rows.length-1)*ls+h+.28;
  const make=(x,top)=>occ(x,top,tw,th,'sensor-text');
  let q,icon=null;
  if(a.style==='ccb-v'){
   const baseY=a.dir<0?Math.min(a.y-(a.r||ringR)-.45,a.labelLine==null?Infinity:a.labelLine-.8)-th:Math.max(a.y+(a.r||ringR)+.45,a.farY??-Infinity)+.48;
   const cx=a.x-tw/2;
   const ys=a.dir<0?[baseY,baseY-.9,baseY-1.8,baseY-3.0]:[baseY,baseY+.65,baseY+1.4,baseY+2.4];
   const tries=ys.flatMap(y=>[cx,cx-.18,cx+.18].map(x=>make(x,y)));
   q=tries.find(z=>clear(z))||tries.find(z=>clear(z,true));
   if(q){reserveBox(q);placements.set(gr.key,{q,h,ls,textFactor,series:a.series});continue;}
  }
  if(a.style==='ccb-h'){
   const tryX=[a.x+(a.dir>0?2.45:-2.45-tw),a.x-tw/2,a.x+(a.dir>0?-2.45-tw:2.45)];
   const tryY=[a.y+(a.r||ringR)+.9,a.y-(a.r||ringR)-th-.65,a.y+(a.r||ringR)+3.4,a.y-(a.r||ringR)-th-3.4];
   const tries=tryY.flatMap(y=>tryX.map(x=>make(Math.max(cl+.5,Math.min(cr-tw-.5,x)),y)));
   q=tries.find(z=>clear(z))||tries.find(z=>clear(z,true));
   if(q){reserveBox(q);placements.set(gr.key,{q,h,ls,textFactor,series:a.series});continue;}
  }
  // Prefer locally attached text. Inter-column bolt captions sit left of a boundary, and VBB junction captions to the right.
  const preferLeft=gr.category==='hbb-joint',xs=preferLeft?[a.x-tw-2.8,a.x+3.2]:[a.x+3.2,a.x-tw-2.8];
  // Pairs of ACB terminals + bus joints get separate 2D strips. Busduct candidates live directly at the roof.
  const ys=a.style==='acb'?[a.y-h/2,a.y+3.5,a.y-th-4]:gr.category==='ambient'?[a.y-1,a.y+3.9,a.y-th-3.8]:[a.y+4.0,a.y-th-3.7,a.y+ringR+.8];
  let choices=[];for(const dy of [0,4,-4,8,-8,12,-12,16,-16,20,-20,24,-24,30,-30])for(const y of ys)for(const x of xs){const z=make(Math.max(x0+.7,Math.min(x0+cabinetW-tw-.7,x)),Math.max(y0+.6,Math.min(bottom-5-th,y+dy)));choices.push(z);}
  q=choices.find(z=>clear(z))||choices.find(z=>clear(z,true));if(!q){for(let d=0;d<=cabinetH&&!q;d+=3){for(const sign of [-1,1])for(const x of [cl+1,cr-tw-1,cl+(cr-cl-tw)/2]){const z=make(x,Math.max(y0+1,Math.min(bottom-7-th,a.y+d*sign)));if(clear(z,true)){q=z;break;}}}}
  if(!q){q=choices[0];q.conflict=true;}reserveBox(q);
  if(gr.category!=='ambient'&&!isCCB){
    const iconChoices=a.style==='acb'?[[a.x-rfW-5.4,a.y-rfH*.5],[a.x+5.4,a.y-rfH*.5]]:[[a.x+4.4,a.y+4.2],[a.x-rfW-4.4,a.y+4.2],[a.x-rfW-4.4,a.y-rfH-4.0],[a.x+4.4,a.y-rfH-4.0]];
    for(const dy of [0,4,-4,8,-8,12,-12]){for(const [x0i,y0i] of iconChoices){const x=Math.max(x0+.3,Math.min(x0+cabinetW-rfW-1,x0i)),y=Math.max(y0+4.6,Math.min(bottom-rfH-6,y0i+dy));const bounds=occ(x-.25,y-4.6,rfW+.55,rfH+4.9,'rf');if(clear(bounds)){reserveBox(bounds);icon={x,y};break;}}if(icon)break;}
  }
  placements.set(gr.key,{q,h,ls,textFactor,icon,...(isCCB?{series:a.series}:{})});
 }
 // Text lanes take priority over radio glyphs. This keeps labels attached to their own terminal.
 // A compact t° on the edge of each physical bank, not detached in a cable bay.
 for(const [id,rs] of rowSites){
  const first=rs.slice().sort((u,v)=>u.y-v.y||u.x-v.x)[0],a=anchors.get(first.gr.key),c=a.col,cl=X(c.x),cr=X(c.x+c.width);
  const k=.62,w=rfW*k,h=rfH*k,above=a.side==='upper'||a.side==='left';
  const xs=[first.x-w-5.0,first.x-w-8.3,first.x-w-10.0,first.x+5.0,first.x+8.0,first.x-w/2];
  const baseY=above?first.y-h-4.1:first.y+2.6;
  let p=null;
  for(const dy of [0,-5,5,-10,10,-15,15,20,-20,25,-25]){for(const x of xs){const y=Math.max(y0+4,Math.min(bottom-h-7,baseY+dy));if(x<cl+.3||x+w>cr-.3)continue;
     const q=occ(x-.25,y-3.1,w+.55,h+3.45,'rf');if(clear(q)){p={x,y,k,refs:rs.map(v=>v.gr)};reserveBox(q);break;}}
   if(p)break;
  }
  if(p)seriesPos.set(id,p);
 }
 for(const gr of groups){const a=anchors.get(gr.key),l=placements.get(gr.key);if(!a||!l)continue;
  const {x,y}=a,meta={role:'sensor-group',groupId:gr.id,category:gr.category,deviceId:gr.deviceId||undefined,pointIds:gr.pointIds,quantity:gr.qty,selectedCount:gr.points.length,scenario:gr.scenario,provisional:gr.provisional};
  const color=gr.qty?green:gray,mark={...meta,role:'sensor-marker',...(gr.scenario||gr.missing||gr.category==='ambient'?{dash:[.8,.65]}:{})};
  circle(x,y,a.r||ringR,'SENSOR_NODE',color,a.r ? .15 : .19,null,mark);
  const {q,h,ls,textFactor=.75}=l;labelBoxes.push({groupId:gr.id,x:q.x,y:q.y,w:q.w,h:q.h,conflict:!!q.conflict});
  const rows=textRows(gr);for(let n=0;n<rows.length;n++){const py=q.y+h+n*ls;
   // White text masks have the exact extents of the phrase: wall separators never cross through labels.
   rect(q.x-.10,py-h-.10,q.w+.05,h+.20,'SENSOR_LABEL_MASK',paper,.025,paper,{role:'sensor-text-mask',groupId:gr.id});
   text(q.x,py,rows[n],h,color,'left','SENSOR_TEXT',{...meta,textWidthFactor:textFactor});
  }
  if(l.icon)tempIcon(l.icon.x,l.icon.y,color,{...meta,role:'rf-site',seriesId:gr.id});
 }
 for(const [id,p] of seriesPos){const gr=p.refs.find(v=>groupMap.has(v.id));if(gr)tempIcon(p.x,p.y,green,{role:'rf-site',seriesId:id},p.k);}
 if(separate.enabled)for(const e of separate.entities)entities.push(translateCabinetEntity(e,cabinetX,cabinetY));
 for(const {v,cx} of receiverPlacements){const meta={role:'receiver',receiverId:v.id,qty:v.qty};rect(cx-rxW/2,rxY,rxW,rxH,'RECEIVERS',green,.22,paper,meta);
   rect(cx-rxW/2+1.3,rxY+3.0,10.6,7.3,'RECEIVERS',green,.18,null,meta);rect(cx-rxW/2+2.0,rxY+5.1,9.3,1.3,'RECEIVERS',green,.14,null,meta);
   text(cx-rxW/2+14.8,rxY+5.8,'ПУ '+v.qty+'/96',3.3,green,'left','RECEIVERS',{...meta,textWidthFactor:.8,oblique:10});text(cx-rxW/2+14.8,rxY+13.8,v.id,3.8,green,'left','RECEIVERS',{...meta,textWidthFactor:.82,oblique:10});rf(cx+rxW/2+.6,rxY-.9,green,'RECEIVERS',meta);
   ports.push({x:cx,y:rxY+rxH,id:v.id,section:colMap.get(v.columnId)?.section});}
 if(ports.length){
  // Serial trunk runs under the actual receivers. Each loop has a straight entry + short diagonal exit:
  // do not invent independent channels or a second external drop simply because the example had two.
  const ordered=ports.sort((a,b)=>a.x-b.x),busY=bottom+10,cab=separate.cabinetBounds[0],controlY=separate.enabled&&cab?cabinetY+cab.y+cab.h:bottom+34;
  const last=ordered.at(-1),controlX=separate.enabled&&cab?cabinetX+cab.x+cab.w/2:Math.min(x0+cabinetW-2,last.x+29);
  for(let i=0;i<ordered.length;i++){const p=ordered[i],next=ordered[i+1];
   const offset=i===0?0:Math.min(7.5,(next?next.x:controlX)-p.x>1?((next?next.x:controlX)-p.x)*.24:0);
   if(i===0){line(p.x,p.y,p.x,busY,'MODBUS_RTU',rtu,.18,{role:'receiver-link',receiverId:p.id});}else{
    line(p.x,busY,p.x,p.y,'MODBUS_RTU',rtu,.18,{role:'receiver-link',receiverId:p.id});
    line(p.x,p.y,p.x+offset,busY,'MODBUS_RTU',rtu,.18,{role:'receiver-out',receiverId:p.id});}
   const x2=next?next.x:controlX;
   line(p.x+offset,busY,x2,busY,'MODBUS_RTU',rtu,.18,{role:'rtu-bus'});
   if(next&&x2-p.x>=30)text((p.x+x2)/2,busY+4.4,'Modbus RTU',2.8,rtu,'center','MODBUS_RTU');
  }
  line(controlX,busY,controlX,controlY,'MODBUS_RTU',rtu,.18,{role:'control-link'});
  arrow(controlX,controlY,0,separate.enabled?-1:1,rtu,'MODBUS_RTU',3.3);
  text(controlX,separate.enabled?busY+6.6:controlY+6.6,'Modbus RTU',3.1,rtu,'center','MODBUS_RTU',{role:'rtu-caption'});
  const hasControl=st.control.kind==='hmi'||st.control.kind==='plc';
  const destination=separate.enabled?(r.cabinetPlan?.reference?'К шкафу ТМ':'Шкаф ТМ - вариант'):st.control.kind==='hmi'?'К панели HMI':st.control.kind==='plc'?'К ПЛК':st.upper?'В АСУ ТП':'Интерфейс не подобран';
  text(controlX,separate.enabled?busY+11.5:controlY+12.5,destination,2.7,rtu,'center','CONTROL',{role:'control',controlKind:st.control.kind});
  if(hasControl&&!separate.enabled){text(controlX,controlY+17.1,st.control.detail,2.7,ink,'center','CONTROL',{role:'control-reference',controlKind:st.control.kind});}
  // The upper network is not necessarily RS-485. Preserve the actual named HMI/PLC from project data
  // and a distinct outgoing link when selected; never mislabel that link as a diskrete cable.
  if(st.upper&&hasControl){if(separate.enabled&&cab){const xx=cabinetX+cab.x+cab.w,yy=cabinetY+cab.y+cab.h*.25,tx=Math.min(width-15,xx+9),ty=yy-10;line(xx,yy,tx,yy,'UPPER_LINK',gray,.16,{role:'upper-link',dash:[1.1,.7]});line(tx,yy,tx,ty,'UPPER_LINK',gray,.16,{role:'upper-link',dash:[1.1,.7]});arrow(tx,ty,0,-1,gray,'UPPER_LINK',2.5);text(tx,ty-1.6,'В АСУ ТП',2.3,ink,'center','UPPER_LINK')}else{const tx=controlX+Math.min(19,width-31-controlX);line(tx,controlY+11,tx,controlY+20,'UPPER_LINK',gray,.18,{role:'upper-link'});arrow(tx,controlY+20,0,1,gray,'UPPER_LINK',3.3);text(tx,controlY+24,'В АСУ ТП',2.8,ink,'center','UPPER_LINK');}}
 }
 // Compact legend and project stamp; source thermal DWG has no title block, so use the established project's compact dimensions.
 const legendY=height-62,legendX=27;
 text(legendX,legendY,'Условные обозначения',3.0,ink,'left','LEGEND');
 line(legendX,legendY+5.5,legendX+14,legendY+5.5,'LEGEND',copper,.5);text(legendX+19,legendY+6.6,'шины и присоединения (пунктир — условные)',2.5,ink,'left','LEGEND');
 circle(legendX+6.5,legendY+12,2,'LEGEND',green,.2);tempIconLegend(legendX+12,legendY+9.5);text(legendX+19,legendY+13.0,'группа датчиков, количество и артикул',2.5,ink,'left','LEGEND');
 function tempIconLegend(x,y){rect(x,y,5.5,5,'LEGEND',green,.17);text(x+2.75,y+3.75,'t°',2.4,green,'center','LEGEND');rf(x+2.75,y-.4,green,'LEGEND');}
 line(legendX,legendY+19.5,legendX+14,legendY+19.5,'LEGEND',rtu,.43);text(legendX+19,legendY+20.4,'RS-485 Modbus RTU. ПУ - приёмник LoRa 2,4 ГГц',2.5,ink,'left','LEGEND');
 const facts=sheetFacts(g,r,opt);
 text(legendX,legendY+26,'Проверить место установки, крепление и радиосвязь при закрытых дверях.',2.35,ink,'left','LEGEND');
 const hitTargets=allGroups.flatMap(gr=>{
  const a=anchors.get(gr.key);if(!a)return [];
  const picked=groupMap.get(gr.id);
  if(gr.scenario&&opt.separateCabinet&&!picked)return [];
  const memberIds=gr.points.filter(p=>monitoredPhase(p,opt)).map(p=>S(p.id)).sort(cmp);
  if(!memberIds.length)return [];
  return [{id:gr.id,groupId:gr.id,x:rr(a.x),y:rr(a.y),r:rr(a.r||ringR),category:gr.category,label:(gr.deviceId?S(gr.rep.deviceLabel||gr.deviceId)+' · '+(categories[gr.category]||gr.category):S(gr.rep.label).split(' · L')[0].split(' · N')[0]||categories[gr.category]),members:memberIds.length,memberIds,pointIds:memberIds,columnId:gr.columnId,deviceId:gr.deviceId||null,selected:!!picked,selectedCount:picked?.points.length||0,quantity:picked?.qty||0,scenarioOnly:gr.scenario,variantKind:gr.rep.variantKind,jointBand:gr.rep.jointBand,pairedGroupId:gr.rep.pairedGroupId}];});
 const selected=groups.reduce((n,a)=>n+a.points.length,0),sensors=groups.reduce((n,a)=>n+a.qty,0);
 text(legendX,legendY+32,['Точек '+selected,'Датчиков '+sensors,'ПУ '+rxList.length,facts.neutralLabel].filter(Boolean).join(' / '),2.7,ink,'left','LEGEND',{role:'thermal-summary'});
 const remarks=selected?[facts.variantLabel,facts.review]:[r.cabinetPlan?.reference?'Точки не выбраны. Учтён только шкаф ТМ.':'Точки контроля не выбраны.'];
 remarks.filter(Boolean).forEach((message,i)=>text(legendX,legendY+38+i*5.5,message,2.4,ink,'left','LEGEND',{role:'thermal-review'}));
 // Known compact UnShtamp: x -125..-15, y 5..20 from the right/bottom.
 // No copied project names, company order data or personal signatures.
 const sx=width-125,sy=height-20;rect(sx,sy,110,15,'STAMP',ink,.22);line(width-55,sy,width-55,sy+15,'STAMP',ink,.16);line(width-25,sy,width-25,sy+15,'STAMP',ink,.16);
 text(sx+35,sy+5,'SystemeBlock',3.45,ink,'center','STAMP');const name=plain(opt.projectName||g.title||g.source?.project,90);const size=name.length>45?2.0:2.45;
 const cut=name.length>55?name.lastIndexOf(' ',Math.floor(name.length/2)+4):-1;
 if(cut>0){text(sx+35,sy+8.65,name.slice(0,cut),size,ink,'center','STAMP');text(sx+35,sy+11.7,name.slice(cut+1),size,ink,'center','STAMP');}else text(sx+35,sy+10.3,name,size,ink,'center','STAMP');
 // Typographic build based on known compact brand field; no traced logo falsely represented as original.
 text(width-40,sy+6.1,'Systeme',2.7,'#168A43','center','STAMP');text(width-40,sy+9.8,'Electric',2.7,'#168A43','center','STAMP');
 text(width-20,sy+4.2,'Лист',2.0,ink,'center','STAMP');text(width-20,sy+10,S(opt.sheetNumber||1),3.4,ink,'center','STAMP');text(sx+1,sy-2.2,'Внешний вид термомониторинга    ·    1:'+units,2.45,ink,'left','STAMP');
 return {width,height,entities,scale:units,thermalCabinetBounds:separate.cabinetBounds.map(b=>({...b,x:rr(b.x+cabinetX),y:rr(b.y+cabinetY)})),selectedCount:selected,sensorCount:sensors,groupCount:groups.length,receiverCount:rxList.length,units:'mm',coordinates:'paper x right, y down',sourceStyle:'Термомониторинг.dwg: black frame, ACI30 bus, ACI3 sensor, ACI6 Modbus',labelBoxes,hitTargets,cabinetBounds:{x:x0,y:y0,width:cabinetW,height:cabinetH},groups:groups.map(a=>({id:a.id,category:a.category,pointIds:a.pointIds,quantity:a.qty,scenario:a.scenario,anchor:anchors.get(a.key)?{x:anchors.get(a.key).x,y:anchors.get(a.key).y}:null}))};
}
export function renderFrontSheet(sheet,options={}){
 const {width:w,height:h}=sheet; const elems=sheet.entities.map(e=>{
  const c=e.color||ink,st=e.stroke||c,fill=e.fill||'none',dash=Array.isArray(e.dash)?' stroke-dasharray="'+e.dash.join(' ')+'"':'';
  const base=' stroke="'+xml(st)+'" stroke-width="'+e.lineWidth+'" fill="'+xml(fill)+'"'+dash+(e.layer==='BARS'?' stroke-linejoin="miter" stroke-linecap="butt"':' stroke-linejoin="round" stroke-linecap="round"');
  const meta=' data-layer="'+xml(e.layer)+'"'+(e.role?' data-role="'+xml(e.role)+'"':'')+(e.groupId?' data-group-id="'+xml(e.groupId)+'"':'')+(e.deviceId?' data-device-id="'+xml(e.deviceId)+'"':'')+(e.receiverId?' data-receiver-id="'+xml(e.receiverId)+'"':'')+(e.cabinetId?' data-cabinet-plan="'+xml(e.cabinetId)+'"':'')+(e.partId?' data-cabinet-part-id="'+xml(e.partId)+'"':'');
  if(e.type==='a03-view')return a03Svg(e,meta);
  if(e.type==='line')return '<line x1="'+e.x1+'" y1="'+e.y1+'" x2="'+e.x2+'" y2="'+e.y2+'"'+base+meta+'/>';
  if(e.type==='polyline')return '<'+(e.closed?'polygon':'polyline')+' points="'+e.points.map(p=>p.join(',')).join(' ')+'"'+base+meta+'/>';
  if(e.type==='rect')return '<rect x="'+e.x+'" y="'+e.y+'" width="'+e.w+'" height="'+e.h+'"'+base+meta+'/>';
  if(e.type==='circle')return '<circle cx="'+e.x+'" cy="'+e.y+'" r="'+e.r+'"'+base+meta+'/>';
  if(e.type==='text'){const pieces=[];if(e.rotation)pieces.push('rotate('+e.rotation+' '+e.x+' '+e.y+')');if(e.oblique)pieces.push('translate('+e.x+' '+e.y+') skewX('+(-e.oblique)+') translate('+(-e.x)+' '+(-e.y)+')');if(e.textWidthFactor&&e.textWidthFactor!==1)pieces.push('translate('+e.x+' '+e.y+') scale('+e.textWidthFactor+' 1) translate('+(-e.x)+' '+(-e.y)+')');const tr=pieces.length?' transform="'+pieces.join(' ')+'"':'';return '<text x="'+e.x+'" y="'+e.y+'" font-size="'+rr(e.textHeight*(2048/1400))+'" text-anchor="'+e.anchor+'" fill="'+xml(c)+'"'+tr+meta+'>'+xml(e.text)+'</text>';}
  return '';
 }).join('');
 const interactive=options.interactive===true;
 const overlay=interactive?arr(sheet.hitTargets).map(t=>{
  const label=t.label+' · '+t.members+' т.'+(t.scenarioOnly?(t.variantKind==='adjacent-joint-tap'?' · дополнительная точка ГШ–РШ':' · вариант подключения'):'');
  // Expand only the interactive target. Stop at the midline to its nearest neighbour.
  const limit=sheet.hitTargets.reduce((r,p)=>p===t?r:Math.min(r,Math.hypot(p.x-t.x,p.y-t.y)*.49),7.5);
  const reach=limit>t.r+.35?'<circle class="hit-area" cx="'+t.x+'" cy="'+t.y+'" r="'+rr(limit)+'" fill="transparent" stroke="none" pointer-events="all"/>':'';
  const hit='<g class="front-hit-target'+(t.selected?' selected':'')+'" role="button" tabindex="0" aria-pressed="'+t.selected+'" aria-label="'+xml(label)+'" data-role="front-hit-target" data-group-id="'+xml(t.groupId)+'"><title>'+xml(label)+'</title>';return hit+reach+(t.selected?'<circle cx="'+t.x+'" cy="'+t.y+'" r="'+rr(t.r+.35)+'" fill="transparent" stroke="none" pointer-events="all"/>':'<circle cx="'+t.x+'" cy="'+t.y+'" r="'+rr(t.r)+'" fill="#FFFFFF" fill-opacity="0.34" stroke="#487C68" stroke-width="0.32" stroke-dasharray="0.9 0.6" pointer-events="all"/>')+'</g>';}).join(''):'';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Внешний вид термомониторинга"><style>text{font-family:"GOST type A","GOST_A","GOST 2.304","Arial Narrow","Liberation Sans Narrow",Arial,sans-serif;font-stretch:condensed;font-weight:400}'+(interactive?' .front-hit-target{cursor:pointer;outline:none}.front-hit-target:focus-visible circle,.front-hit-target:hover circle{stroke:#007C56;stroke-width:.7;stroke-dasharray:none}':'')+'</style><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="#FFFFFF"/>'+elems+overlay+'</svg>';
}
export function frontSheetSvg(g,r,o={}){return renderFrontSheet(buildFrontSheet(g,r,o),o);}

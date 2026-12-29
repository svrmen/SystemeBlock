import {cadPath} from './smart-cad-paths.mjs';
// Orthogonal overlay in the same mm coordinates as smartFacadeDrawing.
// Network semantics come from planSmartNetwork. No electrical terminals, wire
// lengths, BOM positions or port numbers are inferred from coordinates here.
import {confirmedMeterLink} from './smart-pm-drawing.mjs';
import {drawHardware} from './smart-hardware-art.mjs';
const ink={avr:'SMART_CONTROL',avrControl:'SMART_CONTROL',avrRequest:'SMART_AVR',di:'SMART_DI',do:'SMART_DO',ulp:'SMART_ULP',rtu:'SMART_RTU',tcp:'SMART_TCP',ethernet:'SMART_TCP',ethercat:'SMART_ECAT'};
const mark={avr:'АВР',avrControl:'АВР',avrRequest:'Запрос',ulp:'ULP',rtu:'RTU',tcp:'TCP',ethernet:'ETH',ethercat:'ECAT'};
const topDevice=n=>['switch','plc','hmi','scada'].includes(n?.kind)||
 (n?.kind==='avr'&&(!n.panelId||!n.cardId));
const lan=e=>e.kind==='tcp'||e.kind==='ethernet';
const clean=s=>String(s??'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/[–—]/g,'-').replace(/\s+/g,' ').trim();
const short=(s,fallback='')=>{s=clean(s);return s.length>22||/smart-[\w-]{12,}|^\[|\.{3}/i.test(s)?fallback:s||fallback;};
const cx=b=>b.x+b.w/2,cy=b=>b.y+b.h/2,rx=b=>b.x+b.w,by=b=>b.y+b.h;
const sort=(a,b)=>a-b;
const uniq=a=>[...new Set(a)].sort(sort);
const valid=b=>b&&[b.x,b.y,b.w,b.h].every(Number.isFinite)&&b.w>0&&b.h>0;
const pointEq=([x,y],[u,v])=>x===u&&y===v;
function simplify(points){
 const out=[];
 for(const p of points){
  if(out.length&&pointEq(p,out.at(-1)))continue;
  const a=out.at(-2),b=out.at(-1);
  if(a&&((a[0]===b[0]&&b[0]===p[0])||(a[1]===b[1]&&b[1]===p[1]))){
   out.pop();if(pointEq(a,p))continue;
  }
  out.push(p);
 }
 return out;
}
function label(g,x,y,w,s,size=15,layer='SMART_TEXT',id=null){
 const value=clean(s);if(!value||w<=0)return;
 g.text(x+w/2,y,value,size,layer,id,true,Math.min(1,w/(size*.9*value.length)));
}
function stroke(g,a,b,layer,id,dash=false){
 const [x,y]=a,[u,v]=b,len=Math.hypot(u-x,v-y);
 if(len<.0001)return;
 if(!dash||len<7){g.line(x,y,u,v,layer,id);return;}
 // SVG preview: centre the gaps so both endpoints touch. DWG uses a native linetype.
 const n=Math.min(120,Math.max(1,Math.round(len/27)));
 for(let i=0;i<=n;i++){
  const t=i?(i-.33)/n:0,z=i<n?(i+.33)/n:1;
  g.line(x+(u-x)*t,y+(v-y)*t,x+(u-x)*z,y+(v-y)*z,layer,id);
 }
}
function drawBadge(g,b,n){
 const {x,y,w,h}=b,id=n.id,k=n.kind,layer=k==='avr'?'SMART_CONTROL':'SMART_TCP';
 const titles={plc:'SystemePLC S250',switch:'SystemeSwitch',hmi:'SystemeHMI SGU',scada:'АСУ здания',avr:'АВР'};
 const roles={plc:'ПЛК · сбор данных',switch:'Коммутатор Ethernet',hmi:'Панель оператора',scada:'Верхний уровень',avr:'Контроллер АВР'};
 const status=n.status==='missing'?'Выбрать модель':n.proposed||n.status!=='existing'?(k==='hmi'?'Опция':'Предложение'):'В проекте';
 g.rect(x,y,w,h,'SMART_CARD_FILL',id);
 const iconW=Math.min(80,w*.25);
 drawHardware(g,k,{x:x+9,y:y+11,w:iconW,h:h-22},n);
 const t=(at,s,size,l)=>label(g,x+iconW+18,y+h*at,w-iconW-26,s,size,l,id);
 t(.22,short(n.label,titles[k]),17,'SMART_HEAD');t(.52,roles[k],14,layer);
 t(.8,status,12,n.status==='missing'?'SMART_WARN':'SMART_MUTED');
}
function upper(g,nodes,left,right,top,height,connections){
 // Keep the EtherCAT master on the same side as its first IO station.
 // Otherwise its uplink would needlessly cut through the entire Ethernet star.
 const firstIO=g.smart.network?.links.find(e=>e.kind==='ethercat'&&nodes.some(n=>n.kind==='plc'&&n.id===e.from));
 const target=g.smart.network?.nodes.find(n=>n.id===firstIO?.to);
 const firstBox=g.smart.cards.find(c=>c.id===target?.cardId&&c.panelId===target.panelId)?.bbox??
  g.smart.panels.find(p=>p.id===target?.panelId)?.ioBox;
 const order=['avr','plc','switch','hmi','scada'];
 if(valid(firstBox)&&cx(firstBox)>(left+right)/2)order.reverse();
 const list=nodes.slice().sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind));
 const positions=new Map();
 if(!list.length)return positions;
 const gap=58,h=Math.min(94,height-22),w=Math.max(238,Math.min(330,(right-left-gap*(list.length-1))/list.length));
 const dims=list.map(n=>n.kind==='switch'?Math.max(w,Math.min(850,connections*12)):w);
 const overall=dims.reduce((s,v)=>s+v,0)+gap*(list.length-1);
 let x=left+Math.max(0,(right-left-overall)/2);
 for(const [i,n] of list.entries()){
  const b={x,y:top+12,w:dims[i],h};drawBadge(g,b,n);positions.set(n.id,b);x+=b.w+gap;
 }
 return positions;
}
function visibleNode(n,cards,panels,upperBoxes){
 const panel=panels.get(n.panelId),same=c=>c.panelId===n.panelId;
 let card=cards.find(c=>n.cardId&&c.id===n.cardId&&same(c));
 if(!card&&n.headerCardId)card=cards.find(c=>c.id===n.headerCardId&&same(c));
 if(!card&&['device','ifm'].includes(n.kind))card=cards.find(c=>same(c)&&c.kind===n.kind&&n.deviceId&&c.deviceId===n.deviceId);
 if(!card&&n.uid)card=cards.find(c=>c.kind==='planned'&&same(c)&&c.uid===n.uid);
 if(!card&&n.kind==='gateway'&&n.gatewayId){
  const found=cards.filter(c=>same(c)&&c.kind==='planned'&&c.gatewayId===n.gatewayId);
  if(found.length===1)card=found[0];
  if(!card)card=cards.find(c=>same(c)&&c.kind==='gateway'&&c.extraId===n.gatewayId&&(c.qty??1)===1);
 }
 if(!card&&n.kind==='io')card=cards.find(c=>same(c)&&c.kind==='io');
 const bbox=upperBoxes.get(n.id)??card?.bbox??(n.kind==='io'?panel?.ioBox:null);
 const q=panel?'П'+(panel.index+1)+' · ':'';
 const gateway=panel?.gateways?.find(o=>o.id===n.gatewayId);
 const title=n.kind==='device'?q+short(card?.name,short(n.label,n.deviceId||'Аппарат')):
  n.kind==='ifm'?short(card?.name,short(n.label,q+'IFM')):
  n.kind==='gateway'?q+short(gateway?.tag,short(n.label,n.gatewayRef||'GW')):
  n.kind==='io'?q+short(n.label,'IO200'):
  n.kind==='avr'?q+short(n.label,n.status==='missing'?'АВР · выбрать модель':'Контроллер АВР'):
  topDevice(n)?({plc:'ПЛК S250',switch:'SystemeSwitch',hmi:'HMI SGU',scada:'АСУ здания'})[n.kind]:
  q+short(n.label,short(card?.ref,'Прибор'));
 // A logical card above/below the row is a callout, not a mounting location.
 return {...n,bbox,card,title,offView:!!(n.panelId&&!panel),logical:n.kind==='avr'?!card?.physical:!card?.physical&&!topDevice(n)};
}
function aliasBoxes(g,nodes,panels,right,top){
 // Unmounted proposals live outside the cabinet, never on a fictitious rail.
 let x=right+18,y=top;
 for(const n of nodes.values()){
  if(n.kind!=='gateway'||n.offView||n.status!=='estimate'||valid(n.bbox)||!panels.has(n.panelId))continue;
  if(y+96>g.frontBounds.bottom){y=top;x+=242;}
  const b={x,y,w:218,h:82};n.bbox=b;n.logical=true;
  const corners=[[x,y],[x+b.w,y],[x+b.w,y+b.h],[x,y+b.h]];
  const first=g.shapes.length;
  for(let i=0;i<4;i++)stroke(g,corners[i],corners[(i+1)%4],'SMART_RTU',n.id,true);
  cadPath(g,first,corners,{pitch:27,closed:true,role:'outline'});
  label(g,x+6,y+16,b.w-12,n.title,15,'SMART_HEAD',n.id);
  label(g,x+6,y+42,b.w-12,'SystemeGate',14,'SMART_RTU',n.id);
  label(g,x+6,y+64,b.w-12,'Место не выбрано',13,'SMART_WARN',n.id);
  y+=106;right=Math.max(right,rx(b));
 }
 return right;
}

// Keep protocol lines clear of equipment and labels. Do not mask bad routes
// by just painting opaque cards over them; CAD entities are exported separately.
function barriers(g,nodes){
 const boxes=[];
 const add=(b,id,margin=3)=>{if(valid(b))boxes.push({l:b.x-margin,t:b.y-margin,r:rx(b)+margin,b:by(b)+margin,id});};
 for(const c of g.smart.cards)add(c.bbox,c.id,c.kind==='ifm'?3.5:2.5);
 for(const b of g.smart.motorObstacles??[])add(b,null,4);
 for(const n of nodes.values())if(!n.card&&valid(n.bbox))add(n.bbox,n.id);
 for(const s of g.shapes){
  if(s.type==='text'){
   const h=Math.max(8,s.size)*1.17,w=Math.max(8,s.size)*.9*s.text.length*(s.widthFactor||1);
   if(boxes.some(a=>a.id===s.id&&a.l<=s.x&&s.x<=a.r&&a.t<=s.y&&s.y<=a.b))continue;
   add({x:s.x-w/2,y:s.y-h/2,w,h},null,2.1);
   boxes.at(-1).caption=true;
  }else if(s.type==='rect'&&['SMART_DI_FILL','SMART_DO_FILL','SMART_TCP_FILL','SMART_CONTACT'].includes(s.layer)){
   if(!boxes.some(a=>a.l<s.x&&a.t<s.y&&a.b>by(s)&&a.r>rx(s)))add(s,null);
  }
 }
 return boxes;
}
const isClear=(a,b,boxes,except=null)=>!boxes.some(o=>(!except||o.id!==except)&&
 Math.min(a[0],b[0])<o.r&&Math.max(a[0],b[0])>o.l&&Math.min(a[1],b[1])<o.b&&Math.max(a[1],b[1])>o.t);
function preferred(a,b,edge){
 if(topDevice(a)){
  if(topDevice(b)){
   if([a.kind,b.kind].includes('scada')&&Math.abs(cx(a.bbox)-cx(b.bbox))>450)return 'top';
   return cx(a.bbox)<cx(b.bbox)?'right':'left';
  }
  return 'bottom';
 }
 if(edge.binding)return a.kind==='ioAlias'?'top':'bottom';
 // A freestanding GW receives the RTU on its right and sends Ethernet left.
 // Mirror the exits on an IFM rail, so the adjacent IFM has a direct bridge.
 // These are drawing jacks, not inferred real pin or socket locations.
 if(a.kind==='gateway'&&!a.logical){
  if(lan(edge))return a.sharedIfm?'right':'left';
  if(edge.kind==='rtu')return a.sharedIfm?'left':'right';
 }
 if(a.kind==='avr')return topDevice(b)?'top':'bottom';
 if(edge.kind==='rtu'&&a.bbox&&b?.bbox&&((a.sharedIfm&&b.kind==='ifm')||(b.sharedIfm&&a.kind==='ifm'))&&
    Math.abs(cy(a.bbox)-cy(b.bbox))<8&&Math.abs(cx(a.bbox)-cx(b.bbox))-a.bbox.w/2-b.bbox.w/2<34)
  return cx(a.bbox)<cx(b.bbox)?'right':'left';
 if(a.kind==='ifm')return edge.kind==='ulp'?'bottom':'top';
 if(!b?.bbox)return a.kind==='io'?'bottom':'top';
 if(a.kind==='gateway'&&edge.kind==='rtu'&&b.kind==='ifm'&&Math.abs(cy(a.bbox)-cy(b.bbox))<8)return 'top';
 if(a.kind==='gateway'&&edge.kind==='rtu'&&b.kind==='device')return 'bottom';
 if(a.kind==='io'&&a.logical)return 'bottom';
 return cy(a.bbox)<cy(b.bbox)?'bottom':'top';
}
const sides={top:[0,-1],bottom:[0,1],left:[-1,0],right:[1,0]};
function lead(rec,boxes,bounds){
 const {node,side,rank,total,edge}=rec,b=node.bbox;
 const fraction=(rank+1)/(total+1);
 const d=node.kind==='ifm'?1.8:0; // native IFM is 99.53 mm high, web outline 96
 const stretch=.5+(fraction-.5)*(topDevice(node)?.82:.95);
 // DO leaves a motor through its lower-right quadrant; take its ULP
 // cable down on the left so the two paths never leave on top of each other.
 const f=node.kind==='device'&&total===1&&side==='bottom'&&node.card?.do?.22:
  node.kind==='device'&&total===1&&(node.card?.di||node.card?.do)?.78:
  node.kind==='gateway'&&(side==='left'||side==='right')?.22:stretch;
 const gw=node.kind==='gateway'&&!node.logical;
 const jackY=gw&&lan(edge)?b.y+b.h*(node.sharedIfm?.76:.22):
  gw&&edge.kind==='rtu'?cy(b)+(node.sharedIfm?-22:22)+(rank-total+1)*13:null;
 const aisle=side==='right'&&node.kind==='gateway'&&node.sharedIfm?
  Math.max(0,...boxes.filter(t=>t.id===null&&t.b<b.y&&t.b>b.y-15&&t.l<rx(b)&&t.r>rx(b)).map(t=>t.r-rx(b)+8)):0;
 const dis=aisle|| (edge.jumper||rec.shortRtu?9:topDevice(node)?10:node.kind==='device'?12:node.kind==='ifm'&&edge.kind==='rtu'?16:8);
 const alternatives=[side,...Object.keys(sides).filter(k=>k!==side)];
 for(const s of alternatives){
  const [dx,dy]=sides[s];
  // The inside end of the bank is reserved for its association with
  // the actual module. Never reuse any of its individual signal entries.
  const bank=edge.binding&&node.kind==='ioAlias'&&s==='top';
  const space=bank?node.bindingSpace:0;
  const bx=edge.kind==='di'?rx(b)-space-5+space*f:b.x+5+space*f;
  const p=[bank?bx:dx?cx(b)+dx*b.w/2:b.x+b.w*f,dy?cy(b)+dy*(b.h/2+d):
    jackY??(edge.kind==='rtu'&&dx?cy(b)-22:b.y+b.h*f)];
  for(const dist of [s===side?dis:8,6,4]){
   const q=[p[0]+dx*dist,p[1]+dy*dist];
   if(q[0]<bounds.l||q[0]>bounds.r||q[1]<bounds.t||q[1]>bounds.b)continue;
   if(isClear(p,q,boxes,node.card?.id||node.id))return {p,q,side:s};
  }
 }
 return null;
}
function attach(edges,nodes,boxes,bounds){
 const groups=new Map();
 for(const e of edges)for(const [k,other] of [['a','b'],['b','a']]){
  const n=nodes.get(e[k]),peer=nodes.get(e[other]);if(!valid(n?.bbox)||n.offView)continue;
  const side=preferred(n,peer,e);
  const key=JSON.stringify([n.id,side]);
  if(!groups.has(key))groups.set(key,[]);
  const sameRail=n.kind==='gateway'&&n.sharedIfm&&peer?.kind==='ifm'&&valid(peer.bbox)&&Math.abs(cy(n.bbox)-cy(peer.bbox))<8;
  const near=!!(sameRail&&Math.abs(cx(n.bbox)-cx(peer.bbox))-n.bbox.w/2-peer.bbox.w/2<34);
  let order=valid(peer?.bbox)?cx(peer.bbox):cx(n.bbox);
  // A short jumper faces its own neighbour, even if the second terminal
  // continues to a gateway in another cabinet on that same side.
  if(n.kind==='ifm'&&e.jumper)order=order<cx(n.bbox)?-Infinity:Infinity;
  if(n.kind==='device'&&e.kind==='rtu'&&peer?.kind==='gateway'&&!peer.logical)
   order=peer.sharedIfm?cx(peer.bbox):Infinity;
  // Keep the RTU link across a mounting gap in line with adjacent IFM links.
  // The actual cable remains RS-485 only, never a power jumper.
  const shortRtu=e.kind==='rtu'&&n.kind==='ifm'&&peer?.kind==='ifm'&&!peer.offView&&
   n.panelId===peer.panelId&&n.railSlot===peer.railSlot&&Math.abs(n.railIndex-peer.railIndex)===1;
  groups.get(key).push({edge:e,node:n,side,key:k+'Lead',near,order,shortRtu});
 }
 for(const group of groups.values()){
  group.sort((a,b)=>Number(a.near)-Number(b.near)||a.order-b.order);
  group.forEach((v,i)=>{v.edge[v.key]=lead({...v,rank:i,total:group.length},boxes,bounds);});
 }
}


// Plan sibling CCB cords together, before reserving the grid for other networks.
// A bundle is a graphic convention, NOT one daisy-chained cable: each path keeps
// its real apparatus ID, IFM ID and individual endpoints. No reassignment here.
function planUlpBundles(edges,nodes,panels,boxes,bounds,existing){
 const groups=new Map(),fixed=[];
 const addFixed=points=>{for(let i=1;i<points.length;i++)fixed.push(span(points[i-1],points[i]));};
 function span([x,y],[u,v]){
  return {h:y===v,l:Math.min(x,u),r:Math.max(x,u),t:Math.min(y,v),b:Math.max(y,v)};
 }
 // Only perpendicular intersections count; overlapping collinear strokes are
 // never accepted. Keep a little white space even next to an adjacent bundle.
 function cost(a,b){
  if(a.h===b.h){
   const overlap=a.h?Math.min(a.r,b.r)-Math.max(a.l,b.l):Math.min(a.b,b.b)-Math.max(a.t,b.t);
   const gap=a.h?Math.abs(a.t-b.t):Math.abs(a.l-b.l);
   return (overlap>=0&&gap<.01)||(overlap>4&&gap<5)?Infinity:0;
  }
  return a.l<=b.r&&a.r>=b.l&&a.t<=b.b&&a.b>=b.t?1:0;
 }
 for(const e of existing)addFixed(e.points);
 for(const e of edges){
  const a=nodes.get(e.a),b=nodes.get(e.b);
  if(e.kind!=='ulp'||e.open||e.status==='missing'||a?.kind!=='device'||b?.kind!=='ifm'||
     a.offView||b.offView||!valid(a.bbox)||!valid(b.bbox)||!e.aLead||!e.bLead||
     !panels.has(a.panelId)||!panels.has(b.panelId)){
   for(const lead of [e.aLead,e.bLead])if(lead)addFixed([lead.p,lead.q]);
   continue;
  }
  const key=JSON.stringify([a.panelId,b.panelId,b.railSlot,b.bbox.y]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({e,a,b,s:a.bbox,t:b.bbox});
 }
 // Reserve the local combs before crossing a cabinet boundary. A short
 // overflow row must not break the next panel's 12-way fan into singles.
 const remote=items=>Number(items[0].a.panelId!==items[0].b.panelId);
 const ordered=[...groups].sort((a,b)=>remote(a[1])-remote(b[1]));
 for(const [key,items] of ordered){
  const n=items.length;
  if(n<2)continue;
  items.sort((a,b)=>cx(a.t)-cx(b.t));
  const {a,b}=items[0],source=panels.get(a.panelId).bbox,host=panels.get(b.panelId).bbox;
  const left=Math.max(bounds.l,Math.min(source.x,host.x)+8),right=Math.min(bounds.r,Math.max(rx(source),rx(host))-8);
  const x1=Math.min(...items.map(q=>Math.min(q.s.x,q.t.x))),x2=Math.max(...items.map(q=>Math.max(rx(q.s),rx(q.t))));
  const minY=Math.min(...items.map(q=>Math.min(q.s.y,q.t.y)))-160,maxY=Math.max(...items.map(q=>Math.max(by(q.s),by(q.t))))+160;
  const obstacles=boxes.filter(o=>o.l<right&&o.r>left&&o.t<maxY&&o.b>minY);
  const occupied=fixed.filter(o=>o.l<right&&o.r>left&&o.t<maxY&&o.b>minY);
  const rows=items.map(({s})=>items.filter(q=>Math.abs(cy(q.s)-cy(s))<Math.min(q.s.h,s.h)*.5));
  const targetY=by(items[0].t)+1.8;
  // ULP plugs remain on the lower edge of the IFM. When its rail is
  // above the breakers, the first feeder takes the innermost vertical run.
  const overhead=items.every(q=>q.s.y>targetY);
  let best=null;
  // Outer conductors start at the outermost feeder and wrap around their
  // neighbours. Ranks are derived from actual rail coordinates, not QF names.
  const primary=!overhead&&items.some(q=>cy(q.s)<cy(items[0].s))?-1:1;
  // When the rightmost IFMs belong to another panel, keep the local
  // returns on their left. A lower row can go over the top of the upper
  // one, in parallel, rather than threading through its vertical cords.
  const upper=rows[0],bridge=!remote(items)&&!overhead&&upper.length<n&&upper.length+rows[n-1].length===n&&
   items.every((q,i)=>(i<upper.length?upper:rows[n-1]).includes(q))&&
   ordered.some(([,v])=>remote(v)&&v[0].b.panelId===b.panelId&&v[0].t.y===items[0].t.y&&
    v.every(q=>cx(q.t)>cx(items.at(-1).t)&&q.s.x<host.x));
  const between=remote(items)&&items.every(q=>q.s.x>rx(host)&&q.s.y<targetY);
  const feet=remote(items)?[14,24,36,...uniq(occupied.filter(z=>z.h&&z.t>targetY&&z.t<targetY+180).map(z=>z.t-targetY+8)).sort((a,b)=>b-a).slice(0,2)]:[14,24,36];
  const layouts=[...(bridge?['wrap']:[]),...(between?['gap']:[]),primary,-primary];
  search:for(const pitch of [8,6])for(const layout of layouts){
   const gap=layout==='gap',wrap=layout==='wrap',side=wrap||gap?-1:layout;
   const start=gap?Math.min(...items.map(q=>q.s.x))-18:side===1?x2+18:x1-18;
   const sideOf=o=>(side===1?o.r+9:o.l-9);
   const xs=uniq([start,...obstacles.map(sideOf),...occupied.map(sideOf)])
    .filter(x=>side*(x-start)>=0&&x+Math.min(0,side*(n-1)*pitch)>=left&&x+Math.max(0,side*(n-1)*pitch)<=right)
    .sort((a,b)=>(a-b)*side);
   for(const base of xs)for(const mode of ['side','top','bottom']){
    if(mode==='side'&&rows.some(r=>r.length>1))continue;
    if((gap||wrap)&&mode!=='top'||gap&&base-(n-1)*pitch<rx(host))continue;
    for(const lead of mode==='side'?[0]:[16,28,44,62])for(const foot of feet){
     const paths=[],segments=[];
     let score=0,intersections=0,existingCross=0,validPlan=true;
     for(const [i,item] of items.entries()){
      const {s,t,a,b}=item,rank=side===1?n-i-1:i;
      const trunk=base+side*(s.y>targetY?n-1-rank:rank)*pitch,tail=targetY+foot+(gap?n-1-rank:rank)*pitch;
      const row=rows[i],above=mode==='top',dir=above?-1:1;
      const at=mode==='side'?[side===1?rx(s):s.x,cy(s)]:[cx(s),above?s.y:by(s)];
      const rowEdge=above?Math.min(...row.map(q=>q.s.y)):Math.max(...row.map(q=>by(q.s)));
      const rowRank=row.filter(q=>side*(cx(q.s)-cx(s))>0).length;
      const y=mode==='side'?at[1]:rowEdge+dir*(lead+rowRank*pitch);
      const lift=wrap&&i>=upper.length;
      const route=[[at[0],y],[trunk,y]];
      if(lift){
       const lane=x2+18+(i-upper.length)*pitch,head=Math.min(...upper.map(q=>q.s.y))-lead-i*pitch;
       if(lane>right||head<bounds.t){validPlan=false;break}
       const level=rowEdge-lead-(n-1-i)*pitch;
       route.splice(0,2,[at[0],level],[lane,level],[lane,head],[trunk,head]);
      }
      const points=simplify([at,...route,[trunk,tail],[cx(t),tail],[cx(t),targetY]]);
      if(points.length<4||y<bounds.t||y>bounds.b||tail>bounds.b){validPlan=false;break;}
      const lines=[];
      for(let j=1;j<points.length;j++){
       const part=span(points[j-1],points[j]),except=j===1?a.card?.id??a.id:j===points.length-1?b.card?.id??b.id:null;
       if(!isClear(points[j-1],points[j],obstacles,except)){validPlan=false;break;}
       for(const old of segments)intersections+=cost(part,old);
       for(const old of occupied){const c=cost(part,old);score+=c*1500;existingCross+=c;}
       if(!Number.isFinite(score+intersections)){validPlan=false;break;}
       score+=part.r-part.l+part.b-part.t+44;
       lines.push(part);
      }
      if(!validPlan)break;
      segments.push(...lines);paths.push({points,trunk,tail,rank});
     }
     if(!validPlan)continue;
     score+=intersections*1000000+(8-pitch)*50*n;
     if(!best||score<best.score)best={score,paths,side,pitch,intersections};
     // The first completely clear run on the preferred side avoids individual
     // detours to save just a few millimetres. Use the same conventions on
     // subsequent panels of the row.
     if(!intersections&&!existingCross&&score<Infinity&&pitch===8&&(wrap||gap||side===primary))break search;
    }
   }
  }
  if(!best)continue; // the obstacle-aware point router remains authoritative
  for(const [i,{e}] of items.entries()){
   const {points,trunk,tail,rank}=best.paths[i];
   e.bundle={key,side:best.side===1?'right':'left',pitch:best.pitch,trunk,tail,rank,size:n,intersections:best.intersections};
   e.bundlePoints=points;
   addFixed(points);
  }
 }
}

// The top row is a star, never a horizontal bus. Sort by the *available*
// risers, not by panel number: a DIN label or a ULP bundle can move a riser
// to the other side of a switch port. On either side, the longest run goes
// nearest the switch. Each following trace turns earlier, under that run.
// No panel ID, Modbus address or actual switch port is assigned by this step.
function planEthernetFan(edges,nodes,panels,boxes,bounds,fixed){
 const groups=new Map();
 for(const e of edges){
  // Plan the PLC-to-first-station leg from the physical IO200 towards
  // the top, then return it in the true direction. IO-to-IO stays a chain.
  const reverse=e.kind==='ethercat'&&nodes.get(e.a)?.kind==='plc'&&nodes.get(e.b)?.kind==='io';
  const a=nodes.get(reverse?e.b:e.a),b=nodes.get(reverse?e.a:e.b);
  const s=reverse?e.bLead:e.aLead,t=reverse?e.aLead:e.bLead;
  const star=lan(e)&&b?.kind==='switch';
  const local=e.kind==='avr'&&e.logicalOnly&&b?.kind==='avr'&&!!b.card;
  if(!(star||local||reverse&&!a.logical&&panels.get(a.panelId)?.bays?.length)||
     e.open||!s||!t||a?.offView||b?.offView||topDevice(a)||t.side!=='bottom'||e.status==='missing')continue;
  if(!groups.has(b))groups.set(b,[]);
  const shared=reverse&&s.side==='top'&&[...nodes.values()].some(n=>n.kind==='ifm'&&n.panelId===a.panelId&&n.bbox&&Math.abs(n.bbox.y-a.bbox.y)<10);
  const high=[s.q[0],s.p[1]-26];
  groups.get(b).push({e,a,s:shared&&isClear(s.q,high,boxes)?{...s,q:high}:s,t,reverse});
 }
 const tracks=[];
 for(const line of fixed)for(let i=1;i<line.points.length;i++){
  const [x,y]=line.points[i-1],[u,v]=line.points[i];
  tracks.push({vertical:x===u,l:Math.min(x,u),r:Math.max(x,u),t:Math.min(y,v),b:Math.max(y,v)});
 }
 for(const [sw,items] of [...groups].sort(([a],[b])=>Number(a.kind==='avr')-Number(b.kind==='avr'))){
  if(items.length>32)continue; // large imports use the bounded grid router
  const bottom=by(sw.bbox),first=bottom+(sw.kind==='avr'?14:sw.kind==='plc'?94:22),used=[],ready=[];
  const X=uniq([...boxes.flatMap(o=>[o.l-7,o.r+7]),...tracks.filter(o=>o.vertical).flatMap(o=>[o.l-8,o.l+8])]);
  items.sort((a,b)=>a.s.q[0]-b.s.q[0]);
  for(const item of items){
   const {a,s,t}=item,[sx,sy]=s.q,tx=t.p[0],p=panels.get(a.panelId)?.bbox;
   if(sy<=first+8)continue;
   const lo=Math.max(bounds.l,p&&sx>=p.x&&sx<=rx(p)?p.x+5:bounds.l,s.side==='right'?sx:bounds.l);
   const hi=Math.min(bounds.r,p&&sx>=p.x&&sx<=rx(p)?rx(p)-5:bounds.r,s.side==='left'?sx:bounds.r);
   const score=x=>Math.abs(sx-x)+.32*Math.abs(tx-x)+(Math.abs(x-tx)<.01?0:30);
   const bays=item.reverse||a.kind==='pm'?panels.get(a.panelId)?.bays??[]:[];
   const lanes=bays.flatMap(bay=>{
    const xs=[];
    for(let x=bay.x+22;x<=rx(bay)-22;x+=10)xs.push(x);
    return xs;
   });
   const candidates=uniq(lanes.length?lanes:[sx,tx,...X]).filter(x=>x>=lo&&x<=hi).sort((a,b)=>score(a)-score(b));
   let best=Infinity;
   for(const x of candidates){
    let cost=score(x);
    if(cost>=best)break;
    if(used.some(v=>Math.abs(v-x)<10)||!isClear(s.q,[x,sy],boxes)||!isClear([x,sy],[x,first],boxes))continue;
    const l=Math.min(x,sx),r=Math.max(x,sx);
    for(const z of tracks){
     if(z.vertical){
      if(z.t<sy&&z.b>first&&Math.abs(z.l-x)<5){cost=Infinity;break;}
      if(z.l>=l&&z.l<=r&&z.t<=sy&&sy<=z.b)cost+=52;
     }else{
      if(z.l<r&&z.r>l&&Math.abs(z.t-sy)<5){cost=Infinity;break;}
      if(z.t>first&&z.t<sy&&z.l<=x&&x<=z.r)cost+=52;
     }
    }
    // Keep dense existing dry-contact combs clear. If no such path
    // exists, let the obstacle router choose a detour around them.
    if(item.reverse&&cost>score(x))continue;
    if(cost<best){best=cost;item.x=x;}
   }
   if(Number.isFinite(best)){used.push(item.x);ready.push(item);}
  }
  // Anchor a riser directly below the switch whenever its neighbours
  // still fit. Pack the remaining ports monotonically with a minimum pitch.
  ready.sort((a,b)=>a.x-b.x);
  const ports=ready.map(a=>a.t.p[0]).sort(sort);
  const inset=9;
  let portPitch=Math.min(22,(sw.bbox.w-2*inset)/Math.max(1,ready.length-1));
  // On a star without a PLC the switch may now sit near the leftmost
  // riser. Keep that run straight if all jacks still fit 10 mm apart.
  const pitches=ready.map(({x},i)=>x<sw.bbox.x+inset||x>rx(sw.bbox)-inset?0:Math.min(
   i?(x-sw.bbox.x-inset)/i:Infinity,
   i<ready.length-1?(rx(sw.bbox)-inset-x)/(ready.length-1-i):Infinity
  )).filter(x=>x>=10);
  if(pitches.length)portPitch=Math.min(portPitch,Math.max(...pitches));
  let prev=sw.bbox.x+inset-portPitch;
  for(const [i,item] of ready.entries()){
   const lo=prev+portPitch,hi=rx(sw.bbox)-inset-portPitch*(ready.length-i-1);
   const target=sw.kind==='plc'||item.x>=lo&&item.x<=hi?item.x:ports[i];
   item.dest=prev=Math.min(hi,Math.max(lo,target));
  }
  const laneCount=Math.max(1,ready.filter(v=>v.x<v.dest).length,ready.filter(v=>v.x>v.dest).length);
  const pitch=Math.min(16,(sw.kind==='avr'?42:82)/Math.max(1,laneCount-1));
  if(pitch<6)continue;
  const left=ready.filter(a=>a.x<a.dest),right=ready.filter(a=>a.x>a.dest).reverse();
  for(const item of ready){
   const {x,dest,s,t,e}=item,straight=x===dest;
   const level=straight?null:(x<dest?left:right).indexOf(item);
   const y=straight?first:first+level*pitch;
   if(y>=s.q[1]||!isClear([x,y],[dest,y],boxes)||!isClear([dest,y],[dest,bottom+5],boxes))continue;
   const points=simplify([s.p,s.q,[x,s.q[1]],[x,y],[dest,y],[dest,bottom]]);
   t.p=[dest,bottom];t.q=[dest,bottom+10];
   e.fan={riser:x,landing:dest,straight,lane:straight?null:y};
   if(item.reverse||item.a.kind==='pm'){
    const bay=panels.get(item.a.panelId)?.bays?.find(o=>x>=o.x&&x<=rx(o));
    if(bay)Object.assign(e.fan,{bayKind:bay.kind,bayPanelId:bay.panelId});
   }
   e.fanPoints=item.reverse?points.reverse():points;
   // Subsequent groups (e.g. SR2's local AVR links) cannot reuse the same
   // vertical or horizontal track as this Ethernet run.
   for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],[u,v]=points[i];
    tracks.push({vertical:x===u,l:Math.min(x,u),r:Math.max(x,u),t:Math.min(y,v),b:Math.max(y,v)});
   }
  }
 }
}

// Route the association to a real I/O slice as a short local fold before
// the inter-cabinet buses. A shortcut is accepted only with no obstacles,
// label intersections, common runs or crossing of the confirmed dry combs.
// If the route is blocked, the original grid router remains authoritative.
function planBindings(edges,boxes,fixed){
 const runs=[];
 function segment([x,y],[u,v]){
  return {h:y===v,l:Math.min(x,u),r:Math.max(x,u),t:Math.min(y,v),b:Math.max(y,v)};
 }
 const parts=pts=>pts.slice(1).map((b,j)=>segment(pts[j],b));
 for(const item of fixed)runs.push(...parts(item.points));
 for(const e of edges)if(!e.binding&&!e.bundlePoints&&!e.fanPoints)
  for(const p of [e.aLead,e.bLead])if(p)runs.push(segment(p.p,p.q));
 const clash=(s,r)=>s.h===r.h?
   s.h?Math.abs(s.t-r.t)<5&&s.r>r.l&&r.r>s.l:Math.abs(s.l-r.l)<5&&s.b>r.t&&r.b>s.t:
   s.r>=r.l&&r.r>=s.l&&s.b>=r.t&&r.b>=s.t;
 // The inside bend is the leftmost source for left-going slices,
 // but the rightmost for right-going slices. Channel order never changes.
 const rank=e=>{
  const [s,t]=e.kind==='di'?[e.bLead,e.aLead]:[e.aLead,e.bLead];
  return s&&t?(s.p[0]<t.p[0]?-s.p[0]:s.p[0]):0;
 };
 for(const e of edges.filter(e=>e.binding).sort((a,b)=>rank(a)-rank(b))){
  const di=e.kind==='di';
  const low=di?e.aLead:e.bLead,top=di?e.bLead:e.aLead;
  if(!low||!top||low.side!=='top'||top.side!=='bottom')continue;
  const [x,y]=top.q,[tx,ty]=low.q;
  if(ty<=y+12)continue;
  const turns=uniq([y+4,ty-4,(y+ty)/2,...boxes.flatMap(o=>[o.b+8,o.t-8]),...runs.flatMap(o=>[o.b+8,o.t-8])]);
  for(const turn of turns){
   if(turn<y+4||turn>ty-4)continue;
   const candidate=[top.q,[x,turn],[tx,turn],low.q];
   if(candidate.slice(1).some((b,j)=>!isClear(candidate[j],b,boxes)))continue;
   const route=simplify([top.p,...candidate,low.p]);
   const lines=parts(route);
   if(lines.some(s=>runs.some(r=>clash(s,r))))continue;
   e.bindingPoints=di?route.reverse():route;
   runs.push(...lines);fixed.push({points:e.bindingPoints,port:e.kind});break;
  }
 }
}

// Compressed rectilinear grid. The centre of each padded obstacle is sampled,
// so a long move between neighbouring coordinates cannot jump over a label.
// A* costs favour few bends, independent traces and perpendicular crossings.
function router(bounds,boxes,edges,existing,refine=false){
 const detour=refine==='detour';
 const xs=[bounds.l,bounds.r],ys=[bounds.t,bounds.b];
 for(const o of boxes){xs.push(o.l,(o.l+o.r)/2,o.r);ys.push(o.t,(o.t+o.b)/2,o.b);}
 for(const e of edges)for(const t of [e.aLead,e.bLead])if(t){
  const [x,y]=t.q;xs.push(x,t.p[0]);ys.push(y,t.p[1]);
  if(!e.jumper){xs.push(x-6,x+6);ys.push(y-6,y+6);}
 }
 // Reserve transverse tracks directly under the ULP returns. Without these
 // grid coordinates a clear path can be pushed into the dimension strip.
 const tails=new Map();
 for(const a of existing){
  for(const [x,y] of a.points){xs.push(x);ys.push(y);}
  if(refine)for(let i=1;i<a.points.length;i++){
   const [x,y]=a.points[i];
   if(x===a.points[i-1][0])xs.push(x-6,x+6);else ys.push(y-6,y+6);
  }
  if(a.port==='ulp'&&a.bundle)tails.set(a.bundle.key,Math.max(tails.get(a.bundle.key)??0,a.bundle.tail));
 }
 for(const y of tails.values())ys.push(y+12,y+22);
 const X=uniq(xs.filter(v=>v>=bounds.l&&v<=bounds.r)),Y=uniq(ys.filter(v=>v>=bounds.t&&v<=bounds.b));
 const w=X.length,h=Y.length,N=w*h;
 const xi=new Map(X.map((v,i)=>[v,i])),yi=new Map(Y.map((v,i)=>[v,i]));
 // Oversized/invalid imports must not reserve unbounded browser memory.
 if(!N||N>(detour?125000:1800000))return (a,b)=>isClear(a,b,boxes)&&(a[0]===b[0]||a[1]===b[1])?[a,b]:null;
 const dry=new Uint8Array(N);
 const solid=new Uint8Array(N),occ=new Uint8Array(N*2),cross=new Uint8Array(N);
 const dist=new Float64Array(2*N),tree=new Int32Array(2*N),stamp=new Uint32Array(2*N);
 let route=0;
 for(const o of boxes){
  const x1=o.l<bounds.l?0:xi.get(o.l)+1,x2=o.r>bounds.r?w:xi.get(o.r);
  const y1=o.t<bounds.t?0:yi.get(o.t)+1,y2=o.b>bounds.b?h:yi.get(o.b);
  if(x1>=x2||y1>=y2||![x1,x2,y1,y2].every(Number.isFinite))continue;
  for(let y=y1;y<y2;y++)solid.fill(1,y*w+x1,y*w+x2);
 }
 function record(points,isDry=false,cord=false){
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],[u,v]=points[i];
   const a=xi.get(x)+w*yi.get(y),b=xi.get(u)+w*yi.get(v);
   if(!Number.isFinite(a+b)||(x!==u&&y!==v))continue;
   const vert=x===u,step=vert?w:1;
   const values=vert?X:Y,base=vert?xi.get(x):yi.get(y),coord=values[base];
   let low=base,high=base;
   const spacing=detour?4:5;
   while(low&&coord-values[low-1]<spacing)low--;
   while(high+1<values.length&&values[high+1]-coord<spacing)high++;
   for(let j=Math.min(a,b);j<Math.max(a,b);j+=step){
    for(let q=low;q<=high;q++)occ[j+(vert?N:0)+(q-base)*(vert?1:w)]=1;
    cross[j]|=cord?(vert?10:5):(vert?2:1);
    if(detour)cross[j+step]|=vert?2:1;
    if(isDry){
     dry[j]|=vert?2:1;
     dry[j+step]|=vert?2:1;
    }
   }
  }
 }
 existing.forEach(e=>record(e.points,e.port==='di'||e.port==='do',e.port==='ulp'));
 for(const e of edges)for(const t of [e.aLead,e.bLead])if(t)record([t.p,t.q]);
 function find(a,b,bridge,upstream,binding,ethercat,interpanel){
  if(bridge){
   // Last IFM and its gateway on one DIN rail: turn in the narrow gap
   // between them, not across the whole row of modules or through its label.
   const x=a[0]+Math.sign(b[0]-a[0])*Math.min(11,Math.abs(a[0]-b[0])/2),p=[x,a[1]],q=[x,b[1]];
   if(isClear(a,p,boxes)&&isClear(p,q,boxes)&&isClear(q,b,boxes)){
    record([a,p,q,b]);return [a,p,q,b];
   }
  }
  const start=xi.get(a[0])+w*yi.get(a[1]),goal=xi.get(b[0])+w*yi.get(b[1]);
  if(!Number.isFinite(start+goal)||solid[start]||solid[goal])return null;
  if(start===goal)return [a];
  route++;
  const queue=[];
  function offer(pos,cost,prev){
   if(stamp[pos]===route&&dist[pos]<=cost)return;
   dist[pos]=cost;stamp[pos]=route;tree[pos]=prev;
   const j=pos%N;
   const rank=cost+Math.abs(X[j%w]-b[0])+Math.abs(Y[Math.floor(j/w)]-b[1]);
   let k=queue.length;
   while(k){const p=(k-1)>>1;if(queue[p].rank<=rank)break;queue[k]=queue[p];k=p;}
   queue[k]={pos,cost,rank};
  }
  offer(start,0,-1);offer(start+N,0,-1);
  while(queue.length){
   const {pos,cost}=queue[0],last=queue.pop();
   if(queue.length){
    let i=0;
    while(2*i+1<queue.length){
     let j=i*2+1;
     if(j+1<queue.length&&queue[j+1].rank<queue[j].rank)j++;
     if(queue[j].rank>=last.rank)break;
     queue[i]=queue[j];i=j;
    }
    queue[i]=last;
   }
   if(cost!==dist[pos])continue;
   const k=pos%N,i=k%w,j=Math.floor(k/w);
   if(k===goal){
    const path=[];
    for(let n=pos;n>=0;n=tree[n]){
     const at=n%N;path.push([X[at%w],Y[Math.floor(at/w)]]);
    }
    path.reverse();record(path,!!binding);return simplify(path);
   }
   const next=(to,vert,len)=>{
    if(solid[to])return;
    const turn=(pos>=N)!==vert?(refine?48:32):0;
    // Sharing even one short grid edge visually joins independent circuits.
    // Prefer a perpendicular crossing or a wider detour over that ambiguity.
    const cell=Math.min(k,to);
    if(detour&&occ[cell+(vert?N:0)]&&k!==start&&to!==goal)return;
    const line=(cross[cell]&(vert?2:1))?5000+len*80:
     occ[cell+(vert?N:0)]?(refine==='lane'?1000+len*14:binding?len*80+1200:len*9+20):0;
    // A transverse feeder is cheap to draw individually but turns an
    // adjacent 20-DI bundle into a lattice. Route transit buses around
    // the whole fan before considering an unavoidable crossing.
    const crossing=detour?(cross[to]&(vert?1:2)?2400:0):
     refine?(cross[to]&(vert?1:2)?(dry[to]?1800:950):0):
     (dry[to]&(vert?1:2))?510:
     (cross[to]&(vert?1:2))?(binding?405:upstream&&Y[Math.floor(to/w)]<300?1450:
       (ethercat||interpanel)&&(cross[to]&(vert?4:8))?175:20):0;
    // An EtherCAT daisy chain can bypass the bottom of a populated
    // comb rather than cut through all its command wires.
    const outside=upstream&&Y[Math.floor(to/w)]>Math.max(a[1],b[1])?len*(ethercat?1.2:9):0;
    const trunk=upstream&&!vert&&Y[j]>260?len*.5:0;
    offer(to+(vert?N:0),cost+len+turn+line+crossing+outside+trunk,pos);
   };
   if(i<w-1)next(k+1,false,X[i+1]-X[i]);
   if(i)next(k-1,false,X[i]-X[i-1]);
   if(j<h-1)next(k+w,true,Y[j+1]-Y[j]);
   if(j)next(k-w,true,Y[j]-Y[j-1]);
  }
  return null;
 }
 return find;
}

// Only reconsider real conflicts after the last jack and every dry contact has
// a route. Fixed addresses, endpoints, open leads, short jumpers and approved
// ULP groups must stay intact. The optional pass is bounded for large boards.
function spansOf(points){
 const out=[];
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i];
  out.push({l:Math.min(x,u),r:Math.max(x,u),t:Math.min(y,v),b:Math.max(y,v),h:y===v});
 }
 return out;
}
function conflicts(lines,others,kind){
 let count=0,same=0,close=0,overlap=0,touch=0;
 for(const a of lines)for(const obj of others)for(const b of obj.lines){
  const dx=Math.min(a.r,b.r)-Math.max(a.l,b.l),dy=Math.min(a.b,b.b)-Math.max(a.t,b.t);
  if(a.h===b.h){
   if((a.h?dx:dy)<.001)continue;
   const gap=-(a.h?dy:dx);
   if(gap<.001)overlap++;
   else if(gap<4&&(a.h?dx:dy)>5)close++;
  }else if(dx>=-.001&&dy>=-.001){
   count++;if(obj.kind===kind)same++;
   const v=a.h?b:a,h=a.h?a:b;
   if(!(v.l>h.l+.001&&v.l<h.r-.001&&h.t>v.t+.001&&h.t<v.b-.001))touch++;
  }
 }
 return {count,same,close,overlap,touch,rank:overlap*500+same*6+count};
}
const lengthOf=parts=>parts.reduce((sum,z)=>sum+z.r-z.l+z.b-z.t,0);
function stub(p,v){
 const k=Math.min(1,8/Math.max(.001,Math.abs(p[0]-v[0])+Math.abs(p[1]-v[1])));
 return [p[0]+(v[0]-p[0])*k,p[1]+(v[1]-p[1])*k];
}
function routeGrid(entry,others,bounds,boxes,refinement=true){
 const {points:pts,wire}=entry,p=pts[0],q=pts.at(-1);
 const first=stub(p,pts[1]),last=stub(q,pts.at(-2));
 let start=first,end=last,tail=[q],head=[p];
 // Preserve the reserved upper part of any assigned riser. Search below
 // that point, where a gateway might otherwise cross the entire ULP bank.
 if(wire.fan?.bayKind){
  const i=entry.lines.findIndex(s=>!s.h&&s.l===wire.fan.riser&&s.b-s.t>220);
  if(i<0)return;
  const z=entry.lines[i],tip=[z.l,Math.max(z.t+190,Math.min(z.b-9,bounds.t+450))];
  if(pts[i][1]<pts[i+1][1]){head=pts.slice(0,i+1);start=tip;}
  else{tail=pts.slice(i+1);end=tip;}
 }
 // Crop only the search grid. Evaluate the result against the complete scene.
 const xs=pts.map(v=>v[0]),ys=pts.map(v=>v[1]);
 const l=Math.max(bounds.l,Math.min(...xs)-520),r=Math.min(bounds.r,Math.max(...xs)+520);
 const detour=refinement==='detour';
 const t=Math.max(bounds.t,Math.min(...ys)-(detour?320:155)),b=Math.min(bounds.b,Math.max(...ys)+(detour?355:245));
 if([start,end].some(([x,y])=>x<l||x>r||y<t||y>b))return;
 const blocks=boxes.filter(o=>o.l<=r&&o.r>=l&&o.t<=b&&o.b>=t);
 const fixed=[];
 for(const o of others)for(const z of o.lines){
  if(z.l>r||z.r<l||z.t>b||z.b<t)continue;
  fixed.push({points:[[Math.max(l,z.l),Math.max(t,z.t)],[Math.min(r,z.r),Math.min(b,z.b)]],port:o.kind});
 }
 if(blocks.length+fixed.length>1100)return;
 const tips=[{aLead:{p,q:start},bLead:{p:q,q:end}}];
 const find=router({l,r,t,b},blocks,tips,fixed,refinement);
 const middle=find(start,end,false,false,false,false,false);
 if(!middle||middle.some((v,i)=>i&&!isClear(v,middle[i-1],blocks)))return;
 const trial=simplify([...head,...middle,...tail]);
 if(trial.length<2||trial.length>Math.min(14,pts.length+6))return;
 const inward=(u,v,w)=>(v[0]-u[0])*(w[0]-u[0])+(v[1]-u[1])*(w[1]-u[1])>0;
 if(!inward(p,first,trial[1])||!inward(q,last,trial.at(-2)))return;
 // A connected up-link in a specified side bay must keep a vertical trunk there.
 if(wire.fan?.bayKind){
  const x=wire.fan.riser;
  if(!spansOf(trial).some(z=>!z.h&&z.l===x&&z.b-z.t>180))return;
 }
 return trial;
}
export function clearWireCrossings(paths,bounds,boxes,panels=null){
 if(paths.length>260)return;
 const all=paths.flatMap(wire=>(wire.segments??[wire.points]).filter(pts=>pts?.length>=2)
  .map(points=>({wire,points,kind:wire.kind||wire.port,lines:spansOf(points)})));
 const othersFor=e=>all.filter(o=>o!==e);
 function apply(e,pts){
  e.points=pts;e.lines=spansOf(pts);e.wire.points=pts;
  if(e.wire.segments)e.wire.segments=[pts];
  if(e.wire.bundle?.direct)e.wire.bundle={...e.wire.bundle,rerouted:true};
 }
 // A panel may spill onto a second DIN rail below its normal mounting area.
 // Move a long dry-contact run into a free lane alongside the printed rail
 // captions, without swapping jacks or moving the cabinet / its labels.
 if(panels){
  const captions=boxes.filter(o=>o.caption);
  for(const e of all){
   const {wire,points:p}=e,owner=panels.get(wire.panelId)?.bbox;
   if(!owner||wire.open||!wire.bundle?.direct||wire.bundle.paired||!['di','do'].includes(e.kind)||p.length!==6)continue;
   const [a,u,v,z,w,b]=p;
   if(u[1]!==v[1]||v[0]!==z[0]||z[1]!==w[1]||Math.abs(z[1]-v[1])<160||isClear(v,z,captions))continue;
   const min=owner.x+10,max=owner.x+owner.w-10,others=othersFor(e),before=conflicts(e.lines,others,e.kind);
   if(min>=max)continue;
   const candidates=[min,max,...boxes.flatMap(o=>[o.l-6,o.r+6]),...others.flatMap(o=>o.lines.filter(k=>!k.h).flatMap(k=>[k.l-6,k.r+6]))];
   let best=null,rank=Infinity;
   for(const x of uniq(candidates).filter(x=>x>=min&&x<=max).sort((a,b)=>Math.abs(a-v[0])-Math.abs(b-v[0]))){
    const c=[x,u[1]],d=[x,w[1]];
    if(Math.abs(x-u[0])<4||Math.abs(x-w[0])<4||!isClear(u,c,boxes)||!isClear(c,d,boxes)||!isClear(d,w,boxes))continue;
    const trial=[a,u,c,d,w,b],lines=spansOf(trial),after=conflicts(lines,others,e.kind);
    if(after.overlap||after.touch>before.touch||after.count>before.count||after.close>before.close||after.same>before.same)continue;
    const cost=after.rank*3000+Math.abs(x-v[0]);
    if(cost<rank){rank=cost;best=trial;}
   }
   if(best){apply(e,best);wire.bundle.track=best[2][0];}
  }
 }
 // A final horizontal EtherCAT approach can cross every short RTU
 // bridge on the common IFM rail. Try a higher full-width approach with
 // exactly the same terminal x-coordinates, not a detour between modules.
 const railJumps=all.filter(o=>o.kind==='rtu'&&o.wire.jumper&&!o.wire.open);
 if(panels&&railJumps.length)for(const e of all){
  if(e.kind!=='ethercat'||e.wire.open||e.wire.jumper||e.wire.locked||e.wire.fan?.bayKind)continue;
  const old=conflicts(e.lines,railJumps,e.kind);
  if(!old.count)continue;
  const {points:pts}=e,others=othersFor(e),before=conflicts(e.lines,others,e.kind);
  const railLines=railJumps.flatMap(z=>z.lines);
  for(let i=2;i<pts.length-1;i++){
   const h=e.lines[i-1];
   if(!h?.h||h.r-h.l<50)continue;
   const hit=railLines.filter(z=>!z.h&&z.l>h.l+.001&&z.l<h.r-.001&&h.t>z.t+.001&&h.t<z.b-.001);
   if(!hit.length)continue;
   const top=Math.min(...hit.map(z=>z.t));
   const a=pts[i-2],b=pts[i-1],c=pts[i],d=pts[i+1];
   if(a[0]!==b[0]||c[0]!==d[0])continue;
   // Higher, parallel tracks are available wherever nearby labels or
   // another service cable push the landing away from the backplane.
   const candidates=[...Array.from({length:25},(_,i)=>top-6-i),...boxes.map(z=>z.t-7),...others.flatMap(o=>o.lines.filter(z=>z.h).map(z=>z.t-7))].filter(y=>y<=top-6&&y>=top-112);
   let best=null,rank=Infinity;
   for(const y of uniq(candidates).sort((u,v)=>v-u)){
    const B=[b[0],y],C=[c[0],y];
    if(y<=bounds.t||(y-a[1])*(b[1]-a[1])<=0||(d[1]-y)*(d[1]-c[1])<=0||!isClear(i===2?stub(a,B):a,B,boxes)||!isClear(B,C,boxes)||!isClear(C,i===pts.length-2?stub(d,C):d,boxes))continue;
    const trial=simplify([...pts.slice(0,i-1),B,C,...pts.slice(i+1)]),lines=spansOf(trial);
    if(conflicts(lines,railJumps,e.kind).count>=old.count)continue;
    const after=conflicts(lines,others,e.kind);
    if(after.overlap||after.touch>before.touch||after.count>before.count||after.close>before.close||after.same>before.same)continue;
    const cost=after.rank*3000+lengthOf(lines);
    if(cost<rank){rank=cost;best=trial;}
   }
   if(best){apply(e,best);break;}
  }
 }
 // An unobstructed single elbow can free the former straight switch port
 // for a detour around a complete ULP group. No terminal is exchanged.
 if(panels)for(const e of all){
  const {wire,points:pts}=e;
  if(e.kind!=='tcp'||!wire.fan||wire.fan.straight||wire.open||pts.length<4)continue;
  const a=pts[0],b=pts.at(-1),corner=[b[0],a[1]];
  if(pts[1][1]!==a[1]||pts.at(-2)[0]!==b[0]||(b[0]-a[0])*(pts[1][0]-a[0])<=0||Math.abs(b[0]-a[0])<10||a[1]-b[1]<10)continue;
  const simple=[a,corner,b],other=othersFor(e),lines=spansOf(simple);
  if(lengthOf(lines)>lengthOf(e.lines)+60||!isClear(stub(a,corner),corner,boxes)||!isClear(corner,stub(b,corner),boxes))continue;
  const test=conflicts(lines,other,e.kind);
  if(test.rank||test.close)continue;
  apply(e,simple);wire.fan={riser:b[0],landing:b[0],lane:null,straight:true};
 }
 function refine(mode,limit,minCross){
  const trouble=all.filter(e=>!e.wire.open&&!e.wire.jumper&&!e.wire.locked&&!e.wire.bundle?.paired&&
   (e.kind!=='ulp'||panels&&!e.wire.bundle)&&e.points.length>2)
   .map(e=>({e,rank:conflicts(e.lines,othersFor(e),e.kind).rank})).filter(x=>x.rank).sort((a,b)=>b.rank-a.rank);
  for(const {e} of trouble.slice(0,limit)){
   const other=othersFor(e),before=conflicts(e.lines,other,e.kind);
   if(!before.rank||before.count<minCross)continue;
   const wire=e.wire;
   if(mode==='detour'&&(wire.fan?.straight||e.kind==='ulp'||wire.bundle?.ascending))continue;
   if(wire.fan?.straight&&!other.some(v=>v.wire.fan?.straight&&v.kind===e.kind))continue;
   const trial=routeGrid(e,other,bounds,boxes,mode);
   if(!trial)continue;
   const lines=spansOf(trial),after=conflicts(lines,other,e.kind);
   if(after.overlap||after.touch>before.touch||after.count>before.count||after.same>before.same||after.rank>=before.rank||after.close>before.close)continue;
   if(mode==='detour'){
    const saved=before.count-after.count;
    if(saved<=0||trial.length>e.points.length+Math.min(4,2*saved)||
       lengthOf(lines)>lengthOf(e.lines)+Math.min(950,300+saved*155))continue;
    const b=panels?.get(wire.panelId)?.bbox;
    if(b&&wire.bundle?.direct&&trial.some(([x])=>x<b.x||x>b.x+b.w))continue;
    // A long route may not circle back through its reserved upper riser.
    if(lines.some((z,i)=>conflicts([z],[{lines:lines.slice(i+2)}],e.kind).rank))continue;
   }
   if(lengthOf(lines)>lengthOf(e.lines)*1.45+Math.min(1350,400+100*(before.count-after.count)))continue;
   apply(e,trial);
   if(wire.fan){
    const f={...wire.fan,straight:trial.length===3&&trial[1][0]===trial.at(-1)[0]};
    const main=lines.filter(z=>!z.h).sort((a,b)=>b.b-b.t-a.b+a.t)[0];
    if(main&&!f.bayKind)f.riser=main.l;
    f.lane=f.straight?null:(e.kind==='ethercat'?trial[1]:trial.at(-2))[1];wire.fan=f;
   }
  }
 }
 refine(true,16,1);
 // Once neighbouring traces settle, a small second pass can reroute a bus
 // around an entire bank while retaining clearance around the new run.
 if(panels)refine('lane',5,3);
 // A shelf can move as one piece without moving the terminals. In
 // particular an EtherCAT shelf leaving the PLC should pass above
 // the switch fan, not cut through each riser on the way to its bay.
 for(const e of all){
  const w=e.wire;
  if(w.open||w.locked||w.jumper||w.bundle?.paired||w.bundle?.ascending||e.kind==='ulp'||e.points.length<4)continue;
  const other=othersFor(e);
  let before=conflicts(e.lines,other,e.kind);
  if(!before.count)continue;
  for(let i=1;i<e.lines.length-1&&before.count;i++){
   const h=e.lines[i].h,k=h?1:0,z=e.lines[i],p=e.points;
   if(!h&&w.fan?.bayKind&&z.l===w.fan.riser||!conflicts([z],other,e.kind).count&&!(w.fan&&h))continue;
   const a=p[i-1],b=p[i],c=p[i+1],d=p[i+2];
   if(a[k]===b[k]||c[k]===d[k])continue;
   const owner=panels?.get(w.panelId)?.bbox;
   const min=h?bounds.t:w.bundle?.direct&&owner?owner.x+5:bounds.l;
   const max=h?bounds.b:w.bundle?.direct&&owner?rx(owner)-5:bounds.r;
   const start=b[k],near=[a[k],d[k]];
   for(const obj of other)for(const l of obj.lines){
    if(h===l.h)continue;
    if(h?l.l>=z.l&&l.l<=z.r:l.t>=z.t&&l.t<=z.b)near.push(h?l.t:l.l,h?l.b:l.r);
   }
   const offsets=uniq(near.flatMap(v=>[v-10,v+10,v-5,v+5])).filter(v=>v>=min&&v<=max&&
    Math.abs(start-v)<430&&(v-a[k])*(start-a[k])>0&&(v-d[k])*(start-d[k])>0).sort((a,b)=>Math.abs(a-start)-Math.abs(b-start));
   let best=null,score=before.rank;
   for(const v of offsets.slice(0,40)){
    const B=b.slice(),C=c.slice();B[k]=C[k]=v;
    if(!isClear(i===1?stub(a,B):a,B,boxes)||!isClear(B,C,boxes)||!isClear(C,i+2===p.length-1?stub(d,C):d,boxes))continue;
    const trial=p.slice();trial[i]=B;trial[i+1]=C;
    const lines=spansOf(trial),after=conflicts(lines,other,e.kind);
    if(after.count>=before.count||after.rank>=score||after.overlap||after.touch||after.close>before.close||after.same>before.same||
       lengthOf(lines)>lengthOf(e.lines)+300||lines.some((l,j)=>conflicts([l],[{lines:lines.slice(j+2)}],e.kind).rank))continue;
    best={trial,after};score=after.rank;if(!score)break;
   }
   if(!best)continue;
   apply(e,best.trial);before=best.after;
   if(!h&&w.bundle?.direct)w.bundle.track=e.points[i][0];
   if(w.fan&&h&&(i===1&&e.kind==='ethercat'||i===e.lines.length-2&&e.kind==='tcp'))w.fan.lane=e.points[i][1];
  }
 }
 // Look around a whole comb of parallel lines. Keep the assigned side bay
 // and reject a distant or needlessly convoluted route for a single crossing.
 refine('detour',8,1);
}
function endSymbol(g,t,id,layer,continuation){
 const [x,y]=t.q;
 if(continuation){
  const [dx,dy]=sides[t.side];
  for(const z of [-1,1])g.line(x,y,x-5*dx+dy*z*3,y-5*dy+dx*z*3,layer,id);
 }else{
  g.line(x-2.7,y-2.7,x+2.7,y+2.7,'SMART_WARN',id);
  g.line(x-2.7,y+2.7,x+2.7,y-2.7,'SMART_WARN',id);
 }
}
function replanGatewayRisers(edges,nodes,panels,boxes,bounds,fixed){
 const bays=[...panels.values()].flatMap(p=>p.bays??[]);
 // A filtered incomer without a side bay still has its own switch uplink.
 if(!bays.length&&panels.size===1)return;
 const possible=edges.filter(e=>{
  const a=nodes.get(e.a),b=nodes.get(e.b);
  return lan(e)&&a?.kind==='gateway'&&!a.logical&&topDevice(b)&&panels.get(a.panelId)?.bays&&
   !a.offView&&!b.offView&&!e.open&&e.aLead&&e.bLead&&e.bLead.side==='bottom';
 });
 const fixedLines=fixed.flatMap(z=>z.points.slice(1).map(([x,y],i)=>{const [u,v]=z.points[i];return {x,y,u,v};}));
 const chosen=[];
 const separated=(pts)=>{
  for(let i=1;i<pts.length;i++){
   const [x,y]=pts[i],[u,v]=pts[i-1],h=y===v;
   if([...fixedLines,...chosen].some(l=>{
    if((l.y===l.v)!==h)return false;
    const span=h?Math.min(Math.max(x,u),Math.max(l.x,l.u))-Math.max(Math.min(x,u),Math.min(l.x,l.u)):
      Math.min(Math.max(y,v),Math.max(l.y,l.v))-Math.max(Math.min(y,v),Math.min(l.y,l.v));
    return span>5&&Math.abs(h?y-l.y:x-l.x)<4;
   }))return false;
  }
  return true;
 };
 const distance=(x,b)=>x<b.x?b.x-x:x>b.x+b.w?x-b.x-b.w:0;
 const within=(x,y)=>x>=bounds.l&&x<=bounds.r&&y>=bounds.t&&y<=bounds.b;
 const anchor=(box,side,f)=>{
  const left=side==='left',right=side==='right',top=side==='top',h=left||right;
  const x=h?(left?box.x:rx(box)):box.x+box.w*f,y=h?box.y+box.h*f:top?box.y:by(box);
  return {p:[x,y],q:[x+(left?-9:right?9:0),y+(h?0:top?-9:9)],side};
 };
 const direct=new Map();
 for(const [index,e] of possible.entries()){
  const a=nodes.get(e.a),b=nodes.get(e.b),orig=e.aLead,t=e.bLead,[tx,ty]=t.q;
  if(e.kind==='tcp'&&e.fan?.straight&&e.fanPoints?.length===3){
   const [,bend]=e.fanPoints;
   if(isClear(orig.q,bend,boxes)&&isClear(bend,t.q,boxes)&&separated(e.fanPoints))
    direct.set(e,{aLead:orig,fan:e.fan,fanPoints:e.fanPoints});
  }
  const previous=e.fan;
  const oldFan=e.fanPoints;
  delete e.fan;delete e.fanPoints;e.needsBay=true;
  const serial=edges.filter(r=>r.kind==='rtu'&&!r.open&&(r.a===e.a||r.b===e.a))
   .map(r=>r.a===e.a?r.aLead:r.bLead).filter(Boolean);
  // Keep the rise in the same column if possible. A distant cable bay
  // must not pull a wire across another column's devices and ULP bundle.
  const rank=bay=>distance(cx(a.bbox),bay)+(bay.panelId===a.panelId?0:80)+
   ((orig.side==='right'&&rx(bay)<cx(a.bbox)||orig.side==='left'&&bay.x>cx(a.bbox))?(a.sharedIfm?500:200):0);
  const ordered=bays.slice().sort((u,v)=>rank(u)-rank(v)||u.x-v.x);
  let found=null;
  for(const bay of ordered){
   const sides=serial.length?[orig.side]:[cx(a.bbox)<bay.x?'right':'left','top','bottom'];
   const choices=[orig,...sides.flatMap(side=>[.22,.42,.62,.82].map(f=>anchor(a.bbox,side,f)))]
    .filter(s=>serial.every(j=>s.side!==j.side&&Math.abs(s.p[1]-j.p[1])>20));
   for(const s of choices){
    const [sx,sy]=s.q;
    if(!within(sx,sy)||!isClear(s.p,s.q,boxes,a.card?.id??a.id))continue;
    const xs=[];
    for(let x=bay.x+22;x<=bay.x+bay.w-22;x+=10)xs.push(x);
    xs.sort((x,y)=>Math.abs(sx-x)-Math.abs(sx-y));
    // A turn below the return of a ULP bundle often avoids cutting every
    // cord in the row. Compare entry levels before taking the shortest one.
    const near=xs[0],local=fixedLines.filter(o=>Math.min(o.x,o.u)<=Math.max(sx,near)&&Math.max(o.x,o.u)>=Math.min(sx,near));
    const cost=y=>{
     let c=Math.abs(y-sy);
     for(const z of local)if(z.x===z.u?
      Math.min(z.y,z.v)<=y&&Math.max(z.y,z.v)>=y:
      Math.min(z.x,z.u)<=sx&&Math.max(z.x,z.u)>=sx&&z.y<=Math.max(y,sy)&&z.y>=Math.min(y,sy))c+=500;
     return c;
    };
    const yIn=uniq([sy,a.bbox.y-12,by(a.bbox)+12,...boxes.flatMap(o=>[o.t-7,o.b+7]).filter(v=>Math.abs(v-sy)<170),
     ...local.filter(o=>o.y===o.v&&Math.abs(o.y-sy)<205).flatMap(o=>[o.y-8,o.y+8])])
     .map(y=>({y,c:cost(y)})).sort((a,b)=>a.c-b.c).map(v=>v.y);
    const first=Math.max(ty+12,by(b.bbox)+20),last=Math.min(bay.y-14,sy-10,first+140);
    const landings=[];
    for(let y=first+4*(index%4);y<=last;y+=16)landings.push(y);
    if(previous?.lane>=first&&previous.lane<=last)landings.unshift(previous.lane);
    for(const x of xs){
     if(found)break;
     for(const entry of yIn){
      if(found)break;
      // A schematic rack below the enclosure enters the same side bay from below.
      if(entry<=bay.y+4||(!a.diagramOnly&&entry>=bay.y+bay.h-4)||!within(x,entry)||!isClear(s.q,[sx,entry],boxes)||!isClear([sx,entry],[x,entry],boxes))continue;
      if(entry===sy&&((s.side==='left'&&x>sx)||(s.side==='right'&&x<sx)))continue;
      for(const up of landings){
       if(up>=entry||!within(x,up)||!isClear([x,entry],[x,up],boxes)||!isClear([x,up],[tx,up],boxes)||!isClear([tx,up],t.q,boxes))continue;
       const pts=simplify([s.p,s.q,[sx,entry],[x,entry],[x,up],[tx,up],t.q,t.p]);
       if(!separated(pts))continue;
       e.aLead=s;e.fan={riser:x,landing:tx,lane:up,bayKind:bay.kind,bayPanelId:bay.panelId};e.fanPoints=pts;
       found=pts;break;
      }
     }
    }
    if(found)break;
   }
   if(found)break;
  }
  // A remote side bay can pull the gateway cable back through the adjacent
  // IFM bank. Keep the short in-panel approach if it is clearer. A cable
  // bay at equal cost remains preferable. Preserve the actual jack.
  if(oldFan&&previous&&found){
   const crossings=pts=>pts.slice(1).reduce((sum,[x,y],i)=>{
    const [u,v]=pts[i];
    return sum+fixedLines.filter(l=>(l.v===l.y)!==(v===y)&&
      Math.max(Math.min(x,u),Math.min(l.x,l.u))<=Math.min(Math.max(x,u),Math.max(l.x,l.u))&&
      Math.max(Math.min(y,v),Math.min(l.y,l.v))<=Math.min(Math.max(y,v),Math.max(l.y,l.v))).length;
   },0);
   const local=panels.get(a.panelId).bbox;
   const keep=previous.riser>local.x&&previous.riser<rx(local)&&separated(oldFan)&&
    oldFan.slice(1).every((pt,i)=>isClear(oldFan[i],pt,boxes,i===0?a.card?.id??a.id:i===oldFan.length-2?b.card?.id??b.id:null))&&
    crossings(oldFan)<crossings(found);
   if(keep){e.aLead=orig;e.fan=previous;e.fanPoints=oldFan;}
   // If both approaches cut the local controller leads, try a clear channel
   // alongside the neighbouring gateway, with a separate turn below the DIN rail.
   const [sx,sy]=orig.q,up=previous.lane;
   if(up&&crossings(e.fanPoints)&&b.kind==='switch'&&!previous.straight){
    const near=chosen.filter(l=>l.x===l.u&&Math.abs(l.y-l.v)>500&&Math.abs(l.x-sx)<900);
    const options=uniq([...near.flatMap(l=>[l.x-16,l.x+16]),local.x+16,rx(local)-16])
     .sort((u,v)=>Math.abs(u-sx)-Math.abs(v-sx));
    bypass:for(const x of options)for(const y of [by(a.bbox)+12,by(a.bbox)+28,a.bbox.y-16]){
     if(!within(x,y)||!within(x,up)||y<=up)continue;
     const pts=simplify([orig.p,orig.q,[sx,y],[x,y],[x,up],[tx,up],t.p]);
     if(!pts.slice(1).every((pt,i)=>isClear(pts[i],pt,boxes,i===0?a.card?.id??a.id:i===pts.length-2?b.card?.id??b.id:null)))continue;
     const lower=pts.slice(0,-2);
     if(!separated(pts)||crossings(lower)||lower.slice(1).some(([x,y],i)=>{
      const [u,v]=lower[i];
      return chosen.some(l=>Math.max(Math.min(x,u),Math.min(l.x,l.u))<=Math.min(Math.max(x,u),Math.max(l.x,l.u))&&
       Math.max(Math.min(y,v),Math.min(l.y,l.v))<=Math.min(Math.max(y,v),Math.max(l.y,l.v)));
     }))continue;
     e.aLead=orig;e.fan={riser:x,landing:tx,lane:up,straight:false};e.fanPoints=pts;break bypass;
    }
   }
  }
  const pts=e.fanPoints;
  if(pts)for(let i=1;i<pts.length;i++){
   const [x,y]=pts[i],[u,v]=pts[i-1];chosen.push({x,y,u,v});
  }
 }
 // Moving a riser into a side bay can reverse the order of the switch
 // approaches. Restore a clear original approach only if it resolves that
 // conflict, keeping the same endpoint and the already routed ULP bundles.
 const intersects=(p,q)=>p.slice(1).some(([x,y],i)=>{
  const [u,v]=p[i];
  return q.slice(1).some(([a,b],j)=>{
   const [c,d]=q[j];
   return Math.max(Math.min(x,u),Math.min(a,c))<=Math.min(Math.max(x,u),Math.max(a,c))&&
    Math.max(Math.min(y,v),Math.min(b,d))<=Math.min(Math.max(y,v),Math.max(b,d));
  });
 });
 for(const [edge,original] of direct){
  if(!edge.fanPoints)continue;
  const other=edges.filter(e=>e!==edge&&e.kind==='tcp'&&e.fanPoints);
  if(other.some(e=>intersects(edge.fanPoints,e.fanPoints))&&
     !other.some(e=>intersects(original.fanPoints,e.fanPoints)))Object.assign(edge,original);
 }
}
// Moving a TCP drop into a side bay can swap two risers. The switch
// terminals are graphic anchors, not assigned physical socket numbers.
// Reorder the whole fan before painting any of its wires or jacks.
function alignSwitchFan(edges,nodes,boxes){
 for(const [id,sw] of nodes){
  if(sw.kind!=='switch'||!valid(sw.bbox))continue;
  const group=edges.filter(e=>e.b===id&&lan(e)&&e.bLead?.side==='bottom'&&e.fanPoints&&e.fan);
  if(group.length<2)continue;
  const rows=group.map(e=>({e,x:e.fan.riser,tx:e.bLead.p[0]})).sort((a,b)=>a.x-b.x);
  const inverted=rows.some((c,i)=>i&&rows[i-1].tx>c.tx);
  // Two risers may land in the right order but cross each other twice
  // when both enter from the same side on inverted horizontal lanes.
  const nested=rows.some(({x,tx,e},i)=>rows.slice(0,i).some(r=>
    r.x>tx&&x>tx&&r.e.fan.lane<=e.fan.lane||x<r.tx&&r.x<r.tx&&r.e.fan.lane>=e.fan.lane));
  if(!inverted&&!nested)continue;
  const ports=rows.map(r=>r.tx).sort(sort);
  if(rows.some((r,i)=>r.e.fan.straight&&r.x!==ports[i]))continue;
  rows.forEach((r,i)=>r.dest=ports[i]);
  const left=rows.filter(r=>r.x<r.dest),right=rows.filter(r=>r.x>r.dest).reverse();
  const pitch=Math.min(16,80/Math.max(1,left.length-1,right.length-1));
  if(pitch<6)continue;
  const bottom=by(sw.bbox),first=bottom+22;
  const ready=rows.every(r=>{
   const {e,x,dest}=r,points=e.fanPoints;
   if(e.fan.straight)return true;
   const pre=points.slice(0,-2),y=first+pitch*(x<dest?left:right).indexOf(r);
   if(pre.length<2||pre.at(-1)[0]!==x||pre.at(-2)[0]!==x||pre.at(-2)[1]<=y||
      !isClear(pre.at(-2),[x,y],boxes,nodes.get(e.a)?.card?.id??e.a)||!isClear([x,y],[dest,y],boxes)||
      !isClear([dest,y],[dest,bottom],boxes,sw.id))return false;
   r.pts=simplify([...pre.slice(0,-1),[x,y],[dest,y],[dest,bottom]]);r.y=y;return true;
  });
  if(!ready)continue;
  for(const {e,pts,y,dest} of rows)if(pts){
   e.fanPoints=pts;e.fan.landing=dest;e.fan.lane=y;e.fan.straight=e.fan.riser===dest;
   e.bLead.p[0]=dest;e.bLead.q[0]=dest;
  }
 }
}
function connect(g,edge,nodes,find){
 const a=nodes.get(edge.a),b=nodes.get(edge.b),u=edge.aLead,v=edge.bLead;
 const layer=ink[edge.kind],filtered=!!(a?.offView||b?.offView);
 const unplaced=[a,b].some(n=>['gateway','io','pm'].includes(n?.kind)&&n.logical||n?.kind==='avr'&&!n.card);
 const proposed=!!(edge.proposed||edge.logicalOnly||edge.status!=='existing'||unplaced);
 const open=!!(edge.open||edge.status==='missing'||!u||!v||filtered||a?.status==='missing'||b?.status==='missing');
 const paths=[];
 if(!open&&(edge.bundlePoints||edge.fanPoints||edge.bindingPoints))paths.push(edge.bundlePoints||edge.fanPoints||edge.bindingPoints);
 else if(!open&&!edge.needsBay){
  const sameRail=edge.kind==='rtu'&&a.kind==='ifm'&&b.kind==='gateway'&&b.sharedIfm&&Math.abs(cy(a.bbox)-cy(b.bbox))<8&&
   Math.abs(cx(a.bbox)-cx(b.bbox))-a.bbox.w/2-b.bbox.w/2<34;
  const middle=find(u.q,v.q,sameRail,topDevice(a)||topDevice(b),edge.binding,edge.kind==='ethercat',edge.kind==='rtu'&&a.panelId!==b.panelId);
  if(middle)paths.push(simplify([u.p,...middle,v.p]));
 }
 const broken=!paths.length;
 if(broken)for(const t of [u,v])if(t){
   const tip=filtered&&edge.kind==='rtu'&&Math.hypot(t.q[0]-t.p[0],t.q[1]-t.p[1])>=8?
    {...t,q:t.p.map((v,i)=>v+Math.sign(t.q[i]-v)*5)}:t;
   paths.push([tip.p,tip.q]);endSymbol(g,tip,edge.id,layer,filtered);
 }
 const reason=filtered?'Вне вида':edge.reason==='missingIfm'?'Нет IFM':edge.reason==='ambiguous'?'Выбор GW':
  edge.reason==='invalidGateway'?'Шлюз не назначен':open&&b?.kind==='avr'&&b.status==='missing'?'АВР не выбран':open?'Нет точки':broken?(edge.needsBay?'Нет свободного отсека':'Нет свободного пути'):edge.logicalOnly?'Логика АВР':unplaced?'Без места':proposed?'Проект':'Назначено';
 return {id:edge.id,port:edge.kind,kind:edge.kind,from:edge.from,to:edge.to,layer,segments:paths,
  ...(edge.bundle?{bundle:edge.bundle}:{}),...(edge.fan?{fan:edge.fan}:{}),points:paths[0]??[],qty:edge.qty??1,via:edge.via??'',jumper:!!edge.jumper,power:edge.power??null,
  ...(edge.binding?{ioCardId:edge.ioCardId}:{}),panelId:edge.panelId??a?.panelId??null,deviceId:edge.deviceId??null,gatewayId:edge.gatewayId??null,
  segmentId:edge.segmentId??null,rs485Port:edge.kind==='rtu'?edge.port??null:null,
  ...(edge.meterId?{meterId:edge.meterId,readOnly:true,commandsEnabled:false}:{}),
  logicalOnly:!!edge.logicalOnly,avrRequest:!!edge.avrRequest,fromLabel:a?.title||'Нет точки',toLabel:b?.title||'Не назначено',
  open:broken,filtered,unplaced,proposed,status:edge.status,reason:edge.reason??null,note:reason,
  routingFailed:broken&&!open};
}
// Small edge terminals are graphic anchors only. Keep the centre GW legend
// clear. Port numbers are printed only when assigned by the network planner.
function drawJacks(g,edges,nodes,drawing){
 for(const e of edges)for(const k of ['a','b']){
  const n=nodes.get(e[k]),lead=e[k+'Lead'];if(!lead||!n||n.offView)continue;
  const {p:[x,y],side}=lead,layer=ink[e.kind],id=e.id;
  const gate=n.kind==='gateway'&&!n.logical,upper=topDevice(n),pm=n.kind==='pm'&&!n.logical;
  if(!gate&&!upper&&!pm)continue;
  const port=e.kind==='rtu'&&Number.isInteger(e.port)?e.port:null;
  drawing.jacks.push({id,nodeId:n.id,kind:e.kind,port,x,y,side});
  // Housing notches point inwards; no electrical junction dots on crossings.
  const [dx,dy]=sides[side],r=gate?1.8:3;
  g.rect(x-r-dx*r,y-r-dy*r,r*2,r*2,layer,id);
  if(!gate||!dx||n.bbox.w<28||n.bbox.h<80)continue;
  if(e.kind==='rtu'||lan(e))
   label(g,n.bbox.x+5,y,n.bbox.w-10,port?'P'+port:mark[e.kind],9,layer,id);
 }
}
function legendLine(g,x,y,layer,dash=false){
 const first=g.shapes.length,a=[x+10,y],b=[x+62,y];
 stroke(g,a,b,layer,null,dash);
 cadPath(g,first,[a,b],{pitch:dash?27:0,role:'legend'});
}
function register(g,drawing,baseX,network){
 const W=594,xGap=18,head=412,row=34;
 const capacity=Math.max(1,Math.floor((g.height-head-102)/row)),colCount=Math.ceil(drawing.paths.length/capacity);
 const rank=['ulp','rtu','tcp','ethernet','ethercat','avr','avrControl','avrRequest'];
 const items=drawing.paths.slice().sort((a,b)=>rank.indexOf(a.port)-rank.indexOf(b.port));
 const sw=network.nodes.find(n=>n.kind==='switch');
 for(let i=0;i<colCount;i++){
  const group=items.slice(i*capacity,(i+1)*capacity),x=baseX+i*(W+xGap);
  const title='СВЯЗИ АППАРАТОВ'+(colCount>1?'    '+(i+1)+' / '+colCount:'');
  g.rect(x,16,W,54,'SMART_HEADER_FILL');
  label(g,x+10,43,W-20,title,23,'SMART_HEAD');
  const legend=[['ulp','ULP · CCB со своим IFM'],['rtu','Modbus RTU · RS-485 до шлюза'],
   ['tcp','Ethernet · отдельная линия к коммутатору'],['ethercat','EtherCAT · цепь IO200 от ПЛК']];
  for(const [j,[k,s]] of legend.entries()){
   const y=94+28*j;legendLine(g,x,y,ink[k]);
   label(g,x+70,y,W-82,s,15,ink[k]);
  }
  if(items.some(p=>p.jumper))label(g,x+4,205,W-8,'SC · перемычка SPC-SC-CM: RTU и 24 В DC',14,'SMART_RTU');
  if(items.some(p=>p.logicalOnly)){
   legendLine(g,x,230,'SMART_CONTROL');
   label(g,x+70,230,W-82,'АВР · локальная логика, не проводка',15,'SMART_CONTROL');
  }else if(items.some(p=>p.rs485Port!=null)){
   label(g,x+4,230,W-8,'R1 / R2 · RS-485',14,'SMART_RTU');
  }
  for(const [j,s] of ['Сплошная · назначено в проекте','Штрих · проектная связь'].entries()){
   const y=255+j*24;
   legendLine(g,x,y,'SMART_TEXT',!!j);
   label(g,x+70,y,W-82,s,15,'SMART_TEXT');
  }
  label(g,x+4,303,W-8,'Крест: разрыв · стрелка: вне вида',14,'SMART_MUTED');
  label(g,x+4,327,W-8,'Цвет = интерфейс, не цвет жилы. Штрих = статус.',14,'SMART_MUTED');
  if(sw&&Number.isFinite(sw.portsRequired)){
   const s='Ethernet: '+sw.portsUsed+' портов · с запасом '+sw.portsRequired;
   label(g,x+4,355,W-8,s+(sw.portCount?' · вариант '+sw.portCount:''),14,sw.portCount?'SMART_HEAD':'SMART_WARN');
  }
  const fields=[0,68,263,460,W];
  g.rect(x,head-26,W,31,'SMART_HEADER_FILL');
  for(const [k,s] of ['Тип','Откуда','Куда','Статус'].entries())label(g,x+fields[k]+3,head-10,fields[k+1]-fields[k]-6,s,14,'SMART_HEAD');
  for(const [j,p] of group.entries()){
   const y=head+row*(j+.65),id=p.id;
   const cell=(idx,s,layer,size=14)=>label(g,x+fields[idx]+4,y,fields[idx+1]-fields[idx]-8,s,size,layer,id);
   cell(0,p.jumper?'SC':p.rs485Port?'RTU '+p.rs485Port:mark[p.port],p.layer,15);
   cell(1,p.fromLabel,'SMART_TEXT');cell(2,p.toLabel,'SMART_TEXT');
   cell(3,p.avrRequest&&!p.open?p.note+' · запрос АВР':p.note,p.open&&!p.filtered?'SMART_WARN':p.avrRequest?'SMART_AVR':p.proposed?'SMART_MUTED':'SMART_HEAD',13);
   g.line(x,y+row*.5,x+W,y+row*.5,'SMART_FRAME',id);
  }
  const tail=head+row*group.length+30;
  if(drawing.mountPaths.length)label(g,x+3,tail+25,W-6,'DI / DO',14,'SMART_MUTED');
  drawing.columns.push({x,y:16,w:W,h:tail+(drawing.mountPaths.length?26:1),count:group.length});
 }
 if(colCount)g.width=Math.max(g.width,baseX+colCount*(W+xGap)+22);
}

// Keep the dry-contact schedule alongside the protocol register in model space.
// Fan rank is only a trace index; addresses and terminals are NOT inferred from it.
function discreteRegister(g,drawing,network){
 const panels=new Map(g.smart.panels.map(p=>[p.id,p]));
 const nodes=new Map(network.nodes.map(n=>[n.id,n]));
 const signals=new Map(network.links.map(e=>[e.id,e]));
 const all=g.smart.paths.filter(p=>p.port==='di'||p.port==='do').flatMap(p=>!p.linkIds?[p]:p.linkIds.map(id=>{
  const e=signals.get(id);
  return {...p,linkId:id,contact:e.contact,qty:e.qty,channelFrom:e.channelFrom,channelTo:e.channelTo};
 }));
 if(!all.length)return;
 const W=716,row=33,head=260,gap=18;
 const capacity=Math.max(1,Math.floor((g.height-head-96)/row)),colCount=Math.ceil(all.length/capacity);
 const start=g.width,sortKey=p=>Number(panels.get(p.panelId)?.index??0);
 const items=all.slice().sort((a,b)=>sortKey(a)-sortKey(b)||
  a.port.localeCompare(b.port)||a.bundle.index-b.bundle.index);
 const shortSignal=p=>p.projectedOnly?'Резерв · '+(p.contact||'ТУ').replace(/^Команда /,'').replace(/ · резерв$/,''):p.contactKey==='dk'?'ДК / OF · положение':p.contactKey==='sk'?'СК / SD · авария':
  /^Команда /.test(p.contact)?p.contact.replace('Команда ','')+' · K':
  (p.contact||'Контакт').replace('Обратная связь','Обр. связь');
 for(let i=0;i<colCount;i++){
  const group=items.slice(i*capacity,(i+1)*capacity),x=start+i*(W+gap);
  const title='КАРТА ДИСКРЕТНЫХ СИГНАЛОВ'+(colCount>1?'    '+(i+1)+' / '+colCount:'');
  g.rect(x,16,W,54,'SMART_HEADER_FILL');
  label(g,x+10,43,W-20,title,23,'SMART_HEAD');
  for(const [j,[port,desc]] of [
   ['di','DI · состояние контакта → вход IO200'],
   ['do','DO · выход IO200 → промежуточное реле → команда']
  ].entries()){
   const y=96+28*j;legendLine(g,x,y,ink[port]);
   label(g,x+70,y,W-85,desc,15,ink[port]);
  }
  label(g,x+4,156,W-8,'Обозначения: П = панель, № = модуль после головы станции.',15,'SMART_MUTED');
  label(g,x+4,184,W-8,'ВКЛ/ОТКЛ · 2 DO: одна линия на схеме, два отдельных выхода в карте.',14,'SMART_MUTED');
  label(g,x+4,211,W-8,'Назначение каналов DI / DO',14,'SMART_MUTED');
  const fields=[0,84,199,393,496,638,W];
  g.rect(x,head-25,W,30,'SMART_HEADER_FILL');
  for(const [k,s] of ['Шлейф','Аппарат','Сигнал','Станция','Модуль','Канал'].entries())
   label(g,x+fields[k]+3,head-10,fields[k+1]-fields[k]-6,s,14,'SMART_HEAD');
  for(const [j,p] of group.entries()){
   const y=head+row*(j+.65),id=p.linkId||p.id,dir=p.port.toUpperCase(),station=nodes.get(p.target);
   const from=p.channelFrom,to=p.channelTo;
   const ch=Number.isInteger(from)&&Number.isInteger(to)?(from===to?String(from):from+'–'+to):'нет';
   const placed=!!p.ioCardId,ordinal=p.ioIndex?'№'+p.ioIndex+' ':'';
   const cell=(idx,s,layer='SMART_TEXT',size=14)=>label(g,x+fields[idx]+4,y,fields[idx+1]-fields[idx]-8,s,size,layer,id);
   cell(0,dir+' / '+(p.bundle.index+1),p.layer);
   cell(1,'П'+(sortKey(p)+1)+' · '+(g.objectLabels.get(p.id)||p.id));
   cell(2,shortSignal(p),p.projectedOnly?'SMART_WARN':p.layer);
   cell(3,station?.label||'Не назначена',station?'SMART_TEXT':'SMART_WARN',13);
   cell(4,p.ioRef?ordinal+p.ioRef+(placed?'':' *'):'Нет модуля',placed?'SMART_TEXT':'SMART_WARN',13);
   cell(5,ch==='нет'?ch:dir+' '+ch,ch==='нет'?'SMART_WARN':p.layer);
   g.line(x,y+row*.5,x+W,y+row*.5,'SMART_FRAME',id);
  }
  const tail=head+row*group.length+33;
  if(group.some(p=>p.ioRef&&!p.ioCardId))label(g,x+3,tail,W-6,'* Подбор выполнен, но для модуля нет места на рейке.',14,'SMART_WARN');
  drawing.discreteColumns.push({x,y:16,w:W,h:tail+24,count:group.length});
 }
 g.width=start+colCount*(W+gap)+22;
}

// A station and its IFM bank can share a rail. Plan both EtherCAT ends
// together, after grid refinement. A single wire cannot always get clear
// without the other wire moving up first. Keep each jack and vertical trunk.
export function alignStationApproaches(paths,nodes,boxes,bounds){
 const active=paths.filter(w=>!w.open&&!w.locked&&w.segments?.length===1);
 const bridges=active.filter(w=>w.kind==='rtu'&&w.jumper);
 if(!bridges.length)return;
 const groups=new Map();
 for(const w of active)if(w.kind==='ethercat')for(const reverse of [false,true]){
  const id=reverse?w.to:w.from,io=nodes.get(id);
  if(io?.kind!=='io'||!io.card)continue;
  const pts=reverse?w.points.slice().reverse():w.points;
  if(pts.length<4)continue;
  const [x,y]=pts[0];
  if(pts[1][0]!==x||pts[1][1]>=y||Math.abs(y-io.bbox.y)>1)continue;
  // Skip small jogs in the strip above the modules until the first long
  // vertical trunk. Never cut through another enclosure or a remote end.
  let j=2;
  while(j+3<pts.length&&Math.abs(pts[j+1][1]-y)<42&&pts[j+1][1]<y)j+=2;
  const end=pts[j],next=pts[j+1];
  if(!next||end[0]!==next[0]||Math.abs(end[0]-x)<45||Math.abs(next[1]-y)<42)continue;
  const lo=Math.min(x,end[0]),hi=Math.max(x,end[0]);
  const jumps=bridges.filter(b=>b.panelId===io.panelId&&Math.abs(b.points[0][1]-y)<10&&
   b.points.some(([u])=>u>lo&&u<hi));
  if(!jumps.length)continue;
  const top=Math.min(...jumps.flatMap(b=>b.points.map(p=>p[1])));
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push({w,reverse,x,y,j,top,side:Math.sign(x-end[0]),io});
 }
 const run=w=>({kind:w.kind||w.port,lines:(w.segments||[w.points]).flatMap(spansOf)});
 for(const group of groups.values()){
  if(group.length>2||!group.some(a=>a.j>2||(a.reverse?a.w.points.at(-2):a.w.points[1])[1]>a.top-4))continue;
  const {io,side}=group[0],top=Math.min(...group.map(a=>a.top));
  if(!group.every(a=>a.side===side))continue;
  group.sort((a,b)=>side*(a.x-b.x));
  // A local RTU lead sometimes occupies the only available second lane.
  // Its elbow may shift a few mm without moving either terminal.
  const tail=active.find(w=>w.kind==='rtu'&&!w.jumper&&w.panelId===io.panelId&&
   nodes.get(w.from)?.kind==='ifm'&&nodes.get(w.to)?.kind==='gateway'&&
   w.points.length===5&&Math.abs(w.points[0][1]-io.bbox.y)<10&&
   w.points[0][0]===w.points[1][0]&&w.points[1][1]===w.points[2][1]&&w.points[2][0]===w.points[3][0]&&
   w.points[1][1]<top&&w.points[1][1]>=top-14);
  const own=new Set(group.map(a=>a.w));
  const others=paths.filter(w=>!own.has(w)&&w!==tail).map(run);
  const approach=(a,y)=>{
   const p=a.reverse?a.w.points.slice().reverse():a.w.points;
   const start=p[0],next=p[a.j+1],b=[start[0],y],c=[p[a.j][0],y];
   if(y<bounds.t||y>=start[1]-4||(next[1]-y)*(next[1]-p[a.j][1])<=0||
     !isClear(stub(start,b),b,boxes)||!isClear(b,c,boxes)||!isClear(c,next,boxes))return null;
   return [start,b,c,next];
  };
  const old=group.map(a=>spansOf((a.reverse?a.w.points.slice().reverse():a.w.points).slice(0,a.j+2)));
  search:for(const move of tail?[false,true]:[false]) laneChoice:for(const step of [6,5,4.5,4]){
   const lane=group.map((a,i)=>approach(a,top-step*(i+1+(move?1:0))));
   if(lane.some(p=>!p))continue;
   const blocked=others.slice();
   let extra=null;
   if(tail){
    if(move){
     const [a,b,c,d,e]=tail.points,B=[b[0],top-step],C=[c[0],top-step];
     if(!isClear(stub(a,B),B,boxes)||!isClear(B,C,boxes)||!isClear(C,d,boxes))continue;
     extra=[a,B,C,d,e];
     const t=conflicts(spansOf(extra),others,'rtu');
     if(t.count||t.overlap||t.close)continue;
    }
    blocked.push(extra?{kind:'rtu',lines:spansOf(extra)}:run(tail));
   }
   for(const [i,p] of lane.entries()){
    const lines=spansOf(p),after=conflicts(lines,blocked,'ethercat');
    if(after.overlap||after.close||after.touch||after.same||after.count>conflicts(old[i],others,'ethercat').count||
       conflicts(lines,blocked.filter(o=>o.kind==='rtu'),'ethercat').count)continue laneChoice;
    blocked.push({kind:'ethercat',lines});
   }
   const replace=(w,p)=>{w.points=p;w.segments=[p]};
   for(const [i,a] of group.entries()){
    const p=a.reverse?a.w.points.slice().reverse():a.w.points;
    const trial=[...lane[i],...p.slice(a.j+2)];
    replace(a.w,a.reverse?trial.reverse():trial);
   }
   if(extra)replace(tail,extra);
   break search;
  }
 }
}

export function drawSmartNetwork(g,network,{topY=74,topHeight=128,bottom=g.height-184}={}){
 const smart=g.smart;
 const drawing={paths:[],mountPaths:[],columns:[],discreteColumns:[],nodes:[],jacks:[],warnings:[],planningOnly:true,readyForWiring:false};
 smart.networkDrawing=drawing;
 if(!network?.nodes?.length||!smart.panels?.length)return drawing;
 const panels=new Map(smart.panels.map(p=>[p.id,p]));
 const source=new Map(network.nodes.map(n=>[n.id,n]));
 const all=network.links.filter(e=>mark[e.kind]&&confirmedMeterLink(e,source));
 const visible=n=>!!n?.panelId&&panels.has(n.panelId);
 const local=e=>visible(source.get(e.from))||visible(source.get(e.to));
 const external=all.some(e=>local(e)&&(topDevice(source.get(e.from))||topDevice(source.get(e.to))||e.kind==='ethercat'));
 const edges=all.filter(e=>local(e)||(external&&topDevice(source.get(e.from))&&topDevice(source.get(e.to))))
  .map(e=>({...e,a:e.from,b:e.to}));
 if(!edges.length)return drawing;
 const relevant=new Set(edges.flatMap(e=>[e.from,e.to]));
 const left=Math.min(...smart.panels.map(p=>p.bbox.x));
 const right=Math.max(...smart.panels.map(p=>rx(p.bbox)));
 const topNodes=network.nodes.filter(n=>relevant.has(n.id)&&topDevice(n));
 const headers=upper(g,topNodes,left,right,topY,topHeight,edges.filter(e=>local(e)&&e.kind==='tcp').length);
 const nodes=new Map(network.nodes.filter(n=>relevant.has(n.id)).map(n=>[n.id,visibleNode(n,smart.cards,panels,headers)]));
 // One dashed association per populated DI/DO slice, not a second set of wires.
 const ties=new Map();
 for(const link of network.links){
  if(!['di','do'].includes(link.kind)||!link.ioCardId||link.open)continue;
  const c=smart.cards.find(c=>c.id===link.ioCardId&&c.kind==='planned'&&c.physical);
  const panel=panels.get(c?.panelId),box=panel?.[link.kind+'Box'];
  if(!valid(box)||!valid(c?.bbox)||panel[link.kind+'Binding']?.direct)continue;
  const id='tie:'+link.kind+':'+c.id,src='bank:'+c.panelId+':'+link.kind,dest='slot:'+c.id;
  const old=ties.get(id);if(old){old.qty+=link.qty||1;continue;}
  nodes.set(src,{id:src,panelId:c.panelId,kind:'ioAlias',bindingSpace:panel[link.kind+'Binding']?.space??Math.min(16,box.w*.22),bbox:box,title:link.kind.toUpperCase(),logical:true,status:'estimate'});
  nodes.set(dest,{id:dest,panelId:c.panelId,kind:'ioSlice',bbox:c.bbox,card:c,title:c.code,status:'estimate'});
  const [a,b]=link.kind==='di'?[src,dest]:[dest,src];
  ties.set(id,{id,a,b,from:a,to:b,panelId:c.panelId,binding:true,ioCardId:c.id,kind:link.kind,qty:link.qty||1,proposed:true,status:'estimate'});
 }
 edges.push(...ties.values());
 const distinct=edges.filter(e=>{
  const a=nodes.get(e.from),b=nodes.get(e.to);
  return !a?.card||a.card!==b?.card;
 });
 edges.splice(0,edges.length,...distinct);
 if(!edges.length)return drawing;
 const limit=aliasBoxes(g,nodes,panels,Math.max(right,...[...headers.values()].map(rx)),g.frontBounds.top);
 const bounds={l:Math.max(6,left-56),r:limit+35,t:topY+1,b:bottom-2};
 const boxes=barriers(g,nodes);
 attach(edges,nodes,boxes,bounds);
 planUlpBundles(edges,nodes,panels,boxes,bounds,smart.paths||[]);
 // A remote IFM bank behind a left-hand cord fan approaches from below.
 // Give it the lower graphic jack, so it cannot cut the short local link.
 // This exchanges drawing anchors only, never the assigned P1/P2 numbers.
 const leftCords=new Set(edges.filter(e=>e.bundle?.side==='left').map(e=>e.b));
 for(const remote of edges)if(remote.kind==='rtu'&&remote.crossPanel&&leftCords.has(remote.a)&&
    remote.bLead?.side==='left'&&nodes.get(remote.b)?.sharedIfm){
  const local=edges.find(e=>e.kind==='rtu'&&e.b===remote.b&&!e.crossPanel&&e.bLead?.side==='left'&&
   e.aLead?.side==='right'&&Math.abs(e.bLead.p[0]-e.aLead.p[0])<34);
  if(local&&local.bLead.p[1]>remote.bLead.p[1]){
   [local.bLead,remote.bLead]=[remote.bLead,local.bLead];
   local.aLead.p[1]=local.aLead.q[1]=local.bLead.p[1];
  }
 }
 const reserved=edges.filter(e=>e.bundlePoints).map(e=>({points:e.bundlePoints,port:'ulp',bundle:e.bundle}));
 const fixed=[...(smart.paths||[]),...reserved];
 planEthernetFan(edges,nodes,panels,boxes,bounds,fixed);
 for(const e of edges)if(e.fanPoints)fixed.push({points:e.fanPoints});
 planBindings(edges,boxes,fixed);
 const find=router(bounds,boxes,edges.filter(e=>!e.bundlePoints&&!e.fanPoints&&!e.bindingPoints),fixed);
 const physicalUplink=e=>{const a=nodes.get(e.a),b=nodes.get(e.b);return lan(e)&&a?.kind==='gateway'&&!a.logical&&topDevice(b)&&panels.get(a.panelId)?.bays};
 const contactBoxes=(smart.contacts??[]).map(c=>c.bbox).filter(c=>valid(c)).map(c=>({l:c.x-2,r:rx(c)+2,t:c.y-2,b:by(c)+2}));
 // Lay out short backplane links first; then route individual point-to-point
 // cords, independent Modbus segments and finally the upstream links.
 // Reserve the short physical jack and rack binding before dragging a
 // transit line across them. Accepted ULP bundles are already immutable.
 const priority=e=>e.jumper?0:e.binding?1:e.kind==='rtu'?2:e.kind==='ulp'?3:4;
 const record=edge=>{
  const p=connect(g,edge,nodes,find);(edge.binding?drawing.mountPaths:drawing.paths).push(p);
  if(p.routingFailed)drawing.warnings.push(p.fromLabel+' / '+p.toLabel+': нет свободного коридора для линии');
 };
 const ordered=edges.sort((a,b)=>priority(a)-priority(b));
 const later=new Set(ordered.filter(e=>physicalUplink(e)||lan(e)&&e.fanPoints&&nodes.get(e.b)?.kind==='switch'));
 for(const edge of ordered)if(!later.has(edge))record(edge);
 const readyPaths=[...drawing.paths,...drawing.mountPaths].flatMap(p=>p.segments.map(points=>({points})));
 const feeders=[...later].filter(e=>!physicalUplink(e)).map(e=>({points:e.fanPoints}));
 replanGatewayRisers(ordered,nodes,panels,[...boxes,...contactBoxes],bounds,[...(smart.paths||[]),...readyPaths,...feeders]);
 alignSwitchFan([...later],nodes,boxes);
 for(const edge of later)record(edge);
 const wires=[...drawing.paths,...drawing.mountPaths];
 const traces=[...(smart.paths||[]),...wires],obstacles=[...boxes,...contactBoxes];
 clearWireCrossings(traces,bounds,obstacles,panels);
 alignStationApproaches(traces,nodes,obstacles,bounds);
 for(const wire of wires)for(const pts of wire.segments){
  const first=g.shapes.length,dashed=wire.proposed||wire.open;
  for(let i=1;i<pts.length;i++)stroke(g,pts[i-1],pts[i],wire.layer,wire.id,dashed);
  const adjacent=wire.kind==='rtu'&&!wire.open&&nodes.get(wire.from)?.kind==='ifm'&&nodes.get(wire.to)?.kind==='ifm'&&
   pts.length===4&&pts[0][1]===pts.at(-1)[1]&&Math.abs(pts[0][0]-pts.at(-1)[0])<38;
  const length=adjacent?lengthOf(spansOf(pts)):0;
  cadPath(g,first,pts,{pitch:dashed?(adjacent?length/4:27):0});
  if(adjacent&&g.shapes[first]?.cadPolyline)g.shapes[first].cadPolyline.ifmLink=true;
 }
 drawing.nodes=[...nodes.values()].filter(n=>!n.offView).map(n=>({id:n.id,kind:n.kind,label:n.title,
  cardId:n.card?.id??null,panelId:n.panelId,bbox:n.bbox?{...n.bbox}:null,logical:n.logical,status:n.status}));
 drawJacks(g,edges,nodes,drawing);
 register(g,drawing,bounds.r+27,network);
 discreteRegister(g,drawing,network);
 return drawing;
}

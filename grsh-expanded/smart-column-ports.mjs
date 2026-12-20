// SystemeGate 100 РЭ A01, §3.2.3 (с. 18), с. 49: P1 + P2, 32 slaves on EACH,
// 1200 m RS-485. IFM groups: https://api.systeme.ru/product/media/download/990154.pdf#page=23
// Prefer one source panel per port. A short overflow group can continue
// onto a neighbouring IFM rail in the same section instead of adding a GW.
// This operational target is independent of the equipment and jumper limits.
import {ifmLayout,ifmRailCapacity} from './layout-rules.mjs';
export const WORKING_LIMIT=12;
// This function owns only fresh routing records, never the project or the BOM.
export const PORT_LIMIT=32, CABLE_LIMIT_M=1200, IFM_GROUP_LIMIT=ifmLayout.groupCapacity;
const plain=s=>typeof s==='string'?s.trim():'';
const unique=xs=>[...new Set(xs)];
const countBy=xs=>{const out=new Map();for(const x of xs)out.set(x,(out.get(x)||0)+1);return out;};
const reserve=(n,pct)=>Math.ceil(n*(100+pct)/100);
const ordered=(x,y)=>x.index-y.index;
const reasonText={
 invalid:'нарушены исходные данные или повторяется идентификатор',
 invalidIfm:'проверить фактическую рейку и состав IFM',
 missingIfm:'часть IFM без места, цепь не разрезана',
 ambiguous:'несколько возможных шлюзов, укажите конкретный GW',
 invalidGateway:'проверить выбранный шлюз, его панель и идентификатор',
 conflicts:'в одной колонне выбраны разные шлюзы или порты',
 portConflict:'на физический порт претендует несколько колонн',
 capacity:'недостаточно ёмкости одного порта с учётом запаса',
 cable:'проверить длину RS-485: предел 1 200 м',
 gatewayCapacity:'у выбранного шлюза только P1 и P2',
 orphan:'есть неназначенный шлюз; сначала укажите его панель',
};
// The listed current is for the IFM itself. Neither connected ULP loads nor
// gateway supply, temperature derating and cable voltage drop are included.
export function ifmSupply(modules,pct){
 return {modules,typical24V_mA:modules*21,max19V2_mA:modules*30,max19V2Reserved_mA:reserve(modules*30,pct),
  ifmOnly:true,supplyConfirmed:false};
}
const goodPort=p=>p===1||p===2;
const railKey=(panel,slot)=>JSON.stringify([panel,slot]);
// Keep route indices and offsets rather than cloning the scheduled devices.
// A multi-unit extra may legitimately straddle ports, but each unit belongs to one.
function partition(routes,limit,railIndex){
 const rail=r=>railIndex.get(r.deviceId)?.order??Infinity;
 const sorted=routes.map((r,index)=>({r,index})).sort((a,b)=>rail(a.r)-rail(b.r));
 const parts=[];
 for(const {r,index} of sorted){
  for(let offset=0;offset<r.qty;){
   let part=parts.at(-1);
   if(!part||part.rtu===limit){
    part={entries:[],routes:[],rtu:0};
    parts.push(part);
   }
   const qty=Math.min(limit-part.rtu,r.qty-offset);
   part.entries.push({index,offset,qty});
   part.routes.push(r);part.rtu+=qty;offset+=qty;
  }
 }
 return parts;
}

// Each part still owns its panel-local route indices. A shared trunk has one
// port claim, one capacity check and two distinct, independently fed IFM groups.
function shareOverflow(work,a){
 if(!a.smartShareOverflow)return;
 const pendingBySection=new Map(),skip=new Set();
 for(const w of work){
  if(w.error||w.preferred||w.requested)skip.add(w.p.id);
  for(const r of w.routes)if(r.hasIfm&&r.ifmPanelId!==w.p.id){
   skip.add(w.p.id);skip.add(r.ifmPanelId);
  }
 }
 const bucket=w=>a.smartGatewayCrossSection?'all':w.p.section;
 const pending=work.filter(w=>w.feeder&&!w.assigned&&!w.error);
 const demand=countBy(pending.map(bucket));
 const tails=work.filter(w=>w.feeder&&!skip.has(w.p.id)&&w.p.section!=null&&w.index>=0&&w.rtu<a.usablePerPort&&
  w.routes.every(r=>r.hasIfm&&r.ifmPanelId===w.p.id&&r.source==='device'));
 // One incomplete part at most per column. Match along the physical row,
 // never across an intervening panel, a section boundary or a manual claim.
 tails.sort(ordered);
 for(let i=1;i<tails.length;i++){
  const l=tails[i-1],r=tails[i];
  if(r.index!==l.index+1||r.p.section!==l.p.section||(!l.partIndex&&!r.partIndex)||
     l.rtu+r.rtu>a.usablePerPort||reserve(l.rtu+r.rtu,a.reservePct)>PORT_LIMIT||
     (l.lengthM??0)+(r.lengthM??0)>CABLE_LIMIT_M||l.assigned&&r.assigned)continue;
  const gate=l.assigned??r.assigned;
  if(gate&&(gate.blocked||gate.host!==l.p&&gate.host!==r.p))continue;
  // Keep the existing gateway claim, otherwise anchor on the split panel.
  const main=r.assigned||!gate&&r.partIndex&&!l.partIndex?r:l;
  const key=bucket(main);
  if(!pendingBySection.has(key))pendingBySection.set(key,[]);
  pendingBySection.get(key).push([main,main===l?r:l]);
  i++;
 }
 for(const [key,pairs] of pendingBySection){
  // Leave groups on separate ports when combining them saves no hardware.
  if((demand.get(key)-pairs.length)%a.portsPerGateway===1)pairs.pop();
  for(const [main,other] of pairs){
   main.sources=[main,other].map(w=>({panelId:w.p.id,name:w.p.name,rtu:w.rtu,
    partIndex:w.partIndex,partCount:w.p.segmentsRequired}));
   main.entries=[main,other].flatMap(w=>w.entries.map(e=>({...e,sourcePanelId:w.p.id})));
   main.routes.push(...other.routes);
   main.rtu+=other.rtu;
   main.required=reserve(main.rtu,a.reservePct);
   main.lengthM=main.lengthM!=null&&other.lengthM!=null?main.lengthM+other.lengthM:null;
   work.splice(work.indexOf(other),1);
  }
 }
}
export function allocateColumnPorts(assigned,unassigned,panels,extras,a){
 const inputs=new Map(panels.map(p=>[p.id,p]));
 const extrasCount=countBy(extras.filter(e=>e.active!==false&&plain(e.id)).map(e=>plain(e.id)));
 const byId=new Map(assigned.map(p=>[p.id,p]));
 const railIndex=new Map(),rowUse=new Map(),warnings=new Set();
 const work=[],inventory=[],gateById=new Map(),manualByPanel=new Map();
 const orphan=unassigned.some(p=>p.gateways.length);
 const sizeOf=g=>g.qty||0;
 for(const p of panels)for(const rail of p.rails??[]){
  const key=railKey(p.id,rail.slot);
  rowUse.set(key,(rowUse.get(key)||0)+1);
  for(const d of rail.devices??[]){
   if(!d?.id)continue;
   const good=!railIndex.has(d.id)&&(!rail.c?.id||rail.c.id===p.id)&&
    Number.isInteger(rail.slot)&&rail.slot>=0&&byId.has(p.id)&&rail.devices.length<=ifmRailCapacity(a.reservePct);
   railIndex.set(d.id,good?{panelId:p.id,slot:rail.slot,key,order:railIndex.size}:null);
  }
 }
 function gateway(host,g,proposed=false){
  const valid=proposed||!g.invalid&&g.qty===1&&(!g.explicitId||extrasCount.get(g.id)===1);
  const rec={host,g,proposed,valid,claims:[],blocked:false,kind:null};
  if(!proposed&&g.explicitId&&extrasCount.get(g.id)!==1&&!g.invalid){
   g.invalid=true;host.gatewaysAssigned-=g.qty;
   host.warnings.push('Шлюз и другая строка используют один идентификатор. Проверьте проект.');
  }
  inventory.push(rec);
  if(!proposed){
   if(g.explicitId&&valid)gateById.set(g.id,rec);
   if(!manualByPanel.has(host.id))manualByPanel.set(host.id,[]);
   manualByPanel.get(host.id).push(rec);
  }
  return rec;
 }
 for(const p of assigned){
  p.gatewaysRecommended=0;
  p.gatewaysProposed=0;
  p.segmentsRequired=Number(p.rtu>0);
  for(const g of p.gateways)gateway(p,g);
 }
 function problem(w,code,detail){
  if(w.error)return;
  w.error=code;
  const message=(detail||reasonText[code]||reasonText.invalid)+'; порт не назначен.';
  w.p.warnings.push(message);warnings.add(w.p.name+': '+message);
 }
 for(const p of assigned){
  if(!p.rtu)continue;
  const input=inputs.get(p.id);
  const feeder=!['incoming','tie'].includes(input.role)&&(input.role==='feeder'||p.routes.some(r=>r.hasIfm));
  const parts=partition(p.routes,a.usablePerPort,railIndex);
  p.segmentsRequired=parts.length;
  p.rtuRequired=parts.reduce((sum,v)=>sum+reserve(v.rtu,a.reservePct),0);
  for(const [partIndex,part] of parts.entries()){
   const {routes,rtu}=part,required=reserve(rtu,a.reservePct);
   const gateways=unique(routes.map(r=>r.requestedGatewayId).filter(Boolean));
   const ports=unique(routes.map(r=>r.requestedPort).filter(n=>n!=null));
   const w={p,...part,partIndex,required,index:p.index,feeder,kind:feeder?'feeder':'direct',requested:gateways[0],preferred:ports[0],
    lengthM:input.smartRtuLengthM??null,error:null,assigned:null,port:null};
   work.push(w);
   if(routes.some(r=>r.status==='invalid'||(r.source==='device'&&!r.deviceId)||
     (r.source==='extra'&&r.extraId&&extrasCount.get(r.extraId)!==1)))problem(w,'invalid');
   else if(routes.some(r=>r.hasIfm&&!r.ifmPanelId))problem(w,'missingIfm');
   else if(routes.some(r=>{
    if(!r.hasIfm)return false;
    const rail=railIndex.get(r.deviceId);
    return !rail||rail.panelId!==r.ifmPanelId||rowUse.get(rail.key)!==1||r.qty!==1;
   }))problem(w,'invalidIfm');
   else if(gateways.length>1||ports.length>1||ports.length&&!goodPort(w.preferred))problem(w,'conflicts');
   else if(required>PORT_LIMIT||rtu>WORKING_LIMIT)problem(w,'capacity');
   else if(w.lengthM!=null&&(!Number.isFinite(w.lengthM)||w.lengthM<0||w.lengthM>CABLE_LIMIT_M))problem(w,'cable');
   if(w.error){
    // A bad assignment must not make its selected gateway look free to borrow.
    for(const g of inventory)if(g.host===p||gateways.includes(g.g.id))g.blocked=true;
   }
  }
 }
 const eligible=w=>!w.error&&!w.assigned;
 function claim(w,g){
  if(g.blocked||!g.valid){problem(w,'invalidGateway');return;}
  g.claims.push(w);w.assigned=g;
  if(g.kind===null)g.kind=w.kind;
  else if(g.kind!==w.kind)g.kind='mixed'; // Only explicit requests may override pool separation.
 }
 // ID wins over names, list order and locality. A multi-quantity row is not an ID for one physical unit.
 for(const w of work)if(eligible(w)&&w.requested){
  const g=gateById.get(w.requested);
  if(!g)problem(w,'invalidGateway');else claim(w,g);
 }
 for(const w of work)if(eligible(w)){
  const here=manualByPanel.get(w.p.id)??[];
  if(here.length>1||here.some(g=>g.g.qty!==1))problem(w,'ambiguous');
  else if(here.length===1&&here[0].claims.length<2)claim(w,here[0]);
  if(w.error)for(const g of here)g.blocked=true;
 }
 for(const g of inventory){
  const claims=g.claims;
  if(claims.length>2||claims.length===2&&claims[0].preferred&&claims[0].preferred===claims[1].preferred){
   for(const w of claims)problem(w,claims.length>2?'gatewayCapacity':'portConflict');
   g.claims=[];g.blocked=true;
  }
 }
 // Fill empty ports on already selected units FIRST. No remote guess when two equally close
 // selected units qualify. Prefer not crossing a section over saving one cabinet of cable.
 const distance=(x,y)=>Math.abs(x.index-y.index);
 const sections=(x,y)=>Number(x.section!=null&&y.section!=null&&x.section!==y.section);
 const rank=(p,q)=>sections(p,q)*(assigned.length+1)+distance(p,q);
 const accepts=(g,w)=>!g.proposed&&g.valid&&!g.blocked&&g.claims.length<2&&
  (a.smartGatewayCrossSection||!sections(w.p,g.host))&&
  (!g.kind||g.kind===w.kind)&&(!w.preferred||!g.claims.some(v=>v.preferred===w.preferred));
 const options=w=>inventory.filter(g=>accepts(g,w)).sort((x,y)=>rank(w.p,x.host)-rank(w.p,y.host));
 const pending=work.filter(eligible).map(w=>({w,near:options(w)[0]}))
  .filter(x=>x.near).sort((a,b)=>rank(a.w.p,a.near.host)-rank(b.w.p,b.near.host)||ordered(a.w,b.w));
 for(const {w} of pending){
  const [g,h]=options(w);
  if(!g)continue;
  if(h&&rank(w.p,g.host)===rank(w.p,h.host)){problem(w,'ambiguous');continue;}
  claim(w,g);
 }
 if(!orphan)shareOverflow(work,a);
 // Pair adjacent panels within a section, then pair odd tails from different sections.
 // Suggestions have synthetic IDs and are NEVER inserted into smartExtras.
 function pair(x,y){
  if(orphan){problem(x,'orphan');if(y)problem(y,'orphan');return;}
  // Prefer a real local IFM rail to a companion panel with no IFM. Manual
  // gateways were consumed above and are never relocated by this choice.
  const local=w=>w.routes.some(r=>r.ifmPanelId===w.p.id);
  const host=y&&!local(x)&&local(y)?y.p:x.p;
  const rec=gateway(host,{id:JSON.stringify(['estimate',host.id,host.gatewaysProposed++]),qty:1,ref:'GW0101/GW0102',nodes:0},true);
  claim(x,rec);if(y)claim(y,rec);
 }
 for(const kind of ['feeder','direct']){
  const pool=work.filter(w=>eligible(w)&&w.kind===kind).sort(ordered);
  // Use P1/P2 locally before extending a trunk into another panel.
  for(const w of pool)if(eligible(w)){
   const peer=pool.find(v=>v!==w&&eligible(v)&&v.p===w.p&&(!w.preferred||w.preferred!==v.preferred));
   if(peer)pair(w,peer);
  }
  for(const sameSection of [true,false]){
   for(const w of pool)if(eligible(w)){
    const peer=pool.find(v=>v!==w&&eligible(v)&&(!sameSection&&a.smartGatewayCrossSection||v.p.section===w.p.section)&&
     (!w.preferred||w.preferred!==v.preferred));
    if(peer||!sameSection)pair(w,peer);
   }
  }
 }
 for(const g of inventory){
  if(!g.claims.length)continue;
  const claimed=new Set(g.claims.map(w=>w.preferred).filter(Boolean));
  for(const w of g.claims.sort(ordered)){
   w.port=w.preferred??(claimed.has(1)?2:1);claimed.add(w.port);
   g.g.nodes+=w.rtu;
  }
  g.host.gatewaysRecommended++;
 }
 for(const g of inventory)g.g.nodesRequired=g.claims.reduce((sum,w)=>sum+w.required,0);
 // Keep manually printed tags; number recommendations consecutively, not by
 // cabinet number (three columns need GW-1 and GW-2, never GW-1 and GW-3).
 const labels=new Set(inventory.filter(x=>!x.proposed&&x.g.explicitId).map(x=>x.g.id));
 let sequence=1;
 for(const x of inventory.filter(x=>x.proposed).sort((a,b)=>ordered(a.host,b.host))){
  while(labels.has('GW-'+sequence))sequence++;
  x.tag='GW-'+sequence++;
  labels.add(x.tag);
 }
 const rows=work.map(w=>{
  const {p,error,feeder,port,lengthM,routes,rtu,required,entries,partIndex}=w;
  const selected=error?null:w.assigned;
  const g=selected?.g,host=selected?.host;
  const proposed=!!selected?.proposed;
  const status=error?'missing':proposed?'estimate':'existing';
  const ifmHosts=unique(routes.map(r=>r.ifmPanelId).filter(Boolean));
  const crossing=!!host&&[p.id,...ifmHosts].some(id=>id!==host.id);
  const crossSection=!!host&&[p.id,...ifmHosts].some(id=>sections(byId.get(id),host));
  const gatewayLabel=selected?.tag??(g?(g.explicitId&&g.id.length<=18&&!g.id.startsWith('[')?g.id:'GW-'+(host.index+1)):null);
  if(crossing)warnings.add((w.sources?.map(s=>s.name).join(' + ')??p.name)+' → '+gatewayLabel+' / P'+port+
    (crossSection?': межсекционная трасса':': межпанельная трасса')+'; проверить фактическую длину и разделение цепей.');
  for(const r of routes){
   r.gatewayId=g?.id??null;r.gatewayRef=g?.ref??null;r.gatewayPanelId=host?.id??null;r.port=port;
   // Missing equipment in one branch blocks the shared RTU segment, not
   // the already placed one-to-one ULP cords of the other branches.
   const validRail=railIndex.get(r.deviceId);
   const partial=(error==='missingIfm'||error==='invalidIfm')&&
    (!r.hasIfm||validRail&&validRail.panelId===r.ifmPanelId&&rowUse.get(validRail.key)===1);
   r.status=partial?'incompleteColumn':error||(proposed?'estimate':r.requestedGatewayId?'explicit':host?.id===(w.sources?r.ifmPanelId:p.id)?'local':'paired');
   r.planningOnly=true;
   if(r.source==='extra'){
    (r.segments??=[]).push({gatewayId:r.gatewayId,port,partIndex,status:r.status});
    if(r.segments.length>1){
     r.port=null;
     if(r.segments.some(v=>v.gatewayId!==r.gatewayId))r.gatewayId=r.gatewayRef=r.gatewayPanelId=null;
    }
   }
  }
  return {sourcePanelId:p.id,sourcePanelName:p.name,sourceSection:p.section,
   ...(w.sources?{sources:w.sources}:{}),
   feeder,ifmHosts,ifmSupply:ifmSupply(routes.filter(r=>r.hasIfm).length,a.reservePct),gatewayId:g?.id??null,gatewayLabel,gatewayPanelId:host?.id??null,gatewayPanelName:host?.name??null,
   gatewayRef:g?.ref??null,port,rtu,required,status,reason:error,entries,partIndex,partCount:p.segmentsRequired,
   workingLimit:a.usablePerPort,capacityLimit:PORT_LIMIT,capacityFits:required<=PORT_LIMIT&&rtu<=a.usablePerPort,lengthM,lengthLimitM:CABLE_LIMIT_M,
   crossPanel:crossing,crossSection,planningOnly:true,capacityConfirmed:false,supplyConfirmed:false};
 });
 const feederCount=work.filter(w=>w.feeder).length;
 if(rows.length)warnings.add('P1/P2 — проектная раскладка. Уточнить адреса, цикл опроса, согласование, длину RS-485 (до 1 200 м), питание GW и 24 В каждой группы IFM.');
 const specified=inventory.filter(g=>!g.proposed).reduce((sum,g)=>sum+sizeOf(g.g),0);
 const proposed=inventory.filter(g=>g.proposed).length;
 const used=inventory.filter(g=>g.claims.length);
 const unused=inventory.filter(g=>!g.proposed&&!g.claims.length);
 for(const g of unused)warnings.add(g.host.name+': '+g.g.ref+' × '+g.g.qty+' оставлен в проекте без назначения. Проверьте привязку.');
 if(orphan)warnings.add('Есть шлюз без однозначной панели. До его размещения автоматическое добавление новых шлюзов приостановлено.');
 return {mode:'column',rows,gatewayCount:specified+proposed,specifiedGatewayCount:specified,
  proposedGatewayCount:proposed,usedGatewayCount:used.length,feederGatewayCount:used.filter(g=>g.claims.some(w=>w.feeder)).length,
  feederGatewayMin:a.smartGatewayCrossSection?Math.ceil(feederCount/2):
   [...countBy(work.filter(w=>w.feeder).map(w=>w.p.section)).values()].reduce((s,n)=>s+Math.ceil(n/2),0),
  warnings:[...warnings],reservePct:a.reservePct,
  workingLimit:a.usablePerPort,capacityLimit:PORT_LIMIT,maxAdjacentIfm:IFM_GROUP_LIMIT,planningOnly:true};
}

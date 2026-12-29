import {escape as E} from './drawing.mjs';
import {routeVertices} from './smart-cad-paths.mjs';
import {smartFacadeDrawing} from './smart-facade.mjs';
import {links} from './smart-panel.mjs';
import {discreteIndex,assignmentText} from './smart-discrete.mjs';
import {drawingViewport} from './drawing-viewport.mjs';
import {smartStructureDrawing} from './smart-structure.mjs';
import {avrDriveDisplay,inputControlDisplay} from './smart-avr.mjs';

const channels=[
 ['measure','ТИ','#2364bd','Измерения'],
 ['states','ТС / DI','#137440','Состояния и входы'],
 ['commands','ТУ / DO','#a15110','Команды и выходы'],
 ['ulp','ULP','#5863b2','Аппарат — IFM: отдельный кабель ULP'],
 ['rtu','RS-485 / RTU','#8737ac','Последовательная сеть'],
 ['tcp','Ethernet / TCP','#02757d','Верхний уровень'],
 ['ethercat','EtherCAT','#254cc2','Сеть станций IO'],
 ['rf','Zigbee','#5c7994','Беспроводная связь, не кабель'],
 ['avr','Запрос АСУ','#86365a','Запрос к локальному АВР, не прямая команда аппарату'],
 ['control','Локальный АВР','#555b64','Локальные цепи АВР'],
 ['mount','Авторасстановка','#087982','DIN-рейки и оборудование'],
 ['review','Комплектность','#aa5918','Неполные назначения']
];
const map={AVR:'avr',CONTROL:'control',RF:'rf',ULP:'ulp',TI:'measure',MEASURE:'measure',TS:'states',DI:'states',TU:'commands',DO:'commands',RTU:'rtu',TCP:'tcp',ETHERNET:'tcp',ETHERCAT:'ethercat',ECAT:'ethercat',WARN:'review',PENDING:'review',REVIEW:'review'};
const cat=layer=>String(layer).startsWith('SMART_MOUNT')?'mount':map[String(layer).toUpperCase().replace(/_FILL$/,'').split('_').at(-1)]||'base';
const pure=layer=>String(layer??'').match(/^[A-Z0-9_]+$/)?.[0]??'BASE';
const opts={scope:'',hidden:new Set(),id:null,cameras:new Map()};
export const resetSmartCameras=()=>{opts.cameras.clear();opts.scope='';opts.id=null;};
const str=x=>String(x??'');
const pv=(x,fallback=0)=>Number.isFinite(x)?x:fallback;
const position=p=>[p?.name,p?.section?'секция '+p.section:''].filter(Boolean).join(' · ');
const sourceName={explicit:'Шлюз назначен · порт не задан',local:'Местный шлюз · порт не задан',crossPanel:'IFM в другой панели',missingIfm:'Нет места для IFM: трасса не назначена',invalid:'Назначение недействительно',ambiguous:'Выбрать один из шлюзов',missing:'Шлюз не назначен',unassigned:'Аппарат не размещён'};
const wireColors=new Map(channels.map(([id,,color])=>[id,color]));
const channelHTML=()=>channels.map(([id,text,c,hint])=>`<button type="button" class="sf-key" data-sf-channel="${id}" title="${E(hint)}" aria-pressed="${!opts.hidden.has(id)}"><i style="--key:${c}"></i>${E(text)}</button>`).join('');

export function smartFacadeHtml(p,model,structure=false){
 const cabinets=model.panels.filter(q=>q.id);
 if(!cabinets.length)return '<div class="sf-empty"><strong>Сначала сформируй шкаф</strong><p>Фасад автоматики берёт реальные места из компоновки. Неразмещённые аппараты остаются во вкладке «Сигналы».</p><button data-act="auto">Сформировать щит</button></div>';
 if(opts.scope&&!cabinets.some(q=>q.id===opts.scope))opts.scope='';
 return `<section class="sf-root" aria-label="Фасад автоматики"><div class="sf-hero"><div><div class="sf-kicker">НКУ / ВТОРИЧНЫЕ ЦЕПИ</div><h2>${structure?'Структурная схема':'Компоновка автоматики'}</h2><p>${structure?'Верхний уровень, связь и аппараты на одной схеме. Панели идут в порядке компоновки.':'Внутренний вид щита с аппаратами и связями. Выберите аппарат, IFM или шлюз, чтобы проследить связи и проверить загрузку портов.'}</p></div><div class="sf-header-count"><span>ФИЗИЧЕСКИЕ ПАНЕЛИ</span><strong>${cabinets.length}</strong></div></div>
 <div class="sf-control"><label ${structure?'hidden':''}>Панель <select data-sf-scope><option value="">Весь ряд</option>${cabinets.map(q=>`<option value="${E(q.id)}"${q.id===opts.scope?' selected':''}>${E(position(q))}</option>`).join('')}</select></label><label class="sf-optional"><input type="checkbox" data-sf-hmi ${p.settings.smartHmi===true?'checked':''}> Экран оператора</label><div class="sf-zoom" aria-label="Масштаб"><button type="button" data-sf-zoom="-25" aria-label="Уменьшить">−</button><button type="button" data-sf-zoom="0" title="Сбросить масштаб">100%</button><button type="button" data-sf-zoom="25" aria-label="Увеличить">+</button><button type="button" data-sf-fit title="Вписать фасад в окно">Вписать</button><button type="button" data-sf-width title="Фасад на всю ширину холста">По ширине</button><button type="button" data-sf-clear title="Снять выделение сигналов">Все линии</button><button type="button" data-sf-expand aria-pressed="false">Развернуть</button></div></div>
 <div class="sf-legend" aria-label="Цвета протоколов и фильтры">${channelHTML()}</div>
 <div class="sf-wire-key" aria-label="Статус линий"><span><i></i>Назначено в проекте</span><span><i class="dashed"></i>Проектная связь</span><span><i class="open"></i>Связь не назначена</span><span class="sf-no-junction">Мостик — пересечение без соединения</span></div>
 <div class="sf-body"><div class="sf-canvas" tabindex="0" aria-label="Чертёж. Колесо — масштаб, левая или средняя кнопка — перемещение"><div class="sf-paper zoom-drawing"></div></div><aside class="sf-detail" aria-live="polite"></aside></div>
 <details class="sf-mount-report" ${structure?'hidden':''}><summary>Авторасстановка оборудования</summary><div data-sf-mount-report></div></details><details class="sf-mount-report"><summary>Проверка сети</summary><div data-sf-net-report></div></details><div class="sf-footer">Тяните лист левой кнопкой или зажатым колесом · Колесо — масштаб · Щелчок — показать связи. Цвет обозначает тип связи. Схема функциональная.</div></section>`;
}
// A trace connects a real device ID, a signal in the schedule and its assigned
// slice. Apparatus labels can repeat, and a mount may still be unconfirmed.
export function traceIndex(g){
 const sm=g.smart,network=sm.network,links=new Map(),devices=new Map(),nodes=new Map((network?.nodes??[]).map(n=>[n.id,n]));
 const bind=(key,id)=>{
  if(!key)return;
  if(!devices.has(key))devices.set(key,new Set());
  devices.get(key).add(id);
 };
 for(const e of network?.links??[]){
  if(e.kind==='tcp'&&e.meterId&&!e.open){
   const meter=nodes.get(e.from),peer=nodes.get(e.to);
   if(meter?.kind==='pm'&&meter.interface==='tcp'&&peer?.kind==='switch'&&e.commandsEnabled===false){
    links.set(e.id,{deviceId:meter.id,contact:meter.label+' · Modbus TCP → '+peer.label,ioId:peer.id});
    for(const key of [meter.id,meter.sourceDeviceId,peer.id])bind(key,e.id);
   }
   continue;
  }
  if(!['di','do'].includes(e.kind)){
   const from=nodes.get(e.from),to=nodes.get(e.to);
   if(!from)continue;
   const primary=from.deviceId??from.cardId??from.id;
   const contact=[from.label,e.via||e.kind.toUpperCase(),e.port?'P'+e.port:'',to?.label||'Нет назначения'].filter(Boolean).join(' → ');
   // A selected breaker lights its own IFM and the gateway. Other IFMs are
   // through-points of the same trunk, not additional endpoints of its cord.
   const peer=e.kind==='rtu'&&to?.kind==='ifm'?null:to;
   links.set(e.id,{deviceId:primary,contact,ioId:peer?.id,ioCardId:peer?.cardId});
   for(const node of [from,to])if(node){
    for(const key of [node.id,node.cardId,node.headerCardId])bind(key,e.id);
   }
   continue;
  }
  const source=nodes.get(e.kind==='di'?e.from:e.to),io=nodes.get(e.kind==='di'?e.to:e.from);
  const primary=source?.deviceId??source?.cardId??e.deviceId;
  const contact=[source?.label,e.contact,assignmentText(e,network)].filter(Boolean).join(' · ');
  links.set(e.id,{deviceId:primary,contact,ioCardId:e.ioCardId,ioId:io?.id});
  for(const key of [primary,source?.id,io?.id,io?.cardId,e.ioCardId,io?.panelId?'io:'+io.panelId:null])bind(key,e.id);
  if(e.ioCardId&&!sm.panels?.find(p=>p.id===e.panelId)?.[e.kind+'Binding']?.direct){
   const id='tie:'+e.kind+':'+e.ioCardId;
   links.set(id,{deviceId:e.ioCardId,contact:e.ioRef+' · связь с группой '+e.kind.toUpperCase(),ioCardId:e.ioCardId});
   for(const key of [primary,source?.id,io?.id,io?.cardId,e.ioCardId,'io:'+io.panelId])bind(key,id);
  }
 }
 // Follow only the selected unit's downstream chain on its assigned port.
 // The other gateway port and other breakers' ULP cords are independent.
 const runs=new Map(),uplinks=new Map();
 for(const w of sm.edges??sm.paths??[]){
  if(!w.linkIds)continue;
  const first=links.get(w.linkIds[0]);
  if(first)first.contact=w.contact+' · '+w.assignment;
 }
 for(const e of network?.links??[]){
  if(e.kind==='rtu'&&e.segmentId)runs.set(e.from,e);
  if(e.kind==='tcp'&&nodes.get(e.from)?.kind==='gateway')uplinks.set(e.from,e);
 }
 for(const seg of network?.segments??[]){
  const gate=nodes.get(seg.gatewayNodeId),up=uplinks.get(seg.gatewayNodeId);
  const suffix=up?[up.id]:[];
  for(const id of [...seg.nodeIds].reverse()){
   const e=runs.get(id),node=nodes.get(id);
   if(!node||!e||e.segmentId!==seg.id)continue;
   suffix.push(e.id);
   for(const k of [node.deviceId,node.id,node.cardId])for(const line of suffix)bind(k,line);
   for(const key of [gate?.id,gate?.cardId,gate?.headerCardId])bind(key,e.id);
  }
 }
 return {links,devices};
}
function showTrace(paper,index,id){
 const selected=index.devices.get(id);
 for(const el of paper.querySelectorAll('[data-sf-wire]')){
  const on=!!selected?.has(el.dataset.sfWire);
  // Selection is additive. Only the explicit channel filters may hide a wire.
  el.classList.toggle('sf-traced',on);
 }
 for(const hit of paper.querySelectorAll('[data-sf-focus]')){
  const key=hit.dataset.sfFocus;
  const target=selected&&[...selected].some(k=>{
   const e=index.links.get(k);return e?.ioCardId===key||e?.ioId===key;
  });
  hit.classList.toggle('selected',key===id||!!target);
 }
}

// At an IO slice the individual terminals may be closer than the white
// casing of a route. Keep that casing out of the short parallel drops.
function denseTerminals(paths){
 const rows=new Map(),pitch=new Map();
 for(const w of paths){
  if(!w.bundle?.direct||!w.ioCardId||!w.linkId||w.open||w.points.length<3)continue;
  const [x,y]=w.points.at(-1);
  if(w.points.at(-2)[0]!==x)continue;
  const row=w.ioCardId+'@'+y;
  if(!rows.has(row))rows.set(row,[]);
  rows.get(row).push({x,id:w.linkId});
 }
 for(const row of rows.values()){
  row.sort((a,b)=>a.x-b.x);
  for(let i=1;i<row.length;i++){
   const a=row[i-1],b=row[i],gap=b.x-a.x;
   if(gap>0&&gap<4)for(const p of [a,b])pitch.set(p.id,Math.min(pitch.get(p.id)??4,gap));
  }
 }
 return pitch;
}

// A physical neighbour can be on another serial line. Explain that
// boundary on demand, without inventing a cable or a port number.
function ifmBoundaries(network){
 const notes=new Map(),rows=new Map();
 for(const n of network?.nodes??[]){
  if(n.kind!=='ifm'||!n.placed||!n.segmentId||!Number.isInteger(n.railIndex))continue;
  const key=JSON.stringify([n.panelId,n.railSlot]);
  if(!rows.has(key))rows.set(key,new Map());
  rows.get(key).set(n.railIndex,n);
 }
 for(const row of rows.values())for(const [i,a] of row){
  const b=row.get(i+1);if(!b)continue;
  const direct=network.links.find(e=>e.kind==='rtu'&&!e.open&&
   ((e.from===a.id&&e.to===b.id)||(e.from===b.id&&e.to===a.id)));
  if(direct?.jumper)continue;
  const reason=a.segmentId!==b.segmentId?'разные линии RS‑485':
   direct?'связь RS‑485 без перемычки питания':'нет прямой перемычки';
  const msg='IFM '+(i+1)+' и '+(i+2)+' — '+reason;
  for(const n of [a,b])for(const key of [n.id,n.cardId])if(key)notes.set(key,[notes.get(key),msg].filter(Boolean).join('. '));
 }
 return notes;
}
// Centre gaps on the straight sections of a projected lead. A dash must
// never swallow a terminal, a bend or the approaches to a line jump.
function routeDashes(path,vertices){
 if(!path.pitch)return '';
 if(path.role!=='route')return ' stroke-dasharray="'+path.pitch*.6+' '+path.pitch*.4+'"';
 const pattern=[];
 let painted=0;
 for(let i=1;i<vertices.length;i++){
  const [x,y,b]=vertices[i-1],[u,v]=vertices[i],len=Math.hypot(x-u,y-v);
  if(b){painted+=len*(1+b*b)*Math.atan(Math.abs(b))/Math.abs(b);continue}
  if(path.ifmLink&&x===u||!path.ifmLink&&len<path.pitch*.72){painted+=len;continue}
  const n=Math.min(160,Math.max(1,Math.round(len/path.pitch)));
  const step=len/n,gap=step*(path.ifmLink?.18:.34),half=(step-gap)/2;
  for(let j=0;j<n;j++){pattern.push(painted+half,gap);painted=half}
 }
 if(!pattern.length)return '';
 pattern.push(painted+1,0);
 return ' stroke-dasharray="'+pattern.map(n=>Number(n.toFixed(4))).join(' ')+'"';
}
export function shapesSVG(g,selected,index){
 const esc=E;
 const dense=denseTerminals(g.smart?.paths??[]);
 const arches=[];
 const core=g.shapes.map(s=>{
  if(['HIT','COLUMN_HIT','BUSHIT','SHEET_BORDER'].includes(s.layer))return '';
  const token=pure(s.layer),k=cat(token);
  const color=s.type==='line'&&(s.cadPolyline?.role==='route'||s.signalId)&&wireColors.get(k);
  const style=(opts.hidden.has(k)?'display:none;':'')+(color?'--stroke:'+color:'');
  const base=`class="sf-el sf-${s.type} ${esc(token)}" data-sf-layer="${k}"${style?' style="'+style+'"':''}`;
  if(s.type==='line'&&s.cadStroke){
   // Use one uninterrupted polyline for hit testing and dash phase. The
   // white edge separates crossings but scales down with dense parallel runs.
   const path=s.cadPolyline;
   if(!path)return '';
   const key=s.signalId??s.id,entry=path.role==='route'&&index.links.get(key);
   const jumps=[],vertices=routeVertices(path);
   const points=vertices.map(([x,y],i,vs)=>{
    const end=pv(x)+','+pv(y),prev=i&&vs[i-1],b=prev?.[2];
    if(!b)return (i&&path.bridges?'L':'')+end;
    const r=Math.hypot(x-prev[0],y-prev[1])*(1+b*b)/(4*Math.abs(b));
    const arc='A'+r+','+r+' 0 0 '+(b>0?0:1)+' '+end;
    jumps.push('M'+prev[0]+','+prev[1]+' '+arc);
    return arc;
   }).join(' ');
   const d='M'+points+(path.closed?'Z':'');
   const dash=routeDashes(path,vertices);
   const hit=entry?' data-sf-wire="'+esc(key)+'" cursor="pointer"':'';
   const pitch=path.role==='route'&&dense.get(key);
   const halo=pitch?d.slice(0,d.lastIndexOf(' ')):d;
   const gap=path.role==='route'&&path.halo!==0?'<path d="'+halo+'" stroke="white" stroke-width="4" pointer-events="none"/>':'';
   const width=pitch?'min(var(--sf-trace-width,1.3px),max(.65px,calc(var(--sf-scale,1) * '+(pitch*.7).toFixed(3)+'px)))':'var(--sf-trace-width,1.3px)';
   if(jumps.length){
    const arc=jumps.join(' ');
    arches.push('<g '+base.replace('sf-line','sf-path')+hit+' pointer-events="none" fill="none" aria-hidden="true">'+
     '<path d="'+arc+'" stroke="white" stroke-width="2.6"/><path d="'+arc+'" stroke="var(--stroke)" stroke-width="var(--wire-width,'+width+')" vector-effect="non-scaling-stroke"/></g>');
   }
   return '<g '+base.replace('sf-line','sf-path')+hit+' fill="none" stroke-linejoin="round">'+
    (entry?'<title>'+esc(entry.contact)+'</title>':'')+gap+'<path d="'+d+'" stroke="var(--stroke)"'+dash+
    ' stroke-linecap="round" stroke-width="var(--wire-width,'+width+')" vector-effect="non-scaling-stroke"/>'+
    (entry?'<path d="'+d+'" stroke="transparent" stroke-width="5" pointer-events="stroke"/>':'')+'</g>';
  }
  if(s.type==='line'&&(s.layer==='SMART_DI'||s.layer==='SMART_DO'||s.layer==='SMART_TCP')){
   const key=s.signalId??s.id,entry=index.links.get(key);
   if(entry)return '<line '+base+' data-sf-wire="'+esc(key)+'" x1="'+pv(s.x)+'" y1="'+pv(s.y)+'" x2="'+pv(s.x2)+'" y2="'+pv(s.y2)+'" cursor="pointer"><title>'+esc(entry.contact)+'</title></line>';
  }
  if(s.type==='line')return `<line ${base} x1="${pv(s.x)}" y1="${pv(s.y)}" x2="${pv(s.x2)}" y2="${pv(s.y2)}"/>`;
  if(s.type==='rect')return `<rect ${base} x="${pv(s.x)}" y="${pv(s.y)}" width="${Math.max(0,pv(s.w))}" height="${Math.max(0,pv(s.h))}"/>`;
  if(s.type==='circle')return `<circle ${base} cx="${pv(s.x)}" cy="${pv(s.y)}" r="${Math.max(0,pv(s.r))}"/>`;
  if(s.type==='text'){
   const a=s.centered?'middle':s.rightAligned?'end':'start';const text=esc(s.text),sz=Math.max(8,pv(s.size,14));const t=s.widthFactor&&s.widthFactor<0.98?` textLength="${Math.max(1,str(s.text).length*sz*(Array.isArray(g.smart?.edges) ? .62 : .75)*s.widthFactor)}" lengthAdjust="spacingAndGlyphs"`:'';
   return `<text ${base} x="${pv(s.x)}" y="${pv(s.y)}" font-size="${sz}" text-anchor="${a}" dominant-baseline="central"${t}>${text}</text>`;
  }
  return '';
 }).join('');
 const info=ifmBoundaries(g.smart?.network);
 const cards=(g.smart?.cards??[]).flatMap(c=>{
  const b=c.bbox??c.bounds??c;const id=c.id??c.deviceId;if(!id||![b.x,b.y,b.w,b.h].every(Number.isFinite)||b.w<=0||b.h<=0)return [];
  return `<rect tabindex="0" role="button" aria-label="${esc(c.title??c.name??c.position??id)}" data-sf-focus="${esc(id)}" class="sf-hit${id===selected?' selected':''}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" vector-effect="non-scaling-stroke"><title>${esc([c.name??c.title??c.position??id,...(Array.isArray(c.signals)?c.signals:[]),c.panelId,info.get(id)].filter(Boolean).join(' · '))}</title></rect>`;
 }).join('');
 const contacts=(g.smart.contacts??[]).map(c=>{
  const b=c.bbox,name=[g.objectLabels?.get(c.deviceId),({dk:'ДК',sk:'СК',mx:'MX'})[c.key],c.ref].filter(Boolean).join(' · ');
  return '<rect data-sf-contact="'+esc(c.deviceId)+'" class="sf-hit" x="'+pv(b.x)+'" y="'+pv(b.y)+'" width="'+pv(b.w)+'" height="'+pv(b.h)+'" vector-effect="non-scaling-stroke"><title>'+esc(name)+'</title></rect>';
 }).join('');
 const width=Math.max(1,pv(g.width,1)),height=Math.max(1,pv(g.height,1));
 return `<svg role="group" aria-label="Чертёж умного щита" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${core}${arches.join('')}${cards}${contacts}</svg>`;
}
function details(p,m,id,scope,scene){
 const card=id?(scene?.smart?.cards??[]).find(c=>(c.id??c.deviceId)===id):null;
 const all=m.panels.filter(q=>q.id&&(!scope||q.id===scope));
 const panel=all.find(q=>q.id===card?.panelId)??m.panels.find(q=>q.devices.some(a=>a.d.id===id))??all[0];
 const a=panel?.devices.find(x=>x.d.id===id)??panel?.devices.find(x=>x.rows.length)??panel?.devices[0];
 const cap=m.routing?.panels.find(x=>x.id===panel?.id);const badge=a?.rows?.flatMap(r=>str(r.signals).match(/ТИ|ТС|ТУ/g)||[])??[];
 const route=cap?.routes.find(x=>x.deviceId===a?.d.id);
 const graph=scene?.smart?.network;
 const endpoint=id&&graph?.nodes.find(n=>n.id===id||n.cardId===id||n.headerCardId===id);
 const live=scene?.smart?.network?.byDevice?.[a?.d.id];const liveText=live?.gatewayLabel?[live.gatewayLabel,live.gatewayRef,live.status==='estimate'?'проектный':'выбран в проекте',live.crossPanel?'межпанельная линия':'',[1,2].includes(live.port)?'P'+live.port+'':'Порт не задан'].filter(Boolean).join(' · '):'';
 const inputControl=card?.inputControl??(a?inputControlDisplay(p,a.d,graph):null);
 const sig=map;const keys=[...new Set(inputControl?.showLocalBadge?[...badge,'ТУ']:badge)];
 const chip=k=>`<span class="sf-chip sf-chip-${({ТИ:sig.TI,ТС:sig.TS,ТУ:sig.TU})[k]}">${k}</span>`;
 const io=cap?.ioSelection;
 const load=k=>{
  const capacity=io?.[k+'Capacity'];
  return '<div><span>'+k.toUpperCase()+'</span><strong>'+cap[k]+(capacity?' из '+capacity:'')+'</strong><small>с запасом '+cap[k+'Required']+'</small></div>';
 };
 const summary=io?.stationCount?'<div class="sf-io-summary"><b>IO200 · EtherCAT</b><span>Станций на рейке '+(graph?.nodes.filter(n=>n.panelId===panel.id&&n.kind==='io'&&n.placed).length??0)+' из '+io.stationCount+' · резерв '+io.reservePct+'%</span>'+
  ['di','do'].filter(k=>io[k+'Capacity']).map(k=>'<span>'+k.toUpperCase()+' · '+E(io.rows.filter(r=>r.port===k).map(r=>(r.qty>1?r.qty+' × ':'')+r.ref).join(' + '))+'</span>').join('')+'</div>':'';
 const missing=graph?.nodes.some(n=>n.panelId===panel?.id&&n.kind==='io'&&!n.placed);
 const counts=cap?'<div class="sf-counts">'+['di','do','rtu'].map(load).join('')+'</div>'+summary+
  (graph?.nodes.some(n=>n.panelId===panel?.id&&n.diagramOnly)?'<p class="sf-signal">Оборудование под панелью показано условно. Место монтажа нужно уточнить.</p>':
   missing?'<p class="sf-signal">IO200 не размещён. Освободите 3М под рейку или запустите автокомпоновку. Она изменит ручную расстановку.</p>':''):'';
 const jump=(key,label)=>'<button type="button" class="sf-edit" data-sf-focus="'+E(key)+'">'+E(label)+'</button>';
 if(endpoint?.kind==='gateway'){
  const loads=graph.segments.filter(s=>s.gatewayNodeId===endpoint.id);
  const load=(s,label)=>'<div class="sf-signal"><b>'+E(label)+' · '+(s?s.qty+' / '+(s.workingLimit??graph.assumptions.usablePerPort):'свободен')+'</b>'+
   (s?'<small>'+E([s.sources?.map(q=>q.name+' ('+q.rtu+')').join(' + ')??m.panels.find(q=>q.id===s.panelId)?.name,'с запасом '+s.required].join(' · '))+'</small>'+
    '<div class="sf-port-devices">'+s.deviceIds.map(key=>jump(key,p.devices.find(d=>d.id===key)?.name??key)).join(' ')+'</div>':'')+'</div>';
  const list=graph.columnRouting?[1,2].map(port=>load(loads.find(s=>s.port===port),'P'+port)):loads.map((s,i)=>load(s,'Линия '+(i+1)));
  return '<h3>'+E(endpoint.label)+' · '+E(endpoint.gatewayRef)+'</h3><p>'+E(position(panel))+'</p>'+list.join('')+
   '<p class="sf-note">'+E(endpoint.placed?'Проверьте питание и длину линий.':'Место на DIN-рейке не подтверждено.')+'</p>';
 }
 if(endpoint?.kind==='ifm'){
  const key=endpoint.deviceId,dev=p.devices.find(d=>d.id===key),r=graph.byDevice[key];
  return '<h3>'+E(endpoint.label)+'</h3><p>'+E(position(panel))+'</p>'+jump(key,dev?.name??key)+
   '<p class="sf-route">'+E([r?.crossPanel?'IFM в другой колонне':'',r?.gatewayLabel||'Нет назначения',r?.port?'P'+r.port:'',ifmBoundaries(graph).get(endpoint.id)].filter(Boolean).join(' · '))+'</p>';
 }
 if(card?.kind==='pm'&&card.meter){
  const pm=card.meter,sm=scene.smart;
  const edge=(sm.networkDrawing?.paths??sm.edges??[]).find(e=>e.meterId===pm.id&&!e.open);
  const target=edge&&sm.network.nodes.find(n=>n.id===edge.to&&n.kind==='switch');
  const route=target&&pm.port==='tcp'?'RJ45 → '+target.label+' · проект. Без IFM и шлюза.':'Не назначено. Проверьте сеть и место на двери.';
  const measurements=(pm.measurements??[]).map(t=>'<div class="sf-signal"><b>'+E(t)+'</b></div>').join('');
  return '<div class="sf-detail-top"><span class="sf-kicker">ПРИБОР НА ДВЕРИ</span><h3>'+E(position(panel))+'</h3></div>'+
   '<div class="sf-detail-device"><div class="sf-apparatus"><div><span>ИЗМЕРЕНИЯ ВВОДА</span><strong>'+E(card.name)+'</strong><small>'+
   E(pm.series+' · '+pm.position)+'</small></div>'+chip('ТИ')+'</div><div class="sf-signal"><b>'+E(pm.interface)+' · только чтение</b><small>'+E(route)+'</small></div>'+
   measurements+'<p class="sf-note">'+E(card.supplyNote)+'</p><p class="sf-note">'+E((pm.ct?.qty?pm.ct.qty+' ТТ · вторичный ток '+pm.ct.secondaryA+' А. ':'')+
   'Коэффициент и класс ТТ требуют расчёта. Питание по проекту: '+pm.supplyPlan+'.')+'</p>'+jump(pm.deviceId,'Автомат '+pm.position)+'</div>';
 }
 if(card&&card.kind!=='device'&&!card.panelId){
  const rows=(card.rows??[]).map(r=>'<div class="sf-signal"><b>'+E(r.name)+'</b><small>'+E([r.via,r.signals].filter(Boolean).join(' · '))+'</small></div>').join('');
  return '<div class="sf-detail-top"><span class="sf-kicker">ВЕРХНИЙ УРОВЕНЬ</span><h3>'+E(card.name)+'</h3></div><div class="sf-detail-device">'+rows+'</div>';
 }
 if(!panel)return '<h3>Нет размещённых аппаратов</h3>';
 if(card&&card.kind&&card.kind!=='device'){const list=(card.rows??[]).map(r=>'<div class="sf-signal"><b>'+E(r.name||r.signals)+'</b><small>'+E([r.signals,links[r.port]??r.port,r.via].filter(Boolean).join(' · '))+'</small></div>').join('');return '<div class="sf-detail-top"><span class="sf-kicker">В КОМПОНОВКЕ</span><h3>'+E(position(panel))+'</h3>'+counts+'</div><div class="sf-detail-device"><div class="sf-apparatus"><div><span>ОБОРУДОВАНИЕ</span><strong>'+E(card.name??card.title??card.id)+'</strong></div></div>'+list+(card.supplyNote?'<p class="sf-note">'+E(card.supplyNote)+'</p>':'')+((card.physical===false||card.provisional)?'<p class="sf-route">Место предварительное. Проверь крепление, доступ и трассы.</p>':'')+'</div>';}
 const find=discreteIndex(scene?.smart?.network);
 const address=r=>{
  if(!a||!['di','do'].includes(r.port))return '';
  const shown=find(a.d.id,r).map(e=>assignmentText(e,scene.smart.network)).filter(Boolean);
  return shown.length?'<small><strong>'+E(shown.join(' / '))+'</strong></small>':'';
 };
 const meter=(scene?.smart?.cards??[]).find(c=>c.kind==='pm'&&c.sourceDeviceId===a?.d.id);
 const remote=a?.remote;
 const drive=card?.avrDrive??(a?avrDriveDisplay(p,a.d):null);
 const localAvr=drive?'<div class="sf-signal"><b>'+E(drive.title)+'</b><small>'+E([drive.ref,drive.detail].filter(Boolean).join(' · '))+'</small><small>Управление от местного АВР. Не прямая команда от АСУ.</small></div>':'';
 const control=remote?.projectedOnly?'<p class="sf-route"><b>ТУ · только резерв</b><br>'+E(remote.reasons.join(' '))+'</p>':
  remote?.automated?'<div class="sf-signal"><b>Автоматическое ТУ · 2 DO</b><small>'+E([remote.motor?.ref,'ВКЛ и ОТКЛ через реле',''].filter(Boolean).join(' · '))+'</small></div>':'';
 const fm=graph?.nodes.find(n=>n.kind==='ifm'&&n.deviceId===a?.d.id);
 const target=fm?jump(scene.smart.edges?fm.id:fm.cardId,fm.label+' · '+(route?.ifmPanelName??fm.panelId)):'';
 const inputTu=inputControl?'<div class="sf-signal"><b>'+E(inputControl.label)+'</b>'+(inputControl.remoteLabel?'<small>'+E(inputControl.remoteLabel)+'</small>':'')+'<small>'+E(inputControl.detail)+'</small></div>':'';
 const entries=(meter?jump(meter.id,'Измерения · '+meter.name):'')+localAvr+inputTu+control+target+(a?.rows.map(r=>`<div class="sf-signal"><b>${E(r.contactKey?r.name:r.signals||r.name)} <span>${E(links[r.port]??r.port)}</span></b><small>${E(r.via||r.name)}${r.ifmPanelName?' · '+E(r.ifmPanelName):''}</small>${address(r)}</div>`).join('')??'');
 return `<div class="sf-detail-top"><span class="sf-kicker">В КОМПОНОВКЕ</span><h3>${E(position(panel))}</h3>${counts}</div>
 <div class="sf-detail-device">${a?`<div class="sf-apparatus"><div><span>АППАРАТ</span><strong>${E(a.d.name)}</strong><small>${E([a.d.frame,a.d.rating?a.d.rating+' А':'',a.d.trip].filter(Boolean).join(' · '))}</small></div><div class="sf-badges">${keys.map(chip).join('')}</div></div>${entries||'<p class="sf-note">У этого аппарата сигналы пока не заданы.</p>'}${route?`<p class="sf-route">${E(liveText||sourceName[route.status]||route.status)}${!liveText&&route.gatewayRef?' · '+E(route.gatewayRef):''}</p>`:''}<button type="button" class="sf-edit" data-sf-edit="${E(a.d.id)}">Настроить аппарат</button>`:'<p class="sf-note">В панели нет силовых аппаратов. Состав станции и отдельные КМ показаны на фасаде.</p>'}</div>`;
}
export function bindSmartFacade(root,p,model,{deviceDialog,change,structure=false}={}){
 if(!root)return;
 const expand=root.querySelector('[data-sf-expand]');
 const paper=root.querySelector('.sf-paper'),detail=root.querySelector('.sf-detail'),canvas=root.querySelector('.sf-canvas');if(!paper||!detail)return;
 let scene,viewport,events,index;
 const refresh=(redraw=true)=>{
  const scope=structure?'':opts.scope;
  if(redraw){
   const physical=smartFacadeDrawing(p,{model,withNetwork:true,directIO:true,diagramOverflow:true,...(scope?{panelIds:[scope]}:{})});
   scene=structure?smartStructureDrawing(physical.smart.network):physical;
  }
  if(!scene)return;
  if(opts.id&&!scene.smart.cards.some(c=>c.id===opts.id))opts.id=null;
  index=traceIndex(scene);paper.innerHTML=shapesSVG(scene,opts.id,index);
  showTrace(paper,index,opts.id);
  if(canvas){
   events?.abort();events=new AbortController();
   const key=structure?'structure':scope||'facade';
   if(!opts.cameras.has(key))opts.cameras.set(key,{});
   viewport=drawingViewport(canvas,scene,opts.cameras.get(key),events.signal,true,{inset:40,onScale:scale=>{
    paper.style.setProperty('--sf-scale',String(scale));
    paper.style.setProperty('--sf-trace-width',Math.max(1,Math.min(1.6,scale*2.15))+'px');
    const b=root.querySelector('[data-sf-zoom="0"]');if(b)b.textContent=Math.round(100*scale)+'%';
   }});
  }
  detail.innerHTML=details(p,model,opts.id,scope,scene);
  const panelSummary=root.querySelector('[data-sf-mount-report]');const m=scene.smart?.mounting;if(panelSummary&&m){const visible=m.rails.filter(r=>!opts.scope||r.panelId===opts.scope);const pending=m.unplaced.filter(r=>!opts.scope||r.panelId===opts.scope);panelSummary.parentElement.querySelector('summary').textContent='Авторасстановка: '+visible.length+' реек, '+pending.length+' на проверку';panelSummary.innerHTML='<p>Реек предложено: '+visible.length+' · запас '+m.reservePct+'%. Это проверка габаритов, не монтажное согласование.</p>'+visible.map(r=>'<div>'+E(r.panelId)+' · '+E(r.type.toUpperCase())+' · '+r.slot+'М'+(r.sharedIfm?' · общая с IFM':'')+' · занято '+(r.totalOccupiedMM??r.occupiedMM)+' мм, запас '+r.reserveMM+' мм'+(r.clearanceMM?' · зазоры '+r.clearanceMM+' мм ('+[r.gapMM,r.clearance.left,r.clearance.right].filter(Boolean).join(' + ')+') · всего '+r.spanMM+' из '+r.railW+' мм':'')+(r.separateSupplySpace?' · БП и клеммы отдельно':'')+'</div>').join('')+(pending.length?'<p><b>Оставлено на проверку:</b></p>'+pending.map(x=>'<div>'+E(x.name)+' · '+E(x.reason)+'</div>').join(''):'');}
  const networkSummary=root.querySelector('[data-sf-net-report]'),network=scene.smart?.network;if(networkSummary&&network){const counts=network.links.filter(x=>!x.open).reduce((z,x)=>(z[x.kind]=(z[x.kind]||0)+1,z),{});const open=network.links.filter(x=>x.open).length;const issues=[...new Set([...(network.warnings??[]),...(network.columnRouting?.warnings??[]),...(scene.smart?.warnings??[]),...(scene.smart?.networkDrawing?.warnings??[])])];networkSummary.parentElement.querySelector('summary').textContent='Проверка сети: '+issues.length+' замечаний';networkSummary.innerHTML='<p>Связи на схеме: ULP '+(counts.ulp||0)+' · RTU '+(counts.rtu||0)+' · Ethernet '+((counts.tcp||0)+(counts.ethernet||0))+' · EtherCAT '+(counts.ethercat||0)+' · без назначения '+open+'</p>'+issues.map(x=>'<div>'+E(x)+'</div>').join('');}
 };
 refresh();
 function selectHit(id){opts.id=id;detail.innerHTML=details(p,model,id,structure?'':opts.scope,scene);showTrace(paper,index,id);}
 root.addEventListener('change',e=>{
  if(e.target.matches('[data-sf-hmi]')){change?.(project=>{project.settings.smartHmi=e.target.checked;});return;}
  if(structure||!e.target.matches('[data-sf-scope]'))return;opts.scope=e.target.value;opts.id=null;refresh();
 });
 root.addEventListener('click',e=>{
  const wire=e.target.closest('[data-sf-wire]');
  if(wire){selectHit(index.links.get(wire.dataset.sfWire)?.deviceId??null);return;}
  const contact=e.target.closest('[data-sf-contact]');
  if(contact){selectHit(contact.dataset.sfContact);return;}
  const hit=e.target.closest('[data-sf-focus]');if(hit){selectHit(hit.dataset.sfFocus);return;}
  if(opts.id&&e.target.closest('.sf-canvas')){selectHit(null);return;}
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-sf-clear')){selectHit(null);return;}
  if(b.hasAttribute('data-sf-expand')){const active=root.classList.toggle('sf-expanded');b.setAttribute('aria-pressed',String(active));b.textContent=active?'Свернуть':'Развернуть';requestAnimationFrame(()=>root.querySelector('[data-sf-fit]')?.click());return;}
  if(b.hasAttribute('data-sf-width')){viewport?.fit(true);return;}
  if(b.hasAttribute('data-sf-fit')){viewport?.fit();return;}
  if(b.dataset.sfZoom!==undefined){const dz=Number(b.dataset.sfZoom);if(dz)viewport?.step(dz>0?1.25:.8);else viewport?.fit();return;}
  if(b.dataset.sfChannel){const key=b.dataset.sfChannel;opts.hidden.has(key)?opts.hidden.delete(key):opts.hidden.add(key);b.setAttribute('aria-pressed',String(!opts.hidden.has(key)));for(const el of paper.querySelectorAll('[data-sf-layer="'+key+'"]'))el.style.display=opts.hidden.has(key)?'none':'';}
  if(b.dataset.sfEdit){const d=p.devices.find(x=>x.id===b.dataset.sfEdit);if(d)deviceDialog?.(d);}
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&root.classList.contains('sf-expanded')){e.preventDefault();expand?.click();return;}const el=e.target.closest('[data-sf-focus]');if(el&&['Enter',' '].includes(e.key)){e.preventDefault();selectHit(el.dataset.sfFocus);}});
}

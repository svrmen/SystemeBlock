// II-category study only. Work on calculated rows, never change the project,
// protection settings, feeder assignments, or a switch's actual state.
const modes=new Set(['category2','reserve1','reserve2']);
const nil=()=>[0,0,0,0];
const eps=.001;
function invalid(issues,message){
 if(!issues.includes(message))issues.push(message);
 return {invalidReason:message};
}
const active=mode=>mode==='reserve1'?1:mode==='reserve2'?2:null;
const vector=a=>Array.isArray(a)&&a.length===4&&a.every(x=>Number.isFinite(x)&&x>=0);
const onPoles=(d,a)=>[a[0],a[1],a[2],d.poles===4?a[3]:0];
const different=(a,b)=>a.some((x,i)=>Math.abs(x-b[i])>eps);
function topology(p,sections){
 const left=sections.get(1),right=sections.get(2);
 if(p.settings.scheme!=='two-tie'||sections.size!==2||left?.inputs.length!==1||right?.inputs.length!==1)return null;
 const ties=[...left.ties,...right.ties];
 return ties.length===1&&ties[0].role==='tie'?{left,right,tie:ties[0]}:null;
}
export function applyReserve({p,t,sections,issues=[],combine}){
 if(!modes.has(t.mode))return null;
 const topo=topology(p,sections);
 if(!topo)return invalid(issues,'Для расчёта нужны два отдельных ввода и один секционный выключатель');
 const {left,right,tie}=topo;
 const live=active(t.mode),receiving=live?sections.get(3-live):null;
 const main=Number(p.settings.mainCurrent),ratings=[main,left.inputs[0].rated,right.inputs[0].rated,tie.rated];
 if(!ratings.every(a=>Number.isFinite(a)&&a>0))return invalid(issues,'Не задан номинал главной шины, ввода или секционного выключателя');
 const cap=Math.min(...ratings.slice(0,3))/2;
 const updates=[];
 for(const s of [left,right]){
  if(!vector(s.amps)||s.feeders.some(d=>!vector(d.amps))||different(s.amps,combine(s.feeders)))
   return invalid(issues,'Секция '+s.section+': нарушен баланс токов отходящих линий');
  if(Math.max(...s.amps.slice(0,3))>cap+eps)
   return invalid(issues,'Секция '+s.section+': нагрузка выше половины доступного тока двухвводной схемы');
  const input=s.inputs[0],open=s===receiving;
  // Sum phase currents, not kW or RMS neutral magnitudes. Recompute the
  // neutral from the underlying feeders just as in an individual section.
  const a=open?nil():onPoles(input,receiving?combine([...left.feeders,...right.feeders]):s.amps);
  if(!vector(a)||Math.max(...a)>Math.min(main,input.rated)+eps)
   return invalid(issues,'Ввод '+s.section+': ток после переноса нагрузки выше доступного');
  updates.push({d:input,amps:a,basis:open?'Ввод отключён':live?'Питание обеих секций':'Питание своей секции'});
 }
 const transfer=receiving?onPoles(tie,receiving.amps):nil();
 if(Math.max(...transfer)>Math.min(main,tie.rated)+eps)
  return invalid(issues,'Нагрузка принимающей секции превышает предел секционного выключателя');
 updates.push({d:tie,amps:transfer,basis:live?'Переток с секции '+live+' на секцию '+receiving.section:'Секционный открыт'});
 for(const {d,amps,basis} of updates)Object.assign(d,{amps,basis});
 for(const s of [left,right])s.source=s===receiving?tie:s.inputs[0];
 return {live,receiving:receiving?.section??null,transfer};
}

const inSpan=(x,seg)=>x>=seg.low&&x<=seg.high;
const contains=(seg,pt)=>seg.axis==='x'?pt[1]===seg.fixed&&inSpan(pt[0],seg):pt[0]===seg.fixed&&inSpan(pt[1],seg);
const at=(seg,v)=>seg.axis==='x'?[v,seg.fixed]:[seg.fixed,v];
const coord=(seg,pt)=>seg.axis==='x'?pt[0]:pt[1];
const key=pt=>pt.join(':');
const isBus=seg=>seg.r.type==='main'||seg.r.type==='vertical';
const owner=r=>r.id.replace(/^(?:INPUT|FEEDER|TIE-IN|TIE-OUT)-/,'');

// Radial graph of actual HBB/VBB centrelines per electrical section.
// Never join two sections because projections share (x,y). The tie is
// represented once: a sink in the supplying section, source in the other.
export function reserveRoutes({p,t,sections,geometry,segments,issues=[],pos,combine}){
 if(!modes.has(t.mode))return null;
 const topo=topology(p,sections);
 if(!topo)return invalid(issues,'Невозможно сопоставить вводы и секционный выключатель');
 const {left,right,tie}=topo,live=active(t.mode);
 const routes=geometry.routes,byId=new Map(routes.map(r=>[r.id,r]));
 const devices=new Map([tie,...left.inputs,...right.inputs,...left.feeders,...right.feeders].map(d=>[d.id,d]));
 const cuts=new Map(),parts=new Map(),tapAmps=new Map();
 const busAmps=rows=>{
  const a=combine(rows);
  return p.settings.neutral?a:[a[0],a[1],a[2],0];
 };
 const fail=msg=>invalid(issues,msg);
 for(const seg of segments){
  cuts.set(seg,new Set([seg.low,seg.high]));
  if(seg.r.type==='connection'){
   const d=devices.get(owner(seg.r));
   if(!d)return fail('Нет привязки трассы '+seg.r.id);
   parts.set(seg,[{low:seg.low,high:seg.high,amps:d.amps}]);
  }
 }
 for(const s of [left,right]){
  const n=s.section,receives=live&&live!==n,other=sections.get(3-n);
  const local=msg=>fail('Секция '+n+': '+msg);
  const trunk=segments.filter(seg=>seg.r.section===n&&isBus(seg));
  const input=byId.get('INPUT-'+s.inputs[0].id),tieLead=byId.get((n===1?'TIE-IN-':'TIE-OUT-')+tie.id);
  if(input?.section!==n||!input.points.length)return local('отсутствует перемычка ввода');
  if(!tieLead&&live&&!(n===1&&tie.frame.startsWith('CCB')&&s.inputs[0].frame.startsWith('CCB')))
   return local('нет трассы секционного выключателя');
  if(tieLead&&tieLead.section!==n)return local('неверная привязка секционного выключателя');
  let inlet=input.points.at(-1),transfer=tieLead?.points.at(n===1?0:-1);
  // In a compact CCB assembly the *same* INPUT polyline runs from QF1
  // to the tie via a tee. Its two legs have different electrical loads.
  if(!tieLead&&n===1&&tie.frame.startsWith('CCB')&&s.inputs[0].frame.startsWith('CCB')){
   const pts=input.points;
   const bend=pts.findIndex((a,i)=>i>0&&i<pts.length-1&&trunk.some(seg=>seg.r.type==='main'&&contains(seg,a)));
   if(bend<0)return local('не найден отвод между вводом и секционным выключателем');
   inlet=transfer=pts[bend];
   for(const seg of segments.filter(a=>a.r.id===input.id)){
    const q=at(seg,(seg.low+seg.high)/2);
    const index=pts.findIndex((pt,i)=>i>0&&pt.every((x,j)=>q[j]>=Math.min(x,pts[i-1][j])&&q[j]<=Math.max(x,pts[i-1][j])));
    if(index<1)return local('не определён участок перемычки ввода');
    if(index>bend)parts.get(seg)[0].amps=tie.amps;
   }
  }
  const graph=new Map();
  const node=pt=>{
   const k=key(pt);
   if(!graph.has(k))graph.set(k,{pt,edges:[],loads:[]});
   return graph.get(k);
  };
  const anchor=pt=>{
   if(!pt)return null;
   const hits=trunk.filter(seg=>contains(seg,pt));
   if(!hits.length)return null;
   for(const seg of hits)cuts.get(seg).add(coord(seg,pt));
   return node(pt);
  };
  // No lateral distribution and no load: a compact pair can have just
  // one electrical junction at the end of the tie, with no main span.
  if(!trunk.length&&!s.feeders.length&&(!live||transfer&&key(inlet)===key(transfer)))continue;
  const source=anchor(receives?transfer:inlet);
  if(!source)return local('точка питания не соединена с шинами');
  if(live){
   const port=anchor(transfer);
   if(!port)return local('перемычка секционного выключателя не соединена с шинами');
   if(!receives)port.loads.push(...other.feeders);
  }
  const shafts=routes.filter(r=>r.type==='vertical'&&r.section===n);
  const taps=new Map(shafts.map(r=>[r.id,[]]));
  for(const d of s.feeders){
   const lead=byId.get('FEEDER-'+d.id),center=pos.get(d.id);
   const shaft=shafts.find(r=>r.id==='VBB-'+d.panelId);
   if(lead&&lead.section!==n)return local('отвод '+d.name+' подключён к другой секции');
   const point=lead?.points.at(-1)??(shaft&&center?[shaft.points[0][0],center.y]:null);
   const tap=anchor(point);
   if(!tap){
    if(d.amps.some(a=>a>eps))return local('нет точки подключения '+d.name+' к шинам');
    continue;
   }
   tap.loads.push(d);
   if(shaft&&point[0]===shaft.points[0][0]&&(!lead||lead.toShaft||trunk.some(seg=>seg.r.id===shaft.id&&contains(seg,point))))
    taps.get(shaft.id).push(d);
  }
  for(const [id,rows] of taps)tapAmps.set(id,busAmps(rows));
  for(const x of trunk.filter(a=>a.axis==='x'))for(const y of trunk.filter(a=>a.axis==='y')){
   if(!inSpan(y.fixed,x)||!inSpan(x.fixed,y))continue;
   cuts.get(x).add(y.fixed);cuts.get(y).add(x.fixed);
  }
  for(const seg of trunk){
   const values=[...cuts.get(seg)].sort((a,b)=>a-b),list=[];
   parts.set(seg,list);
   for(let i=1;i<values.length;i++){
    const low=values[i-1],high=values[i],a=node(at(seg,low)),b=node(at(seg,high));
    const leg={low,high,amps:nil()};
    list.push(leg);
    a.edges.push({to:b,leg});b.edges.push({to:a,leg});
   }
  }
  const seen=new Set([source]),order=[source];
  for(const a of order)for(const {to,leg} of a.edges){
   if(a.parent===to)continue;
   if(seen.has(to))return local('обнаружен замкнутый путь шин, распределение тока неоднозначно');
   to.parent=a;to.leg=leg;seen.add(to);order.push(to);
  }
  if(seen.size!==graph.size)return local('есть участки шин, не связанные с источником питания');
  for(const a of order.reverse()){
   if(!a.parent)continue;
   a.leg.amps=busAmps(a.loads);
   a.parent.loads.push(...a.loads);
  }
  const expected=onPoles(s.source,busAmps(source.loads));
  if(different(expected,s.source.amps))return local('сумма токов ответвлений не совпадает с током источника');
 }
 for(const [seg,rows] of parts)for(const row of rows){
  if(!vector(row.amps))return fail('Не определён ток '+seg.r.id);
  const rating=Number(seg.r.b?.rating);
  if(rating>0&&Math.max(...row.amps)>rating+eps)return fail(seg.r.id+': ток выше номинала пакета '+rating+' А');
 }
 return {
  cuts:seg=>[...cuts.get(seg)],
  amps:(seg,q)=>parts.get(seg).find(a=>q>=a.low&&q<=a.high).amps,
  tap:id=>tapAmps.get(id)??nil()
 };
}

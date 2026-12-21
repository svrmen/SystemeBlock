import {releaseIn} from './catalog.mjs';
// Engineering estimate of losses, not a temperature-rise verification or a cable sizing method.
import {applyReserve,reserveRoutes} from './thermal-reserve.mjs';
import {buildGeometry, clone, columnWidth, mainBus, placements} from './core.mjs';
import {article} from './references.mjs';
import {pmPlan,pmSources} from './smart-pm.mjs';
import {WATTS, ACTIVE_MOHM} from './thermal-data.mjs';

export const sources={
 heat:'Тепловыделение Автоматов.xlsx',
 active:'Сопротивления_аппаратов_Systeme_Electric.xlsx',
 energy:'База для Energy CS Systeme Electric.xlsx',
 ccb:'SystemePact CCB 2026 · с. 54 (PDF 56)',
 acb:'SystemePact ACB & ВР 2026 · с. 54 (PDF 62)',
 bus:'Инструкция по сборке SystemeBlock · табл. B3–B5 (PDF 31–32)',
};
const round=x=>Math.round(x*1e8)/1e8;
const number=(x,min=0,max=1e7)=>{
 if(!['number','string'].includes(typeof x)||String(x).trim()==='')return null;
 const n=Number(String(x).trim().replace(',','.'));
 return Number.isFinite(n)&&n>=min&&n<=max?n:null;
};
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const sq=values=>sum(values.map(x=>x*x));
const read=(obj,key)=>obj&&Object.hasOwn(obj,key)?obj[key]:undefined;
const issue=(list,msg)=>{if(!list.includes(msg))list.push(msg)};
export const PHASES=['L1','L2','L3','N'];
const zero=()=>[0,0,0,0];
// IEC reference copper, conductivity 58 m/(Ω mm²) at 20°C. kAC is not an ampacity multiplier.
export function copperResistance({lengthMm,areaMm2,temperature=70,kAC=1}){
 if([number(lengthMm),number(areaMm2,1e-6),number(temperature,-50,200),number(kAC,1,10)].includes(null))return null;
 return (1+0.00393*(number(temperature,-50,200)-20))/58*number(lengthMm)/1000/number(areaMm2)*number(kAC);
}
// Manufacturer gives total W for ACB. Never multiply these by the number of poles.
// [drawout W, fixed W, original customer Sheet1 drawout & fixed row]
const acbW={
 ACB1:{400:[28.8,20.5,12,5],630:[55.6,32.8,13,6],800:[98.2,53.5,14,7],1000:[153.5,82.6,15,8],1250:[250.8,131.8,16,9],1600:[460.5,220,17,10]},
 ACB2:{800:[207.5,66,33,24],1000:[256.2,92.3,34,25],1250:[316.4,128.9,35,26],1600:[390.6,180.2,36,27],2000:[480.8,252.8,37,28],2500:[600,265,38,29],3200:[670,423.6,39,30],4000:[900,652.7,40,31]},
 ACB3:{4000:[550,395],5000:[950,660],6300:[1145,1050]},
};
// W per pole, fixed CCB, at In and 50/60 Hz. Do not mix TM-D with electronic releases.
const tm={CCB100:{16:2.92,25:4.01,32:4.03,40:5.47,50:4.11,63:8.61,80:8.77,100:8.8},
 CCB160:{160:13.95},CCB250:{250:18.75},CCB400:{250:24.09,400:30.11},CCB630:{500:37.64,600:45.17}};
const sl={CCB100:{40:1.34,100:4.68},CCB160:{160:9.16},CCB250:{250:17.56},CCB400:{400:19.2},CCB630:{630:39.69}};
const nominal=d=>number(d.frame.startsWith('CCB')?d.tripRating??d.rating:d.rating,1e-6);
// SD handle position is a separate ordering choice. If all matching configurations have
// the same R, a family calculation is possible without inventing an order reference.
const sdRows=Object.entries(ACTIVE_MOHM).filter(([k])=>k.startsWith('SSD'));
function sdFamily(d,rated){
 if(d.frame!=='SD'||d.kind!=='switch'||d.mount!=='fixed')return [];
 const found=sdRows.filter(([,a])=>a[1]===rated&&a[2]===d.poles);
 return new Set(found.map(([,a])=>a[3])).size===1?found.map(([,a])=>a):[];
}
export function lossReference(d,custom={}){
 const ref=article(d)?.code||'', rated=nominal({...d,tripRating:releaseIn(d)}), poles=d.poles, flags=[];
 const acb=d.frame.startsWith('ACB'),ccb=d.frame.startsWith('CCB'),breaker=d.kind==='breaker';
 const exact=read(WATTS,ref);
 const sd=!ref?sdFamily(d,rated):[];
 const data=read(ACTIVE_MOHM,ref)??sd[0];
 const valid=data&&rated===data[1]&&poles===data[2];
 const rMohm=valid?data[3]:null, rSource=sd.length?'Sheet1!'+sd.map(a=>'G'+a[0]).join(', '):valid?'Sheet1!G'+data[0]:'';
 if(sd.length&&sd.length<2)flags.push('Проектное R исполнения SD с центральной рукояткой MF');
 if(sd.length>1)flags.push('Общее R исполнений SD LF, LS и MF');
 let catalogW=null,catalogSource='',tableCell=exact?'Лист2!C'+exact[0]:'';
 if(data&&!valid)flags.push('В строке R другой номинал или число полюсов');
 if(acb&&breaker&&['fixed','drawout'].includes(d.mount)){
  const a=acbW[d.frame]?.[rated], i=d.mount==='drawout'?0:1;
  if(a){
   catalogW=a[i];catalogSource=sources.acb;
   if(a[i+2]&&!tableCell)tableCell='Sheet1!E'+a[i+2];
  }
 }else if(ccb&&breaker){
  const perPole=(d.trip==='TM-D'?tm:/^SystemeLogic [25]\.[23]E?$/.test(d.trip)?sl:null)?.[d.frame]?.[rated];
  if(perPole){catalogW=round(perPole*poles);catalogSource=sources.ccb}
 }
 const bookW=exact?.[1]??null;
 const rWatts=valid?round(rated*rated*rMohm*poles/1000):null;
 const manualW=number(custom.watts,1e-6,1e6);
 // A manual override is valid for this exact configuration only.
 const signature=[ref,d.frame,d.kind,d.trip,d.mount,rated,d.poles,d.icu,d.rating].join('|');
 const stale=!!custom.signature&&custom.signature!==signature;
 if(stale&&manualW!==null)flags.push('Ручные потери сняты после замены аппарата');
 const override=stale?null:manualW;
 const conflict=bookW!==null&&catalogW!==null&&Math.abs(bookW-catalogW)>0.05;
 const ratedW=override??bookW??catalogW??rWatts;
 const mode=override!==null?'manual':bookW!==null?'table':catalogW!==null?'catalog':rWatts!==null?'resistance':'missing';
 const source=mode==='manual'?'Проект · ручной ввод':mode==='table'?sources.heat+' · '+tableCell:
  mode==='catalog'?catalogSource+(tableCell?' · '+sources.heat+' '+tableCell:''):
  mode==='resistance'?sources.active+' · '+rSource:'Нет данных для этого исполнения';
 if(conflict&&override===null)flags.push('Расхождение: таблица '+bookW+' Вт, каталог '+catalogW+' Вт. В сумме таблица');
 if(ccb&&d.mount!=='fixed'&&override===null)flags.push('Втычные контакты не вошли в потери базового CCB');
 if(!ref&&override===null&&!sd.length)flags.push('Нет точного артикула');
 if(ratedW===null||!rated)flags.push('Нет Pном или активного R');
 if(mode==='resistance'&&poles===2&&ref.match(/^[CS]9D/))flags.push('Для 1P+N принято одинаковое R фазного и нейтрального полюсов');
 return {ref,rated:nominal(d),lossRating:rated,ratedW,source,mode,rMohm,rSource,rWatts,bookW,catalogW,tableCell,catalogSource,signature,flags,conflict};
}
const categoryModes=['category2','reserve1','reserve2'];
const isCategory=t=>categoryModes.includes(t.mode);
// User's standard: a normally open tie, two separate incomers; other
// topologies keep their existing defaults and an explicit scenario wins.
function defaultHalfLoad(p){
 const main=number(p.settings?.mainCurrent,400,6300);
 if(p.settings?.scheme!=='two-tie'||main===null)return false;
 const devices=p.devices??[],inputs=devices.filter(d=>d.role==='incoming'),ties=devices.filter(d=>d.role==='tie');
 return inputs.length===2&&inputs.some(d=>d.section===1)&&inputs.some(d=>d.section===2)&&ties.length===1&&ties[0].section===1;
}
export function thermalSettings(p){
 const t=p.thermal??{};
 const requestedPct=number(t.loadPct,0,100)??100;
 const hasCustom=requestedPct!==100||(p.devices??[]).some(d=>d.role==='feeder'&&number(read(t.devices,d.id)?.currentA)!==null);
 const mode=['peak','balanced','custom',...categoryModes].includes(t.mode)?t.mode:defaultHalfLoad(p)?'category2':hasCustom?'custom':'peak';
 return {mode,requestedPct,
  jointKind:['mixed','bolted','welded','unknown'].includes(t.jointKind)?t.jointKind:'mixed',
  boltedUOhm:number(t.boltedUOhm,1e-6,1e6),weldedUOhm:number(t.weldedUOhm,0,1e6)??0,
  upperShare:number(t.upperShare,50,100)??75,
  loadPct:mode==='peak'?100:requestedPct,temperature:number(t.temperature,-50,200)??70,
  kAC:number(t.kAC,1,10)??1,jointUOhm:number(t.jointUOhm,1e-6,1e6),devices:t.devices??{},panels:t.panels??{},joints:t.joints??{}};
}
// Incremental resistance only: conductor length is already counted in copperResistance.
// EPRI 3002011484, Table 3-1 uses 10 mV at the sinusoidal *peak*, not RMS.
// Outside that table and at terminals this is an explicit design allowance, not a manufacturer's rating.
// CDA, Copper for Busbars §6.2: an ideal butt weld acts as continuous copper.
export function jointEstimate(t,custom={},ratedA,terminal=false){
 const kind=terminal?(t.jointKind==='unknown'?'unknown':'bolted'):
  (['mixed','bolted','welded','unknown'].includes(custom.kind)?custom.kind:t.jointKind);
 const override=number(custom.rMicro,kind==='welded'?0:1e-6,1e6)??t.jointUOhm;
 const names={mixed:'Не уточнён',bolted:'Разъёмный',welded:'Сварной',unknown:'Без оценки'};
 const rated=number(ratedA,1e-6);
 const bolted=t.boltedUOhm??(rated===null?null:1e4/(Math.SQRT2*rated)),welded=t.weldedUOhm;
 const share=t.upperShare/100;
 const rMicro=override??(kind==='welded'?welded:kind==='unknown'||bolted===null?null:kind==='bolted'?bolted:
  share*Math.max(bolted,welded)+(1-share)*Math.min(bolted,welded));
 const estimated=override===null&&rMicro!==null;
 const basis=override!==null?'ввод проекта':rMicro===null?'R не задано':[
  kind==='mixed'?t.upperShare+' % большего + '+round(100-t.upperShare)+' % меньшего':'',
  kind==='welded'?'':t.boltedUOhm===null?'EPRI 3-1 · 10 мВ пик при '+rated+' А RMS (оценка)':'разъёмный '+bolted+' мкОм',
  kind==='bolted'?'':'сварной +'+welded+' мкОм сверх меди'
 ].filter(Boolean).join(' · ');
 return {kind,terminal,ratedA:rated,bolted,welded,rMicro,estimated,basis:names[kind]+' · '+basis};
}
function phases(d,index,setting){
 if(d.poles===1||d.poles===2){
  const i=['L1','L2','L3'].indexOf(setting);
  return [i>=0?i:index%3,...(d.poles===2?[3]:[])];
 }
 return d.poles===4?[0,1,2,3]:[0,1,2];
}
function scaled(r,amps){
 const a=zero();for(const k of r.polesAt)a[k]=k===3&&r.poles===4?r.neutralA??0:amps;return a;
}
function combine(rows){
 const a=zero(),n=zero();
 for(const r of rows){
  for(let k=0;k<3;k++)a[k]+=r.amps[k];
  if(r.poles<3)n[r.polesAt[0]]+=r.amps[r.polesAt[0]];
  if(r.poles===4)n[3]+=r.amps[3];
 }
 // Fundamental only, phase currents at equal power factor. Add explicit 4P neutral as a conservative allowance.
 a[3]=Math.sqrt(((n[0]-n[1])**2+(n[1]-n[2])**2+(n[0]-n[2])**2)/2)+n[3];return a;
}
// Explicit 50/50 design profile only. The protection ratings alone do not set a
// diversity factor. Each section retains the same local loads in all three states.
function categoryLoads(p,t,sections,issues){
 const ss=[sections.get(1),sections.get(2)];
 const ties=ss.flatMap(s=>s?.ties??[]);
 if(p.settings.scheme!=='two-tie'||sections.size!==2||ss.some(s=>s?.inputs.length!==1)||
    ties.length!==1||ties[0].role!=='tie'||ties[0].section!==1)
  return 'Для режима 50/50 нужны две секции, по одному вводу в каждой и один секционный выключатель.';
 const inputs=ss.map(s=>s.inputs[0]),tie=ties[0];
 const placed=new Map(p.columns.map(c=>[c.id,c]));
 const bad=p.devices.find(d=>!placed.get(d.columnId)?.devices.includes(d.id)||placed.get(d.columnId).section!==d.section);
 if(bad)return 'Требуется компоновка аппарата '+(bad.name||bad.id)+' на своей секции.';
 if([...inputs,tie].some(r=>!r.rated||r.poles<3))return 'Проверьте номиналы и полюсность вводов и секционного выключателя.';
 const main=number(p.settings.mainCurrent,1e-6),bus=number(mainBus(p)?.rating,1e-6);
 if(!main||!bus)return 'Не определён допустимый ток главной шины.';
 const cap=Math.min(main,bus,...inputs.map(r=>r.rated)),limit=cap/2;
 for(const r of [...inputs,tie]){
  // Feeder overrides are input data. Supply and tie currents are always results here.
  r.manualA=null;r.neutralA=null;
 }
 for(const s of ss){
  s.source=s.inputs[0];s.limit=limit;
  const manual=[],automatic=[];
  for(const r of s.feeders){
   if(!r.rated)return 'Нет номинала отходящей линии '+r.name+'.';
   if((r.poles<3||r.neutralA>0)&&!p.settings.neutral)return 'Для линии '+r.name+' требуется нейтраль N.';
   if(r.manualA>r.rated+.001||r.poles===4&&r.neutralA>r.rated+.001)
    return r.name+': заданный ток выше номинала '+r.rated+' А.';
   r.amps=scaled(r,r.manualA??(r.rated*t.loadPct/100));
   if(r.manualA===null)automatic.push(r);
   else{manual.push(r);r.basis='Задан Iраб'}
  }
  const fixed=combine(manual),demand=combine(automatic);
  const maxFixed=Math.max(...fixed.slice(0,3));
  if(maxFixed>limit+.001)return 'Секция '+s.section+': задано '+round(maxFixed)+' А, предел 50/50 — '+limit+' А.';
  s.demandA=Math.max(...demand.slice(0,3).map((v,i)=>v+fixed[i]));
  const factor=Math.max(0,Math.min(1,...demand.slice(0,3).map((v,i)=>v?(limit-fixed[i])/v:1)));
  const pct=t.loadPct*factor;
  s.loadPct=round(pct);
  for(const r of automatic){
   r.amps=scaled(r,r.rated*pct/100);
   r.basis='Секция '+s.section+' · '+round(pct*100)/100+' % In';
  }
  s.amps=combine(s.feeders);
  if(s.amps[3]>limit+.001)return 'Секция '+s.section+': ток нейтрали превышает '+limit+' А.';
  s.coincident=true;
 }
 if(t.mode!=='category2'){
  const receiver=ss[t.mode==='reserve1'?1:0];
  const required=Math.max(...receiver.amps);
  if(required>tie.rated+.001)return 'Секция '+receiver.section+': нужен переток '+round(required)+' А, секционный выключатель — '+tie.rated+' А.';
 }
 const status=applyReserve({p,t,sections,issues,combine});
 if(status?.invalidReason)return status.invalidReason;
 const sumA=combine(ss.flatMap(s=>s.feeders));
 if(sumA.some((a,i)=>a>cap+.001||i<3&&Math.abs(a-inputs[0].amps[i]-inputs[1].amps[i])>.001))
  return 'Нарушен баланс фазных токов вводов и секций.';
 const transferred=Math.max(...tie.amps.slice(0,3));
 for(const s of ss){
  s.sourceA=Math.max(...s.inputs[0].amps.slice(0,3));
  s.transferA=!transferred?0:(t.mode==='reserve'+s.section?transferred:-transferred);
 }
 return '';
}
function operatingState(p,t,issues){
 const devices=[],sections=new Map();
 for(const d of p.devices){
  if(!sections.has(d.section))sections.set(d.section,{feeders:[],inputs:[],ties:[],single:0,section:d.section});
  const s=sections.get(d.section),custom=read(t.devices,d.id)??{},ref=lossReference(d,custom);
  const x={...ref,id:d.id,name:d.name||d.id,group:'device',frame:d.frame,section:d.section,role:d.role,
   panelId:d.columnId??null,poles:d.poles,manualA:number(custom.currentA),neutralA:number(custom.neutralA),
   polesAt:phases(d,d.poles<3?s.single++:0,custom.phase),amps:zero(),w:null};
  if(t.mode==='peak'&&x.role==='feeder'){
   x.manualA=null; // Preserved in the project for the custom and constrained scenarios.
   if(x.poles===4&&x.neutralA===null&&x.rated){
    x.neutralA=x.rated;x.neutralAllowance=true;x.flags.push('Независимый максимум: добавлен ток N = In, не режим симметричной нагрузки');
   }
  }
  if(!x.panelId)x.flags.push('Не размещён');
  if(x.poles<3&&!p.settings.neutral)x.flags.push('Проверьте N для однофазной цепи');
  if(x.role==='feeder')s.feeders.push(x);else if(x.role==='incoming')s.inputs.push(x);else s.ties.push(x);
  devices.push(x);
 }
 const category=isCategory(t);
 if(category){
  const blockedReason=categoryLoads(p,t,sections,issues);
  if(blockedReason)return {devices,sections,blockedReason};
 }
 if(!category)for(const s of sections.values()){
  const source=s.inputs.find(r=>r.manualA>0)??s.inputs.find(r=>r.manualA!==0);
  s.source=source;
  if(!source)issue(issues,'Секция '+s.section+': нет активного ввода');
  const manual=s.feeders.filter(r=>r.manualA!==null),auto=s.feeders.filter(r=>r.manualA===null);
  for(const r of manual){r.amps=scaled(r,r.manualA);r.basis='Задан Iраб'}
  for(const r of auto)r.amps=scaled(r,(r.rated??0)*t.loadPct/100);
  const used=combine(manual),demand=combine(auto);
  const limit=!source?0:Math.min(number(p.settings.mainCurrent,1e-6)??Infinity,source.rated??Infinity,source.manualA??Infinity);
  s.limit=Number.isFinite(limit)?limit:null;
  s.demandA=Math.max(...demand.slice(0,3).map((v,i)=>v+used[i]));
  const peak=t.mode!=='balanced';
  const factor=peak?1:Math.max(0,Math.min(1,...demand.slice(0,3).map((v,i)=>v?(limit-used[i])/v:1)));
  s.loadPct=round(t.loadPct*factor);
  for(const r of auto){r.amps=scaled(r,(r.rated??0)*s.loadPct/100);r.basis='Сценарий '+round(s.loadPct*100)/100+' % In'}
  const raw=combine(s.feeders);
  // Independent feeder maxima must not become a fictitious current through a common supply.
  const all=raw.map(x=>Math.min(x,limit));
  s.amps=all;
  s.coincident=!!source&&Math.max(...raw.slice(0,3))<=limit+.001;
  if(!s.coincident&&source)issue(issues,'Секция '+s.section+': '+round(Math.max(...raw.slice(0,3)))+' А > '+limit+' А. '+
   (peak?'Максимумы отходящих не одновременны.':'Ручные токи выше доступного тока ввода.')+' Общие пути ограничены.');
  if(raw[3]>limit+.001)issue(issues,'Секция '+s.section+': расчётный ток N выше предела, проверьте нейтраль');
  if(!source?.rated&&source)issue(issues,'Секция '+s.section+': неизвестен номинал ввода');
  if(!s.feeders.length&&source&&source.manualA===null)issue(issues,'Секция '+s.section+': нет отходящих, ток ввода принят по сценарию');
  for(const r of [...s.inputs,...s.ties]){
   const active=r===source;
   if(r.manualA!==null){r.amps=scaled(r,r.manualA);r.basis='Задан Iраб'}
   else if(active&&s.feeders.length){r.amps=[...all];r.amps[3]=r.poles===4?(r.neutralA??all[3]):0;r.basis=s.coincident?'Сумма отходящих по фазам':'Ограничено вводом / главной шиной'}
   else if(active){r.amps=scaled(r,Math.min(limit,(r.rated??0)*t.loadPct/100));r.basis='Сценарий без отходящих'}
   else r.basis=r.role==='tie'?'Секционный открыт':'Резервный ввод отключён';
   if(!active&&r.manualA>0)issue(issues,'Перетоки через секционный или резервный ввод не распределены по шинам');
   if(active&&r.manualA!==null&&Math.abs(Math.max(...raw.slice(0,3))-r.manualA)>.01)issue(issues,'Секция '+s.section+': заданный ток ввода отличается от суммы отходящих, ток общих шин ограничен');
  }
 }
 for(const r of devices){
  const a=r.amps;
  r.currentA=Math.max(...a.slice(0,3));
  if(r.rated&&Math.max(...a)>r.rated+.001)r.flags.push('Iраб выше In');
  if(!r.rated||r.ratedW===null)continue;
  // ACB table gives one total; use mean square of three phase currents, not W per pole.
  const acb=r.frame.startsWith('ACB')&&r.mode!=='resistance';
  if(acb&&a[3]>0)r.flags.push('Для ACB ток N учтён как дополнительный фазный ток');
  const effectivePoles=acb?3:r.poles;
  r.w=r.ratedW*sq(a)/(effectivePoles*(r.lossRating??r.rated)**2);
 }
 return {devices,sections};
}

// Work from centreline routes, never solids: one assembled package already includes all stacked strips.
// Split at tap points and panel boundaries, merge coincident collinear fragments within a circuit.
export function uniqueSegments(routes,issues=[]){
 const buckets=new Map(),seen=new Set(),out=[];
 for(const r of routes){
  const key=[r.section,r.id,r.type,r.b?.id,r.b?.area,r.poles,JSON.stringify(r.points)].join('|');
  if(seen.has(key))continue;seen.add(key);
  for(let i=1;i<r.points.length;i++){
   const [x,y]=r.points[i-1],[u,v]=r.points[i];
   if(x===u&&y===v)continue;
   if(x!==u&&y!==v){issue(issues,'Пропущен неортогональный участок '+r.id);continue}
   const hor=y===v,axis=hor?'x':'y',fixed=hor?y:x,low=hor?Math.min(x,u):Math.min(y,v),high=hor?Math.max(x,u):Math.max(y,v);
   const id=[r.section,axis,fixed,r.type==='connection'?r.id:'trunk'].join('|');
   if(!buckets.has(id))buckets.set(id,[]);
   buckets.get(id).push({r,axis,fixed,low,high});
  }
 }
 for(const rows of buckets.values()){
  const bounds=[...new Set(rows.flatMap(r=>[r.low,r.high]))].sort((a,b)=>a-b);
  for(let i=1;i<bounds.length;i++){
   const low=bounds[i-1],high=bounds[i],hits=rows.filter(s=>s.low<=low&&s.high>=high);
   if(!hits.length)continue;
   // Retain trunk connectivity but never silently prefer the first (often largest)
   // cross-section. Until the actual assembly is known this is one shared path.
   const primary=hits.find(a=>a.r.type==='main')??hits[0];
   const areas=new Set(hits.map(s=>s.r.b?.area)),conflict=areas.size>1;
   let r=primary.r,warning='';
   if(conflict){
    const narrow=hits.reduce((a,b)=>(number(b.r.b?.area,1e-6)??0)<(number(a.r.b?.area,1e-6)??0)?b:a);
    r={...r,b:narrow.r.b};
    warning='Несовпадение сечений на общей оси '+[...new Set(hits.map(h=>h.r.id))].join(' / ')+
     ' · один путь, '+(number(r.b?.area,1e-6)?'минимум '+r.b.area+' мм²':'сечение неизвестно')+'. Подтвердить по монтажу';
    issue(issues,warning);
   }
   out.push({...primary,r,low,high,warning});
  }
 }
 return out;
}
const range=(x,a,b)=>x>=Math.min(a,b)&&x<=Math.max(a,b);
const first3=v=>v.slice(0,3);
const loadAt=(rows,axis,pos,start)=>combine(rows.filter(r=>range(pos,start,r[axis])));
function thermalNetwork(p,t,{devices,sections},issues){
 const wires=[],joints=[],membership=new Map(devices.map(d=>[d.id,d]));
 // Only compare an ACB1 08 rear H/V take-off with the manufacturer's 5 mm
 // unpainted Cu example. It is not a mandatory cross-section, an as-built
 // dimension, or an instruction to silently replace the routed package.
 const acb08=new Map(p.devices.filter(d=>d.frame==='ACB1'&&d.kind==='breaker'&&Number(d.rating)===800)
  .map(d=>[d.id,d.connection??article(d)?.connection]));
 const g=buildGeometry(p),pos=new Map(placements(p).map(q=>[q.d.id,{x:q.x,y:q.y+100}]));
 const panels=p.columns.map((c,i)=>({id:c.id,x:c.x,end:c.x+columnWidth(c),n:i+1,section:c.section}));
 const panelAt=x=>panels.find(c=>x>=c.x&&x<c.end)?.id??null;
 const routes=g.routes,segments=uniqueSegments(routes,issues);
 const flow=isCategory(t)?reserveRoutes({p,t,sections,geometry:g,segments,issues,pos,combine}):null;
 if(flow?.invalidReason)return {blockedReason:flow.invalidReason};
 if(isCategory(t)&&!flow)return {blockedReason:'Не определено распределение тока по шинам.'};
 const cableOwner=r=>membership.get(r.id.replace(/^(?:INPUT|FEEDER|TIE-IN|TIE-OUT)-/,''));
 const terminals=new Map();
 for(const r of routes.filter(r=>r.type==='connection')){
  const d=cableOwner(r);
  if(!d)continue;
  const end=r.points.at(-1);
  terminals.set(d.id,{x:end[0],y:end[1]});
 }
 const busRow=(id,label,panelId,section,kind,lengthMm,b,amps,source,flags=[],terminalReview='')=>{
  const areaMm2=number(b?.area,1e-6);
  const resistance=copperResistance({lengthMm,areaMm2,temperature:t.temperature,kAC:t.kAC});
  if(resistance===null)flags.push('Нет длины или сечения');
  if(b?.adequate===false||b?.rating&&Math.max(...amps)>b.rating+.001)flags.push('Проверить ток пакета');
  wires.push({group:'copper',id,name:label,panelId,section,kind,lengthMm,areaMm2,amps,source,...(terminalReview?{terminalReview}:{}),
   layout:b?.width?[b.rows,b.count,b.width,b.thickness].join(' × '):'',rMicro:resistance===null?null:resistance*1e6,
   w:resistance===null?null:resistance*sq(amps),flags});
 };
 const usedJoints=new Set();
 const contact=(id,name,panelId,section,amps,count,source,ratedA)=>{
  if(usedJoints.has(id))return;usedJoints.add(id);
  const custom=read(t.joints,id)??{};
  const estimate=jointEstimate(t,custom,ratedA,id.startsWith('terminal:')), {rMicro}=estimate;
  const jointsPerPath=number(custom.count,0,1000);
  const n=Number.isInteger(jointsPerPath)?jointsPerPath:count;
  if(n===0&&jointsPerPath===null)return;
  joints.push({group:'joint',id,name,panelId,section,amps,count:n,...estimate,
   source:source+' · '+estimate.basis+(jointsPerPath!==null?' · количество задано':' · количество по схеме'),
   flags:rMicro===null&&n?['Нужно R одного стыка']:estimate.estimated&&n?['Проектная оценка R, не паспорт']:[],
   w:n===0?0:rMicro===null?null:sq(amps)*n*rMicro/1e6});
 };
 for(const s of sections.values()){
  const spans=segments.filter(a=>a.r.section===s.section),main=spans.filter(a=>a.r.type==='main');
  const shafts=spans.filter(a=>a.r.type==='vertical');
  const shaftsByX=[...new Set(shafts.map(a=>a.fixed))];
  const src=s.source&&pos.get(s.source.id),inlet=s.source&&terminals.get(s.source.id);
  const srcX=inlet?.x??src?.x??null;
  const localShaft=new Map(routes.filter(r=>r.type==='vertical'&&r.section===s.section).map(r=>[r.id,r.points[0]?.[0]]));
  const nearest=x=>shaftsByX.slice().sort((a,b)=>Math.abs(a-x)-Math.abs(b-x))[0];
  const branches=s.feeders.filter(d=>d.panelId).map(d=>{
   const terminal=terminals.get(d.id),center=pos.get(d.id);
   const x=terminal?.x??localShaft.get('VBB-'+d.panelId)??nearest(center?.x)??center?.x;
   return {...d,x,y:terminal?.y??center?.y};
  });
  const forBus=a=>(p.settings.neutral?a:first3(a).concat(0)).map(x=>Math.min(x,s.limit??Infinity));
  const mainLoad=x=>forBus(srcX===null||!branches.length?s.amps:loadAt(branches,'x',x,srcX));
  for(const seg of spans){
   const {r,low,high,axis,fixed}=seg,horizontal=axis==='x';
   const isMain=r.type==='main',vertical=r.type==='vertical',d=r.type==='connection'?cableOwner(r):null;
   if(!isMain&&!vertical&&!d){issue(issues,'Нет привязки трассы '+r.id);continue}
   const taps=vertical?branches.filter(b=>b.x===fixed):branches;
   const hit=vertical&&main.find(a=>a.axis==='x'&&range(fixed,a.low,a.high)&&range(a.fixed,low,high));
   const anchor=vertical?(inlet?.x===fixed?inlet.y:hit?.fixed??(p.settings.mainPosition==='bottom'?low:high)):srcX;
   const cuts=[low,high];
   if(horizontal)cuts.push(...panels.map(c=>c.x));
   if(flow)cuts.push(...flow.cuts(seg));
   else if(isMain&&horizontal||vertical)cuts.push(anchor,...taps.map(tap=>tap[axis]));
   const parts=[...new Set(cuts.filter(x=>Number.isFinite(x)&&range(x,low,high)))].sort((a,b)=>a-b);
   for(let j=1;j<parts.length;j++){
    const a=parts[j-1],b=parts[j],q=(a+b)/2,x=horizontal?q:fixed;
    const owner=panelAt(x)??d?.panelId??null;
    const requested=flow?flow.amps(seg,q):d?d.amps:vertical?forBus(loadAt(taps,'y',q,anchor)):mainLoad(x);
    const amps=flow||d?requested:requested.map(x=>Math.min(x,number(r.b?.rating,1e-6)??Infinity));
    const label=isMain?'Главная шина':vertical?'Распределительная':d.name+' · перемычка';
    const flags=seg.warning?[seg.warning]:[];
    if(amps.some((a,i)=>a<requested[i]-.001))flags.push('Спрос выше номинала пакета, общий участок ограничен. Проверить сечение');
    if(!owner)flags.push('Вне колонны');
    if(!flow&&!d&&srcX===null)flags.push('Не определена точка питания');
    if(!flow&&!d&&!branches.length)flags.push('Нет назначенных нагрузок');
    if(!flow&&vertical&&!taps.length)flags.push('Нет привязанных отводов');
    if(!d&&taps.some(tap=>tap.poles<3)&&!p.settings.neutral)flags.push('Проверьте обратный проводник N');
    const desc=sources.bus+' · '+r.id+' · '+axis.toUpperCase()+' '+a+' → '+b+' мм; '+(horizontal?'Y':'X')+' = '+fixed+' мм';
    const rear=d&&acb08.get(d.id),area=number(r.b?.area,1e-6);
    let terminalReview='';
    if(['H','V'].includes(rear)&&area!==null&&area<500){
     terminalReview=d.name+' · ACB1 800 А, заднее присоединение '+rear+': по модели '+area+
      ' мм² на фазу. В рекомендациях для неокрашенной меди толщиной 5 мм: 2 × 50 × 5 = 500 мм² на фазу '+
      '(SystemePact ACB 2026, PDF 59–60). Сверить профиль комплекта SystemeBlock и полную длину по монтажному чертежу. Потери по модели в плоскости фасада.';
     flags.push(terminalReview);
     issue(issues,terminalReview);
    }
    busRow(r.id,label,owner,s.section,r.type,b-a,r.b,amps,desc,flags,terminalReview);
    if(isMain&&horizontal&&q>low&&a>low&&panels.some(c=>c.x===a)){
     contact('cross:'+s.section+':'+fixed+':'+a,'Стык главных шин · граница колонн',owner,s.section,amps,1,r.id+' · X = '+a+' мм',r.b?.rating);
    }
   }
   if(vertical&&hit){
    contact('tap:'+r.id,'Главная → распределительная',panelAt(fixed),s.section,flow?flow.tap(r.id):forBus(combine(taps)).map(x=>Math.min(x,number(r.b?.rating,1e-6)??Infinity)),1,
     hit.r.id+' / '+r.id+' · X = '+fixed+' мм',r.b?.rating);
   }
  }
  for(const d of [...s.inputs,...s.ties,...s.feeders]){
   if(!d.panelId)continue;
   const cfg=read(t.devices,d.id)??{},length=number(cfg.leadMm,1e-6),area=number(cfg.leadMm2,1e-6);
   // Missing branch conductors must not disappear as zero losses. Explicit lead lengths replace gaps only.
   if(!terminals.has(d.id)){
    busRow('LEAD-'+d.id,d.name+' · подвод',d.panelId,d.section,'lead',length,{area},d.amps,'Длина и сечение одного пути · проект');
   }
   contact('terminal:'+d.id,d.name+' · выводы',d.panelId,d.section,d.amps,2,'Ввод и вывод на полюс, вне аппарата',d.rated);
   contact('branch:'+d.id,d.name+' · ответвление',d.panelId,d.section,d.amps,d.role==='tie'?2:1,'Присоединение к шине на полюс',d.rated);
  }
 }
 return {panels,wires,joints};
}
function summary(rows){
 const known=rows.filter(r=>r.w!==null);
 const subtotal=g=>{const xs=known.filter(r=>r.group===g);return xs.length?sum(xs.map(r=>r.w)):null};
 const warnings=rows.filter(r=>r.flags.length).length,missing=rows.length-known.length;
 return {knownW:known.length?sum(known.map(r=>r.w)):null,devicesW:subtotal('device'),copperW:subtotal('copper'),
  contactsW:subtotal('joint'),auxW:subtotal('aux'),missing,warnings,count:rows.length,complete:!!rows.length&&!missing&&!warnings};
}
function thermalScenario(project,mode){
 // Geometry builders may adjust a temporary shaft layout. Never mutate the project on a read.
 const p=clone(project),settings={...thermalSettings(p),mode},issues=[];
 settings.loadPct=mode==='peak'?100:settings.requestedPct;
 const state=operatingState(p,settings,issues);let net;
 try{if(!state.blockedReason)net=thermalNetwork(p,settings,state,issues)}
 catch(err){
  net={panels:p.columns.map((c,i)=>({id:c.id,n:i+1,section:c.section})),wires:[],joints:[]};
  issue(issues,'Трассы недоступны: '+err.message);
  if(isCategory(settings))net.blockedReason='Не удалось построить токоведущие пути.';
 }
 const blockedReason=state.blockedReason||net?.blockedReason||'';
 if(blockedReason){
  issue(issues,blockedReason);
  const devices=state.devices.map(r=>({...r,amps:[null,null,null,null],w:null,currentA:null,basis:'Нет расчёта'}));
  const panels=p.columns.map((c,i)=>{
   const rows=devices.filter(r=>r.panelId===c.id);
   return {id:c.id,n:i+1,section:c.section,...summary(rows),deviceCount:rows.length};
  });
  return {settings,issues,blockedReason,devices,rows:devices,panels,sections:[],total:summary(devices),wires:[],joints:[],auxiliaries:[],meters:[]};
 }
 const {devices}=state,{panels,wires,joints}=net;
 const meterPlan=pmPlan(p);
 for(const d of meterPlan.pending)issue(issues,d.label+' · '+d.position+': '+d.reason+', питание PM не учтено');
 // AC burden in VA is not heat in W. Count the instrument supply envelope once,
 // and treat a saved project-wide allowance per panel as already inclusive of PM.
 const meters=meterPlan.meters.map(d=>({id:'AUX-'+d.id,deviceId:d.deviceId,name:d.name+' · питание',
  ref:d.ref,panelId:d.panelId,section:d.section,group:'aux',kind:'meter',w:number(d.powerW),
  source:'SystemeMeters PM5300 · РЭ, табл. 6.1.1, с.120 · питание ≤'+d.powerW+' Вт · '+pmSources.manual+'#page=120',
  flags:['Оценка по пределу питания; входы в В·А и потери ТТ не включены']}));
 const auxiliaries=[...meters];
 for(const c of panels){
  c.meterW=sum(meters.filter(r=>r.panelId===c.id).map(r=>r.w??0));
  const aux=read(settings.panels,c.id),w=number(aux?.auxW);
  const ds=p.devices.filter(d=>d.columnId===c.id);
  const required=p.settings.smartPanel||p.settings.avr||ds.some(d=>d.upstream||d.comm||d.mn||d.motor);
  const remainder=w===null?null:Math.max(0,w-c.meterW);
  const flags=w===null?['Нет данных по дополнительному оборудованию']:w<c.meterW?['Задано меньше учтённого питания PM. Остальные потери не подтверждены']:[];
  if(required||w!==null)auxiliaries.push({id:'AUX-'+c.id,name:'Дополнительные потери без PM',panelId:c.id,section:c.section,
   group:'aux',kind:'other',w:remainder,source:'Проект · сумма по колонне без силовых аппаратов'+
    (c.meterW?' · из неё питание PM вынесено отдельно: '+c.meterW+' Вт':''),flags});
 }
 if(p.devices.length&&!panels.length)issue(issues,'Щит не скомпонован');
 if(panels.length&&p.devices.length&&!wires.length)issue(issues,'В модели не построены токоведущие пути');
 const rows=[...devices,...wires,...joints,...auxiliaries];
 const panelMap=new Map(panels.map(c=>[c.id,c]));
 if(rows.some(r=>!panelMap.has(r.panelId)))panels.push({id:null,n:null,section:null});
 const byPanel=panels.map(c=>({...c,...summary(rows.filter(r=>r.panelId===c.id)),deviceCount:devices.filter(d=>d.panelId===c.id).length}));
 const total=summary(rows);
 total.complete=total.complete&&!issues.length;
 return {settings,issues,blockedReason,devices,wires,joints,auxiliaries,meters,rows,panels:byPanel,total,
  sections:[...state.sections.values()].map(s=>({section:s.section,source:s.source?.id,loadPct:s.loadPct,amps:s.amps,
   demandA:s.demandA,limit:s.limit,coincident:s.coincident,...(isCategory(settings)?{sourceA:s.sourceA,transferA:s.transferA}:{})}))};
}
export function thermalModel(project){
 const peak=thermalScenario(project,'peak'),balanced=thermalScenario(project,'balanced');
 const mode=thermalSettings(project).mode;
 const result=mode==='peak'?peak:mode==='balanced'?balanced:thermalScenario(project,mode);
 result.comparison={peakW:peak.total.knownW,balancedW:balanced.total.knownW,
  peakComplete:peak.total.complete,balancedComplete:balanced.total.complete,
  manual:balanced.devices.filter(r=>r.role==='feeder'&&r.manualA!==null).length,
  limited:peak.sections.filter(s=>!s.coincident&&s.source).map(s=>s.section)};
 return result;
}
const csvCell=v=>{
 if(v==null)return '';
 if(typeof v==='number')return String(round(v)).replace('.',',');
 const s=String(v);
 return '"'+(/^[\s]*[=+\-@]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
};
export function thermalCsv(project){
 const m=thermalModel(project),t=m.settings;
 const csv=[['Вид','Секция','Колонна','Позиция','Артикул','In, А','Pном, Вт','R полюса, мОм','L, мм','S, мм²','R, мкОм','Стыков','L1, А','L2, А','L3, А','N, А','Учтённые потери, Вт','Не заполнено','T меди, °C','kAC','Загрузка, %']];
 const category=isCategory(t);
 const scenario=({peak:'Отходящие 100%',custom:'Заданные токи',balanced:'В пределах ввода',
  category2:'II категория · 50/50',reserve1:'Резерв · работает ввод 1',reserve2:'Резерв · работает ввод 2'})[t.mode];
 if(m.blockedReason){
  csv.push(['Нет расчёта',null,null,scenario+' · '+m.blockedReason,...Array(17).fill(null)]);
  return '\uFEFF'+csv.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
 }
 const kinds={device:'Аппарат',copper:'Проводник',joint:'Соединение',aux:'Доп. потери'};
 for(const r of m.rows)csv.push([r.kind==='meter'?'Измерительный прибор':kinds[r.group],r.section,m.panels.find(c=>c.id===r.panelId)?.n??null,r.name,r.ref,r.rated,r.ratedW,r.rMohm,r.lengthMm,r.areaMm2,r.rMicro,r.count,...(r.amps??[null,null,null,null]),r.w,r.w===null?1:null,t.temperature,t.kAC,category?(r.rated?r.currentA*100/r.rated:null):t.loadPct]);
 const total=(type,sec,panel,label,w,missing,load)=>[type,sec,panel,label,...Array(12).fill(null),w,missing,t.temperature,t.kAC,load];
 if(category)for(const s of m.sections)csv.push(['Нагрузка секции',s.section,null,
  scenario+' · предел '+s.limit+' А · свой ввод '+round(s.sourceA)+' А · переток '+round(s.transferA)+' А',
  ...Array(8).fill(null),...s.amps,null,null,t.temperature,t.kAC,s.loadPct]);
 for(const r of [...m.panels,m.total])csv.push(total(r===m.total?'Итого по щиту':'Итого по колонне',r.section,r.n,scenario,r.knownW,r.missing,category?null:t.loadPct));
 for(const key of ['peak','balanced'])csv.push(total('Расчётный режим',null,null,key==='peak'?'Отходящие 100%':'В пределах ввода',m.comparison[key+'W'],null,key==='peak'?100:t.requestedPct));
 return '\uFEFF'+csv.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
}

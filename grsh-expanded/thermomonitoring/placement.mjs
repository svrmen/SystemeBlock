// Bulk selection excludes optional points unless the user explicitly selects the HBB-VBB category.
export const places={
 before:'До автомата',after:'После автомата','hbb-joint':'Стыки колонн',
 'hbb-vbb':'Переходы ГШ–РШ',busduct:'Шинопровод',cable:'Кабельные выводы',ambient:'Воздух в колонне'
};
export const categories=p=>p.categories?.length?p.categories:[p.category,...(p.aliases||[])];
export const groupId=p=>String(p.groupId||p.id);
export const groupsOf=arr=>[...new Map(arr.map(p=>[groupId(p),p])).values()];
const lower=x=>String(x??'').trim().toLocaleLowerCase('ru');
const sameColumn=(p,c)=>!c||String(p.columnId)===c||p.sharedColumnIds?.some(k=>String(k)===c);
export function selectionScope(locations,{column='',device='',query=''}={}){
 const pool=locations.filter(p=>sameColumn(p,column)&&(!device||String(p.deviceId)===device));
 const q=lower(query),exact=q&&pool.some(p=>lower(p.deviceLabel)===q||lower(p.deviceId)===q);
 const matches=p=>exact?lower(p.deviceLabel)===q||lower(p.deviceId)===q:
   lower([p.label,p.id,p.columnLabel,p.deviceLabel,p.deviceId,...categories(p).map(c=>places[c]),
    p.category==='hbb-vbb'?'ГШ РШ горизонтальная вертикальная шина':'',
    p.category==='ambient'?'воздух отсек влажность':''].join(' ')).includes(q);
 const ids=q?new Set(pool.filter(matches).map(groupId)):null;
 const found=ids?pool.filter(p=>ids.has(groupId(p))):pool;
 return {real:found.filter(p=>!p.scenarioOnly),variants:found.filter(p=>p.scenarioOnly)};
}
// All category counters and actions share the same exact currently scoped physical IDs.
const pointKey=p=>String(p.physicalPointId||p.physicalId||p.physicalKey||p.id);
export function categoryRows(scope,kind){
 const real=scope.filter(p=>!p.scenarioOnly);
 const eligible=kind==='hbb-vbb'?scope.filter(p=>!p.scenarioOnly||p.variantKind==='adjacent-joint-tap'):real;
 const matches=eligible.filter(p=>categories(p).includes(kind));
 if(kind!=='cable')return matches;
 const terminalIds=new Set(real.filter(p=>categories(p).includes('before')||categories(p).includes('after')).map(pointKey));
 return matches.filter(p=>!terminalIds.has(pointKey(p)));
}
export function changeScope(selected,scope,action,value){
 const next=new Set(selected),real=scope.filter(p=>!p.scenarioOnly);
 const toggle=(p,on)=>on?next.add(String(p.id)):next.delete(String(p.id));
 if(action==='ends'){
  if(!['none','before','after','both'].includes(value))return next;
  for(const p of real){
   const cs=categories(p);
   if(cs.includes('before')||cs.includes('after'))toggle(p,value==='both'||cs.includes(value));
  }
 }else if(action==='category'){
  const rows=value==='hbb-vbb'?categoryRows(scope,value):real.filter(p=>categories(p).includes(value)),on=rows.some(p=>!selected.has(String(p.id)));
  rows.forEach(p=>toggle(p,on));
 }else if(action==='all'||action==='none')real.forEach(p=>toggle(p,action==='all'));
 return next;
}
export function selectionSummary(scope,selected){
 const active=scope.filter(p=>selected.has(String(p.id)));
 return {groups:groupsOf(scope).length,chosen:groupsOf(active).length,
  devices:new Set(scope.filter(p=>p.category==='before'||p.category==='after').map(p=>p.deviceId)).size,
  neutral:scope.filter(p=>p.phase==='N').length};
}
// Counts on the controls describe measurement sites, not sensors purchased.
// The cable end and a terminal on the breaker can denote the same physical site.
export const pointCount=rows=>new Set(rows.map(p=>String(p.physicalPointId||p.physicalId||p.physicalKey||p.id))).size;
export const sideName=p=>({upper:'сверху',lower:'снизу',left:'слева',right:'справа'}[p.side]||'');
export function endSelection(scope,selected){
 const available=scope.filter(p=>!p.scenarioOnly);
 const before=available.filter(p=>categories(p).includes('before'));
 const after=available.filter(p=>categories(p).includes('after'));
 const both=[...new Set([...before,...after])];
 const chosen=p=>selected.has(String(p.id));
 const all=rows=>rows.length>0&&rows.every(chosen);
 const mode=!both.some(chosen)?'none':
  all(before)&&all(after)?'both':
  all(before)&&!after.some(chosen)?'before':
  all(after)&&!before.some(chosen)?'after':'mixed';
 const devices=new Set(both.map(p=>p.deviceId)).size;
 const describe=rows=>{
  const sides=new Set(rows.map(sideName));
  return {count:pointCount(rows),side:devices===1&&sides.size===1?sideName(rows[0]):''};
 };
 return {mode,devices,none:{count:0},before:describe(before),after:describe(after),both:{count:pointCount(both)}};
}
// Only offer shortcuts where one key identifies one real group. More complex
// cases (including busway alternatives) keep their individual controls.
export function deviceEnds(rows){
 const device=rows[0]?.deviceId;
 if(!device||!rows.every(p=>p.deviceId===device&&p.columnId===rows[0].columnId))return [];
 const groups=groupsOf(rows.filter(p=>!p.scenarioOnly));
 return ['before','after'].flatMap(kind=>{
  const matches=groups.filter(p=>p.category===kind);
  return matches.length===1?matches:[];
 });
}
export function groupCaption(p){
 if(p.deviceLabel||p.deviceId){
  const side=sideName(p);
  return [p.deviceLabel||p.deviceId,places[p.category]||p.category,side].filter(Boolean).join(' · ');
 }
 return String(p.label||places[p.category]||p.id).split(' · ').filter(t=>t!==p.phase&&!/^полос[аы] \d+$/i.test(t)).join(' · ');
}
export function pointIssue(p){
 if(p.status==='unresolved')return 'missing';
 if(p.scenarioOnly&&p.variantKind!=='adjacent-joint-tap')return 'variant';
 if(p.mount?.strapReview==='collision-with-copper')return 'strap';
 if(p.category==='ambient')return 'air';
 if(!p.mount?.verifiedGeometry)return 'site';
 if(p.sensorRef==='SM01001'&&(p.mount.busWidthMm<25||p.mount.busThicknessMm<3))return 'size';
 return p.status==='verified'?'verified':'load';
}
export const issueNames={missing:'Не подобрано',variant:'Вариант',strap:'Проверить ленту',air:'Проверить отсек',site:'Условное место',size:'Проверить сечение',load:'Проверить ток',verified:'Проверено по данным'};
export function buildChecks(result,options={}){
 const groups=new Map(),items=[];
 const add=(code,title,detail,points=[],alert=false)=>items.push({code,title,detail,ids:[...new Set(points.map(groupId))],alert});
 for(const p of result.points){
  const kind=pointIssue(p);if(!groups.has(kind))groups.set(kind,[]);
  groups.get(kind).push(p);
 }
 const of=code=>groups.get(code)||[],r=result.summary,plan=result.cabinetPlan;
 if(plan?.status==='unresolved')add('capacity','Нужно разделить систему','Превышен предел 500 датчиков или 10 приёмников. Шкаф в бюджет не включён.',[],true);
 if(of('missing').length)add('missing','Без датчика · '+of('missing').length,'В спецификацию не вошли. Откройте места, чтобы увидеть причину.',of('missing'),true);
 if(of('strap').length)add('strap','Крепёжная лента · '+of('strap').length,'В модели лента пересекает медь. Уточните место крепления.',of('strap'),true);
 if(of('size').length)add('size','Сечение шины · '+of('size').length,'Сверьте размеры полосы и способ крепления с инструкцией.',of('size'),true);
 const variants=result.points.filter(p=>p.scenarioOnly);
 if(variants.length)add('variant','Дополнительные места · '+variants.length,'Явно выбранные места включены в расчёт; основной набор не изменён. Проверьте расположение.',variants,true);
 if(of('site').length)add('site','Условные места · '+of('site').length,'В модели нет подтверждённой площадки. Проверьте вывод, место под датчик и ленту.',of('site'));
 const passive=result.points.filter(p=>p.sensorRef==='SM01001'&&p.status!=='verified');
 if(passive.length)add('load','Ток проводника · '+passive.length,'Сверьте нагрузку каждой полосы'+(passive.some(p=>p.phase==='N')?', включая N,':'')+' и частоту. Без тока пассивный датчик не обеспечивает постоянный контроль.',passive);
 if(of('air').length)add('air','Датчики воздуха · '+of('air').length,'Уточните отсек и место для измерения температуры и влажности.',of('air'));
 if(r.receivers)add('radio','Радиосвязь и питание · '+r.receivers+' ПУ','Проверьте питание, антенны, перегородки и связь при закрытых дверях. Колонны приёмников указаны предварительно.');
 if(plan?.reference)add('cabinet','Шкаф ТМ','Согласуйте место, питание, программу и комплектность. Приёмники в колоннах учтены отдельно.');
 if(options.dryContact)add('contact','Сухой контакт','Согласуйте назначение и клеммы выхода с изготовителем шкафа.');
 if(options.integrateSmart)add('network','Связь с АСУ ТП','На схеме показана связь. Согласуйте интерфейс, адреса и карту сигналов.');
 return items;
}

// Only report the active board and actual calculated points. A missing sensor still
// counts as a requested measurement, never as a connected receiver channel.
export function sheetFacts(geometry,result,options={}){
 const points=result.points||[], count=rule=>points.filter(rule).length;
 const neutral=count(p=>p.phase==='N'),variants=count(p=>p.scenarioOnly);
 const missing=count(p=>p.status==='unresolved'||!p.sensorRef);
 const straps=count(p=>pointIssue(p)==='strap');
 const hasN=geometry.locations?.some(p=>p.phase==='N');
 const neutralLabel=hasN?(options.includeNeutral===false?'Контроль N отключен':'Контроль N включен ('+neutral+')'):'';
 const extra=count(p=>p.scenarioOnly&&p.variantKind==='adjacent-joint-tap'),busway=variants-extra;
 const variantLabel=[extra?'Дополнительные ГШ-РШ у стыков +'+extra+' т.':'',busway?'Вариант шинопровода +'+busway+' т. при кабельном вводе':''].filter(Boolean).join(' / ');
 const review=[missing?'Без датчика '+missing:'',straps?'Проверить крепление ленты '+straps+' шт.':'',result.cabinetPlan?.status==='unresolved'?'Шкаф ТМ не подобран':''].filter(Boolean).join(' / ');
 return {neutral,missing,straps,variants,neutralLabel,variantLabel,review};
}

import {calculate,normalizeSelection} from './solver.mjs';
import {places as keys,groupCaption as groupLabel,categories as cats,categoryRows,selectionScope,selectionSummary,pointCount,endSelection,deviceEnds,changeScope,pointIssue,issueNames,buildChecks,sheetFacts} from './placement.mjs';
import {reconcileThermalSelection} from './selection-reconcile.mjs';

const $=id=>document.getElementById(id);
const mk=(tag,cls='',txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n};
const str=v=>v==null?'':String(v);
const sideLabel=p=>({upper:'сверху',lower:'снизу',left:'слева',right:'справа'}[p.side]);
const defaultOpts=()=>({architecture:'auto',includeHmi:true,dryContact:false,integrateSmart:false,includeNeutral:true,enabled:true,separateCabinet:true});
const embedded=new URL(location.href).searchParams.get('embed')==='1'&&window.parent!==window&&location.origin!=='null';
let boardId='',revision=null,latestRevision=-Infinity,projectSnapshot=null,geometrySignature='',loadGeneration=0,rendererMount=null,loaded=false,stateHash='',exportSequence=0,activeExport=null;
const boardStates=new Map();
const post=(type,data={})=>{if(embedded)window.parent.postMessage({type,version:1,...data},location.origin)};
const endpoint=p=>new URL('../'+p,location.href);
const stateOptions=()=>({...opts,showSensors});
function sameIds(a,b){if(a.length!==b.length)return false;const aa=[...a].map(str).sort(),bb=[...b].map(str).sort();return aa.every((id,i)=>id===bb[i])}
const stateKey=()=>JSON.stringify([[...selected].map(str).sort(),stateOptions()]);
function cleanOpts(value={}){const o=defaultOpts();if(['auto','hmi','plc'].includes(value?.architecture))o.architecture=value.architecture;for(const k of ['includeHmi','dryContact','integrateSmart','includeNeutral','upperLevel','modbusTcp'])if(typeof value?.[k]==='boolean')o[k]=value[k];if(value?.existingHmiVerified===true&&['HMISGUSTM10A0','HMISGUIDM128T'].includes(value.existingHmiRef)){o.existingHmiVerified=true;o.existingHmiRef=value.existingHmiRef}return o}

let g,locations=[],byId=new Map(),byGroup=new Map(),selected=new Set(),result,opts=defaultOpts(),renderer,tab='placement',last='',openGroups=new Set(),visiblePoints=[],activeMode='iso',toastTimer=0,groupsIndex=new Map(),workspace='3d',diagramSvg='',structureModule,showSensors=true,frontModule,frontDxfModule,sheetSvg='',nativeDwgReady=false,dwgBusy=false,bundleBusy=false,planes={sheet:{fit:true,scale:null,left:0,top:0,pan:null},diagram:{fit:true,scale:null,left:0,top:0,pan:null}};
const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
const statuses={verified:['Проверено по данным','now'],provisional:['Предварительно','pending'],unresolved:['Не подобрано','bad']};
let checks=[],pointFilter='';
const matchCol=(p,c)=>!c||str(p.columnId)===c||Array.isArray(p.sharedColumnIds)&&p.sharedColumnIds.map(str).includes(c);
const phaseName=p=>p==='AIR'?'Среда':str(p);
const atColumn=p=>p.columnLabel||g.columns?.find(c=>str(c.id)===str(p.columnId))?.label||p.columnId||'Без колонны';
const label=p=>p.label||[p.deviceLabel||p.deviceId,keys[p.category]||p.category,phaseName(p.phase)].filter(Boolean).join(' · ');
const group=p=>[str(p.columnId),str(p.deviceId||p.groupId||p.category)].join('|');
const gid=p=>str(p.groupId||p.id);
const members=p=>byGroup.get(gid(p))||[p];
const physical=arr=>[...new Map(arr.map(p=>[str(p.physicalId||p.id),p])).values()];
const filters=()=>({column:$('column').value,device:$('device').value,query:$('find').value.trim()});
function phaseSummary(arr){const n=new Map();for(const p of physical(arr)){const v=phaseName(p.phase)||'—';n.set(v,(n.get(v)||0)+1)}return [...n].map(([v,count])=>v+(count>1?' ×'+count:'')).join(' / ')}
function toggleMembers(arr,on){for(const p of arr)for(const m of members(p)){const id=str(m.id);if(on)selected.add(id);else selected.delete(id)}}
const selectedAll=arr=>arr.length>0&&arr.every(m=>selected.has(str(m.id)));
const distinctReps=arr=>[...new Map(arr.map(p=>[gid(p),p])).values()];
const normalized=ids=>normalizeSelection(g,ids,opts);
const groupName=p=>{const c=g.columns?.findIndex(x=>str(x.id)===str(p.columnId));return [c>=0?'Кол. '+(c+1):atColumn(p),p.deviceLabel||p.deviceId||(p.category==='hbb-joint'?groupLabel(p):keys[p.category])].filter(Boolean).join(' · ')};
const escCSV=x=>{let s=str(x);if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
const setText=(id,text)=>{$(id).textContent=text};
function say(t){clearTimeout(toastTimer);setText('alert',t);toastTimer=setTimeout(()=>setText('alert',''),2600)}
const currentScope=()=>selectionScope(locations,filters());
const adjacentVariant=p=>p.variantKind==='adjacent-joint-tap';
function resetFilters(){
 $('column').value='';$('device').value='';$('find').value='';selectorData(false);
}
function bulk(action,value){
 const {real,variants}=currentScope();
 const scope=action==='category'?categoryRows([...real,...variants],value):real;
 const next=changeScope(selected,scope,action,value);
 const on=distinctReps(scope.filter(p=>next.has(str(p.id))&&(
  action==='ends'?['before','after'].includes(p.category):
  action==='category'?cats(p).includes(value):action==='all'
 )));
 const single=on.length===1?gid(on[0]):'';
 if(sameIds([...selected],[...next])){
  if(single){last=single;renderer?.highlight?.(last);updatePicked();drawPlacement()}
  return;
 }
 selected=next;last=single;recalc();renderer?.highlight?.(last);
}
function fillSelect(id,items,first,desired){const el=$(id),was=desired??el.value;const frag=document.createDocumentFragment();for(const [v,t] of [['',first],...items]){const opt=mk('option','',t);opt.value=v;frag.append(opt)}el.replaceChildren(frag);el.value=items.some(i=>i[0]===was)?was:''}
function selectorData(all=true){if(all){const columns=new Map((g.columns||[]).map(c=>[str(c.id),str(c.label||c.name||c.id)]));for(const p of locations)if(!columns.has(str(p.columnId)))columns.set(str(p.columnId),str(atColumn(p)));fillSelect('column',[...columns].filter(([k])=>k),'Весь щит');}
const scope=locations.filter(p=>matchCol(p,$('column').value));const devices=new Map(scope.filter(p=>p.deviceId).map(p=>[str(p.deviceId),str(p.deviceLabel||p.deviceId)]));fillSelect('device',[...devices],'Все аппараты')}
function saveState(source='user',force=false){
 if(!loaded||!boardId)return;
 const ids=[...selected],options=stateOptions(),key=stateKey();boardStates.set(boardId,{selectedIds:ids,options});
 if(force||key!==stateHash){stateHash=key;post('thermo:selection',{boardId,revision,source,selectedIds:ids,options,summary:result?.summary||{}})}
 setText('persist','Выбор привязан к активному щиту проекта');
}
function syncSensorMode(){const open=activeMode!=='closed',available=typeof renderer?.setSensorVisibility==='function';$('show-sensors').checked=showSensors;$('show-sensors').disabled=!open||!available;$('sensor-xray-note').hidden=!available||!open||!showSensors;renderer?.setSensorVisibility?.(open&&showSensors)}
function syncOpts(){
 $('include-neutral').checked=opts.includeNeutral;
 $('dry-contact').checked=opts.dryContact;$('integrate').checked=opts.integrateSmart;
}
function tabTo(to,redraw=true){tab=to;document.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===to;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});for(const name of ['placement','spec','points'])$('tab-'+name).hidden=name!==to;if(result&&redraw){if(to==='placement')drawPlacement();if(to==='spec')drawChecks();if(to==='points')drawTable();if(workspace==='sheet'&&to!=='placement')syncSheetScope()}}
const mainCategories=[
 ['before','До автоматов'],
 ['after','После автоматов'],
 ['hbb-joint','Стыки колонн'],
 ['hbb-vbb','Соединения главных и распределительных шин'],
 ['busduct','Подключения шинопровода'],
 ['cable','Кабельные выводы'],
 ['ambient','Температура воздуха в колоннах']
];
function categoryCheckbox(kind,caption,rows){
 const count=pointCount(rows.filter(p=>selected.has(str(p.id)))),total=pointCount(rows);
 const row=mk('label','location-choice'+(count?' has-selected':''));
 const box=mk('input');box.type='checkbox';box.dataset.category=kind;
 box.checked=total>0&&selectedAll(rows);box.indeterminate=count>0&&!box.checked;box.disabled=!total;
 box.setAttribute('aria-label',caption);
 const name=mk('span','choice-name',caption);
 const number=mk('span','choice-count',total?count+' / '+total:'Нет мест');
 const desc=caption+' · '+count+' из '+total+' точек в выбранной области';
 box.title=desc;row.title=desc;number.setAttribute('aria-label',count+' из '+total+' точек');
 row.append(box,name,number);
 return row;
}
function drawCats(scope,variants){
 const focus=document.activeElement?.dataset?.category;
 const frag=document.createDocumentFragment();
 for(const [kind,name] of mainCategories){
  const rows=categoryRows([...scope,...variants],kind);
  if(kind==='cable'&&!rows.length)continue;
  const row=categoryCheckbox(kind,name,rows);
  if(kind==='after'&&rows.some(p=>cats(p).includes('cable')))row.title+='; включает кабельные выводы автоматов.';
  if(kind==='cable')row.title+='; только отдельные места, не совпадающие с выводами автоматов.';
  frag.append(row);
 }
 const host=$('category-groups');host.replaceChildren(frag);
 const extra=variants.filter(adjacentVariant),optional=$('optional-groups'),checks=$('optional-checks');
 optional.hidden=!extra.length;checks.replaceChildren();
 if(extra.length){
  const row=categoryCheckbox('adjacent-joint-tap','Дополнительно рядом со стыками (ГШ–РШ)',extra);
  row.title+='; помимо основных стыков, не входит в «Выбрать всё».';
  checks.append(row);
 }
 if(focus)[...document.querySelectorAll('input[data-category]')].find(v=>v.dataset.category===focus)?.focus({preventScroll:true});
}
function renderVariantRows(rows,listId){
 const focusKey=document.activeElement?.dataset?.variant;
 const list=$(listId);list.replaceChildren();
 for(const p of distinctReps(rows)){
  const group=members(p),on=selectedAll(group),row=mk('label','location-choice');
  const box=mk('input');box.type='checkbox';box.dataset.variant=gid(p);box.checked=on;
  box.indeterminate=group.some(q=>selected.has(str(q.id)))&&!on;
  const title=adjacentVariant(p)?groupLabel(p):((p.deviceLabel||p.deviceId||groupLabel(p))+' · вариант шинопровода');
  box.setAttribute('aria-label',title);
  row.append(box,mk('span','choice-name',title),mk('span','choice-count',pointCount(group)+' т.'));
  list.append(row);
  if(focusKey===gid(p))box.focus({preventScroll:true});
 }
}
function drawVariants(rows){
 const other=rows.filter(p=>!adjacentVariant(p)),extra=rows.filter(adjacentVariant);
 const boxes=$('variants'),count=pointCount(other.filter(p=>selected.has(str(p.id))));
 boxes.hidden=!other.length;boxes.classList.toggle('has-selection',count>0);if(!other.length)boxes.open=false;
 setText('variant-heading','Другие варианты установки'+(count?' · выбрано '+count:''));
 renderVariantRows(other,'variant-list');
 const adjacent=$('adjacent-individual'),advanced=$('selection-advanced').open;
 adjacent.hidden=!advanced||!extra.length;
 renderVariantRows(advanced?extra:[],'adjacent-list');
}
function pointRow(p){
 const id=gid(p),arr=members(p),outer=mk('label','point-row'+(last===id?' focused':''));
 const box=mk('input');box.type='checkbox';box.dataset.groupId=id;box.checked=selectedAll(arr);
 const caption=p.deviceId?[keys[p.category],sideLabel(p)].filter(Boolean).join(' · '):groupLabel(p);
 const desc=mk('span','desc',caption);
 const cable=cats(p).includes('cable')&&p.category!=='cable';
 desc.append(mk('small','',phaseSummary(arr)+(cable?' · кабель':'')));
 const fitted=result.points.filter(q=>gid(q)===id&&q.sensorRef).length;
 const count=physical(arr).length;
 let note='';
 if(box.checked&&fitted<count)note='Без подбора · '+(count-fitted);
 else if(arr.some(v=>v.mount?.strapReview==='collision-with-copper'))note='Проверить крепление';
 else if(p.category!=='ambient'&&arr.some(v=>!v.mount?.verifiedGeometry))note='Условное место';
 if(note)desc.append(mk('small','issue-alert',note));
 outer.title=[p.reason,cats(p).includes('cable')?'Совпадает с кабельным выводом.':''].filter(Boolean).join(' ');
 const badge=mk('span','group-count',box.checked?fitted+' датч.':count+' т.');
 box.setAttribute('aria-label',groupLabel(p)+' · '+phaseSummary(arr));
 outer.append(box,desc,badge);
 const wrap=mk('div','point-action'),show=mk('button','quiet','На листе');
 show.type='button';show.dataset.showPlace=id;
 show.title='Показать место без изменения выбора';
 show.setAttribute('aria-label','Показать на листе · '+groupLabel(p));
 wrap.append(outer,show);return wrap;
}
function fillDetails(details,arr){let body=details.querySelector('.group-body');if(!body){body=mk('div','group-body');details.append(body)}if(body.childElementCount)return;const f=document.createDocumentFragment();distinctReps(arr).forEach(p=>f.append(pointRow(p)));body.append(f)}
function drawPlacement(changeFocus=false){
 const {real:scope,variants}=currentScope();
 const {column,device,query}=filters(),filtered=!!(column||device||query);
 const totals=selectionSummary(scope,selected);
 visiblePoints=scope;
 if(renderer)renderer.setVisibleIds?.(new Set([...selected,...scope.map(p=>str(p.id))]));
 const colIndex=g.columns?.findIndex(c=>str(c.id)===column)??-1;
 const col=column?(colIndex>=0?'Колонна '+(colIndex+1):$('column').selectedOptions[0].textContent):'';
 const dev=device?$('device').selectedOptions[0].textContent:'';
 const area=[col,dev,query?'Поиск':''].filter(Boolean).join(' · ')||'Весь щит';
 $('reset-filters').hidden=!filtered;
 setText('scope-name',area);
 const all=[...scope,...variants];
 setText('listed','Точек '+pointCount(all.filter(p=>selected.has(str(p.id))))+' / '+pointCount(all));
 $('listed').title='Выбранные и доступные физические точки, включая явные варианты';
 drawCats(scope,variants);drawVariants(variants);
 setText('all-visible',filtered?'Выбрать найденные':'Выбрать всё');
 setText('none-visible',filtered?'Снять найденные':'Снять всё');
 $('all-visible').disabled=!scope.length||totals.chosen===totals.groups;
 $('none-visible').disabled=!totals.chosen;
 if(!$('selection-advanced').open){$('pick-list').replaceChildren();groupsIndex=new Map();if(workspace==='sheet')syncSheetScope();return;}
 const affected=new Map();
 for(const p of scope){const k=group(p);if(!affected.has(k))affected.set(k,[]);affected.get(k).push(p)}
 groupsIndex=affected;const list=$('pick-list'),frag=document.createDocumentFragment();
 if(!visiblePoints.length)frag.append(mk('div','empty',variants.length?'Есть только дополнительные варианты.':'Нет подходящих мест. Проверьте поиск или сбросьте фильтры.'));
 const previous=list.contains(document.activeElement)?document.activeElement?.dataset:null;
 const expandMatches=query&&totals.groups<=12;
 for(const [k,arr] of affected){
  const outer=mk('div','place-entry'),d=mk('details','list-group'),sum=mk('summary');
  const reps=distinctReps(arr),quick=deviceEnds(arr);
  d.dataset.group=k;
  const title=groupName(arr[0]),picked=reps.filter(p=>selectedAll(members(p))).length;
  sum.append(mk('span','summary-label',title));
  sum.title=title+' · раскрыть места контроля';
  if(!quick.length||quick.length!==reps.length)sum.append(mk('span','num',picked+' / '+reps.length));
  d.append(sum);
  d.open=openGroups.has(k)||(!quick.length&&(affected.size===1||expandMatches));
  if(d.open)fillDetails(d,arr);
  d.addEventListener('toggle',()=>{
   if(!d.isConnected)return;
   if(d.open){openGroups.add(k);fillDetails(d,arr)}else openGroups.delete(k);
  });
  outer.append(d);
  if(quick.length||(!arr[0].deviceId&&reps.length===1)){
   // Compact per-device actions are additive, unlike the mutually exclusive
   // pattern for the complete filter above. A click changes only this side.
   const actions=mk('div','quick-ends');
   for(const p of quick.length?quick:reps){
    const membersHere=members(p),on=selectedAll(membersHere),id=gid(p);
    const button=mk('button','quick-end'+(last===id?' current':''));
    button.type='button';button.dataset.quick=id;
    button.setAttribute('aria-pressed',String(on));
    button.setAttribute('aria-label',title+' · '+keys[p.category]+' · '+[sideLabel(p),pointCount(membersHere)+' т.'].filter(Boolean).join(' · '));
    button.title=(on?'Снять':'Выбрать')+' · '+groupLabel(p)+' · '+phaseSummary(membersHere);
    const arrow=mk('span','side-arrow',({upper:'↑',lower:'↓',left:'←',right:'→'}[p.side]||''));
    arrow.setAttribute('aria-hidden','true');
    const caption=quick.length?(p.category==='before'?'До':'После'):(on?'Выбрано':'Выбрать');
    const detail=[sideLabel(p),pointCount(membersHere)+' т.'].filter(Boolean).join(' · ');
    button.append(arrow,mk('span','quick-text',caption),mk('small','quick-detail',detail));
    actions.append(button);
   }
   outer.classList.add('has-quick');outer.append(actions);
  }
  frag.append(outer);
 }
 list.replaceChildren(frag);
 if(changeFocus||previous){
  const key=changeFocus?'groupId':previous?.quick?'quick':previous?.showPlace?'showPlace':'groupId';
  const id=changeFocus?last:previous?.[key];
  const f=id&&[...list.querySelectorAll('input,button')].find(x=>x.dataset[key]===id);
  if(f){
   if(changeFocus){
    const page=$('tab-placement'),rect=f.closest('label').getBoundingClientRect(),box=page.getBoundingClientRect();
    if(rect.top<box.top||rect.bottom>box.bottom)page.scrollTop+=rect.top-box.top-(page.clientHeight-rect.height)/2;
   }else f.focus({preventScroll:true});
  }
 }
 if(workspace==='sheet')syncSheetScope();
}
function table(headers){const t=mk('table'),h=mk('thead'),r=mk('tr');headers.forEach((v,i)=>r.append(mk('th',v==='Кол.'?'qty':'',v)));h.append(r);t.append(h);const b=mk('tbody');t.append(b);return [t,b]}
function jumpCheck(code){
 pointFilter=code;tabTo('points');$('tab-points').scrollTop=0;
}
function drawBom(){
 const wrap=$('bom');wrap.replaceChildren();
 const facts=sheetFacts(g,result,opts);
 setText('bom-board',[g.title||'Активный щит','Предварительный подбор',facts.neutralLabel].filter(Boolean).join(' · '));
 const warnings=[!result.points.length&&result.cabinetPlan?.reference?'Точки не выбраны. Учтён только шкаф ТМ.':'',facts.variantLabel,facts.review].filter(Boolean);
 $('bom-review').hidden=!warnings.length;setText('bom-review',warnings.join(' · '));
 const r=result.summary;
 if(!result.bom.length)wrap.append(mk('p','empty','Нет подобранных позиций. Откройте список проверок.'));
 else{
  const [t,b]=table(['№','Артикул','Наименование','Кол.']);
  t.className='tm-equipment';
  result.bom.forEach((item,i)=>{
   const row=mk('tr'),name=mk('td','',item.name);
   name.title=item.note||'';
   row.append(mk('td','item-no',i+1),mk('td','ref',item.ref),name,mk('td','qty',item.qty));b.append(row);
  });
  const scroller=mk('div','tm-equipment-wrap');scroller.append(t);wrap.append(scroller);
  if(result.bom.some(p=>p.kind==='cabinet'))wrap.append(mk('p','tm-kit-note','ПЛК и панель оператора входят в комплект шкафа ТМ. Приёмники учтены отдельно.'));
 }
 if(r.receivers){
  const block=mk('details','list-group');
  block.append(mk('summary','','Приёмники по колоннам · '+r.receivers));
  const [t,b]=table(['Приёмник','Колонна','Точек']);
  for(const rx of result.receivers){
   const tr=mk('tr'),idx=g.columns.findIndex(c=>c.id===rx.columnId);
   tr.append(mk('td','ref',rx.id),mk('td','',idx<0?'—':idx+1),mk('td','qty',rx.pointIds.length+' / 96'));b.append(tr);
  }
  block.append(t);wrap.append(block);
 }
 $('csv-bom').disabled=!result.bom.length;
}
function drawChecks(){
 const wh=$('warnings');wh.replaceChildren();
 $('review').hidden=!checks.length;setText('review-heading','Что проверить · '+checks.length);
 for(const check of checks){
  const row=mk('div','review-item'+(check.alert?' urgent':''));
  row.append(mk('strong','',check.title),mk('p','',check.detail));
  if(check.ids.length){
   const link=mk('button','quiet','Показать места · '+check.ids.length+' гр.');
   link.type='button';link.onclick=()=>jumpCheck(check.code);row.append(link);
  }
  wh.append(row);
 }
}
function drawTable(){
 const host=$('points-table');host.replaceChildren();
 $('csv-points').disabled=!result.points.length;
 $('csv-points').title='Все выбранные точки щита';
 const check=checks.find(c=>c.code===pointFilter);
 if(!check)pointFilter='';
 $('point-filter').hidden=!check;
 setText('point-filter-label',check?.title||'');
 if(!result.points.length){host.append(mk('div','empty','Выберите места на модели, на листе или в списке.'));return}
 const rows=new Map(),ids=check?new Set(check.ids):null;
 for(const p of result.points){
  const id=gid(p);if(ids&&!ids.has(id))continue;
  if(!rows.has(id))rows.set(id,[]);
  rows.get(id).push(p);
 }
 const order=new Map(g.columns.map((c,i)=>[c.id,i]));
 const ordered=[...rows.entries()].sort(([,a],[,b])=>order.get(a[0].columnId)-order.get(b[0].columnId)||groupLabel(a[0]).localeCompare(groupLabel(b[0]),'ru',{numeric:true}));
 for(const [id,arr] of ordered){
  const block=mk('details','list-group'),sum=mk('summary'),p=arr[0];
  const title=(p.deviceId?'Кол. '+(1+order.get(p.columnId))+' · ':'')+groupLabel(p);
  sum.append(mk('span','summary-label',title),mk('span','num',arr.length+' т.'));
  block.append(sum);host.append(block);
  const fill=()=>{
   if(block.children.length>1)return;
   const links=mk('div','point-links');
   const sheet=mk('button','quiet','На листе'),spatial=mk('button','quiet','В 3D');
   sheet.type=spatial.type='button';
   sheet.onclick=()=>{last=id;showLastOnSheet()};
   spatial.onclick=()=>{last=id;focusGroup3d()};
   spatial.disabled=!renderer?.focus;
   links.append(sheet,spatial);
   const [t,b]=table(['Точка','Датчик','ПУ / слот']);
   const notes=new Set();
   for(const v of arr){
    const tr=mk('tr'),cell=mk('td'),issue=pointIssue(v);
    const status=mk('small','tag '+(issue==='missing'?'bad':issue==='verified'?'now':'pending'),issueNames[issue]);
    cell.append(mk('div','ref',v.sensorRef||'—'),status);
    if(v.selectionNote)cell.title=v.selectionNote;
    const phase=phaseName(v.phase)+(v.parallelCount>1?' / '+v.parallelIndex:'');
    tr.append(mk('td','',phase),cell,mk('td','',v.receiverId?v.receiverId+' / '+v.slot:'—'));b.append(tr);
    if(issue==='missing'||issue==='strap'||issue==='variant')notes.add(v.selectionNote);
   }
   block.append(links,t);
   for(const note of notes)if(note)block.append(mk('div','point-reason',note));
  };
  block.ontoggle=()=>{if(block.open)fill()};
  if(rows.size===1){block.open=true;fill()}
 }
}
function updateSummary(){
 const s=result.summary,plan=result.cabinetPlan;
 checks=buildChecks(result,opts);
 const critical=checks.filter(c=>c.alert),variants=result.points.filter(p=>p.scenarioOnly).length;
 const summary=plan?.status==='unresolved'?'Шкаф ТМ не подобран':
  s.unresolved?'Без подбора · '+s.unresolved+' из '+s.selected:
  !s.selected?'В расчёте только шкаф ТМ. Выберите места контроля.':
  variants?'Дополнительные места · '+variants+' т.':'Предварительная спецификация';
 setText('budget-status',summary);
 $('check-link').hidden=!checks.length;
 $('check-link').parentElement.classList.toggle('attention',critical.length>0);
 const strap=result.points.filter(p=>pointIssue(p)==='strap').length;
 setText('check-link',strap&&!s.unresolved?'Проверить крепление · '+strap:'Что проверить · '+checks.length);
 setText('numCabinet',plan?.status==='unresolved'?'—':plan?.bom?.length||0);
 const n=result.points.filter(p=>p.phase==='N').length;
 const neutral=g.locations.some(p=>p.phase==='N');
 setText('neutral-count',!neutral?'Нет точек N':opts.includeNeutral?'Выбрано N · '+n:'N исключена');
 $('include-neutral').disabled=!neutral;
 $('include-neutral').checked=opts.includeNeutral;
}
function renderDiagram(){const host=$('diagram-scroll');if(workspace!=='diagram'||!result)return;if(!structureModule){host.replaceChildren(mk('div','empty','Подготовка структурной схемы…'));return}try{const markup=structureModule.structureSvg(g,result,opts);const doc=new DOMParser().parseFromString(markup,'image/svg+xml');const el=doc.documentElement;if(el.localName!=='svg'||doc.querySelector('parsererror,script,foreignObject'))throw Error('Некорректный SVG');for(const n of el.querySelectorAll('*'))for(const a of n.attributes){if(/^on/i.test(a.name)||((a.localName==='href')&&!a.value.startsWith('#')))throw Error('Недопустимый атрибут SVG')}diagramSvg=markup;rememberPlane('diagram');host.replaceChildren(document.importNode(el,true));applyPlaneZoom('diagram');restorePlane('diagram');$('save-diagram').disabled=false;setText('diagram-note','Групп '+distinctReps(locations.filter(p=>selected.has(str(p.id)))).length+' · Точек '+result.summary.selected+' · Приёмников '+result.summary.receivers)}catch(e){console.error(e);diagramSvg='';$('save-diagram').disabled=true;host.replaceChildren(mk('div','notice','Не удалось построить структурную схему. Подбор и спецификация доступны.'))}}
function planeFitScale(host,svg){const vb=svg.viewBox.baseVal;return Math.max(.02,Math.min((host.clientWidth-12)/(vb.width||1),(host.clientHeight-12)/(vb.height||1)))}
function rememberPlane(name){const host=$(name+'-scroll'),p=planes[name];if(p&&host.querySelector('svg')&&host.clientWidth>0){p.left=host.scrollLeft;p.top=host.scrollTop}}
function restorePlane(name){const host=$(name+'-scroll'),p=planes[name];host.scrollLeft=p.left;host.scrollTop=p.top}
function applyPlaneZoom(name){const host=$(name+'-scroll'),p=planes[name],svg=host.querySelector('svg');host.classList.toggle('fit-diagram',p.fit);host.classList.toggle('sheet-manual',!p.fit&&p.scale!=null);$(name+'-fit').setAttribute('aria-pressed',String(p.fit));setText(name+'-fit',p.fit?'Исходный размер':'Вписать');$(name+'-zoom-in').disabled=!svg;$(name+'-zoom-out').disabled=!svg;if(!svg)return;const vb=svg.viewBox.baseVal;if(!p.fit&&p.scale!=null){p.padX??=host.clientWidth+32;p.padY??=host.clientHeight+32;host.style.setProperty('--pad-x',p.padX+'px');host.style.setProperty('--pad-y',p.padY+'px');host.style.setProperty('--extent-w',(vb.width*p.scale+2*p.padX+12)+'px');host.style.setProperty('--extent-h',(vb.height*p.scale+2*p.padY+12)+'px');svg.style.width=Math.max(1,vb.width*p.scale)+'px';svg.style.height=Math.max(1,vb.height*p.scale)+'px';setText(name+'-scale-label',Math.round(p.scale/planeFitScale(host,svg)*100)+'%')}else{svg.style.removeProperty('width');svg.style.removeProperty('height');setText(name+'-scale-label',p.fit?'Вписано':'Исходный')}}
function zoomPlane(name,factor,point){const host=$(name+'-scroll'),p=planes[name],svg=host.querySelector('svg');if(!svg)return;const vb=svg.viewBox.baseVal,fit=planeFitScale(host,svg);if(!vb.width||!vb.height)return;const hr=host.getBoundingClientRect(),sr=svg.getBoundingClientRect(),old=p.fit?Math.min(sr.width/vb.width,sr.height/vb.height):p.scale??(sr.width/vb.width);if(!Number.isFinite(old)||old<=0)return;const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const ax=point?.x??hr.left+host.clientWidth/2,ay=point?.y??hr.top+host.clientHeight/2;const ox=sr.left+(sr.width-vb.width*old)/2,oy=sr.top+(sr.height-vb.height*old)/2;const cx=clamp((ax-ox)/old,0,vb.width),cy=clamp((ay-oy)/old,0,vb.height);p.fit=false;p.scale=clamp(old*factor,fit*.25,Math.max(fit*12,12));applyPlaneZoom(name);const nr=svg.getBoundingClientRect();host.scrollLeft+=nr.left+cx*p.scale-ax;host.scrollTop+=nr.top+cy*p.scale-ay;rememberPlane(name)}
function bindPlaneControls(name){const host=$(name+'-scroll'),p=planes[name];$(name+'-fit').onclick=()=>{p.fit=!p.fit;p.scale=null;p.padX=null;p.padY=null;p.left=0;p.top=0;applyPlaneZoom(name);restorePlane(name)};$(name+'-zoom-in').onclick=()=>zoomPlane(name,1.25);$(name+'-zoom-out').onclick=()=>zoomPlane(name,.8);host.addEventListener('wheel',e=>{if(workspace!==name||!host.querySelector('svg')||!e.deltaY)return;e.preventDefault();const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?host.clientHeight:1),f=Math.max(.6,Math.min(1.7,Math.exp(-dy*.0022)));zoomPlane(name,f,{x:e.clientX,y:e.clientY})},{passive:false});host.addEventListener('keydown',e=>{if(name==='sheet'&&(e.key==='Enter'||e.key===' ')){const hit=e.target.closest?.('[data-role="front-hit-target"]');if(hit){e.preventDefault();clicked(hit.getAttribute('data-group-id'),true);return}}if(!e.ctrlKey&&(e.key==='+'||e.key==='='||e.key==='-')){e.preventDefault();zoomPlane(name,e.key==='-'?.8:1.25)}});host.addEventListener('pointerdown',e=>{if(e.button!==1)return;e.preventDefault();p.pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:host.scrollLeft,top:host.scrollTop};host.setPointerCapture(e.pointerId);host.classList.add('drag-pan')});const stop=e=>{if(p.pan&&(e.type==='blur'||p.pan.id===e.pointerId)){p.pan=null;host.classList.remove('drag-pan')}};window.addEventListener('pointermove',e=>{if(p.pan?.id!==e.pointerId)return;if(!(e.buttons&4)){stop(e);return}host.scrollLeft=p.pan.left+p.pan.x-e.clientX;host.scrollTop=p.pan.top+p.pan.y-e.clientY;rememberPlane(name)});window.addEventListener('pointerup',stop);window.addEventListener('pointercancel',stop);window.addEventListener('blur',stop);host.addEventListener('lostpointercapture',e=>{if(!(e.buttons&4))stop(e)});host.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()});if(name==='sheet')host.addEventListener('click',e=>{if(e.button!==0)return;const hit=e.target.closest?.('[data-role="front-hit-target"]');if(hit&&byGroup.has(hit.getAttribute('data-group-id'))){e.preventDefault();clicked(hit.getAttribute('data-group-id'),true)}});applyPlaneZoom(name)}
function syncSheetScope(){
 const host=$('sheet-scroll');
 const {column,device,query}=filters();
 const focused=tab==='placement'&&!!(column||device||query);
 const inScope=focused?new Set(visiblePoints.map(gid)):null;
 for(const hit of host.querySelectorAll('[data-role="front-hit-target"]')){
  const id=hit.dataset.groupId;
  hit.classList.toggle('outside-scope',focused&&!inScope.has(id));
  hit.classList.toggle('current-place',id===last);
 }
}
function previewPlace(id){
 if(workspace!=='sheet')return;
 const host=$('sheet-scroll');
 for(const hit of host.querySelectorAll('.preview-place'))hit.classList.remove('preview-place');
 if(id)for(const hit of host.querySelectorAll('[data-role="front-hit-target"]')){
  if(hit.dataset.groupId===id)hit.classList.add('preview-place');
 }
 setSheetGroupHint(id||last);
}
function setSheetGroupHint(id=last){
 const p=byGroup.get(id)?.[0],arr=p?members(p):[],hint=$('sheet-group-hint'),button=$('sheet-show-3d');
 const text=p?[groupLabel(p),phaseSummary(arr),physical(arr).length+' т.',selectedAll(arr)?'Выбрано':'Доступно'].join(' · '):'Нажмите на кружок, чтобы выбрать место.';
 if(hint){hint.textContent=text;hint.title=text}
 if(button)button.disabled=!renderer?.focus||!byGroup.has(last);
 const reverse=$('show-point-on-sheet');if(reverse)reverse.disabled=!byGroup.has(last);
}
function revealWorkspace(){
 if(matchMedia('(max-width: 720px)').matches)document.querySelector('.scene-card')?.scrollIntoView({block:'start'});
}
async function showLastOnSheet(){
 const id=last;if(!byGroup.has(id))return;
 if(workspace!=='sheet'||!$('sheet-scroll').querySelector('svg'))await switchWorkspace('sheet');
 if(workspace!=='sheet'||last!==id)return;
 syncSheetScope();
 const host=$('sheet-scroll'),target=[...host.querySelectorAll('[data-role="front-hit-target"]')].find(t=>t.dataset.groupId===id);
 if(!target){say('Место отсутствует на этом листе');return}
 revealWorkspace();
 const svg=target.ownerSVGElement,viewbox=svg.viewBox.baseVal,box=svg.getBoundingClientRect();
 const scale=Math.min(box.width/viewbox.width,box.height/viewbox.height);
 // At a jump, bring the CAD captions to reading size and preserve a closer manual zoom.
 if(scale>0&&scale<5.2){const r=target.getBoundingClientRect();zoomPlane('sheet',5.2/scale,{x:r.left+r.width/2,y:r.top+r.height/2})}
 const r=target.getBoundingClientRect(),hr=host.getBoundingClientRect();
 host.scrollLeft+=r.left+r.width/2-(hr.left+host.clientWidth/2);host.scrollTop+=r.top+r.height/2-(hr.top+host.clientHeight/2);rememberPlane('sheet');
 host.querySelector('[data-sheet-reveal]')?.removeAttribute('data-sheet-reveal');
 host.dataset.input='keyboard';target.focus({preventScroll:true});target.setAttribute('data-sheet-reveal','true');
 setSheetGroupHint(id);
}
function bindSheetControls(){
 const sheet=$('sheet-scroll'), hints=$('sheet-show-available'), hintKey='thermal.sheet.availableHints.v1';
 try{const value=localStorage.getItem(hintKey);if(value!==null)hints.checked=value==='1'}catch{}
 const updateHints=()=>sheet.classList.toggle('hide-available-hints',!hints.checked);
 hints.onchange=()=>{updateHints();try{localStorage.setItem(hintKey,hints.checked?'1':'0')}catch{}};
 updateHints();
 $('sheet-show-3d').onclick=focusGroup3d;
 $('show-point-on-sheet').onclick=showLastOnSheet;
 const hovered=e=>e.target.closest?.('[data-role="front-hit-target"]');
 sheet.addEventListener('pointerover',e=>{const hit=hovered(e);if(hit)setSheetGroupHint(hit.dataset.groupId)});
 sheet.addEventListener('pointerout',e=>{const hit=hovered(e);if(hit&&!hit.contains(e.relatedTarget))setSheetGroupHint()});
 sheet.addEventListener('focusin',e=>{const hit=hovered(e);if(hit)setSheetGroupHint(hit.dataset.groupId)});
 sheet.addEventListener('focusout',e=>{const hit=hovered(e);if(hit&&!hit.contains(e.relatedTarget))setSheetGroupHint()});
 setSheetGroupHint();
 // Pointer activation must never draw the keyboard's focus affordance after SVG replacement.
 sheet.addEventListener('pointerdown',()=>sheet.dataset.input='pointer',true);
 document.addEventListener('keydown',e=>{if(e.key==='Tab'||((e.key==='Enter'||e.key===' ')&&sheet.contains(e.target)))sheet.dataset.input='keyboard'},true);
 for(const name of ['sheet','diagram'])bindPlaneControls(name);window.addEventListener('resize',()=>{if(planes[workspace]){applyPlaneZoom(workspace);restorePlane(workspace)}})}
function renderSheet(){if(workspace!=='sheet'||!result)return;const host=$('sheet-scroll');if(!frontModule){host.replaceChildren(mk('div','empty','Подготовка листа термомониторинга…'));return}try{const cleanMarkup=frontModule.frontSheetSvg(g,result,{...opts,interactive:false});const markup=frontModule.frontSheetSvg(g,result,{...opts,interactive:true});const previousFocus=document.activeElement?.closest?.('[data-role="front-hit-target"]')?.getAttribute('data-group-id');const doc=new DOMParser().parseFromString(markup,'image/svg+xml');const el=doc.documentElement;if(el.localName!=='svg'||doc.querySelector('parsererror,script,foreignObject'))throw Error('Некорректный SVG');for(const n of [el,...el.querySelectorAll('*')])for(const a of n.attributes){if(/^on/i.test(a.name)||(a.localName==='href'&&!a.value.startsWith('#')))throw Error('Недопустимый атрибут SVG')}sheetSvg=cleanMarkup;rememberPlane('sheet');host.replaceChildren(document.importNode(el,true));for(const hit of host.querySelectorAll('svg [data-role="front-hit-target"]')){const id=hit.getAttribute('data-group-id'),p=byGroup.get(id)?.[0];if(!p)continue;const on=selectedAll(members(p));hit.setAttribute('role','button');hit.setAttribute('tabindex','0');hit.setAttribute('aria-pressed',String(on));hit.setAttribute('aria-label',groupLabel(p)+' · '+phaseSummary(members(p))+' · '+(on?'Снять группу':'Выбрать группу'));{const old=hit.querySelector('title'),tip=old||document.createElementNS('http://www.w3.org/2000/svg','title');tip.textContent=groupLabel(p)+' · '+phaseSummary(members(p))+' · '+(on?'Выбрано':'Доступно');if(!old)hit.prepend(tip)}}syncSheetScope();applyPlaneZoom('sheet');restorePlane('sheet');if(previousFocus){const target=[...host.querySelectorAll('[data-role="front-hit-target"]')].find(e=>e.getAttribute('data-group-id')===previousFocus);target?.focus({preventScroll:true})}$('save-sheet-svg').disabled=false;$('save-sheet-dxf').disabled=!frontDxfModule;$('save-sheet-dwg').disabled=!nativeDwgReady||dwgBusy||bundleBusy;setText('sheet-note','Лист · '+result.summary.selected+' точек · '+result.summary.sensors+' датчиков');setSheetGroupHint()}catch(e){console.error(e);sheetSvg='';$('save-sheet-svg').disabled=true;$('save-sheet-dxf').disabled=true;$('save-sheet-dwg').disabled=true;host.replaceChildren(mk('div','notice','Не удалось построить лист. 3D-вид и спецификация доступны.'))}}
async function switchWorkspace(to){if(planes[workspace])rememberPlane(workspace);workspace=to;const diag=to==='diagram',sheet=to==='sheet';$('bom-host').hidden=to!=='bom';if(to==='bom'&&result)drawBom();$('view-3d').hidden=to!=='3d';$('scene-footer').hidden=to!=='3d';$('diagram-host').hidden=!diag;$('sheet-host').hidden=!sheet;if(!diag)$('diagram-scroll').replaceChildren();if(!sheet)$('sheet-scroll').replaceChildren();for(const [id,active] of [['workspace-3d',to==='3d'],['workspace-diagram',diag],['workspace-sheet',sheet],['workspace-bom',to==='bom']]){$(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',String(active))}if(diag){$('save-diagram').disabled=true;renderDiagram();try{structureModule??=await import('./structure.mjs');renderDiagram()}catch(e){console.error(e);$('diagram-scroll').replaceChildren(mk('div','notice','Файл построения схемы недоступен.'))}}if(sheet){checkNativeDwg();$('save-sheet-svg').disabled=true;$('save-sheet-dxf').disabled=true;$('save-sheet-dwg').disabled=true;renderSheet();try{frontModule??=await import('./front-sheet.mjs');renderSheet()}catch(e){console.error(e);$('sheet-scroll').replaceChildren(mk('div','notice','Файл построения листа недоступен.'));return}try{frontDxfModule??=await import('./front-dxf.mjs');if(sheetSvg)$('save-sheet-dxf').disabled=typeof frontDxfModule.frontSheetDxf!=='function'}catch(e){console.error(e);$('save-sheet-dxf').disabled=true}}}
function updatePicked(){
 const candidate=byGroup.get(last)?.[0];if(candidate){const arr=members(candidate),own=result.points.filter(p=>gid(p)===last||arr.some(a=>str(a.id)===str(p.id)||p.aliasIds?.map(str).includes(str(a.id))));const fitted=own.filter(p=>p.sensorRef).length;setText('picked',[groupLabel(candidate),phaseSummary(arr),selectedAll(arr)?(fitted+' датч. из '+physical(arr).length+' точек'):'Снято'].join(' · '))}else setText('picked','Наведите на датчик, чтобы увидеть артикул. Нажмите, чтобы изменить выбор.');$('zoom-point').disabled=!candidate||!renderer?.focus;setSheetGroupHint();$('picked').title=$('picked').textContent;
}
function recalc({persist=true,jump=false}={}){selected=normalized(selected);result=calculate(g,selected,opts);const s=result.summary;const cabinets=result.cabinetPlan?.cabinets||[];$('open-cabinet-a03').hidden=!(result.cabinetPlan?.enabled&&result.cabinetPlan.reference==='LVBOX-C-STM10-B0');setText('dims',[g.width,g.height,g.depth].map(v=>fmt.format(v)).join(' × ')+' мм'+(cabinets.length?' · шкаф ТМ (В×Ш×Г) '+cabinets.map(c=>[c.height,c.width,c.depth].join(' × ')).join(', ')+' мм':''));for(const [id,k] of [['numPoints','selected'],['numSensors','sensors'],['numReceivers','receivers']])setText(id,s[k]??0);updateSummary();updatePicked();$('focus-thermal-cabinet').disabled=!renderer?.focusCabinet||!cabinets.length;if(renderer)try{renderer.update(selected,result.points,result.receivers,result.cabinetPlan,opts);$('canvas-host').dataset.thermoCabinets=rendererMount?.dataset.thermoCabinets||'0'}catch(e){setText('canvas-status','Не удалось обновить 3D-вид. Расчёт доступен справа.');$('canvas-status').hidden=false;console.error(e)}if(tab==='placement')drawPlacement(jump);if(tab==='spec')drawChecks();if(workspace==='bom')drawBom();if(tab==='points')drawTable();if(workspace==='diagram')renderDiagram();if(workspace==='sheet')renderSheet();if(persist)saveState()}
async function focusGroup3d(){
 if(!byGroup.has(last)||!renderer?.focus)return;
 await switchWorkspace('3d');
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!byGroup.has(last)||!renderer?.focus)return;
  revealWorkspace();updatePicked();$('zoom-point').click();
 }));
}
function clicked(id,fromScene=false,explicit=false){
 id=str(id);const p=byGroup.get(id)?.[0]||byId.get(id);if(!p)return;
 last=gid(p);
 if(p.scenarioOnly&&!explicit){
  if(!currentScope().variants.some(q=>gid(q)===last))resetFilters();
  if(adjacentVariant(p)){ $('selection-advanced').open=true;tabTo('placement');$('adjacent-individual').scrollIntoView({block:'nearest'}); }
  else{ tabTo('placement');$('variants').open=true;$('variants').scrollIntoView({block:'nearest'}); }
  say('Дополнительное место изменяется только явным выбором в отдельном списке.');return;
 }
 toggleMembers([p],!selectedAll(members(p)));
 if(fromScene){
  if(!currentScope().real.some(q=>gid(q)===last)){
   $('column').value=str(p.columnId);$('device').value='';$('find').value='';selectorData(false);
  }
  openGroups.add(group(p));tabTo('placement',false);
 }
 recalc({jump:fromScene});renderer?.highlight?.(last);
}
const safeFile=name=>str(name).replace(/[\\/:*?"<>|\x00-\x1f]+/g,'_').trim().slice(0,100)||'НКУ';
function download(name,content,type){
 // In the same-origin embedded view the browser handles downloads at the
 // configurator window. Use that window for both the blob URL and its link.
 const doc=window.frameElement?.ownerDocument||document;
 const host=doc.defaultView||window;
 const url=host.URL.createObjectURL(new host.Blob([content],{type}));
 const link=doc.createElement('a');link.href=url;link.download=name;
 try{doc.body.append(link);link.click()}
 finally{link.remove();host.setTimeout(()=>host.URL.revokeObjectURL(url),15000)}
}
function csv(name,rows){download(name,'\uFEFF'+rows.map(arr=>arr.map(escCSV).join(';')).join('\r\n')+'\r\n','text/csv;charset=utf-8')}
function checkNativeDwg(){nativeDwgReady=false;$('save-sheet-dwg').hidden=true;$('save-sheet-dwg').disabled=true}
function exportStatus(text){const n=$('export-status');n.hidden=!text;n.textContent=text;n.title=text}
function startExport(kind){
 if(!embedded||!loaded||!projectSnapshot||activeExport||!['dwg','full'].includes(kind))return;
 const requestId='thermo-'+Date.now().toString(36)+'-'+(++exportSequence),selection=[...selected],options=structuredClone(stateOptions());
 activeExport={requestId,kind,boardId,revision};dwgBusy=kind==='dwg';bundleBusy=kind==='full';
 $('save').disabled=true;$('save-bundle').disabled=true;$('save').setAttribute('aria-busy','true');
 setText('save-label',kind==='dwg'?'Создание DWG…':'Скачать DWG');
 exportStatus(kind==='dwg'?'Подготовка единого DWG…':'Подготовка полного комплекта…');
 // Reuse the parent configurator's ordinary survey export, global CAD lock and saved snapshot.
 // The parent validates the actual board and builds the DWG; never create a second standalone DWG.
 post('thermo:export',{requestId,kind,boardId,revision,selectedIds:selection,options});
}
function onExportStatus(m){
 if(!activeExport||m.requestId!==activeExport.requestId)return;
 const message=str(m.message);
 if(m.status==='progress'){exportStatus(message||'Формируется комплект…');return}
 if(!['done','partial','error'].includes(m.status))return;
 activeExport=null;dwgBusy=bundleBusy=false;
 $('save').disabled=!loaded;$('save-bundle').disabled=!loaded;$('save').setAttribute('aria-busy','false');setText('save-label','Скачать DWG');
 exportStatus(message||(m.status==='error'?'Не удалось сформировать DWG.':'Выгрузка завершена.'));say(message||(m.status==='error'?'Выгрузка недоступна':'Выгрузка завершена'));
}
function bind(){checkNativeDwg();$('show-sensors').onchange=()=>{showSensors=$('show-sensors').checked;syncSensorMode();saveState()};syncSensorMode();$('workspace-3d').onclick=()=>switchWorkspace('3d');$('workspace-bom').onclick=()=>switchWorkspace('bom');$('workspace-diagram').onclick=()=>switchWorkspace('diagram');$('workspace-sheet').onclick=()=>switchWorkspace('sheet');bindSheetControls();$('save-sheet-svg').onclick=()=>{if(sheetSvg)download('Термомониторинг — внешний вид.svg',sheetSvg,'image/svg+xml;charset=utf-8')};$('save-sheet-dxf').onclick=()=>{try{if(frontDxfModule&&result)download('Термомониторинг — внешний вид.dxf',frontDxfModule.frontSheetDxf(g,result,{...opts,interactive:false}),'application/dxf')}catch(e){console.error(e);say('Не удалось создать DXF листа')}};$('save-diagram').onclick=()=>{if(diagramSvg)download('Термомониторинг — структурная схема.svg',diagramSvg,'image/svg+xml;charset=utf-8')};document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{pointFilter='';tabTo(b.dataset.tab)});for(const id of ['column','device'])$(id).onchange=()=>{selectorData(false);drawPlacement()};$('find').oninput=()=>drawPlacement();
 const pickList=$('pick-list');
 pickList.onchange=e=>{if(e.target instanceof HTMLInputElement&&e.target.dataset.groupId)clicked(e.target.dataset.groupId)};
 pickList.onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  if(button.dataset.quick){clicked(button.dataset.quick);return}
  const id=button.dataset.showPlace;
  if(id&&byGroup.has(id)){
   last=id;updatePicked();renderer?.highlight?.(id);drawPlacement();showLastOnSheet();
  }
 };
 const previewTarget=target=>target?.closest?.('button[data-quick],.point-action');
 const preview=e=>{
  const entry=previewTarget(e.target);
  if(!entry||entry===previewTarget(e.relatedTarget))return;
  const id=entry.dataset.quick||entry.querySelector('[data-group-id]')?.dataset.groupId;
  previewPlace(id);
 };
 const clearPreview=e=>{
  const entry=previewTarget(e.target);
  if(entry&&entry!==previewTarget(e.relatedTarget))previewPlace('');
 };
 pickList.addEventListener('pointerover',preview);
 pickList.addEventListener('focusin',preview);
 pickList.addEventListener('pointerout',clearPreview);
 pickList.addEventListener('focusout',clearPreview);
$('category-groups').onchange=e=>{const kind=e.target.dataset.category;if(kind)bulk('category',kind)};
 $('optional-checks').onchange=e=>{if(e.target.dataset.category!=='adjacent-joint-tap')return; const rows=currentScope().variants.filter(adjacentVariant); toggleMembers(rows,e.target.checked);last='';recalc();renderer?.highlight?.('')};
 $('selection-advanced').addEventListener('toggle',()=>{if(!$('selection-advanced').open){$('device').value='';$('find').value='';selectorData(false)}if(result&&tab==='placement')drawPlacement()});
$('all-visible').onclick=()=>bulk('all');$('none-visible').onclick=()=>bulk('none');
$('reset-filters').onclick=()=>{resetFilters();drawPlacement();$('find').focus()};
$('adjacent-list').onchange=$('variant-list').onchange=e=>{
 const id=e.target?.dataset.variant;
 const p=currentScope().variants.find(p=>gid(p)===id);if(!p)return;
 clicked(id,false,true);
 say(selectedAll(members(p))?(adjacentVariant(p)?'Дополнительные точки включены.':'Вариант включён в расчёт. Ввод щита остался кабельным.'):'Дополнительные точки исключены из расчёта.');
};
$('include-neutral').onchange=()=>{
 opts={...opts,includeNeutral:$('include-neutral').checked};
 installGeometry(g);selectorData();recalc();
};
$('check-link').onclick=()=>{tabTo('spec');$('review').open=true;$('review-heading').focus();$('review').scrollIntoView({block:'nearest'})};
$('points-all').onclick=()=>jumpCheck('');
for(const id of ['dry-contact','integrate'])$(id).onchange=()=>{opts={...opts,dryContact:$('dry-contact').checked,integrateSmart:$('integrate').checked};recalc()};
const files=$('more-files');
document.addEventListener('click',e=>{if(files.open&&(!files.contains(e.target)||e.target.closest('button')))files.open=false});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&files.open){files.open=false;files.querySelector('summary').focus()}});
$('zoom-point').onclick=()=>{if(last&&renderer?.focus){renderer.focus(byGroup.get(last)?.[0]?.id||last);if(activeMode==='closed'||renderer.getStats?.()?.detail){activeMode='inside';document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode==='inside');b.setAttribute('aria-pressed',String(b.dataset.mode==='inside'))});syncSensorMode()}}};$('save').onclick=()=>startExport('dwg');$('save-bundle').onclick=()=>startExport('full');$('save-json').onclick=async()=>{if(!loaded)return;const input={geometry:structuredClone(g),project:structuredClone(projectSnapshot),boardId,model:'board',selectedIds:[...selected],options:structuredClone(stateOptions()),exportedAt:new Date().toISOString()};try{const pack=await import('./project-bundle.mjs'),snapshot=pack.computeSnapshot(input);download('Термомониторинг — '+safeFile(snapshot.geometry.title||snapshot.boardId)+'.json',JSON.stringify(pack.projectRecord(snapshot),null,2),'application/json;charset=utf-8')}catch(e){console.error(e);say('Не удалось сохранить данные активного щита.')}};
$('csv-bom').onclick=()=>csv('Термомониторинг — спецификация.csv',[['Артикул','Наименование','Количество','Статус / примечание'],...result.bom.map(b=>[b.ref,b.name,b.qty,b.note])]);
$('csv-points').onclick=()=>csv('Термомониторинг — точки.csv',[['ID','Колонна','Аппарат','Место','Фаза','Датчик','Статус','Ресивер','Канал','Комментарий'],...result.points.map(p=>[p.id,atColumn(p),p.deviceLabel||p.deviceId,label(p),phaseName(p.phase),p.sensorRef,statuses[p.status]?.[0]||p.status,p.receiverId,p.slot,p.selectionNote])]);
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{if(renderer){activeMode=b.dataset.mode;renderer.setMode(activeMode);document.querySelectorAll('[data-mode]').forEach(k=>{k.classList.toggle('active',k===b);k.setAttribute('aria-pressed',String(k===b))});syncSensorMode()}};$('focus-thermal-cabinet').onclick=()=>renderer?.focusCabinet?.();$('fit').onclick=()=>{if(!renderer)return;renderer.setMode('iso');renderer.fit();activeMode='iso';document.querySelectorAll('[data-mode]').forEach(k=>{k.classList.toggle('active',k.dataset.mode==='iso');k.setAttribute('aria-pressed',String(k.dataset.mode==='iso'))});syncSensorMode()}}
function disposeRenderer(){try{renderer?.dispose()}catch(e){console.warn('Прежний 3D-вид уже закрыт:',e?.message||e)}renderer=null;rendererMount?.remove();rendererMount=null;$('canvas-host').replaceChildren();$('canvas-host').dataset.thermoCabinets='0'}
function toggleAvailable(ready){
 loaded=ready;if(!ready)$('open-cabinet-a03').hidden=true;document.querySelector('main').inert=!ready;document.querySelector('main').setAttribute('aria-busy',String(!ready));
 $('save').disabled=!ready||dwgBusy||bundleBusy;$('save-bundle').disabled=!ready||dwgBusy||bundleBusy;$('save-json').disabled=!ready;$('save-sheet-dwg').disabled=true;
 document.body.classList.toggle('await-board',!ready);
}
function clearBoard(message='Ожидаем активный щит конфигуратора…'){
 ++loadGeneration;disposeRenderer();boardId='';revision=null;projectSnapshot=null;g=null;result=null;locations=[];byId.clear();byGroup.clear();selected.clear();geometrySignature='';stateHash='';last='';sheetSvg='';diagramSvg='';
 $('sheet-scroll').replaceChildren();$('diagram-scroll').replaceChildren();for(const id of ['numPoints','numSensors','numReceivers','numCabinet'])setText(id,0);
 for(const id of ['category-groups','optional-checks','bom','bom-board','bom-review','variant-list','adjacent-list','points-table','warnings'])$(id).replaceChildren();$('pick-list').replaceChildren(mk('div','empty','Выберите щит в конфигураторе.'));fillSelect('column',[],'Весь щит','');fillSelect('device',[],'Все аппараты','');$('find').value='';setText('listed','0 из 0');setText('picked','Активный щит не выбран.');setText('persist','Ожидание активного щита проекта');$('zoom-point').disabled=true;$('focus-thermal-cabinet').disabled=true;$('show-point-on-sheet').disabled=true;$('sheet-show-3d').disabled=true;
 $('check-link').hidden=true;setText('budget-status','Предварительный подбор');pointFilter='';checks=[];setText('project','Активный щит не выбран');setText('dims','');setText('canvas-status',message);$('canvas-status').hidden=false;toggleAvailable(false);
 // A stale sheet/diagram cannot remain visible after deletion of the active board.
 workspace='3d';$('view-3d').hidden=false;$('scene-footer').hidden=false;$('sheet-host').hidden=true;$('diagram-host').hidden=true;
 for(const [id,on] of [['workspace-3d',true],['workspace-diagram',false],['workspace-sheet',false]]){$(id).classList.toggle('active',on);$(id).setAttribute('aria-pressed',String(on))}
}
function installGeometry(next){
 g=next;const available=normalized(g.locations.map(p=>str(p?.id)));locations=g.locations.filter(p=>p&&available.has(str(p.id)));
 byId=new Map(locations.map(p=>[str(p.id),p]));byGroup=new Map();
 for(const p of locations){const id=gid(p);if(!byGroup.has(id))byGroup.set(id,[]);byGroup.get(id).push(p)}
}
function shapeKey(next){return JSON.stringify([next.width,next.height,next.depth,next.columns,next.solids,next.locations,next.groups])}
function resetPlanes(){for(const p of Object.values(planes)){p.fit=true;p.scale=null;p.left=0;p.top=0;p.padX=null;p.padY=null;p.pan=null}}
async function makeRenderer(token,next){
 try{
   const {createRenderer}=await import('./renderer.mjs');
   if(token!==loadGeneration||!loaded)return;
   const mount=mk('div','board-renderer');$('canvas-host').append(mount);rendererMount=mount;
   const nextRenderer=await createRenderer(mount,next,id=>{if(token===loadGeneration&&loaded)clicked(id,true)});
   if(token!==loadGeneration||!loaded){nextRenderer.dispose();mount.remove();return}
   renderer=nextRenderer;renderer.setMode(activeMode);renderer.update(selected,result.points,result.receivers,result.cabinetPlan,opts);$('canvas-host').dataset.thermoCabinets=mount.dataset.thermoCabinets||'0';$('focus-thermal-cabinet').disabled=!(result.cabinetPlan?.cabinets?.length);
   for(const b of document.querySelectorAll('[data-mode],#fit'))b.disabled=false;syncSensorMode();
   if(tab==='placement')drawPlacement();if(tab==='points')drawTable();$('zoom-point').disabled=!byGroup.has(last)||!renderer?.focus;setSheetGroupHint();$('canvas-status').hidden=true;
 }catch(e){if(token!==loadGeneration||!loaded)return;console.error(e);setText('canvas-status','3D-вид недоступен. Выбор точек, расчёт и выгрузка работают справа.');$('canvas-status').hidden=false;for(const b of document.querySelectorAll('[data-mode],#fit'))b.disabled=true;post('thermo:error',{boardId,revision,message:'3D-вид недоступен; расчёт работает.'})}
}
async function loadBoard(message){
 if(message.enabled!==true){clearBoard('Термомониторинг отключён в параметрах щита.');return}
 const id=str(message.boardId),next=message.geometry;
 if(!id||id.length>240||!next||typeof next!=='object'||![next.width,next.height,next.depth].every(v=>Number.isFinite(v)&&v>0)||!Array.isArray(next.solids)||!Array.isArray(next.columns)||!Array.isArray(next.locations))throw Error('Некорректная геометрия активного щита.');
 if(Number.isFinite(message.revision)&&message.revision<latestRevision)return;
 if(Number.isFinite(message.revision))latestRevision=message.revision;
 const boardChanged=boardId!==id,key=shapeKey(next),shapeChanged=boardChanged||key!==geometrySignature,previousState=stateHash,previousGeometry=!boardChanged?g:null;
 const old=boardStates.get(id)||{},incoming=Array.isArray(message.selectedIds)?message.selectedIds:Array.isArray(message.selection?.selectedIds)?message.selection.selectedIds:(old.selectedIds||[]);
 const rawOptions=message.options||message.selection?.options||old.options||{};
 const priorNeutral=opts.includeNeutral;opts=cleanOpts(rawOptions);
 const previousDims=g?[g.width,g.height,g.depth].join('/'):'',nextDims=[next.width,next.height,next.depth].join('/');
 if(shapeChanged){
   ++loadGeneration;disposeRenderer();geometrySignature=key;
   if(boardChanged){last='';pointFilter='';$('selection-advanced').open=false;$('variants').open=false;$('review').open=true;openGroups.clear();$('column').value='';$('device').value='';$('find').value='';activeMode='iso'}
   if(boardChanged||previousDims!==nextDims)resetPlanes();
   installGeometry(next);
   if(last&&!byGroup.has(last))last='';
   setText('canvas-status','Подготовка актуальной модели…');$('canvas-status').hidden=false;
 }
 else if(priorNeutral!==opts.includeNeutral)installGeometry(next);else g=next;
 boardId=id;revision=message.revision??null;
 projectSnapshot=message.project&&typeof message.project==='object'?structuredClone(message.project):null;
 showSensors=typeof rawOptions.showSensors==='boolean'?rawOptions.showSensors:true;
 selected=normalized(shapeChanged&&previousGeometry&&message.selectionReconciled!==true?reconcileThermalSelection(previousGeometry,g,incoming):incoming);stateHash=stateKey();boardStates.set(id,{selectedIds:[...selected],options:stateOptions()});
 setText('project',g.title||'Распределительный щит');setText('dims',[g.width,g.height,g.depth].map(v=>fmt.format(v)).join(' × ')+' мм');
 for(const b of document.querySelectorAll('[data-mode]')){const on=b.dataset.mode===activeMode;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));b.disabled=!renderer}
 $('fit').disabled=!renderer;
 toggleAvailable(true);
 if(shapeChanged||previousState!==stateHash||!result){syncOpts();syncSensorMode();selectorData();recalc({persist:false})}
 setText('persist','Выбор привязан к активному щиту проекта');
 if(!sameIds(incoming,[...selected]))saveState('normalize',true);
 // All output actions use this board's immutable snapshot; no reference to a fixture selector.
 checkNativeDwg();post('thermo:loaded',{boardId,revision,summary:result.summary,groups:byGroup.size});
 if(shapeChanged)void makeRenderer(loadGeneration,g);
}
function boot(){
 document.body.classList.add('embedded');
 bind();clearBoard(embedded?'Ожидаем активный щит конфигуратора…':'Откройте термомониторинг из конфигуратора НКУ.');
 if(!embedded)return;
 window.addEventListener('message',e=>{
   if(e.source!==window.parent||e.origin!==location.origin||!e.data||e.data.version!==1)return;
   if(e.data.type==='thermo:load-board')loadBoard(e.data).catch(err=>{
     console.error(err);clearBoard('Не удалось получить геометрию активного щита.');post('thermo:error',{boardId:e.data.boardId,revision:e.data.revision,message:String(err?.message||err).slice(0,240)})
   });
   else if(e.data.type==='thermo:export-status')onExportStatus(e.data);
   else if(e.data.type==='thermo:clear-board'){if(!Number.isFinite(e.data.revision)||e.data.revision>=latestRevision){if(Number.isFinite(e.data.revision))latestRevision=e.data.revision;clearBoard()}}
 });
 post('thermo:ready');
}
window.addEventListener('pagehide',e=>{if(!e.persisted){++loadGeneration;disposeRenderer()}});boot();

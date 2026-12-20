import {ctSettings,dekCtCatalog} from './dek-ct.mjs';
import {escape as E} from './drawing.mjs';
import {smartFacadeHtml,bindSmartFacade} from './smart-facade-view.mjs';
import {roleLabel} from './catalog.mjs';
import {maximumSignalProfile} from './smart-modular.mjs';
import {remotePolicyText} from './smart-remote.mjs';
import {mountMigrationText} from './own-motor-fit.mjs';
import {smartSettingsHTML,isSmartSettingsField,editSmartSettings} from './smart-settings-view.mjs';
import {planSmartNetwork} from './smart-network.mjs';
import {applySmartMeasurements,smartMeasurementPlan,requiresSmart5E} from './smart-measurement.mjs';
import {addSmartExtra,eligibleIfm,extraTypes,links,scheduleCsv,setSignalMode,signalSchedule} from './smart-panel.mjs';

const tabs={facade:'Компоновка',diagram:'Структурная схема',devices:'Сигналы',pm:'Измерения на вводах',panels:'По панелям',equipment:'Оборудование',settings:'Порты и АВР'};
const entries=(o,fn)=>Object.entries(o).map(([k,v])=>fn(k,v)).join('');
const opt=(key,label,value,disabled=false)=>`<option value="${E(key)}" ${key===value?'selected':''} ${disabled?'disabled':''}>${E(label)}</option>`;
const title=c=>c.name+(c.section?' · Секция '+c.section:'');
const panelOptions=(model,value)=>opt('','Без панели',value)+model.panels.filter(c=>c.id).map(c=>opt(c.id,title(c),value)).join('');
const portOptions=spec=>spec.ports.map(port=>opt(port,links[port])).join('');
const hint=text=>`<p class="smart-hint">${text}</p>`;
const empty=`<div class="empty"><h2>Добавьте аппараты на схему</h2><p>Здесь появятся сигналы каждого аппарата. После компоновки они распределятся по панелям.</p><button data-act="add">＋ Аппарат</button></div>`;

export function smartToolbar(tab){
 return entries(tabs,(key,text)=>`<button data-smart-tab="${key}" class="${key===tab?'active':''}">${text}</button>`)+
  '<span class="spacer"></span><button class="primary" id="smartCsv">Скачать CSV</button><button id="smartDwg">Скачать DWG · Умный щит</button>';
}

function deviceRow({d,mode,type,reason,options,conflict,rows,rail,remote},plan,smart,avr,automatic=false){
 const controlled=smart&&avr&&['incoming','tie'].includes(d.role);
 const check=(key,label)=>`<label class="smart-toggle"><input data-smart-flag="${key}" type="checkbox" ${d[key]?'checked':''}> ${label}</label>`;
 const detail=type==='modular'?d.catalogCode:d.trip;
 const route=plan?.routes.find(r=>r.deviceId===d.id);
 const gateways=plan?.gateways.filter(g=>g.explicitId&&g.qty===1&&!g.invalid)??[];
 const gateSelect=route&&(gateways.length||d.smartGatewayId)?`<label class="smart-toggle">Шлюз <select data-smart-gateway>${opt('','Авто: один в панели',d.smartGatewayId??'')}${d.smartGatewayId&&!gateways.some(g=>g.id===d.smartGatewayId)?opt(d.smartGatewayId,'Прежний шлюз недоступен',d.smartGatewayId,true):''}${gateways.map(g=>opt(g.id,g.ref+' · '+g.id.slice(-6),d.smartGatewayId)).join('')}</select></label>`:'';
 const automaticSignals=[...new Set(rows.flatMap(r=>String(r.signals??'').match(/(?:ТИ|ТС|ТУ)/g)??[]))];
 const choose=reason?`<span class="smart-muted">${E(reason)}</span>`:
  `<select data-smart-mode aria-label="Сигналы ${E(d.name)}">${entries(options,(key,text)=>opt(key,text,mode,(smart&&type==='ccb'&&['off','ts','tsTu'].includes(key))||(conflict&&['ts','both','all','tsTu'].includes(key))||((controlled||!!d.smartTuWired)&&['all','tsTu'].includes(key))))}</select>`;
 return `<tr data-smart-device="${E(d.id)}">
  <td><button class="smart-edit" title="Настроить аппарат">${E(d.name)}</button><small>${E(roleLabel[d.role])}</small></td>
  <td>${E(d.frame)} · ${E(d.rating)} А<small>${E(detail)}</small></td>
  <td>${automatic?'<b>Авто · '+E(automaticSignals.join(', ')||'—')+'</b>'+(reason?'<small>'+E(reason)+'</small>':''):choose}${gateSelect}${!reason&&conflict?'<small>OF/SDE заняты · без BSCM</small>':''}
   ${type==='ccb'&&!controlled&&!automatic?'<label class=\"smart-toggle\">ТУ по проводам <select data-smart-wired>'+[opt('','Нет',d.smartTuWired??''),opt('trip','ОТКЛ через MX',d.smartTuWired),opt('both','ВКЛ + ОТКЛ через привод',d.smartTuWired)].join('')+'</select></label>':''}
   ${automatic&&remote?.automated?`<small class="smart-auto-tu${remote.blocked?' is-blocked':''}">${remote.blocked?'ТУ требуется · исполнение заблокировано':'ТУ добавлено автоматически · 2 DO'}${remote.motor?.blocked&&remote.motor.reason?' · '+E(remote.motor.reason):''}</small>${remote.legacyNotice?'<small>'+E(remote.legacyNotice)+'</small>':''}`:''}
   ${automatic&&mountMigrationText(d)?'<small>'+E(mountMigrationText(d))+'</small>':''}
   ${controlled?'<small>Команды через локальный контроллер АВР</small>':''}
   ${!automatic&&type==='acb'&&d.mount==='drawout'?check('smartBasket','Корзина · 3 DI'):''}
   ${automatic?'':type==='modular'?check('smartKm','Сигналы KM · 1 DI + 1 DO'):d.upstream?check('smartUpstream',d.upstreamFrame==='KM'?'Контактор · 1 DI + 1 DO':'SD · 1 DI'):''}</td>
  <td>${rows.map(r=>`<div>${r.contactKey?`<b>${E(r.name)}</b> · `:''}${r.qty} × ${E(links[r.port])} <small>${E(r.signals)} · ${E(r.via)}</small></div>`).join('')||'—'}</td>
  <td>${d.comm&&type==='ccb'?E(rail||'Нет места'):'—'}</td></tr>`;
}
function devices(p,model){
 if(!p.devices.length)return empty;
 const automatic=p.settings.smartPanel===true&&p.settings.smartAutomationPolicy===2;
 const batches=[['ti','ТИ'],['both','ТИ и ТС'],['all','ТИ, ТС и ТУ'],...(!p.settings.smartPanel?[['tsTu','ТС и ТУ']]:[])].map(([mode,label])=>{
  const count=eligibleIfm(p,mode).filter(d=>!d.smartTuWired||!['all','tsTu'].includes(mode)).length;
  return `<button data-smart-ifm="${mode}" ${count?'':'disabled'}>${label} · ${count}</button>`;
 }).join('');
 const rows=model.panels.filter(c=>c.devices.length).map(c=>
  `<tr class="smart-section"><th colspan="5">${E(title(c))}</th></tr>${c.devices.map(a=>deviceRow(a,model.routing.panels.find(p=>p.id===c.id),p.settings.smartPanel,p.settings.avr,automatic)).join('')}`).join('');
 return `${automatic?'<div class="smart-actions"><strong>Автоматический подбор сигналов</strong></div>':`<div class="smart-actions"><strong>Добавить IFM на подходящие CCB без связи</strong>${batches}</div>`}
  <div class="smart-scroll"><table class="table smart-table"><thead><tr><th>Позиция</th><th>Аппарат</th><th>${automatic?'Расчёт сигналов':'Выбор сигналов'}</th><th>Связь и оборудование</th><th>Рейка IFM</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function ctForm(p,m){
 const i=ctSettings(p,m.deviceId),a=m.ct?.item,open=Boolean(i.primaryA&&!a);
 const nums=[...new Set(dekCtCatalog.map(x=>x.primaryA))].sort((a,b)=>a-b);
 const value=(k)=>i[k]??'';
 const field=(k,title)=>'<label>'+title+'<input type="number" step="any" min="0.001" name="'+k+'" value="'+E(value(k))+'"></label>';
 const state={ratio:'Задайте коэффициент ТТ',bus:'Задайте размер шины',burden:'Введите нагрузку вторичной цепи',fit:'Нет подходящего исполнения для выбранных параметров',ratioUnavailable:'Нет подходящего коэффициента',phase:'ТТ на три фазы'};
 const title=a?a.ref+' · '+a.primaryA+'/5 А · '+a.classLabel+' · '+a.va+' В·А':state[m.ct?.selectionCode]||'Подобрать ТТ';
 return '<details '+(open?'open':'')+'><summary>'+E(title)+'</summary><form class="smart-actions" data-ct-device="'+E(m.deviceId)+'">'+
 '<label>ТТ, А/5 А<select name="primaryA" required><option value="">Выбрать</option>'+nums.map(x=>'<option value="'+x+'" '+(x===i.primaryA?'selected':'')+'>'+x+'/5</option>').join('')+'</select></label>'+
 field('maxA','Рабочий ток, А')+field('barWidth','Ширина шины, мм')+field('barDepth','Толщина пакета, мм')+field('burdenVA','Нагрузка на ТТ, В·А')+
 '<label><input type="checkbox" name="terminal" '+(i.terminal?'checked':'')+'> Клеммный ТТ</label><label><input type="checkbox" name="billingClass" '+(i.billingClass?'checked':'')+'> Только 0,5S</label>'+
 '<button type="submit">Подобрать ТТ</button></form></details>';
}
function inletMeters(p,model){
 const list=model.pmPlan?.meters??model.pm?.meters??model.meters??[];

 const asText=v=>Array.isArray(v)?v.join(', '):typeof v==='string'?v:'';
 if(!list.length)return '<div class="note"><b>Нет приборов на вводах.</b></div>';
 const routeName=port=>port==='tcp'?'Modbus TCP · Ethernet':port==='rtu'?'Modbus RTU · RS‑485':'Интерфейс не задан';
 const table=list.map(m=>`<tr><td><b>${E(m.label||'PM')}</b><small>${E(m.position??m.deviceName??'')} · секция ${E(m.section??'—')}</small></td>
 <td>${E(m.series??m.model??'SystemeMeters')}<small>${E(m.ref??'—')}</small></td><td>${routeName(m.port)}<small>${E(model.panels.find(c=>c.id===m.panelId)?.name??'Нет физической панели')}</small></td>
 <td>${E(asText(m.metrics??m.measurements??m.quantities)||'Токи и напряжения, мощность, энергия, частота, cos φ, показатели качества')}</td><td>${ctForm(p,m)}</td>
 </tr>`).join('');
 return `<h2>Измерения на вводах</h2>
 <div class="smart-scroll"><table class="table"><thead><tr><th>Ввод</th><th>Прибор</th><th>Связь</th><th>Доступные данные</th><th>Трансформаторы тока</th></tr></thead><tbody>${table}</tbody></table></div>
  `;
}

function matrix({panels}){
 if(!panels.length)return empty;
 const sections=[];
 for(const c of panels){
  if(sections.at(-1)?.section===c.section)sections.at(-1).span+=3;
  else sections.push({section:c.section,span:3});
 }
 const body=Array.from({length:Math.max(1,...panels.map(c=>c.groups.length))},(_,i)=>`<tr>${panels.map(c=>{
  const g=c.groups[i];
  return g?`<td>${E(g.name)}<small>${E(g.signals||g.ref)}</small></td><td>${g.qty}</td><td>${E(links[g.port])}</td>`:'<td>—</td><td></td><td></td>';
 }).join('')}</tr>`).join('');
 return `${hint('Порядок панелей соответствует компоновке слева направо. Для DI и DO указано число каналов, для Modbus — число устройств.')}
  <div class="smart-scroll"><table class="table smart-matrix"><thead>
  <tr class="smart-section">${sections.map(s=>`<th colspan="${s.span}">${s.section?'Секция '+E(s.section):'Секция не назначена'}</th>`).join('')}</tr>
  <tr>${panels.map(c=>`<th colspan="3">${E(c.name)}</th>`).join('')}</tr>
  <tr>${'<th>Источник</th><th>Кол-во</th><th>Тип связи</th>'.repeat(panels.length)}</tr></thead>
  <tbody>${body}</tbody></table></div>`;
}

function equipment(p,model){
 const choices=entries(extraTypes,(key,s)=>opt(key,(s.ref?s.ref+' · ':'')+(s.avr?'АВР · ':'')+s.name,'gw101',s.avr&&!p.settings.avr));
 const form=`<form class="smart-actions" id="smartExtraForm">
  <label>Панель<select name="panelId">${panelOptions(model,'')}</select></label>
  <label>Устройство<select name="type">${choices}</select></label>
  <label>Интерфейс<select name="port">${portOptions(extraTypes.gw101)}</select></label>
  <label>Кол-во<input name="qty" type="number" value="1" min="1" max="999" required></label>
  <button class="primary">＋ Добавить</button></form>`;
 const list=model.extras.map(({spec,index,panel,port,qty,active})=>`<tr data-smart-extra="${index}">
  <td><select aria-label="Назначить панель" data-smart-panel>${panelOptions(model,panel?.id??'')}</select></td>
  <td>${E(spec.name)}<small>${E(spec.ref||'—')}${active?'':' · АВР отключён'}</small></td>
  <td>${E(spec.signals||'—')}</td><td>${E(links[port])}</td>
  <td><input data-smart-qty aria-label="Количество" type="number" value="${qty}" min="1" max="999"></td>
  <td><button class="danger" data-smart-remove>Удалить</button></td></tr>`).join('');
 const rails=model.panels.flatMap(c=>c.rails.map(r=>`<li>${E(title(c))} · ${r.slot}М · ${r.devices.map(d=>E(d.name)).join(', ')}</li>`)).join('');
 return `${form}
  ${list?`<div class="smart-scroll"><table class="table"><thead><tr><th>Панель</th><th>Устройство</th><th>Сигналы</th><th>Связь</th><th>Кол-во</th><th></th></tr></thead><tbody>${list}</tbody></table></div>`:''}
  <h3>Отдельные DIN-рейки IFM</h3>${rails?`<ul>${rails}</ul>`:hint('Рейки появятся после выбора IFM и размещения аппаратов.')}
  `;
}

function diagram({panels,routing}){
 if(!panels.length)return empty;
 const cards=panels.map(c=>{
  const count=port=>c.rows.reduce((n,r)=>n+(r.port===port?r.qty:0),0);
  const plan=routing.panels.find(panel=>panel.id===c.id);
  const channel=port=>`<span class="smart-${port}">${port.toUpperCase()} · ${count(port)}<small>${E(plan?.ioSelection?.[port+'Label']||'—')} · с запасом: ${plan?.ioSelection?.[port+'Required']??plan?.[port+'Required']??0}</small></span>`;
  const nodes=c.devices.filter(a=>a.rows.length).map(({d,rows})=>`<div class="smart-node">
   <strong>${E(d.name)} · ${E(d.frame)}</strong>
   ${rows.map(r=>`<div class="smart-${r.port}">${E(r.port==='rtu'?r.signals+' · Modbus RTU':r.name+' · '+r.qty+' '+links[r.port])}
   ${r.port==='do'?'<small>Через реле K</small>':''}</div>`).join('')}</div>`).join('');
  const extra=c.rows.filter(r=>r.ports).map(r=>`<div class="smart-node"><strong>${E(r.ref||r.name)} × ${r.qty}</strong><small>${E(links[r.port])}</small></div>`).join('');
  return `<section class="smart-panel"><h3>${E(title(c))}</h3>
   <div class="smart-nodes">${extra}${nodes||(!extra?'<small>Нет выбранных сигналов</small>':'')}</div>
   <div class="smart-ports">${channel('di')}<span class="smart-rtu">RTU · ${count('rtu')}<small>узлов · с запасом ${plan?.rtuRequired??0} · сегментов ${plan?.segmentsRequired??0} · шлюзы ${plan?.gatewaysAssigned??0} / оценка ${plan?.gatewaysRecommended??0}</small></span>${channel('do')}</div>${plan?.ioSelection?.warnings?.length?`<details class="note amber"><summary>Условия подбора I/O</summary><p>${plan.ioSelection.warnings.map(x=>E(x.message??x)).join('<br>')}</p></details>`:''}</section>`;
 }).join('');
 return `<label class="smart-toggle">Запас сверх нагрузки, % <input type="number" min="0" max="100" value="${routing.assumptions.reservePct}" id="smartReserve"></label>`+
  `<div class="smart-scroll smart-diagram">${cards}</div>`;
}

export function smartHtml(p,model,tab){
 const {totals,linked,ifmCount,warnings}=model;
 const measurements=smartMeasurementPlan(p);
 const measurementBanner=(measurements.changes.length||measurements.skipped.length)?`<div class="note amber"><b>Измерения CCB</b> · ${measurements.changes.length} можно настроить · ${measurements.skipped.length} требуют проверки ${measurements.changes.length&&p.settings.smartAutomationPolicy!==2?`<button type="button" data-smart-measure>Настроить 5E и ТИ</button>`:''}${measurements.skipped.length?`<details><summary>Какие аппараты требуют проверки</summary><p>${measurements.skipped.map(E).join('<br>')}</p></details>`:''}</div>`:'';
 const auto=p.settings.smartPanel===true&&p.settings.smartAutomationPolicy===2;
 const potential=auto?planSmartNetwork(p,model).nodes.filter(n=>n.kind==='gateway'&&n.proposed).length:0;
 const pmCount=model.pmPlan?.meters?.length??0;
 const stats=[['С сигналами',linked+' из '+p.devices.length],
  [auto?'Modbus RTU / PM TCP':'Modbus RTU',auto?totals.rtu+' / '+pmCount:totals.rtu],['IFM',ifmCount],
  ['Входы DI',totals.di],['Выходы DO',totals.do],
  [potential?'Gate 100 · выбрано / проект':'SystemeGate 100',potential?totals.gateway+' / '+potential:totals.gateway]];
 const body=tab==='facade'?smartFacadeHtml(p,model):tab==='devices'?devices(p,model):tab==='pm'?inletMeters(p,model):tab==='equipment'?equipment(p,model):tab==='settings'?smartSettingsHTML(p,model):tab==='diagram'?smartFacadeHtml(p,model,true)+'<details class="sf-mount-report"><summary>Каналы и резерв</summary>'+diagram(model)+'</details>':matrix(model);
 const graphic=tab==='facade'||tab==='diagram';
 const summary=`<div class="smart-stats">${stats.map(([label,value])=>`<div>${label}<strong>${value}</strong></div>`).join('')}</div>`;
 const notes=warnings.length?`<details class="sf-warning"><summary>Комплектность: ${warnings.length}</summary><p>${warnings.map(E).join('<br>')}</p></details>`:'';
 return `<div class="content smart-content${graphic?' smart-drawing-content':''}">${graphic?body+measurementBanner+`<details class="sf-mount-report"><summary>Сводка${warnings.length?' · замечаний: '+warnings.length:''}</summary>${summary}${notes}</details>`:summary+notes+measurementBanner+body}</div>`;
}

export function renderSmart(surface,toolbar,p,placement,tab,{change,download,deviceDialog,showTab,downloadSmartDwg}){
 const model=signalSchedule(p,placement);
 surface.innerHTML=smartHtml(p,model,tab);
 if(tab==='facade'||tab==='diagram')bindSmartFacade(surface.querySelector('.sf-root'),p,model,{deviceDialog,change,structure:tab==='diagram'});
 for(const b of toolbar.querySelectorAll('[data-smart-tab]'))b.onclick=()=>showTab(b.dataset.smartTab);
 const csv=toolbar.querySelector('#smartCsv');
 csv.disabled=!model.panels.length;
 csv.onclick=()=>download('Умный щит — панели и сигналы.csv',scheduleCsv(model),'text/csv;charset=utf-8');
 const dwg=toolbar.querySelector('#smartDwg');if(dwg){dwg.disabled=!downloadSmartDwg||!model.panels.some(c=>c.id);dwg.onclick=()=>downloadSmartDwg?.(true);}
 const content=surface.querySelector('.smart-content');
 content.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-smart-measure'))change(applySmartMeasurements);
  if(b.matches('[data-smart-ifm]'))change(project=>{
   const mode=b.dataset.smartIfm;
   for(const d of eligibleIfm(project,mode))if(!d.smartTuWired||!['all','tsTu'].includes(mode))setSignalMode(d,mode);
  });
  if(b.matches('.smart-edit'))deviceDialog(p.devices.find(d=>d.id===b.closest('tr').dataset.smartDevice));
  if(b.matches('[data-smart-remove]'))change(project=>project.smartExtras.splice(Number(b.closest('tr').dataset.smartExtra),1));
 };
 content.onchange=e=>{
  const el=e.target;if(el.id==='smartReserve'){if(el.value&&el.checkValidity())change(project=>{project.settings.smartReservePct=Number(el.value);});return;}
  if(isSmartSettingsField(el)){change(project=>editSmartSettings(el,project));return;}
  const row=el.closest('tr');
  if(!row)return;
  if(row.hasAttribute('data-smart-device'))change(project=>{
   const d=project.devices.find(d=>d.id===row.dataset.smartDevice);
   if(el.hasAttribute('data-smart-mode')){
    if(project.settings.avr&&['incoming','tie'].includes(d.role)&&['all','tsTu'].includes(el.value))throw Error('Для вводного и секционного аппаратов команды идут через локальный АВР.');
    if(project.settings.smartPanel&&requiresSmart5E(d)&&!['ti','both','all'].includes(el.value))throw Error('Для CCB в умном щите оставьте ТИ.');
    if(d.smartTuWired&&['all','tsTu'].includes(el.value))throw Error('Выберите один способ ТУ: Modbus или дискретный');
    setSignalMode(d,el.value);
   }
   else if(el.hasAttribute('data-smart-gateway')){if(!el.value)delete d.smartGatewayId;else if(project.smartExtras?.some(g=>g.id===el.value&&g.panelId===d.columnId&&g.qty===1&&['gw101','gw102'].includes(g.type)))d.smartGatewayId=el.value;else throw Error('Назначьте шлюз в той же панели');}
   else if(el.hasAttribute('data-smart-wired')){if(!['','trip','both'].includes(el.value))return;if(el.value&&d.comm&&['all','tsTu'].includes(d.ifmSignals))throw Error('Выберите один способ ТУ: Modbus или дискретный');if(el.value)d.smartTuWired=el.value;else delete d.smartTuWired;}
   else if(['smartBasket','smartUpstream','smartKm'].includes(el.dataset.smartFlag))d[el.dataset.smartFlag]=el.checked;
  });
  if(row.hasAttribute('data-smart-extra')){
   if(el.hasAttribute('data-smart-qty')&&(!el.value||!el.checkValidity())){
    el.value=p.smartExtras[row.dataset.smartExtra].qty;
    return;
   }
   change(project=>{
    const item=project.smartExtras[row.dataset.smartExtra];
    if(el.hasAttribute('data-smart-panel'))item.panelId=el.value;
    else item.qty=Number(el.value);
   });
  }
 };
 content.onsubmit=e=>{
  const f=e.target.closest('form[data-ct-device]');
  if(!f)return;
  e.preventDefault();
  const raw=new FormData(f),cfg={terminal:raw.has('terminal'),billingClass:raw.has('billingClass')};
  for(const key of ['primaryA','maxA','barWidth','barDepth','burdenVA']){const v=Number(raw.get(key));if(Number.isFinite(v)&&v>0)cfg[key]=v;}
  change(project=>{if(!project.devices.some(d=>d.id===f.dataset.ctDevice&&d.role==='incoming'))return;project.pmCt={...project.pmCt,[f.dataset.ctDevice]:cfg};});
 };
 const form=content.querySelector('#smartExtraForm');
 if(form){
  const {type,port,panelId,qty}=form.elements;
  type.onchange=()=>{port.innerHTML=portOptions(extraTypes[type.value])};
  form.onsubmit=e=>{
   e.preventDefault();
   const entry={type:type.value,port:port.value,panelId:panelId.value,qty:Number(qty.value)};
   if(change(project=>addSmartExtra(project,entry))){
    const next=surface.querySelector('#smartExtraForm').elements;
    next.panelId.value=entry.panelId;
    next.type.value=entry.type;
    next.port.innerHTML=portOptions(extraTypes[entry.type]);
    next.port.value=entry.port;
   }
  };
 }
}

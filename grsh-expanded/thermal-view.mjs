import {thermalModel,thermalCsv} from './thermal-model.mjs';
export {thermalCsv} from './thermal-model.mjs';

const E=value=>String(value??'').replace(/[&"'<>]/g,c=>({'&':'&amp;','"':'&quot;',"'":'&#39;','<':'&lt;','>':'&gt;'}[c]));
const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('ru-RU',{maximumFractionDigits:d}):'—';
const wat=n=>n===null||n===undefined?'—':(n>0&&n<.005?'&lt;0,005':fmt(n));
const phaseText=a=>a.map(x=>fmt(x)).join(' / ');
const tabs={devices:'Аппараты',wires:'Шины и перемычки',joints:'Стыки',panels:'По колоннам'};
const lab={devicesW:'Аппараты',copperW:'Медь',contactsW:'Стыки',auxW:'Доп. потери'};
const colors={devicesW:'#007767',copperW:'#bf7130',contactsW:'#336ca6',auxW:'#7b5ca1'};
const input=(field,value,placeholder,label,{id='',area='settings',min=0,max=1e7,step='any'}={})=>
 `<input type="number" step="${step}" min="${min}" max="${max}" data-th-field="${field}" data-area="${area}" data-id="${E(id)}" value="${Number.isFinite(value)?value:''}" placeholder="${E(placeholder)}" aria-label="${E(label)}" title="${E(label)}">`;
const select=(key,value,label,choices,id=null)=>`<select data-th-field="${key}" data-area="${id===null?'settings':'joints'}" data-id="${E(id)}" aria-label="${E(label)}">${Object.entries(choices).map(([v,name])=>`<option value="${E(v)}" ${value===v?'selected':''}>${E(name)}</option>`).join('')}</select>`;
const jointChoices={mixed:'Смешанные',bolted:'Разъёмные',welded:'Сварные',unknown:'Без оценки'};
const sty=`
.th-root{--ink:#193849;--label:#4f6979;--line:#dde7eb;--green:#006f62;--warn:#8b4c15;color:var(--ink);font-variant-numeric:tabular-nums;padding:22px;min-height:100%;background:#fff;font-size:13px}
.th-root *{box-sizing:border-box}.th-root h2,.th-root h3,.th-root p{margin:0}.th-root p{font-size:12px;line-height:1.55;color:var(--label)}.th-root h2{font-size:20px;letter-spacing:-.3px}.th-root h3{font-size:14px}
.th-root .th-kicker{font-weight:700;color:var(--green);font-size:10px;letter-spacing:1.1px;text-transform:uppercase;margin-bottom:4px}
.th-root .th-head,.th-root .th-row,.th-root .th-nav,.th-root .th-key{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.th-root .th-head{justify-content:space-between;margin-bottom:14px}
.th-root .th-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:9px}
.th-root .th-kpi{padding:14px;border:1px solid var(--line);border-radius:11px;background:#fff;min-width:0}
.th-root .th-kpi.th-total{background:#12483f;color:white;border-color:#12483f}
.th-root .th-kpi strong{display:block;font-size:22px;letter-spacing:-.4px;margin:6px 0 2px;white-space:nowrap}.th-root .th-kpi em{font-size:12px;font-style:normal;font-weight:500;letter-spacing:0}
.th-root .th-kpi small,.th-root td small{display:block;color:var(--label);font-size:11px;line-height:1.45;margin-top:3px}
.th-root .th-total small{color:#d8f6ee}.th-root .th-key i{width:9px;height:9px;border-radius:3px;display:inline-block}
.th-root .th-key{font-size:12px;gap:6px;font-weight:600}.th-root .th-flag{color:var(--warn);font-size:11px;line-height:1.4;margin-top:4px}
.th-root .th-notice{margin:12px 0;padding:10px 13px;border:1px solid #e8c99e;background:#fff7eb;border-radius:8px;color:#774213;font-size:12px;line-height:1.55}
.th-root .th-guide{background:#f5f9fa;border:1px solid #dde7eb;border-radius:8px;margin:10px 0;padding:10px 13px;overflow-wrap:anywhere}
.th-root .th-guide summary,.th-root details summary{cursor:pointer;color:var(--green);font-weight:600;font-size:12px}.th-root .th-guide p{margin-top:7px}
.th-root .th-controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:12px 0 6px}
.th-root label{font-weight:600;color:var(--label);font-size:12px;display:block}.th-root label input{margin-top:5px}
.th-root input,.th-root select{border:1px solid #c8d6dd;padding:7px;border-radius:6px;text-align:right;font-size:12px;min-width:72px;width:100%;background:#fff;color:#0a506b}
.th-root select{text-align:left}.th-root label select{margin-top:5px}.th-root .th-controls label:first-child{grid-column:span 2}.th-root .th-controls label{min-width:0}.th-root td select:not(.th-phase){max-width:175px;margin:6px 0}.th-root .th-compare{display:flex;flex-wrap:wrap;gap:8px 26px}.th-root .th-compare b{color:var(--green)}@media(max-width:480px){.th-root .th-controls label:first-child{grid-column:1/-1}}.th-root input:invalid{border-color:#bf7448}.th-root input::placeholder{color:#677e89;opacity:1}
.th-root .th-panel-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-top:9px;max-height:225px;overflow:auto;padding:2px}
.th-root .th-panel{display:block;padding:10px;min-width:0;border:1px solid var(--line);border-radius:8px;background:white;text-align:left;overflow:hidden}
.th-root .th-panel[aria-pressed=true],.th-root .th-nav button[aria-pressed=true]{border-color:#008573;background:#ecf7f5;color:#005e50}
.th-root .th-panel b{display:block;font-size:14px;margin:6px 0}.th-root .th-panel small{color:var(--label);font-size:11px}
.th-root .th-bar{height:6px;border-radius:4px;background:#e8eef0;overflow:hidden;display:flex;margin-top:7px}
.th-root .th-bar i{display:block;height:100%}.th-root .th-nav{gap:5px;margin:16px 0 10px}.th-root .th-nav button{padding:8px 11px;font-size:12px}
.th-root .th-nav .th-issue-toggle{display:flex;align-items:center;gap:5px;margin-left:auto;font-size:12px;white-space:nowrap}
.th-root input[type=checkbox]{min-width:14px;width:auto;margin:0;accent-color:var(--green)}
.th-root .th-table-wrap{overflow:auto;max-height:62vh;border:1px solid var(--line);border-radius:9px;margin:10px 0}
.th-root table{border-collapse:separate;border-spacing:0;width:100%;text-align:left;font-size:12px}
.th-root td,.th-root th{padding:9px 10px;border-bottom:1px solid #e6ecef;vertical-align:middle;line-height:1.4}.th-root th{background:#f0f5f6;position:sticky;top:0;z-index:1;font-size:11px;color:#385463;white-space:nowrap;font-weight:600}
.th-root tbody tr:hover{background:#f7fbfa}.th-root td:nth-child(2){min-width:135px}.th-root td b{font-weight:650}.th-root td span{display:block;white-space:nowrap}.th-root td input{max-width:95px}
.th-root td details{max-width:215px;overflow-wrap:anywhere;line-height:1.5}.th-root td details small{max-width:215px}.th-root td.th-w{font-size:14px;font-weight:700;color:var(--green);white-space:nowrap}.th-root .th-id{color:#5d7280;font-size:10px}
.th-root .th-phase{display:inline-block;width:64px;min-width:64px;padding:4px;margin-top:4px}
.th-root .th-method{max-width:980px}.th-root a{color:var(--green)}.th-root .th-about{line-height:1.5;font-size:12px;color:var(--label)}.th-root .th-subhead{margin-top:16px}
.th-root .th-warn{color:var(--warn)}.th-root .th-nav b{font-weight:600;color:#527181;margin-left:4px}
@media(max-width:860px){.th-root{padding:12px}.th-root .th-nav .th-issue-toggle{margin-left:2px}.th-root .th-kpi{padding:11px}.th-root .th-kpi strong{font-size:19px}}
@media print{.th-root .th-kpi.th-total,.th-root .th-total small{color:#143e37}.th-root .th-table-wrap,.th-root .th-panel-grid{max-height:none;overflow:visible}.th-root .th-nav,.th-root [data-th-csv]{display:none}.th-root tr{break-inside:avoid}.th-root table{font-size:9px}}
`;
const flags=r=>r.w===null?'<div class="th-flag">'+(r.group==='copper'?'Введите длину и сечение':r.group==='joint'?'Введите сопротивление':r.group==='aux'?'Введите потери':'Введите номинальные потери')+'</div>':'';
const categoryModes={category2:'II категория · 50/50',reserve1:'Резерв · работает ввод 1',reserve2:'Резерв · работает ввод 2'};
const isCategory=mode=>Object.hasOwn(categoryModes,mode);
function categoryBalance(m){
 const normal=m.settings.mode==='category2',tie=m.devices.find(r=>r.role==='tie');
 const signed=a=>(a>0?'+':'')+fmt(a);
 return `<div class="th-guide" data-th-flow>
 <div class="th-row"><b>Секционный выключатель: ${normal?'отключён':'включён'}</b><b data-th-tie>${fmt(tie?.currentA)} А</b></div>
 <div class="th-table-wrap th-flow-table"><table aria-label="Распределение токов по секциям"><thead><tr>
 <th>Секция</th><th>Нагрузка / предел, А</th><th>Ток ввода, А</th><th>Переток, А</th><th>L1 / L2 / L3 / N, А</th></tr></thead>
 <tbody>${m.sections.map(s=>`<tr data-th-section="${E(s.section)}"><td><b>${E(s.section)}</b></td>
 <td><b data-th-local>${fmt(Math.max(...s.amps.slice(0,3)))} / ${fmt(s.limit)}</b><small>Авто: ${fmt(s.loadPct)} % In</small></td>
 <td><b data-th-source>${fmt(s.sourceA)}</b></td>
 <td><b data-th-transfer>${signed(s.transferA)}</b><small>${s.transferA>0?'отдаёт':s.transferA<0?'принимает':'нет перетока'}</small></td>
 <td><span>${phaseText(s.amps)}</span></td></tr>`).join('')}</tbody></table></div>
 <p>Предел каждой секции равен половине доступного тока одного ввода с учётом шин. Нагрузка показана по наиболее загруженной фазе.</p>
 </div>`;
}
function deviceRow(r,t,blocked=false){
 const auto=isCategory(t.mode)&&r.role!=='feeder';
 const field=readField(t.devices,r.id),id=r.id;
 const phase=r.poles<3?`<select class="th-phase" aria-label="Фаза ${E(r.name)}" data-th-field="phase" data-area="devices" data-id="${E(id)}">${['L1','L2','L3'].map((ph,i)=>`<option ${i===r.polesAt[0]?'selected':''}>${ph}</option>`).join('')}</select>`:'';
 const neutral=!auto&&r.poles===4?`<small>N, А</small>${input('neutralA',r.neutralAllowance?null:r.neutralA,fmt(r.amps[3]),'Ток нейтрали '+r.name,{id,area:'devices'})}`:'';
 const nominal=field.signature&&field.signature!==r.signature?null:field.watts;
 return `<td><b>${E(r.name)}</b> <span class="th-id">${E(r.frame)} · ${r.poles}P</span><small>${E(r.ref||'Нет артикула')}</small></td>
 <td>${fmt(r.rated)}${phase}</td><td>${auto?'<b data-th-auto>'+fmt(r.currentA)+'</b><small>Расчёт</small>':input('currentA',r.manualA,fmt(r.currentA),'Рабочий ток '+r.name,{id,area:'devices'})}${neutral}</td>
 <td>${fmt(r.ratedW,3)}</td><td class="th-w">${wat(r.w)}</td>
 <td><details><summary>Параметры</summary>
 ${r.rMohm!==null?`<small>R полюса: ${fmt(r.rMohm,5)} мОм</small>`:''}
 <small>L1 / L2 / L3 / N: ${phaseText(r.amps)} А</small>
 <label>Своё Pном, Вт за аппарат${input('watts',nominal,'По базе','Потери при In для '+r.name,{id,area:'devices',min:.000001})}</label>
 </details>${blocked?'':flags(r)}</td>`;
}
function readField(obj,key){return obj&&Object.hasOwn(obj,key)?obj[key]??{}:{}}
function wireRow(r,t){
 const id=r.id.slice(5),v=readField(t.devices,id),lead=r.kind==='lead';
 return `<td><b>${E(r.name)}</b></td>
 <td>${lead?input('leadMm',v.leadMm,'Длина','Длина одного пути, мм',{id,area:'devices',min:.000001}):fmt(r.lengthMm)}</td>
 <td>${lead?input('leadMm2',v.leadMm2,'Сечение','Сечение пути, мм²',{id,area:'devices',min:.000001}):fmt(r.areaMm2)}<small>${E(r.layout)}</small></td>
 <td><span>${phaseText(r.amps)}</span></td><td>${fmt(r.rMicro,4)}</td><td class="th-w">${wat(r.w)}</td>
 <td>${flags(r)}${r.terminalReview?'<div class="th-flag" data-th-terminal-review>'+E(r.terminalReview)+'</div>':''}</td>`;
}
function jointRow(r,t){
 const id=r.id,v=readField(t.joints,id);
 return `<td><b>${E(r.name)}</b></td>
 <td>${input('count',v.count,r.count,'Число стыков на путь '+r.name,{id,area:'joints',step:1,max:1000})}</td>
 <td>${r.terminal?'<small>Вывод аппарата</small>':select('kind',v.kind??'','Тип соединения '+r.name,{'':'Как в проекте',...jointChoices},id)}
 ${input('rMicro',v.rMicro,fmt(r.rMicro,4),'Добавочное сопротивление стыка '+r.name,{id,area:'joints',min:r.kind==='welded'?0:.000001,max:1e6})}${r.estimated&&r.count?'<small>Проектное R, не измерено</small>':''}${flags(r)}</td>
 <td><span>${phaseText(r.amps)}</span></td><td class="th-w">${wat(r.w)}</td>`;
}
function panelRow(c,t){
 const v=readField(t.panels,c.id);
 return `<td>${c.deviceCount}</td><td>${wat(c.devicesW)}</td><td>${wat(c.copperW)}</td><td>${wat(c.contactsW)}</td>
 <td>${c.id?input('auxW',v.auxW,'—','Доп. потери с учётом PM, Вт · колонна '+c.n,{id:c.id,area:'panels'}):'—'}${c.meterW?`<small>PM: до ${fmt(c.meterW)} Вт учтено</small>`:''}</td>
 <td class="th-w">${wat(c.knownW)}</td><td>${c.missing?'Не заполнено: '+c.missing:'—'}</td>`;
}

const headers={
 devices:['Позиция / артикул','In, А','Iраб, А','Pном, Вт','Pраб, Вт','Параметры'],
 wires:['Путь','L, мм','S, мм²','L1 / L2 / L3 / N, А','R, мкОм','P, Вт','Трасса'],
 joints:['Место','На путь, шт.','R, мкОм','L1 / L2 / L3 / N, А','P, Вт'],
 panels:['Аппаратов','Апп., Вт','Медь, Вт','Стыки, Вт','Доп., Вт','Сумма, Вт','Статус']
};
const notes={
 devices:'Iраб задаётся на фазу. Изменение тока отходящей или процента в режиме 100% переключает на заданные токи. Выбор 100% не стирает ручные значения. Чтобы вернуть автоматический расчёт, очистите поле. Для ручной замены паспортных потерь раскройте источник.',
 wires:'Длина по оси трассы для одного пути. Сечение уже включает параллельные полосы, не умножайте его повторно. Для отсутствующих подводов задайте длину и сечение одного пути.',
 joints:'Укажите сопротивление одного внешнего стыка на путь в мкОм. Общий сценарий можно заменить в каждой строке. Ноль в количестве означает отсутствие стыка.',
 panels:'Дополнительные потери в ваттах: укажите сумму по колонне, включая питание PM, БП, контакторы, приводы, ТТ и прочие элементы. Питание PM в этой сумме учтётся один раз. Не включайте повторно силовые полюса.'
};
const rowRender={devices:deviceRow,wires:wireRow,joints:jointRow,panels:panelRow};
const panelLabel=c=>c?.n?'Панель '+c.n:'Вне панелей';
const badge=(label,k)=>`<span class="th-key"><i style="background:${colors[k]}"></i>${label}</span>`;
function draw(m,state,project){
 const {total:z,settings:t,sections,issues,comparison:q}=m,tab=state.tab;
 const category=isCategory(t.mode),blocked=!!m.blockedReason;
 const choices={peak:'100% каждой отходящей',custom:'Заданные токи',balanced:'По доступному току ввода'};
 if(category||project?.settings?.scheme==='two-tie')Object.assign(choices,categoryModes);
 const peak=t.mode==='peak',label=category?categoryModes[t.mode]:peak?'Отходящие 100%':t.mode==='custom'?'Заданные токи':'В пределах ввода';
 const scenario=(w,complete)=>wat(w)+' Вт'+(complete?'':' · учтено');
 const max=Math.max(.001,...m.panels.map(c=>c.knownW??0));
 const picked=m.panels.find(c=>c.id===state.filter);
 const overloaded=sections.filter(s=>s.source&&!s.coincident);
 const through=picked?[...m.wires.filter(r=>r.panelId===picked.id&&r.kind==='main'),
  ...m.joints.filter(r=>r.panelId===picked.id&&r.id.startsWith('cross:'))]:[];
 const throughW=through.filter(r=>r.w!==null).reduce((a,r)=>a+r.w,0);
 const downstream=picked?.knownW==null?null:Math.max(0,picked.knownW-throughW);
 const list=m[tab].filter(r=>(!picked||(tab==='panels'?r.id:r.panelId)===picked.id)&&
  (!state.only||(tab==='panels'?r.missing:r.w===null)));
 const unresolved=m.devices.filter(d=>d.w===null).length,unresolvedR=m.joints.filter(r=>r.w===null).length,
  missingCu=m.wires.filter(r=>r.w===null).length,missingAux=m.auxiliaries.filter(r=>r.w===null).length;
 const detail=[[unresolved,'Аппараты без P'],[unresolvedR,'Стыки без R'],[missingCu,'Подводы без размеров'],[missingAux,'Колонны без доп. потерь']].filter(v=>v[0]).map(([n,k])=>k+': '+n);
 return `<div class="th-root"><style>${sty}</style>
 <div class="th-head"><div><div class="th-kicker">Тепловыделение · НКУ</div><h2>Баланс потерь мощности</h2></div>
 <button type="button" class="primary" data-th-csv>Скачать расчёт CSV</button></div>
 ${blocked?'<div class="th-notice" role="alert" data-th-blocked><b>Нет расчёта.</b> '+E(m.blockedReason)+'</div>':`<div class="th-kpis"><div class="th-kpi th-total"><span>${label}</span><strong>${wat(z.knownW)} <em>Вт</em></strong><small>${z.complete?'Суммарные потери':'Учтённые потери'}</small></div>
 ${Object.keys(lab).map((k,i)=>`<div class="th-kpi">${badge(lab[k],k)}<strong>${wat(z[k])} <em>Вт</em></strong><small>${['Позиций: '+m.devices.length,'Участков: '+m.wires.length,'Групп: '+m.joints.length,'Колонн: '+m.auxiliaries.filter(r=>r.kind!=='meter').length][i]}</small></div>`).join('')}</div>
 <div class="th-guide"><div class="th-compare">
 <span>Все отходящие при 100% In: <b>${scenario(q.peakW,q.peakComplete)}</b></span>
 <span>С учётом ввода (${fmt(t.requestedPct)}%): <b>${scenario(q.balancedW,q.balancedComplete)}</b></span></div>
 </div>
 ${overloaded.length?'<div class="th-notice" role="status"><b>'+(peak?'100% отходящих не являются одновременной нагрузкой':'Нагрузка выше предела ввода')+'</b>. '+
  overloaded.map(s=>'Секция '+E(s.section)+': '+fmt(s.demandA)+' А при доступных '+fmt(s.limit)+' А').join(' · ')+
  (peak?'. Для оценки общего нагрева щита сравните с режимом «По доступному току ввода».':'')+'</div>':''}
 ${!z.count?'<div class="th-notice">Добавьте аппараты на схему и выполните компоновку НКУ.</div>':
 detail.length?`<div class="th-notice" role="status"><b>Для расчёта заполните:</b> ${detail.join(' · ')}</div>`:''}
 `}
 <div class="th-controls">
 <label>Расчёт в таблицах${select('mode',t.mode,'Сценарий тока',choices)}</label>
 <label>Загрузка отходящих, %${input('loadPct',t.loadPct,'100','Загрузка отходящих, %',{max:100})}</label>
 <label>Температура меди, °C${input('temperature',t.temperature,'70','Температура меди, °C',{min:-50,max:200})}</label>
 <label>Коэффициент Rас/Rdc${input('kAC',t.kAC,'1','Коэффициент AC для меди',{min:1,max:10})}</label>
 </div>
 ${blocked?'':category?categoryBalance(m):`<p>${sections.map(s=>`<b>Секция ${E(s.section)}</b> · ${E(s.source??'нет ввода')} · запрос ${fmt(s.demandA)} А / предел ${fmt(s.limit)} А · авто ${fmt(s.loadPct)} % In · L1 / L2 / L3 / N: ${phaseText(s.amps)} А`).join('<br>')}</p>
 `}
 <details class="th-guide" ${tab==='joints'?'open':''}><summary>Сопротивление стыков · ${t.jointUOhm!==null?'единое '+fmt(t.jointUOhm,4)+' мкОм':jointChoices[t.jointKind]}</summary>
 <div class="th-controls">
 <label>Соединения шин${select('jointKind',t.jointKind,'Тип соединений шин',jointChoices)}</label>
 <label>Разъёмный, мкОм${input('boltedUOhm',t.boltedUOhm,'По току In','Оценка R разъёмного стыка, мкОм',{min:.000001,max:1e6})}</label>
 <label>Сварка сверх Cu, мкОм${input('weldedUOhm',t.weldedUOhm,'0','Добавка к сопротивлению меди, мкОм',{max:1e6})}</label>
 <label>Вес большего R, %${input('upperShare',t.upperShare,'75','Для смешанного варианта, от 50 до 100 %',{min:50,max:100})}</label>
 <label>Единое R, мкОм${input('jointUOhm',t.jointUOhm,'По типу','Общее R всех стыков, выше приоритета типа',{min:.000001,max:1e6})}</label>
 </div>
 </details>
 ${blocked?'':`<div class="th-head th-subhead"><h3>Распределение по колоннам</h3>${picked?' <button type="button" data-th-reset>Показать все</button>':''}</div>
 <div class="th-panel-grid">${m.panels.map((c,i)=>`<button type="button" class="th-panel" data-th-panel="${i}" aria-pressed="${picked===c}">
 <span>${panelLabel(c)}</span><b>${wat(c.knownW)} Вт</b><small>${c.deviceCount} ап. · ${c.missing?'Не заполнено: '+c.missing:'Потери'}</small>
 <span class="th-bar">${Object.keys(lab).map(k=>`<i title="${lab[k]}: ${fmt(c[k])} Вт" style="background:${colors[k]};width:${100*(c[k]??0)/max}%"></i>`).join('')}</span></button>`).join('')}</div>
 <div class="th-nav">${Object.entries(tabs).map(([k,v])=>`<button type="button" data-th-tab="${k}" aria-pressed="${tab===k}">${v} <b>${m[k].length}</b></button>`).join('')}
 <label class="th-issue-toggle"><input type="checkbox" data-th-issues ${state.only?'checked':''}>Только незаполненные</label></div>
 ${picked?'<div class="th-guide th-panel-balance"><b>'+panelLabel(picked)+'</b> · '+
  'Главная шина через панель и её межпанельные стыки: <b>'+wat(throughW)+' Вт</b> · '+
  'Аппараты, местные пути и прочие потери: <b>'+wat(downstream)+' Вт</b>.'+
  (through.some(r=>r.w===null)?' В транзите есть участки без данных.':'')+
  (picked.missing?' Сумма неполная.':'')+'</div>':''}
 `}
 <div class="th-table-wrap"><table><thead><tr><th>Колонна</th>${headers[tab].map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>
 ${list.map(r=>{const c=tab==='panels'?r:m.panels.find(x=>x.id===r.panelId);return `<tr><td><b>${c?.n??'—'}</b></td>${rowRender[tab](r,t,blocked)}</tr>`}).join('')||
 `<tr><td colspan="${headers[tab].length+1}">${state.only?'Все данные заполнены.':'Нет строк для выбранных условий.'}</td></tr>`}
 </tbody></table></div>
 </div>`;
}
export function thermalHtml(project){return draw(thermalModel(project),{tab:'devices'},project)}
const remembered=new WeakMap();
export function renderThermal(surface,project,{change,download}={}){
 const previous=remembered.get(surface);
 const state=previous?.project===project?previous:{project,tab:'devices',only:false,filter:undefined};
 remembered.set(surface,state);
 const m=thermalModel(project);
 if(!m.panels.some(c=>c.id===state.filter))state.filter=undefined;
 if(m.blockedReason)Object.assign(state,{tab:'devices',only:false,filter:undefined});
 surface.innerHTML=draw(m,state,project);
 if(!surface.querySelectorAll)return m;
 const on=(selector,type,cb)=>surface.querySelectorAll(selector).forEach(el=>el[type]=()=>cb(el));
 const again=()=>renderThermal(surface,project,{change,download});
 const scroll=surface.querySelector('.th-table-wrap:not(.th-flow-table)');
 if(state.restore&&scroll){
  surface.scrollTop=state.restore.top;scroll.scrollTop=state.restore.y;scroll.scrollLeft=state.restore.x;
  state.restore=null;
 }
 on('[data-th-tab]','onclick',el=>{state.tab=el.dataset.thTab;again()});
 on('[data-th-panel]','onclick',el=>{const id=m.panels[+el.dataset.thPanel].id;state.filter=state.filter===id?undefined:id;again()});
 on('[data-th-reset]','onclick',()=>{state.filter=undefined;again()});
 on('[data-th-issues]','onchange',el=>{state.only=el.checked;again()});
 on('[data-th-csv]','onclick',()=>download?.('Тепловыделение НКУ.csv',thermalCsv(project),'text/csv;charset=utf-8'));
 on('[data-th-field]','onchange',el=>{
  if(el.reportValidity&&!el.reportValidity())return;
  const {area,id,thField:key}=el.dataset;
  const value=el.value===''?null:['phase','mode','jointKind','kind'].includes(key)?el.value:Number(el.value);
  const update=p=>{
   const t=p.thermal&&typeof p.thermal==='object'&&!Array.isArray(p.thermal)?{...p.thermal}:{};
   const row=area==='settings'?t:{...readField(t[area],id)};
   if(value===null)delete row[key];else row[key]=value;
   if(!isCategory(t.mode??m.settings.mode)&&(t.mode??m.settings.mode)!=='balanced'&&(key==='loadPct'||(key==='currentA'&&m.devices.find(r=>r.id===id)?.role==='feeder')))t.mode='custom';
   if(key==='watts')row.signature=m.devices.find(r=>r.id===id)?.signature;
   if(area!=='settings')t[area]={...t[area],[id]:row};
   p.thermal=t;
  };
  state.restore={top:surface.scrollTop,y:scroll?.scrollTop??0,x:scroll?.scrollLeft??0};
  if(change)change(update);else{update(project);again()}
 });
 return m;
}

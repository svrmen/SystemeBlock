import {thermalModel,thermalCsv,sources} from './thermal-model.mjs';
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
const captions={table:'Таблица P',catalog:'По каталогу',resistance:'По R полюса',manual:'Ручное P',missing:'Нет данных'};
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
const flags=r=>r.flags.length?`<div class="th-flag">${r.flags.map(E).join('<br>')}</div>`:'';
function deviceRow(r,t){
 const field=readField(t.devices,r.id),id=r.id;
 const phase=r.poles<3?`<select class="th-phase" aria-label="Фаза ${E(r.name)}" data-th-field="phase" data-area="devices" data-id="${E(id)}">${['L1','L2','L3'].map((ph,i)=>`<option ${i===r.polesAt[0]?'selected':''}>${ph}</option>`).join('')}</select>`:'';
 const neutral=r.poles===4?`<small>N, А</small>${input('neutralA',r.neutralAllowance?null:r.neutralA,fmt(r.amps[3]),'Ток нейтрали '+r.name,{id,area:'devices'})}`:'';
 const nominal=field.signature&&field.signature!==r.signature?null:field.watts;
 return `<td><b>${E(r.name)}</b> <span class="th-id">${E(id)} · ${E(r.frame)} · ${r.poles}P</span><small>${E(r.ref||'Нет артикула')}</small></td>
 <td>${fmt(r.rated)}${phase}</td><td>${input('currentA',r.manualA,fmt(r.currentA),'Рабочий ток '+r.name,{id,area:'devices'})}${neutral}<small>${E(r.basis)}</small></td>
 <td>${fmt(r.ratedW,3)}<small>${E(captions[r.mode])}</small></td><td class="th-w">${wat(r.w)}</td>
 <td><details><summary>${E(r.tableCell||r.rSource||r.catalogSource||'Данные')} · изменить</summary>
 <small>${E(r.source)}</small>${r.catalogW!==null?`<small>${E(r.catalogSource)}: ${fmt(r.catalogW)} Вт</small>`:''}
 ${r.rMohm!==null?`<small>R полюса: ${fmt(r.rMohm,5)} мОм · ${E(r.rSource)}</small>`:''}
 <small>L1 / L2 / L3 / N: ${phaseText(r.amps)} А</small>
 <label>Своё Pном, Вт за аппарат${input('watts',nominal,'По базе','Потери при In для '+r.name,{id,area:'devices',min:.000001})}</label>
 </details>${flags(r)}</td>`;
}
function readField(obj,key){return obj&&Object.hasOwn(obj,key)?obj[key]??{}:{}}
function wireRow(r,t){
 const id=r.id.slice(5),v=readField(t.devices,id),lead=r.kind==='lead';
 return `<td><b>${E(r.name)}</b><small>${E(r.id)}</small></td>
 <td>${lead?input('leadMm',v.leadMm,'Длина','Длина одного пути, мм',{id,area:'devices',min:.000001}):fmt(r.lengthMm)}</td>
 <td>${lead?input('leadMm2',v.leadMm2,'Сечение','Сечение пути, мм²',{id,area:'devices',min:.000001}):fmt(r.areaMm2)}<small>${E(r.layout)}</small></td>
 <td><span>${phaseText(r.amps)}</span></td><td>${fmt(r.rMicro,4)}</td><td class="th-w">${wat(r.w)}</td>
 <td><details><summary>Участок</summary><small>${E(r.source)}</small></details>${flags(r)}</td>`;
}
function jointRow(r,t){
 const id=r.id,v=readField(t.joints,id);
 return `<td><b>${E(r.name)}</b><small>${E(r.source)}</small></td>
 <td>${input('count',v.count,r.count,'Число стыков на путь '+r.name,{id,area:'joints',step:1,max:1000})}</td>
 <td>${r.terminal?'<small>Вывод аппарата</small>':select('kind',v.kind??'','Тип соединения '+r.name,{'':'Как в проекте',...jointChoices},id)}
 ${input('rMicro',v.rMicro,fmt(r.rMicro,4),'Добавочное сопротивление стыка '+r.name,{id,area:'joints',min:r.kind==='welded'?0:.000001,max:1e6})}${flags(r)}</td>
 <td><span>${phaseText(r.amps)}</span></td><td class="th-w">${wat(r.w)}</td>`;
}
function panelRow(c,t){
 const v=readField(t.panels,c.id);
 return `<td>${c.deviceCount}</td><td>${wat(c.devicesW)}</td><td>${wat(c.copperW)}</td><td>${wat(c.contactsW)}</td>
 <td>${c.id?input('auxW',v.auxW,'—','Доп. потери, включая PM, Вт · колонна '+c.n,{id:c.id,area:'panels'}):'—'}${c.meterW?`<small>PM: до ${fmt(c.meterW)} Вт учтено</small>`:''}</td>
 <td class="th-w">${wat(c.knownW)}</td><td>${c.warnings?`<span class="th-warn">Проверить: ${c.warnings}</span>`:'Сценарий'}</td>`;
}

const headers={
 devices:['Позиция / артикул','In, А','Iраб, А','Pном, Вт','Pраб, Вт','Источник / данные'],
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
function draw(m,state){
 const {total:z,settings:t,sections,issues,comparison:q}=m,tab=state.tab;
 const peak=t.mode==='peak',label=peak?'Отходящие 100%':t.mode==='custom'?'Заданные токи':'В пределах ввода';
 const scenario=(w,complete)=>wat(w)+' Вт'+(complete?'':' · неполно');
 const max=Math.max(.001,...m.panels.map(c=>c.knownW??0));
 const picked=m.panels.find(c=>c.id===state.filter);
 const list=m[tab].filter(r=>(!picked||(tab==='panels'?r.id:r.panelId)===picked.id)&&
  (!state.only||(tab==='panels'?r.warnings:r.flags.length)));
 const mode=z.complete?'Расчётный сценарий':'Неполный расчёт';
 const unresolved=m.devices.filter(d=>d.w===null).length,unresolvedR=m.joints.filter(r=>r.w===null).length,
  missingCu=m.wires.filter(r=>r.w===null).length,missingAux=m.auxiliaries.filter(r=>r.w===null).length;
 const detail=[[unresolved,'Аппараты без P'],[unresolvedR,'Стыки без R'],[missingCu,'Подводы без размеров'],[missingAux,'Колонны без доп. потерь']].filter(v=>v[0]).map(([n,k])=>k+': '+n);
 if(z.warnings>z.missing)detail.push('Другие строки для проверки: '+(z.warnings-z.missing));
 return `<div class="th-root"><style>${sty}</style>
 <div class="th-head"><div><div class="th-kicker">Тепловыделение · НКУ</div><h2>Баланс потерь мощности</h2></div>
 <button type="button" class="primary" data-th-csv>Скачать расчёт CSV</button></div>
 <div class="th-kpis"><div class="th-kpi th-total"><span>${label}</span><strong>${wat(z.knownW)} <em>Вт</em></strong><small>${mode} · учтено</small></div>
 ${Object.keys(lab).map((k,i)=>`<div class="th-kpi">${badge(lab[k],k)}<strong>${wat(z[k])} <em>Вт</em></strong><small>${['Позиций: '+m.devices.length,'Участков: '+m.wires.length,'Групп: '+m.joints.length,'Колонн: '+m.auxiliaries.filter(r=>r.kind!=='meter').length][i]}</small></div>`).join('')}</div>
 <div class="th-guide"><div class="th-compare">
 <span>Все отходящие при 100% In: <b>${scenario(q.peakW,q.peakComplete)}</b></span>
 <span>С учётом ввода (${fmt(t.requestedPct)}%): <b>${scenario(q.balancedW,q.balancedComplete)}</b></span></div>
 <p>${q.manual?'Ручных токов отходящих вне 100%: '+q.manual+'. ':' '}${q.limited.length?'Нельзя одновременно загрузить все линии в секциях: '+q.limited.map(E).join(', ')+'. ':''}Для вентиляции показана сумма по отдельным нагрузкам, а не одновременный максимум. Сценарии не складывают. До подбора вентиляции подтвердите исходные данные. Запас на вентиляцию не добавлен.</p>
 ${m.meters.length?`<p><b>PM5302:</b> ${m.meters.length} шт., питание до ${fmt(m.meters.reduce((s,d)=>s+d.w,0))} Вт суммарно учтено. Входы в В·А не пересчитаны в Вт. Потери ТТ и остальной автоматики укажите в колоннах. <a target="_blank" rel="noopener noreferrer" href="https://static.systeme.ru/catalog/docs/56459802.pdf#page=120">РЭ, с. 120</a>.</p>`:''}</div>
 ${!z.count?'<div class="th-notice">Добавьте аппараты на схему и выполните компоновку НКУ.</div>':
 !z.complete?`<div class="th-notice" role="status"><b>Неполный расчёт.</b> Прочерк не означает нулевые потери. ${detail.join(' · ')}
 ${issues.length?'<br>'+issues.map(E).join('<br>'):''}</div>`:''}
 <div class="th-controls">
 <label>Расчёт в таблицах${select('mode',t.mode,'Сценарий тока',{peak:'100% каждой отходящей',custom:'Заданные токи',balanced:'По доступному току ввода'})}</label>
 <label>Загрузка отходящих, %${input('loadPct',t.loadPct,'100','Загрузка отходящих, %',{max:100})}</label>
 <label>Температура меди, °C${input('temperature',t.temperature,'70','Температура меди, °C',{min:-50,max:200})}</label>
 <label>Коэффициент Rас/Rdc${input('kAC',t.kAC,'1','Коэффициент AC для меди',{min:1,max:10})}</label>
 </div>
 <p>${sections.map(s=>`<b>Секция ${E(s.section)}</b> · ${E(s.source??'нет ввода')} · запрос ${fmt(s.demandA)} А / предел ${fmt(s.limit)} А · авто ${fmt(s.loadPct)} % In · L1 / L2 / L3 / N: ${phaseText(s.amps)} А`).join('<br>')}</p>
 <p>${t.mode!=='balanced'?'Для каждой отходящей линии принят её ток без понижения из-за других линий. Ток ввода и общих шин ограничен отдельно.':'Нагрузка автоматических строк снижена пропорционально, если её сумма превышает доступный ток. Это один из режимов, не поиск наихудшей комбинации.'} Для двух вводов нет автоматического деления пополам. Работа при АВР и перенос нагрузки на резервный ввод требуют отдельного расчёта.</p>
 <details class="th-guide" ${tab==='joints'?'open':''}><summary>Сопротивление стыков · ${t.jointUOhm!==null?'единое '+fmt(t.jointUOhm,4)+' мкОм':jointChoices[t.jointKind]}</summary>
 <div class="th-controls">
 <label>Соединения шин${select('jointKind',t.jointKind,'Тип соединений шин',jointChoices)}</label>
 <label>Разъёмный, мкОм${input('boltedUOhm',t.boltedUOhm,'По току In','Оценка R разъёмного стыка, мкОм',{min:.000001,max:1e6})}</label>
 <label>Сварка сверх Cu, мкОм${input('weldedUOhm',t.weldedUOhm,'0','Добавка к сопротивлению меди, мкОм',{max:1e6})}</label>
 <label>Вес большего R, %${input('upperShare',t.upperShare,'75','Для смешанного варианта, от 50 до 100 %',{min:50,max:100})}</label>
 <label>Единое R, мкОм${input('jointUOhm',t.jointUOhm,'По типу','Общее R всех стыков, выше приоритета типа',{min:.000001,max:1e6})}</label>
 </div>
 <p>Сначала R в строке, затем единое R, затем оценка по типу. Чтобы вернуть расчёт, очистите ручные поля. Вывод аппарата разъёмный, даже если шины сварены. Неизвестный тип шин по умолчанию: ${fmt(t.upperShare)}% большего R + ${fmt(100-t.upperShare)}% меньшего. Это запас проекта, не норма. На вкладке «Стыки» укажите тип и R каждого соединения по протоколу или паспорту.</p>
 </details>
 <div class="th-head th-subhead"><h3>Распределение по колоннам</h3>${picked?' <button type="button" data-th-reset>Показать все</button>':''}</div>
 <div class="th-panel-grid">${m.panels.map((c,i)=>`<button type="button" class="th-panel" data-th-panel="${i}" aria-pressed="${picked===c}">
 <span>${panelLabel(c)} · ${E(c.id??'—')}</span><b>${wat(c.knownW)} Вт</b><small>${c.deviceCount} ап. · ${c.warnings?'Проверить: '+c.warnings:'Сценарий'}</small>
 <span class="th-bar">${Object.keys(lab).map(k=>`<i title="${lab[k]}: ${fmt(c[k])} Вт" style="background:${colors[k]};width:${100*(c[k]??0)/max}%"></i>`).join('')}</span></button>`).join('')}</div>
 <div class="th-nav">${Object.entries(tabs).map(([k,v])=>`<button type="button" data-th-tab="${k}" aria-pressed="${tab===k}">${v} <b>${m[k].length}</b></button>`).join('')}
 <label class="th-issue-toggle"><input type="checkbox" data-th-issues ${state.only?'checked':''}>Только замечания</label></div>
 <p>${picked?'<b>'+panelLabel(picked)+' · </b>':''}${notes[tab]}</p>
 <div class="th-table-wrap"><table><thead><tr><th>Колонна</th>${headers[tab].map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>
 ${list.map(r=>{const c=tab==='panels'?r:m.panels.find(x=>x.id===r.panelId);return `<tr><td><b>${c?.n??'—'}</b><small>${E(c?.id??'Вне НКУ')}</small></td>${rowRender[tab](r,t)}</tr>`}).join('')||
 `<tr><td colspan="${headers[tab].length+1}">${state.only?'Нет замечаний по фильтру.':'Нет строк для выбранных условий.'}</td></tr>`}
 </tbody></table></div>
 <details class="th-guide"><summary>Формулы, источники и ограничения</summary><div class="th-method">
 <p><b>Токи.</b> Нормальная схема: по одному активному вводу на секцию, секционный и резервные разомкнуты. Заданные вручную токи сохраняются; в режиме 100% ручной ток фаз отходящих не используется. Для отходящих 4P при отсутствии заданного тока N в этом режиме добавлен его независимый максимум In. По умолчанию берётся сумма независимых потерь отходящих при 100% In. Для общих участков ток ограничен номиналами ввода, главной шины и пакета. В режиме «По доступному току» остаток доступного тока ввода и главной шины распределён пропорционально In с общим для секции коэффициентом по наиболее загруженной фазе. Приоритет ручного тока; 0 А означает отключение. Для 1P и 2P по умолчанию фазы чередуются, 2P принят за L–N. Сумма токов внутри фазы арифметическая; N по векторной сумме однофазных нагрузок при равных cos φ плюс заданные токи N четырёхполюсных линий. Гармоники, параллельный ввод и переходы АВР не моделируются.</p>
 <p><b>Аппараты.</b> Сначала выбирается P по точному артикулу из «${sources.heat}» (Лист2, столбец C). Затем ${sources.acb} и Sheet1!E либо ${sources.ccb} для соответствующего исполнения. Pраб ≈ Pном × ΣI² / (n × In²). Для воздушного ACB паспортное P дано за весь аппарат, базовый режим — 3 фазы, без повторного умножения. Для CCB используется мощность полюса × число полюсов. При токе ниже In это инженерная оценка с неизменным эквивалентным сопротивлением. Для втычного CCB дополнительные потери разъёмных контактов нужно подтвердить отдельно.</p>
 <p><b>Если нет P:</b> P = ΣI² · Rпол / 1000, где Rпол в мОм из «${sources.active}» (Sheet1!G); X и полное сопротивление из «${sources.energy}» (АВ SE!J) не добавляются. При наличии P сопротивление приведено только справочно. Внутренние контакты вторично не учитываются.</p>
 <p><b>Медь.</b> R = (1/58) × [1 + 0,00393 × (T − 20)] × L / S × kAC, Ом; L в метрах, S — суммарное сечение полос на фазу, мм². P = ΣI² × R для параллельного пакета. Сечения: ${sources.bus}. Одна осевая трасса вместо объёмных граней; общие отрезки одного пути учитываются однократно. Ток шины меняется в точках отвода, при отсутствии вывода используется ближайший стояк секции. Перемычки по проектной оси, без припуска на изгиб и реальную длину терминалов. Неуказанные участки и подводы не считаются нулём. kAC = 1 — без поверхностного эффекта и эффекта близости.</p>
 <p><b>Стыки.</b> P = ΣI² × n × Rстыка / 10⁶, где R — мкОм одного эквивалентного стыка пакета на путь, n — число последовательных соединений. По умолчанию два вывода на полюс, ответвление к шине, стыки пакетов на границах и отводах. Число уточняется по монтажному чертежу. Используется добавочное сопротивление сверх уже учтённой длины меди.</p>
 <p><b>Разъёмные.</b> Проектный ориентир для болтового контакта: амплитуда падения 10 мВ на синусоиде. R ≈ 10 000 / (√2 × In) мкОм, In — действующий номинал аппарата или пакета. При 2 000 А это 3,54 мкОм. <a target="_blank" rel="noopener noreferrer" href="https://restservice.epri.com/publicdownload/000000003002011484/0/Product#page=36">EPRI, табл. 3-1</a> даёт примеры 500–3 000 А. На выводах и вне этого диапазона это экстраполяция, не характеристика изделия и не критерий приёмки.</p>
 <p><b>Сварка Cu–Cu.</b> Для сплошного стыкового шва в теоретическом приближении проводник непрерывен, добавка 0 мкОм. Сопротивление самой меди остаётся в расчёте. Это не гарантия качества сварки. <a target="_blank" rel="noopener noreferrer" href="https://www.kupfer.de/wp-content/uploads/2019/11/Copper-for-Busbars.pdf#page=91">CDA, Copper for Busbars, §6.2–6.3</a>. <a target="_blank" rel="noopener noreferrer" href="https://protect.gost.ru/gost/details/8e75ee1c-dc50-4b8b-a2cc-9f175c694d48">ГОСТ 10434-82, п. 2.3.1</a> сравнивает сопротивление с проводником той же длины и не задаёт универсальное число мкОм.</p>
 <p>Сумма относится к перечисленным элементам. Проводка, электроника и катушки вне их границ добавляются отдельно. Расчёт в ваттах не определяет температуру внутри шкафа, соответствие испытаниям, допустимый ток или условия вентиляции. Оценка превышения температуры выполняется отдельно с проверкой применимости методики.</p>
 <p>Справочно: <a target="_blank" rel="noopener noreferrer" href="https://nvlpubs.nist.gov/nistpubs/Legacy/hb/nbshandbook100.pdf#page=14">NBS Handbook 100 · медь</a> · <a target="_blank" rel="noopener noreferrer" href="https://webstore.iec.ch/en/publication/32338">IEC 61439-1</a> · <a target="_blank" rel="noopener noreferrer" href="https://webstore.iec.ch/en/publication/30043">IEC 61439-2</a> · <a target="_blank" rel="noopener noreferrer" href="https://webstore.iec.ch/en/publication/66007">IEC TR 60890</a>.</p>
 </div></details></div>`;
}
export function thermalHtml(project){return draw(thermalModel(project),{tab:'devices'})}
const remembered=new WeakMap();
export function renderThermal(surface,project,{change,download}={}){
 const previous=remembered.get(surface);
 const state=previous?.project===project?previous:{project,tab:'devices',only:false,filter:undefined};
 remembered.set(surface,state);
 const m=thermalModel(project);
 if(!m.panels.some(c=>c.id===state.filter))state.filter=undefined;
 surface.innerHTML=draw(m,state);
 if(!surface.querySelectorAll)return m;
 const on=(selector,type,cb)=>surface.querySelectorAll(selector).forEach(el=>el[type]=()=>cb(el));
 const again=()=>renderThermal(surface,project,{change,download});
 const scroll=surface.querySelector('.th-table-wrap');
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
   if(t.mode!=='balanced'&&(key==='loadPct'||(key==='currentA'&&m.devices.find(r=>r.id===id)?.role==='feeder')))t.mode='custom';
   if(key==='watts')row.signature=m.devices.find(r=>r.id===id)?.signature;
   if(area!=='settings')t[area]={...t[area],[id]:row};
   p.thermal=t;
  };
  state.restore={top:surface.scrollTop,y:scroll?.scrollTop??0,x:scroll?.scrollLeft??0};
  if(change)change(update);else{update(project);again()}
 });
 return m;
}

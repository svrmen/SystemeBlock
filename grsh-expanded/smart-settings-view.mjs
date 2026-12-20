import {escape as E} from './drawing.mjs';
import {planSmartNetwork} from './smart-network.mjs';
import {applySmartMeasurements} from './smart-measurement.mjs';
import {maximumSignalProfile,resolveModularContacts} from './smart-modular.mjs';

const select=(key,label,value,disabled=false)=>'<option value="'+E(key)+'"'+(key===value?' selected':'')+(disabled?' disabled':'')+'>'+E(label)+'</option>';
const list=rows=>'<ul>'+rows.map(v=>'<li>'+E(v)+'</li>').join('')+'</ul>';
const textList=(title,rows)=>rows?.length?'<div><b>'+E(title)+'</b>'+list(rows)+'</div>':'';
const statusLabel={existing:'Назначено в проекте',assigned:'Назначено в проекте',proposed:'Предложено · проверить',estimate:'Предложено · проверить',missing:'Не назначено',unresolved:'Требует решения',conflict:'Неоднозначное назначение',absent:'Не выбран',overload:'Превышено',overflow:'Превышено',capacity:'Проверить нагрузку'};
function profile(project,model,graph){return graph.avrProfile??graph.avr??model.avrProfile??{enabled:Boolean(project.settings.avr),controllers:[],warnings:[]};}
const avrTypes=['s250','sr1','sr2','b107','b159'];
const controllerOptions=(p,m,a)=>a.controllers?.length?a.controllers:
 (m.extras??[]).filter(e=>e.id&&e.active!==false&&e.qty===1&&avrTypes.includes(e.type)).map(e=>({id:e.id,type:e.type,label:e.spec?.name??e.type,panelId:e.panelId,qty:e.qty}));
const portFormat=v=>typeof v==='number'?'P'+v:v||'—';
const state=r=>statusLabel[r.status]??r.status??'Проверить';
const reasons={invalid:'Проверить состав устройств',missingIfm:'Нет места для IFM',invalidIfm:'IFM или группа не согласованы',
 conflicts:'Разные ручные назначения в одной колонне',capacity:'Запас выводит сегмент за предел 32 узлов',cable:'Проверить длину RS-485',
 invalidGateway:'Шлюз не найден или недоступен',ambiguous:'Выбрать шлюз явно',gatewayCapacity:'На шлюзе не хватает отдельных портов',
 portConflict:'Две колонки претендуют на один порт',orphan:'Есть шлюз без назначенной панели'};
export function smartSettingsHTML(p,m){
 const params=p.settings,graph=planSmartNetwork(p,m),assign=graph.columnRouting??m.routing?.columnRouting,avr=profile(p,m,graph);
 const max=maximumSignalProfile(p),automatic=params.smartPanel===true&&params.smartAutomationPolicy===2;
 const contactPlans=p.devices.map(d=>resolveModularContacts(p,d));
 const contactCount=contactPlans.reduce((sum,c)=>sum+c.contacts.length,0);
 const unknown=contactPlans.filter(c=>c.unconfirmed).length;
 const columnMode=params.smartRtuMode==='column',selected=params.smartAvrController??'auto',controllers=controllerOptions(p,m,avr);
 const allowed=Array.isArray(controllers)?controllers.filter(k=>typeof k.id==='string'&&(k.qty??1)===1):[];
 const cabinet=id=>m.panels.find(c=>c.id===id)?.name??id;
 const plan=assign?.rows??[],messages=assign?.warnings??[];
 const remote=params.smartRemoteIfm??!columnMode;
 const routingOptions='<div class="ss-controls"><label><input type="checkbox" data-smart-remote-ifm '+(remote?'checked':'')+'> Разрешить вынос IFM в другую колонну той же секции при нехватке места</label>'+
  (columnMode?'<label><input type="checkbox" data-smart-share-overflow '+(params.smartShareOverflow===false?'':'checked')+'> Объединять группы IFM соседних колонн одной секции для экономии шлюза</label>'+
   '<label><input type="checkbox" data-smart-cross-section '+(params.smartGatewayCrossSection?'checked':'')+'> Разрешить один шлюз для разных секций при автоподборе</label>':'')+'</div>';
 const sourceCell=r=>r.sources?r.sources.map(s=>E(s.name)+' ('+s.rtu+')').join(' + ')+
  '<small>Общая линия RS-485</small>':E(r.sourcePanelName||cabinet(r.sourcePanelId))+
  (r.partCount>1?'<small>Сегмент '+(r.partIndex+1)+' из '+r.partCount+'</small>':'');
 const rows=plan.map(r=>'<tr><td>'+sourceCell(r)+'</td><td>'+E(r.rtu??0)+' / '+r.workingLimit+(r.groupSizes?.length?'<small>Группы IFM: '+E(r.groupSizes.join(' + '))+'</small>':'')+'</td><td>'+E(r.required??'—')+'</td><td>'+E(r.gatewayLabel??'—')+(r.gatewayPanelId?'<small>'+E(cabinet(r.gatewayPanelId))+'</small>':'')+'</td><td>'+E(portFormat(r.port))+'</td><td>'+E(state(r))+(r.reason?'<small>'+E(reasons[r.reason]??r.reason)+'</small>':'')+'</td></tr>').join('');
 const mapping=columnMode?(rows?'<div class="smart-scroll"><table class="table"><thead><tr><th>Панель / источник RTU</th><th>Узлы RTU</th><th>С запасом</th><th>Шлюз / место</th><th>Порт</th><th>Статус</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="ss-note">Нет назначенных RTU на отходящих колоннах. Разместите аппараты и включите связь через IFM.</p>'):'<p class="ss-note">Сохранён прежний расчёт. Новый режим можно включить здесь; реальные назначения шлюзов автоматически не удаляются.</p>';
 const c=avr.controller;
 const status=avr.enabled?('<p><b>Контроллер:</b> '+E(c?.label||'Не выбран')+(c?.port?' · '+E(c.port.toUpperCase()):'')+(c?.panelId?' · '+E(cabinet(c.panelId)):'')+' · '+E(statusLabel[c?.status]??c?.status??'выбрать')+'</p>'+
  textList('Состояния АВР',avr.statuses)+textList('Измерения аппаратов',avr.measurements)+textList('Внешние запросы',avr.requests)+textList('Условия для выдачи команд',avr.conditions)):'<p class="ss-note">Когда АВР включён, контроллер и его сигналы появляются отдельно от телеметрии автоматов.</p>';
 return '<div class="smart-settings"><section><h2>Сигналы аппаратов</h2><div class="ss-controls">'+(automatic?'<strong>Максимум доступных сигналов включён автоматически.</strong>':'<label><input type="checkbox" data-smart-max-signals '+(max?'checked':'')+'> Максимум доступных сигналов по каталогу</label>')+'</div>'+
  (max?'<p class="ss-note">Модульные аппараты: '+contactCount+' DI от ДК/СК'+(unknown?' · без подтверждённых аксессуаров: '+unknown:'')+'. </p>':'<p class="ss-note">Для сохранённого проекта можно включить профиль здесь. Контакты будут учтены в DIN-габаритах, спецификации и расчёте входов.</p>')+
  '</section><section><h2>Порты RS-485</h2><p>В режиме по колоннам P1 и P2 обслуживают до 12 рабочих устройств каждый. Если в колонне больше 12 IFM, вторую группу можно объединить с соседней колонной той же секции. Запас проверяется по общей нагрузке каждого порта. Ручные назначения сохраняются.</p><div class="ss-controls"><label>Распределение <select data-smart-rtu-mode>'+select('column','По колоннам · до 12 на порт',columnMode?'column':'legacy')+select('legacy','Прежний расчёт',columnMode?'column':'legacy')+'</select></label><label>Запас узлов, % <input id="smartReserve" type="number" min="0" max="100" step="1" value="'+E(params.smartReservePct??20)+'"></label></div>'+routingOptions+
  (columnMode&&Number.isInteger(assign?.feederGatewayCount??assign?.gatewayCount)?'<p><b>Шлюзов на отходящие линии: '+(assign.feederGatewayCount??assign.gatewayCount)+'</b>'+(assign.feederGatewayCount<assign.feederGatewayMin?' · минимум по числу сегментов '+assign.feederGatewayMin+', часть портов не назначена':'')+'</p>':'')+mapping+
  (messages.length?'<div class="ss-warnings">'+list(messages)+'</div>':'')+'</section><section><h2>АВР и АСУ</h2><div class="ss-controls">'+
  '<label><input type="checkbox" data-smart-avr '+(params.avr?'checked ':'')+(params.scheme==='one'?'disabled':'')+'> Локальный АВР</label>'+
  '<label>Контроллер АВР<select data-smart-avr-controller'+(!params.avr?' disabled':'')+'>'+select('auto','Автоматически',selected)+
  (selected!=='auto'&&!allowed.some(v=>v.id===selected)?select(selected,'Предыдущий контроллер недоступен',selected,true):'')+
  allowed.map(v=>select(v.id,v.label+(v.panelId?' · '+cabinet(v.panelId):' · без панели'),selected)).join('')+'</select></label>'+
  '<label><input type="checkbox" data-smart-avr-remote '+(params.smartAvrRemote?'checked ':'')+(!params.avr?'disabled':'')+'> Показывать запросы АСУ к контроллеру</label></div>'+
  (params.scheme==='one'?'<p class="ss-note">Для схемы с одним вводом АВР недоступен.</p>':'')+status+
  (avr.warnings?.length?'<div class="ss-warnings">'+list(avr.warnings)+'</div>':'')+
  '</section></div>';
}
export function editSmartSettings(el,project){
 if(el.hasAttribute('data-smart-max-signals')){
  if(el.checked){project.settings.smartSignalProfile='max';applySmartMeasurements(project);}
  else delete project.settings.smartSignalProfile;
 }else if(el.hasAttribute('data-smart-remote-ifm')){
  project.settings.smartRemoteIfm=Boolean(el.checked);
 }else if(el.hasAttribute('data-smart-share-overflow')){
  project.settings.smartShareOverflow=Boolean(el.checked);
 }else if(el.hasAttribute('data-smart-cross-section')){
  project.settings.smartGatewayCrossSection=Boolean(el.checked);
 }else if(el.hasAttribute('data-smart-rtu-mode')){
  if(!['column','legacy'].includes(el.value))throw Error('Выберите режим распределения портов.');
  project.settings.smartRtuMode=el.value;
 }else if(el.hasAttribute('data-smart-avr')){
  if(project.settings.scheme==='one'&&el.checked)throw Error('Для одного ввода АВР недоступен.');
  project.settings.avr=Boolean(el.checked);
 }else if(el.hasAttribute('data-smart-avr-controller')){
  if(el.value!=='auto'&&!project.smartExtras?.some(e=>e.id===el.value&&e.qty===1&&avrTypes.includes(e.type)))throw Error('Выберите контроллер из оборудования проекта.');
  project.settings.smartAvrController=el.value;
 }else if(el.hasAttribute('data-smart-avr-remote')){
  project.settings.smartAvrRemote=Boolean(el.checked);
 }
}
export const isSmartSettingsField=el=>el.matches('[data-smart-max-signals],[data-smart-remote-ifm],[data-smart-share-overflow],[data-smart-cross-section],[data-smart-rtu-mode],[data-smart-avr],[data-smart-avr-controller],[data-smart-avr-remote]');

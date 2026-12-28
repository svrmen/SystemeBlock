import {makeBook,readBook,fileStem} from './workspace.mjs';
import {exportFile} from './project-export.mjs';
import {makeThermoBridge} from './thermo-bridge.mjs';
import {readThermoState,writeThermoState,setThermoEnabled} from './thermomonitoring/board-state.mjs';
import {showHeader,bindWorkspace} from './workspace-view.mjs';
import {copyMotorStarter} from './motor-copies.mjs';
import {bindMotorCopyDrags,openMotorCopyEditor} from './motor-copy-ui.mjs';
import {bindMotorFields,motorTab,motorFields,readMotorFields,motorFormErrors,assertMotorChains,allocateMotorColumn,motorOwner,motorPlateTravel,moveMotorPlate,suggestMotorPlates,setMotorPlates} from './motor-chain.mjs';
import {motorLabel,motorPlate} from './motor-chain.mjs';
import {motorByRef} from './motor-catalog.mjs';
import {mainFrameX} from './cabinet-routing.mjs';
import {modularPreview} from './layout-drawing.mjs';
import {drawing as modularDrawing} from './drawing.mjs';
import {article,breakingCapacity,tripNominals} from './references.mjs';
import {isModular,modularCatalog,modularDevice,modularFamilyLabels,modularReference,modularSelection} from './modular.mjs';
import {createProject,newDevice,clone,setForm,setScheme,setIncomerOrder,setInputSource,applyEngineeringSettings,setService,setMainCurrent,sections,requiredInputs,autoLayout,newColumn,normalizeColumns,columnWidth,columnLabel,placements,removeDevice,removeColumn,moveDevice,moveColumn,canMoveColumn,configureColumn,compartmentChoices,mainBus,verticalBus,columnDemand,issues,bom,serialize,parseProject} from './core.mjs';
import {releaseIn,logicIn,ccbCatalogTrips,ccbRatedCurrents,ccbLevels,supportsIfm,FAMILIES,roleLabel,mountLabel,busOptions,busLabel,moduleRule,deviceIssues,deviceTripTypes} from './catalog.mjs';
import {avrControllerName,schematic,elevation,svg,escape,dxf2d,dxf3d} from './drawing.mjs';
import {surveyDefaults,surveyFields,surveyScheme,surveyAutomation} from './survey.mjs';
import {drawingViewport} from './drawing-viewport.mjs';
import {ccbIncomerDoorColumns} from './ccb-inputs.mjs';
import {avrMoveOptions,moveAvrAssembly,canAddIncomerFeeders,assertPlacementRetained,placeAddedDevices,placeInSelectedColumn,deviceDragPlan,reviewDeviceDrop,commitDeviceDrop,moveMountingPlate,repositionEditedDevice,updateEditedAccessories,
 setDeviceFrame,feederTrips,feederSelection,feederSelectionPlan,applyFeederSelection,ifmPlacement,requiresSmart5E,smartTrip,smartMeasurement,applySmartMeasurements} from './core.mjs';
import {protectAvrDevice} from './smart-avr.mjs';
import * as smartModular from './smart-modular.mjs';
import {specificationHeaders,specificationRows,specificationPrintRows,specificationCategories} from './specification.mjs';
import * as motorCatalogue from './references.mjs';
import {fitOwnMotors,ownMotorFallback,mountMigrationText} from './own-motor-fit.mjs';
import {resetSmartCameras} from './smart-facade-view.mjs';
import {renderSmart,smartToolbar} from './smart-view.mjs';
let smartTab='facade';
import {transformerBreaker,transformerData,transformerPowers} from './power-source.mjs';
const $=s=>document.querySelector(s),E=escape;
const incomerOrderLabels={center:'Посередине',edges:'По краям'};
let drawingCameras={};
const resetDrawingCameras=()=>{drawingCameras={};resetSmartCameras();};
let viewport=null,viewportEvents=null,surveyExporting=false;
const currentNewProject=()=>{const p=createProject();p.settings.smartRtuMode='column';p.settings.smartSignalProfile='max';p.settings.smartAutomationPolicy=2;return p;};
let project=currentNewProject(),view='scheme',layoutView='sheet',bomKind='summary',sceneMode='inside',showDeviceLabels=false,showPlastrons=false,opposedMode=false,aisleWidth=1500,scene=null,selected=null,history=[],editing=null,dialogMode=null,deviceTab='main',layoutColumnsOpen=false,renderToken=0;
let storageKey='nku-grsh-expanded-smart-v1';
const policyActive=p=>p.settings.smartPanel===true&&p.settings.smartAutomationPolicy===2;
function activateSmartPolicy(p){
 if(!p.settings.smartPanel)return p;
 p.settings.smartAutomationPolicy=2;
 p.settings.smartSignalProfile='max';
 applySmartMeasurements(p);
 fitOwnMotors(p);
 return p;
}
const exampleId=null;
const workspaceKey=storageKey+'-workspace-v1';
const histories=new WeakMap();
const prepare=p=>{const out=applyEngineeringSettings(activateSmartPolicy(p));if(Object.hasOwn(out,'thermomonitoring'))writeThermoState(out,out.thermomonitoring);return out};
let book=makeBook(project);
if(!exampleId)project.name='Щит 1';
let loadWarning='';
try{
 const raw=localStorage.getItem(workspaceKey)??localStorage.getItem(storageKey)??
  (storageKey==='nku-grsh-expanded-smart-v1'?localStorage.getItem('nku-grsh-expanded-v1'):null);
 if(raw){book=readBook(raw,prepare);project=book.boards[book.active].project;$('#saveStatus').textContent='Открыт из браузера';}
}catch(e){loadWarning='Не удалось прочитать автосохранение. '+e.message;}
histories.set(book.boards[book.active],history);
function activate(next,index,fresh=false){
 book=next;book.active=index;
 const board=book.boards[index];
 project=board.project;
 history=histories.get(board)??[];
 histories.set(board,history);
 selected=editing=dialogMode=null;
 resetDrawingCameras();
 smartTab='facade';
 if(fresh)view='scheme';
 persist();render();
}
function undoSnapshot(){
 const name=project.name;
 project=JSON.parse(history.pop());
 project.name=name;
 book.boards[book.active].project=project;
}
const names={thermomonitoring:['Термомониторинг','Расстановка точек, выбор датчиков и чертежи для текущего щита.'],smart:['Умный щит','Сигналы, интерфейсы и оборудование по панелям.'],scheme:['Электрическая схема','Структура питания, УГО и параметры аппаратов.'],layout:['Компоновка НКУ','Размещение аппаратов и конструктив SystemeBlock.'],thermal:['Тепловыделение','Потери аппаратов, токоведущих шин и мест соединений.'],bus:['Шины и соединения','Медные полосы Cu-ETP · подбор по току, температуре и исполнению.'],bom:['Спецификации','Оборудование, умный щит и конструктив.'],'3d':['Объёмная модель','Детальные модели аппаратов, реальные сечения шин и конструктив шкафа.'],survey:['Опросный лист','УГО и параметры аппаратов из электрической схемы.']};
function toast(s){$('#toast').textContent=s;$('#toast').style.display='block';clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('#toast').style.display='none',4500)}
function checkpoint(){history.push(serialize(project));if(history.length>30)history.shift()}
const thermoBridge=makeThermoBridge({getBook:()=>book,getView:()=>view,getHistory:board=>{let h=histories.get(board);if(!h){h=[];histories.set(board,h)}return h},persist:refresh=>persist(refresh),toast,refreshUndo:()=>{$('#undo').disabled=!history.length},serialize,exportProject:exportThermoProject});
function persist(refresh=true){
 book.boards[book.active].project=project;
 try{
  localStorage.setItem(workspaceKey,JSON.stringify(book));
  $('#saveStatus').textContent='Сохранён в браузере';
 }catch{$('#saveStatus').textContent='Сохраните в файл';}
 if(refresh)thermoBridge.queue();
}
function change(fn,{keepPlacement=false}={}){checkpoint();const thermoBefore=thermoBridge.capture(project);try{fn(project);const fromMotor=fitOwnMotors(project);applyEngineeringSettings(project);assertMotorChains(project);normalizeColumns(project);
 if(keepPlacement)assertPlacementRetained(JSON.parse(history.at(-1)),project);
 thermoBridge.reconcileAfter(thermoBefore,project);persist();render();
 if(fromMotor.changes.length)toast(fromMotor.changes.map(x=>x.name+(x.from!==x.to?' → стационарный, привод ':' · привод ')+x.motorRef).join(' · '));
 return true}catch(e){undoSnapshot();toast(e.message);return false}}
function download(name,data,type='application/json'){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}
function option(values,current,labels={}){return values.map(v=>`<option value="${E(v)}" ${String(v)===String(current)?'selected':''}>${E(labels[v]??v)}</option>`).join('')}
function feederTripOptions(current){
 const exact=new Set(['SystemeLogic 2.2','SystemeLogic 2.3','SystemeLogic 5.2E','SystemeLogic 5.3E']);
 const visible=Object.keys(feederTrips).filter(k=>!exact.has(k));
 const saved=exact.has(current)?'<option value="'+E(current)+'" selected hidden>'+E(current)+'</option>':'';
 return saved+option(visible,current,feederTrips);
}
function field(label,key,value,type='text',extra=''){return `<label>${label}<input name="${key}" type="${type}" value="${E(value)}" ${extra}></label>`}
function select(label,key,values,value,labels={}){return `<label>${label}<select name="${key}">${option(values,value,labels)}</select></label>`}
function check(label,key,value){return `<label class="check"><input type="checkbox" name="${key}" ${value?'checked':''}>${label}</label>`}
function kv(k,v){return `<div class="kv"><span>${k}</span><b>${E(v)}</b></div>`}
let compact3D=false;
function open3D(container,token){
 const active=()=>token===renderToken&&container.isConnected&&view==='3d';
 const options={opposed:opposedMode,aisle:aisleWidth};
 // 05 shows the electrical board alone. The separate wall enclosure belongs to 08.
 let failed=false,timeout;
 function attach(m){
  if(!active())return;
  scene=m.createScene(container,project,selectObject,sceneMode,showDeviceLabels,showPlastrons,options);
 }
 async function fallback(){
  if(!active()||failed)return;failed=true;clearTimeout(timeout);
  const old=scene;scene=null;try{old?.dispose();}catch{}
  container.replaceChildren();
  try{const m=await import('./scene-software.mjs');if(!active())return;attach(m);}
  catch(error){if(!active())return;const el=document.createElement('div');el.className='empty';
   el.textContent=error?.message||'Не удалось построить объёмную модель.';container.replaceChildren(el);
   const retry=document.createElement('button');retry.type='button';retry.textContent='Повторить';retry.onclick=render;el.append(' ',retry);
  }
 }
 if(compact3D)return fallback();
 timeout=setTimeout(fallback,10000);
 import('./scene.mjs').then(m=>{
  clearTimeout(timeout);if(failed||!active())return;attach(m);
  const canvas=container.querySelector('canvas');if(!canvas)return fallback();
  canvas.dataset.renderer='webgl';
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();if(active())fallback();},{once:true});
 }).catch(fallback);
}
function toolbar(){let html='';if(view==='scheme')html=`<div class="scheme-source" role="group" aria-label="Схема и автоматика"><select id="schemeType" aria-label="Схема вводов">${option(['one','two-one','two-tie','three-tie','four-tie'],project.settings.scheme,{'one':'Один ввод','two-one':'Два ввода · одна секция','two-tie':'Два ввода + секционный','three-tie':'Три ввода + секционный','four-tie':'Четыре ввода (2 сети + 2 ДГУ) + секционный'})}</select>${project.settings.scheme==='one'?'':`<label class="smart-toggle"><input type="checkbox" id="quickAvr" ${project.settings.avr?'checked':''}> АВР</label>`}<label class="smart-toggle"><input type="checkbox" id="quickSmart" ${project.settings.smartPanel?'checked':''}> Умный щит</label><label class="smart-toggle"><input type="checkbox" id="quickThermo" ${readThermoState(project).enabled?'checked':''}> Термомониторинг</label>${project.settings.scheme==='four-tie'&&project.settings.avr?`<label class="smart-toggle"><input id="avrUps" type="checkbox" ${project.settings.avrUps?'checked':''}> ИБП АВР</label>`:''}</div><button data-act="add">＋ Аппарат</button><button data-act="reset" class="danger">Очистить щит</button><span class="spacer"></span><button data-act="layoutFromScheme" class="primary">${project.columns.length?'К компоновке':'Сформировать щит'} →</button>`;
 if(view==='layout')html=`${[['sheet','Фасад и план'],['front','Фасад'],['internal','Внутри'],['top','Сверху']].map(([mode,label])=>
  `<button data-act="${mode}" class="${layoutView===mode?'active':''}" aria-pressed="${layoutView===mode}">${label}</button>`).join('')}<button data-act="column">＋ Рама</button><button data-act="add">＋ Аппарат</button>${project.columns.length?`<button data-act="layoutColumns" aria-pressed="${layoutColumnsOpen}" class="${layoutColumnsOpen?'active':''}">Колонны</button>`:''}<span class="spacer"></span><button data-act="auto">Автокомпоновка</button><button data-act="dxf">DXF</button>`;
 if(view==='thermal')html='';
 if(view==='bus')html=`<button type="button" data-act="showThermal">Тепловыделение</button><button type="button" class="active" aria-pressed="true">Шины и соединения</button><span class="chip">Cu-ETP · толщина 5 мм</span><span class="chip">${project.settings.ip} · ${project.settings.temperature} °C</span><span class="spacer"></span><button data-act="settings">Изменить условия</button>`;
 if(view==='survey')html=`<button data-act="surveyParameters">Параметры НКУ</button><span class="spacer"></span>${ccbIncomerDoorColumns(project).length&&mainBus(project)?.rows===1?`<button data-act="surveyDwgSegmented" ${surveyExporting?'disabled':''}>DWG · отдельные двери вводов</button>`:''}<button data-act="surveyDwg" class="primary" ${surveyExporting||!project.devices.length?'disabled':''}>${surveyExporting?'Формируется DWG…':'Скачать DWG · со спецификацией'}</button>`;
 if(view==='smart')html=smartToolbar(smartTab);
 if(view==='thermomonitoring')html='<span class="chip">Отдельная система · активный щит</span><span class="drawing-controls-hint">Выбор сохраняется с проектом. Для переноса аппаратов используйте Компоновку НКУ.</span>';
 if(view==='bom')html=`<button data-act="summary" class="${bomKind==='summary'?'active':''}">Общая спецификация</button><button data-act="devices" class="${bomKind==='devices'?'active':''}">Аппараты и аксессуары</button><button data-act="construct" class="${bomKind==='construct'?'active':''}">Конструктив</button><span class="spacer"></span><button data-act="csvReview" class="primary">Скачать спецификацию CSV</button>${bomKind!=='construct'?'<button data-act="csv">CSV к заказу</button>':''}`;
if(view==='3d')html=`<label><input type="checkbox" id="opposedMode" ${opposedMode?'checked':''}> Секции напротив</label>${opposedMode?`<label>Проход, мм <input id="aisleWidth" type="number" min="800" max="4000" step="100" value="${aisleWidth}" style="width:90px"></label>`:''}<label title="Объёмная модель без аппаратного ускорения"><input type="checkbox" id="compact3D" ${compact3D?'checked':''}> Лёгкий 3D</label><select id="sceneMode">${option(['inside','closed','cutaway','bus'],sceneMode,{inside:'Открытый конструктив',closed:'Закрытые двери',cutaway:'Условный вырез дверей',bus:'Только шины и рамы'})}</select><label><input type="checkbox" id="plastrons" ${showPlastrons?'checked':''}> Пластроны</label><label><input type="checkbox" id="deviceLabels" ${showDeviceLabels?'checked':''}> Подписи аппаратов</label><button data-act="doors">Открыть / закрыть двери</button><button data-act="iso">Изометрия</button><button data-act="front">Фасад</button><button data-act="top">Сверху</button><span class="spacer"></span><button data-act="png">PNG</button><button data-act="dxf3" class="primary" ${opposedMode?'disabled title="Доступно в 3D и PNG"':''}>3D DXF</button>`;
 if(['scheme','layout','survey'].includes(view))html+='<button data-act="zoomOut" title="Уменьшить">−</button><button data-act="zoomIn" title="Увеличить">＋</button>';
 if(['scheme','layout','survey'].includes(view)){
  html+='<button data-act="fitDrawing" title="Показать весь лист">Весь лист</button>';
  if(view==='scheme')html='<div class="scheme-actions" role="group" aria-label="Схема и команды">'+html+'</div>';
 }
 if(['scheme','layout','3d'].includes(view))html+=`<div class="quick-settings">${view==='scheme'?`<label>Секционирование<select id="quickForm">${option(['2b','3b','4b'],project.settings.form)}</select></label><label>Номинальный ток шин<select id="quickCurrent">${option([400,630,800,1000,1250,1600,2000,2500,3200,4000,5000,6300],project.settings.mainCurrent)}</select></label><label>Сторона ввода<select id="quickIncoming">${option(['top','bottom'],project.settings.incoming,{top:'Сверху',bottom:'Снизу'})}</select></label><label>Отходящие кабели<select id="quickOutgoing">${option(['top','bottom'],project.settings.outgoing,{top:'Вверх',bottom:'Вниз'})}</select></label>`:''}${view==='layout'?`<label>Вводные аппараты<select id="quickIncomerOrder">${option(['center','edges'],project.settings.order,incomerOrderLabels)}</select></label>`:''}<label>Глубина НКУ<select id="quickDepth">${option([600,1000],project.settings.depth,{600:'600 мм',1000:'1000 мм · 600 + 400'})}</select></label><label>Обслуживание<select id="quickService">${option(['front','rear'],project.settings.service,{front:'Одностороннее',rear:'Двустороннее'})}</select></label><label class="bus-position">Главные шины<select id="quickBusPosition">${option(['auto','top','bottom'],project.settings.busPositionMode==='manual'?project.settings.mainPosition:'auto',{auto:'Авто · '+(project.settings.outgoing==='top'?'снизу':'сверху'),top:'Сверху · вручную',bottom:'Снизу · вручную'})}</select></label></div>`;
 if(view==='scheme'){
  const {feederIcu='',feederMount='',feederTrip=''}=project.settings;
  const {changes,skipped}=feederSelectionPlan(project);
  const count=changes.length;
  html+=`<div class="quick-settings feeder-presets">
   <label>Icu, кА<select id="quickFeederIcu">${option(['',...Object.keys(ccbLevels)],feederIcu,{'':'—'})}</select></label>
   <label>Исполнение<select id="quickFeederMount">${option(['',...Object.keys(mountLabel)],feederMount,{'':'—',...mountLabel})}</select></label>
   <label>Расцепитель<select id="quickFeederTrip">${feederTripOptions(feederTrip)}</select></label>
   <button id="applyFeeders" ${count?'':'disabled'}>Применить к существующим${count?' · '+count:''}</button>
   ${skipped.length?`<details class="scheme-feedback"><summary>Исключения · ${skipped.length}</summary>Прежние настройки сохранены: ${skipped.map(E).join(', ')}.</details>`:''}
  </div>`;
 }
 if(view==='layout'&&project.settings.scheme==='two-one'){
  html+=`<div class="quick-settings"><label>Колонки вводов<select id="quickIncomerAssembly">${option(
   ['auto','separate'],project.settings.incomerAssembly??'auto',{auto:'Общая, если подходит',separate:'Раздельные'},
  )}</select></label>${inputPairDrop()?'<button id="mergeCcbInputs" type="button">Объединить вводы</button>':''}</div>`;
 }
 const toolbarNode=$('#toolbar');
 toolbarNode.classList.toggle('layout-toolbar',view==='layout');
 toolbarNode.classList.toggle('scheme-toolbar',view==='scheme');
 toolbarNode.classList.toggle('thermal-toolbar',view==='thermal');
 toolbarNode.innerHTML=html;
 if(view==='scheme'){const type=$('#schemeType');type.title=type.selectedOptions[0]?.textContent||''}
 $('#quickCurrent')?.addEventListener('change',e=>change(p=>setMainCurrent(p,e.target.value)));
 $('#avrUps')?.addEventListener('change',e=>change(p=>{p.settings.avrUps=e.target.checked}));
 $('#quickSmart')?.addEventListener('change',e=>change(p=>{p.settings.smartPanel=e.target.checked;if(p.settings.smartPanel)activateSmartPolicy(p)}));
 $('#quickThermo')?.addEventListener('change',e=>{checkpoint();setThermoEnabled(project,e.target.checked);persist();render()});
 $('#quickFeederTrip')?.addEventListener('change',e=>change(p=>{p.settings.feederTrip=e.target.value}));
 $('#quickFeederIcu')?.addEventListener('change',e=>change(p=>{p.settings.feederIcu=e.target.value?Number(e.target.value):''}));
 $('#quickFeederMount')?.addEventListener('change',e=>change(p=>{p.settings.feederMount=e.target.value}));
 $('#applyFeeders')?.addEventListener('click',()=>{
  let result;
  if(change(p=>{result=applyFeederSelection(p);if(policyActive(p))applySmartMeasurements(p)})){
   toast(`Обновлено аппаратов — ${result.changed}.`+(result.skipped.length?' Исключения сохранены без изменений.':''));
  }
 });
 $('#quickIncomerOrder')?.addEventListener('change',e=>change(p=>setIncomerOrder(p,e.target.value)));
 $('#mergeCcbInputs')?.addEventListener('click',()=>applyDeviceDrop(inputPairDrop()));
 $('#quickIncomerAssembly')?.addEventListener('change',e=>change(p=>{
  p.settings.incomerAssembly=e.target.value;
  if(p.columns.length)autoLayout(p);
 }));
 $('#quickForm')?.addEventListener('change',e=>change(p=>{setForm(p,e.target.value)}));
 $('#quickAvr')?.addEventListener('change',e=>change(p=>p.settings.avr=e.target.checked));
 $('#quickService')?.addEventListener('change',e=>change(p=>setService(p,e.target.value)));
 $('#quickBusPosition')?.addEventListener('change',e=>change(p=>{p.settings.busPositionMode=e.target.value==='auto'?'auto':'manual';if(e.target.value!=='auto')p.settings.mainPosition=e.target.value}));
 $('#quickIncoming')?.addEventListener('change',e=>change(p=>{p.settings.incoming=e.target.value;p.devices.filter(d=>d.role==='incoming').forEach(d=>d.supply=e.target.value)}));
 $('#quickOutgoing')?.addEventListener('change',e=>change(p=>{p.settings.outgoing=e.target.value;p.devices.filter(d=>d.role==='feeder').forEach(d=>d.outlet=e.target.value)}));
 $('#quickDepth')?.addEventListener('change',e=>change(p=>p.settings.depth=Number(e.target.value)));
$('#opposedMode')?.addEventListener('change',e=>{opposedMode=e.target.checked;render()});$('#aisleWidth')?.addEventListener('change',e=>{const v=Number(e.target.value);if(!Number.isFinite(v)||v<800||v>4000){toast('Задайте проход от 800 до 4000 мм');e.target.value=aisleWidth;return}aisleWidth=v;render()});$('#toolbar').querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>action(b.dataset.act));$('#schemeType')?.addEventListener('change',e=>{change(p=>setScheme(p,e.target.value));selected=null;render();toast('Состав вводов и секционника приведён к выбранной схеме. Изменение можно отменить.')});$('#plastrons')?.addEventListener('change',e=>{showPlastrons=e.target.checked;scene?.setPlastrons(showPlastrons)});$('#deviceLabels')?.addEventListener('change',e=>{showDeviceLabels=e.target.checked;scene?.setLabels(showDeviceLabels)});$('#compact3D')?.addEventListener('change',e=>{compact3D=e.target.checked;render()});$('#sceneMode')?.addEventListener('change',e=>{sceneMode=e.target.value;render()});}
function capacityLabel(d){
 const ka=breakingCapacity(d,project.survey?.voltage||400);
 return ka==null?'—':ka+' кА';
}

function inputPairDrop(){
 if(project.settings.scheme!=='two-one')return null;
 const inputs=project.devices.filter(q=>q.role==='incoming');
 if(inputs.length!==2||inputs[0].columnId===inputs[1].columnId)return null;
 const c=project.columns.find(x=>x.id===inputs[0].columnId);
 if(!c||!inputs[1].columnId||!inputs.every(q=>q.frame.startsWith('CCB')))return null;
 return deviceDragPlan(project,inputs[1],c,inputs[0].slot);
}
function clearPreviousDropNotice(){
 clearTimeout(window.toastTimer);
 $('#toast').style.display='none';
}
function applyDeviceDrop(drop){
 if(!drop)return;
 clearPreviousDropNotice();
 try{
  const review=reviewDeviceDrop(project,drop);
  if(review&&!window.confirm(review))return;
  selected=drop.d.id;
  const ok=change(p=>commitDeviceDrop(p,drop,review));
  if(ok&&drop.join)toast('Оба ввода в одной раме. Для разделения выберите «Колонки вводов → Раздельные».');
 }catch(e){toast(e.message);}
}

// 01: the compact footer preserves access to engineering checks without the right sidebar.
function schemeChecks(){
 const notes=project.settings.smartPanel?project.devices.filter(requiresSmart5E).map(d=>smartMeasurement(d,{project})).map(a=>a.notice||a.issue).filter(Boolean):[];
 return [...new Set([...issues(project),...notes])];
}
function showSchemeChecks(){
 if(view!=='scheme')return;
 const checks=schemeChecks(),dialog=document.createElement('dialog');
 dialog.style.maxWidth='min(600px, 95vw)';dialog.setAttribute('aria-label','Проверки проекта');
 dialog.innerHTML=`<div class="dialog-head"><h2>Проверки проекта · ${checks.length}</h2><button type="button" class="icon" aria-label="Закрыть">×</button></div><div style="padding:16px;max-height:65vh;overflow:auto">${checks.length?checks.map(s=>`<div class="note amber">${E(s)}</div>`).join(''):'<p>Замечаний нет.</p>'}</div>`;
 document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
function inspector(){const d=project.devices.find(d=>d.id===selected),c=project.columns.find(c=>c.id===selected),b=mainBus(project);
 const avr=view==='layout'&&c?avrMoveOptions(project,c.id):null;
 let html='';if(d){html=`<span class="chip">${roleLabel[d.role]}</span><h3>${E(d.name)}</h3>${kv('Аппарат',modularFamilyLabels[d.frame]||d.frame)}${kv(releaseIn(d)!==d.tripRating?'Уставка Ir':'Номинал',d.rating+' A')}${isModular(d)?kv('Референс',d.catalogCode):kv('Расцепитель',d.trip+' / '+releaseIn(d)+' A')}${kv('Полюсов',d.poles)}${isModular(d)?'':kv('Исполнение',mountLabel[d.mount])}${!isModular(d)&&d.kind==='breaker'?kv('Icu',capacityLabel(d)):''}${kv('Колонна',d.columnId||'Не размещён')}<button data-edit="${E(d.id)}" class="primary">Настроить аппарат</button><div class="note">${moduleRule(d,project.settings.form).m}M на функциональный блок</div><h4>Размещение вручную</h4><label>Колонна<select id="moveColumn">${option(project.columns.map(c=>c.id),d.columnId)}</select></label><label>Позиция от верха, M<input id="moveSlot" type="number" min="0" max="31" value="${d.slot}"></label><button id="applyMove">Переместить</button>`;}
 else if(c){const vb=verticalBus(project,c);html=`<span class="chip">КОНСТРУКТИВ</span><h3>${E(columnLabel(project,c))}</h3>${kv('Основная рама',c.width+' мм')}${kv('Шинные слева / справа',c.busLeft+' / '+c.busRight+' мм')}${kv('Кабельные слева / справа',(c.cableLeft??0)+' / '+c.cable+' мм')}${kv('Глубина',project.settings.depth+' мм')}${kv('Секция',c.section)}${c.distributionSide?kv('Распределительные шины',busLabel(vb)):''}<button id="editColumn">Изменить раму</button>${avr&&canAddIncomerFeeders(project,c)?'':'<button id="columnAdd">Добавить аппарат</button>'}`;}
 else if(view!=='layout')html=`<h3>Параметры НКУ</h3><span class="chip">0,4 кВ</span><span class="chip">${project.settings.ip}</span><span class="chip">${project.settings.form}</span>${kv('Секций',sections(project).length)}${kv('Главные шины',project.settings.mainCurrent+' A')}${kv('Расположение',project.settings.mainPosition==='top'?'Сверху':'Снизу')}${kv('Обслуживание',project.settings.service==='rear'?'Сзади и спереди':'Спереди')}${kv('Глубина',project.settings.depth+' мм')}<h4>Медь на фазу</h4><h3>${E(busLabel(b))}</h3>${kv('Сечение',b?b.area+' мм²':'—')}${kv('Допустимый ток',b?b.rating+' A':'Нет подбора')}`;
 if(avr){
  const options=Object.fromEntries(avr.slots.map(s=>[s,s+' М · '+s*50+' мм']));
  html+='<h4>Сборка АВР · '+avr.modules+' М</h4><label>От верха монтажной зоны<select id="avrSlot">'+
   option(avr.slots,avr.slot,options)+'</select></label>'+
   kv('Свободно подряд ниже АВР',avr.freeBelow+' М · '+avr.freeBelow*50+' мм')+
   (avr.spareCcb?kv('Мест на платах CCB',avr.spareCcb):'')+
   '<button id="avrTop" '+(avr.slot===avr.slots[0]?'disabled':'')+'>Поднять до упора</button>';
  if(canAddIncomerFeeders(project,c)){
   if(!c.sharedIncomers&&project.settings.service==='front'&&!c.cable)html+=kv('Кабельный отсек при добавлении','+400 мм справа');
   html+='<button id="columnAdd" class="primary">Добавить аппарат под АВР</button>';
  }
 }
 if(view==='layout'){
  const show=!!(d||c||layoutColumnsOpen)&&!!(project.columns.length||d||c);
  $('#inspector').hidden=!show;
  const toggle=$('#toolbar [data-act="layoutColumns"]');
  if(toggle){toggle.classList.toggle('active',layoutColumnsOpen);toggle.setAttribute('aria-pressed',String(layoutColumnsOpen));}
  if(show&&project.columns.length)html+=layoutColumnControls();
 }
 // Keep real engineering validation in 01 and footer, not duplicate it in the layout/3D views.
 if(view==='scheme'){
  const checks=schemeChecks();
  html+=`<h4>Проверки проекта · ${checks.length}</h4>${checks.length?`<details><summary>Открыть проверки</summary>${checks.map(s=>`<div class="note amber">${E(s)}</div>`).join('')}</details>`:''}`;
 }$('#inspector').innerHTML=html;$('#inspector').querySelector('[data-edit]')?.addEventListener('click',()=>deviceDialog(d));$('#applyMove')?.addEventListener('click',()=>applyDeviceDrop(deviceDragPlan(project,d,project.columns.find(x=>x.id===$('#moveColumn').value),+$('#moveSlot').value,false,{snap:false})));$('#editColumn')?.addEventListener('click',()=>columnDialog(c));$('#columnAdd')?.addEventListener('click',()=>deviceDialog(null,c.role==='tie'?'tie':c.role==='incoming'&&!canAddIncomerFeeders(project,c)?'incoming':'feeder',c.section,c.id));
 if(avr){
  $('#avrSlot').onchange=e=>applyAvrMove(c.id,Number(e.target.value));
  $('#avrTop').onclick=()=>applyAvrMove(c.id,avr.slots[0]);
 }
 if(view==='layout')bindLayoutColumnControls($('#inspector'));
}
// The smart drawings have their own full-size canvas. This toggle is local
// to the active board view and keeps the existing drawing and camera alive.
const expandDrawing=$('#expandDrawing');
let expandedView=null;
function setExpandedDrawing(active){
 expandedView=active?view:null;
 document.body.classList.toggle('drawing-focus',active);
 expandDrawing.setAttribute('aria-pressed',String(active));
 expandDrawing.textContent=active?'Свернуть':'Развернуть';
 expandDrawing.title=active?'Вернуть панели (Esc)':'Развернуть рабочую область';
}
expandDrawing.onclick=()=>setExpandedDrawing(!expandedView);
function exitDrawing(event){
 if(event.key!=='Escape'||!expandedView||event.defaultPrevented||event.isComposing)return;
 if(document.querySelector('dialog[open],.sf-expanded')||event.target?.ownerDocument?.querySelector('dialog[open],#more-files[open]'))return;
 event.preventDefault();
 setExpandedDrawing(false);
 expandDrawing.focus({preventScroll:true});
}
document.addEventListener('keydown',exitDrawing);
$('#thermoFrame').addEventListener('load',event=>{
 // Keyboard events inside the same-origin workspace do not reach the parent.
 event.currentTarget.contentDocument?.addEventListener('keydown',exitDrawing,true);
});
function render(){
 if(project.settings.smartPanel)project.settings.smartMeasurementPolicy=1;
 if(!project.settings.smartPanel&&view==='smart')view='scheme';
 $('#navigation [data-view="smart"]').hidden=!project.settings.smartPanel;
 const thermoEnabled=readThermoState(project).enabled;
 if(!thermoEnabled&&view==='thermomonitoring')view='scheme';
 if(expandedView&&expandedView!==view)setExpandedDrawing(false);
 expandDrawing.hidden=false; // All eight screens may use the larger workspace.
 $('#navigation [data-view="thermomonitoring"]').hidden=!thermoEnabled;
 const token=++renderToken;viewportEvents?.abort();viewport=null;viewportEvents=null;$('#inspector').hidden=['scheme','survey','smart','thermal','bus','bom','thermomonitoring'].includes(view);scene?.dispose();scene=null;showHeader(book);$('#undo').disabled=!history.length;$('#viewTitle').textContent=names[view][0];$('#viewSubtitle').textContent=names[view][1];document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view||(b.dataset.view==='thermal'&&view==='bus')));toolbar();const surface=$('#surface');surface.classList.toggle('scene-surface',view==='3d');const thermoActive=view==='thermomonitoring';document.body.classList.toggle('thermo-active',thermoActive);surface.hidden=thermoActive;$('#thermoSurface').hidden=!thermoActive;if(thermoActive)thermoBridge.refresh();else if(!thermoEnabled)thermoBridge.disable();else thermoBridge.hide();
 if(view==='scheme'||view==='layout')renderDrawingView(surface);
 if(view==='thermal'){
  surface.innerHTML='<div class="content" role="status">Загружается расчёт тепловыделения…</div>';
  import('./thermal-view.mjs').then(({renderThermal})=>{if(token===renderToken)renderThermal(surface,project,{change,download,showBus:()=>{view='bus';render()}});})
    .catch(e=>{if(token===renderToken)surface.innerHTML='<div class="content"><p>Тепловыделение недоступно: '+E(e.message)+'</p></div>';});
 }
 if(view==='bus'){const b=mainBus(project),options=busOptions(project.settings);surface.innerHTML=`<div class="content"><div class="eyebrow">ГЛАВНЫЕ СБОРНЫЕ ШИНЫ</div><h2 style="margin-top:10px">${E(busLabel(b))} <span class="small">на фазу</span></h2><p>Номинал ${project.settings.mainCurrent} А · ${project.settings.temperature} °C · ${project.settings.ip}. Горизонтальные полосы установлены на ребро.</p><div class="bus-summary"><div class="metric"><span>Сечение меди / фаза</span><strong>${b?.area||'—'} <small>мм²</small></strong></div><div class="metric"><span>Допустимый ток</span><strong>${b?.rating||'—'} <small>А</small></strong></div><div class="metric"><span>Запас по току</span><strong>${b?Math.round((b.rating/project.settings.mainCurrent-1)*100):'—'} <small>%</small></strong></div></div><table class="table"><thead><tr><th>Пакет на фазу</th><th>Сечение</th><th>Ток</th><th>Результат</th></tr></thead><tbody>${options.map(o=>`<tr class="${b?.id===o.id?'selected':''}"><td>${busLabel(o)}</td><td>${o.area} мм²</td><td>${o.rating} А</td><td>${o.rating>=project.settings.mainCurrent?'Подходит по току':'Недостаточно'}</td></tr>`).join('')}</tbody></table><h2 style="margin-top:30px">Распределительные шины</h2><table class="table"><tr><th>Колонна</th><th>Ток</th><th>Пакет</th></tr>${project.columns.filter(c=>c.role==='feeder').map(c=>`<tr><td>${c.id}</td><td>${columnDemand(project,c)} А</td><td>${busLabel(verticalBus(project,c))}</td></tr>`).join('')}</table></div>`;}
 if(view==='smart')renderSmart(surface,$('#toolbar'),project,ifmPlacement(project),smartTab,{
  change,download,deviceDialog,downloadSmartDwg:smart=>downloadSurveyDwg(false,smart),showTab:tab=>{smartTab=tab;surface.scrollTop=0;render()},
 });
 if(view==='smart'&&surveyExporting)syncDwgButtons();
 if(view==='bom')renderBom(surface);
 if(view==='survey'){
  const g=surveyScheme(project,{emptyCell:'-'});
  surface.innerHTML='<div class="zoom-drawing survey-drawing">'+svg(g)+'</div>';
  mountDrawing(surface,g);
  surface.onclick=e=>{
   const id=e.target.closest('[data-object]')?.dataset.object;
   if(id?.startsWith('motor:')||id?.startsWith('motor-copy:'))return selectObject(id);
   const device=project.devices.find(d=>d.id===id);
   if(device)deviceDialog(device);
  };
 }
 if(view==='3d'){if(!project.columns.length)surface.innerHTML='<div class="empty"><h2>Пока нет колонн</h2><p>Сформируйте щит или добавьте раму на вкладке компоновки.</p><button data-act="auto">Автокомпоновка</button></div>';else{surface.innerHTML='<div class="scene-wrap" id="scene"></div>';open3D($('#scene'),token);}}
 if(view!=='survey')surface.onclick=null;
 if(!thermoActive){surface.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>action(b.dataset.act));inspector()};$('#totals').textContent=`${project.devices.length} аппаратов · ${project.columns.length} колонн · ${normalizeColumns(project)} × 2300 × ${project.settings.depth} мм`;const status=$('#checkStatus'),schemeView=view==='scheme';status.textContent=`Проверки проекта: ${schemeView?schemeChecks().length:issues(project).length}`;status.style.cursor=schemeView?'pointer':'';status.title=schemeView?'Показать проверки проекта':'';status.onclick=schemeView?showSchemeChecks:null;status.onkeydown=schemeView?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showSchemeChecks()}}:null;if(schemeView){status.setAttribute('role','button');status.tabIndex=0}else{status.removeAttribute('role');status.removeAttribute('tabindex')};$('#undo').disabled=!history.length;}
function layoutColumnControls() {
 return `<details class="layout-columns" ${layoutColumnsOpen?'open':''}>
  <summary>Колонны · ${project.columns.length}</summary>
  <div class="column-list">${project.columns.map((c,index)=>`<div class="column-item">
   <strong>${E(columnLabel(project,c))}</strong><div>${columnWidth(c)} мм · секция ${c.section}</div>
   <button data-order="${c.id}:-1" aria-label="Переместить колонну влево" ${canMoveColumn(project,c.id,index-1)?'':'disabled'}>←</button>
   <button data-order="${c.id}:1" aria-label="Переместить колонну вправо" ${canMoveColumn(project,c.id,index+1)?'':'disabled'}>→</button>
   <button data-column-edit="${c.id}" aria-label="Изменить раму">⋯</button>
  </div>`).join('')}</div>
 </details>`;
}

function bindLayoutColumnControls(inspector) {
 const details=inspector.querySelector('.layout-columns');
 if(!details)return;
 details.ontoggle=()=>{layoutColumnsOpen=details.open;const toggle=$('#toolbar [data-act="layoutColumns"]');if(toggle){toggle.classList.toggle('active',layoutColumnsOpen);toggle.setAttribute('aria-pressed',String(layoutColumnsOpen));}if(!layoutColumnsOpen&&!selected&&view==='layout')$('#inspector').hidden=true;};
 details.querySelectorAll('[data-order]').forEach(button=>button.onclick=()=>change(p=>{
  const [id,delta]=button.dataset.order.split(':');
  const index=p.columns.findIndex(c=>c.id===id);
  moveColumn(p,id,index+Number(delta));
 }));
 details.querySelectorAll('[data-column-edit]').forEach(button=>button.onclick=()=>columnDialog(project.columns.find(c=>c.id===button.dataset.columnEdit)));
}

// Older cached SVG producers tagged each plate and both devices with the
// cabinet or a common motor key. Upgrade just those body hits, never the
// cabinet background or a valid typed part. Geometry remains unmodified.
function ensureMotorBodyHits(g){
 if(!g.frontBounds)return;
 const known=new Set(g.shapes.filter(s=>s.layer==='HIT').map(s=>s.id));
 const {left,top}=g.frontBounds;
 for(const d of project.devices){
  const chain=d.motorChain;if(!chain)continue;
  const prefix='motor:'+d.id+':';
  if(known.has(prefix+'km')&&(!chain.starter||known.has(prefix+'uz')))continue;
  const c=project.columns.find(v=>v.id===chain.columnId);if(!c)continue;
  for(const a of motorPlate(project,c)){
   if(a.deviceId!==d.id||a.copyId)continue;
   const key=prefix+(a.kind==='starter'?'uz':'km');
   if(known.has(key))continue;
   const x=left+mainFrameX(c)+a.x,y=top+a.y;
   const old=g.shapes.find(s=>s.layer==='HIT'&&(s.id===c.id||s.id==='motor:'+d.id)&&
    s.x===x&&s.y===y&&s.w===a.w&&s.h===a.h);
   if(old)old.id=key;
   else g.rect(x,y,a.w,a.h,'HIT',key);
   known.add(key);g.objectLabels?.set(key,[a.label,a.title].filter(Boolean).join(' · '));
  }
 }
}
function renderDrawingView(surface) {
 const layout=view==='layout';
 if(layout&&!project.columns.length){
  surface.innerHTML='<div class="empty"><h2>Соберите конструктив</h2><p>Добавьте аппараты на схему или добавьте раму вручную.</p><button data-act="auto" class="primary">Автокомпоновка</button> <button data-act="column">Добавить раму</button></div>';
  return;
 }
 const geometry=layout?elevation(project,layoutView):schematic(project);
 if(layout&&layoutView==='internal')ensureMotorBodyHits(geometry);
 surface.innerHTML=`<div class="zoom-drawing${layout?' layout-drawing':''}">${svg(geometry)}</div>`;
 surface.querySelectorAll('[data-object]').forEach(element=>{
  element.onclick=()=>selectObject(element.dataset.object);
  element.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectObject(element.dataset.object);}};
 });
 mountDrawing(surface,geometry);
 if(layout)enableDrag(surface,geometry);
}

function mountDrawing(surface,geometry){
 viewportEvents=new AbortController();
 const key=view==='layout'?layoutView:view;
 drawingCameras[key]??={};
 viewport=drawingViewport(surface,geometry,drawingCameras[key],viewportEvents.signal,view!=='survey',{inset:16,reading:view});
}

const bomViewTitles={devices:'Аппараты и аксессуары',construct:'Конструктив · SystemeBlock',summary:'Спецификация оборудования'};
const specKeys=()=>bomKind==='construct'?['construct']:bomKind==='devices'?['equipment']:['equipment','smart','construct'];
function renderBom(surface){
 const rows=specificationPrintRows(project),sections=specKeys(),heading=bomViewTitles[bomKind];
 const tbl=list=>`<div class="nku-spec-scroll"><table class="table nku-spec-table">
 <thead><tr>${specificationHeaders.map(h=>`<th>${E(h)}</th>`).join('')}</tr></thead>
 <tbody>${list.map(r=>`<tr>${r.cells.map(c=>`<td>${E(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 surface.innerHTML=`<div class="content nku-bom"><h2>${heading}</h2>
 ${sections.map(key=>{
  const list=rows.filter(r=>r.category===key);
  return list.length?`<section class="nku-spec-group" data-spec-category="${key}">
   ${bomKind==='summary'?`<h3>${specificationCategories[key]}</h3>`:''}${tbl(list)}</section>`:'';
 }).join('')||'<p class="note">Нет позиций в этом разделе.</p>'}</div>`;
}
function downloadBom(review=false){
 const projectForm=review||bomKind==='construct';
 const rows=projectForm?specificationPrintRows(project):specificationRows(project).rows;
 const quote=value=>{let s=String(value??'');if(typeof value!=='number'&&/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const grouped=specKeys().flatMap(key=>{
  const selected=rows.filter(r=>r.category===key);
  if(!selected.length)return [];
  return [...(projectForm&&bomKind==='summary'?[['',specificationCategories[key],...Array(specificationHeaders.length-2).fill('')]]:[]),...selected.map(r=>r.cells)];
 });
 const records=[specificationHeaders,...grouped];
 download(bomViewTitles[bomKind]+(projectForm?'.csv':' · заказ.csv'),'\ufeff'+records.map(r=>r.map(quote).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}

function surveyParametersDialog(){
 const values={...surveyDefaults,...project.survey};
 const automatic=surveyAutomation(project).fields;
 if(project.settings.avr)values.avrType=avrControllerName(project);
 const fields=surveyFields.map(([key,label,type])=>{
  if(automatic[key]&&!String(values[key]??"").trim())return field(label,key,automatic[key],"text",'readonly data-survey-auto title="'+E(automatic[key])+'"');
  if(Array.isArray(type))return select(label,key,type,values[key]||'',{'':'Не задано'});
  return type==='number'?field(label,key,values[key],'number','min="1" max="1000" step="any"'):field(label,key,values[key],'text','maxlength="80"');
 });
 editing=null;
 showDialog('survey','Параметры НКУ',`<div class="form-grid"><div class="note full">Сборные шины ${E(project.settings.mainCurrent)} А · ${E(project.settings.ip)} · секционирование ${E(project.settings.form)}</div>${fields.join('')}</div>`);
}
function syncDwgButtons(){
 if(view==='survey'){toolbar();return;}
 const b=$('#smartDwg');if(!b)return;
 if(surveyExporting&&!b.disabled){b.dataset.pendingDwg=b.textContent;b.textContent='Формируется DWG…';b.disabled=true;}
 else if(!surveyExporting&&b.hasAttribute('data-pending-dwg')){b.disabled=false;b.textContent=b.dataset.pendingDwg;delete b.dataset.pendingDwg;}
}
function setDwgBusy(flag){surveyExporting=flag;syncDwgButtons();}
async function requestDwg(p,smart,workName){
 // The complete stock DWG follows the actual shield options, not whichever tab/button opened it.
 smart=Boolean(p.settings?.smartPanel);
 const online=document.documentElement.dataset.surveyDwgEndpoint;
 const endpoint=new URL(online||(smart?'./api/survey-dwg?smart=1':'./api/survey-dwg'),document.baseURI);
 const exportProject=workName&&workName!==p.name?{...p,name:workName+' · '+p.name}:p;
 const body=online&&smart?JSON.stringify({...exportProject,nkuDwgMode:'smart-2026-12-14'}):serialize(exportProject);
 let response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body});
  if(response.status===202){
   const {job,receipt}=await response.json();
   endpoint.searchParams.set('job',job);
   const headers=receipt?{Authorization:`Bearer ${receipt}`}:{};
   const deadline=Date.now()+220000;
   let interruptions=0;
   while(response.status===202&&Date.now()<deadline){
    await new Promise(resolve=>setTimeout(resolve,2000));
    // Retry only polling of the already accepted job. Never enqueue a second drawing.
    try{
     const next=await fetch(endpoint,{headers,signal:AbortSignal.timeout(25000)});
     if([502,503,504].includes(next.status)&&interruptions<3){interruptions++;continue}
     response=next;
     interruptions=0;
    }catch(error){
     if(++interruptions>3)throw error;
    }
   }
   if(response.status===202)throw Error('Сервер DWG не ответил вовремя. Повторите выгрузку.');
  }
  if(!response.ok)throw Error((await response.json().catch(()=>null))?.error||'Экспорт DWG недоступен.');

 const blob=await response.blob();
 if(!/^AC10[0-9]{2}$/.test(await blob.slice(0,6).text()))throw Error('Сервер не вернул файл DWG.');
 return blob;
}
async function exportThermoProject(snapshot,kind,workName,progress=()=>{}){
 if(surveyExporting)throw Error('Дождитесь окончания предыдущей выгрузки DWG.');
 if(!snapshot?.devices?.length&&!snapshot?.columns?.length)throw Error('Щит пуст.');
 setDwgBusy(true);
 try{
  if(kind==='dwg'){
   progress('Формируется единый DWG активного щита…');const blob=await requestDwg(snapshot,Boolean(snapshot.settings.smartPanel),workName);
   const filename=fileStem(snapshot.name)+'.dwg';download(filename,blob,'application/acad');toast('Единый DWG сформирован. Спецификация в конце комплекта.');return {message:'DWG готов · один чертёж щита.'};
  }
  const [filename,data,mime,errors]=await exportFile(makeBook(snapshot,workName),'single','full',{dwg:requestDwg,progress:part=>progress('Подготовка комплекта · '+part)});
  download(filename,data,mime);if(errors?.length){toast('Комплект ZIP сохранён. Пропущенные DWG указаны в архиве.');return {partial:true,message:'ZIP готов частично · DWG недоступен. Подробнее в архиве.'}}
  toast('Комплект ZIP сохранён.');return {message:'ZIP готов · единый DWG и дополнительные документы.'};
 }finally{setDwgBusy(false)}
}
async function downloadSurveyDwg(segmentedIncomers=false,smart=false){
 const smartButton=smart;smart=Boolean(project.settings.smartPanel);
 if(surveyExporting||(!project.devices.length&&(!smart||!project.columns.length)))return;
 const filename=fileStem(project.name)+(smartButton?' — Умный щит.dwg':segmentedIncomers?' — опросный лист, отдельные двери вводов.dwg':' — опросный лист.dwg');
 const p=segmentedIncomers?{...project,settings:{...project.settings,incomerDoorMode:'segmented'}}:project;
 setDwgBusy(true);
 try{
  download(filename,await requestDwg(p,smart,book.name),'application/acad');
  toast(smart?'DWG сформирован. Опросные листы и фасад автоматики «Умный щит».':'DWG сформирован. Спецификация в конце комплекта.');
 }catch(error){toast(error instanceof TypeError?'Не удалось подключиться к серверу DWG.':error.message);}
 finally{setDwgBusy(false);}
}

function motorDialog(d){
 if(!d?.motorChain)return;
 editing=clone(d);selected=d.id;
 showDialog('motor','Пуск двигателя · '+d.name,motorFields(project,editing)+'<div id="formError" role="alert"></div>');
 bindMotorFields(project,editing,$('#dialogBody'));
 $('#dialogBody [name="mcMode"]').focus({preventScroll:true});
}

// A product click edits one installed component only. Changing its SKU is
// independent of placing a whole motor line or editing a cabinet.
function motorComponentDialog(d,part){
 const km=part==='km',key=km?'Km':'Uz';
 const m=d?.motorChain;
 if(!m||(!km&&!m.starter))return;
 const mark=motorLabel(d,km?'contactor':'starter');
 const title=(km?'Контактор':'Устройство плавного пуска')+' · '+mark;
 const template=document.createElement('template');
 template.innerHTML=motorFields(project,d);
 const group=template.content.querySelector('[data-mc-group="'+key+'"]');
 if(!group)return toast('Не удалось открыть карточку аппарата.');
 editing=clone(d);selected=d.id;
 const copy=!km&&typeof copyMotorStarter==='function'?'<button type="button" class="full" data-copy-uz>Копировать УПП рядом</button>':'';
 showDialog('motor',title,'<div class="form-grid device-pane" data-pane="motorChain" data-mc-component="'+part+'">'+
  group.outerHTML+'<div class="note full" aria-live="polite" data-mc-info></div>'+copy+
  '<div class="full" id="formError" role="alert"></div></div>');
 const pane=$('#dialogBody [data-mc-component]');
 const field=k=>pane.querySelector('[name="mc'+key+k+'"]'),ref=field('Ref');
 function refresh(){
  const item=motorByRef(ref.value);
  const sizes=pane.querySelector('[data-mc-size]');
  if(sizes)sizes.style.display=item?'none':'grid';
  for(const axis of ['w','h','d']){
   const input=field(axis.toUpperCase());
   input.readOnly=!!item;input.required=!item;
   if(item)input.value=item[axis];
  }
  pane.querySelector('[data-mc-info]').textContent=d.name+' · '+
   (item?.description||'Габаритный контур без артикула');
  $('#formError').replaceChildren();
 }
 ref.onchange=refresh;refresh();
 const button=pane.querySelector('[data-copy-uz]');
 if(button)button.onclick=()=>applyMotorComponent(pane,true);
 ref.focus({preventScroll:true});
}
function applyMotorComponent(pane,copy=false){
 if(!$('#editorForm').reportValidity())return;
 const km=pane.dataset.mcComponent==='km',key=km?'Km':'Uz',field=km?'contactor':'softStarter';
 const data=values(),ref=data['mc'+key+'Ref'],item=motorByRef(ref);
 const replacement={ref};
 for(const axis of ['w','h','d'])replacement[axis]=item?item[axis]:Number(data['mc'+key+axis.toUpperCase()]);
 const draft=clone(editing);
 draft.motorChain[field]=replacement;
 const errors=motorFormErrors(project,draft,1);
 const reject=text=>{$('#formError').className='error full';$('#formError').textContent=text;};
 if(errors.length)return reject(errors.join(' '));
 if(!change(p=>{
  const d=p.devices.find(q=>q.id===draft.id);
  if(!d?.motorChain)throw Error('Пусковая линия не найдена.');
  d.motorChain[field]=draft.motorChain[field];
  if(copy)copyMotorStarter(p,d.id);
  const c=p.columns.find(v=>v.id===d.motorChain.columnId);
  assertMotorChains(p);
  if(!c||!motorPlate(p,c).some(a=>a.deviceId===d.id&&!a.copyId&&a.kind===(km?'contactor':'starter')))
   throw Error('Аппарат не помещается на монтажной плате.');
 }))return reject($('#toast').textContent||'Не удалось сохранить параметры аппарата.');
 selected=draft.id;
 $('#editor').close();
 if(copy)toast('Резервное УПП размещено на той же плате без подключения. Перемещайте его мышью или стрелками.');
}
let submitMotorCopy;
function showMotorCopy(id){
 try{submitMotorCopy=openMotorCopyEditor(id,{getProject:()=>project,showDialog,change,toast});}
 catch(error){toast(error.message);}
}
function selectObject(id){
 if(id?.startsWith('motor-copy:'))return showMotorCopy(id.slice(11));
 if(id?.startsWith('motor:')){
  const [,owner,part,kind]=id.split(':');
  const d=project.devices.find(a=>a.id===owner);
  if(!d?.motorChain)return;
  if(part==='plate')return motorPlateDialog(d,kind);
  if(part==='km'||part==='uz')return motorComponentDialog(d,part);
  return motorDialog(d);
 }
 if(id.startsWith('add:')){const [,role,s]=id.split(':');return deviceDialog(null,role,+s);}
 if(id.startsWith('source:'))return inputSourceDialog(project.devices.find(d=>d.id===id.slice(7)));
 selected=id;
 inspector();
 const d=project.devices.find(d=>d.id===id);
 if(d)return deviceDialog(d);
 if(view==='layout'){
  const c=project.columns.find(c=>c.id===id);
  if(c)columnDialog(c);
 }
}

function inputSourceDialog(d){
 if(d?.role!=='incoming')return;
 editing=clone(d);
 const labels={'0':'Внешняя сеть',...Object.fromEntries(transformerPowers.map(kva=>[kva,`${kva} кВА`]))};
 const source=select('Источник / мощность трансформатора','transformerKva',['0',...transformerPowers],d.transformerKva??'0',labels);
 const link=select('Присоединение','inputLink',['cable','busway'],d.inputLink??'cable',{cable:'Кабель',busway:'Шинопровод'});
 const supply=select('Ввод в НКУ','supply',['top','bottom'],d.supply,{top:'Сверху',bottom:'Снизу'});
 showDialog('source',`Источник ввода · ${d.name}`,`<div class="form-grid">${source}${link}${supply}
  ${check('Подобрать вводной автомат','selectBreaker',true)}<div class="note full" id="sourceCalculation"></div></div>`);
 const update=()=>{
  const {transformerKva,selectBreaker}=values(),source=transformerData(transformerKva);
  const target=$('#sourceCalculation');
  if(!source){target.hidden=true;return;}
  target.hidden=false;
  const choice=selectBreaker&&transformerBreaker(d,transformerKva,project.survey?.voltage||400,{smartPanel:project.settings.smartPanel});
  const displayCurrent=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
  const displayFault=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
  const result=choice?`Подбор: ${choice.reference.code} · ${choice.config.rating} А · Icu ${choice.capacity} кА`:
   selectBreaker?'Для этих параметров каталожный автомат не подобран.':'Номинал вводного автомата сохранится.';
  target.textContent=`0,4 кВ · Iном ${displayCurrent.format(source.current)} А · Iкз на выводах ${displayFault.format(source.faultKA)} кА. ${result}`;
 };
 $('#dialogBody').onchange=update;
 update();
}
// Plate editing changes geometry only. Even in old projects we never
// transfer a linked QF unless the user explicitly selects that operation.
function motorPlateDialog(d,kind='km'){
 if(!d?.motorChain)return;
 const m=d.motorChain,host=project.columns.find(c=>c.id===m.columnId);
 if(!host)return toast('Пусковая рама не найдена.');
 selected=d.id;editing=clone(d);
 const canAttach=!m.integrated&&d.frame.startsWith('CCB');
 const names={qf:'Автомат',km:'Контактор',uz:'УПП'},ids={qf:'Qf',km:'Km',uz:'Uz'};
 const initial=clone(m.plateLayout??suggestMotorPlates(project,d));
 let rows=clone(initial);
 const attach=canAttach?'<label class="full" style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="plateAttach" style="width:auto">Перенести '+E(d.name)+' в эту раму со стороны шин</label>':'';
 showDialog('motor','Монтажные платы · '+d.name,
  '<div class="form-grid" data-motor-boards>'+attach+
  '<div class="full" style="font-size:13px">1М = 50 мм. Начало 0М со стороны шин. Для изменения высоты и положения используйте стрелки в полях.</div>'+
  '<div id="plateRows" class="full" style="display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:8px;align-items:center"></div>'+
  '<div class="full" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="plateFit">Типовые размеры</button><button type="button" id="platePack">Сдвинуть вплотную</button></div>'+
  '<div id="plateSummary" class="note full" aria-live="polite"></div><div class="full error" role="alert" id="formError" hidden></div></div>');
 $('#dialogCaption').textContent='КОМПОНОВКА НКУ';
 const submit=$('#editorForm [type="submit"]'),oldId=submit.id;
 submit.id='plateApply';$('#editor').addEventListener('close',()=>{submit.id=oldId;},{once:true});
 const isAttach=()=>Boolean($('#plateAttach')?.checked);
 const problem=(message='')=>{const el=$('#formError');el.textContent=message;el.hidden=!message;};
 function install(p){
  const q=p.devices.find(v=>v.id===d.id),frame=p.columns.find(c=>c.id===host.id);
  if(!q||!frame)throw Error('Пусковая линия не найдена.');
  if(isAttach()){
   const drop=deviceDragPlan(p,q,frame,0,false,{snap:false});
   if(drop.error)throw Error(drop.error);
   commitDeviceDrop(p,drop);
  }
  return q;
 }
 function update(){
  const target=$('#plateSummary');
  try{
   const draft=clone(project),q=install(draft);
   setMotorPlates(draft,q.id,rows);assertMotorChains(draft);
   const maxEnd=Math.max(...Object.values(rows).map(r=>r.m+r.s));
   const parts=Object.entries(rows).map(([k,r])=>names[k]+' '+r.m+'М ('+r.m*50+' мм)');
   if(rows.uz){
    const gap=((rows.uz.s+rows.uz.m/2)-(rows.km.s+rows.km.m/2))*50-(m.contactor.h+m.softStarter.h)/2;
    parts.push('Зазор КМ – УПП '+String(gap).replace('.',',')+' мм');
   }
   target.textContent=parts.join(' · ')+' · В конце свободно '+(32-maxEnd)+'М';
   problem();
  }catch(e){target.textContent='';problem(e.message);}
 }
 function paint(){
  const keys=['qf','km','uz'].filter(k=>rows[k]),out=$('#plateRows');
  const label=(k,r,name,title,n)=>'<input type="number" id="plate'+ids[k]+name+'" min="'+n+'" max="'+(name==='M'?32:31)+'" step="1" required value="'+r+'" aria-label="'+names[k]+' · '+title+'">';
  out.innerHTML='<b>Плата</b><b>Высота, М</b><b>Начало, М</b>'+keys.map(k=>
   '<span style="font-weight:'+(k===kind?'700':'500')+'">'+names[k]+'</span>'+
    label(k,rows[k].m,'M','Высота',1)+label(k,rows[k].s,'Slot','Начало',0)).join('');
  for(const [i,k] of keys.entries()){
   const input=$('#plate'+ids[k]+'M'),slot=$('#plate'+ids[k]+'Slot');
   input.oninput=()=>{
    if(!input.value)return;
    const was=rows[k].m;rows[k].m=input.valueAsNumber;
    // Keep an adjacent stack seated when shrinking a board. Isolated
    // boards retain their independent positions.
    if(Number.isInteger(rows[k].m)&&rows[k].m>0&&rows[k].m<=32){
     const delta=rows[k].m-was;
     for(let j=i+1;j<keys.length;j++){
      const prev=rows[keys[j-1]],next=rows[keys[j]];
      if(next.s!==prev.s+prev.m-delta)break;
      next.s+=delta;$('#plate'+ids[keys[j]]+'Slot').value=next.s;
     }
    }
    update();
   };
   slot.oninput=()=>{if(slot.value){rows[k].s=slot.valueAsNumber;update();}};
  }
  update();
 }
 function fit(){
  try{
   const draft=clone(project),q=install(draft);
   rows=suggestMotorPlates(draft,q);paint();
  }catch(e){problem(e.message);}
 }
 $('#plateAttach')?.addEventListener('change',()=>{if(isAttach())fit();else{rows=clone(initial);paint();}});
 $('#plateFit').onclick=fit;
 $('#platePack').onclick=()=>{
  let end=0;
  for(const k of ['qf','km','uz'])if(rows[k]){rows[k].s=end;end+=rows[k].m;}
  paint();
 };
 $('#plateRows').applyPlateEdit=()=>{
  if(!$('#editorForm').reportValidity())return;
  if(!change(p=>{install(p);setMotorPlates(p,d.id,rows);assertMotorChains(p);}))return problem($('#toast').textContent);
  $('#editor').close();
 };
 paint();
 $('#plate'+ids[kind]+'M')?.focus({preventScroll:true});
}
function applyAvrMove(id,slot,focus=false){
 selected=id;
 if(!change(p=>moveAvrAssembly(p,id,slot))){inspector();return;}
 if(focus)$('#surface').querySelector('[data-avr="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
}
function enableDrag(surface,{frontBounds:bounds,columnGrip:grip,columnGroups:groups,avrGrip}) {
 const root=surface.querySelector('.layout-drawing svg');
 if(layoutView==='internal')bindMotorCopyDrags(root,{getProject:()=>project,change,toast});
 const overlay=(tag,name)=>{
  const element=document.createElementNS(root.namespaceURI,tag);
  element.setAttribute('class',name);
  element.setAttribute('visibility','hidden');
  element.setAttribute('aria-hidden','true');
  root.append(element);
  return element;
 };
 const guide=overlay('line','column-drop-guide');
 guide.setAttribute('y1',grip.top);
 guide.setAttribute('y2',grip.bottom);
 const target=overlay('rect','device-drop-guide');
 const ghost=overlay('g','layout-drag-preview');
 let drag=null,suppressClick=false;
 const drawingPoint=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(root.getScreenCTM().inverse());
 const columnsWithout=id=>groups.filter(c=>c.id!==id);
 function insertionIndex(id,x){
  const columns=columnsWithout(id);
  const next=columns.findIndex(c=>x<c.x+c.width/2);
  return next<0?columns.length:next;
 }
 function finish(){
  drag=null;
  root.parentElement?.classList.remove('is-reordering');
  for(const element of [guide,target,ghost])element.setAttribute('visibility','hidden');
  ghost.replaceChildren();
 }
 // Moving the mounting group is distinct from moving the QF or its entire
 // cabinet. An ordinary click on the plate or either component still edits it.
 if(layoutView==='internal')for(const el of root.querySelectorAll('[data-plate]')){
  const q=project.devices.find(a=>a.id===el.dataset.plate);
  if(!q?.motorChain?.integrated)continue;
  el.onclick=()=>motorPlateDialog(q,'qf');
  el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();motorPlateDialog(q,'qf');}};
 }
 const motorHit='[data-object^="motor:"]';
 if(layoutView==='internal')for(const el of root.querySelectorAll(motorHit)){
  el.style.cursor='grab';
  el.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown Home End');
  const label=el.getAttribute('aria-label')||'Пуск двигателя';
  const title=document.createElementNS(root.namespaceURI,'title');
  title.textContent=label+'. Щелчок — настройка, перетаскивание или ↑ / ↓ — перемещение платы.';
  el.setAttribute('aria-label',title.textContent);
  el.append(title);
 }
 function motorGrip(el){
  if(layoutView!=='internal'||!el.matches(motorHit))return null;
  const key=el.dataset.object,[,id,part,board]=key.split(':'),d=project.devices.find(a=>a.id===id);
  const kind=(part==='plate'?board:part)==='uz'?'uz':'km';
  const range=motorPlateTravel(project,d,kind);
  if(!range)return null;
  const prefix='motor:'+id,tag=v=>'[data-motor-part="'+CSS.escape(v)+'"]';
  const plate=tag(prefix+':plate:'+(range.steps?kind:'km'));
  const box=root.querySelector('.s-MOUNT'+plate+',.s-MOUNT'+tag(prefix))?.getBBox();
  const tags=[plate,tag(prefix),...(range.steps?[tag(prefix+':'+kind)]:[tag(prefix+':km'),tag(prefix+':uz')])];
  if(!range.steps||kind==='uz')for(const extra of d.motorChain.softStarterCopies??[])tags.push(tag('motor-copy:'+extra.id));
  const selector=tags.join(',');
  if(!box)return null;
  // Old detached boards occupied the entire bay. Their first movement
  // compacts the empty margins only; the centered KM and STS stay together.
  const trim=range.steps||d.motorChain.directFeed||Number.isFinite(d.motorChain.plateOffsetMm)?0:range.max;
  const inset=trim?(range.direction===1?range.offset:trim-range.offset):0;
  return {...range,selector,key,id,kind,trim,inset,column:d.motorChain.columnId,x:box.x,y:box.y+inset,w:box.width,h:box.height-trim};
 }
 function motorDrop(m,dy){
  const desired=Math.max(m.min,Math.min(m.max,m.offset+m.direction*Math.round(dy)));
  const next=m.steps?m.steps.reduce((a,b)=>Math.abs(a-desired)<=Math.abs(b-desired)?a:b):desired;
  return {next,dy:(next-m.offset)*m.direction};
 }
 function commitMotor(m,next,focus=false){
  if(next!==m.offset&&!change(p=>moveMotorPlate(p,m.id,next,m.kind)))return;
  if(focus)surface.querySelector('[data-object="'+CSS.escape(m.key)+'"]')?.focus({preventScroll:true});
  if(m.max===m.min)return toast('Место занято. Нажмите на край платы, чтобы изменить высоту или сблизить платы.');
  const pos='Смещение платы '+next+' мм. Доступный ход: '+m.min+'–'+m.max+' мм.';
  toast(next===m.offset?'Граница перемещения. '+pos:pos);
 }
 function deviceDrop(start,at){
  if(start.motor){
   const c=project.columns.find(c=>c.id===start.motor.column);
   const x=at.x-bounds.left;
   if(!c||x<c.x||x>c.x+columnWidth(c))return null;
   return motorDrop(start.motor,at.y-start.point.y);
  }
  if(!bounds||at.y<bounds.top||at.y>bounds.bottom)return null;
  const x=at.x-bounds.left,c=project.columns.find(c=>x>=c.x&&x<c.x+columnWidth(c));
  if(!c)return null;
  if(start.avr){
   const {slot,slots,modules}=start.avr;
   if(c.id!==start.id||!slots.length)return null;
   const wanted=slot+Math.round((at.y-start.point.y)/50);
   const s=slots.reduce((a,b)=>Math.abs(wanted-a)<=Math.abs(wanted-b)?a:b);
   return {c,s,modules};
  }
  const d=project.devices.find(d=>d.id===start.id);
  const slot=d.slot+Math.round((at.y-start.point.y)/50);
  return deviceDragPlan(project,d,c,slot,start.plate);
 }
 function drawGhost(start){
  const group=groups.find(c=>c.id===start.id);
  const d=project.devices.find(d=>d.id===start.id);
  const ids=start.plate&&!start.avr?project.devices.filter(v=>v.columnId===d.columnId&&v.slot===d.slot).map(v=>v.id):[start.id];
  const selector=start.motor?start.motor.selector:start.column?'.layout-drawing svg > :not([data-object]):not([data-plate]):not([aria-hidden])':
   ids.map(id=>`[data-layout-part="${CSS.escape(id)}"]`).join(',')+
    (start.plate?`,[data-din-row="${CSS.escape(start.id)}"]`:'');
  for(const element of surface.querySelectorAll(selector)){
   const box=element.getBBox();
   if(start.column&&(box.x<group.x-2||box.x+box.width>group.x+group.width+2))continue;
   if(start.avr&&(box.y<avrGrip.y-1||box.y+box.height>avrGrip.y+avrGrip.h+1||
    box.x<avrGrip.x-1||box.x+box.width>avrGrip.x+avrGrip.w+1))continue;
   if(bounds&&(box.y<bounds.top-110||box.y+box.height>bounds.bottom))continue;
   const copy=element.cloneNode(true);
   if(start.motor?.trim&&element.matches('.s-MOUNT,.s-JAMB')){
    copy.setAttribute('y',box.y+start.motor.inset);
    copy.setAttribute('height',box.height-start.motor.trim);
   }
   ghost.append(copy);
  }
  ghost.setAttribute('visibility','visible');
 }
 const avrGripNode=root.querySelector('[data-avr]');
 if(avrGripNode)avrGripNode.onclick=()=>{selected=avrGripNode.dataset.avr;inspector();};
 root.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  suppressClick=false;
  const avr=e.target.dataset.avr?avrMoveOptions(project,e.target.dataset.avr):null;
  const plate=Boolean(e.target.dataset.plate),id=avr?.columnId??e.target.dataset.plate??e.target.dataset.object;
  const column=e.target.classList.contains('s-COLUMN_GRIP'),motor=motorGrip(e.target);
  if(!column&&!avr&&!motor&&(!bounds||!project.devices.some(d=>d.id===id)))return;
  const point=drawingPoint(e);
  if(!column&&(point.y<bounds.top||point.y>bounds.bottom))return;
  drag={id,column,plate,avr,motor,pointer:e.pointerId,clientX:e.clientX,clientY:e.clientY,point,active:false};
 });
 root.addEventListener('pointermove',e=>{
  if(e.pointerId!==drag?.pointer||!e.buttons)return;
  if(!drag.active){
   if(Math.hypot(e.clientX-drag.clientX,e.clientY-drag.clientY)<8)return;
   root.setPointerCapture(e.pointerId);
   drag.active=true;
   clearPreviousDropNotice();
   root.parentElement.classList.add('is-reordering');
   drawGhost(drag);
  }
  const at=drawingPoint(e);
  ghost.setAttribute('transform',`translate(${at.x-drag.point.x} ${drag.column?0:at.y-drag.point.y})`);
  if(!drag.column){
   const drop=deviceDrop(drag,at);
   target.setAttribute('visibility',drop?'visible':'hidden');
   if(!drop)return;
   if(drag.motor){
    const {x,y,w,h}=drag.motor;
    ghost.setAttribute('transform','translate(0 '+drop.dy+')');
    target.classList.remove('is-invalid');
    target.setAttribute('x',x);
    target.setAttribute('y',y+drop.dy);
    target.setAttribute('width',w);
    target.setAttribute('height',h);
    return;
   }
   const {c,d,s,error}=drop;
   if(drag.avr)ghost.setAttribute('transform','translate(0 '+(s-drag.avr.slot)*50+')');
   const x=bounds.left+c.x+(c.cableLeft??0)+c.busLeft;
   target.classList.toggle('is-invalid',Boolean(error));
   target.setAttribute('x',x);
   target.setAttribute('y',bounds.bottom-2000+s*50);
   target.setAttribute('width',c.width);
   const preview=drop.join?{...d,orientation:'horizontal'}:d;
   target.setAttribute('height',(drop.modules??moduleRule(preview,project.settings.form).m)*50);
   return;
  }
  const index=insertionIndex(drag.id,at.x),columns=columnsWithout(drag.id);
  const last=groups.at(-1),x=columns[index]?.x??last.x+last.width;
  guide.setAttribute('x1',x);
  guide.setAttribute('x2',x);
  guide.setAttribute('visibility',canMoveColumn(project,drag.id,index)?'visible':'hidden');
 });
 root.addEventListener('pointerup',e=>{
  if(e.pointerId!==drag?.pointer)return;
  const start=drag;
  finish();
  if(!start.active)return;
  suppressClick=true;
  const at=drawingPoint(e);
  if(start.column){
   const index=insertionIndex(start.id,at.x);
   if(index===project.columns.findIndex(c=>c.id===start.id))return;
   selected=start.id;
   change(p=>moveColumn(p,start.id,index));
   return;
  }
  const drop=deviceDrop(start,at);
  if(start.motor){
   if(drop)commitMotor(start.motor,drop.next);
   else toast('Плата перемещается по вертикали в своей раме. Для переноса рамы потяните за верхнюю кромку.');
   return;
  }
  if(!drop)return;
  if(start.avr){
   if(drop.s!==start.avr.slot)applyAvrMove(start.id,drop.s);
   else{selected=start.id;inspector();toast('Сборка АВР на границе свободной зоны.');}
   return;
  }
  applyDeviceDrop(drop);
 });
 root.addEventListener('pointercancel',finish);
 root.addEventListener('lostpointercapture',finish);
 root.addEventListener('click',e=>{
  if(suppressClick){e.stopPropagation();suppressClick=false;}
 },true);
 root.addEventListener('keydown',e=>{
  if(e.target.matches(motorHit)&&['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
   const m=motorGrip(e.target);if(!m)return;
   e.preventDefault();
   const step=m.steps?(e.shiftKey?100:50):(e.shiftKey?10:1);
   const dy=e.key==='Home'?-Infinity:e.key==='End'?Infinity:e.key==='ArrowUp'?-step:step;
   commitMotor(m,motorDrop(m,dy).next,true);
   return;
  }
  if(e.target.dataset.avr){
   const id=e.target.dataset.avr,plan=avrMoveOptions(project,id);
   if(!plan)return;
   if(e.key==='Enter'||e.key===' '){e.preventDefault();selected=id;inspector();return;}
   if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
   e.preventDefault();
   const i=plan.slots.indexOf(plan.slot),next=e.key==='Home'?plan.slots[0]:e.key==='End'?plan.slots.at(-1):
    plan.slots[i+(e.key==='ArrowUp'?-1:1)];
   if(Number.isInteger(next)&&next!==plan.slot)applyAvrMove(id,next,true);
   return;
  }
  if(e.target.dataset.plate&&['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();
   const d=project.devices.find(d=>d.id===e.target.dataset.plate);
   if(change(p=>moveMountingPlate(p,d.id,d.columnId,d.slot+(e.key==='ArrowUp'?-1:1))))
    surface.querySelector(`[data-plate="${CSS.escape(d.id)}"]`)?.focus({preventScroll:true});
   return;
  }
  if(!e.target.classList.contains('s-COLUMN_GRIP')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  const id=e.target.dataset.object,index=project.columns.findIndex(c=>c.id===id)+(e.key==='ArrowLeft'?-1:1);
  if(!canMoveColumn(project,id,index))return;
  selected=id;
  if(change(p=>moveColumn(p,id,index)))surface.querySelector(`.s-COLUMN_GRIP[data-object="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
 });
}
function action(a){if(a==='showBus'||a==='showThermal'){view=a==='showBus'?'bus':'thermal';render();return;}if(a==='surveyParameters')return surveyParametersDialog();if(a==='surveyDwg'||a==='surveyDwgSegmented')return downloadSurveyDwg(a==='surveyDwgSegmented');if(a==='layoutColumns'){const open=layoutColumnsOpen;selected=null;layoutColumnsOpen=!open;inspector();return;}if(a==='fitDrawing')return viewport?.fit();if(a==='doors'){if(sceneMode!=='closed'){sceneMode='closed';render();}else scene?.toggleDoors();return}if(a==='zoomIn'||a==='zoomOut')return viewport?.step(a==='zoomIn'?1.25:.8);if(a==='settings')return settingsDialog();if(a==='reset'){checkpoint();project={...currentNewProject(),name:project.name};resetDrawingCameras();selected=null;persist();render();toast('Щит очищен. Предыдущее состояние доступно по кнопке отмены.');return}if(a==='add')return deviceDialog();if(a==='column')return columnDialog();if(a==='auto'||a==='layoutFromScheme'){
 const rebuild=a==='auto'||!project.columns.length;
 if(rebuild&&project.columns.length&&!confirm('Заново расставить аппараты текущего щита? Ручная компоновка будет заменена.'))return;
 if(rebuild&&!change(p=>autoLayout(p)))return;
 view='layout';render();return;
}if(['sheet','front','internal','top'].includes(a)){if(view==='3d')scene?.view(a);else{layoutView=a;render()}return}if(a==='iso'){scene?.view('iso');return}if(['devices','construct','summary'].includes(a)){bomKind=a;render();return}if(a==='dxf')download(view==='scheme'?'Однолинейная схема.dxf':`Компоновка_${layoutView}.dxf`,dxf2d(view==='scheme'?schematic(project):elevation(project,layoutView)),'application/dxf');if(a==='dxf3'){download('НКУ_3D.dxf',dxf3d(project),'application/dxf');toast('DXF готов. Аппараты показаны габаритными контурами, каждая колонна — отдельный блок.')}if(a==='png'&&scene){const link=document.createElement('a');link.href=scene.png();link.download='НКУ.png';link.click()}if(a==='csv'||a==='csvReview')return downloadBom(a==='csvReview');}
function showDialog(mode,title,body){dialogMode=mode;$('#dialogTitle').textContent=title;$('#dialogCaption').textContent=mode==='device'||mode==='motor'?'АППАРАТ':mode==='settings'?'ПРОЕКТ':mode==='column'?'КОНСТРУКТИВ':mode==='survey'?'ОПРОСНЫЙ ЛИСТ':'ИСТОЧНИКИ';$('#dialogBody').onchange=null;$('#dialogBody').innerHTML=body;const removable=mode==='device'?project.devices.some(d=>d.id===editing?.id):mode==='column'&&project.columns.some(c=>c.id===editing?.id);$('#deleteDevice').hidden=!removable;$('#deleteDevice').textContent=mode==='column'?'Удалить колонну':'Удалить аппарат';if(!$('#editor').open)$('#editor').showModal();}
function deviceDialog(d=null,role='feeder',section=1,columnId=null){
 editing=d?clone(d):newDevice(clone(project),role,section);
 if(d?.kind==='breaker'&&d.frame.startsWith('CCB')&&article(d))editing.rating=d.tripRating;
 deviceTab='main';
 if(columnId)editing.columnId=columnId;
 deviceForm();
}
function deviceCableField(d){
 if(d.role==='tie')return '';
 const incoming=d.role==='incoming',side=incoming?'supply':'outlet';
 return select(incoming?'Ввод кабеля':'Выход кабеля',side,['top','bottom'],d[side],
  incoming?{top:'Сверху',bottom:'Снизу'}:{top:'Вверх',bottom:'Вниз'});
}
function deviceForm(quantity=1){if(isModular(editing))return modularForm(quantity);const d=editing;applyCardDriveDefaults(d);const f=FAMILIES[d.frame],isNew=!project.devices.some(x=>x.id===d.id),main=`<div class="form-grid device-pane" data-pane="main">${field('Обозначение','name',d.name)}${isNew?field('Количество одинаковых аппаратов','quantity',quantity,'number','min="1" max="50" required'):''}${select('Назначение','role',Object.keys(roleLabel),d.role,roleLabel)}${select('Секция','section',sections(project),d.section)}${select('Типоразмер','frame',Object.keys(FAMILIES),d.frame,modularFamilyLabels)}${select('Аппарат','kind',['breaker','switch'],d.kind,{breaker:'Автоматический выключатель',switch:'Выключатель-разъединитель'})}${select('Полюсов','poles',[3,4],d.poles)}${select('Номинал аппарата, А','rating',f.ratings,d.rating)}${select('Расцепитель','trip',d.kind==='switch'?['Без расцепителя']:f.trips,d.kind==='switch'?'Без расцепителя':d.trip)}${d.kind==='breaker'&&f.family!=='CCB'?select('Номинал расцепителя, А','tripRating',tripNominals(d),d.tripRating??d.rating):''}${select('Исполнение','mount',f.mounts,d.mount,mountLabel)}${f.family==='CCB'?select('Ориентация','orientation',['vertical','horizontal'],d.orientation,{vertical:'Вертикально',horizontal:'Горизонтально'}):''}${f.family==='CCB'?select('Отключающая способность Icu, кА','icu',Object.keys(ccbLevels),d.icu??50):''}${deviceCableField(d)}<div class="note full" id="resolvedArticle"></div></div>`,accessories=`<div class="form-grid device-pane" data-pane="accessories"><h3>Принадлежности</h3>${check(f.family==='CCB'?'Моторный привод · 220 В AC':'Моторный привод','motor',d.motor)}${f.family==='CCB'?'<div class="note full" id="motorInfo"></div>':''}${check('Независимый расцепитель MX','mx',d.mx)}${check('Минимальное напряжение MN','mn',d.mn)}${field('Количество контактов OF','of',d.of,'number','min="0" max="12"')}${check('Контакт SD','sd',d.sd)}${check('Контакт SDE','sde',d.sde)}${check('Modbus через IFM','comm',d.comm)}${select('Сигналы IFM','ifmSignals',['both','ti','ts','all','tsTu'],d.ifmSignals??'both',{both:'ТИ и ТС · BSCM',ti:'Только ТИ',ts:'Только ТС · BSCM',all:'ТИ, ТС и ТУ · Motor COM',tsTu:'ТС и ТУ · Motor COM'})}${check('Аппарат перед автоматом','upstream',d.upstream)}${select('Аппарат','upstreamFrame',['SD','CCB NA','KM'],d.upstreamFrame,{KM:'Контактор KM'})}${field('Номинальный ток, А','upstreamRating',d.upstreamRating,'number','min="16" max="1250"')}</div>`;showDialog('device',d.name,`<div class="device-tabs"><button type="button" data-device-tab="main">Аппарат</button><button type="button" data-device-tab="accessories">Аксессуары</button>${motorTab(d)}</div>${main}${accessories}${motorFields(project,d)}<div id="formError"></div>`);
 const refView=()=>{
  for(const key of ['upstreamFrame','upstreamRating']){const el=$('#dialogBody [name="'+key+'"]');if(el){el.closest('label').hidden=!editing.upstream;el.disabled=!editing.upstream;}}
  const nominal=$('#dialogBody [name="tripRating"]'),tripField=$('#dialogBody [name="trip"]');
  if(nominal)nominal.innerHTML=option(tripNominals(editing),editing.tripRating);
  const catalogCcb=f.family==='CCB'&&editing.kind==='breaker';
  const smartChoice=project.settings.smartPanel&&requiresSmart5E(editing)?smartMeasurement(editing,{project}):null;
  const require5=!!smartChoice&&!smartChoice.statusOnly;
  const available=catalogCcb?ccbCatalogTrips(editing):deviceTripTypes(editing);
  const trips=require5?available.filter(trip=>trip===smartTrip(editing)):available,unsupported=editing.kind==='breaker'&&!trips.includes(editing.trip);
  if(tripField&&editing.kind==='breaker'){
   tripField.innerHTML=(unsupported?`<option value="${E(editing.trip)}" selected disabled>${E(editing.trip)} · ${require5?'без обязательных измерений':'вне каталога'}</option>`:'')+
    option(trips,editing.trip,{'SystemeLogic 1.3M':'SystemeLogic 1.3M · защита двигателя','SystemeLogic 2.3M':'SystemeLogic 2.3M · защита двигателя'});
  }
  if(catalogCcb){
   const ratings=require5||logicIn(editing)?FAMILIES[editing.frame].ratings.filter(rating=>{
    const v={...editing,rating,tripRating:rating,trip:require5?smartTrip(editing):editing.trip};
    v.logicIn=logicIn(v);return !!article(v);
   }):ccbRatedCurrents(editing),field=$('#dialogBody [name="rating"]');
   const legacy=ratings.includes(editing.rating)?'':`<option value="${editing.rating}" selected disabled>${editing.rating} · вне каталога</option>`;
   field.innerHTML=legacy+option(ratings,editing.rating);
  }
  const comm=$('#dialogBody [name="comm"]');
  if(comm){
   comm.disabled=!supportsIfm(editing);
   comm.checked=!comm.disabled&&editing.comm;
   const sig=$('#dialogBody [name="ifmSignals"]');sig.closest('label').hidden=!comm.checked;
   const auto=policyActive(project);
   const telemetry=['SystemeLogic 5.2E','SystemeLogic 5.3E'].includes(editing.trip);
   const controlled=protectAvrDevice(project,editing);
   for(const opt of sig.options)opt.disabled=(require5?['ts','tsTu'].includes(opt.value):!telemetry&&['ti','both','all'].includes(opt.value))||(controlled&&['all','tsTu'].includes(opt.value));
   if(!auto&&!require5&&comm.checked&&sig.selectedOptions[0]?.disabled){sig.value='ts';editing.ifmSignals='ts';}
   comm.title=comm.disabled?'Недоступно для выбранного расцепителя':require5?'IFM нужен для передачи измерений':'';
   if(require5&&telemetry){comm.checked=true;comm.disabled=true;sig.closest('label').hidden=false;}
   comm.closest('label').hidden=auto;
   if(auto){sig.closest('label').hidden=true;sig.disabled=true;comm.disabled=true;}
  }
  if(catalogCcb&&logicIn(editing))editing.logicIn=logicIn(editing);
  const r=article(catalogCcb?{...editing,tripRating:editing.rating}:editing);
  $('#resolvedArticle').textContent=unsupported?`Для ${editing.frame} ${editing.rating} А доступны ${trips.join(', ')}.`:
   r?`Артикул: ${r.code}. ${r.included}`:'Выберите совместимое сочетание номинала, расцепителя и исполнения.';
  if(smartChoice?.notice)$('#resolvedArticle').textContent+=' '+smartChoice.notice;
  if(require5)$('#resolvedArticle').textContent+=' '+smartTrip(editing)+' · In '+(logicIn({...editing,trip:smartTrip(editing)})??editing.rating)+' А · Ir '+editing.rating+' А.';
  const motorInfo=$('#motorInfo');
  if(motorInfo){
   const selection=motorCatalogue.motorSelection?.(editing),fallback=ownMotorFallback(project,editing);
   const target=editing.role==='feeder'?
    (policyActive(project)?(editing.motor?
      'В умном щите привод автоматически включает проектное ТУ ВКЛ/ОТКЛ через два выхода DO. Команды и обратная связь видны в «Умный щит → Сигналы».':
      'Выберите моторный привод, если нужен дистанционный ВКЛ/ОТКЛ. Сигналы подберутся автоматически.'):
    'При включении «Умного щита» выбранный моторный привод добавит две команды ТУ. Для обычного щита это только комплектация.'):
    'Для АВР управление вводным/секционным аппаратом через местный контроллер с блокировками.';
   motorInfo.textContent=(fallback?'Будет подобран стационарный '+fallback.ref+' с приводом '+fallback.motorRef+'. Ток, Icu, полюса и расцепитель сохраняются. ':
     editing.motor&&selection?[selection.blocked?'Привод не подобран: '+selection.reason:'Артикул привода: '+selection.ref,selection.alternative].filter(Boolean).join(' ')+' ':'')+
     target+(mountMigrationText(editing)?' '+mountMigrationText(editing):'');
  }
  const skipped=isNew?feederSelection(project,editing).skipped:[];
  if(skipped.length)$('#resolvedArticle').textContent+=' Общие настройки недоступны для этого аппарата ('+skipped.join(', ')+').';
 };refView();
 if(f.family==='ACB')for(const key of ['motor','mx','mn','of','sd','sde','comm']){const el=$('#dialogBody [name="'+key+'"]');if(el)el.closest('label').hidden=true;}
 bindMotorFields(project,editing,$('#dialogBody'));
 if(deviceTab==='motorChain'&&!motorTab(editing))deviceTab='main';
 const activateTab=tab=>{deviceTab=tab;$('#dialogBody').querySelectorAll('[data-pane]').forEach(pane=>pane.hidden=pane.dataset.pane!==tab);$('#dialogBody').querySelectorAll('[data-device-tab]').forEach(button=>button.classList.toggle('active',button.dataset.deviceTab===tab));};
 $('#dialogBody').querySelectorAll('[data-device-tab]').forEach(button=>button.onclick=()=>activateTab(button.dataset.deviceTab));activateTab(deviceTab);
 $('#dialogBody').onchange=e=>{readDevice(e.target.name);refView()};
 $('#dialogBody [name="role"]').onchange=()=>{readDevice();if(isNew){const seed=newDevice(clone(project),editing.role,editing.section);for(const key of ['frame','kind','rating','tripRating','trip','mount','icu','orientation','connection'])editing[key]=seed[key];}deviceForm($('#dialogBody [name="quantity"]')?.value||1)};
 $('#dialogBody [name="frame"]').onchange=e=>switchFrame(e.target.value);
 $('#dialogBody [name="kind"]').onchange=()=>{readDevice();deviceForm();};
}
function switchFrame(frame){
 const quantity=$('#dialogBody [name="quantity"]')?.value||1;
 const previous=editing.frame;
 readDevice();
 editing.frame=previous;
 if(modularCatalog[frame]){
  const draft={...editing,frame};
  const record=modularSelection(draft,{poles:editing.poles,rating:editing.rating})||
   modularSelection(draft,{poles:editing.poles})||modularSelection(draft);
  Object.assign(editing,modularDevice(record));
 }else{
  setDeviceFrame(project,editing,frame);
 }
 deviceForm(quantity);
}

function modularForm(quantity){
 const d=editing,f=FAMILIES[d.frame],record=modularReference(d);
 const isNew=!project.devices.some(x=>x.id===d.id);
 const variants=modularCatalog[d.frame].filter(r=>r.poles===d.poles&&r.rating===d.rating);
 const variantLabels=Object.fromEntries(variants.map(r=>[r.code,[
  r.code,r.curve,r.residualMa&&`${r.residualType} · ${r.residualMa} мА`,`Icn ${r.icn} кА`,r.residualMa&&`${r.pitch} мм`,
 ].filter(Boolean).join(' · ')]));
 const ratingOptions=f.ratings.filter(r=>modularCatalog[d.frame].some(v=>v.poles===d.poles&&v.rating===r));
 const poleOptions=[...new Set(modularCatalog[d.frame].map(r=>r.poles))];
 const note=record?[
  `Icn ${record.icn} кА`,record.icu&&`Icu ${record.icu} кА при 380–415 В`,
  `Ui ${record.ui} В`,`${record.size.map(n=>Number(n.toFixed(1))).join(' × ')} мм`,
 ].filter(Boolean).join(' · '):'Выберите референс из каталога.';
 const selection=smartModular.resolveModularContacts(project,d);
 const automatic=policyActive(project);
 const options=['auto','off','dk','sk','contacts'];
 const labels={auto:'Авто по профилю проекта',off:'Без контактов',dk:'ДК / OF · положение',sk:'СК / SD · аварийное отключение',contacts:'ДК + СК'};
 const entries=Array.isArray(smartModular.modularMxParts)?smartModular.modularMxParts:Object.values(smartModular.modularMxParts??{});
 const supported=smartModular.modularContactParts&&['S9FN','S9FH','S9HH','S9D'].includes(d.frame);
 const mx=[{ref:'',label:'Без MX'},...entries.filter(x=>x.ref&&(!x.frames||x.frames.includes(d.frame)))];
 const refLabel=Object.fromEntries(mx.map(x=>[x.ref,x.ref?x.ref+' · '+(x.label??x.name??'Независимый расцепитель'):x.label]));
 const tabs='<div class="device-tabs"><button type="button" data-device-tab="main">Аппарат</button><button type="button" data-device-tab="accessories">Аксессуары</button>'+motorTab(d)+'</div>';
 showDialog('device',d.name,tabs+`<div class="form-grid device-pane" data-pane="main">
  ${field('Обозначение','name',d.name)}
  ${isNew?field('Количество одинаковых аппаратов','quantity',quantity,'number','min="1" max="50" required'):''}
  ${select('Назначение','role',Object.keys(roleLabel),d.role,roleLabel)}
  ${select('Секция','section',sections(project),d.section)}${deviceCableField(d)}
  ${select('Типоразмер','frame',Object.keys(FAMILIES),d.frame,modularFamilyLabels)}
  ${select('Полюсов','poles',poleOptions,d.poles,record?.poleLabel?{[record.poles]:record.poleLabel}:{})}
  ${select('Номинал аппарата, А','rating',ratingOptions,d.rating)}
  ${select('Референс','catalogCode',variants.map(r=>r.code),d.catalogCode,variantLabels)}
  <div class="note full">DIN-рейка 35 мм · вертикальная установка<br>${E(note)}</div>
 </div><div class="form-grid device-pane" data-pane="accessories">
  <h3>Модульные аксессуары Systeme Electric</h3>
  ${supported?(automatic?'<div class="note full">ДК и СК подбираются автоматически для совместимых аппаратов; независимый расцепитель MX остаётся явным выбором.</div>':select('Боковые контакты','modularMode',options,d.smartMode??'auto',labels)):'<div class="note full">ДК и СК для выбранной серии недоступны.</div>'}
  ${supported&&mx.length>1?select('Независимый расцепитель','modularMx',mx.map(x=>x.ref),d.modularMx??'',refLabel):''}
  <div class="full" id="modularPreview" aria-live="polite"></div>
 </div>${motorFields(project,d)}<div id="formError"></div>`);
 bindMotorFields(project,editing,$('#dialogBody'));
 if(deviceTab==='motorChain'&&!motorTab(editing))deviceTab='main';
 const activateTab=tab=>{deviceTab=tab;$('#dialogBody').querySelectorAll('[data-pane]').forEach(pane=>pane.hidden=pane.dataset.pane!==tab);$('#dialogBody').querySelectorAll('[data-device-tab]').forEach(button=>button.classList.toggle('active',button.dataset.deviceTab===tab));};
 $('#dialogBody').querySelectorAll('[data-device-tab]').forEach(button=>button.onclick=()=>activateTab(button.dataset.deviceTab));activateTab(deviceTab);
 $('#dialogBody [name="frame"]').onchange=e=>switchFrame(e.target.value);
 const preview=()=>{
  const area=$('#modularPreview');if(!supported||!area)return;
  const data=values(),draft={...d,smartMode:data.modularMode,modularMx:data.modularMx};
  const sel=smartModular.resolveModularContacts(project,draft),g=modularPreview(project,draft,modularDrawing);
  const labels=[...sel.accessories].reverse().map(a=>'<div><b>'+E(a.short)+'</b> · '+E(a.ref)+' · '+a.width+' мм</div>').join('');
  area.innerHTML='<div class="aux-preview"><div class="layout-drawing">'+(g?svg(g):'')+'</div><div><strong>На DIN-рейке: '+smartModular.modularContactSpan(project,draft)+' мм</strong>'+
    '<div>Слева направо</div>'+labels+'<div><b>'+E(d.frame)+'</b> · '+E(d.catalogCode)+'</div><small>'+
    (project.settings.smartPanel?sel.contacts.length+' DI · ДК и СК учитываются отдельно':'Обычный щит · без назначения DI')+
    '</small></div></div><div class="note full">'+E(sel.check||'Контакты устанавливаются слева. MX нужен только для отключения внешней командой.')+'</div>';
 };
 preview();
 $('#dialogBody').onchange=e=>{
  if(['modularMode','modularMx'].includes(e.target.name))return preview();
  if(!['poles','rating','catalogCode'].includes(e.target.name))return;
  const amount=$('#dialogBody [name="quantity"]')?.value||1;
  readDevice();
  modularForm(amount);
 };
}

function values(){const data={};for(const el of $('#editorForm').elements){if(!el.name)continue;data[el.name]=el.type==='checkbox'?el.checked:el.value}return data;}
function applyCardDriveDefaults(d){
 if(FAMILIES[d.frame]?.family!=='CCB')return;
 const oldV=d.controlVoltage??220,oldType=d.controlCurrent??'AC';
 // The removed selector governed all accessories in legacy files. Preserve
 // explicitly stored release supplies; only the breaker actuator switches to 220 AC.
 if(oldV!==220||oldType!=='AC')for(const [flag,key] of [['mx','mx'],['mn','mn']])if(d[flag]){d[key+'Voltage']??=oldV;d[key+'Current']??=oldType;}
 d.controlVoltage=220;d.controlCurrent='AC';delete d.ulpLengthM;
}
function readDevice(changed,applyMotor=false){
 const data=values();
 readMotorFields(editing,data,{apply:applyMotor});
 if(changed==='orientation'&&data.orientation!==editing.orientation)editing.orientationManual=true;
 if(changed==='motor'&&data.motor===false&&policyActive(project)&&FAMILIES[editing.frame]?.family==='CCB'&&editing.role==='feeder'){
  delete editing.smartLegacyIfm;delete editing.smartMotorMigration;
  if(editing.smartTuWired==='both')delete editing.smartTuWired;
  if(['all','tsTu'].includes(data.ifmSignals))data.ifmSignals=data.ifmSignals==='all'?'both':'ts';
 }
 if(isModular(editing)){
  const old=modularReference(editing),draft={...editing,catalogCode:data.catalogCode};
  const constraints={poles:Number(data.poles),rating:Number(data.rating)};
  const exact=modularCatalog[editing.frame].find(r=>r.code===data.catalogCode&&r.poles===constraints.poles&&r.rating===constraints.rating);
  const residual=old?.residualMa?{residualType:old.residualType,residualMa:old.residualMa,pitch:old.pitch}:{};
  const record=exact||(old&&modularSelection(draft,{...constraints,curve:old.curve,icn:old.icn,...residual}))||
   modularSelection(draft,constraints)||modularSelection(draft,{poles:constraints.poles});
  if(data.name!==editing.name)editing.autoName=false;
  Object.assign(editing,{name:data.name,role:data.role,section:Number(data.section),outlet:data.outlet??editing.outlet},modularDevice(record));
  if(Object.hasOwn(data,'modularMode')){
   if(['off','dk','sk','contacts'].includes(data.modularMode))editing.smartMode=data.modularMode;
   else delete editing.smartMode;
  }
  if(Object.hasOwn(data,'modularMx')){
   if(data.modularMx)editing.modularMx=data.modularMx;
   else delete editing.modularMx;
  }
  return;
 }
 delete data.quantity;
 for(const key of ['section','poles','rating','of','upstreamRating'])data[key]=Number(data[key]);
 if(data.icu)data.icu=Number(data.icu);
 if(data.kind==='breaker'&&FAMILIES[data.frame]?.family==='CCB'){
  if(['trip','poles','icu'].includes(changed)){
   const draft={...editing,...data};
   const supported=ccbCatalogTrips(draft).filter(t=>!project.settings.smartPanel||t===smartTrip(draft));
   if(!supported.includes(data.trip)&&supported.length)data.trip=supported[0];
   const ratings=ccbRatedCurrents({...editing,...data});
   if(!project.settings.smartPanel&&!ratings.includes(data.rating)&&ratings.length)data.rating=ratings.find(r=>r>=data.rating)??ratings.at(-1);
  }
  data.tripRating=data.rating;
  data.logicIn=logicIn({...editing,...data});
 }
 if(data.kind==='breaker'&&FAMILIES[data.frame]?.family!=='CCB'&&['rating','poles'].includes(changed)){
  const trips=deviceTripTypes({...editing,...data});
  if(!trips.includes(data.trip))data.trip=trips[0];
 }
 const options=tripNominals({...editing,...data});
 const preferred=changed==='rating'||changed==='trip'?data.rating:Number(data.tripRating);
 data.tripRating=options.includes(preferred)?preferred:data.rating;
 if(data.comm&&!supportsIfm({...editing,...data}))data.comm=false;
 if(data.name!==editing.name)editing.autoName=false;
 if(changed==='of')editing.ofManual=true;
 if(editing.motorChain?.inline)data.orientation='horizontal';
 Object.assign(editing,data);
 applyCardDriveDefaults(editing);
}
function settingsDialog(){const s=project.settings;editing=null;showDialog('settings','Параметры проекта',`<div class="form-grid">${check('Умный щит','smartPanel',s.smartPanel)}${check('Термомониторинг','thermomonitoringEnabled',readThermoState(project).enabled)}${select('Исходная схема','scheme',['one','two-one','two-tie','three-tie','four-tie'],s.scheme,{'one':'Один ввод','two-one':'Два ввода, одна секция','two-tie':'Два ввода + секционный','three-tie':'Три ввода + секционный','four-tie':'Четыре ввода (2 сети + 2 ДГУ) + секционный'})}${select('Форма разделения','form',['2b','3b','4b'],s.form)}${select('Степень защиты','ip',['IP31','IP54'],s.ip)}${select('Полюсов по умолчанию','poles',[3,4],s.poles)}${field('Температура окружающей среды, °C','temperature',s.temperature,'number','min="-5" max="50" required')}${field('Номинал главных шин, А','mainCurrent',s.mainCurrent,'number','min="1" max="7000" required')}${select('Главные шины','mainPosition',['top','bottom'],s.mainPosition,{top:'Верхнее расположение',bottom:'Нижнее расположение'})}${select('Подбор главных шин','mainPackage',['auto',...busOptions(s).map(b=>b.id)],s.mainPackage,{auto:'Автоматически',...Object.fromEntries(busOptions(s).map(b=>[b.id,busLabel(b)]))})}${select('Вход вводных кабелей','incoming',['top','bottom'],s.incoming,{top:'Сверху',bottom:'Снизу'})}${select('Выход отходящих кабелей','outgoing',['top','bottom'],s.outgoing,{top:'Вверх',bottom:'Вниз'})}${select('Обслуживание','service',['front','rear'],s.service,{front:'Одностороннее, спереди',rear:'Двустороннее'})}${select('Глубина НКУ','depth',[600,1000],s.depth)}${select('Вводные аппараты','order',['center','edges'],s.order,incomerOrderLabels)}${select('Icw, кА / 1 с','icw',[50,65,85,100],s.icw)}${check('Вентилируемая крыша','ventilated',s.ventilated)}${check('Нейтраль N того же сечения','neutral',s.neutral)}</div>`);}
const compartmentLabels={busLeft:'Шинный отсек слева',busRight:'Шинный отсек справа',cableLeft:'Кабельный отсек слева',cable:'Кабельный отсек справа'};
function columnDialog(c=null){
 editing=c?clone(c):newColumn(clone(project));
 const compartments=Object.entries(compartmentChoices).map(([field,widths])=>select(compartmentLabels[field]+' · мм',field,
  ['auto',...widths],editing.compartments?.[field]??'auto',{auto:'Авто · '+(editing[field]??0)+' мм'})).join('');
 const role=editing.devices.length||motorOwner(project,editing)?kv('Назначение',roleLabel[editing.role])+kv('Секция',editing.section)
  :select('Роль колонки','role',['incoming','tie','feeder'],editing.role,roleLabel)+select('Секция','section',sections(project),editing.section);
 showDialog('column',c?columnLabel(project,c):'Добавить раму','<div class="form-grid">'+role+
  select('Основная ширина, мм','width',[700,1200],editing.width)+compartments+
  '<div class="note full">В режиме «Авто» ширина боковых отсеков пересчитывается при изменении трассы шин. Значение 0 мм убирает отсек.</div><div class="error full" id="formError" hidden></div></div>');
}
function editChangesPlacement(before,after,form){
 return ['frame','role','section','orientation','poles'].some(key=>before[key]!==after[key])||
  moduleRule(before,form).m!==moduleRule(after,form).m||
  (!before.frame.startsWith('ACB')&&before.mount!==after.mount);
}
$('#editorForm').onsubmit=e=>{
 e.preventDefault();
 if(dialogMode==='motorCopy')return submitMotorCopy?.();
 if(dialogMode==='motor'){
  if($('#plateRows')?.applyPlateEdit)return $('#plateRows').applyPlateEdit();
  const component=$('#dialogBody [data-mc-component]');
  if(component)return applyMotorComponent(component);
  readMotorFields(editing,values(),{apply:true});
  const errors=motorFormErrors(project,editing,1);
  if(errors.length){$('#formError').innerHTML='<div class="error">'+errors.map(E).join('<br>')+'</div>';return;}
  if(!change(p=>{
   const d=p.devices.find(q=>q.id===editing.id);
   if(!d)throw Error('Выключатель не найден.');
   const before=clone(d);
   if(editing.motorChain)d.motorChain=clone(editing.motorChain);
   else delete d.motorChain;
   if(d.motorChain?.inline){
    d.orientation='horizontal';d.orientationManual=true;
    if(editChangesPlacement(before,d,p.settings.form))repositionEditedDevice(p,d,before);
   }
  }))return;
  selected=editing.id;
 }else if(dialogMode==='device'){
  const amount=Math.max(1,Math.min(50,Number($('#editorForm [name="quantity"]')?.value)||1));
  readDevice(undefined,deviceTab==='motorChain');
  const previous=project.devices.find(d=>d.id===editing.id);
  if(previous?.motor&&editing.motor===false&&policyActive(project)&&FAMILIES[editing.frame]?.family==='CCB'&&editing.role==='feeder'){
   delete editing.smartLegacyIfm;delete editing.smartMotorMigration;
   if(editing.smartTuWired==='both')delete editing.smartTuWired;
   if(['all','tsTu'].includes(editing.ifmSignals))editing.ifmSignals=editing.ifmSignals==='all'?'both':'ts';
  }
  // The CCB selector presents the installed trip rating. Editing unrelated
  // fields must not overwrite the separately recorded frame nominal.
  if(previous?.kind==='breaker'&&editing.kind==='breaker'&&previous.frame===editing.frame&&
   FAMILIES[editing.frame]?.family==='CCB'&&previous.tripRating===editing.tripRating&&previous.rating>previous.tripRating)
   editing.rating=previous.rating;
  const measuring=project.settings.smartPanel?smartMeasurement(editing,{project}):{};
  if(measuring.patch)Object.assign(editing,measuring.patch);
  const errors=deviceIssues(editing);
  errors.push(...motorFormErrors(project,editing,amount));
  if(measuring.issue)errors.push(measuring.issue);
  if(editing.kind==='breaker'&&FAMILIES[editing.frame]?.family==='CCB'&&!article(editing))
   errors.push('Выберите номинал из каталожных вариантов для этого расцепителя.');
  if(errors.length){$('#formError').innerHTML='<div class="error">'+errors.map(E).join('<br>')+'</div>';return}
  const d=clone(editing),created=[];
  if(!change(p=>{
   allocateMotorColumn(p,d,newColumn,configureColumn);
   const i=p.devices.findIndex(x=>x.id===d.id);
   if(i>=0){
    const before=p.devices[i],reposition=editChangesPlacement(before,d,p.settings.form);
    if(FAMILIES[d.frame]?.family==='CCB'&&before.orientation!==d.orientation)d.orientationManual=true;
    updateEditedAccessories(p,d,before);
    p.devices[i]=d;
    if(d.motorChain&&!d.columnId&&!d.motorChain.integrated)return p.columns.length?placeAddedDevices(p,[d.id]):autoLayout(p);
    if(d.motorChain?.integrated)return; // applyEngineeringSettings positions QF and plate atomically.
    if(reposition&&p.columns.length)repositionEditedDevice(p,d,before);
    return;
   }
   for(let n=0;n<amount;n++){
    const seed=newDevice(p,d.role,d.section),copy={...seed,...d,id:seed.id,columnId:null,slot:0,lane:0};
    if(FAMILIES[d.frame]?.family==='CCB'&&d.orientation!==seed.orientation)copy.orientationManual=true;
    copy.name=d.autoName?seed.name:amount>1?d.name+' '+(n+1):d.name;
    p.devices.push(copy);created.push(copy.id);
   }
   if(d.motorChain?.integrated){
    const pending=p.devices.filter(x=>!x.columnId&&!created.includes(x.id));
    if(pending.length)p.columns.length?placeAddedDevices(p,pending.map(x=>x.id)):autoLayout(p);
    return;
   }
   const targetColumn=p.columns.find(c=>c.id===d.columnId);
   if(d.columnId&&d.role==='feeder'){
    try{placeInSelectedColumn(p,d.columnId,created);}
    catch(error){
     const out=$('#formError');
     if(out){out.innerHTML='<div class="error" role="alert">'+E(error.message)+'</div>';out.scrollIntoView({block:'nearest'});}
     throw error;
    }
   }else if(amount===1&&targetColumn&&!isModular(d)&&!targetColumn.sharedIncomers){
    moveDevice(p,created[0],targetColumn.id,0);
   }else if(p.columns.length)placeAddedDevices(p,created);
  },{keepPlacement:!previous&&d.role==='feeder'&&project.columns.length>0}))return;
  selected=created[0]||d.id;
 }else if(dialogMode==='settings'){
  const {order,thermomonitoringEnabled,...v}=values();
  for(const k of ['poles','temperature','mainCurrent','depth','icw'])v[k]=Number(v[k]);
  if(!change(p=>{
   if(v.mainPosition!==p.settings.mainPosition)p.settings.busPositionMode='manual';
   if(v.service!==p.settings.service){setService(p,v.service);v.depth=p.settings.depth;}
   if(v.incoming!==p.settings.incoming)for(const d of p.devices.filter(d=>d.role==='incoming'))d.supply=v.incoming;
   if(v.outgoing!==p.settings.outgoing)for(const d of p.devices.filter(d=>d.role==='feeder'))d.outlet=v.outgoing;
   if(v.form!==p.settings.form)setForm(p,v.form);
   Object.assign(p.settings,v);setScheme(p,v.scheme);setIncomerOrder(p,order);if(p.settings.smartPanel)activateSmartPolicy(p);setThermoEnabled(p,thermomonitoringEnabled);
  }))return;
 }else if(dialogMode==='source'){
  const v=values(),id=editing.id;
  if(!change(p=>setInputSource(p,id,v)))return;
 }else if(dialogMode==='survey'){
  const v=values();
  for(const el of $('#editorForm').querySelectorAll('[data-survey-auto]'))v[el.name]=project.survey?.[el.name]??'';
  if(!change(p=>p.survey={...p.survey,...Object.fromEntries(surveyFields.map(([key])=>[key,String(v[key]||'').trim().slice(0,80)]))}))return;
 }else if(dialogMode==='column'){
  const v=values(),c={...editing,role:v.role??editing.role,section:Number(v.section??editing.section),width:Number(v.width)};
  c.compartments=Object.fromEntries(Object.keys(compartmentChoices).filter(k=>v[k]!=='auto').map(k=>[k,Number(v[k])]));
  if(!change(p=>configureColumn(p,c)))return;
  selected=c.id;
 }
 $('#editor').close();render();
};
$('#deleteDevice').onclick=()=>{
 if(!editing)return;
 const {id}=editing,column=dialogMode==='column',empty=column&&!project.columns.find(c=>c.id===id)?.devices.length;
 if(!change(p=>column?removeColumn(p,id):removeDevice(p,id)))return;
 selected=null;
 $('#editor').close();
 render();
 if(column)toast(empty?'Пустая колонна удалена.':'Колонна удалена. Аппараты размещены в доступных колоннах.');
};
$('#cancelDialog').onclick=$('#closeDialog').onclick=()=>$('#editor').close();$('#settingsButton').onclick=settingsDialog;
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{view=b.dataset.view;render()});
bindWorkspace({get:()=>book,activate,create:currentNewProject,prepare,persist,toast,download,dwg:requestDwg,busy:()=>surveyExporting,setBusy:setDwgBusy});
$('#undo').onclick=()=>{if(history.length){undoSnapshot();selected=null;persist();render();}};
if(loadWarning)toast(loadWarning);
window.addEventListener('error',e=>toast('Ошибка приложения: '+e.message));render();

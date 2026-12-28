import {calculate,normalizeSelection} from './solver.mjs';
import {writeThermoState} from './board-state.mjs';
import {structureSvg} from './structure.mjs';
import {frontSheetSvg} from './front-sheet.mjs';
import {frontSheetDxf,facadeDxf,entitiesToDxf} from './front-dxf.mjs';
import {facadeSvg,renderFacadeFragment} from './facade-view.mjs';
import {buildThermalCabinetView} from './cabinet-view.mjs';
export const names=Object.freeze({contents:'00_Состав_комплекта.txt',project:'01_Проект.json',bom:'02_Спецификация.csv',points:'03_Точки_контроля.csv',structure:'04_Структурная_схема.svg',thermal:'05_Лист_термомониторинга',facade:'06_Внешний_вид_щита',closed:'07_Закрытый_фасад',board:'08_Щит.nku.json',cabinet:'09_Шкаф_термомониторинга'});
const str=v=>v==null?'':String(v);
const safeCsv=x=>{let s=str(x);if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
const csv=rows=>'\uFEFF'+rows.map(row=>row.map(safeCsv).join(';')).join('\r\n')+'\r\n';
const phase=p=>p.phase==='AIR'?'Среда':str(p.phase);
const places={before:'До автомата',after:'После автомата','hbb-joint':'Стык колонн','hbb-vbb':'Горизонтальная / вертикальная шина',busduct:'Соединение шинопровода',cable:'Кабельное присоединение',ambient:'Воздух в отсеке'};
const statuses={verified:'Проверено по данным',provisional:'Предварительно',unresolved:'Не подобрано'};
export function computeSnapshot(input){
 const geometry=structuredClone(input.geometry),options=structuredClone(input.options??{}),project=input.project?structuredClone(input.project):null,boardId=project?String(input.boardId??'active-board'):null,model=project?'board':input.model==='ccb'?'ccb':'main',exportedAt=new Date(input.exportedAt??Date.now()).toISOString();
 const latentIds=normalizeSelection(geometry,input.selectedIds??[],options),enabled=typeof options.enabled==='boolean'?options.enabled:latentIds.size>0;
 const ids=options.enabled===false?new Set():latentIds,selectedIds=[...ids],result=calculate(geometry,ids,options);
 if(project)writeThermoState(project,{version:2,enabled,selectedIds:[...latentIds],options},geometry);
 return {geometry,options,model,exportedAt,selectedIds,result,...(project?{boardId,project}:{})};
}
export function projectRecord(s){const {geometry,model,exportedAt,options,selectedIds,result,project,boardId}=s;return {schema:'thermo-nku/2',model,title:geometry.title||'НКУ',exportedAt,options,selectedIds,...(project?{boardId,project}:{}),summary:result.summary,points:result.points,receivers:result.receivers,bom:result.bom,...(result.cabinetPlan?{cabinetPlan:result.cabinetPlan}:{}),warnings:result.warnings}}
export function nativePayload(s,facade=false){
 // Only CAD/engineering settings reach the native converter; UI display state is not a request option.
 const o={};for(const k of ['architecture','includeHmi','dryContact','integrateSmart','projectName','sheetNumber','upperLevel','enabled','separateCabinet','includeNeutral'])if(Object.hasOwn(s.options,k))o[k]=s.options[k];
 if(facade)o.mode='inside';return {...(s.project?{project:structuredClone(s.project),boardId:s.boardId}:{model:s.model}),selectedIds:[...s.selectedIds],options:o};
}
export function projectEntries(s){
 const {geometry:g,result:r,options:o}=s,atColumn=p=>p.columnLabel||g.columns?.find(c=>str(c.id)===str(p.columnId))?.label||p.columnId||'Без колонны';
 const label=p=>p.label||[p.deviceLabel||p.deviceId,places[p.category]||p.category,phase(p)].filter(Boolean).join(' · ');
 const cabinet=buildThermalCabinetView(r.cabinetPlan,{mode:'both',compact:false,sourceGeneral:true});
 const cabinetFiles=cabinet.enabled?[{name:names.cabinet+'.svg',content:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+cabinet.width+' '+cabinet.height+'" width="'+cabinet.width+'mm" height="'+cabinet.height+'mm">'+renderFacadeFragment(cabinet)+'</svg>'},{name:names.cabinet+'.dxf',content:entitiesToDxf(cabinet)}]:[];
 return [{name:names.project,content:JSON.stringify(projectRecord(s),null,2)},
 {name:names.bom,content:csv([['Артикул','Наименование','Количество','Статус / примечание'],...r.bom.map(b=>[b.ref,b.name,b.qty,b.note])])},
 {name:names.points,content:csv([['ID','Колонна','Аппарат','Место','Фаза','Датчик','Статус','Ресивер','Канал','Комментарий'],...r.points.map(p=>[p.id,atColumn(p),p.deviceLabel||p.deviceId,label(p),phase(p),p.sensorRef,statuses[p.status]||p.status,p.receiverId,p.slot,p.selectionNote])])},
 {name:names.structure,content:structureSvg(g,r,o)},
 {name:names.thermal+'.svg',content:frontSheetSvg(g,r,{...o,interactive:false})},
 {name:names.thermal+'.dxf',content:frontSheetDxf(g,r,{...o,interactive:false})},
 {name:names.facade+'.svg',content:facadeSvg(g,r,{...o,mode:'inside',compact:false})},
 {name:names.facade+'.dxf',content:facadeDxf(g,r,{...o,mode:'inside',compact:false})},
 {name:names.closed+'.svg',content:facadeSvg(g,r,{...o,mode:'closed',compact:false})},
 {name:names.closed+'.dxf',content:facadeDxf(g,r,{...o,mode:'closed',compact:false})},...(s.project?[{name:names.board,content:JSON.stringify(s.project,null,2)}]:[]),...cabinetFiles];
}
export function projectManifest(s,entries,notes=[],{combined=false,combinedDwgName=null}={}){
 const lines=['ТЕРМОМОНИТОРИНГ — КОМПЛЕКТ ПРОЕКТА','',s.geometry.title||'НКУ','Модель: '+(s.project?'Текущий щит NKU · '+s.boardId:s.model),'Дата экспорта: '+s.exportedAt,'Точек контроля: '+s.result.summary.selected,'Датчиков: '+s.result.summary.sensors,'Приёмников: '+s.result.summary.receivers,'', 'Файлы комплекта:', ...entries.map(f=>'  '+f.name),'','Внешний вид: внутреннее расположение аппаратов и выбранных групп датчиков.','Закрытый фасад: двери с лицевой аппаратурой без отображения скрытых датчиков; SVG и DXF.','Все документы построены по одному снимку выбора.'];
 if(combined){lines.push('','Единый чертёж НКУ: '+(combinedDwgName?'../'+combinedDwgName:'не сформирован'),'Штатный DWG содержит листы выбранной системы, включая отдельный шкаф термомониторинга, если он предусмотрен, перед последней спецификацией. Отдельные native DWG здесь не создаются; SVG/DXF - дополнительные материалы.');if(!combinedDwgName)lines.push('См. список пропущенных DWG основного комплекта.');}
 else if(notes.length)lines.push('','Сведения о DWG:',...notes.map(n=>'  '+n));
 else lines.push('','Оба нативных файла DWG получены от AutoCAD.');
 return {name:names.contents,content:'\uFEFF'+lines.join('\r\n')+'\r\n'};
}

// Native conversion is intentionally sequential. A failed native conversion does not discard the
// real DXF or any calculated data; the manifest marks the precise missing file.
export async function collectProjectEntries(s,{native,progress=()=>{},cancelled=()=>false,includeNative=true,combinedDwgName=null}={}){
 const entries=projectEntries(s),notes=[];
 if(!includeNative){if(cancelled())throw Error('Выгрузка отменена.');return {entries:[projectManifest(s,entries,[],{combined:true,combinedDwgName}),...entries],notes};}
 for(const facade of [false,true]){
  const name=(facade?names.facade:names.thermal)+'.dwg';
  if(cancelled())throw Error('Выгрузка отменена.');
  progress(name);
  try{
   if(typeof native!=='function')throw Error('Локальный обработчик AutoCAD недоступен.');
   const content=await native(nativePayload(s,facade),facade);
   const head=content instanceof Blob?await content.slice(0,6).text():content instanceof Uint8Array?new TextDecoder().decode(content.slice(0,6)):'';
   if(!/^AC10[0-9]{2}$/.test(head))throw Error('Сервер не вернул DWG.');
   entries.push({name,content:content instanceof Blob?content:new Blob([content],{type:'application/acad'})});
  }catch(e){notes.push(name+' — '+e.message);}
 }
 if(cancelled())throw Error('Выгрузка отменена.');
 return {entries:[projectManifest(s,entries,notes),...entries],notes};
}

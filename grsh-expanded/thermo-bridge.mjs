import {readThermoState,writeThermoState,equalThermoState} from './thermomonitoring/board-state.mjs';
import {buildThermalGeometry} from './thermomonitoring/geometry-adapter.mjs';
import {reconcileThermalSelection} from './thermomonitoring/selection-reconcile.mjs';

// This bridge owns the iframe only. All engineering geometry is built by the shared adapter;
// there is no duplicated electrical model or sample-project fallback.
export function makeThermoBridge({getBook,getView,getHistory,persist,toast,refreshUndo,serialize,exportProject}){
 const frame=document.querySelector('#thermoFrame'),status=document.querySelector('#thermoStatus');
 const boardIds=new WeakMap(),records=new Map();let sequence=0,revision=0,request=0,ready=false,pending=null,loaded=null,building='',queued=false;
 const boardNow=()=>{const book=getBook();return book.boards[book.active]};
 const assign=board=>{if(!boardIds.has(board))boardIds.set(board,'nku-board-'+(++sequence));return boardIds.get(board)};
 const signature=(board,state=readThermoState(board.project))=>JSON.stringify([getBook().name,{...board.project,thermomonitoring:undefined},state]);
 let waitId;
 const stopWaiting=()=>{if(waitId!=null)window.clearTimeout(waitId);waitId=null};
 const indicate=message=>{stopWaiting();status.hidden=!message;status.textContent=message||'';frame.classList.toggle('thermo-loading',!!message)};
 const entry='./thermomonitoring/index.html?embed=1&v=r16-1229c';
 function offerRetry(token,board){
  if(token!==request||boardNow()!==board||getView()!=='thermomonitoring'||status.hidden)return;
  indicate(document.documentElement?.dataset?.surveyDwgEndpoint
   ?'Вкладка 08 не отвечает. Проверьте подключение к интернету и повторите загрузку.'
   :'Вкладка 08 не отвечает. После перезагрузки компьютера запустите «НКУ — Офлайн R16» на рабочем столе.');
  const retry=document.createElement('button');
  retry.type='button';retry.textContent='Повторить';
  retry.onclick=()=>{
   if(token!==request||boardNow()!==board||getView()!=='thermomonitoring'||status.hidden)return;
   // Reload only the child. Build a fresh snapshot from the current board.
   ready=false;loaded=null;pending=null;building='';
   frame.src=entry;refresh();
  };
  status.append(retry);
 }
 const deliver=()=>{if(!ready||!pending||!frame.contentWindow)return;frame.contentWindow.postMessage(pending,location.origin)};
 function refresh(){
  queued=false;
  if(getView()!=='thermomonitoring')return;
  const book=getBook(),board=boardNow(),p=board.project,id=assign(board);
  for(const [key,r] of records)if(!book.boards.includes(r.board))records.delete(key);
  if(!readThermoState(p).enabled){disable();return}
  if(!p.columns?.length){++request;building='';pending=null;loaded=null;if(ready&&frame.contentWindow)frame.contentWindow.postMessage({type:'thermo:clear-board',version:1,revision:++revision},location.origin);indicate('Сначала сформируйте компоновку НКУ на вкладке «Компоновка НКУ».');return}
  const before=readThermoState(p),stamp=signature(board,before),record=records.get(id),key=id+'\n'+stamp;
  if(building===key)return;
  if(record?.signature===stamp&&loaded?.id===id&&loaded?.revision===record.revision&&ready){indicate('');return}
  indicate('Подготовка термомониторинга текущего щита…');
  if(!frame.getAttribute('src'))frame.src=entry;
  const token=++request;building=key;pending=null;
  waitId=window.setTimeout?.(()=>offerRetry(token,board),10000);
  import('./thermomonitoring/geometry-adapter.mjs').then(({buildThermalGeometry})=>{
   if(token!==request||boardNow()!==board||getView()!=='thermomonitoring')return;
   const source=structuredClone(p);const geometry=buildThermalGeometry(source,{boardId:id});
   if(!geometry||!Array.isArray(geometry.locations))throw Error('Геометрия термомониторинга недоступна');
   const semantic=record?.project===p&&equalThermoState(before,record.state)?[...reconcileThermalSelection(record.geometry,geometry,before.selectedIds)]:before.selectedIds;
   const state=readThermoState({thermomonitoring:{...before,selectedIds:semantic}},geometry);
   const removed=Math.max(0,before.selectedIds.length-state.selectedIds.length);
   if(!equalThermoState(before,state)){writeThermoState(p,state,geometry);persist(false);refreshUndo();if(removed)toast('Места контроля обновлены: '+removed+' старых точек отсутствуют в новой компоновке.')}
   const r={board,project:p,geometry,state,signature:signature(board,state),revision:++revision};records.set(id,r);
   pending={type:'thermo:load-board',version:1,boardId:id,revision:r.revision,geometry,project:structuredClone(p),enabled:state.enabled,selectedIds:state.selectedIds,options:state.options,selectionReconciled:true};
   building='';deliver()
  }).catch(e=>{if(token===request){building='';pending=null;console.error(e);indicate('Не удалось построить термомониторинг: '+String(e?.message||e).slice(0,200))}})
 }
 function queue(){if(getView()!=='thermomonitoring'||queued)return;queued=true;queueMicrotask(refresh)}
 window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==frame.contentWindow)return;
  const m=e.data;if(!m||typeof m!=='object'||m.version!==1)return;
  if(m.type==='thermo:ready'){ready=true;deliver();if(!pending&&getView()==='thermomonitoring')queue();return}
  const r=records.get(m.boardId),book=getBook();
  if(m.type==='thermo:export'){
   if(typeof m.requestId!=='string'||!m.requestId||m.requestId.length>100)return;
   const notify=(status,message='')=>frame.contentWindow?.postMessage({type:'thermo:export-status',version:1,requestId:m.requestId,status,message:String(message).slice(0,320)},location.origin);
   if(!r||m.revision!==r.revision||!book.boards.includes(r.board)||r.board.project!==r.project||boardNow()!==r.board||getView()!=='thermomonitoring'||!readThermoState(r.project).enabled||signature(r.board,readThermoState(r.project))!==r.signature){notify('error','Активный щит изменился. Откройте актуальный термомониторинг и повторите выгрузку.');return}
   if(!['dwg','full'].includes(m.kind)||!Array.isArray(m.selectedIds)||m.selectedIds.length>20000||typeof exportProject!=='function'){notify('error','Недопустимый запрос выгрузки.');return}
   // Geometry and project come exclusively from the validated parent state, not an arbitrary payload.
   const snapshot=structuredClone(r.project),before=readThermoState(r.project);writeThermoState(snapshot,{...before,selectedIds:m.selectedIds,options:{...before.options,...m.options}},r.geometry);
   const workName=book.name;
   try{const task=exportProject(snapshot,m.kind,workName,progress=>notify('progress',progress));Promise.resolve(task).then(result=>notify(result?.partial?'partial':'done',result?.message||'Выгрузка завершена.')).catch(error=>notify('error',error?.message||'Не удалось выполнить выгрузку.'))}catch(error){notify('error',error?.message||'Не удалось выполнить выгрузку.')}
   return
  }
  if(!r||m.revision!==r.revision||!book.boards.includes(r.board)||r.board.project!==r.project)return;
  if(m.type==='thermo:loaded'){
   loaded={id:m.boardId,revision:m.revision};if(boardNow()===r.board&&getView()==='thermomonitoring')indicate('');return
  }
  if(m.type==='thermo:error'){
   if(boardNow()===r.board&&getView()==='thermomonitoring')indicate('Термомониторинг: '+String(m.message??m.error??'ошибка построения').slice(0,200));return
  }
  if(m.type!=='thermo:selection'||!Array.isArray(m.selectedIds)||m.selectedIds.length>20000)return;
  // A stale event following a physical edit must not restore a point on a removed apparatus.
  if(signature(r.board,readThermoState(r.project))!==r.signature)return;
  const before=readThermoState(r.project);if(!before.enabled)return;const raw={...before,selectedIds:m.selectedIds,options:{...before.options,...m.options}},next=readThermoState({thermomonitoring:raw},r.geometry);
  if(equalThermoState(before,next))return;
  if(m.source!=='normalize'){
   const history=getHistory(r.board);history.push(serialize(r.project));if(history.length>30)history.shift()
  }
  writeThermoState(r.project,next,r.geometry);r.state=next;r.signature=signature(r.board,next);
  // Update pending snapshot too so a child reload can't restore an older selection.
  if(pending?.boardId===m.boardId&&pending.revision===m.revision)pending={...pending,selectedIds:next.selectedIds,options:next.options,project:structuredClone(r.project)};
  persist(false);refreshUndo()
 });
 // Keep stored terminal semantics correct even if the user edits layout while the iframe is hidden
 // and immediately saves or exports without returning to this tab.
 function capture(project){
  const state=readThermoState(project);if(!state.selectedIds.length||!project.columns?.length)return null;
  try{const board=boardNow(),id=assign(board),r=records.get(id);const geometry=r?.project===project&&r.signature===signature(board,state)?r.geometry:buildThermalGeometry(structuredClone(project),{boardId:id});return {state,geometry,id}}
  catch(e){console.warn('Thermal geometry snapshot unavailable',e);return null}
 }
 function reconcileAfter(previous,project){
  if(!previous)return;
  try{
   const current=readThermoState(project);
   if(!project.columns?.length){writeThermoState(project,{...current,selectedIds:[]});return}
   const geometry=buildThermalGeometry(structuredClone(project),{boardId:previous.id}),selectedIds=[...reconcileThermalSelection(previous.geometry,geometry,current.selectedIds)],next=readThermoState({thermomonitoring:{...current,selectedIds}},geometry);
   if(!equalThermoState(current,next))writeThermoState(project,next,geometry)
  }catch(e){console.warn('Thermal selection has not been recalculated after layout change',e)}
 }
 function disable(){++request;building='';queued=false;if(loaded||pending){loaded=null;pending=null;if(ready&&frame.contentWindow)frame.contentWindow.postMessage({type:'thermo:clear-board',version:1,revision:++revision},location.origin)}indicate('')}
 return {refresh,queue,capture,reconcileAfter,disable,hide(){stopWaiting();++request;building='';queued=false},boardId:assign}
}

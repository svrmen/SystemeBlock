// Isolated physical spare editor. All writes pass through app.change (Undo / save).
import {copyMotorStarter,motorCopyInfo,motorCopyDrop,moveMotorStarterCopy,removeMotorStarterCopy} from './motor-copies.mjs';
const number=x=>String(x).replace('.',',');
const hit='[data-object^="motor-copy:"]';
const prefix='motor-copy:';
const coord=(field,value,min,max)=>'<label>'+field+', мм<input name="uzCopy'+field+'" type="number" step="any" min="'+min+'" max="'+max+'" required value="'+value+'"><small>'+number(min)+'…'+number(max)+' мм</small></label>';
export function openMotorCopyEditor(id,{getProject,showDialog,change,toast}){
 const a=motorCopyInfo(getProject(),id),$=q=>document.querySelector(q);
 showDialog('motorCopy','УПП · '+a.label,'<div class="form-grid device-pane" data-copy-editor>'+
  '<div class="full"><b data-copy-title></b><br><span data-copy-info></span></div>'+
  '<div class="note full">Резерв на монтажной плате. В спецификации учтён отдельно. К автомату и контактору не подключён.</div>'+
  '<div class="full">От левого верхнего угла платы до левого верхнего угла УПП:</div>'+
  coord('X',a.localX,a.minX,a.maxX)+coord('Y',a.localY,a.minY,a.maxY)+
  '<div class="full" id="formError" role="alert"></div>'+
  '<button type="button" class="full" data-copy-again>Копировать рядом</button>'+
  '<button type="button" class="danger full" data-delete-copy>Удалить резервное УПП</button></div>');
 $('#dialogCaption').textContent='РЕЗЕРВ · ПАНЕЛЬ '+(a.columnIndex+1);
 const panel=$('[data-copy-editor]'),form=$('#editorForm'),editor=$('#editor');
 panel.querySelector('[data-copy-title]').textContent=a.ref||'Габаритный контур · артикул не выбран';
 panel.querySelector('[data-copy-info]').textContent=[a.w,a.h,a.d].map(number).join(' × ')+' мм · ширина × высота × глубина';
 const X=form.elements.uzCopyX,Y=form.elements.uzCopyY,error=panel.querySelector('#formError');
 const show=s=>{error.className=s?'full error':'full';error.textContent=s;};
 const check=()=>{
  if(!X.validity.valid||!Y.validity.valid){show('Координаты должны быть в пределах платы.');return false;}
  try{const pos=motorCopyDrop(getProject(),id,X.valueAsNumber,Y.valueAsNumber);show(pos.error);return !pos.error;}
  catch(e){show(e.message);return false;}
 };
 function commit(again=false){
  if(!form.reportValidity()||!check())return;
  let copy;
  if(!change(p=>{
   moveMotorStarterCopy(p,id,X.valueAsNumber,Y.valueAsNumber);
   if(again)copy=copyMotorStarter(p,a.ownerId,id);
  }))return show($('#toast')?.textContent||'Не удалось разместить УПП.');
  editor.close();
  toast(copy?copy.label+' · резервное УПП без подключения.':a.label+' · положение сохранено.');
 }
 X.oninput=Y.oninput=check;
 panel.querySelector('[data-copy-again]').onclick=()=>commit(true);
 panel.querySelector('[data-delete-copy]').onclick=()=>{
  if(change(p=>removeMotorStarterCopy(p,id))){
   editor.close();toast(a.label+' удалено. Действие можно отменить.');
  }
 };
 return ()=>commit(false);
}
// Drag over the same physical plate only. A copy is not a QF drop, group move,
// plate translation or panel reorder. All deltas are in drawing units (mm).
export function bindMotorCopyDrags(root,{getProject,change,toast}){
 const hits=[...root.querySelectorAll(hit)];if(!hits.length)return;
 const at=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(root.getScreenCTM().inverse());
 let move=null,blockClick=false;
 const lookup=el=>el?.closest?.(hit);
 for(const el of hits){
  el.style.cursor='grab';
  el.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown');
  const title=document.createElementNS(root.namespaceURI,'title');
  title.textContent='Резервное УПП без подключения. Тяните по плате или нажимайте стрелки (1 мм), Shift + стрелки (10 мм). Нажмите для точной установки.';
  el.append(title);
 }
 function finish(){
  if(!move)return;
  move.preview?.remove();move=null;root.parentElement?.classList.remove('is-reordering');
 }
 function place(id,pos,focus){
  if(pos.error)return toast(pos.error);
  if(!pos.dx&&!pos.dy)return;
  const surface=root.parentElement?.closest('#surface')??document.querySelector('#surface');
  if(!change(p=>moveMotorStarterCopy(p,id,pos.x,pos.y)))return;
  if(focus)surface?.querySelector('[data-object="'+prefix+CSS.escape(id)+'"]')?.focus({preventScroll:true});
  toast('УПП · X '+number(pos.x)+' мм · Y '+number(pos.y)+' мм от края платы. Без подключения.');
 }
 root.addEventListener('pointerdown',e=>{
  blockClick=false;
  const el=lookup(e.target);
  if(!el||e.button!==0||move)return;
  e.stopImmediatePropagation();
  const id=el.dataset.object.slice(prefix.length);
  try{
   const a=motorCopyInfo(getProject(),id);
   move={id,a,el,origin:at(e),clientX:e.clientX,clientY:e.clientY,pointer:e.pointerId};
  }catch(err){toast(err.message);}
 },true);
 function preview(e){
  const point=at(e),a=move.a;
  const pos=motorCopyDrop(getProject(),move.id,a.localX+Math.round(point.x-move.origin.x),a.localY+Math.round(point.y-move.origin.y));
  move.preview.setAttribute('transform','translate('+pos.dx+' '+pos.dy+')');
  move.outline.setAttribute('stroke',pos.error?'#b91c1c':'#047857');
  move.outline.setAttribute('fill',pos.error?'#fee2e2':'#d1fae5');
  return pos;
 }
 root.addEventListener('pointermove',e=>{
  if(!move||move.pointer!==e.pointerId||!e.buttons)return;
  e.stopImmediatePropagation();
  if(!move.preview){
   if(Math.hypot(e.clientX-move.clientX,e.clientY-move.clientY)<5)return;
   root.setPointerCapture(e.pointerId);
   root.parentElement?.classList.add('is-reordering');
   const group=move.preview=document.createElementNS(root.namespaceURI,'g');
   group.setAttribute('aria-hidden','true');group.style.pointerEvents='none';
   const box=move.el.getBBox(),guide=move.outline=document.createElementNS(root.namespaceURI,'rect');
   const selector='[data-motor-part="'+prefix+CSS.escape(move.id)+'"]';
   for(const el of root.querySelectorAll(selector)){
    if(el.matches(hit))continue;
    const clone=el.cloneNode(true);
    clone.removeAttribute('tabindex');clone.removeAttribute('data-motor-part');clone.removeAttribute('data-object');
    clone.setAttribute('opacity','.65');group.append(clone);
   }
   for(const [k,v] of Object.entries({x:box.x,y:box.y,width:box.width,height:box.height,
    'stroke-width':3,'fill-opacity':'.32','vector-effect':'non-scaling-stroke'}))guide.setAttribute(k,v);
   group.append(guide);root.append(group);
  }
  try{preview(e);}catch(err){finish();toast(err.message);}
 },true);
 root.addEventListener('pointerup',e=>{
  if(!move||move.pointer!==e.pointerId)return;
  e.stopImmediatePropagation();
  if(!move.preview){finish();return;}
  blockClick=true;
  const id=move.id;
  try{const pos=preview(e);finish();place(id,pos,false);}
  catch(err){finish();toast(err.message);}
 },true);
 root.addEventListener('pointercancel',finish,true);
 root.addEventListener('lostpointercapture',finish,true);
 root.addEventListener('click',e=>{if(blockClick){blockClick=false;e.stopImmediatePropagation();}},true);
 root.addEventListener('keydown',e=>{
  const el=lookup(e.target),delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!el||!delta||e.ctrlKey||e.altKey||e.metaKey)return;
  e.stopImmediatePropagation();e.preventDefault();
  try{
   const id=el.dataset.object.slice(prefix.length),a=motorCopyInfo(getProject(),id),step=e.shiftKey?10:1;
   place(id,motorCopyDrop(getProject(),id,a.localX+delta[0]*step,a.localY+delta[1]*step),true);
  }catch(err){toast(err.message);}
 },true);
}

import {appendBoards,boardName,fileStem,readBook,uniqueName} from './workspace.mjs';
import {exportFile} from './project-export.mjs';

const $=s=>document.querySelector(s);
export function showHeader(book){
 $('#projectName').value=book.name;
 $('#boardCount').textContent='Щит '+(book.active+1)+' из '+book.boards.length;
 const list=$('#boardSelect');
 list.replaceChildren(...book.boards.map(({project:p},i)=>new Option(p.name,i)));
 list.selectedIndex=book.active;
 list.title=book.boards[book.active].project.name;
}

export function bindWorkspace({get,activate,create,prepare,persist,toast,download,dwg,busy,setBusy}){
 const dialog=$('#boardDialog'),form=$('#boardForm'),body=$('#boardFields');
 const error=message=>{$('#boardError').textContent=message;};
 const open=(title,html,submit)=>{
  $('#boardTitle').textContent=title;
  body.innerHTML=html;
  error('');
  form.onsubmit=e=>{
   e.preventDefault();
   try{submit();}catch(e){error(e.message);}
  };
  dialog.showModal();
 };
 const current=()=>get().boards[get().active].project;
 const save=()=>{
  const book=get();
  persist();
  download(fileStem(book.name)+'.nku-project.json',JSON.stringify(book,null,2));
 };
 $('#projectName').onchange=e=>{
  const book=get();
  book.name=e.target.value.trim()||book.name;
  e.target.value=book.name;
  persist();
 };
 $('#boardSelect').onchange=e=>activate(get(),Number(e.target.value));
 $('#save').onclick=save;
 $('#closeBoard').onclick=()=>dialog.close();
 $('#open').onclick=()=>$('#file').click();
 const load=async(input,append)=>{
  const files=Array.from(input.files);
  input.value='';
  if(!files.length)return;
  try{
   const books=[];
   for(const file of files){
    if(file.size>100e6)throw Error('Файл больше 100 МБ.');
    books.push(readBook(await file.text(),prepare));
   }
   if(append){
    const book=get(),projects=books.flatMap(b=>b.boards.map(b=>b.project));
    appendBoards(book,projects);
    dialog.close();
    activate(book,book.active,true);
    toast('Добавлено щитов — '+projects.length);
   }else{
    const old=get();
    if((old.boards.length>1||current().devices.length||current().columns.length||old.name!=='Новый проект НКУ')&&
     !confirm('Открыть файл вместо текущего проекта? Для добавления без замены выберите «+ Щит» и «Из файла».'))return;
    activate(books[0],books[0].active,true);
    toast('Проект открыт. Щитов — '+books[0].boards.length);
   }
  }catch(e){(dialog.open?error:toast)('Файл не загружен. '+e.message);}
 };
 $('#file').onchange=e=>load(e.target,false);
 $('#importBoards').onchange=e=>load(e.target,true);
 const edit=adding=>{
  const book=get(),p=current();
  open(adding?'Добавить щит':'Настройки щита',`
   <label>Название щита<input id="boardName" maxlength="100" required autocomplete="off"></label>
   <div class="board-buttons">
    ${adding?'<button type="button" id="importButton">Из файла…</button>':'<button type="button" id="deleteBoard" class="danger">Удалить щит</button>'}
    <button type="button" id="copyBoard">Копия текущего</button>
    <button class="primary" type="submit">${adding?'Создать':'Применить'}</button>
   </div>
   <small>${adding?'Можно выбрать несколько файлов НКУ. Совпадающие имена получат номер.':'Удаление доступно, когда в проекте остаётся хотя бы один щит.'}</small>`,()=>{
    const name=boardName($('#boardName').value);
    if(uniqueName(book.boards.filter((_,i)=>adding||i!==book.active),name)!==name)throw Error('Такой щит уже есть в проекте.');
    if(adding)appendBoards(book,[{...create(),name}]);
    else p.name=name;
    dialog.close();
    if(adding)activate(book,book.active,true);
    else{persist();showHeader(book);}
   });
  const input=$('#boardName');
  input.value=adding?uniqueName(book.boards,'Щит '+(book.boards.length+1)):p.name;
  input.select();
  $('#copyBoard').onclick=()=>{
   try{
    const value=adding?boardName(input.value):uniqueName(book.boards,p.name);
    appendBoards(book,[{...p,name:value}]);
    dialog.close();
    activate(book,book.active);
   }catch(e){error(e.message);}
  };
  if(adding)$('#importButton').onclick=()=>$('#importBoards').click();
  else{
   $('#deleteBoard').disabled=book.boards.length<2;
   $('#deleteBoard').onclick=()=>{
    if(book.boards.length<2||!confirm('Удалить «'+p.name+'» вместе с его схемой и компоновкой? Отменить удаление будет нельзя.'))return;
    book.boards.splice(book.active,1);
    dialog.close();
    activate(book,Math.min(book.active,book.boards.length-1));
   };
  }
 };
 $('#addBoard').onclick=()=>edit(true);
 $('#editBoard').onclick=()=>edit(false);
 $('#exportBoards').onclick=()=>{
  if(busy())return toast('Дождитесь окончания выгрузки DWG.');
  const book=get();
  open('Выгрузка проекта',`
   <label>Состав<select id="exportScope"></select></label>
   <label>Формат<select id="exportKind">
    <option value="dwg">Единый чертёж щита · DWG</option>
    <option value="full">Комплект ZIP · DWG, JSON и дополнительные документы</option>
    <option value="json">Файл НКУ · JSON</option>
    <option value="csv">Спецификация · CSV</option>
    <option value="matrix">Количество по щитам · CSV</option>
   </select></label>
   <small id="exportInfo"></small>
   <div class="board-buttons"><button id="stopExport" type="button" hidden>Остановить после щита</button>
   <button id="runExport" type="submit" class="primary">Выгрузить</button></div>`,run);
  const scope=$('#exportScope'),kind=$('#exportKind'),info=$('#exportInfo'),stop=$('#stopExport');
  scope.add(new Option('Текущий щит · '+current().name,'single'));
  scope.add(new Option('Весь проект · '+book.boards.length+' шт.','all'));
  const update=()=>{
   const all=scope.value==='all';
   kind.querySelector('[value=matrix]').disabled=!all;
   if(!all&&kind.value==='matrix')kind.value='csv';
   info.textContent=all? 'Для нескольких щитов создаётся ZIP с одним DWG на каждый щит. Полный комплект дополнительно включает документы и сводную спецификацию.':
    'Один DWG содержит все листы щита, выбранный термомониторинг и спецификацию в конце. ZIP — отдельная опция с дополнительными файлами. Для DWG нужен локальный AutoCAD.';
  };
  scope.onchange=update;
  update();
  async function run(){
   if(busy())return;
   let stopped=false;
   const lock=flag=>{
    setBusy(flag);
    $('#closeBoard').disabled=$('#runExport').disabled=scope.disabled=kind.disabled=flag;
    stop.hidden=!flag;
    dialog.oncancel=flag?e=>e.preventDefault():null;
   };
   stop.onclick=()=>{stopped=true;info.textContent='Остановка после текущего щита…';};
   lock(true);
   error('');
   try{
    const [name,data,mime,errors]=await exportFile(structuredClone(book),scope.value,kind.value,
     {dwg,progress:s=>info.textContent='Подготовка DWG · '+s,cancelled:()=>stopped});
    download(name,data,mime);
    if(errors?.length){error('В архиве отсутствуют DWG — '+errors.join(' · '));}
    else{dialog.close();toast('Подготовлен файл «'+name+'».');}
   }catch(e){error(e.message);}
   finally{lock(false);update();}
  }
 };
}

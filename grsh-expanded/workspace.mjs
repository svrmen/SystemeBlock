import {parseProject} from './core.mjs';

const format='nku-workspace';
export function makeBook(project,name=project.name){
 return {format,version:1,name:String(name||'Новый проект НКУ'),active:0,boards:[{project}]};
}
export function boardName(value){
 const name=String(value??'').trim();
 if(!name||name.length>100)throw Error('Введите название щита от 1 до 100 знаков.');
 return name;
}
export function uniqueName(boards,value){
 const base=boardName(value),used=new Set(boards.map(b=>b.project.name.toLowerCase()));
 let result=base;
 for(let n=2;used.has(result.toLowerCase());n++){
  const suffix=' ('+n+')';
  result=base.slice(0,100-suffix.length)+suffix;
 }
 return result;
}
export function appendBoards(book,projects){
 const boards=book.boards.slice(),first=boards.length;
 for(const p of projects){
  const copy=structuredClone(p);
  copy.name=uniqueName(boards,p.name);
  boards.push({project:copy});
 }
 if(first===boards.length)throw Error('Не выбраны щиты.');
 book.boards=boards;
 book.active=first;
}
export function readBook(raw,prepare=p=>p){
 const data=JSON.parse(raw.replace(/^\uFEFF/,''));
 const parse=obj=>{
  const p=parseProject(JSON.stringify(obj));
  p.name=boardName(p.name||'Щит 1');
  return prepare(p);
 };
 if(data?.format!==format)return makeBook(parse(data));
 if(data.version!==1||!Array.isArray(data.boards)||!data.boards.length||
  !Number.isInteger(data.active)||!data.boards[data.active]||typeof data.name!=='string'||!data.name.trim()||data.name.length>100)
  throw Error('Некорректный многощитовой проект.');
 const boards=data.boards.map(({project},i)=>{
  try{return {project:parse(project)};}
  catch(e){throw Error('Щит '+(i+1)+' — '+e.message);}
 });
 return {format,version:1,name:data.name,active:data.active,boards};
}
export function fileStem(value){
 const s=String(value||'НКУ').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,100).replace(/[. ]+$/,'');
 return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)?'_'+s:s||'НКУ';
}

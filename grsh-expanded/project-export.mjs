import {fileStem} from './workspace.mjs';
import {specificationPrintRows,specificationHeaders,specificationCategories} from './specification.mjs';
import {serialize} from './core.mjs';
import {buildThermalGeometry} from './thermomonitoring/geometry-adapter.mjs';
import {readThermoState,thermoCalculationOptions} from './thermomonitoring/board-state.mjs';
import {computeSnapshot,collectProjectEntries} from './thermomonitoring/project-bundle.mjs';

const encode=new TextEncoder();
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 for(let j=0;j<8;j++)i=i&1?(i>>>1)^0xedb88320:i>>>1;
 return i>>>0;
});
// Store the already-compressed DWGs without recompression. All paths are UTF-8.
export async function zipFiles(files){
 const data=[],directory=[],now=new Date();
 const day=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
 const time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
 let offset=0,size=0;
 const header=(n,fields)=>{
  const bytes=new Uint8Array(n),view=new DataView(bytes.buffer);
  for(const [at,value,wide] of fields)wide?view.setUint32(at,value,true):view.setUint16(at,value,true);
  return bytes;
 };
 if(files.length>65535)throw Error('Слишком много файлов для ZIP.');
 for(const [path,content] of files){
  const name=encode.encode(path),bytes=typeof content==='string'?encode.encode(content):new Uint8Array(await content.arrayBuffer());
  let crc=-1;
  for(const b of bytes)crc=(crc>>>8)^crcTable[(crc^b)&255];
  const common=[[0,20],[2,0x800],[6,time],[8,day],[10,~crc,1],[14,bytes.length,1],[18,bytes.length,1],[22,name.length]];
  const shifted=n=>common.map(([i,...fields])=>[i+n,...fields]);
  data.push(header(30,[[0,0x04034b50,1],...shifted(4)]),name,bytes);
  directory.push(header(46,[[0,0x02014b50,1],[4,20],...shifted(6),[42,offset,1]]),name);
  offset+=30+name.length+bytes.length;
  size+=46+name.length;
  if(offset+size>=0xffffffff)throw Error('Архив превышает 4 ГБ. Выгрузите щиты отдельно.');
 }
 const end=header(22,[[0,0x06054b50,1],[8,files.length],[10,files.length],[12,size,1],[16,offset,1]]);
 return new Blob([...data,...directory,end],{type:'application/zip'});
}
const quote=value=>{
 let s=String(value??'');
 if(typeof value!=='number'&&/^\s*[=+@-]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
};
const csv=lines=>'\ufeff'+lines.map(r=>r.map(quote).join(';')).join('\r\n');
const amount=value=>String(+value.toFixed(6)).replace('.',',');
function form(rows){
 const lines=[specificationHeaders];
 for(const [key,title] of Object.entries(specificationCategories)){
  const group=rows.filter(r=>r.category===key);
  if(group.length)lines.push(['',title,...Array(specificationHeaders.length-2).fill('')],...group.map(r=>r.cells));
 }
 return csv(lines);
}
export function specifications(boards){
 const rows=boards.map(b=>specificationPrintRows(b.project));
 const totals=new Map(),sequence={};
 rows.forEach((list,i)=>{
  for(const row of list){
   // No shared SKU for an enclosure. Preserve its board and full dimensions.
   const key=JSON.stringify([row.category,row.manufacturer,row.ref,row.unit,row.ref&&row.category!=='construct'?null:[i,row.position]]);
   if(!totals.has(key)){
    const cells=row.cells.slice(),k=row.category;
    sequence[k]=(sequence[k]||0)+1;
    cells[0]=(Object.keys(specificationCategories).indexOf(k)+1)+'.'+sequence[k];
    if(k==='construct')cells[1]=boards[i].project.name+' · '+cells[1];
    totals.set(key,{category:k,cells,quantities:Array(boards.length).fill(0)});
   }
   totals.get(key).quantities[i]+=row.qty;
  }
 });
 const combined=[...totals.values()];
 for(const row of combined)row.cells[6]=amount(row.quantities.reduce((a,b)=>a+b,0));
 const matrix=csv([['Раздел','Артикул','Наименование','Ед. изм.',...boards.map(b=>b.project.name),'Всего'],
  ...combined.map(({category,cells,quantities})=>[specificationCategories[category],cells[3],cells[1],cells[5],...quantities.map(amount),cells[6]])]);
 return {individual:rows.map(form),summary:form(combined),matrix};
}

// A single normal native DWG now contains all selected thermal sheets before its final spec.
// The full ZIP carries ancillary thermal SVG/DXF/CSV/JSON, never duplicate native DWGs.
export function thermalBundleSnapshot(project,boardId){
 const stored=readThermoState(project);if(!stored.enabled)return null;
 const geometry=buildThermalGeometry(project,{boardId}),state=readThermoState(project,geometry);if(!state.enabled)return null;
 return computeSnapshot({geometry,project,boardId,selectedIds:state.selectedIds,options:{...thermoCalculationOptions(state),projectName:String(project.name||'НКУ').slice(0,96)}});
}
export async function exportFile(book,scope,kind,{dwg,progress=()=>{},cancelled=()=>false}={}){
 // Keep stock JSON/CSV and thermal native requests on one immutable snapshot across await.
 book=structuredClone(book);
 const all=scope==='all',boards=all?book.boards:[book.boards[book.active]];
 const stem=fileStem(all?book.name:boards[0].project.name);
 const json=()=>all?JSON.stringify(book,null,2):serialize(boards[0].project);
 const filename=stem+(all?'.nku-project.json':'.nku.json');
 if(kind==='json')return [filename,json(),'application/json'];
 const spec=kind==='dwg'?null:specifications(boards);
 if(kind==='csv')return [stem+(all?' — сводная спецификация.csv':' — спецификация.csv'),all?spec.summary:spec.individual[0],'text/csv;charset=utf-8'];
 if(kind==='matrix')return [stem+' — количество по щитам.csv',spec.matrix,'text/csv;charset=utf-8'];
 const files=[],errors=[];
 if(kind==='full'&&all)files.push([filename,json()],['Сводная спецификация.csv',spec.summary],['Количество по щитам.csv',spec.matrix]);
 for(const [i,{project:p}] of boards.entries()){
  if(cancelled())throw Error('Выгрузка отменена.');
  const name=fileStem(p.name),dir=all?String(i+1).padStart(2,'0')+' — '+name+'/':'';
  if(kind==='full')files.push([dir+name+'.nku.json',serialize(p)],[dir+name+' — спецификация.csv',spec.individual[i]]);
  progress((i+1)+' из '+boards.length+' · '+p.name);
  let combinedDwgName=null;
  try{
   if(!p.devices.length&&!p.columns.length)throw Error('Щит пуст.');
   const blob=await dwg(p,Boolean(p.settings.smartPanel),book.name);
   if(!all&&kind==='dwg')return [name+'.dwg',blob,'application/acad'];
   combinedDwgName=name+'.dwg';
   files.push([dir+combinedDwgName,blob]);
  }catch(e){
   if(!all&&kind==='dwg')throw e;
   errors.push(p.name+' — '+e.message);
  }
  if(kind==='full'){
   try{
    const snap=thermalBundleSnapshot(p,'board-'+(all?i+1:book.active+1));
    if(snap){
     const thermal=await collectProjectEntries(snap,{includeNative:false,combinedDwgName,cancelled});
     for(const entry of thermal.entries)files.push([dir+'Термомониторинг/'+entry.name,entry.content]);
     for(const e of thermal.notes)errors.push(p.name+' · Термомониторинг · '+e);
    }
   }catch(e){errors.push(p.name+' · Термомониторинг — '+e.message);}
  }
 }
 if(cancelled())throw Error('Выгрузка отменена.');
 if(!files.length)throw Error('Нет готовых DWG. '+errors.join(' · '));
 if(errors.length)files.push(['Пропущенные DWG.txt','\ufeff'+errors.join('\r\n')]);
 return [stem+(kind==='full'?' — комплект':' — DWG')+(errors.length?' (неполный)':'')+'.zip',
  await zipFiles(files),'application/zip',errors];
}

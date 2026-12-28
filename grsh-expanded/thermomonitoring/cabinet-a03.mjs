// Original normalized, application-owned, offline vector resources; never project-supplied markup.
import {A03_VIEWS} from './a03-views.mjs';
export const A03_B0='LVBOX-C-STM10-B0';
export const a03Asset=id=>['DOOR','PLATE','GENERAL'].includes(id)?A03_VIEWS[id]:null;
const fragments=new Map();
export function a03Svg(e,attrs=''){
 const a=a03Asset(e.asset);if(!a)throw Error('Неизвестный вид шкафа A03.');
 if(!fragments.has(e.asset)){
  const svg=a.markup.trim(),start=svg.indexOf('<svg'),end=svg.indexOf('>',start),close=svg.lastIndexOf('</svg>');
  if(start<0||close<end)throw Error('Недоступен исходный вид шкафа A03.');
  const vb=svg.slice(start,end).match(/\bviewBox=["']([^"']+)["']/i)?.[1];
  if(!vb||!vb.trim().split(/[ ,]+/).every(x=>Number.isFinite(Number(x))))throw Error('Некорректное поле исходного вида A03.');
  fragments.set(e.asset,{vb,inner:svg.slice(end+1,close)});
 }
 const view=fragments.get(e.asset);
 return '<svg x="'+e.x+'" y="'+e.y+'" width="'+e.w+'" height="'+e.h+'" viewBox="'+view.vb+'" preserveAspectRatio="xMidYMid meet" data-a03-view="'+e.asset+'"'+attrs+'>'+view.inner+'</svg>';
}

import {isModular,modularReference,modularSpan} from './modular.mjs';
import {automaticSmartSignals} from './smart-remote.mjs';

// Catalogue Systeme9, pp. 61–65. Rail allowance (9/18 mm), dimensions of
// the housing (8.65/17.7 mm), and insertion pitch in the authored DWG are
// different quantities. Keep the 1:1 source blocks; never shrink the DIN budget.
const approved=new Set(['S9FN','S9FH','S9HH','S9D']);
const accessory=(key,short,block,label,ref,width)=>Object.freeze({
 key,short,block,label,ref,width,bodyWidth:width===9?8.65:17.7,height:85,depth:71.9,
 cadPitch:width===9?8.152941150001425:17.99483500703854,
 source:'https://systeme.ru/product/'+ref
});
export const modularContactParts={
 dk:accessory('dk','ДК','Systeme9_OF','ДК / OF · положение ВКЛ–ОТКЛ','S9A60001',9),
 sk:accessory('sk','СК','Systeme9_SD','СК / SD · аварийное отключение','S9A60002',9),
};
export const modularMxParts=Object.freeze([
 accessory('mx','MX','Systeme9_MX','MX · независимый расцепитель 100–415 В AC','S9A50004',18),
 accessory('mx','MX','Systeme9_MX','MX · независимый расцепитель 12–24 В AC','S9A50005',18),
]);
const modeKeys={off:[],dk:['dk'],sk:['sk'],contacts:['dk','sk']};
export const maximumSignalProfile=p=>automaticSmartSignals(p)||(p.settings?.smartPanel===true&&p.settings.smartSignalProfile==='max');
export function resolveModularContacts(p,d){
 const empty={mode:null,contacts:[],mx:null,accessories:[],compatible:false,unconfirmed:false,check:''};
 if(!isModular(d))return empty;
 const auto=maximumSignalProfile(p),explicit=Object.hasOwn(modeKeys,d.smartMode);
 if(!approved.has(d.frame)||!modularReference(d))return {...empty,mode:'off',
  unconfirmed:auto||Boolean(d.modularMx)||(explicit&&d.smartMode!=='off'),
  check:'Для '+d.frame+' не подтверждён совместимый комплект ДК/СК или MX Systeme9. Подбор отключён.'};
 // The ordinary board keeps its manual OF/SD selection. Automatic sensing is
 // projected, not written to the card, and never manufactures a release.
 const mode=automaticSmartSignals(p)?'contacts':explicit?d.smartMode:auto?'contacts':'off';
 const contacts=modeKeys[mode].map(k=>modularContactParts[k]);
 const mx=modularMxParts.find(a=>a.ref===d.modularMx)??null;
 // Nearest to breaker first: MX if selected, then OF, then SD. A local
 // release does not itself mean a PLC-controlled output or an extra DI.
 const accessories=mx?[mx,...contacts]:contacts;
 const unconfirmed=Boolean(d.modularMx&&!mx);
 const check=unconfirmed?'Неизвестный артикул расцепителя MX Systeme9.':
  p.settings?.smartPanel&&contacts.length?'ДК и СК: минимальный коммутируемый ток 10 мА при 24 В DC. Проверьте согласование с DI; это сигналы состояния, не измерения.':
  mx?'MX отключает по внешней команде. Напряжение цепи управления должно соответствовать выбранному исполнению.':'';
 return {mode,contacts,mx,accessories,compatible:true,unconfirmed,check};
}
export function modularContactSpan(p,d){
 const total=resolveModularContacts(p,d).accessories.reduce((sum,c)=>sum+c.width,0);
 return modularSpan(d)+total;
}
export function modularContactBodies(p,d,bodyLeft){
 const {accessories}=resolveModularContacts(p,d);
 let x=bodyLeft,cadRight=bodyLeft;
 return accessories.map(c=>{
  x-=c.width;
  const result={...c,x,cadRight};
  cadRight-=c.cadPitch;
  return result;
 });
}

// Physical envelope for the 3D and top views. Do not treat 9/18 mm nominal
// DIN pitch as a housing width, and do not move the common mounting plane.
export function modularAuxGeometry(b){
 if(!b.modular||b.category!=='device'||!b.modularContacts?.length)return [];
 const rear=b.z+b.dep/2;
 return b.modularContacts.map(a=>({
  category:'mcbAux',id:b.id,ref:a.ref,kind:a.key,short:a.short,block:a.block,
  x:a.x+a.width/2,y:b.y,z:rear-a.depth/2,w:a.bodyWidth,h:a.height,dep:a.depth,
  railLeft:a.x,railWidth:a.width
 }));
}

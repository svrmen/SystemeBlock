import {ARTICLE_INDEX} from './article-index.mjs';
import {FAMILIES} from './catalog.mjs';
import {isModular,modularReference} from './modular.mjs';
const ccbLevels={36:'F',50:'N',100:'S',150:'L'};
const acbLevels={ACB1:'N',ACB2:'H',ACB3:'H'};
const acbCapacity={ACB1:50,ACB2:100,ACB3:150};
const acbCapacity690={ACB1:35,ACB2:75,ACB3:120};
export const breakingLevel=d=>d.kind==='breaker'?(d.frame.startsWith('CCB')?ccbLevels[d.icu??50]:acbLevels[d.frame]):undefined;
// SystemePact ACB & ВР 2026, таблица общих характеристик, PDF стр. 8.
export function breakingCapacity(d,voltage=400){
 if(d.kind!=='breaker')return;
 if(isModular(d))return modularReference(d)?.icu;
 if(Number(voltage)===690)return acbCapacity690[d.frame];
 if(![380,400,415].includes(Number(voltage)))return;
 if(d.frame.startsWith('ACB'))return acbCapacity[d.frame];
 if(d.frame.startsWith('CCB')&&breakingLevel(d))return d.icu??50;
}
export function article(d){
 if(isModular(d)){
  const record=modularReference(d);
  return record?{...record,baseMount:'fixed',included:record.residualMa?'АВДТ на DIN-рейку':'Автоматический выключатель на DIN-рейку'}:null;
 }
 if(d.frame.startsWith('CCB')){
 const level=breakingLevel(d),trip={'TM-D':'L','SystemeLogic 2.2':'22L','SystemeLogic 2.3':'23L',
  'SystemeLogic 1.3M':'13M','SystemeLogic 2.3M':'23M','SystemeLogic 5.2E':'52E','SystemeLogic 5.3E':'53E'}[d.trip];
 const base=`SPC${d.frame.slice(3)}${level}${String(d.tripRating).padStart(3,'0')}${trip}${d.poles}DF`;
 const code=d.kind==='switch'?null:([base+'C',base].find(s=>ARTICLE_INDEX[s]));
 return code?{code,...ARTICLE_INDEX[code],included:'Аппарат в сборе с расцепителем',baseMount:'fixed'}:null;
 }
 if(d.frame.startsWith('ACB')){
 const frame={ACB1:'16',ACB2:'40',ACB3:'63'}[d.frame],current={400:'04',630:'06',800:'08',1000:'10',1250:'12',1600:'16',2000:'20',2500:'25',3200:'32',4000:'40',5000:'50',6300:'63'}[d.rating];
 const cap=d.kind==='switch'?(d.frame==='ACB1'?'NA':'HA'):breakingLevel(d);
 const trip=d.kind==='switch'?'':{'SystemeLogic 6.0E':'E','SystemeLogic 6.0H':'H','SystemeLogic X':'X'}[d.trip];
 const contacts=d.frame==='ACB1'?(trip==='X'?3:4):8;
 for(const connection of (d.rating===6300?['V','H']:['H','V'])){
  const code=`SPA${frame}${cap}${current}${d.poles}${d.mount==='drawout'?'D':'F'}${connection}NN5${contacts}${trip}`;
  const found=[code+'RU',code].find(s=>ARTICLE_INDEX[s]);
  if(found)return {code:found,...ARTICLE_INDEX[found],connection,included:`В комплекте MCH и XF 230 В AC, MX 230 В AC, ${contacts}CO`,contacts};
 }
 }return null;
}
export function tripNominals(d) {
 if (d.kind==='switch') return [];
 const nominal=Number(d.rating);
 const available=d.frame.startsWith('CCB')
  ? FAMILIES[d.frame].ratings.filter(value=>value<nominal&&article({...d,tripRating:value}))
  : [];
 return [...available,nominal];
}

export function accessoryRows(d){const r=[],add=(code,name,qty=1)=>r.push({ref:code&&ARTICLE_INDEX[code]?code:'Уточнить',name:d.name+' · '+name,qty,unit:'шт',source:ARTICLE_INDEX[code]?.source||'Проверить применимость'});if(d.frame.startsWith('ACB'))return r;const small=Number(d.frame.slice(3))<=250,suffix=small?'01-02':'04-06';if(d.motor){const code=small&&d.mount!=='fixed'?null:`SPC-MA2-${suffix}`;add(code,'Мотор-редуктор 230 В AC / 220 В DC')}
 if(d.mx)add('SPC-MXA2-01-06','MX 220 В AC');if(d.mn)add('SPC-MNA2-01-06','MN 220 В AC');if(d.of)add('SPC-OFSD-01-06','Контакт OF',d.of);if(d.sd)add('SPC-OFSD-01-06','Контакт SD');if(d.sde){add('SPC-OFSD-01-06','Контакт SDE');if(d.trip==='TM-D'||d.trip.includes('2.'))add('SPC-SDE-A','Адаптер SDE')}
 if(d.mount!=='fixed')add(`SPC-${d.mount==='plug'?'PIK':'DOK'}${d.poles}-${suffix}`,'Комплект '+(d.mount==='plug'?'втычного':'выдвижного')+' исполнения');return r;
}

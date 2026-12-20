import {MODULAR_CODES} from './modular-codes.mjs';

const profiles={
 CITY9:{label:'City9 Set',pitch:18,bodyWidth:18,height:82,source:'City9 Set, стр. 14–16',ui:440},
 S9FN:{label:'Systeme9 S9FN',pitch:18,bodyWidth:17.7,height:85,source:'Systeme9, стр. 19–21',icn:6,icu:10,ui:500},
 S9FH:{label:'Systeme9 S9FH',pitch:18,bodyWidth:17.7,height:85,source:'Systeme9, стр. 25–27',icn:10,icu:15,ui:500},
 S9HH:{label:'Systeme9 S9HH · 63–125 А',pitch:27,bodyWidth:27,height:85,source:'Systeme9, стр. 31–33',icn:10,icu:10,ui:500},
 C9D:{label:'City9 Set АВДТ',pitch:18,bodyWidth:18,height:82,depth:73,source:'City9 Set, стр. 25–27',ui:400},
 S9D:{label:'Systeme9 S9D АВДТ',pitch:18,bodyWidth:18,height:85,depth:72,source:'Systeme9, стр. 46–49',ui:500},
};
const specialRatings={72:1.6,91:100,92:125};
const trip='Термомагнитный';

function record(frame,code) {
 const profile=profiles[frame],city=frame==='CITY9';
 const poles=Number(code[5]),suffix=Number(code.slice(6));
 const rating=specialRatings[suffix]??suffix;
 const curve=city?({'1':'B','3':'C'}[code[3]]):({'1':'B','2':'C','3':'D'}[code[4]]);
 const icn=city?(code[4]==='4'?4.5:6):profile.icn;
 return {frame,code,rating,poles,curve,icn,icu:profile.icu,ui:profile.ui,
  source:profile.source,trip,label:profile.label,
  size:[profile.bodyWidth*poles,profile.height,poles===1?72:74],pitch:profile.pitch*poles};
}

const s9Ratings=[4,6,10,13,16,20,25,32,40];
const cityRatings=[10,16,20,25,32,40];
const rcboGroups={
 C9D:[
  ['346','C','AC',30,4.5,cityRatings],['366','C','AC',30,6,cityRatings],
  ['556','C','A',30,4.5,cityRatings],['656','C','A',30,6,cityRatings],
  ['516','C','A',10,4.5,cityRatings.slice(0,4)],['616','C','A',10,6,cityRatings.slice(0,4)],
 ],
 S9D:[
  ['416','B','AC',30,6,s9Ratings],['516','C','AC',30,6,s9Ratings],
  ['456','B','A',10,6,[10,16]],['466','B','A',30,6,s9Ratings],
  ['476','B','A',100,6,s9Ratings],['486','B','A',300,6,s9Ratings],
  ['556','C','A',10,6,[10,16]],['566','C','A',30,6,s9Ratings],
  ['576','C','A',100,6,s9Ratings.slice(1)],['586','C','A',300,6,s9Ratings.slice(1)],
 ],
};

function rcboRecords(frame,groups){
 const {label,pitch,bodyWidth,height,depth,ui,source}=profiles[frame];
 return groups.flatMap(([prefix,curve,residualType,residualMa,icn,ratings])=>ratings.map(rating=>({
  frame,code:frame+prefix+String(rating).padStart(2,'0'),rating,poles:2,poleLabel:'1P+N',
  curve,icn,ui,source,residualType,residualMa,trip:'Дифференциальный и термомагнитный',
  label,size:[bodyWidth*2,height,depth],pitch:2*pitch,
 })));
}

export const modularCatalog={
 ...Object.fromEntries(Object.entries(MODULAR_CODES).map(([frame,codes])=>[frame,codes.map(code=>record(frame,code))])),
 ...Object.fromEntries(Object.entries(rcboGroups).map(([frame,groups])=>[frame,rcboRecords(frame,groups)])),
};
const byCode=new Map(Object.values(modularCatalog).flat().map(r=>[r.code,r]));
export const isModular=d=>Object.hasOwn(profiles,d.frame);
export const modularFamilyLabels=Object.fromEntries(Object.entries(profiles).map(([frame,p])=>[frame,p.label]));
export const modularFamilies=Object.fromEntries(Object.entries(modularCatalog).map(([frame,rows])=>[
 frame,{family:rows[0].residualMa?'RCBO':'MCB',ratings:[...new Set(rows.map(r=>r.rating))].sort((a,b)=>a-b),
  trips:[rows[0].trip],mounts:['fixed'],source:profiles[frame].source},
]));

export function modularReference(d) {
 const row=byCode.get(d.catalogCode);
 if(row&&row.frame===d.frame&&row.poles===d.poles&&row.rating===d.rating)return row;
 return null;
}

export function modularSelection(d, constraints={}) {
 const options=modularCatalog[d.frame].filter(r=>Object.entries(constraints).every(([key,value])=>r[key]===value));
 return options.find(r=>r.code===d.catalogCode)||options.find(r=>r.curve==='C'&&r.rating===16)||
  options.find(r=>r.curve==='C')||options[0];
}

export function modularDevice(row) {
 return {
  frame:row.frame,catalogCode:row.code,kind:'breaker',mount:'fixed',orientation:'vertical',
  rating:row.rating,tripRating:row.rating,trip:row.trip,poles:row.poles,icu:row.icu??null,
  customSize:null,motor:false,mx:false,mn:false,of:0,sd:false,sde:false,comm:false,upstream:false,
 };
}

export const DIN_PLATE_HEIGHT=150;
export const DIN_MARGIN_MODULES=1;
export const DIN_ROW_HEIGHT=DIN_PLATE_HEIGHT/50+2*DIN_MARGIN_MODULES;
export const DIN_PLATE_WIDTH=600;
export const DIN_WIDTH=432;
export const DIN_RAIL_DEPTH=7.5;
export const DIN_RAIL_HEIGHT=35;
export const modularSpan=d=>modularReference(d)?.pitch??profiles[d.frame].pitch*d.poles;
export const modularSize=d=>{
 const p=profiles[d.frame];
 return modularReference(d)?.size??[p.bodyWidth*d.poles,p.height,d.poles===1?72:74];
};
export const polePitch=d=>profiles[d.frame].pitch;

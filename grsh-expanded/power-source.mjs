import {FAMILIES,deviceIssues} from './catalog.mjs';
import {article,breakingCapacity} from './references.mjs';

// Systeme3AL 6(10)/0.4 kV, transformer table supplied with the project.
const impedanceByPower=new Map([[250,4],[400,4],[630,4],[1000,6],[1250,6],
 [1600,6],[2000,6],[2500,6],[3200,6],[4000,6]]);
export const transformerPowers=[...impedanceByPower.keys()];
export const inputLinkName=d=>d?.inputLink==='busway'?'Шинопровод':'Кабель';
export const inputEntryName=d=>`${inputLinkName(d)} ${d.supply==='bottom'?'снизу':'сверху'}`;

export function transformerData(kva){
 const uk=impedanceByPower.get(Number(kva));
 if(!uk)return null;
 const current=Number(kva)*1000/(Math.sqrt(3)*400);
 return {kva:Number(kva),uk,current,faultKA:current/(10*uk)};
}

export function transformerBreaker(device,kva,voltage=400){
 const source=transformerData(kva);
 if(!source||Number(voltage)!==400)return null;
 const candidates=[];
 for(const [frame,family] of Object.entries(FAMILIES)){
  if(!['ACB','CCB'].includes(family.family))continue;
  const mount=family.mounts.includes(device.mount)?device.mount:family.mounts[0];
  const trips=family.trips.includes(device.trip)?[device.trip,...family.trips.filter(t=>t!==device.trip)]:family.trips;
  const icu=family.family==='CCB'?[...new Set([device.icu??50,36,50,100,150])]:[undefined];
  for(const rating of family.ratings.filter(rating=>rating>=source.current)){
   for(const trip of trips)for(const level of icu){
    const config={...device,frame,rating,tripRating:rating,trip,mount,icu:level,kind:'breaker',orientation:'vertical',customSize:null};
    const capacity=breakingCapacity(config,voltage);
    if(capacity<source.faultKA||!capacity||deviceIssues(config).length)continue;
    const reference=article(config);
    if(reference)candidates.push({config,reference,capacity});
   }
  }
 }
 candidates.sort((a,b)=>a.config.rating-b.config.rating||
  Number(b.config.frame===device.frame)-Number(a.config.frame===device.frame));
 return candidates[0]??null;
}

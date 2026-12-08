import {moduleRule,selectBus} from './catalog.mjs';
import {canShareCcb} from './ccb-inputs.mjs';
import {mainFrameX} from './cabinet-routing.mjs';
import {mountingModules,singleIncomerLayout} from './layout-rules.mjs';

export function eligibleSingleIncomer(p,d){
 const s=p.settings;
 return Boolean(d?.role==='incoming'&&s.scheme==='one'&&p.devices.filter(x=>x.role==='incoming').length===1&&
  canShareCcb(d)&&(!d.inputLink||d.inputLink==='cable')&&d.rating<=Number(s.mainCurrent)&&
  (d.poles===3||s.neutral)&&selectBus(s.mainCurrent,s,'main',s.mainPackage)?.adequate&&
  selectBus(s.mainCurrent,s,'vertical')?.adequate);
}

export function eligibleIncomerHost(p,c,d,others,{allowEmpty=false}={}){
 if(c.role!=='feeder'||c.section!==d.section||c.width!==singleIncomerLayout.frameWidth||
  (!allowEmpty&&!others.some(x=>x.role==='feeder'))||others.some(x=>x.frame.startsWith('ACB')))return false;
 if(d.orientation!=='horizontal')return Boolean(c.distributionSide);
 const m=c.compartments??{},profile=singleIncomerLayout;
 return (m.busLeft??profile.busWidth)===profile.busWidth&&(m.busRight??0)===0&&
  (m.cableLeft??0)===0&&(p.settings.service==='rear'||(m.cable??profile.cableWidth)===profile.cableWidth);
}

export function incomingRow(p,d,c,others,{current=false,repack=false}={}){
 const horizontal=d.orientation==='horizontal';
 if(!eligibleIncomerHost(p,c,d,others,{allowEmpty:horizontal&&current}))return null;
 const form=p.settings.form,rule=moduleRule(d,form),top=d.supply==='top';
 const range=others.map(v=>{
  const occupied=moduleRule(v,form),gap=form==='2b'&&occupied.capacity>1?1:0;
  return [v.slot-gap,v.slot+occupied.m+gap];
 });
 const {entryModules}=singleIncomerLayout;
 const limit=horizontal?0:entryModules;
 const first=limit,last=mountingModules-limit-rule.m;
 const free=s=>Number.isInteger(s)&&s>=first&&s<=last&&range.every(([from,to])=>s+rule.m<=from||s>=to);
 if(horizontal&&current&&free(d.slot))return {slot:d.slot,shift:0};
 const near=top?first:last;
 const shift=top?Math.max(0,near+rule.m-Math.min(...range.map(([from])=>from))):0;
 if((!shift||repack||current)&&(top
  ?range.every(([,to])=>to+shift<=mountingModules)
  :range.every(([,to])=>to<=near)))return {slot:near,shift};
 if(!horizontal)return null;
 const positions=Array.from({length:last+1},(_,i)=>top?i:last-i);
 const slot=positions.find(free);
 return slot===undefined?null:{slot,shift:0};
}

// Keep supply and outgoing cables in different depth bands of the right bay.
export function horizontalIncomerCable(pos,phase,depth){
 const {c}=pos,right=mainFrameX(c)+c.width;
 return {exit:c.cable?right+58+phase*78:right-170+phase*38,back:depth-50};
}


import {clone,placements,repositionEditedDevice,fits,placeRows,ifmPlacement,applyEngineeringSettings} from './core.mjs';
import {article,motorSelection} from './references.mjs';

const small=new Set(['CCB100','CCB160','CCB250']);
const compared=['id','name','frame','kind','rating','tripRating','trip','poles','icu','connection','section','role','supply','outlet'];
const priorTu=d=>d.smartTuWired==='both'||['all','tsTu'].includes(d.smartLegacyIfm)||
 (d.comm&&['all','tsTu'].includes(d.ifmSignals));
function enabled(p,d){
 return p.settings?.smartPanel===true&&p.settings.smartAutomationPolicy===2&&
  d.role==='feeder'&&d.kind==='breaker'&&(d.motor===true||priorTu(d));
}
export function ownMotorFallback(p,d){
 if(!enabled(p,d))return null;
 const replace=small.has(d.frame)&&['plug','drawout'].includes(d.mount);
 if(!replace&&(d.motor===true||!priorTu(d)))return null;
 const proposal={...d,motor:true,...(replace?{mount:'fixed',article:''}:{})};
 const resolved=article(proposal),motor=motorSelection(proposal);
 if(!resolved?.code||motor?.blocked!==false||!motor.ref)return null;
 return {mount:proposal.mount,previous:d.mount,ref:resolved.code,motorRef:motor.ref,added:d.motor!==true};
}
function applyPlan(d,before,plan){
 d.mount=plan.mount;
 d.motor=true;
 if(plan.previous!==plan.mount)d.article='';
 d.smartMotorMigration={from:plan.previous,mount:plan.mount,breakerRef:plan.ref,motorRef:plan.motorRef,previousPanel:before.columnId??null,added:plan.added};
}
function result(d,before,plan){
 return {id:d.id,name:d.name,from:plan.previous,to:plan.mount,ref:plan.ref,motorRef:plan.motorRef,fromPanel:before.columnId??null,toPanel:d.columnId??null,added:plan.added};
}
function commit(p,draft){
 Object.assign(p,{devices:draft.devices,columns:draft.columns,next:draft.next,settings:draft.settings});
}
export function fitOwnMotors(p){
 const changes=[],skipped=[],handled=new Set();
 const ids=p.devices.filter(d=>enabled(p,d)&&(d.motor!==true||small.has(d.frame)&&['plug','drawout'].includes(d.mount))).map(d=>d.id);
 const batches=new Map();
 for(const d of p.devices.filter(d=>ids.includes(d.id))){
  const plan=ownMotorFallback(p,d);
  if(!d.columnId||!plan||plan.previous===plan.mount)continue;
  if(!batches.has(d.columnId))batches.set(d.columnId,[]);
  batches.get(d.columnId).push(d.id);
 }
 // Repack multiple conversions together only when the existing ordinary feeder
 // cabinet can contain the final assembly and does not lose communication slots.
 if(p.settings.form==='2b')for(const [id,batch] of batches){
  if(batch.length<2)continue;
  const draft=clone(p),c=draft.columns.find(c=>c.id===id);
  if(!c||c.role!=='feeder'||c.sharedIncomers||c.integratedIncomer||c.feederBayProfile)continue;
  const before=batch.map(key=>p.devices.find(d=>d.id===key));
  const models=batch.map((key,i)=>({d:draft.devices.find(x=>x.id===key),before:before[i],plan:ownMotorFallback(p,before[i])}));
  for(const x of models)applyPlan(x.d,x.before,x.plan);
  try{
   if(!models.every(x=>fits(draft,c,x.d)))continue;
   placeRows(draft,c);
   applyEngineeringSettings(draft);
   if(draft.columns.length!==p.columns.length||models.some(({d,before})=>d.columnId!==id||compared.some(k=>d[k]!==before[k])))continue;
   const shortage=new Set(ifmPlacement(p).unplaced.map(d=>d.id));
   if(ifmPlacement(draft).unplaced.some(d=>!shortage.has(d.id)))continue;
  }catch{continue;}
  commit(p,draft);
  for(const x of models){handled.add(x.d.id);changes.push(result(x.d,x.before,x.plan));}
 }
 for(const id of ids){
  if(handled.has(id))continue;
  const before=p.devices.find(d=>d.id===id),plan=ownMotorFallback(p,before);
  if(!plan){skipped.push({id,name:before.name,reason:'Нет совместимой позиции Systeme Electric с теми же электрическими параметрами.'});continue;}
  const draft=clone(p),d=draft.devices.find(x=>x.id===id),moved=plan.previous!==plan.mount;
  applyPlan(d,before,plan);
  try{
   if(before.columnId&&moved){
    repositionEditedDevice(draft,d,before);
    if(!d.columnId||!placements(draft).some(q=>q.d.id===id))throw Error('Не найдено допустимое место для стационарного варианта.');
   }
   if(compared.some(k=>d[k]!==before[k]))throw Error('Стационарный подбор изменил электрические параметры.');
  }catch(e){skipped.push({id,name:before.name,reason:e.message});continue;}
  commit(p,draft);
  changes.push(result(d,before,plan));
 }
 return {changes,skipped};
}
export function mountMigrationText(d){
 const m=d.smartMotorMigration;
 if(!m||d.mount!==m.mount||!d.motor)return '';
 if(m.from===m.mount)return m.added?'По ранее заданному ТУ выбран привод Systeme Electric '+m.motorRef+'.':'';
 if(!['plug','drawout'].includes(m.from))return '';
 return 'Для своего привода '+m.motorRef+' выбрано стационарное исполнение вместо '+(m.from==='plug'?'втычного':'выкатного')+'. Номинал, Icu, полюса и расцепитель сохранены; замена способа монтажа меняет обслуживание.';
}

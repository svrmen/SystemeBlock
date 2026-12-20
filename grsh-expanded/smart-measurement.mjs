// For CCB only. ACB has its own catalogue series, not 5E.
import {FAMILIES,bscmContactConflict,deviceTripTypes,ccbLevels} from './catalog.mjs';
import {article,accessoryRows} from './references.mjs';
import {maximumSignalProfile} from './smart-modular.mjs';
import {automaticSmartSignals} from './smart-remote.mjs';
import {protectAvrDevice} from './smart-avr.mjs';

export const requiresSmart5E=d=>d.kind==='breaker'&&FAMILIES[d.frame]?.family==='CCB';
export const smartTrip=d=>Number(d.frame.slice(3))<=250?'SystemeLogic 5.2E':'SystemeLogic 5.3E';
const signalMap={off:'ti',ti:'ti',ts:'both',tsTu:'all',both:'both',all:'all'};
// An automatic IFM assignment is temporary. Remember the plain board choice
// on the apparatus itself so a move, rename or board switch cannot detach it.
export function syncPlainIfm(p){
 const s=p.settings;
 const legacy=s.smartAutomationPolicy===2&&s.smartMeasurementPolicy===1&&!s.ifmTracked;
 for(const d of [...p.devices,...(p.schemeReserve??[])]){
  if(legacy&&d.plainIfm===undefined&&requiresSmart5E(d)&&d.comm&&
     d.trip===smartTrip(d)&&['ti','both'].includes(d.ifmSignals)){
   d.plainIfm=d.smartLegacyIfm??'off';
  }
  if(s.smartPanel||d.plainIfm===undefined)continue;
  const mode=d.plainIfm;
  if(!Object.hasOwn(signalMap,mode))throw Error('Некорректный исходный режим IFM');
  d.comm=mode!=='off'&&requiresSmart5E(d);
  if(d.comm)d.ifmSignals=mode;
  else delete d.ifmSignals;
  delete d.plainIfm;
  delete d.smartLegacyIfm;
 }
 if(legacy||automaticSmartSignals(p))s.ifmTracked=true;
}
export function smartMeasurement(d,{project=null}={}){
 if(!requiresSmart5E(d))return {relevant:false};
 const trip=smartTrip(d),variant={...d,trip};
 const f=FAMILIES[d.frame];
 const inputs=f.ratings.includes(d.rating)&&f.ratings.includes(d.tripRating)&&d.tripRating<=d.rating&&
  [3,4].includes(d.poles)&&Object.hasOwn(ccbLevels,d.icu)&&f.mounts.includes(d.mount);
 const code=inputs&&deviceTripTypes(variant).includes(trip)?article(variant)?.code:null;
 const hasMountKit=inputs&&(d.mount==='fixed'||accessoryRows(variant).some(r=>r.ref.startsWith('SPC-PIK')||r.ref.startsWith('SPC-DOK')));
 const prefix=d.name+' · '+d.frame+' '+d.tripRating+' А';
 if(!code?.endsWith('C')||!hasMountKit)return {relevant:true,issue:prefix+': нет подтверждённого артикула '+trip+' с коммуникацией при данном номинале, Icu и числе полюсов. Аппарат не заменён.'};
 const rawMode=d.comm?d.ifmSignals??'both':'off';
 const protectedAvr=project&&protectAvrDevice(project,d);
 const prior=protectedAvr?({all:'both',tsTu:'ts'}[rawMode]??rawMode):rawMode;
 const max=project&&maximumSignalProfile(project);
 const automatic=automaticSmartSignals(project);
 const mode=automatic?(bscmContactConflict(d)?'ti':'both'):
  (max&&prior==='off'&&!bscmContactConflict(d))?'both':signalMap[prior]??'ti';
 if(mode!=='ti'&&bscmContactConflict(d))return {relevant:true,code,trip,
  issue:prefix+': для добавления ТИ без потери ТС/ТУ нужно устранить конфликт OF/SDE с BSCM.'};
 const patch={};
 if(automatic&&d.plainIfm===undefined)patch.plainIfm=rawMode;
 // The legacy request is a project note, not proof of a communicating drive.
 // Keep it apart from IFM telemetry, even after an export and reload.
 if(automatic&&['all','tsTu'].includes(rawMode)&&!d.smartLegacyIfm)patch.smartLegacyIfm=rawMode;
 if(d.trip!==trip){patch.trip=trip;patch.article='';}
 if(!d.comm)patch.comm=true;
 if(d.ifmSignals!==mode)patch.ifmSignals=mode;
 if(mode==='all'&&d.smartTuWired)return {relevant:true,code,trip,issue:prefix+': конфликт двух способов ТУ; выберите один в «Сигналах».'};
 return {relevant:true,code,trip,patch};
}

export function smartMeasurementPlan(p){
 const changes=[],skipped=[];
 if(!p.settings.smartPanel)return {changes,skipped};
 for(const d of p.devices){
  const plan=smartMeasurement(d,{project:p});
  if(plan.issue)skipped.push(plan.issue);
  else if(plan.patch&&Object.keys(plan.patch).length)changes.push({d,patch:plan.patch});
 }
 return {changes,skipped};
}
export function applySmartMeasurements(p){
 syncPlainIfm(p);
 if(p.settings.smartPanel)p.settings.smartMeasurementPolicy=1;
 const {changes,skipped}=smartMeasurementPlan(p);
 for(const {d,patch} of changes)Object.assign(d,patch);
 return {changed:changes.length,skipped};
}

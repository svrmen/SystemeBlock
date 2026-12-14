import {FAMILIES,supportsIfm,supportsIfmTelemetry,bscmContactConflict} from './catalog.mjs';
import {protectAvrDevice} from './smart-avr.mjs';
import {article,motorSelection,motorComSelection,voltageRelease} from './references.mjs';

// A read-only engineering model. It has no network or controller operations.
// СCB: PDF 21–22, 39–46, 89. OF = position, SD = trip (including MX);
// SDE alone cannot acknowledge an MX trip. One RTU link ≠ two additional DO.
const ccb=d=>d.kind==='breaker'&&FAMILIES[d.frame]?.family==='CCB';
export const ccbContactCheck='CCB · SPC-OFSD-01-06: минимум 100 мА при 24 В DC. Согласуйте вход, прямое подключение DI не подтверждено.';
// Imported projects can predate validation of the OF and SDE slots.
// Never book or draw an unavailable BSCM; keep independent measurements.
export const automaticSmartSignals=p=>p?.settings?.smartPanel===true&&p.settings.smartAutomationPolicy===2;
export const automaticCcbMotor=(p,d)=>automaticSmartSignals(p)&&ccb(d)&&d.role==='feeder'&&d.motor===true;
const digitalRequest=(p,d)=>d.comm===true&&(['all','tsTu'].includes(d.ifmSignals)||
 (automaticSmartSignals(p)&&['all','tsTu'].includes(d.smartLegacyIfm)));
export function effectiveCcbLink(d,p){
 if(!d.comm||!supportsIfm(d))return 'off';
 const mode=d.ifmSignals??'both',conflict=bscmContactConflict(d);
 // The automatic project shows actual telemetry/status only. Motor COM is not a
 // proven command link. Its old request remains visible in the engineering list.
 if(automaticSmartSignals(p)){
  if(supportsIfmTelemetry(d))return article(d)?.code?.endsWith('C')?(conflict?'ti':'both'):'off';
  return !conflict&&['ts','tsTu'].includes(mode)?'ts':'off';
 }
 if(['ts','tsTu'].includes(mode))return conflict?'off':mode;
 if(!supportsIfmTelemetry(d)||!['ti','both','all'].includes(mode))return 'off';
 return conflict?'ti':mode;
}
export const hasCcbStatus=(d,p)=>['ts','tsTu','both','all'].includes(effectiveCcbLink(d,p));
export function ccbRemoteMode(p,d){
 if(!ccb(d)||protectAvrDevice(p,d))return '';
 if(automaticCcbMotor(p,d))return 'both';
 if(digitalRequest(p,d))return 'network';
 return ['trip','both'].includes(d.smartTuWired)?d.smartTuWired:'';
}
export const motorRequested=(p,d)=>Boolean(d.motor||['both','network'].includes(ccbRemoteMode(p,d)));
export function wiredCcbFeedback(p,d){
 if(p?.settings?.smartPanel!==true||d.role!=='feeder'||!['trip','both'].includes(ccbRemoteMode(p,d)))return [];
 if(hasCcbStatus(d,p))return []; // BSCM already supplies switch position, SD and SDE
 return [
   {key:'of',name:'ТУ · подтверждение положения OF',ref:'SPC-OFSD-01-06',needed:!(Number(d.of)>0)},
   {key:'sd',name:'ТУ · срабатывание SD',ref:'SPC-OFSD-01-06',needed:!d.sd},
 ];
}
export function ccbControlPlan(p,d){
 if(!ccb(d))return null;
 const mode=ccbRemoteMode(p,d),feedback=wiredCcbFeedback(p,d);
 const motor=motorRequested(p,d)?motorSelection(d):null;
 const mx=mode==='trip'?voltageRelease(d,'MX'):null;
 const box=mode==='network'?motorComSelection(d):null;
 const auto=automaticSmartSignals(p),automated=automaticCcbMotor(p,d);
 const missingMotor=auto&&['network','both'].includes(mode)&&d.motor!==true;
 const missingMx=auto&&mode==='trip'&&d.mx!==true;
 const legacyNotice=automated&&(digitalRequest(p,d)||d.smartTuWired==='trip')?
  'Мотор в карточке: предусмотрено проводное ТУ, 2 DO. Прежний канал '+(digitalRequest(p,d)?'Motor COM':'отключения через MX')+' не дублируется.':'';
 const reasons=[];
 const unknownBody=Boolean(auto&&mode&&!article(d)?.code);
 if(unknownBody)reasons.push('Нет точного артикула базового CCB. Состав ТУ только для проверки, без заказа.');
 const count=Number(d.of||0),limit=['CCB400','CCB630'].includes(d.frame)?4:2;
 if(auto&&feedback.length&&(!Number.isInteger(count)||count<0||count>limit))
  reasons.push('Неверное количество OF: цепь подтверждения положения не подтверждена.');
 if(missingMotor)reasons.push('Старая заявка на ТУ без выбранного мотор-привода. Только проектная потребность, привод не добавлен в заказ.');
 if(missingMx)reasons.push('Старая заявка на отключение без выбранного MX. Только проектная потребность, расцепитель не добавлен в заказ.');
 if(motor?.blocked)reasons.push([motor.reason,motor.alternative].filter(Boolean).join(' '));
 if(mx?.blocked)reasons.push(mx.reason);
 if(box&&!motor?.blocked)reasons.push(box.reason);
 if(box&&motor?.blocked)reasons.push('Motor COM не заменяет привод. Цифровое ТУ не подтверждено.');
 if(mode==='network'&&d.smartTuWired)reasons.push('Выбраны оба способа ТУ; дискретный канал исключён, устраните конфликт.');
 const outputs=mode==='trip'?1:mode==='both'?2:0;
 const di=feedback.length;
 const feedbackVia=di?'OF + SD → 2 DI':mode&&hasCcbStatus(d,p)?'BSCM · OF, SD, SDE':'';
 const projectedOnly=Boolean(auto&&mode&&reasons.length);
 return {mode,motor,mx,box,feedback,feedbackVia,di,do:outputs,relays:outputs,reasons,blocked:reasons.length>0,
  automated,projectedOnly,legacyNotice,unknownBody,
  commandsEnabled:false,readyForWiring:false};
}
export const remotePolicyText='АСУ передаёт запрос местному ПЛК. Перед включением проверяются разрешение ДУ, исправность связи, отсутствие аварии и блокировки. ВКЛ и ОТКЛ взаимоисключаются. Факт операции сверяется по обратной связи, а не по отправке команды. При тайм-ауте или потере связи — сигнал ошибки, без повторного запуска после восстановления. После аварийного срабатывания MT требуется ручное квитирование. Автоматического повторного включения нет.';

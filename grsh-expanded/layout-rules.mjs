import {DIN_WIDTH} from './modular.mjs';
// Construction profiles for shared-frame arrangements.
// The routing, applicability, and engineering checks are documented in docs/layout-rules.md.
export const mountingModules=32;
export const mixedAcb1BusWidth=200;
export const mixedAcb1Feeder=devices=>devices.some(d=>d.frame==='ACB1')&&
 devices.some(d=>d.frame.startsWith('CCB'))&&devices.every(d=>d.role==='feeder'&&(d.frame==='ACB1'||d.frame.startsWith('CCB')));
export function mixedAcb1UsesLeft(p,c,devices){
 const acbs=devices.filter(d=>d.frame==='ACB1');
 const outlet=p.settings.mainPosition==='top'?'bottom':'top';
 return c.compartments?.busLeft===mixedAcb1BusWidth&&acbs.length===1&&
  acbs[0].outlet===outlet&&acbs[0].orientation==='vertical';
}
export const stackedAcb1Feeder=devices=>devices.length===2&&devices[0].outlet===devices[1].outlet&&
 devices.every(d=>d.role==='feeder'&&d.frame==='ACB1'&&d.orientation==='vertical');
export const sharedIncomerLayout=Object.freeze({
 frameWidth:700,
 busWidth:200,
 cableWidth:400,
 mainBusRows:1,
 avrModules:9,
 horizontalFeederLimit:2,
 verticalFeederClearance:1,
});
export const singleIncomerLayout=Object.freeze({
 frameWidth:700,
 busWidth:200,
 cableWidth:400,
 entryModules:2,
 terminalLeg:45,
});
export const assembledIncomerBays=(layout,service)=>({
 busLeft:layout.busWidth,busRight:0,cableLeft:0,
 cable:service==='rear'?0:layout.cableWidth,distributionSide:'left',
});
export const horizontalIntegratedIncomer=(p,c)=>Boolean(c.integratedIncomer&&
 p.devices.some(d=>d.id===c.integratedIncomer&&d.orientation==='horizontal'));
// Independent jumper groups may share the same communication rail. The gap
// is a layout allowance, not a manufacturer's isolation requirement.
export const ifmLayout=Object.freeze({width:18,height:96,depth:72,rowModules:3,groupCapacity:12,groupGap:8});
export const ifmGroup=index=>Math.floor(index/ifmLayout.groupCapacity);
export const ifmOffset=index=>index*ifmLayout.width+ifmGroup(index)*ifmLayout.groupGap;
export function ifmRailCapacity(reservePct=0){
 let count=0;
 const usable=DIN_WIDTH*100/(100+Math.max(0,reservePct));
 while(ifmOffset(count)+ifmLayout.width<=usable)count++;
 return count;
}

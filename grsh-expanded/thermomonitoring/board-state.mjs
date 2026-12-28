import {normalizeSelection} from './solver.mjs';
export const thermoDefaults=()=>({architecture:'auto',includeHmi:true,dryContact:false,integrateSmart:false,showSensors:true,separateCabinet:true,includeNeutral:true});
// Persist only bounded, validated fields. No geometry, CAD internals or demo data stored in the workspace.
export function normalizeThermoState(raw,geometry=null){
 const input=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{},option=thermoDefaults();
 if(['auto','hmi','plc'].includes(input.options?.architecture))option.architecture=input.options.architecture;
 for(const key of ['includeHmi','dryContact','integrateSmart','showSensors','separateCabinet','includeNeutral'])if(typeof input.options?.[key]==='boolean')option[key]=input.options[key];
 let ids=Array.isArray(input.selectedIds)?[...new Set(input.selectedIds.filter(id=>typeof id==='string'&&id.length>0&&id.length<=256).slice(0,20000))]:[];
 const legacyHadIds=ids.length>0;
 if(geometry)ids=[...normalizeSelection(geometry,ids,option)];
 ids.sort();
 // Legacy v1 used selection itself as the switch. New v2 retains latent selection when disabled.
 const enabled=input.version===2&&typeof input.enabled==='boolean'?input.enabled:legacyHadIds;
 return {version:2,enabled,selectedIds:ids,options:option}
}
export function readThermoState(project,geometry=null){return normalizeThermoState(project?.thermomonitoring,geometry)}
export function writeThermoState(project,raw,geometry=null){const state=normalizeThermoState(raw,geometry);project.thermomonitoring=state;return state}
export function setThermoEnabled(project,enabled){return writeThermoState(project,{...readThermoState(project),enabled:enabled===true})}
// All live engineering output callers use this; legacy standalone calculate() remains unchanged.
export function thermoCalculationOptions(inputState){const state=normalizeThermoState(inputState);return {...state.options,enabled:state.enabled,separateCabinet:state.enabled}}
export function equalThermoState(a,b){return JSON.stringify(normalizeThermoState(a))===JSON.stringify(normalizeThermoState(b))}

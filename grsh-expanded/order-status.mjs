// Output guard. Source rows must be resolved by their compatible catalogue selector.
const oldVendor=/\bSchneider(?:\s+Electric)?\b|шнейдер|\bDEKraft\b|декрафт/iu;
const foreignRef=/^(?:LV\d{4,}|NSX\d|EZC\d|A9[0-9A-Z]{4,}|\d+(?:DEK|DEKraft)$)/i;
const blank=/^(?:уточнить|не выбран|нет подтвержденного артикула|[-—]+)?$/iu;
export function isForeignBomRow(row){
 return foreignRef.test(String(row?.ref??'').trim())||oldVendor.test(String(row?.name??''))||
  oldVendor.test(String(row?.manufacturer??''));
}
export function classifyBom(rows){
 const out={ready:[],engineering:[],blocked:[],foreign:[]};
 for(const row of rows){
  if(isForeignBomRow(row)){out.foreign.push(row);continue;}
  const ref=String(row.ref??'').trim();
  if(row.orderConfirmed===false||row.status==='calculated'||row.status==='planned'){out.engineering.push(row);continue;}
  if(blank.test(ref)){
   if(row.engineeringKind==='material'||row.engineeringKind==='construct')out.engineering.push(row);
   else out.blocked.push(row);
  }else out.ready.push(row);
 }
 return out;
}

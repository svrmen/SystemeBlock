// R11 native GOST font-safe display text. Metadata/identifiers remain unchanged.
export function thermalText(value){return String(value??'').replace(/[\u00D7\u2715\u2716]/g,'x').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/\u00B7/g,' - ').replace(/\u2026/g,'...').replace(/\u00A0/g,' ').replace(/ {2,}/g,' ')}

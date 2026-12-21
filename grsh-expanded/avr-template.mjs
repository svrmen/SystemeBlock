export function avrTemplate(p){
 if(!p.settings.avr)return null;
 const inputs=p.devices.filter(d=>d.role==='incoming'),ties=p.devices.filter(d=>d.role==='tie');
 const topology=String(inputs.length)+ties.length;
 const devices=[...inputs,...ties];
 const family=['ACB','CCB'].find(f=>devices.every(d=>d.kind==='breaker'&&d.frame.startsWith(f)));
 if(!family||!['20','21','31','41'].includes(topology))return null;
 const sections=inputs.map(d=>d.section).sort().join('');
 if(sections!==({20:'11',21:'12',31:'112',41:'1122'})[topology])return null;
 if(p.settings.smartPanel&&p.smartExtras?.some(e=>e.active!==false&&['sr1','sr2'].includes(e.type)&&['auto',e.id].includes(p.settings.smartAvrController??'auto')))return null;
 if((topology!=='41'&&(p.settings.dgu||p.survey?.dgu))||!/^(?:Systeme\s*PLC(?:\s*(?:S250))?)?$/i.test(String(p.survey?.avrType??'').trim()))return null;
 if(p.settings.smartPanel&&p.smartExtras?.some(e=>e.active!==false&&['b107','b159'].includes(e.type)&&['auto',e.id].includes(p.settings.smartAvrController??'auto')))return null;
 if(topology==='41')return family==='ACB'&&p.settings.scheme==='four-tie'?'SPA_SPLC_41'+(p.settings.avrUps?'_UPS':''):null;
 if(family==='CCB'&&topology==='20')return 'SPA_SPLC_20_REF_FOR_SPC';
 return (family==='ACB'?'SPA':'SPC')+'_SPLC_'+topology;
}
export function reserveAvr(p,sheets){
 const name=avrTemplate(p);
 if(!name)return null;
 const start=sheets.findIndex(s=>s.specification||s.smart||s.structure);
 const last=sheets[start<0?sheets.length-1:start-1];
 const width=name.startsWith('SPA_SPLC_41')?24200:18200;
 if(start>=0)for(const s of sheets.slice(start)){s.x+=width;s.contentX+=width;}
 return {name,x:last.x+last.width,y:last.y};
}

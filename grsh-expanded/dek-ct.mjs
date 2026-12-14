// DEKraft: https://www.dek.ru/all-products/kachestvo-elektroenergii/transformatori-toka-top-066-tshp-066
const raw=[[30,100,5,50102,50134],[30,150,5,50103,50135],[30,200,5,50104,50136],[30,250,5,50105,50137],[30,300,5,50106,50138],[40,300,5,50107,50139],[40,400,5,50108,50140],[40,500,5,50110,50142],[40,600,10,50112,null],[60,400,5,50109,50141],[60,500,5,50111,50143],[60,600,10,50113,50144],[60,750,10,50114,50145],[60,800,10,50115,50147],[60,1000,10,50118,50150],[80,750,10,null,50146],[80,800,10,50116,50148],[80,1000,10,50119,50151],[80,1200,10,50121,50153],[80,1500,15,50123,50155],[100,800,10,50117,50149],[100,1000,10,50120,50152],[100,1200,10,50122,50154],[100,1500,15,50124,50156],[100,1600,15,null,50158],[100,2000,15,50126,50159],[100,2500,15,null,50161],[100,3000,20,null,50163],[120,1500,15,50125,50157],[120,2000,15,50127,50160],[120,2500,15,null,50162],[120,3000,20,50128,50164],[120,4000,20,null,50165],[120,5000,20,null,50166],[0,5,5,null,50167],[0,10,5,null,50168],[0,15,5,null,50169],[0,20,5,null,50170],[0,25,5,null,50171],[0,30,5,null,50172],[0,40,5,null,50173],[0,50,5,null,50174],[0,75,5,null,50175],[0,80,5,null,50176],[0,100,5,null,50177]];
const windows={30:[[30,10]],40:[[40,10]],60:[[60,20]],80:[[80,10],[60,30]],100:[[100,30],[60,40]],120:[[120,25],[80,30]],0:[]};
export const dekCtCatalog=Object.freeze(raw.flatMap(([window,primaryA,va,s,a])=>[[s,'0,5S'],[a,'0,5']].filter(([ref])=>ref).map(([ref,classLabel])=>Object.freeze({ref:ref+'DEK',window,primaryA,secondaryA:5,va,minVA:va*.25,classLabel,extendedPrimaryA:primaryA,terminal:window===0,bars:windows[window],family:window?'ТШП-0,66':'ТОП-0,66',frequencyHz:50,voltageKv:0.66}))));
export const ctByRef=new Map(dekCtCatalog.map(x=>[x.ref,x]));
export function selectDekCt(i={}){
 const n=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
 const {primaryA,barWidth,barDepth,burdenVA,terminal=false,billingClass=false,maxA=primaryA}=i;
 if(!n(primaryA)||!n(maxA))return {code:'ratio',item:null};
 if(!terminal&&!(n(barWidth)&&n(barDepth)))return {code:'bus',item:null};
 if(!n(burdenVA))return {code:'burden',item:null};
 const relevant=dekCtCatalog.filter(x=>x.terminal===Boolean(terminal));
 const ratio=relevant.filter(x=>x.primaryA===primaryA);
 // Only a documented extended rating for a specific SKU enables substitution.
 const possible=ratio.length?ratio:relevant.filter(x=>x.primaryA<=primaryA&&x.extendedPrimaryA>=Math.max(primaryA,maxA));
 const compatible=possible.filter(x=>(!billingClass||x.classLabel==='0,5S')&&maxA<=x.extendedPrimaryA&&
  (terminal||x.bars.some(([w,d])=>barWidth<=w&&barDepth<=d))&&burdenVA+1e-8>=x.minVA&&burdenVA-1e-8<=x.va);
 compatible.sort((a,b)=>Math.abs(primaryA-a.primaryA)-Math.abs(primaryA-b.primaryA)||Number(b.classLabel.endsWith('S'))-Number(a.classLabel.endsWith('S'))||a.window-b.window||a.va-b.va||a.ref.localeCompare(b.ref));
 return compatible.length?{item:compatible[0],code:'selected',choices:compatible}:{item:null,code:ratio.length?'fit':'ratioUnavailable',choices:[]};
}
export function ctSettings(project,id){
 const x=project?.pmCt;if(!x||typeof x!=='object'||!Object.hasOwn(x,id))return {};
 const r=x[id];return r&&typeof r==='object'?r:{};
}

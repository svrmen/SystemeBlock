// SystemePact M 988325.pdf, pp. 63–64, 77: 3P only, AC-3 at 380/400 V.
// The suffix is part of the order code. Standard AC coils end at 225 A.
const decimal=n=>String(n).replace('.',',');
const product=(ref,a,kw,[w,h,d],name,extra)=>Object.freeze({ref,a,kw,w,h,d,name,description:name,...extra});
const coils={KUE:'100–250 В AC/DC',EHE:'48–130 В AC/DC',URE:'250–500 В AC/DC',F5:'110 В AC',M5:'220 В AC',Q5:'380 В AC'};
const kmFrames=[
 ['MC1G 120-225',[120,168.5,161]],['MC1G 265-400',[154,210,208]],['MC1G 500-630',[169,215,231.5]]
];
const ratings=[[120,55,200,0],[160,75,200,0],[185,90,275,0],[225,110,275,0],[265,132,315,1],
 [330,160,380,1],[400,220,450,1],[500,250,630,2],[630,355,700,2]];
export function stockContactorBlock(a){
 const product=motorContactors.find(t=>t.ref===a?.ref);
 if(!product||['w','h','d'].some(k=>a[k]!==product[k]))return null;
 return product.block??(product.compactPlate?'MC1D40-65':product.ref==='MC1D95M7'?'MC1D80-95':null);
}
const smallContactor=product('MC1D95M7',95,45,[70,121,137.5],
 'Контактор SystemePact MC1D, 3P, AC-3 95 А, 45 кВт при 400 В, катушка 220 В AC, 1НО+1НЗ',
 {kind:'contactor',block:null,coil:'220 В AC',suffix:'M7',drawEnvelope:true});
// SystemePact MC1D 989610.pdf p.7, a × b × c1. The 3M arrangement is a project example.
const compactContactors=[40,50,65].map(a=>product('MC1D'+a+'M7',a,null,[63,112.5,132],
 'Контактор SystemePact MC1D, 3P, AC-3 '+a+' А, катушка 220 В AC, 1НО+1НЗ',
 {kind:'contactor',block:null,coil:'220 В AC',suffix:'M7',drawEnvelope:true,compactPlate:true}));
export const motorContactors=Object.freeze([smallContactor,...compactContactors,...Object.entries(coils).flatMap(([suffix,coil])=>
 ratings.filter(r=>r[0]<=225||suffix.endsWith('E')).map(([a,kw,ac1,i])=>{
  const [block,dims]=kmFrames[i];
  return product('MC1G'+a+suffix,a,kw,dims,
   'Контактор SystemePact MC1G, 3P, AC-3 '+a+' А, '+kw+' кВт при 400 В, катушка '+coil+', 2НО+2НЗ',
   {kind:'contactor',block,coil,suffix,ac1});
 }))]);
// SystemeStart 22/22X, 989661.pdf, pp.10–12, 49, 52–53. Use D90 = 90 kW
// per appendices 2 and 4. For D11–D45 N4X product sheets give H265 vs H264
// on the outline drawing. W × H × D is the envelope, not a drilling template.
// Key, kW, In, frame X, frame standard, QF example, external bypass KM,
// transient losses at 3 In (W), continuous losses of the X at In (W).
const starts=[
 ['D11',11,25,0,0,'GM2L22','MC1D25M7',223,33],
 ['D15',15,32,0,0,'GM2L32','MC1D32M7',271,35],
 ['D18',18.5,37,0,0,'SPC100N05022M3DF','MC1D40M7',318,40],
 ['D22',22,45,0,0,'SPC100N05022M3DF','MC1D50M7',395,47],
 ['D30',30,60,0,0,'SPC100N10022M3DF','MC1D65M7',526,53],
 ['D37',37,75,0,0,'SPC100N10022M3DF','MC1D80M7',662,60],
 ['D45',45,90,0,0,'SPC100N10022M3DF','MC1D95M7',803,65],
 ['D55',55,110,1,0,'SPC160N15022M3DF','MC1G120M5',1037,75],
 ['D75',75,152,1,1,'SPC250N22022M3DF','MC1G160M5',1272,85],
 ['D90',90,176,2,1,'SPC250N22022M3DF','MC1G185M5',1410,95],
 ['C11',110,210,2,1,'SPC250N22022M3DF','MC1G225M5',1574,108],
 ['C13',132,253,2,1,'SPC400N32013M3DF','MC1G265KUE',2229,120],
 ['C16',160,300,2,1,'SPC400N32013M3DF','MC1G330KUE',2698,135],
 ['C20',200,380,3,2,'SPC630N50013M3DF','MC1G400KUE',3482,150],
 ['C25',250,480,3,2,'SPC630N50013M3DF','MC1G500KUE',4554,185],
 ['C32',320,600,3,2,'SPA16N083FHNN54ERU','MC1G630KUE',5848,220],
 ['C40',400,750,4,3,'SPA16N083FHNN54ERU',null,7446,240],
 ['C45',450,892,4,3,'SPA16N103FHNN54ERU',null,8066,260],
 ['C50',500,930,4,3,'SPA16N103FHNN54ERU',null,8472,290],
 ['C60',600,1100,4,3,'SPA16N123FHNN54ERU',null,10398,330]
];
const dimsX=[[150,265,170],[200,384,226],[255,579,230],[300,684,235],[520,810,240]];
const dimsExt=[[160,265,164],[280,549,255],[310,594,255],[416,740,275]];
const starterSeries=x=>Object.freeze(starts.map(([key,kw,a,i,j,recommendedQf,bypass,startW,runW])=>
 product('STS22'+key+'N4'+(x?'X':''),a,kw,x?dimsX[i]:dimsExt[j],
  'Устройство плавного пуска SystemeStart '+(x?'22X':'22')+', 400 В, '+decimal(kw)+' кВт, '+a+' А, '+(x?'встроенный':'внешний')+' байпас',
  {kind:'starter',block:x?'STS22 11..45N4X':null,integralBypass:x,bypassRef:x?null:bypass,recommendedQf,
   startW,runW:x?runW:30.5,cooling:x&&i>=2?'принудительное':'естественное'})));
export const motorStarters=starterSeries(true);
// Non-X requires a distinct bypass contactor. It cannot replace an X in this
// series circuit. Reference-only records never resolve to a billable product.
export const motorExternalStarters=starterSeries(false);
const productsByRef=new Map([...motorContactors,...motorStarters].map(p=>[p.ref,p]));
export const motorByRef=ref=>productsByRef.get(ref);
export function motorProduct(d,kind){
 const m=d?.motorChain;
 const ref=kind==='contactor'?m?.contactor?.ref:kind==='starter'&&m?.starter?m.softStarter?.ref:null;
 const found=motorByRef(ref);
 return found&&found.kind===kind?found:undefined;
}

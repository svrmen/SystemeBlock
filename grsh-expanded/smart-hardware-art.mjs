// Miniature faceplates for the communication diagram and its SVG/DWG views.
// These are original identifying symbols, NOT to-scale parts, contact diagrams,
// drill templates, BOM items or network endpoints. The caller owns all labels.
// Visual references: the project's SR2/IFM and S250/HMI examples; product families:
// https://systeme.ru/product/SM252MESC   https://systeme.ru/product/ZR2PP11P7
// https://systeme.ru/product/ZR1PB00BD  (SR1: no screen)
// https://systeme.ru/products/kachestvo-elektroenergii/systemegate-100
// https://systeme.ru/products/promishlennaya-avtomatizatsiya/systemehmi-sgu
// Socket counts below are only for these exact product cards:
// https://systeme.ru/product/NSETU105T05X00B
// https://systeme.ru/product/NSETU108T08X00B
// https://systeme.ru/product/NSETU116T16X00B
const switchPorts=new Map([['NSETU105T05X00B',5],['NSETU108T08X00B',8],['NSETU116T16X00B',16]]);
const ink='SMART_FRAME',shell='SMART_DEVICE_FILL',shade='SMART_HEADER_FILL';
const clean=x=>String(x??'').trim().toUpperCase();
function family(kind,o){
 const k=clean(kind),frame=clean(o.frame);
 if(k==='DEVICE'){
  if(/^ACB/.test(frame))return 'acb';
  if(/^CCB/.test(frame))return 'ccb';
  if(/^SD/.test(frame))return 'sd';
  if(/^S9/.test(frame))return 'mcb';
  return 'device';
 }
 const code=[o.ref,o.candidateRef,o.label,o.type].map(clean).join(' ');
 if(['EXTRA','AVR','PLC','CONTROLLER'].includes(k)){
  if(/(?:\bSR\s?2\b|ZR2)/.test(code))return 'sr2';
  if(/(?:\bSR\s?1\b|ZR1)/.test(code))return 'sr1';
  if(/(?:\bS\s?250\b|SM252M)/.test(code))return 's250';
  if(/(?:АВР|\bAVR\b|БМРЗ|\bB(?:107|159)\b)/.test(code))return 'avr';
  if(/SYSTEMESWITCH|NSETU/.test(code))return 'switch';
  if(/HMISGU|SYSTEMEHMI/.test(code))return 'hmi';
  if(/GATE\s?100\b|\bGW010[12]\b/.test(code))return 'gate100';
  if(/IO\s?200\b/.test(code))return 'io';
  if(k==='EXTRA')return '';
 }
 switch(k){
  case 'PLC':case 'S250':case 'CONTROLLER':return 's250';
  case 'SWITCH':case 'SYSTEMESWITCH':return 'switch';
  case 'GATEWAY':case 'GATE100':case 'GW101':case 'GW102':return 'gate100';
  case 'B107':case 'B159':case 'AVR':return 'avr';
  case 'SR1':case 'SR2':case 'HMI':case 'SCADA':case 'IO':case 'ACB':case 'CCB':
  case 'KM':case 'SD':case 'MCB':case 'IFM':return k.toLowerCase();
  default:return '';
 }
}
// Fitted coordinates are independent of project millimetres. Every primitive
// has a neutral, existing CAD layer; disabling a signal never erases a detail.
export function drawHardware(g,kind,box,opts={}){
 const {x,y,w,h}=box??{},o=opts??{},id=o.id??null;
 if(![x,y,w,h].every(Number.isFinite)||![x+w,y+h].every(Number.isFinite)||w<12||h<12||
   !['rect','line','circle'].every(key=>typeof g?.[key]==='function'))return false;
 const k=family(kind,o);if(!k)return false;
 const ports=switchPorts.get(clean(o.ref||o.candidateRef));
 const pad=Math.min(1.5,Math.min(w,h)*.06);
 function fit(width,height){
  const u=Math.min((w-2*pad)/width,(h-2*pad)/height);
  const x0=x+(w-width*u)/2,y0=y+(h-height*u)/2;
  const X=a=>x0+a*u,Y=b=>y0+b*u;
  const rect=(a,b,c,d,layer=ink)=>g.rect(X(a),Y(b),c*u,d*u,layer,id);
  const line=(a,b,c,d,layer=ink)=>g.line(X(a),Y(b),X(c),Y(d),layer,id);
  const dot=(a,b,r)=>g.circle(X(a),Y(b),r*u,ink,id);
  const body=()=>rect(0,0,width,height,shell);
  return {rect,line,dot,body,u};
 }
 switch(k){
  case 's250':{
   // Ribbed CPU and lower service cover. The three front windows on
   // SM252MESC are unlike interfaces (Ethernet, Ethernet/EtherCAT and CAN);
   // no symbol is ever used to infer routable Ethernet ports.
   const {rect:r,line:l,u}=fit(33,50);
   r(0,0,21,44,shade);r(12,5,21,45,shell);
   l(0,0,12,5);l(21,0,33,5);l(0,44,12,50);l(12,34,33,34);
   if(clean(o.ref||o.candidateRef)==='SM252MESC'){
    for(const y of [10,17,24])r(22,y,8,5.5,shade);
    l(22,31.5,30,31.5);
   }else r(22,10,8,19,shade);
   l(15,12,19,12);l(15,16,19,16);l(15,20,19,20);l(17,25,17,29);
   if(u>=1){for(const x of [6,11,16])l(x,1,x+6,4);l(5,36,5,40);}
   break;
  }
  case 'sr1':case 'sr2':{
   // Screen + navigation wheel of the illustrated relay variant. No I/O count.
   const {rect:r,line:l,dot:c,u}=fit(56,36);
   r(3,0,50,36,shade);r(0,3,56,30,shell);
   l(0,9,56,9);l(0,27,56,27);
   if(k==='sr2'&&o.hasDisplay!==false&&!/БЕЗ\s+ДИСПЛЕЯ/i.test(o.label||'')){
    r(4,13,16,10,shade);c(32,14.5,4);
    if(u>=.65){
     c(32,14.5,1.3);
     for(const x of [28,32,36])c(x,21,1);
     if(u>=1.05)for(const x of [30,34])c(x,24.5,1);
    }
   }else{l(5,12,23,12);l(5,18,18,18);for(const y of [12,18,24])c(33,y,1.6);}
   l(41,9,41,27);l(45,13,52,13);c(49,22,2);
   break;
  }
  case 'switch':{
   const W=ports===16?30:ports===5?16:24;
   const {rect:r,line:l,body,u}=fit(W,48);body();
   l(4,5,W-4,5);
   // An unidentified switch never gets a fictitious bank of sockets. In tiny
   // icons directional arrows also avoid a dark blob of 16 subpixel outlets.
   if(ports&&u>=(ports===16 ? .84 : ports===8 ? .64 : .52)){
    // 5 = a group of four plus one; 8 = the same five plus three on
    // the right; 16 = two vertical banks of eight. No port numbering.
    if(ports===16){
     for(const x of [4,16])for(let i=0;i<8;i++)r(x,8+i*4.8,10,2.95,shade);
    }else{
     for(const y of [8,15,22,29,39])r(4,y,7,5.5,shade);
     if(ports===8)for(const y of [8,23,39])r(14,y,7,5.5,shade);
    }
   }else{
    for(const [x,y,d] of [[W-5,19,1],[5,33,-1]]){
     l(W-x,y,x,y);l(x-5*d,y-5,x,y);l(x-5*d,y+5,x,y);
    }
    l(4,43,W-4,43);
   }
   break;
  }
  case 'gate100':{
   // The front shows two pairs of LEDs and the label, not a row of
   // Ethernet sockets. The terminal tabs above/below are not a pinout.
   const {rect:r,line:l,dot:c,u}=fit(22,50);
   r(12,0,10,50,shade);r(0,4,22,42,shell);r(0,15,22,20,shade);
   l(4,19,18,19);
   for(const x of [5,10])for(const y of [24,29])c(x,y,1.3);
   if(u>=.85){r(14,23,5,5,shell);l(14,32,18,32);}
   break;
  }
  case 'scada':case 'hmi':{
   const screen=k==='scada';
   const {rect:r,line:l}=fit(48,screen?42:32);
   r(0,0,48,32,shade);r(4,4,40,24,shell);
   if(screen){
    // Desk display with a trend, not another operator touch screen.
    l(9,22,17,14);l(17,14,24,19);l(24,19,36,9);l(24,32,24,41);l(13,41,35,41);
   }else{
    l(10,10,37,10);
    for(const [x,y] of [[11,19],[20,14],[29,17]])r(x,y,5,24-y,shade);
   }
   break;
  }
  case 'io':{
   const {rect:r,line:l,body}=fit(42,36);body();
   r(4,5,11,10,shade);l(4,22,15,22);l(4,28,15,28);
   for(const x of [20,27,34]){l(x,0,x,36);l(x+3,8,x+3,25);}
   break;
  }
  case 'avr':{
   // Generic transfer controller: panel, two source indicators and selector.
   const {rect:r,line:l,dot:c,body}=fit(40,34);body();
   r(5,5,30,11,shade);c(9,25,3);c(31,25,3);c(20,25,5);l(20,25,23,22);
   break;
  }
  case 'acb':{
   const {rect:r,line:l,dot:c,body,u}=fit(46,39);body();
   l(0,6,46,6);r(4,10,13,24,shade);r(21,10,20,8,shade);
   c(25,26,3.3);c(36,26,3.3);l(22,34,40,34);
   if(u>=.75){r(7,14,7,6,shell);l(7,25,14,25);l(7,29,14,29);}
   break;
  }
  case 'ifm':{
   const {rect:r,line:l,dot:c}=fit(22,46);
   r(0,0,15,41,shade);r(6,5,16,41,shell);
   l(0,0,6,5);l(15,0,22,5);l(0,41,6,46);r(9,10,10,8,shade);c(14,24,2);
   l(6,31,22,31);l(14,31,14,46);
   break;
  }
  case 'km':{
   const {rect:r,line:l,body}=fit(31,38);body();
   l(0,7,31,7);l(0,31,31,31);r(6,12,19,14,shade);r(12,15,7,8,shell);
   break;
  }
  case 'sd':{
   const {line:l,dot:c,body}=fit(34,37);body();
   l(0,7,34,7);c(17,22,10);l(12,27,22,17);l(21,17,25,21);
   break;
  }
  case 'mcb':case 'ccb':case 'device':{
   const width=k==='mcb'?22:32;
   const {rect:r,line:l,body}=fit(width,44);body();
   l(0,8,width,8);l(0,34,width,34);
   r(width/2-5,13,10,16,shade);r(width/2-8,17,16,6,shell);
   if(k==='ccb')r(4,36,24,5,shade);
   break;
  }
 }
 return true;
}

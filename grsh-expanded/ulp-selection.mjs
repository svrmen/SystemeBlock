// Candidate lengths are based on CAD positions, not on the graphical routing overlay.
const stock=[{m:.35,ref:'SPC-CCBCORD-0.35'},{m:1.3,ref:'SPC-CCBCORD-1.3'},{m:3,ref:'SPC-CCBCORD-3'}];
export function selectUlpCord(apparatus,ifm){
 const linked=[apparatus?.x,apparatus?.y,ifm?.x,ifm?.y].every(Number.isFinite);
 if(!linked)return {code:null,blocked:'Не размещён аппарат или IFM: длина ULP не определена'};
 const projectedM=(Math.abs(apparatus.x-ifm.x)+Math.abs(apparatus.y-ifm.y))/1000;
 const required=Math.ceil((projectedM*1.2+.25)*100-1e-8)/100;
 const item=stock.find(x=>x.m+1e-7>=required);
 if(!item)return {code:null,required,blocked:'Трасса ULP требует '+required.toFixed(2)+' м, каталог до 3 м: переместите IFM'};
 return {code:item.ref,length:item.m,projectedM,required,orderConfirmed:false,
  source:'Длина по компоновке с запасом: '+required.toFixed(2)+' м'};
}

// Candidate lengths are based on CAD positions, not on the graphical routing overlay.
const stock=[{m:.35,ref:'SPC-CCBCORD-0.35'},{m:1.3,ref:'SPC-CCBCORD-1.3'},{m:3,ref:'SPC-CCBCORD-3'}];
export function selectUlpCord(apparatus,ifm,measuredM){
 const linked=apparatus&&ifm;
 const projectedM=linked?(Math.abs(apparatus.x-ifm.x)+Math.abs(apparatus.y-ifm.y))/1000:null;
 const entered=typeof measuredM==='number'&&Number.isFinite(measuredM)&&measuredM>0;
 if(entered&&projectedM!==null&&measuredM+.02<projectedM)return {code:null,blocked:'Введённая длина трассы ULP короче проекции между аппаратами'};
 if(!entered&&projectedM===null)return {code:null,blocked:'Не размещён аппарат или IFM: длина ULP не определена'};
 const required=entered?measuredM:Math.ceil((projectedM*1.2+.25)*100)/100;
 const item=stock.find(x=>x.m+1e-7>=required);
 if(!item)return {code:null,required,blocked:'Трасса ULP требует '+required.toFixed(2)+' м, каталог до 3 м: переместите IFM'};
 return {code:item.ref,length:item.m,projectedM,required,orderConfirmed:entered,
  source:entered?'Длина трассы задана проектировщиком: '+required.toFixed(2)+' м':
   'Кандидат: проекция × 1,20 + 0,25 м = '+required.toFixed(2)+' м; подтвердить монтажную трассу и глубину'};
}

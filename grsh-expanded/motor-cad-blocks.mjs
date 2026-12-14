// The public view uses independently drawn size-class silhouettes.
// Coordinates are not drill patterns. Only named, catalogue-resolved items
// may acquire native model metadata; free envelopes are never assigned a SKU.
import {motorContactors,motorStarters} from './motor-chain.mjs';

const frames=[
 ['MC1G 120-225',120,182.74782,0,.5],
 ['MC1G 265-400',154,210,0,.5],
 ['MC1G 500-630',169,215.5,0,.5],
 ['STS22 11..45N4X',150,264,.5,1],
];

export function motorCad(a){
 const starter=a?.kind==='starter';
 const item=(starter?motorStarters:motorContactors).find(t=>t.ref===a?.ref);
 if(!item||item.drawEnvelope||['w','h','d'].some(k=>a[k]!==item[k]))return null;
 const index=starter?3:item.a<=225?0:item.a<=400?1:2;
 const [name,w,h,ox,oy]=frames[index];
 const attrs={DESIG:String(a.label||'').trim()};
 if(starter)Object.assign(attrs,{MODEL:'STS22',TYPE:item.ref.slice(5),POWER:String(item.kw).replace('.',',')+' кВт',THICKNESS:'D='+a.d+' мм'});
 if(item.block&&item.block!==name)throw Error('Несоответствие блока '+item.ref);
 return {name,index,ref:item.ref,sx:a.w/w,sy:a.h/h,ox:a.w*ox,oy:a.h*oy,attrs};
}

// The drawing object also carries a single host insertion per silhouette,
// independent of the number of strokes used to display the preview.
export function markMotorCad(g,a,first,X,Y){
 const cad=motorCad(a);
 if(!cad||!g.shapes[first])return;
 Object.assign(g.shapes[first],{block:cad.name,ref:a.ref,motorCad:{...cad,x:X+cad.ox,y:Y+cad.oy}});
 for(let i=first;i<g.shapes.length;i++)g.shapes[i].motorCadPart=true;
}

// R11: physical separate thermomonitoring enclosure, directly from cabinetPlan.
// No inferred components, dimensions, references or mounting positions. Paper mm, X right/Y down.
import {A03_B0,a03Asset} from './cabinet-a03.mjs';
import {thermalText} from './thermal-text.mjs';
const a=v=>Array.isArray(v)?v:[],s=v=>String(v??''),q=v=>Math.round(v*1000)/1000;
const C={ink:'#31434C',gray:'#71848D',shell:'#C3CFD3',plate:'#E5ECEE',white:'#FFFFFF',green:'#167555',blue:'#3C657F',dark:'#425862',amber:'#A27A43'};
export function buildThermalCabinetView(plan={},options={}){
 const cabinets=plan?.enabled?a(plan.cabinets).filter(c=>c&&[c.width,c.height,c.depth].every(v=>Number.isFinite(v)&&v>0)):[];
 if(!cabinets.length)return {enabled:false,width:0,height:0,entities:[],parts:[],cabinetBounds:[],scale:10};
 const mode=options.mode==='closed'?'closed':options.mode==='inside'?'inside':'both',compact=options.compact===true,scale=10;
 const entities=[],parts=[],cabinetBounds=[];const m=compact?5:12,gap=compact?7:13;
 function emit(shape,layer,color,lw=.12,extra={}){entities.push({...shape,layer,color,stroke:shape.type==='text'?undefined:color,lineWidth:lw,fill:null,...extra})}
 function rect(x,y,w,h,layer,color,lw=.12,fill=null,extra={}){if(!(w>0&&h>0))return;emit({type:'rect',x:q(x),y:q(y),w:q(w),h:q(h),width:q(w),height:q(h)},layer,color,lw,{fill,...extra})}
 function line(x1,y1,x2,y2,layer,color,lw=.12,extra={}){if(Math.hypot(x1-x2,y1-y2)<.0005)return;emit({type:'line',x1:q(x1),y1:q(y1),x2:q(x2),y2:q(y2)},layer,color,lw,extra)}
 function circle(x,y,r,layer,color,lw=.12,fill=null,extra={}){if(r>0)emit({type:'circle',x:q(x),y:q(y),cx:q(x),cy:q(y),r:q(r)},layer,color,lw,{fill,...extra})}
 function text(x,y,value,h=2.1,color=C.ink,align='left',layer='THERMO_CABINET_TEXT',extra={}){const t=thermalText(value).slice(0,200);if(!t||h<=0)return;emit({type:'text',x:q(x),y:q(y),text:t,textHeight:h,fontSize:h,align,anchor:align==='center'?'middle':align==='right'?'end':'start',rotation:0,font:'GOST_A'},layer,color,.10,extra)}
 function dim(x,y,w,h,c){const id=c.id;line(x,y-3,x+w,y-3,'THERMO_CABINET_DIM',C.gray,.10);line(x,y-4,x,y-1,'THERMO_CABINET_DIM',C.gray,.10);line(x+w,y-4,x+w,y-1,'THERMO_CABINET_DIM',C.gray,.10);text(x+w/2,y-3.8,c.width,1.8,C.gray,'center','THERMO_CABINET_DIM',{role:'thermal-cabinet-dimension',cabinetId:id});
 line(x-3,y,x-3,y+h,'THERMO_CABINET_DIM',C.gray,.10);line(x-4,y,x-1,y,'THERMO_CABINET_DIM',C.gray,.10);line(x-4,y+h,x-1,y+h,'THERMO_CABINET_DIM',C.gray,.10);text(x-3.8,y+h/2,c.height,1.8,C.gray,'center','THERMO_CABINET_DIM',{role:'thermal-cabinet-dimension',cabinetId:id,rotation:-90})}
 const modes=mode==='both'?['closed','inside']:[mode],top=compact?14:22,maxH=Math.max(...cabinets.map(c=>c.height/scale));let x=m;
 for(const c of cabinets)for(const view of modes){
  const w=c.width/scale,h=c.height/scale,y=top,meta={role:'thermal-cabinet-envelope',cabinetId:c.id,cabinetView:view,ref:c.ref,planned:true};
  const asset=c.ref===A03_B0?(view==='closed'?'DOOR':'PLATE'):null;
  cabinetBounds.push({...meta,x,y,w,h,width:c.width,height:c.height,depth:c.depth});
  if(asset){
   entities.push({type:'a03-view',asset,x,y,w,h,width:w,height:h,layer:'THERMO_CABINET_A03',lineWidth:.12,...meta});
   // Keep the addressable installation list; the original CAD view already includes its graphics.
   for(const p of a(c.parts).filter(p=>p.mount===(view==='closed'?'door':'plate')))parts.push({role:'thermal-cabinet-part',cabinetId:c.id,cabinetView:view,partId:p.id,ref:p.ref,partKind:p.kind,mount:p.mount,x:q(x+p.x/scale),y:q(y+p.y/scale),w:q((p.w??p.width)/scale),h:q((p.h??p.height)/scale),source:p});
   dim(x,y,w,h,c);
  }else text(x+w/2,y+h/2,'Исполнение не подобрано',1.9,C.amber,'center','THERMO_CABINET_TEXT',{role:'thermal-cabinet-unresolved',cabinetId:c.id});
  text(x+w/2,y-8.3,thermalText(c.id||'ШТМ')+' - '+(view==='closed'?'дверь':'монтажная плата'),compact?1.8:2.5,C.ink,'center','THERMO_CABINET_TEXT',{role:'thermal-cabinet-view-title',cabinetId:c.id,cabinetView:view,textWidthFactor:.88});
  if(c.ref)text(x+w/2,y+h+4.4,c.ref,compact?1.65:2.1,C.green,'center','THERMO_CABINET_TEXT',{role:'thermal-cabinet-reference',cabinetId:c.id,textWidthFactor:.86});
  x+=w+gap;
 }
 const viewsW=x-gap+m,legendY=top+maxH+12;
 let height=legendY+5,width=viewsW;
 if(!compact){
  // Group identical parts for the explanatory list only. Actual source XY of every terminal
  // remains drawn, and the complete kit is one order position, not a second equipment BOM.
  const aggregate=new Map();
  for(const c of cabinets)for(const p of [...a(c.parts),...a(c.unlocatedIncludedParts)]){
   const key=s(c.id)+'|'+s(p.ref||p.name||p.kind),old=aggregate.get(key);
   if(old){old.qty+=Number(p.qty)||1;old.ids.push(p.id)}else aggregate.set(key,{c,p,qty:Number(p.qty)||1,ids:[p.id]});
  }
  const unique=[...aggregate.values()],columns=unique.length>14?3:2,pWidth=68,lines=Math.ceil(unique.length/columns);
  text(m,legendY,plan.reference?plan.reference+' - '+cabinets.length+' компл. Состав учтён в комплекте.':'Шкаф ТМ - исполнение уточнить. Состав предварительный.',2.65,C.ink,'left','THERMO_CABINET_TEXT',{role:'thermal-cabinet-title'});
  for(let i=0;i<unique.length;i++){const {c,p,qty,ids}=unique[i],col=Math.floor(i/Math.max(1,lines)),row=i%Math.max(1,lines),xx=m+col*pWidth,yy=legendY+5+row*4.1;text(xx,yy,(qty>1?qty+'x ':'')+s(p.ref||p.name||p.kind),2.0,C.ink,'left','THERMO_CABINET_TEXT',{role:'thermal-cabinet-part-reference',cabinetId:c.id,partId:p.id,partIds:ids,quantity:qty,ref:p.ref,textWidthFactor:.86})}
  height=Math.max(height,legendY+8+lines*4.1);width=Math.max(width,2*m+columns*pWidth);

 }
 if(!compact&&mode==='both'&&cabinets.length===1&&cabinets[0].ref===A03_B0&&options.sourceGeneral){
  const source=a03Asset('GENERAL'),inset=4,foot=8,scale=1;
  const e={type:'a03-view',asset:'GENERAL',x:inset,y:inset,w:source.w,h:source.h,width:source.w,height:source.h,layer:'THERMO_CABINET_A03',role:'thermal-cabinet-general',cabinetId:cabinets[0].id,ref:A03_B0,lineWidth:.12};
  const legend=entities.filter(z=>['thermal-cabinet-title','thermal-cabinet-part-reference'].includes(z.role));
  // Source A03 is a full 420x297 field. Its original label table is already
  // upper-right; the lower-right area x>=150, y>=210..272 is empty (native DXF).
  // Put the kit summary inside that deliberate empty region, not below the page.
  const top=legend.length?Math.min(...legend.map(z=>z.y)):0;
  const texts=legend.map(z=>translateCabinetEntity(z,inset+150-m,inset+218-top));
  const inside=texts.every(z=>z.y<=inset+264&&z.x+Math.max(1,z.text.length)*z.fontSize*.72<=inset+410);
  const placed=inside?texts:legend.map(z=>translateCabinetEntity(z,0,source.h+inset+foot-top));
  return {enabled:true,width:e.w+2*inset,height:Math.max(e.h+2*inset,...placed.map(z=>z.y+(inside?0:foot))),entities:[e,...placed],parts,cabinetBounds:[],scale,mode,compact,plan,a03CompactPage:inside};
 }
 return {enabled:true,width:q(width),height:q(height),entities,parts,cabinetBounds,scale,mode,compact,plan};
}
export function translateCabinetEntity(source,dx,dy){const e={...source};for(const k of ['x','x1','x2','cx'])if(Number.isFinite(e[k]))e[k]=q(e[k]+dx);for(const k of ['y','y1','y2','cy'])if(Number.isFinite(e[k]))e[k]=q(e[k]+dy);if(Array.isArray(e.points))e.points=e.points.map(([x,y])=>[q(x+dx),q(y+dy)]);return e}

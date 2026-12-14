import {assembledIncomerBays,horizontalIntegratedIncomer,mixedAcb1BusWidth,sharedIncomerLayout,singleIncomerLayout} from './layout-rules.mjs';

export const compartmentChoices={busLeft:[0,200,400],busRight:[0,200,400],cableLeft:[0,400],cable:[0,400]};

export const mainFrameX=c=>c.x+(c.cableLeft??0)+c.busLeft;
export const columnWidth=c=>(c.cableLeft??0)+c.busLeft+c.width+c.busRight+c.cable;
export const frameParts=c=>[[c.cableLeft??0,'cable'],[c.busLeft,'bus'],[c.width,'main'],[c.busRight,'bus'],[c.cable,'cable']];
export const busStripZ=(phase,strip=0)=>190+phase*100+strip*10;
const busField=side=>side==='left'?'busLeft':'busRight';

export function busCompartmentX(c,side){
 const width=c[busField(side)];
 return width>0 ? (side==='left'?mainFrameX(c)-width/2:mainFrameX(c)+c.width+width/2) : null;
}

export function riserPosition(p,riser){
 const host=riser&&p.columns.find(c=>c.id===riser.columnId);
 return host?busCompartmentX(host,riser.side):null;
}

export function reserveBus(c,side,width){
 const field=busField(side);
 if(c.sharedIncomers&&c[field]<width)return null;
 if(c.mixedAcb1&&c.distributionSide==='right'&&side==='right'&&width>mixedAcb1BusWidth)return null;
 const limit=c.compartments?.[field];
 if (limit!==undefined&&limit<width) return null;
 c[field]=Math.max(c[field],width);
 return {columnId:c.id,side};
}

export function cableCompartmentX(c){
 if (c.cable) return columnWidth(c)+c.x-c.cable/2+20;
 return c.cableLeft ? c.x+c.cableLeft/2 : null;
}

export function prepareCompartments(p,distributionColumns,mixedColumns,directMotorColumns=new Set()){
 const problems=[];
 for(const c of p.columns){
  const manual=c.compartments??{};
  const distribution=distributionColumns.has(c.id);
  const mixedSide=mixedColumns.get(c.id);
  const rightBay=mixedSide==='right'||!mixedSide&&c.feederBayProfile==='mixed';
  // A direct starter is connected from HBB. Ignore stale auto-generated bay
  // profiles from a previous drag, never the user's explicit compartments.
  const distributionBays=!directMotorColumns.has(c.id)&&(mixedSide||rightBay||c.feederBayProfile==='distribution'||
   distribution&&(c.devices.length>0||c.feederBayProfile!=='bare'));
  c.busLeft=manual.busLeft??(distributionBays&&!rightBay?200:0);
  c.busRight=manual.busRight??(rightBay?mixedAcb1BusWidth:0);
  c.cableLeft=manual.cableLeft??0;
  c.cable=manual.cable??(distributionBays&&p.settings.service==='front'&&!c.cableLeft?400:0);
  delete c.riser;
  delete c.transferRiser;
  delete c.extraRiser;
  delete c.distributionSide;
  const fixed=c.sharedIncomers?sharedIncomerLayout:horizontalIntegratedIncomer(p,c)?singleIncomerLayout:null;
  if(fixed){
   Object.assign(c,assembledIncomerBays(fixed,p.settings.service));
   continue;
  }
  const horizontalInput=c.role==='incoming'&&p.devices.some(d=>c.devices.includes(d.id)&&
   d.role==='incoming'&&d.frame.startsWith('CCB')&&d.orientation==='horizontal');
  if(horizontalInput&&reserveBus(c,'left',200))c.distributionSide='left';
  if(mixedSide==='left'){
   c.distributionSide='left';
  }else if(mixedSide==='right'){
   if(manual.busRight!==undefined&&manual.busRight!==mixedAcb1BusWidth)
    problems.push(`${c.id} · Для ACB1 и CCB задайте шинный отсек 200 мм справа или выберите «Авто».`);
   c.busRight=mixedAcb1BusWidth;
   c.distributionSide='right';
  }else if(distribution&&distributionBays){
   const slot=c.busLeft&&!rightBay?reserveBus(c,'left',200):reserveBus(c,'right',200)??reserveBus(c,'left',200);
   if(slot)c.distributionSide=slot.side;
   else if(c.devices.length)problems.push(`${c.id} · Для распределительных шин нужен шинный отсек слева или справа.`);
  }
 }
 return problems;
}

// Transitions belong to the gap between the two cells that require different levels.
export function planMainBuses(p,sections,devices,main){
 const plans=[];
 const problems=[];
 const minimum=main?.rows===2?400:200;
 const mainLevel=p.settings.mainPosition;
 const loadLevel=side=>side==='top'?'bottom':'top';
 const levelFor=(column,device)=>column.sharedIncomers||column.distributionSide&&
  (column.role==='feeder'||column.role==='incoming'&&device.orientation==='horizontal')
  ?mainLevel:column.role==='incoming'?loadLevel(device.supply)
  :device.frame.startsWith('ACB')?loadLevel(device.outlet):mainLevel;
 const tie=p.columns.findIndex(c=>c.role==='tie'&&devices.get(c.id));
 const left=tie<0?null:p.columns.slice(0,tie).findLast(c=>c.section===1&&devices.get(c.id));
 const right=tie<0?null:p.columns.slice(tie+1).find(c=>c.section===2&&devices.get(c.id));
 const neighbors=[left,right].map(c=>c?levelFor(c,devices.get(c.id)):null);
 const flipped=Number(neighbors[0]==='bottom')+Number(neighbors[1]==='top')>
  Number(neighbors[0]==='top')+Number(neighbors[1]==='bottom');
 for(const section of sections){
  const nodes=[];
  for(const [index,column] of p.columns.entries()){
   const device=devices.get(column.id);
   if(!device||(column.role!=='tie'&&column.section!==section))continue;
   // The two sections terminate on opposite banks, even when both arrive at the same height.
   const level=column.role==='tie'?((section===1)!==flipped?'top':'bottom'):levelFor(column,device);
   nodes.push({column,device,level,index});
  }
  for(const [index,node] of nodes.entries()){
   if(!index)continue;
   const previous=nodes[index-1],left=previous.column,right=node.column;
   if(previous.level===node.level)continue;
   const preferLeft=left.role==='tie'||(right.role!=='tie'&&left.role==='incoming'&&
    !(right.distributionSide==='left'&&right.busLeft>=minimum&&(p.settings.order==='edges'||section===2)));
   const facing=preferLeft?[[left,'right'],[right,'left']]:[[right,'left'],[left,'right']];
   const available=p.columns.slice(previous.index+1,node.index).flatMap(c=>[[c,'left'],[c,'right']]);
   const candidates=[...facing,...available];
   // Reserve the facing compartment at the tie before trying a neighboring cell.
   if(left.role!=='tie'&&right.role!=='tie')candidates.sort(([a,sa],[b,sb])=>
    Number(b[busField(sb)]>=minimum)-Number(a[busField(sa)]>=minimum));
   let rise;
   for(const [column,side] of candidates){
    if(horizontalIntegratedIncomer(p,column)&&(side==='right'||minimum>singleIncomerLayout.busWidth))continue;
    rise=reserveBus(column,side,minimum);
    if(rise)break;
   }
   if(!rise){
    problems.push(`Секция ${section} · Между рамами ${left.id} и ${right.id} нужен шинный отсек ${minimum} мм.`);
    continue;
   }
   node.rise=rise;
   const owner=right.role==='tie'?right:left.role==='tie'?left:left.role==='incoming'?left:right.role==='incoming'?right:null;
   if(owner&&!owner.riser)owner.riser={...rise,shared:rise.columnId!==owner.id};
  }
  if(nodes.length)plans.push({section,nodes});
 }
 return {plans,problems};
}

// Experimental room arrangement; does not change engineering layout, BOM or DXF.
const width=c=>c.busLeft+c.width+c.busRight+c.cable;
export function opposedPreview(p,g,aisle=1500){
 const sorted=[...p.columns].sort((a,b)=>a.x-b.x),second=sorted.find(c=>c.section===2),tie=p.devices.find(d=>d.role==='tie'),source=sorted.find(c=>c.devices.includes(tie?.id));
 if(!second||!source)throw Error('Для встречной компоновки нужны две секции и секционный аппарат.');
 const cut=second.x;
 if(source.x>=cut||sorted.some(c=>c.x>=cut&&c.section!==2))throw Error('Сначала расположите колонны секции 1 и секционник перед колоннами секции 2.');
 const gap=Number(aisle);
 if(!Number.isFinite(gap)||gap<800||gap>4000)throw Error('Для тестового вида задайте проход от 800 до 4000 мм.');
 const span=Math.max(cut,g.width-cut),offset1=(span-cut)/2,offset2=(span-(g.width-cut))/2;
 const transform=(section,x,y,z)=>section===1?[offset1+x,y,-z]:[offset2+g.width-x,y,gap+z];
 const solids=[],crossings=[];
 for(const b of g.solids){
  if(b.category==='copper'&&b.x-b.w/2<cut&&b.x+b.w/2>cut){crossings.push(b);continue;}
  solids.push({...b,previewSection:b.x<cut?1:2});
 }
 if(!crossings.length)throw Error('Межсекционное шинное соединение не найдено.');
 // Only the outgoing connection from the tie may cross the aisle.
 if(crossings.some(b=>b.section!==2||!['HBB-2','TIE-OUT-'+tie.id].includes(b.id)))throw Error('Эта ручная трассировка пока не поддерживается тестовым видом.');
 const receive=sorted.find(c=>c.section===2&&c.role==='incoming')||second;
 const exitX=source.x+source.busLeft+source.width/2,entryX=receive.x+receive.busLeft+receive.width/2;
 const topY=2125,bridgeY=2800,shaftZ=Math.min(g.depth-150,Math.max(350,g.depth*.65));
 const sourceTop=transform(1,exitX,topY,shaftZ),receiveTop=transform(2,entryX,topY,shaftZ);
 const path=[sourceTop,[sourceTop[0],bridgeY,sourceTop[2]],[sourceTop[0],bridgeY,gap/2],[receiveTop[0],bridgeY,gap/2],[receiveTop[0],bridgeY,receiveTop[2]],receiveTop];
 const leads=crossings.map(b=>{
  const a=transform(1,b.x-b.w/2,b.y,b.z),v=transform(2,b.x+b.w/2,b.y,b.z);
  return {phase:b.phase,path:[a,[sourceTop[0],a[1],a[2]],[sourceTop[0],topY,a[2]],sourceTop,...path.slice(1),[receiveTop[0],topY,v[2]],[v[0],topY,v[2]],v]};
 });
 return {solids,cut,gap,span,offset1,offset2,transform,path,leads,sourceColumn:source.id,receivingColumn:receive.id,
  receivingZone:{section:2,x:entryX,y:2100,z:shaftZ,w:receive.width-80,h:200,dep:220},
  bounds:{width:span,depth:g.depth*2+gap,height:bridgeY+150},
  groups:[{section:1,min:0,max:cut},{section:2,min:cut,max:g.width}]};
}

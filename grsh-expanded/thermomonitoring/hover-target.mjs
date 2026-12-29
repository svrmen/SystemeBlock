// Marker positions are in CSS pixels for both the WebGL and Canvas projections.
export function nearestMarker(targets,x,y){
 let id=null,depth=Infinity,best=8.5**2;
 for(const t of targets){
  const d=(t.x-x)**2+(t.y-y)**2;
  if(d<best||d===best&&t.z<depth){id=t.p.id;depth=t.z;best=d}
 }
 return id;
}
export function hoverText(group,chosen,cabinet){
 if(cabinet)return ['Шкаф ТМ',cabinet.ref].filter(Boolean).join(' · ');
 if(!group)return '';
 const refs=[...new Set(group.members.map(p=>chosen.get(p.id)?.sensorRef).filter(Boolean))];
 if(refs.length)return refs.join(' / ');
 return group.members.some(p=>chosen.has(p.id))?'Датчик не подобран':group.label||'Место установки';
}

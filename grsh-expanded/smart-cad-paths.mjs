// Keep the SVG strokes for browser rendering. Only the producer knows where a
// route starts and stops: identical IDs, shared endpoints and crossings cannot
// be used to reconstruct wires. Register each uninterrupted run independently.
export function cadPath(g,first,points,{pitch=0,closed=false,openEnd=false,role='route'}={}){
 const shapes=g.shapes;
 if(first===shapes.length)return;
 const head=shapes[first],last=shapes.at(-1);
 const vertices=points.map(p=>Array.isArray(p)?[p[0],p[1]]:[p.x,p.y]);
 // A pending discrete connection stops SHORT of the I/O block. Do not snap its
 // last visible stroke to the notional terminal when replacing it in CAD.
 if(openEnd)vertices[vertices.length-1]=[last.x2,last.y2];
 const path=vertices.filter(([x,y],i)=>!i||x!==vertices[i-1][0]||y!==vertices[i-1][1]);
 if(path.length<(closed?3:2)||path.some(p=>!p.every(Number.isFinite)))throw Error('Некорректная геометрия трассы НКУ.');
 for(let i=first;i<shapes.length;i++){
  const s=shapes[i];
  if(s.type!=='line'||s.layer!==head.layer||s.id!==head.id||s.cadStroke)throw Error('Смешаны разные трассы НКУ.');
  s.cadStroke=true;
 }
 head.cadPolyline={points:path,pitch,closed,role};
}

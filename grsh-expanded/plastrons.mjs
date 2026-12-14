// Visual apertures only; manufacturing cutouts require the mounting drawings.
export const COMMON_FACE_DEPTH=170;
export function faceDepth(b){
 if(b.modular)return b.z-b.dep/2;
 if(b.frame.startsWith('ACB'))return b.z-146.6480252917913*(b.frame==='ACB1'&&b.poles===3?1:b.dep/334.6878425990718);
 // CCB250 front cover MS250SL038_G: CAD Y=38.6, centered at 13.225.
 if(b.frame.startsWith('CCB'))return b.z-25.375*(b.frame==='CCB250'&&b.poles===3?1:b.dep/124.85);
 return b.z-b.dep/2-18;
}
export function plastrons(geometry) {
 return geometry.solids.filter(b=>b.category==='door'&&b.part==='main'&&!b.individual).flatMap(door=>{
  const devices=geometry.solids.filter(b=>b.category==='device'&&b.x>door.x-door.w/2&&b.x<door.x+door.w/2&&b.y>door.y-door.h/2&&b.y<door.y+door.h/2).sort((a,b)=>a.y-b.y||a.x-b.x);
  const holes=[];
  for(const b of devices){
   const acb=b.frame.startsWith('ACB'),horizontal=!acb&&b.orientation==='horizontal',w=b.w*(acb?.66:horizontal?.72:1),h=b.h*(acb?.64:horizontal?1:.72),x=b.x-door.x,y=b.y-door.y;
   const previous=holes.at(-1);
   if(!acb&&previous&&!previous.acb&&Math.abs(previous.y-y)<.01&&Math.abs(previous.h-h)<.01&&Math.abs(previous.x+previous.w/2-(x-w/2))<.1){const left=previous.x-previous.w/2,right=x+w/2;previous.x=(left+right)/2;previous.w=right-left;previous.ids.push(b.id)}
   else holes.push({ids:[b.id],x,y,w,h,acb});
  }
  if(!devices.length)return [{...door,category:'plastron',z:COMMON_FACE_DEPTH+8,dep:3,holes}];
  const rows=[...new Set(devices.map(b=>b.y))].sort((a,b)=>a-b);
  return rows.map((y,i)=>{
   const bottom=i?(rows[i-1]+y)/2:door.y-door.h/2,top=i+1<rows.length?(y+rows[i+1])/2:door.y+door.h/2;
   const row=devices.filter(b=>b.y===y),motorHeight=row.length===1&&row[0].motorPlateHeight;
   // A plastron follows only this QF row; extending the bezel through the
   // contactor or soft starter below would intersect the deeper devices.
   const center=motorHeight?y:(bottom+top)/2;
   return {...door,category:'plastron',y:center,h:motorHeight||top-bottom,z:Math.min(...row.map(faceDepth))+8,dep:3,
    holes:holes.filter(h=>Math.abs(h.y+door.y-y)<.01).map(h=>({...h,y:h.y+door.y-center}))};
  });
 });
}

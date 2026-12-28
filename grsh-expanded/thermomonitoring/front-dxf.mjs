import {a03Asset} from './cabinet-a03.mjs';
// Native 2D CAD representation of the very same front-sheet vector entities.
// Coordinates are in millimetres on the plotted sheet (1:1); no CAD-side re-layout.
import {buildFrontSheet} from './front-sheet.mjs';
import {buildFacadeView} from './facade-view.mjs';
function num(v){return typeof v==='number'&&Number.isFinite(v)?Math.round(v*1e6)/1e6:0}
function escaped(v){
 const s=String(v??'').replace(/[\r\n\t]/g,' ').replace(/[\x00-\x1f]/g,'');
 let out='';
 for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);out+=c===92?'\\U+005C':c<32||c>126?'\\U+'+c.toString(16).toUpperCase().padStart(4,'0'):s[i]}
 return out;
}
function layerName(v){return String(v??'TM').replace(/[<>/\\":;?*|=,\x00-\x1f]/g,'_').trim().slice(0,200)||'TM'}
function rgb(v){if(typeof v!=='string')return null;const t=v.trim();if(/^#[\da-f]{6}$/i.test(t))return Number.parseInt(t.slice(1),16);if(/^#[\da-f]{3}$/i.test(t))return Number.parseInt(t.slice(1).split('').map(x=>x+x).join(''),16);return ({black:0,white:0xffffff,red:0xff0000,green:0x008000,blue:0x0000ff,orange:0xffa500})[t.toLowerCase()]??null}
function rgbComponents(c){return [(c>>16)&255,(c>>8)&255,c&255]}
function aci(c){if(c==null)return 7;let [r,g,b]=rgbComponents(c);if(Math.max(r,g,b)<65||Math.min(r,g,b)>220)return 7;const p=[[1,255,0,0],[2,255,255,0],[3,0,255,0],[4,0,255,255],[5,0,0,255],[6,255,0,255],[8,128,128,128],[9,192,192,192],[30,255,127,0]];return p.sort((a,b0)=>((a[1]-r)**2+(a[2]-g)**2+(a[3]-b)**2)-((b0[1]-r)**2+(b0[2]-g)**2+(b0[3]-b)**2))[0][0]}
const lineWeights=[0,5,9,13,15,18,20,25,30,35,40,50,53,60,70,80,90,100,106,120,140,158,200,211];
function lw(v){if(!(v>0))return -1;const a=v*100;return lineWeights.reduce((m,x)=>Math.abs(x-a)<Math.abs(m-a)?x:m,0)}
const dashPattern=e=>Array.isArray(e?.dash)?e.dash.map(v=>num(Math.abs(v))).filter(v=>v>0):[];
const dashKey=a=>a.length?'TM_DASH_'+a.map(v=>String(v).replace('.','_')).join('_'):'Continuous';
// The supplied drawing uses geometric widths for power paths and black enclosure boundaries. Plot lineweight
// alone vanishes in CAD model space when LWDISPLAY is disabled and does not scale
// with zoom. The constant width of an editable native polyline is in sheet mm.
const geometricWidth=e=>(e.layer==='BARS'||e.layer==='ENCLOSURE')&&!dashPattern(e).length&&Number(e.lineWidth)>0 ? num(e.lineWidth) : 0;
const dimensions=e=>[num(e.w??e.width),num(e.h??e.height)];
const point = p=>Array.isArray(p)?[num(p[0]),num(p[1])]:[num(p?.x),num(p?.y)];
export function entitiesToDxf(sheet){
 if(!sheet||!Array.isArray(sheet.entities)||!(sheet.width>0)||!(sheet.height>0))throw Error('Некорректный лист внешнего вида.');
 const W=num(sheet.width),H=num(sheet.height),src=[{type:'rect',x:0,y:0,w:sheet.width,h:sheet.height,color:'none',stroke:'none',fill:'#FFFFFF',layer:'SHEET_BACKGROUND'},...sheet.entities],lines=[];
 let counter=16;
 function h(){return (++counter).toString(16).toUpperCase()}
 function add(...v){if(v.length%2)throw Error('DXF pair count');for(let i=0;i<v.length;i+=2){lines.push(String(v[i]));lines.push(typeof v[i+1]==='number'?String(num(v[i+1])):String(v[i+1]??''))}}
 const section=s=>add(0,'SECTION',2,s);const end=()=>add(0,'ENDSEC');
 const tbl=(name,handle,len)=>add(0,'TABLE',2,name,5,handle,330,'0',100,'AcDbSymbolTable',70,len);
 const te=()=>add(0,'ENDTAB');
 const lr=new Map([['0',0]]);
 const dashes=new Map([['Continuous',[]]]);
 for(const e of src){if(!e)continue;const k=layerName(e.layer),c=rgb(e.color??e.stroke);if(!lr.has(k))lr.set(k,c);const d=dashPattern(e),dk=dashKey(d);if(!dashes.has(dk))dashes.set(dk,d)}
 const handles={lt:h(),layer:h(),style:h(),appid:h(),blockRec:h(),model:h(),paper:h(),view:h(),rootDict:h(),plotDict:h(),plotNormal:h(),views:h(),ucs:h(),dimstyle:h(),fontStandard:h()};
 const sourceBlocks=new Map([...new Set(src.filter(e=>e.type==='a03-view').map(e=>e.asset))].map(id=>{
  const v=a03Asset(id);if(!v||!Array.isArray(v.paths)||!v.paths.length)throw Error('Не загружена векторная геометрия шкафа A03.');
  return [id,{name:'NKU_TM_A03_'+id,record:h(),view:v}];
 }));
 const xy=(x,y)=>([10,num(x),20,num(H-num(y))]);
 const xyz=(x,y,code=10)=>[code,num(x),code+10,num(H-num(y)),code+20,0];
 function colors(c,isFill=false,explicit){if(c==null)return[62,256];const a=Number.isInteger(explicit)&&explicit>=1&&explicit<=255?explicit:aci(c);return[62,a,420,c]}
 function head(type,e,c,fill=false){add(0,type,5,h(),330,handles.model,100,'AcDbEntity',8,escaped(layerName(e.layer)),...colors(c,fill,!fill?e.aci:(rgb(e.fill)===rgb(e.color??e.stroke)?e.aci:undefined)));const d=dashPattern(e);if(!fill&&d.length)add(6,dashKey(d));if(!fill&&e.lineWidth>0)add(370,geometricWidth(e)?0:lw(e.lineWidth));}
 function poly(e,p,closed,c){if(p.length<2)return;head('LWPOLYLINE',e,c);add(100,'AcDbPolyline',90,p.length,70,closed?1:0,43,geometricWidth(e));for(const q of p)add(...xy(q[0],q[1]));}
 function hatchHead(e,c){head('HATCH',e,c,true);add(100,'AcDbHatch',10,0,20,0,30,0,210,0,220,0,230,1,2,'SOLID',70,1,71,0,91,1)}
 function hatchEnd(){add(97,0,75,0,76,1,98,1,10,0,20,0)}
 function hatchPoly(e,p,c){if(c==null||p.length<3)return;hatchHead(e,c);add(92,2,72,0,73,1,93,p.length);for(const q of p)add(...xy(q[0],q[1]));hatchEnd()}
 function hatchCircle(e,x,y,r,c){if(c==null||r<=0)return;hatchHead(e,c);add(92,1,93,1,72,2,...xy(x,y),40,r,50,0,51,360,73,1);hatchEnd()}
 section('HEADER');
 add(9,'$ACADVER',1,'AC1024',9,'$DWGCODEPAGE',3,'ANSI_1251',9,'$HANDSEED',5,'FFFFFFFF',9,'$INSUNITS',70,4,9,'$MEASUREMENT',70,1,9,'$LUNITS',70,2,9,'$LUPREC',70,2,9,'$LTSCALE',40,1,9,'$LIMMIN',10,0,20,0,9,'$LIMMAX',10,W,20,H,9,'$EXTMIN',10,0,20,0,30,0,9,'$EXTMAX',10,W,20,H,30,0,9,'$FILLMODE',70,1,9,'$TEXTSIZE',40,2.5,9,'$TILEMODE',70,1);end();
 section('TABLES');
 tbl('VPORT',handles.view,1);
 add(0,'VPORT',5,h(),330,handles.view,100,'AcDbSymbolTableRecord',100,'AcDbViewportTableRecord',2,'*Active',70,0,10,0,20,0,11,1,21,1,12,W/2,22,H/2,13,0,23,0,14,10,24,10,15,10,25,10,16,0,26,0,36,1,17,0,27,0,37,0,40,H*1.1,41,W/H,42,50,43,0,44,0,50,0,51,0,71,0,72,100,73,1,74,1,75,0,76,0,77,0,78,0,281,0,65,1,110,0,120,0,130,0,111,1,121,0,131,0,112,0,122,1,132,0,79,0,146,0);te();
 tbl('LTYPE',handles.lt,dashes.size+2);
 for(const [name,arr] of [['ByBlock',[]],['ByLayer',[]],...dashes]){
  const segments=arr.map((x,i)=>i%2?-x:x);if(segments.length%2)segments.push(-segments.at(-1));
  add(0,'LTYPE',5,h(),330,handles.lt,100,'AcDbSymbolTableRecord',100,'AcDbLinetypeTableRecord',2,name,70,0,3,name,72,65,73,segments.length,40,segments.reduce((s,n)=>s+Math.abs(n),0));for(const s of segments)add(49,s,74,0);
 }te();
 tbl('LAYER',handles.layer,lr.size);
 for(const [name,c] of lr)add(0,'LAYER',5,h(),330,handles.layer,100,'AcDbSymbolTableRecord',100,'AcDbLayerTableRecord',2,escaped(name),70,0,62,aci(c),6,'Continuous',290,1,370,-3,390,handles.plotNormal,347,'0',348,'0');te();
 tbl('STYLE',handles.style,2);
 for(const [name,font] of [['Standard','arial.ttf'],['GOST_A','GOST_A.TTF']])add(0,'STYLE',5,name==='Standard'?handles.fontStandard:h(),330,handles.style,100,'AcDbSymbolTableRecord',100,'AcDbTextStyleTableRecord',2,name,70,0,40,0,41,1,50,0,71,0,42,2.5,3,font,4,'');te();
 tbl('VIEW',handles.views,0);te();tbl('UCS',handles.ucs,0);te();
 tbl('APPID',handles.appid,1);add(0,'APPID',5,h(),330,handles.appid,100,'AcDbSymbolTableRecord',100,'AcDbRegAppTableRecord',2,'ACAD',70,0);te();
 tbl('DIMSTYLE',handles.dimstyle,1);add(100,'AcDbDimStyleTable',71,0,0,'DIMSTYLE',105,h(),330,handles.dimstyle,100,'AcDbSymbolTableRecord',100,'AcDbDimStyleTableRecord',2,'Standard',70,0,340,handles.fontStandard);te();
 tbl('BLOCK_RECORD',handles.blockRec,2+sourceBlocks.size);
 for(const [name,hr] of [['*Model_Space',handles.model],['*Paper_Space',handles.paper],...[...sourceBlocks.values()].map(b=>[b.name,b.record])])add(0,'BLOCK_RECORD',5,hr,330,handles.blockRec,100,'AcDbSymbolTableRecord',100,'AcDbBlockTableRecord',2,name,70,0,280,1,281,0);te();end();
 section('BLOCKS');
 for(const [name,hr] of [['*Model_Space',handles.model],['*Paper_Space',handles.paper]]){
  add(0,'BLOCK',5,h(),330,hr,100,'AcDbEntity',8,'0',100,'AcDbBlockBegin',2,name,70,0,10,0,20,0,30,0,3,name,1,'');
  add(0,'ENDBLK',5,h(),330,hr,100,'AcDbEntity',8,'0',100,'AcDbBlockEnd');
 }
 for(const {name,record,view} of sourceBlocks.values()){
  add(0,'BLOCK',5,h(),330,record,100,'AcDbEntity',8,'0',100,'AcDbBlockBegin',2,name,70,0,10,0,20,0,30,0,3,name,1,'');
  for(const p of view.paths){if(p.length<2)continue;
   const closed=p[0][0]===p.at(-1)[0]&&p[0][1]===p.at(-1)[1];
   const vertices=closed?p.slice(0,-1):p;if(vertices.length<2)continue;
   add(0,'LWPOLYLINE',5,h(),330,record,100,'AcDbEntity',8,'0',62,7,420,0x293d41,100,'AcDbPolyline',90,vertices.length,70,closed?1:0);
   for(const [x,y] of vertices)add(10,x,20,view.h-y);
  }
  add(0,'ENDBLK',5,h(),330,record,100,'AcDbEntity',8,'0',100,'AcDbBlockEnd');
 }
 end();
 section('ENTITIES');
 for(const e of src){if(!e)continue;const stroke=rgb(e.color??e.stroke),fill=rgb(e.fill),type=e.type;
  if(type==='a03-view'){const b=sourceBlocks.get(e.asset),k=e.w/b.view.w;head('INSERT',e,null);add(100,'AcDbBlockReference',2,b.name,...xyz(e.x,e.y+e.h),41,k,42,k,43,k,50,0);}
  else if(type==='line'){if(geometricWidth(e)){poly(e,[[e.x1,e.y1],[e.x2,e.y2]],false,stroke)}else{head('LINE',e,stroke);add(100,'AcDbLine',...xyz(e.x1,e.y1),...xyz(e.x2,e.y2,11));}}
  else if(type==='rect'){const x=num(e.x),y=num(e.y),[w,d]=dimensions(e);if(w<=0||d<=0)continue;const p=[[x,y],[x+w,y],[x+w,y+d],[x,y+d]];hatchPoly(e,p,fill);if(e.color!=='none'&&e.stroke!=='none')poly(e,p,true,stroke);}
  else if(type==='circle'){const x=num(e.x??e.cx),y=num(e.y??e.cy),r=num(e.r);if(r<=0)continue;hatchCircle(e,x,y,r,fill);if(e.color!=='none'&&e.stroke!=='none'){head('CIRCLE',e,stroke);add(100,'AcDbCircle',...xyz(x,y),40,r)}}
  else if(type==='polyline'){const p=(Array.isArray(e.points)?e.points:[]).map(point);if(e.closed)hatchPoly(e,p,fill);if(e.color!=='none'&&e.stroke!=='none')poly(e,p,!!e.closed,stroke);}
  else if(type==='text'){const content=escaped(e.text);if(!content)continue;const ha=(e.align==='center'||e.anchor==='middle')?1:(e.align==='right'||e.anchor==='end')?2:0;const ht=num(e.textHeight??e.fontSize);if(!(ht>0))continue;head('TEXT',e,stroke);add(100,'AcDbText',...xyz(e.x,e.y),40,ht,1,content,50,num(-num(e.rotation)),41,num(e.textWidthFactor)>0?num(e.textWidthFactor):1,51,Math.min(85,Math.max(-85,num(e.oblique))),7,'GOST_A',71,0,72,ha,...xyz(e.x,e.y,11),100,'AcDbText',73,0);}
 }end();
 section('OBJECTS');
 add(0,'DICTIONARY',5,handles.rootDict,330,'0',100,'AcDbDictionary',281,1,3,'ACAD_PLOTSTYLENAME',350,handles.plotDict);
 add(0,'ACDBDICTIONARYWDFLT',5,handles.plotDict,330,handles.rootDict,100,'AcDbDictionary',281,1,3,'Normal',350,handles.plotNormal,100,'AcDbDictionaryWithDefault',340,handles.plotNormal);
 add(0,'ACDBPLACEHOLDER',5,handles.plotNormal,330,handles.plotDict);
 end();add(0,'EOF');
 return lines.join('\r\n')+'\r\n';
}
export function frontSheetDxf(geometry,result,options={}){return entitiesToDxf(buildFrontSheet(geometry,result,{...options,interactive:false}))}

// Facade output reuses the same editable CAD primitive writer. Export full paper, not the compact screen view.
export function facadeDxf(geometry,result,options={}){return entitiesToDxf(buildFacadeView(geometry,result,{...options,compact:false,interactive:false}))}

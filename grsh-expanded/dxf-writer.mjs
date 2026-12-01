// ASCII DXF 2000: explicit subclasses, symbol tables and model-space ownership.
export function writeDxf(entities,blocks=[],textStyle={name:'STANDARD',font:'arial.ttf'}) {
 const out=[];let handle=256;
 const put=(...pairs)=>out.push(...pairs), next=()=> (handle++).toString(16).toUpperCase();
 const clean=s=>String(s).replace(/[\r\n\t]/g,' ').replace(/[^\x20-\x7e]/g,c=>'\\U+'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 const layers=[...new Set(['0',...entities.map(e=>e.layer),...blocks.flatMap(b=>b.entities.map(e=>e.layer))])];const records=[['7','*Model_Space'],['8','*Paper_Space'],...blocks.map(b=>[next(),b.name])];
 const emit=(e,owner)=>{put(0,e.type,5,next(),330,owner,100,'AcDbEntity',8,clean(e.layer));if(e.color)put(62,e.color);put(100,{LINE:'AcDbLine',TEXT:'AcDbText',CIRCLE:'AcDbCircle','3DFACE':'AcDbFace',INSERT:'AcDbBlockReference'}[e.type]);for(let i=0;i<e.data.length;i+=2){const code=e.data[i],value=e.data[i+1];if(typeof value==='number'&&!Number.isFinite(value))throw Error('DXF: некорректная координата');put(code,code===1?clean(value):value);}if(e.type==='TEXT'){put(7,textStyle.name,100,'AcDbText');if(e.centered)put(73,2);}};
 put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$DWGCODEPAGE',3,'ANSI_1252',9,'$INSUNITS',70,4,9,'$MEASUREMENT',70,1,0,'ENDSEC');
 put(0,'SECTION',2,'TABLES');
 const table=(name,id,count)=>put(0,'TABLE',2,name,5,id,330,'0',100,'AcDbSymbolTable',70,count);
 table('LTYPE','1',1);put(0,'LTYPE',5,'2',330,'1',100,'AcDbSymbolTableRecord',100,'AcDbLinetypeTableRecord',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,0,'ENDTAB');
 table('LAYER','3',layers.length);for(const layer of layers)put(0,'LAYER',5,next(),330,'3',100,'AcDbSymbolTableRecord',100,'AcDbLayerTableRecord',2,clean(layer),70,0,62,7,6,'CONTINUOUS');put(0,'ENDTAB');
 const styles=[{id:'5',name:'STANDARD',font:'arial.ttf'}];
 if(textStyle.name!=='STANDARD')styles.push({id:next(),...textStyle});
 table('STYLE','4',styles.length);
 for(const {id,name,font} of styles)put(0,'STYLE',5,id,330,'4',100,'AcDbSymbolTableRecord',100,'AcDbTextStyleTableRecord',2,name,70,0,40,0,41,1,50,0,71,0,42,2.5,3,font,4,'');
 put(0,'ENDTAB');
 table('BLOCK_RECORD','6',records.length);for(const [id,name]of records)put(0,'BLOCK_RECORD',5,id,330,'6',100,'AcDbSymbolTableRecord',100,'AcDbBlockTableRecord',2,name);put(0,'ENDTAB',0,'ENDSEC');
 put(0,'SECTION',2,'BLOCKS');for(const [owner,name]of records){put(0,'BLOCK',5,next(),330,owner,100,'AcDbEntity',8,'0',100,'AcDbBlockBegin',2,name,70,0,10,0,20,0,30,0,3,name,1,'');for(const e of blocks.find(b=>b.name===name)?.entities||[])emit(e,owner);put(0,'ENDBLK',5,next(),330,owner,100,'AcDbEntity',8,'0',100,'AcDbBlockEnd');}put(0,'ENDSEC',0,'SECTION',2,'ENTITIES');
 for(const e of entities)emit(e,'7');
 put(0,'ENDSEC',0,'EOF');return out.join('\r\n')+'\r\n';
}

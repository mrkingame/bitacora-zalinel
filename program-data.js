const G=ZalinelOperationPrograma, db=ZalinelDropbox;
const ctx={cliente_id:'quipasur',planta_id:'san_bernardo',area_id:'galpon_zh780l',proceso_id:'fabricacion_mangas',activo_id:'zh780l-40',nivel:'activo'};
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'});
const formats=[220,240,260,280,300,320,340,360,380,400,430,460].map(n=>'QTP'+n);
const conflict=(files,name)=>files.some(f=>f.name.toLowerCase().startsWith(name.slice(0,-5))&&f.name!==name);
async function getProgram(files,month){
 const name=G.fileName(ctx,month),file=files.find(f=>f.name===name);
 const text=file?await db.readProgram(name):null;
 const doc=file?JSON.parse(text.replace(/^\uFEFF/,'')):G.empty(ctx,month);
 if(doc.record_type!==G.type||!G.sameContext(doc.contexto,ctx)||doc.payload?.periodo!==month||!Array.isArray(doc.payload.pedidos))throw Error('Programa incompatible con el activo o mes.');
 const ids=new Set();
 for(const r of doc.payload.pedidos){
   G.validateRow(r,month,formats);
   if(!r.pedido_id||ids.has(r.pedido_id)||!Number.isSafeInteger(r.cantidad))throw Error('Pedido inválido o duplicado.');
   ids.add(r.pedido_id);
 }
 if(file&&!file.rev)throw Error('Falta la revisión de Dropbox.');
 const hasCopies=conflict(files,name);
 return {name,rev:file?.rev,text,doc,hasCopies,blocked:hasCopies&&!file};
}

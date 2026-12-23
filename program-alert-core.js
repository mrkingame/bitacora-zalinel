/* Detector de cambios, sin red ni escritura. Compartido por navegador y servidor. */
(function(g,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else g.ZalinelProgramAlerts=api})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 'use strict';
 const CTX={cliente_id:'quipasur',planta_id:'san_bernardo',area_id:'galpon_zh780l',proceso_id:'fabricacion_mangas',activo_id:'zh780l-40',nivel:'activo'};
 const NAME=/^programa__activo__zh780l-40__(\d{4}-(?:0[1-9]|1[0-2]))__pedidos\.json$/;
 const labels={guardar:'Pedido nuevo',reprogramar:'Reprogramación',anular:'Pedido anulado',eliminar:'Pedido eliminado',restaurar:'Pedido restaurado',editar:'Pedido editado'};
 const tone=a=>a==='guardar'||a==='restaurar'?'blue':a==='anular'||a==='eliminar'?'red':'amber';
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v}
 function fields(r){
   if(!r||!date(r.fecha)||!/^QTP\d{2,4}$/.test(r.formato)||!Number.isSafeInteger(r.cantidad)||r.cantidad<1)throw Error('Pedido de Programa inválido.');
   return {fecha:r.fecha,formato:r.formato,cantidad:r.cantidad,nota:String(r.nota??'')};
 }
 function row(r,month){
   if(!r||typeof r.pedido_id!=='string'||!r.pedido_id||!['programado','cancelado'].includes(r.estado))throw Error('Pedido de Programa inválido.');
   const data=fields(r);if(!data.fecha.startsWith(month+'-'))throw Error('Pedido fuera de su archivo mensual.');
   return {id:r.pedido_id,...data,estado:r.estado,at:r.updated_at||r.created_at||''};
 }
 function event(e,orderId,source){
   if(!e||typeof e.cambio_id!=='string'||!e.cambio_id||!own(labels,e.accion)||typeof orderId!=='string'||!orderId||!Number.isFinite(Date.parse(e.fecha_registro))||!(e.antes||e.despues))throw Error('Aviso de Programa inválido.');
   return {key:'event:'+e.cambio_id,id:orderId,action:e.accion,at:e.fecha_registro,
    before:e.antes?fields(e.antes):null,after:e.despues?fields(e.despues):null,author:typeof e.autor==='string'?e.autor.slice(0,100):'',source};
 }
 function snapshot(name,doc,rev){
   const month=NAME.exec(name)?.[1];
   if(!month||!rev||doc?.record_type!=='produccion_programa'||!Object.entries(CTX).every(([k,v])=>doc.contexto?.[k]===v)||doc.payload?.periodo!==month||!Array.isArray(doc.payload?.pedidos))throw Error('Archivo de Programa no corresponde al contexto.');
   const rows=doc.payload.pedidos.map(r=>row(r,month));if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Pedidos duplicados.');
   const events=new Map();
   for(const r of doc.payload.pedidos)for(const e of r.reprogramaciones||[]){
     const item=event({...e,accion:'reprogramar'},r.pedido_id,'suite');events.set(item.key,item);
   }
   for(const e of doc.payload.avisos_terreno||[]){
     const item=event(e,e.pedido_id,'terreno');events.set(item.key,item);
   }
   return {rev,rows,events:[...events.values()]};
 }
 const clean=r=>r?{fecha:r.fecha,formato:r.formato,cantidad:r.cantidad,nota:r.nota}:null;
 const same=(a,b)=>['fecha','formato','cantidad','nota','estado'].every(k=>a[k]===b[k]);
 const comparable=r=>r?JSON.stringify([r.fecha,r.formato,r.cantidad,r.nota,r.estado,r.at]):'';
 const semantic=(r,a)=>r&&a&&['fecha','formato','cantidad'].every(k=>r[k]===a[k]);
 function diff(previous,current,{baseline=false,since=''}={}){
   const seen=new Set(previous?.seen||[]);
   const fresh=[];
   for(const e of current.events){
     if(!baseline&&!seen.has(e.key)&&(previous||!since||e.at>=since))fresh.push(e);
     seen.add(e.key);
   }
   const before=new Map((previous?.rows||[]).map(r=>[r.id,r]));
   const after=new Map(current.rows.map(r=>[r.id,r]));
   const changes=[...fresh];
   if(!baseline){
     for(const id of new Set([...before.keys(),...after.keys()])){
       const a=before.get(id),b=after.get(id);
       if(a&&b&&same(a,b))continue;
       if(!previous&&(!b?.at||b.at<since))continue;
       const action=!a?'guardar':!b?'eliminar':a.estado!==b.estado?(b.estado==='cancelado'?'anular':'restaurar'):
         !semantic(a,b)?'reprogramar':'editar';
       // El evento explícito más reciente que describe esta transición reemplaza el diff de fila.
       const related=fresh.filter(e=>e.id===id);
       if(related.some(e=>(e.action===action||(action==='editar'&&e.action==='reprogramar'))&&
         (!a||!e.before||semantic(a,e.before))&&(!b||!e.after||semantic(b,e.after))))continue;
       // Varias operaciones en una misma revisión: si los eventos explican el estado final, no duplicar.
       const tail=related.at(-1);
       if(tail&&((!b&&tail.action==='eliminar')||(b&&tail.after&&semantic(b,tail.after)&&(action!=='anular'||tail.action==='anular'))))continue;
       const key='row:'+JSON.stringify([id,action,comparable(a),comparable(b),current.rev]);
       if(seen.has(key))continue;seen.add(key);
       changes.push({key,id,action,at:b?.at||a?.at||'',before:clean(a),after:clean(b),author:'',source:'suite'});
     }
   }
   return {state:{rev:current.rev,rows:current.rows,seen:[...seen]},changes};
 }
 function ordered(changes){return [...changes].sort((a,b)=>String(a.at).localeCompare(String(b.at))||a.key.localeCompare(b.key))}
 function describe(r){return r?[r.fecha.split('-').reverse().join('/'),r.formato,r.cantidad+' un.'].join(' · '):''}
 function message(e){return labels[e.action]+(e.author?' · '+e.author:'')+' | '+(e.before&&e.after&&e.action==='reprogramar'?describe(e.before)+' → '+describe(e.after):describe(e.after||e.before))}
 return {CTX,NAME,labels,tone,snapshot,diff,ordered,message};
});

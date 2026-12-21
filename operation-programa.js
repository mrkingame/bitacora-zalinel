/* Programa de produccion: JSON mensual propio por activo. No escribe turnos ni inventario. */
(function(g){
  'use strict';
  var TYPE='produccion_programa',queue=Promise.resolve();
  var KEYS=['cliente_id','planta_id','area_id','proceso_id','activo_id'];
  function clone(x){return JSON.parse(JSON.stringify(x));}
  function fail(message){throw new Error(message);}
  function context(x){
    var c=g.ZalinelGatewayCore.normalizeContexto(x,{legacy:false});
    if(!c.activo_id||KEYS.some(function(k){return !c[k];}))fail('Selecciona un activo con contexto completo.');
    return c;
  }
  function same(a,b){return KEYS.every(function(k){return a&&b&&a[k]===b[k];});}
  function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function parseDate(s){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))fail('Fecha no válida.');
    var d=new Date(s+'T12:00:00');if(!Number.isFinite(+d)||iso(d)!==s)fail('Fecha no válida.');return d;
  }
  function shift(s,n){var d=parseDate(s);d.setDate(d.getDate()+n);return iso(d);}
  function period(s){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(s||''))fail('Mes no válido.');return s;}
  function dates(anchor,view){
    var d=parseDate(anchor),start;
    if(view==='mes'){d.setDate(1);start=shift(iso(d),-((d.getDay()+6)%7));return Array.from({length:42},function(_,i){return shift(start,i);});}
    start=shift(anchor,-((d.getDay()+6)%7));return Array.from({length:7},function(_,i){return shift(start,i);});
  }
  function fileName(c,month){c=context(c);period(month);return 'programa__activo__'+c.activo_id.replace(/_/g,'-')+'__'+month+'__pedidos.json';}
  function empty(c,month){
    return g.ZalinelGatewayCore.buildEnvelope(TYPE,{periodo:period(month),pedidos:[]},{contexto:context(c),record_id:'programa__activo__'+c.activo_id+'__'+month,source:{tool:'operation_suite',tool_version:'programa_v1'},tags:['programa','produccion']});
  }
  function validate(doc,c,month){
    if(doc.record_type!==TYPE||!same(doc.contexto,c)||doc.payload?.periodo!==month||!Array.isArray(doc.payload?.pedidos))fail('El archivo de Programa no corresponde al activo y mes seleccionados.');
    return doc;
  }
  async function readMonth(dir,c,month){
    c=context(c);period(month);var f;
    try{f=await dir.getFileHandle(fileName(c,month),{create:false});}
    catch(e){if(e.name==='NotFoundError')return {record:empty(c,month),text:null};throw e;}
    var text=await (await f.getFile()).text(),record;
    try{record=JSON.parse(text.replace(/^\uFEFF/,''));}catch(_){fail('El archivo de Programa contiene un JSON no válido. No se sobrescribe.');}
    return {record:validate(record,c,month),text:text};
  }
  function row(input,month,formats){
    parseDate(input.fecha);if(input.fecha.slice(0,7)!==month)fail('Para mover a otro mes, anota el pedido nuevo y anula el anterior.');
    if(!/^QTP\d{2,4}$/.test(input.formato||'')||(formats&&formats.indexOf(input.formato)<0))fail('Selecciona un formato válido.');
    var qty=Number(input.cantidad);if(!Number.isSafeInteger(qty)||qty<1)fail('Indica una cantidad entera mayor que cero.');
    return {fecha:input.fecha,formato:input.formato,cantidad:qty,nota:String(input.nota||'').trim().slice(0,500)};
  }
  async function change(dir,c,month,command){
    c=context(c);period(month);
    var run=async function(){
      for(var attempt=0;attempt<3;attempt++){
        var current=await readMonth(dir,c,month),doc=clone(current.record),items=doc.payload.pedidos;
        var found=items.find(function(x){return x.pedido_id===command.id;});
        if((found?JSON.stringify(found):null)!==command.base)fail('Este pedido cambió en otra sesión. Actualiza el programa antes de editarlo; tus datos siguen en el formulario.');
        var now=new Date().toISOString(),entry;
        if(command.action==='guardar'||command.action==='reprogramar'){
          var data=row(command.input,month,command.formats);
          var changed=found&&['fecha','formato','cantidad'].some(function(k){return found[k]!==data[k];});
          if(command.action==='reprogramar'&&(!found||found.estado==='cancelado'))fail('Selecciona un pedido vigente para reprogramar.');
          if(command.action==='reprogramar'&&!changed)fail('Cambia el formato, la cantidad o el día para reprogramar.');
          if(changed&&found.estado==='cancelado')fail('Restaura el pedido antes de reprogramarlo.');
          entry=Object.assign({},found||{pedido_id:command.id,created_at:now,estado:'programado'},data,{updated_at:now});
          if(changed){
            var reason=String(command.motivo||'').trim();if(!reason||reason.length>500)fail('Indica el motivo de la reprogramación (máximo 500 caracteres).');
            if(found.reprogramaciones!==undefined&&!Array.isArray(found.reprogramaciones))fail('El historial de reprogramaciones no es válido. No se sobrescribe.');
            var snapshot=function(r){return {fecha:r.fecha,formato:r.formato,cantidad:r.cantidad,nota:r.nota||''};};
            entry.reprogramaciones=(found.reprogramaciones||[]).concat([{cambio_id:'reprog_'+now.replace(/[^0-9]/g,'')+'_'+Math.random().toString(36).slice(2),fecha_registro:now,motivo:reason,antes:snapshot(found),despues:snapshot(entry)}]);
          }
        }else if(command.action==='eliminar'){
          /* Borrado definitivo pedido por el usuario: quita el pedido y su historial de reprogramaciones del JSON del mes. */
          if(!found)fail('El pedido ya no está disponible.');
          entry=found;
        }else{
          if(!found)fail('El pedido ya no está disponible.');
          if(!['anular','restaurar'].includes(command.action))fail('Acción no válida.');
          entry=Object.assign({},found,{estado:command.action==='anular'?'cancelado':'programado',updated_at:now});
        }
        if(!/^[a-zA-Z0-9_-]+$/.test(command.id||''))fail('Identificador de pedido no válido.');
        var index=items.findIndex(function(x){return x.pedido_id===command.id;});
        if(command.action==='eliminar')items.splice(index,1);else if(index<0)items.push(entry);else items[index]=entry;
        doc.updated_at=now;
        var second=await readMonth(dir,c,month);if(second.text!==current.text)continue;
        var target=await dir.getFileHandle(fileName(c,month),{create:true});
        var openedText=await (await target.getFile()).text();if(openedText!==(current.text===null?'':current.text))continue;
        var writable=await target.createWritable(),text=JSON.stringify(doc,null,2);
        try{await writable.write(text);await writable.close();}catch(error){try{if(writable.abort)await writable.abort();}catch(_){}
          if(current.text===null){try{if(await (await target.getFile()).text()==='')await dir.removeEntry(fileName(c,month));}catch(_){} }
          throw error;}
        var verified=await (await target.getFile()).text();
        if(verified!==text)fail('No se pudo verificar el guardado. Actualiza el programa antes de repetir.');
        return {record:doc,entry:entry,eliminado:command.action==='eliminar'};
      }
      fail('El Programa está cambiando en otra sesión. Actualiza y vuelve a intentarlo.');
    };
    var lock='zalinel_operation_programa__'+KEYS.map(function(k){return c[k];}).join('__')+'__'+month;
    var task=function(){return g.navigator?.locks?.request?g.navigator.locks.request(lock,{mode:'exclusive'},run):run();};
    var next=queue.then(task,task);queue=next.catch(function(){});return next;
  }
  async function directory(write){
    var api=g.ZalinelSuiteFS;if(!api)fail('Vincula la carpeta Suite para usar Programa.');
    if(write){
      var out=await api.getDataDirectoryHandle('programa',{mode:'readwrite',promptRoot:false,verify:true,create:true});
      if(!out)fail('Falta vincular la carpeta Suite o conceder permiso de escritura.');return out;
    }
    var root=await api.getRootHandle({mode:'read',promptRoot:false,verify:false});
    if(!root||await root.queryPermission({mode:'read'})!=='granted')return null;
    return api.getDataDirectoryHandle('programa',{mode:'read',promptRoot:false,verify:false,create:false});
  }
  g.ZalinelOperationPrograma={type:TYPE,context:context,sameContext:same,iso:iso,shift:shift,dates:dates,fileName:fileName,empty:empty,readMonth:readMonth,change:change,directory:directory,validateRow:row};
})(typeof window!=='undefined'?window:globalThis);

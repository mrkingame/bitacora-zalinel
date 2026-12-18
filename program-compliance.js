/* Cruce de solo lectura: programa diario y produccion guardada. */
(function(g){
  'use strict';
  var keys=['cliente_id','planta_id','area_id','proceso_id','activo_id'];
  var arr=function(x){return Array.isArray(x)?x:[];};
  function ctx(c){return g.ZalinelGatewayCore.normalizeContexto(c);}
  function scope(c,s){c=ctx(c);return !s||keys.every(function(k){return !s[k]||s[k]===c[k];});}
  function identity(c){c=ctx(c);return keys.map(function(k){return c[k]||'';}).join('|');}
  function format(x){return 'QTP'+String(x||'').toUpperCase().replace(/^QTP\s*/, '').trim();}
  function stem(x){return String(x||'').split(/[\\/]/).pop().toLowerCase().replace(/\.(html|json)$/,'');}
  function number(x){var n=Number(x);if(!Number.isSafeInteger(n)||n<0)throw Error('Cantidad de produccion no valida.');return n;}
  function normalize(doc,name,modified){
    if(!doc||typeof doc!=='object')return null;
    if(doc.record_type&&doc.record_type!=='produccion_turno')return null;
    // Un JSON sin envelope solo es un reporte legacy si tiene desglose productivo.
    // Catalogos, incluidas copias en conflicto, no son turnos defectuosos.
    if(!doc.record_type&&!Array.isArray(doc.por_tipo))return null;
    var native=doc.record_type==='produccion_turno',p=native?doc.payload:doc;
    if(!p||!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha||''))throw Error('Registro productivo sin fecha valida.');
    var types=native?arr(p.segmentos).map(function(s){
      var lots=arr(p.lotes).filter(function(l){return String(l.segment_id)===String(s.segment_id);});
      var mangas=lots.flatMap(function(l){return arr(l.mangas);});
      return {tipo:s.tipo,mangas:mangas.length?mangas.filter(function(m){return !m.scrap&&Number(m.peso)>0;}).length:number((s.resumen||{}).total_mangas||0)};
    }):arr(p.por_tipo).map(function(s){return {tipo:s.tipo,mangas:number(s.total_mangas??s.mangas??0)};});
    if(!types.length&&number((p.resumen||p).total_mangas||0)>0)throw Error('Produccion sin desglose por formato.');
    var c=ctx(doc.contexto||doc._contexto),origin=stem((doc.source||{}).origin_file||doc._source_origin_file),file=stem(name);
    var suite=(p.rehydration||{}).suite_record_id||doc._suite_record_id,record=doc.record_id||doc._record_id;
    return {contexto:c,fecha:p.fecha,types:types,rank:native?3:2,time:Date.parse(doc.created_at||doc._saved_at)||modified||0,
      id:identity(c)+'|'+(suite?'suite:'+suite:origin?'origin:'+origin:doc.record_id?'record:'+doc.record_id:'file:'+file),aliases:[file,origin,record?'record:'+record:'',suite?'suite:'+suite:''].filter(Boolean).map(function(s){return identity(c)+'|'+s;})};
  }
  function dedupe(rows){
    var out=[],seen=new Set();
    rows.slice().sort(function(a,b){return b.rank-a.rank||b.time-a.time;}).forEach(function(r){
      if(seen.has(r.id)||r.aliases.some(function(a){return seen.has('alias:'+a);}))return;
      seen.add(r.id);r.aliases.forEach(function(a){seen.add('alias:'+a);});out.push(r);
    });return out;
  }
  async function scan(dir,kind){
    var rows=[],errors=[];
    async function walk(d){for await(var entry of d.values()){
      if(entry.kind==='directory'){await walk(entry);continue;}
      if(!/\.json$|\.html$/i.test(entry.name)||/^catalogo_eventos(?:[\s.(_-].*)?\.json$/i.test(entry.name))continue;
      try{
        var file=await entry.getFile(),text=await file.text(),doc;
        if(/\.html$/i.test(entry.name)){
          if(kind!=='produccion')continue;
          var match=text.match(/<script\b[^>]*id=["']prod-data["'][^>]*>([\s\S]*?)<\/script>/i);
          if(!match)throw Error('HTML sin datos productivos');doc=JSON.parse(match[1]);
        }else doc=JSON.parse(text.replace(/^\uFEFF/,''));
        if(kind==='programa'){
          if(doc.record_type!=='produccion_programa')continue;
          if(!doc.contexto||keys.some(function(k){return !doc.contexto[k];})||!doc.payload||!Array.isArray(doc.payload.pedidos)||!/^\d{4}-\d{2}$/.test(doc.payload.periodo))throw Error('Programa no valido');
          doc.payload.pedidos.forEach(function(p){if(!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha)||p.fecha.slice(0,7)!==doc.payload.periodo||!/^QTP\d+$/.test(p.formato)||number(p.cantidad)<1)throw Error('Pedido no valido');});
          rows.push({doc:doc,time:file.lastModified||0,name:entry.name});
        }else{var rec=normalize(doc,entry.name,file.lastModified);if(rec)rows.push(rec);}
      }catch(e){errors.push(entry.name+': '+e.message);}
    }}
    try{await walk(dir);}catch(e){errors.push(e.message);}
    if(kind==='programa'){
      var best=new Map();rows.forEach(function(r){var id=identity(r.doc.contexto)+'|'+r.doc.payload.periodo,old=best.get(id);if(!old||r.time>old.time||r.time===old.time&&r.name<old.name)best.set(id,r);});
      rows=Array.from(best.values()).map(function(r){return r.doc;});
    }else rows=dedupe(rows);
    return {rows:rows,available:errors.length===0,errors:errors};
  }
  async function load(kind){
    try{
      var fs=g.ZalinelSuiteFS,root=await fs.getRootHandle({mode:'read',promptRoot:false,verify:false});
      if(!root||await root.queryPermission({mode:'read'})!=='granted')return {rows:[],available:false,errors:['Vincula la carpeta Suite con permiso de lectura.']};
      var dir=await fs.getDataDirectoryHandle(kind,{mode:'read',promptRoot:false,verify:false,create:false});
      if(!dir)return {rows:[],available:kind==='programa',errors:kind==='programa'?[]:['No se encuentra data/produccion.']};
      return await scan(dir,kind);
    }catch(e){return {rows:[],available:false,errors:[e.message]};}
  }
  function calculate(docs,actual,options){
    options=options||{};var today=options.today||g.ZalinelOperationPrograma.iso(new Date()),groups=new Map();
    arr(docs).forEach(function(d){if(!scope(d.contexto,options.contexto))return;arr(d.payload&&d.payload.pedidos).forEach(function(p){
      if(p.estado==='cancelado'||options.dates&&!options.dates.includes(p.fecha)||options.formats&&options.formats.length&&!options.formats.includes(format(p.formato)))return;
      var key=identity(d.contexto)+'|'+p.fecha+'|'+format(p.formato),r=groups.get(key);
      if(!r){r={key:key,contexto:ctx(d.contexto),fecha:p.fecha,formato:format(p.formato),solicitadas:0,producidas:0,cambios:0};groups.set(key,r);}r.solicitadas+=number(p.cantidad);r.cambios+=arr(p.reprogramaciones).length;
    });});
    dedupe(arr(actual)).forEach(function(a){a.types.forEach(function(t){var r=groups.get(identity(a.contexto)+'|'+a.fecha+'|'+format(t.tipo));if(r)r.producidas+=number(t.mangas);});});
    var rows=Array.from(groups.values()).sort(function(a,b){return a.fecha.localeCompare(b.fecha)||a.formato.localeCompare(b.formato)||identity(a.contexto).localeCompare(identity(b.contexto));});
    var requested=0,credited=0;
    rows.forEach(function(r){r.future=r.fecha>today;r.available=options.available!==false;r.percent=r.future||!r.available?null:100*r.producidas/r.solicitadas;r.pendientes=r.percent===null?null:Math.max(0,r.solicitadas-r.producidas);r.status=r.future?'Programado':!r.available?'Producción no disponible':r.fecha===today?'En curso':'Día finalizado';if(!r.future&&r.available){requested+=r.solicitadas;credited+=Math.min(r.solicitadas,r.producidas);}});
    return {rows:rows,percent:requested?credited/requested*100:null,solicitadas:requested,cumplidas:credited};
  }
  var esc=function(x){return String(x??'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
  function markup(result){
    return result.rows.map(function(r){return '<div style="margin:6px 0;padding:8px;border:1px solid #2a3345;border-radius:6px;font-size:12px"><strong>'+esc(r.formato)+' · '+(r.percent===null?'—':r.percent.toFixed(0)+'%')+'</strong><br>'+ (r.percent===null?esc(r.solicitadas)+' solicitadas':esc(r.producidas)+' / '+esc(r.solicitadas)+' unidades · '+r.pendientes+' pendientes')+(r.percent===null?'':'<div style="height:5px;background:#2a3345;border-radius:3px;margin:7px 0;overflow:hidden"><div style="height:100%;background:'+(r.percent>=100?'#3bbf7a':'#f0a500')+';width:'+Math.max(0,Math.min(100,r.percent))+'%"></div></div>')+'<br><span style="color:#8899aa">'+esc(r.status)+(r.cambios?' · Reprogramado ('+r.cambios+' cambio(s))':'')+'</span></div>';}).join('');
  }
  g.ZalinelProgramCompliance={load:load,scan:scan,normalize:normalize,dedupe:dedupe,calculate:calculate,markup:markup,format:format};
})(window);

'use strict';
(()=>{
const $=id=>document.getElementById(id);
const main=document.querySelector('main');
const colors={Vencida:'#ff7b86',Pendiente:'#ffc368',Programada:'#73bbff',Ejecutada:'#51deac',Cancelada:'#9aa8bc','Evento OP':'#c6aaff','En evento':'#efb054'};
const types={'PM-limpieza':'Limpieza','PM-ajuste':'Ajuste','PM-lubricacion':'Lubricación',inspeccion:'Inspección','evento-op-suite':'Evento OP','cambio-molde':'Cambio de molde',admin:'Administrativa'};
const kind=t=>types[cal.normalizeTaskType(t.tipo)]||cal.normalizeTaskType(t.tipo);
const asList=v=>Array.isArray(v)?v:[];
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function add(parent,tag,text,cls){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  parent.append(n);
  return n;
}
function button(parent,text,fn,active){
  const b=add(parent,'button',text);
  b.onclick=fn;
  if(active!==undefined)b.setAttribute('aria-pressed',active);
  return b;
}
const tone=(n,color)=>n.style.setProperty('--tone',color);
const date=iso=>new Date(iso+'T12:00:00');
const format=(d,opts)=>d.toLocaleDateString('es-CL',opts);
const short=iso=>iso?format(date(iso),{day:'numeric',month:'short',year:'numeric'}):'Sin fecha';
const offset=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,12);
let selected=new Date(),view='day',scope,cal,tasks,logs,renderDay;
const fields=['cliente_id','planta_id','area_id','proceso_id','activo_id'];
const legacy=['quipasur','san_bernardo','galpon_zh780l','fabricacion_mangas','zh780l-40'];
function parseBundle(doc,file,snapshot){
  const {cron,exec}=doc;
  if(doc.record_type!=='zal_cronograma_bundle'||!Array.isArray(cron?.tareas)||!Array.isArray(exec?.ejecuciones)||
     (exec.cronograma_ref&&cron.record_id&&exec.cronograma_ref!==cron.record_id))throw Error('Contenido incompatible');
  const scope=doc.contexto||cron.contexto||exec.contexto;
  const ids=scope?fields.map(k=>scope[k]):legacy;
  const matches=c=>!c||fields.every((k,i)=>!c[k]||c[k]===ids[i]);
  if(ids.some(id=>!id)||![doc.contexto,cron.contexto,exec.contexto].every(matches))throw Error('Contexto incompleto');
  const visible=t=>t&&matches(t.contexto||t.context);
  const list=cron.tareas.filter(visible);
  if(list.some(t=>!t.id))throw Error('Falta identificación de tarea');
  return {snapshot,file,ids,key:JSON.stringify(ids),legacy:!scope,tasks:list,logs:exec.ejecuciones.filter(visible),
    modified:Date.parse(file.modified)||0,canonical:/^cronograma__activo__.+__bundle\.json$/i.test(file.name)};
}
async function latestSource(){
    const files=await ZalinelDropbox.listSchedules();
    if(!files.length)throw Error('No hay cronogramas en Dropbox.');
    const candidates=await Promise.all(files.map(async file=>{
      try{
        const snap=await ZalinelDropbox.scheduleSnapshot(file.name);
        return parseBundle(snap.doc,{...file,modified:snap.modified||file.modified},snap);
      }
      catch{throw Error('No se pudo verificar '+file.name+'. Reintenta con ↻.')}
    }));
    candidates.sort((a,b)=>Number(a.legacy)-Number(b.legacy)||b.modified-a.modified||Number(b.canonical)-Number(a.canonical));
    const source=candidates.find(c=>fields.every((k,i)=>c.ids[i]===scope[k]));
    if(!source)throw Error('Sin cronograma para el activo seleccionado.');
    const matching=candidates.filter(c=>c.key===source.key&&!c.legacy);
    source.conflict=matching.length>1&&matching.some(c=>/conflict|conflicto/i.test(c.file.name));
    return source;
}
async function refresh(){
  $('reload').disabled=true;
  $('status').textContent='Leyendo cronogramas de Dropbox…';
  main.hidden=true;
  try{
    const source=await latestSource();
    activate(source,!!cal);
    $('status').textContent=canExecute&&!writable(source)?'Solo consulta. Revisa la revisión, el activo o las copias en conflicto de Dropbox.':'';
    main.hidden=false;
  }catch(e){$('status').textContent=e.message||'No se pudo cargar el cronograma.'}
  finally{$('reload').disabled=false}
}
function activate(src,keep){
  loaded=src;tasks=src.tasks;logs=src.logs;
  cal=calendarioTerreno({ejecuciones:logs});
  $('source').textContent=(src.legacy?'Archivo antiguo sin contexto · ':'')+'Dropbox · '+(src.modified?new Date(src.modified).toLocaleString('es-CL',{dateStyle:'short',timeStyle:'short'}):'Sin fecha de modificación');
  $('filename').textContent=src.file.name+' · '+tasks.length+' tareas · '+logs.length+' ejecuciones';
  for(const [id,values] of Object.entries({state:Object.keys(colors),priority:tasks.map(t=>t.criticidad),kind:tasks.map(kind),part:tasks.map(t=>t.componente)})){
    const field=$(id),old=field.value;
    field.replaceChildren(new Option('Todos',''));
    for(const v of [...new Set(values.filter(Boolean))].sort())field.add(new Option(v,v));
    if(keep&&values.includes(old))field.value=old;
  }
  if(!keep){$('query').value='';view='day'}
  render();
}
const period=e=>e.endIso&&e.endIso!==e.dateIso?short(e.dateIso)+' – '+short(e.endIso):short(e.dateIso);
function state(t,iso){
  if(cal.isOperationSuiteEventTask(t)||t.origen==='operation_suite_evento_programado')return 'Evento OP';
  if(cal.isOccurrenceDone(t,iso))return 'Ejecutada';
  if(t.estado==='cancelado')return 'Cancelada';
  if(cal.activeEvent(t,iso))return 'En evento';
  if(cal.isOverdueTask(t)&&iso===cal.taskScheduleDate(t))return 'Vencida';
  return iso>renderDay?'Programada':'Pendiente';
}
function filter(t){
  const q=norm($('query').value);
  return (!$('kind').value||kind(t)===$('kind').value)&&
    (!$('part').value||t.componente===$('part').value)&&
    (!$('priority').value||t.criticidad===$('priority').value)&&
    (!q||norm([t.id,t.componente,t.descripcion,t.notas,t.procedimiento_titulo,kind(t)].join(' ')).includes(q));
}
function render(){
  if(!cal)return;
  const now=new Date(),iso=cal.isoDate;
  renderDay=iso(now);
  const year=selected.getFullYear(),month=selected.getMonth();
  const start=new Date(year,month,1),end=new Date(year,month+1,0,23,59,59);
  const monday=offset(now,-((now.getDay()+6)%7));
  const subset=tasks.filter(filter);
  const accept=e=>{
    e.status=state(e.sourceTask,e.dateIso);
    return !$('state').value||$('state').value===e.status;
  };
  const sort=(a,b)=>a.dateIso.localeCompare(b.dateIso)||cal.compareScheduleEntries(a,b);
  const range=(a,b)=>subset.flatMap(t=>cal.agenda(t,a,b)).filter(accept).sort(sort);
  const entries=range(start,end),week=[];
  for(let i=0;i<7;i++){
    const day=offset(monday,i),key=iso(day);
    if(day.getMonth()===month&&day.getFullYear()===year)week.push(...entries.filter(e=>e.visible===key));
    else week.push(...range(new Date(key+'T00:00:00'),new Date(key+'T23:59:59')));
  }
  const overdue=subset.filter(t=>cal.isOverdueTask(t)&&t.origen!=='operation_suite_evento_programado').map(t=>cal.buildScheduleEntry(t,date(cal.taskScheduleDate(t)))).filter(accept).sort(sort);
  const unscheduled=subset.filter(t=>cal.isPendingLikeTask(t)&&!cal.isOperationSuiteEventTask(t)&&!cal.taskScheduleDate(t)&&!t.fecha_programada)
    .map(task=>({task,sourceTask:task,dateIso:''})).filter(accept);
  // En la semana contar una vez cada ocurrencia, en el calendario mostrar todos sus días.
  const weekly=new Map();
  for(const e of week)weekly.set(JSON.stringify([e.task.id,e.dateIso]),e);
  const groups={late:overdue,today:week.filter(e=>e.visible===renderDay),week:[...weekly.values()],
    free:unscheduled,day:entries.filter(e=>e.visible===iso(selected))};
  const labels={day:short(iso(selected)),late:'Vencidas',week:'Esta semana',today:'Hoy · '+short(renderDay),free:'Sin programar'};
  groups.pending=[...overdue,...groups.today].filter(eligible).filter((e,i,all)=>all.findIndex(a=>a.task.id===e.task.id)===i);
  labels.pending='Por ejecutar';
  $('pending').textContent='Por ejecutar';
  add($('pending'),'strong',groups.pending.length+' ›');
  $('pending').setAttribute('aria-pressed',view==='pending');
  $('stats').replaceChildren();
  for(const [id,label,color] of [['late','Vencidas',colors.Vencida],['today','Hoy',colors.Pendiente],['week','Semana',colors.Programada]]){
    const b=button($('stats'),'',()=>show(id),view===id);
    tone(b,color);add(b,'b',groups[id].length);b.append(label);
  }
  $('unscheduled').textContent='Sin programar · '+unscheduled.length;
  $('unscheduled').setAttribute('aria-pressed',view==='free');
  const n=[...document.querySelectorAll('#fields input,#fields select')].filter(f=>f.value).length;
  $('filters').querySelector('summary').textContent=n?'Filtros · '+n+(n===1?' activo':' activos'):'Filtros';
  $('month').textContent=format(start,{month:'long',year:'numeric'});
  const grid=$('days');grid.replaceChildren();
  for(const d of ['LU','MA','MI','JU','VI','SÁ','DO'])add(grid,'small',d);
  for(let i=0;i<(start.getDay()+6)%7;i++)add(grid,'span');
  for(let i=1;i<=end.getDate();i++){
    const d=new Date(year,month,i,12),key=iso(d);
    const rows=entries.filter(e=>e.visible===key);
    const b=button(grid,i,()=>{selected=d;show('day')},['day','today'].includes(view)&&key===iso(selected));
    if(key===renderDay)b.className='today';
    b.setAttribute('aria-label',short(key)+' · '+rows.length+' actividades');
    const dots=add(b,'span','','dots');
    for(const name of new Set(rows.map(e=>e.status)))tone(add(dots,'i'),colors[name]);
  }
  $('title').textContent=labels[view];
  $('count').textContent=groups[view].length+' act.';
  const list=$('list');list.replaceChildren();
  if(!groups[view].length)add(list,'p',n?'Sin coincidencias con estos filtros.':'Sin actividades.','hint');
  for(const e of groups[view]){
    const t=e.task,b=button(list,'',()=>detail(e));
    b.className='item';tone(b,colors[e.status]);
    b.classList.toggle('done',e.status==='Ejecutada');
    add(b,'strong',e.status+' · '+kind(t));add(b,'span',t.componente||t.descripcion||t.id);
    add(b,'small',[t.id,period(e),t.hora_inicio,t.duracion_estimada_min?t.duracion_estimada_min+' min':''].filter(Boolean).join(' · '));add(b,'em','›');
  }
}
function show(id){
  view=id;
  if(['today','week','pending'].includes(id))selected=new Date();
  render();
  $('agenda').scrollIntoView({block:'start'});
}
function describe(v){
  if(Array.isArray(v))return v.map(describe).join(' · ');
  if(v&&typeof v==='object')return Object.entries(v).map(([k,value])=>k.replaceAll('_',' ')+' '+describe(value)).join(' · ');
  return String(v??'');
}
function detail(e){
  const t=e.task,info=$('info');
  info.replaceChildren();
  add(info,'small',t.id+' · '+kind(t));
  add(info,'h2',t.componente||'Actividad').id='taskTitle';
  add(info,'strong',e.status).style.color=colors[e.status];
  const dl=add(info,'dl');
  const rows=(el,pairs)=>{
    for(const [k,v] of pairs)if(v!=null&&v!==''){
      add(el,'dt',k);add(el,'dd',describe(v));
    }
  };
  rows(dl,[['Fecha',period(e)],['Inicio',t.hora_inicio],['Término',t.hora_fin],['Duración',t.duracion_estimada_min?t.duracion_estimada_min+' min':''],
    ['Criticidad',t.criticidad],['Frecuencia',t.frecuencia?.replaceAll('_',' ')],['Momento',t.momento],['Última ejecución',t.ultima_realizacion],['Próxima',t.proxima_intervencion]]);
  for(const [label,v] of [['Descripción',t.descripcion],['Notas',t.notas],['Procedimiento asociado',t.procedimiento_titulo||t.procedimiento_ref]]){
    if(v){add(info,'h3',label);add(info,'p',v)}
  }
  for(const [label,items] of [['Ejecuciones',logs.filter(l=>l.tarea_id===t.id)],['Historial',asList(t.historial)]]){
    const panel=add(info,'details');
    add(panel,'summary',label+' · '+items.length);
    if(!items.length)add(panel,'p','Sin registros.','hint');
    for(const r of [...items].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))){
      const a=add(panel,'article');
      add(a,'strong',[r.fecha,r.hora_inicio,r.ejecutado_por||r.realizado_por].filter(Boolean).join(' · '));
      if(r.observaciones)add(a,'p',r.observaciones);
      rows(add(a,'dl'),[['Programada',r.fecha_programada_original],['Estado',r.estado_encontrado===r.observaciones?'':r.estado_encontrado],['Mediciones',Array.isArray(r.mediciones)&&!r.mediciones.length?'':r.mediciones],
        ['Acción',r.accion_derivada],['Seguimiento',r.requiere_seguimiento==null?'':r.requiere_seguimiento?'Sí':'No']]);
    }
  }
  if(cal.activeEvent(e.sourceTask,e.dateIso))add(info,'p','Evento en curso en Operation Suite. La ejecución se confirmará allí cuando se cierre la intervención.','hint');
  if(canExecute&&writable(loaded)&&eligible(e)){
    const action=button(info,'✓ Registrar ejecución',()=>openExecution(e));
    action.id='open-exec';action.className='execute';
  }
  $('detail').showModal();$('detail').scrollTop=0;
}
// Dictado opcional en español de Chile. El texto provisional queda editable al detenerlo.
function executionVoice(){
  const Engine=window.SpeechRecognition||window.webkitSpeechRecognition;
  const mic=$('dictate'),field=$('exec-note'),status=$('voice-status');
  let recognizer,timer,restart,prefix='',session=false;
  function stop(message=''){
    session=false;clearTimeout(timer);clearTimeout(restart);
    const old=recognizer;recognizer=null;
    try{old?.abort()}catch{}
    mic.setAttribute('aria-pressed','false');field.readOnly=false;
    mic.setAttribute('aria-label','Dictar observaciones');status.textContent=message;
  }
  if(!Engine){mic.hidden=true;return stop}
  function listen(){
    if(!session)return;
    try{
      const rec=recognizer=new Engine();
      rec.lang='es-CL';rec.interimResults=true;rec.continuous=false;
      rec.onresult=event=>{
        if(rec!==recognizer)return;
        const text=Array.from(event.results,r=>r[0].transcript.trim()).join(' ');
        field.value=[prefix,text].filter(Boolean).join(' ').slice(0,field.maxLength);
        field.scrollTop=field.scrollHeight;
        clearTimeout(timer);timer=setTimeout(()=>stop(),3000);
      };
      rec.onerror=event=>{
        if(rec!==recognizer)return;
        stop(event.error==='not-allowed'?'Permite el micrófono en el navegador o escribe la nota.':'Dictado detenido. Puedes continuar escribiendo.');
      };
      rec.onend=()=>{
        if(rec!==recognizer)return;
        recognizer=null;prefix=field.value.trimEnd();
        restart=setTimeout(listen,150);
      };
      rec.start();
    }catch{stop('Dictado no disponible. Puedes escribir la nota.')}
  }
  mic.onclick=()=>{
    if(session)return stop();
    session=true;prefix=field.value.trimEnd();field.readOnly=true;
    mic.setAttribute('aria-pressed','true');mic.setAttribute('aria-label','Detener dictado');
    status.textContent='Escuchando… Toca el micrófono para detener.';
    timer=setTimeout(()=>stop(),10000);listen();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('pagehide',()=>stop());
  return stop;
}
let account,canExecute=false,loaded,chosen,busy=false,noticeTimer;
const stopVoice=executionVoice();
function eligible(e){
  const t=e.sourceTask;
  if(!e.dateIso||cal.activeEvent(t,e.dateIso)||!['programado','pendiente','diferido'].includes(t.estado)||!cal.isPendingLikeTask(t)||cal.isOperationSuiteEventTask(t)||t.origen==='operation_suite_evento_programado'||
     cal.isOccurrenceDone(t,e.dateIso)||cal.hasTaskExecutionOnDate(t,renderDay))return false;
  if(cal.isOverdueTask(t))return cal.taskScheduleDate(t)===e.dateIso;
  return e.dateIso===renderDay || (e.dateIso<renderDay&&renderDay<=e.endIso&&
    cal.covering(t,renderDay,cal.completedDays(t))?.start===e.dateIso);
}
function record(e,now,note){
  const doc=structuredClone(loaded.snapshot.doc);
  const {cron,exec}=doc;
  const task=cron.tareas.find(t=>t.id===e.task.id);
  if([task?.historial,task?.ejecuciones_ids,task?.programaciones_puntuales].some(v=>v!=null&&!Array.isArray(v)))
    throw Error('El historial requiere revisión desde la Suite.');
  const day=cal.isoDate(now),hhmm=now.toTimeString().slice(0,5);
  const who=account.nombre;
  if(day!==renderDay||!task||cal.activeEvent(task,e.dateIso)||!eligible(e))throw Error('Actualiza la agenda y revisa la fecha de la tarea.');
  const id='EXEC-'+task.id+'-'+day.replaceAll('-','')+'-'+hhmm.replace(':','');
  const stamp=now.toISOString(),month=day.slice(0,7);
  const slug=String(cron.source?.equipo||scope.activo_id).replace(/[^a-z0-9._-]+/gi,'');
  exec.ejecuciones.push({ejecucion_id:id,tarea_id:task.id,record_type:'ejecucion_mantenimiento',
    contexto:scope,compatible_bitacora:true,fecha:day,fecha_programada_original:e.dateIso,hora_inicio:hhmm,hora_fin:null,
    ejecutado_por:who,usuario_id:account.id,estado_encontrado:note,observaciones:note,mediciones:[],
    accion_derivada:null,requiere_seguimiento:false,imagenes:[],informe_generado:false,
    tags:[task.tipo,task.criticidad,task.componente].filter(Boolean)});
  exec.periodo={anio:now.getFullYear(),mes:now.getMonth()+1,mes_label:format(now,{month:'long',year:'numeric'})};
  exec.record_id='ejecuciones_'+slug+'_'+month;
  doc.execFileName='Ejecuciones_'+slug+'_'+month+'.json';
  task.ejecuciones_ids=[...asList(task.ejecuciones_ids),id];
  task.historial=[...asList(task.historial),{fecha:day,fecha_programada_original:e.dateIso,realizado_por:who,
    observaciones:'Ejecución registrada en Terreno · Programada el '+e.dateIso+(note?' · '+note:'')}];
  task.ultima_realizacion=day;
  if(cal.markManualScheduleDate(task,e.dateIso)){
    if(cal.taskScheduleDate(task))task.estado='programado';
  }else{
    // Como en la Suite: la próxima parte del día programado ejecutado, no de la hora del celular; si queda atrás, avanza hasta hoy o después.
    let next=cal.computeNextIntervention(task,new Date(e.dateIso+'T12:00:00'));
    for(let i=0;i<40&&/^\d{4}-\d\d-\d\d$/.test(next)&&next<day;i++)next=cal.computeNextIntervention(task,new Date(next+'T12:00:00'));
    task.proxima_intervencion=next;
    if(task.frecuencia==='condicional')task.fecha_programada=null;
    task.estado=task.proxima_intervencion==='Completado'?'ejecutado':'programado';
    task.estado_cierre=null;
  }
  cron.metadata={...cron.metadata,fecha_modificacion:day};
  doc._exported=stamp;
  return doc;
}
function openExecution(e){
  if(!eligible(e))return;
  chosen=e;
  $('exec-title').textContent=e.task.componente||e.task.descripcion||e.task.id;
  $('exec-meta').textContent=account.asset.name+' · '+e.task.id+' · '+kind(e.task);
  $('exec-person').textContent=account.nombre;
  $('exec-due').textContent=period(e);
  $('exec-time').textContent='Hoy · '+new Date().toTimeString().slice(0,5);
  $('exec-note').value='';$('exec-error').textContent='';
  $('submit-exec').disabled=false;$('check-exec').hidden=true;
  $('execution').showModal();
}
function lock(value){
  busy=value;
  for(const key of ['cancel-exec','back-exec','dictate','exec-note','submit-exec','check-exec'])$(key).disabled=value;
  $('submit-exec').textContent=value?'Verificando…':'Confirmar ejecución';
}
function cancel(event){
  event?.preventDefault();
  if(busy)return;
  stopVoice();
  if(!$('exec-note').value.trim()||confirm('¿Descartar las observaciones sin guardar?'))$('execution').close();
}
$('execution').oncancel=cancel;
$('execution').onclose=()=>stopVoice();
$('back-exec').onclick=$('cancel-exec').onclick=cancel;
function confirmed(message){
  $('confirmed').textContent=message;$('confirmed').hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('confirmed').hidden=true,5500);
}
function finish(src){
  $('execution').close();$('detail').close();
  activate(src,true);
}
$('exec-form').onsubmit=async event=>{
  event.preventDefault();
  if(busy||$('submit-exec').disabled)return;
  stopVoice();lock(true);
  $('exec-error').textContent='';
  let saved=false;
  try{
    const now=new Date(),doc=record(chosen,now,$('exec-note').value.trim());
    const current=await latestSource();
    if(!writable(current)||current.file.name!==loaded.file.name||current.snapshot.rev!==loaded.snapshot.rev)
      throw Error('Cambió el cronograma. Revisa la tarea antes de confirmar.');
    const result=await ZalinelDropbox.commitSchedule(loaded.snapshot,doc);
    saved=true;
    const src=parseBundle(result.doc,{...loaded.file,modified:result.modified||now.toISOString()},result);
    finish(src);
    confirmed('✓ Ejecución confirmada en Dropbox\n'+chosen.task.id+' · '+account.nombre+' · '+now.toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit'}));
  }catch(err){
    $('exec-error').textContent=saved?'Dropbox confirmó el guardado. Actualiza la agenda para ver el resultado.':err.message||'Sin confirmación. Revisa el historial.';
    $('check-exec').hidden=false;
  }finally{
    lock(false);$('submit-exec').disabled=true;
  }
};
$('check-exec').onclick=async()=>{
  if(busy)return;
  lock(true);
  let ready=false;
  try{
    const src=await latestSource(),id=chosen.task.id;
    const task=src.tasks.find(t=>t.id===id);
    const recent=src.logs.find(r=>r.tarea_id===id&&(r.fecha===renderDay||r.fecha_programada_original===chosen.dateIso));
    if(recent){
      $('exec-error').textContent='Ya existe una ejecución de '+id+' del '+short(recent.fecha)+' por '+recent.ejecutado_por+'. Revisa el historial antes de continuar.';
      $('check-exec').hidden=true;
      activate(src,true);
      $('detail').close();
      return;
    }
    if(!task||!writable(src)||src.file.name!==loaded.file.name||
       JSON.stringify(task)!==JSON.stringify(chosen.sourceTask)||cal.isoDate(new Date())!==renderDay){
      $('exec-error').textContent='La tarea cambió o dejó de estar disponible. Copia tu nota y vuelve a abrir la tarea desde la agenda actualizada.';
      activate(src,true);$('detail').close();$('check-exec').hidden=true;return;
    }
    activate(src,true);
    chosen=cal.buildScheduleEntry(task,date(chosen.dateIso));
    ready=eligible(chosen);
    $('exec-error').textContent=ready?'Tarea sin cambios. Revisa tu nota y confirma de nuevo.':'Esta tarea ya no está pendiente.';
    $('check-exec').hidden=true;
  }catch(err){$('exec-error').textContent=err.message}
  finally{lock(false);$('submit-exec').disabled=!ready}
};
function move(n){
  selected=new Date(selected.getFullYear(),selected.getMonth()+n,1,12);
  view='day';render();
}
function writable(src){
  return src.snapshot.rev&&!src.conflict&&!src.legacy&&AccesosTerreno.same(src.snapshot.doc.contexto,scope);
}
entrarTerreno('cronograma',({usuario,level})=>{
  account=usuario;canExecute=level==='Ejecución';
  scope=usuario.asset.scope;
  for(const [label,color] of Object.entries(colors)){
    const el=add($('legend'),'span');tone(add(el,'i'),color);el.append(' '+label);
  }
  $('reload').onclick=refresh;

  $('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);
  $('now').onclick=()=>{selected=new Date();view='day';render()};
  $('pending').onclick=()=>show('pending');
  $('unscheduled').onclick=()=>show('free');
  $('fields').oninput=render;
  $('clear').onclick=()=>{document.querySelectorAll('#fields input,#fields select').forEach(f=>f.value='');render()};
  $('close').onclick=()=>$('detail').close();
  let touch;
  $('days').ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null};
  $('days').ontouchend=e=>{
    if(!touch)return;
    const end=e.changedTouches[0],dx=end.clientX-touch.clientX;
    if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(end.clientY-touch.clientY)*1.5)move(dx<0?1:-1);
    touch=null;
  };
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&cal&&cal.isoDate(new Date())!==renderDay){if(view==='today')selected=new Date();render()}
  });
  refresh();
});
})();

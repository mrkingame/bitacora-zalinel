'use strict';
(()=>{
const $=id=>document.getElementById(id);
const main=document.querySelector('main');
const colors={Vencida:'#ff7b86',Pendiente:'#ffc368',Programada:'#73bbff',Ejecutada:'#51deac',Cancelada:'#9aa8bc','Evento OP':'#c6aaff'};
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
let selected=new Date(),view='day',sources,cal,tasks,logs,renderDay;
const fields=['cliente_id','planta_id','area_id','proceso_id','activo_id'];
const legacy=['quipasur','san_bernardo','galpon_zh780l','fabricacion_mangas','zh780l-40'];
function parseBundle(doc,file){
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
  return {file,ids,key:JSON.stringify(ids),legacy:!scope,tasks:list,logs:exec.ejecuciones.filter(visible),
    modified:Date.parse(file.modified)||0,canonical:/^cronograma__activo__.+__bundle\.json$/i.test(file.name)};
}
async function refresh(){
  $('reload').disabled=true;
  $('status').textContent='Leyendo cronogramas de Dropbox…';
  main.hidden=true;
  const previous=$('asset').value;
  try{
    const files=await ZalinelDropbox.listSchedules();
    if(!files.length)throw Error('No hay cronogramas en Dropbox.');
    const candidates=await Promise.all(files.map(async file=>{
      try{return parseBundle(await ZalinelDropbox.readSchedule(file.name),file)}
      catch{throw Error('No se pudo verificar '+file.name+'. Reintenta con ↻.')}
    }));
    candidates.sort((a,b)=>Number(a.legacy)-Number(b.legacy)||b.modified-a.modified||Number(b.canonical)-Number(a.canonical));
    sources=new Map();
    for(const c of candidates)if(!sources.has(c.key))sources.set(c.key,c);
    $('asset').replaceChildren();
    for(const c of sources.values()){
      const repeat=[...sources.values()].some(other=>other!==c&&other.ids[4]===c.ids[4]);
      const label=c.ids[4].toUpperCase()+(repeat?' · '+c.ids.slice(0,4).join(' / '):'');
      $('asset').add(new Option(label,c.key));
    }
    if(sources.has(previous))$('asset').value=previous;
    else if(sources.has(JSON.stringify(legacy)))$('asset').value=JSON.stringify(legacy);
    activate(previous===$('asset').value);
    $('status').textContent='';
    main.hidden=false;
  }catch(e){$('status').textContent=e.message||'No se pudo cargar el cronograma.'}
  finally{$('reload').disabled=false}
}
function activate(keep){
  const src=sources.get($('asset').value);
  tasks=src.tasks;logs=src.logs;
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
function state(t,iso){
  if(cal.isOperationSuiteEventTask(t))return 'Evento OP';
  if(t.estado==='cancelado')return 'Cancelada';
  if(cal.isOccurrenceDone(t,iso))return 'Ejecutada';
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
  const range=(a,b)=>subset.flatMap(t=>cal.taskDatesInRange(t,a,b).map(d=>cal.buildScheduleEntry(t,d))).filter(accept).sort(sort);
  const entries=range(start,end),week=[];
  for(let i=0;i<7;i++){
    const day=offset(monday,i),key=iso(day);
    if(day.getMonth()===month&&day.getFullYear()===year)week.push(...entries.filter(e=>e.dateIso===key));
    else week.push(...range(new Date(key+'T00:00:00'),new Date(key+'T23:59:59')));
  }
  const overdue=subset.filter(cal.isOverdueTask).map(t=>cal.buildScheduleEntry(t,date(cal.taskScheduleDate(t)))).filter(accept).sort(sort);
  const unscheduled=subset.filter(t=>cal.isPendingLikeTask(t)&&!cal.isOperationSuiteEventTask(t)&&!cal.taskScheduleDate(t)&&!t.fecha_programada)
    .map(task=>({task,sourceTask:task,dateIso:''})).filter(accept);
  const groups={late:overdue,today:week.filter(e=>e.dateIso===renderDay),week,free:unscheduled,day:entries.filter(e=>e.dateIso===iso(selected))};
  const labels={day:short(iso(selected)),late:'Vencidas',week:'Esta semana',today:'Hoy · '+short(renderDay),free:'Sin programar'};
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
    const rows=entries.filter(e=>e.dateIso===key);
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
    add(b,'strong',e.status+' · '+kind(t));add(b,'span',t.componente||t.descripcion||t.id);
    add(b,'small',[t.id,short(e.dateIso),t.hora_inicio,t.duracion_estimada_min?t.duracion_estimada_min+' min':''].filter(Boolean).join(' · '));add(b,'em','›');
  }
}
function show(id){
  view=id;
  if(id==='today'||id==='week')selected=new Date();
  render();
  $('agenda').scrollIntoView({block:'nearest'});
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
  rows(dl,[['Fecha',short(e.dateIso)],['Inicio',t.hora_inicio],['Término',t.hora_fin],['Duración',t.duracion_estimada_min?t.duracion_estimada_min+' min':''],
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
      rows(add(a,'dl'),[['Estado',r.estado_encontrado],['Mediciones',Array.isArray(r.mediciones)&&!r.mediciones.length?'':r.mediciones],
        ['Acción',r.accion_derivada],['Seguimiento',r.requiere_seguimiento==null?'':r.requiere_seguimiento?'Sí':'No']]);
    }
  }
  $('detail').showModal();$('detail').scrollTop=0;
}
function move(n){
  selected=new Date(selected.getFullYear(),selected.getMonth()+n,1,12);
  view='day';render();
}
entrarTerreno('cronograma',()=>{
  for(const [label,color] of Object.entries(colors)){
    const el=add($('legend'),'span');tone(add(el,'i'),color);el.append(' '+label);
  }
  $('reload').onclick=refresh;
  $('asset').onchange=()=>activate(false);
  $('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);
  $('now').onclick=()=>{selected=new Date();view='day';render()};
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

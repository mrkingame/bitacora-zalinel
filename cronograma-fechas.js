// Reglas de lectura de modulos/cronograma-core.html. Mantener en paridad con la Suite.
function calendarioTerreno(EXEC_DOC){
const FREQ_DAYS = { diaria: 1, semanal: 7, quincenal: 14, mensual: 30, trimestral: 90, semestral: 182, anual: 365 };
function isoDate(d){ const year=d.getFullYear(); const month=String(d.getMonth()+1).padStart(2,'0'); const day=String(d.getDate()).padStart(2,'0'); return `${year}-${month}-${day}`; }
function safeArray(v){ return Array.isArray(v) ? v : []; }
function clamp(n,min,max){ return Math.max(min, Math.min(max, n)); }
function normalizeTaskType(tipo){
  const raw = String(tipo || '').trim();
  if(raw === 'PM-inspeccion') return 'inspeccion';
  if(raw === 'correctivo-programado') return 'correctivo';
  return raw || 'inspeccion';
}
function isDone(t){ return t.estado==='ejecutado'||t.estado==='realizado'; }
function isOperationSuiteEventTask(task){
  return !!task && (
    normalizeTaskType(task.tipo)==='evento-op-suite' ||
    task.origen==='operation_suite_evento_cerrado' ||
    !!task.operation_event_ref
  );
}
function isIsoDate(value){
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '').trim());
}
function taskBaseScheduleDate(t){
  const match = String(t?.proxima_intervencion || '').match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : '';
}
function taskManualSchedules(t){
  return safeArray(t?.programaciones_puntuales)
    .map(item => typeof item === 'string' ? { fecha:item, estado:'programado' } : item)
    .filter(item => item && isIsoDate(item.fecha));
}
function isManualScheduleStateOpen(item){
  const state = String(item?.estado || 'programado').toLowerCase();
  return !['ejecutada','realizada','cancelada','omitida'].includes(state);
}
function isManualSchedulePending(item, task){
  if(!item || !isIsoDate(item.fecha)) return false;
  if(!isManualScheduleStateOpen(item)) return false;
  return !isOccurrenceDone(task, item.fecha);
}
function pendingManualScheduleDates(t){
  return taskManualSchedules(t)
    .filter(item => isManualSchedulePending(item, t))
    .map(item => item.fecha)
    .sort();
}
function pendingManualScheduleEntries(t){
  return taskManualSchedules(t)
    .filter(item => isManualSchedulePending(item, t))
    .sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)) || String(a.hora_inicio||'').localeCompare(String(b.hora_inicio||'')));
}
function taskManualScheduleForDate(task, dateIso){
  return pendingManualScheduleEntries(task).find(item => item.fecha === dateIso) || null;
}
function taskScheduleDate(t){
  const candidates = [...pendingManualScheduleDates(t), taskBaseScheduleDate(t)].filter(isIsoDate).sort();
  return candidates[0] || '';
}
function isPendingLikeTask(t){
  return !!t && !isDone(t) && t.estado !== 'cancelado';
}
function isOverdueTask(t){
  if(isOperationSuiteEventTask(t)) return false;
  const date = taskScheduleDate(t);
  return isPendingLikeTask(t) && !!date && date < isoDate(new Date());
}
function timeToMinutes(hhmm){
  const m = String(hhmm||'').match(/^(\d{1,2}):(\d{2})$/);
  if(!m) return null;
  const h = clamp(parseInt(m[1],10), 0, 23);
  const min = clamp(parseInt(m[2],10), 0, 59);
  return (h*60)+min;
}
function minutesToTime(total){
  const mins = clamp(Math.round(total), 0, (23*60)+59);
  const h = String(Math.floor(mins/60)).padStart(2,'0');
  const m = String(mins%60).padStart(2,'0');
  return `${h}:${m}`;
}
function dayIndexName(idx){ return ['domingo','lunes','martes','miercoles','jueves','viernes','sabado'][idx] || ''; }
function dayPatternParts(pattern){
  const raw = String(pattern || '').trim();
  if(!raw || raw === 'todos') return [];
  if(raw === 'laboral') return ['lunes','martes','miercoles','jueves','viernes'];
  if(raw === 'fin-semana') return ['sabado','domingo'];
  return raw.split(',').map(x=>x.trim()).filter(Boolean);
}
function matchesDayPattern(date, pattern){
  if(!pattern || pattern==='todos') return true;
  const name = dayIndexName(date.getDay());
  const parts = dayPatternParts(pattern);
  return !parts.length || parts.includes(name);
}
function alignDateToPattern(date, pattern){
  if(!pattern || pattern==='todos') return date;
  const targets = dayPatternParts(pattern).map(x=>({lunes:1,martes:2,miercoles:3,jueves:4,viernes:5,sabado:6,domingo:0}[x])).filter(x=>x!==undefined);
  if(!targets.length) return date;
  const out = new Date(date);
  while(!targets.includes(out.getDay())){ out.setDate(out.getDate()+1); }
  return out;
}
// La agenda usa la fecha programada. El control de duplicados conserva la fecha real.
const dateKey=value=>isIsoDate(value)?value:'';
function historyDay(h){
  const text=String(h?.observaciones||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(!h) return '';
  if(!h.fecha_ejecucion_desconocida && !/ejecucion|ejecutad|realizad|marcado rapido|marcad/.test(text)) return '';
  const original=dateKey(h.fecha_programada_original) ||
    text.match(/^(?:ejecucion registrada|tarea vencida marcada como ejecutada).*?(?:fecha programada original:|programada el)\s*(\d{4}-\d\d-\d\d)/)?.[1];
  if(original) return original;
  return h.fecha_ejecucion_desconocida || /programad|pospuest|omitid|cancelad/.test(text) ? '' : dateKey(h.fecha);
}
function executionDays(task,records){
  const days=new Set(), shifted=new Set();
  for(const r of safeArray(records)){
    if(!r || r.tarea_id!==task.id) continue;
    const day=dateKey(r.fecha_programada_original)||dateKey(r.fecha);
    if(day) days.add(day);
    if(day && day!==r.fecha) shifted.add(r.fecha);
  }
  for(const h of safeArray(task.historial)){
    const day=historyDay(h);
    if(day && day!==h.fecha) shifted.add(h.fecha);
    if(day && (day!==h.fecha || !shifted.has(day))) days.add(day);
  }
  for(const m of safeArray(task.programaciones_puntuales)){
    if(['ejecutada','realizada'].includes(m?.estado) && dateKey(m.fecha)) days.add(m.fecha);
  }
  const last=dateKey(task.ultima_realizacion);
  if(dateKey(task.fecha_programada) && !days.size && (task.frecuencia==='unica'||['correctivo','correctivo-programado'].includes(task.tipo)) && ['ejecutado','realizado'].includes(task.estado)) days.add(task.fecha_programada);
  else if(last && !shifted.has(last) && ['realizado','ejecutado'].includes(task.estado)) days.add(last);
  return days;
}
const completedByTask=new WeakMap();
function completedDays(task){
  if(!completedByTask.has(task)) completedByTask.set(task,executionDays(task,EXEC_DOC?.ejecuciones));
  return completedByTask.get(task);
}
function taskDatesInRange(task, start, end){
  const dates=[];
  const addDate = (date)=>{
    if(!(date instanceof Date) || Number.isNaN(date.getTime())) return;
    if(date < start || date > end) return;
    const key = isoDate(date);
    if(!dates.some(existing => isoDate(existing) === key)) dates.push(new Date(date));
  };
  if(!isOperationSuiteEventTask(task)){
    for(const day of completedDays(task)) addDate(new Date(day+'T12:00:00'));
  }
  pendingManualScheduleDates(task).forEach(dateIso => addDate(new Date(dateIso+'T12:00:00')));
  const freq=task.frecuencia;
  if(freq==='unica'||normalizeTaskType(task.tipo)==='correctivo'){
    if(task.fecha_programada){
      addDate(new Date(task.fecha_programada+'T12:00:00'));
    }
    return dates;
  }
  if(freq==='condicional'){
    if(task.fecha_programada){
      addDate(new Date(task.fecha_programada+'T12:00:00'));
    }
    return dates;
  }
  const pattern = task.dia_semana || '';
  const first = task.fecha_programada ? new Date(task.fecha_programada+'T12:00:00') : new Date(start.getFullYear(), start.getMonth(), 1, 12, 0, 0);
  if(freq==='por_ciclos'){
    if(task.fecha_programada){
      addDate(new Date(task.fecha_programada+'T12:00:00'));
    }
    return dates;
  }
  if(freq==='diaria'){
    const cursor = new Date(first > start ? first : start);
    cursor.setHours(12,0,0,0);
    const limit = new Date(end);
    limit.setHours(12,0,0,0);
    let guard=0;
    while(cursor <= limit && guard < 1200){
      if(matchesDayPattern(cursor, pattern)) addDate(new Date(cursor));
      cursor.setDate(cursor.getDate()+1);
      guard++;
    }
    return dates;
  }
  let step = FREQ_DAYS[freq] || 7;
  let cursor = alignDateToPattern(new Date(first), pattern);
  cursor.setHours(12,0,0,0);
  const limit = new Date(end);
  limit.setHours(12,0,0,0);
  let count = 0;
  while(cursor < start && count < 900){ cursor.setDate(cursor.getDate()+step); count++; }
  while(cursor <= limit && count < 900){
    if(matchesDayPattern(cursor, pattern)) addDate(new Date(cursor));
    cursor.setDate(cursor.getDate()+step);
    count++;
  }
  return dates;
}
function buildScheduleEntry(task, date){
  const dateIso = isoDate(date);
  const manual = taskManualScheduleForDate(task, dateIso);
  if(manual?.hora_inicio){
    const displayTask = { ...task, hora_inicio: manual.hora_inicio };
    const start = timeToMinutes(manual.hora_inicio);
    if(start !== null) displayTask.hora_fin = minutesToTime(start + taskDurationMinutes(task));
    return { task: displayTask, sourceTask: task, dateIso, manualSchedule: manual };
  }
  return { task, sourceTask: task, dateIso, manualSchedule: manual };
}
function hasTaskExecutionOnDate(task, dateIso){
  if(!task || !dateIso) return false;
  const histOk = safeArray(task.historial).some(h => String(h?.fecha || '') === dateIso && isExecutionHistoryEntry(h));
  if(histOk) return true;
  const execOk = safeArray(EXEC_DOC?.ejecuciones).some(exec => exec?.tarea_id === task.id && String(exec?.fecha || '') === dateIso);
  if(execOk) return true;
  return false;
}
function isExecutionHistoryEntry(entry){
  if(entry?.fecha_ejecucion_desconocida) return true;
  const text = String(entry?.observaciones || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'')
    .toLowerCase();
  if(/programad|reprogramad|pospuest|omitid|cancelad/.test(text)) return false;
  return /ejecucion|ejecutad|realizad|marcado rapido|marcad/.test(text);
}
function isOccurrenceDone(task, dateIso){
  if(isOperationSuiteEventTask(task)) return false;
  return dateIso ? completedDays(task).has(dateIso) : isDone(task);
}
function taskStartMinutes(task){
  const start = timeToMinutes(task?.hora_inicio);
  return start === null ? null : start;
}
function taskDurationMinutes(task){
  const estimated = Number(task?.duracion_estimada_min);
  if(Number.isFinite(estimated) && estimated > 0) return Math.round(estimated);
  const start = taskStartMinutes(task);
  const end = timeToMinutes(task?.hora_fin);
  if(start !== null && end !== null && end > start) return end - start;
  return 30;
}
function taskEndMinutes(task){
  const start = taskStartMinutes(task);
  if(start === null) return null;
  return start + taskDurationMinutes(task);
}
function compareScheduleEntries(a,b){
  const aStart = taskStartMinutes(a.task);
  const bStart = taskStartMinutes(b.task);
  const aKey = aStart === null ? 99999 : aStart;
  const bKey = bStart === null ? 99999 : bStart;
  if(aKey !== bKey) return aKey - bKey;
  const aEnd = taskEndMinutes(a.task) ?? 99999;
  const bEnd = taskEndMinutes(b.task) ?? 99999;
  if(aEnd !== bEnd) return aEnd - bEnd;
  return String(a.task?.componente || a.task?.id || '').localeCompare(String(b.task?.componente || b.task?.id || ''));
}
function computeNextIntervention(task, baseDate){
  const freq = task.frecuencia;
  if(freq === 'unica' || normalizeTaskType(task.tipo) === 'correctivo') return 'Completado';
  if(freq === 'condicional') return 'Condicional';
  if(freq === 'por_ciclos') return task.frecuencia_nota || 'Por ciclos';
  const step = FREQ_DAYS[freq] || 7;
  const prox = new Date(baseDate);
  prox.setDate(prox.getDate() + step);
  return isoDate(alignDateToPattern(prox, task.dia_semana || ''));
}
function markManualScheduleDate(task, dateIso, estado='ejecutada'){
  if(!task || !isIsoDate(dateIso)) return false;
  let changed = false;
  task.programaciones_puntuales = taskManualSchedules(task).map(item => {
    if(item.fecha === dateIso && isManualScheduleStateOpen(item)){
      changed = true;
      return { ...item, estado, updated_at: new Date().toISOString() };
    }
    return item;
  });
  return changed;
}
return {computeNextIntervention,markManualScheduleDate,hasTaskExecutionOnDate,isoDate,taskDatesInRange,buildScheduleEntry,compareScheduleEntries,isOccurrenceDone,
  isOperationSuiteEventTask,isOverdueTask,taskScheduleDate,isPendingLikeTask,normalizeTaskType};
}

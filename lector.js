(() => {
const db = window.ZalinelDropbox;
const el = id => document.getElementById('reader'+(id?'-'+id:''));
const dialog=el(), month=el('month'), search=el('search'), more=el('more');
const embedded=dialog.dataset.embedded==='true';let files=[], queue=[], messages=[], failed=[], job, scroll=0;
function append(parent,tag,text,cls) {
  const node=document.createElement(tag);
  if(cls) node.className=cls;
  node.textContent=text;
  parent.append(node);
  return node;
}
const normalize=value=>value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/^MANTENCION$/,'MANTENIMIENTO');
const groups=[
  ['type','Tipo',['Observación','Anomalía','Desviación','Acción','Condición','Idea','Seguridad']],
  ['severity','Criticidad',['Baja','Media','Alta','Crítica','Sin dato']],
  ['impact','Impacto',['Producción','Calidad','Mantención','Sin dato']]
].map(([key,label,options])=>{
  const section=append(el('criteria'),'fieldset');
  append(section,'legend',label);
  const values=new Map(),selected=new Set();
  for(const caption of options){
    const value=normalize(caption);
    values.set(value,caption);
    const button=append(section,'button',caption);
    button.type='button';
    button.dataset.value=value;
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>{
      if(selected.has(value))selected.delete(value);else selected.add(value);
      button.setAttribute('aria-pressed',String(selected.has(value)));
      updateFilters();
    };
  }
  return {key,values,selected};
});
function updateFilters(){
  const chosen=groups.flatMap(g=>[...g.selected].map(key=>g.values.get(key)));
  el('selection').textContent=chosen.length?'Filtros · '+chosen.join(' · '):embedded?'Filtros de notas · mes, búsqueda y tipo':'Filtrar por tipo, criticidad e impacto';
  if(!search.disabled)render();
}
el('clear').onclick=()=>{
  for(const group of groups)group.selected.clear();
  el('criteria').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'));
  search.value='';
  updateFilters();
};
function fileInfo(file) {
  const suite=file.name.match(/^BIT_SUITE_(\d{4})(\d\d)(\d\d)_(\d+)/i);
  const mobile=file.name.match(/_(\d\d)(\d\d)(\d\d)_(\d+)/);
  const date=suite ? suite[1]+'-'+suite[2]+'-'+suite[3] :
    mobile ? '20'+mobile[3]+'-'+mobile[2]+'-'+mobile[1] : '';
  return {...file,date,source:suite?'Suite':'Terreno',stamp:date+(suite||mobile)?.[4]};
}
// Compatible con noteStableId de Bitácora Suite.
function identifier(type,date,time,text) {
  const raw=[type,date,time,text.slice(0,60)].join('|');
  let hash=0;
  for(let i=0;i<raw.length;i++) hash=(Math.imul(31,hash)+raw.charCodeAt(i))|0;
  return 'BIT:ns_'+(hash>>>0).toString(36);
}
function parse(file,html,photos=false) {
  // El HTML remoto queda inerte. Solo se presentan texto y fotos embebidas.
  const template=document.createElement('template');
  template.innerHTML=html.replace('<\\/script>','</script>');
  const doc=template.content;
  const node=doc.querySelector('#zalinel-bit-contexto,[data-zalinel-contexto]');
  const scope=node?JSON.parse(node.textContent.trim()||node.getAttribute('data-zalinel-contexto')||'null'):AccesosTerreno.legacy;
  if(!AccesosTerreno.same(scope,AccesosTerreno.sesion()?.asset?.scope))return null;
  const meta=doc.querySelector('.hdr-meta')?.textContent||'';
  const author=meta.match(/Responsable:\s*([^·\n]+)/i)?.[1].trim();
  const equipment=meta.match(/Equipo:\s*([^·\n]+)/i)?.[1].trim();
  const date=file.date?file.date.split('-').reverse().join('/'):'??/??/????';
  const notes=[];
  for(const block of doc.querySelectorAll('[style*="border-left:"]')) {
    if(block.parentElement?.closest('[style*="border-left:"]')) continue;
    const field=pattern=>block.querySelector(pattern)?.textContent.trim()||'';
    const type=field('[style*="font-weight:800"],[style*="font-weight: 800"],[style*="font-weight:700"],[style*="font-weight: 700"]').replace(/^[^\w]+/,'').trim();
    const time=field('[style*="color:#aaa"],[style*="color: #aaa"],[style*="color:#f0b4b4"]')||'??:??';
    const text=field('[style*="white-space:pre-wrap"],[style*="white-space: pre-wrap"]');
    const images=[...block.querySelectorAll('img[src]')].map(img=>img.getAttribute('src')).filter(src=>/^data:image\/(jpeg|png|webp|gif);base64,/i.test(src));
    if(!type || (!text&&!images.length)) continue;
    const by=block.querySelector('[data-autor]')?.getAttribute('data-autor')||author||'Sin autor';
    const badges=[...(block.firstElementChild?.querySelectorAll('span:not([data-autor])')||[])]
      .filter(node=>node.style.borderRadius==='20px')
      .map(node=>normalize(node.textContent));
    const severity=badges.find(v=>groups[1].values.has(v))||'SIN DATO';
    const impact=badges.find(v=>groups[2].values.has(v))||'SIN DATO';
    const tags=[...block.querySelectorAll('[style*="border-radius:20px"]')].map(n=>n.textContent.trim()).join(' · ');
    const safety=[...block.querySelectorAll('[style*="grid-template-columns"] > div')].map(n=>n.textContent.trim()).join('\n');
    notes.push({file,date,type,severity,impact,time,text,by,equipment,tags,safety,id:identifier(type,date,time,text),
      count:images.length,images:photos?images:[],index:notes.length});
  }
  return notes;
}
function begin() {
  job?.abort();
  job=new AbortController();
  return job.signal;
}
async function read(file,signal,photos) {
  const html=await db.readNote(file.name,AbortSignal.any([signal,AbortSignal.timeout(30000)]));
  return parse(file,html,photos);
}
function heading(parent,n) {
  const line=append(parent,'span','','meta');
  append(line,'b',n.type);
  append(line,'span',n.date+' · '+n.time);
  const labels=groups.slice(1).filter(g=>n[g.key]!=='SIN DATO').map(g=>g.values.get(n[g.key]));
  if(labels.length)append(parent,'small',labels.join(' · '),'classification');
  append(parent,'strong',n.by);
  append(parent,'small',n.file.source+' · '+n.id+(n.count?' · Fotos '+n.count:''));
}
function render() {
  const q=search.value.trim().toLowerCase();
  const list=el('list');
  list.replaceChildren();
  let count=0;
  for(const n of messages) {
    if(groups.some(g=>g.selected.size&&!g.selected.has(normalize(n[g.key]))))continue;
    if(q && ![n.by,n.text,n.id,n.type,n.date,n.tags,n.file.source,n.equipment,n.safety].join(' ').toLowerCase().includes(q)) continue;
    count++;
    const button=append(list,'button','','message');
    heading(button,n);
    append(button,'span',n.text||'Registro fotográfico','preview');
    button.onclick=()=>detail(n);
  }
  if(!messages.length&&!failed.length&&!queue.length&&month.value){
    el('status').textContent='Sin mensajes este mes. Puedes elegir otro mes.';
    return;
  }
  el('status').textContent=count+' de '+messages.length+' mensajes cargados'+
    (queue.length?' · Ver más para seguir filtrando':'')+
    (failed.length?' · '+failed.length+' archivos sin leer':'');
}
let currentMessage;
async function detail(n) {
  currentMessage=n;
  if(embedded)el('close').hidden=false;
  el('close').setAttribute('aria-label','Volver al buzón');
  const signal=begin();
  if(el('detail').hidden)scroll=dialog.scrollTop;
  el('files').hidden=true;
  el('detail').hidden=false;
  dialog.scrollTop=0;
  if(embedded)dialog.scrollIntoView({block:'start'});
  const body=el('notes');
  body.replaceChildren();
  heading(body,n);
  append(body,'small',[n.equipment,n.tags].filter(Boolean).join(' · '));
  append(body,'div',n.text);
  if(n.safety) append(body,'p',n.safety);
  append(body,'small',n.file.name);
  el('count').textContent='';
  if(!n.count) return;
  el('count').textContent='Cargando fotos…';
  try {
    const current=(await read(n.file,signal,true))[n.index];
    if(signal.aborted) return;
    if(current?.id!==n.id || current.text!==n.text) throw Error();
    el('count').textContent='';
    for(const src of current.images) {
      const img=append(body,'img','');
      img.alt='Foto de la nota';
      img.src=src;
      img.loading='lazy';
      img.onclick=()=>{
        el('photo').querySelector('img').src=src;
        el('photo').showModal();
      };
    }
  } catch { if(!signal.aborted) el('count').textContent='No se pudieron recuperar las fotos. Actualiza el buzón.'; }
}
async function batch() {
  const signal=begin();
  if(!queue.length) {queue=failed;failed=[];}
  more.hidden=true;
  el('list').inert=true;
  el('status').textContent='Leyendo mensajes…';
  let bytes=0;
  for(let i=0;i<6 && queue.length && bytes<4000000;i++) {
    const file=queue.shift();
    bytes+=file.size||0;
    try {
      const notes=await read(file,signal,false);
      if(signal.aborted) return;
      if(notes===null)continue;
      if(!notes.length) throw Error();
      messages.push(...notes);
    } catch {
      if(signal.aborted) return;
      failed.push(file);
    }
  }
  messages.sort((a,b)=>b.file.date.localeCompare(a.file.date)||b.time.localeCompare(a.time));
  render();
  el('list').inert=false;
  more.hidden=!queue.length&&!failed.length;
  more.textContent=queue.length?'Ver más · '+queue.length+' archivos restantes':'Reintentar archivos sin leer';
}
function filter() {
  messages=[];failed=[];
  queue=files.filter(f=>f.date.startsWith(month.value));
  el('list').replaceChildren();
  batch();
}
function currentMonth(){
  return new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago',year:'numeric',month:'2-digit'});
}
function setMonths(selected){
  const keys=new Set([currentMonth(),selected,...files.map(f=>f.date.slice(0,7))]);
  month.length=1;
  for(const key of [...keys].filter(Boolean).sort().reverse())
    month.add(new Option(new Date(key+'-01T12:00').toLocaleDateString('es-CL',{month:'long',year:'numeric'}),key));
  month.value=selected;
}
async function load(selected=currentMonth()) {
  const signal=begin();
  messages=[];files=[];
  setMonths(selected);
  el('list').replaceChildren();
  more.hidden=true;
  month.disabled=search.disabled=true;
  el('status').textContent='Consultando Dropbox…';
  try {
    if(!db?.hasSession()) throw Error('Enlaza Dropbox desde Inicio para leer el buzón.');
    const results=await db.listNotes();
    if(signal.aborted) return;
    files=results.map(fileInfo).sort((a,b)=>b.stamp.localeCompare(a.stamp));
    setMonths(selected);
    month.disabled=search.disabled=false;
    filter();
  } catch(e) {
    if(!signal.aborted) el('status').textContent=e.name==='Error'?e.message:'Revisa la conexión y actualiza el buzón.';
  }
}
dialog.addEventListener('buzon:abrir',()=>load(),{once:true});
function backToInbox(){
  currentMessage=null;
  if(embedded)el('close').hidden=true;
  el('close').setAttribute('aria-label','Volver a Bitácora');
  job?.abort();
  el('detail').hidden=true;
  el('notes').replaceChildren();
  el('files').hidden=false;
  dialog.scrollTop=scroll;
};
dialog.oncancel=e=>{if(!el('detail').hidden){e.preventDefault();backToInbox();}};
el('close').onclick=()=>currentMessage?backToInbox():!embedded?dialog.close():undefined;
dialog.onclose=()=>{
  backToInbox();
  files=[];messages=[];failed=[];queue=[];
  el('list').replaceChildren();
  search.value='';
};
el('photo').querySelector('button').onclick=()=>el('photo').close();
el('photo').onclose=()=>el('photo').querySelector('img').removeAttribute('src');
month.onchange=filter;
search.oninput=render;
el('refresh').onclick=()=>{if(currentMessage)backToInbox();load(month.value)};
more.onclick=batch;
})();

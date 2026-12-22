// Sesion compartida de ZALINEL Terreno. Solo la portada gestiona el enlace.
window.ZalinelDropbox = (() => {
const DROPBOX_APP_KEY = 'orn7tf5m78w9p6p';
const DROPBOX_REDIRECT_URI = 'https://mrkingame.github.io/bitacora-zalinel/';
const DROPBOX_SCOPE = 'account_info.read files.content.write files.content.read files.metadata.read';
const DROPBOX_PATH  = '/ZALINEL SUITE/data/bitacora';
const DBX_REFRESH_KEY = 'zalinel_dropbox_refresh_token';
const DBX_ACCESS_KEY = 'zalinel_dropbox_access_token';
const DBX_EXPIRES_KEY = 'zalinel_dropbox_access_expires_at';
const DBX_CODE_VERIFIER_KEY = 'zalinel_dropbox_code_verifier';
const DBX_OAUTH_STATE_KEY = 'zalinel_dropbox_oauth_state';

function getDropboxRefreshToken() {
  try { return localStorage.getItem(DBX_REFRESH_KEY) || ''; } catch(e) { return ''; }
}
function getDropboxAccessTokenStored() {
  try { return localStorage.getItem(DBX_ACCESS_KEY) || ''; } catch(e) { return ''; }
}
function getDropboxAccessExpiry() {
  try { return Number(localStorage.getItem(DBX_EXPIRES_KEY) || '0') || 0; } catch(e) { return 0; }
}
function isDropboxLinked() {
  return !!getDropboxRefreshToken();
}
function clearDropboxTokens() {
  AccesosTerreno.salir();
  try {
    localStorage.removeItem(DBX_REFRESH_KEY);
    localStorage.removeItem(DBX_ACCESS_KEY);
    localStorage.removeItem(DBX_EXPIRES_KEY);
    localStorage.removeItem(DBX_CODE_VERIFIER_KEY);
    localStorage.removeItem(DBX_OAUTH_STATE_KEY);
  } catch(e) {}
}
function randomPkceString(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += chars[bytes[i] % chars.length];
  return out;
}
function bytesToBase64Url(bytes) {
  const raw = String.fromCharCode(...bytes);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/,'');
}
async function sha256Base64Url(input) {
  const enc = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return bytesToBase64Url(new Uint8Array(digest));
}
async function startDropboxAuth() {
  if (location.origin + new URL('./', location.href).pathname !== DROPBOX_REDIRECT_URI)
    throw new Error('Abre la portada publicada para enlazar Dropbox.');
  const verifier = randomPkceString(64);
  const state = randomPkceString(24);
  const challenge = await sha256Base64Url(verifier);
  localStorage.setItem(DBX_CODE_VERIFIER_KEY, verifier);
  localStorage.setItem(DBX_OAUTH_STATE_KEY, state);
  const url = new URL('https://www.dropbox.com/oauth2/authorize');
  url.searchParams.set('client_id', DROPBOX_APP_KEY);
  url.searchParams.set('redirect_uri', DROPBOX_REDIRECT_URI);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('token_access_type', 'offline');
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('state', state);
  url.searchParams.set('scope', DROPBOX_SCOPE);
  window.location.href = url.toString();
}

async function authorize(body) {
  body.client_id = DROPBOX_APP_KEY;
  const previous = getDropboxRefreshToken();
  const resp = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method:'POST', body:new URLSearchParams(body), signal:AbortSignal.timeout(20000)
  });
  const data = await resp.json();
  if (data.error === 'invalid_grant' || resp.status === 401)
    throw new Error('Autorización vencida. Vuelve a enlazar Dropbox.');
  const linking = body.grant_type === 'authorization_code';
  if (!resp.ok || !data.access_token || (linking && !data.refresh_token))
    throw new Error('No se pudo autorizar Dropbox. Reintenta.');
  if (previous !== getDropboxRefreshToken()) throw new Error('Cambió la sesión. Reintenta.');
  localStorage.removeItem(DBX_EXPIRES_KEY);
  if (linking) {AccesosTerreno.salir();localStorage.setItem(DBX_REFRESH_KEY, data.refresh_token);}
  localStorage.setItem(DBX_ACCESS_KEY, data.access_token);
  localStorage.setItem(DBX_EXPIRES_KEY, String(Date.now() + Number(data.expires_in || 0)*1000));
  return data.access_token;
}

async function finishLink() {
  const params = new URLSearchParams(location.search);
  if (!params.has('code') && !params.has('error')) return;
  history.replaceState(null, '', location.pathname);
  const verifier = localStorage.getItem(DBX_CODE_VERIFIER_KEY);
  if (!verifier || !params.get('state') || params.get('state') !== localStorage.getItem(DBX_OAUTH_STATE_KEY))
    throw new Error('Reinicia el enlace desde este navegador.');
  localStorage.removeItem(DBX_CODE_VERIFIER_KEY);
  localStorage.removeItem(DBX_OAUTH_STATE_KEY);
  if (params.has('error') || !params.get('code')) throw new Error('Autorización cancelada.');
  await authorize({grant_type:'authorization_code',code:params.get('code'),
    code_verifier:verifier,redirect_uri:DROPBOX_REDIRECT_URI});
}

let refreshing;
async function request(url, options) {
  const refresh_token = getDropboxRefreshToken();
  if (!refresh_token) throw new Error('Enlaza Dropbox desde Inicio.');
  let token = getDropboxAccessExpiry() > Date.now()+60000 && getDropboxAccessTokenStored();
  for (let attempt=0; attempt<2; attempt++) {
    if (!token) {
      refreshing ||= authorize({grant_type:'refresh_token',refresh_token}).finally(() => refreshing=null);
      token = await refreshing;
    }
    if (refresh_token !== getDropboxRefreshToken()) throw new Error('Cambió la sesión. Reintenta.');
    const resp = await fetch(url, {...options,method:'POST',
      headers:{...options.headers, Authorization:'Bearer '+token}});
    if(refresh_token!==getDropboxRefreshToken())throw Error('Cambió la cuenta de Dropbox.');
    if (resp.status !== 401) return resp;
    token = '';
  }
  throw new Error('Vuelve a enlazar Dropbox desde Inicio.');
}

async function checkFolder() {
  const resp = await request('https://api.dropboxapi.com/2/files/get_metadata', {
    headers:{'Content-Type':'application/json'}, body:JSON.stringify({path:DROPBOX_PATH}),
    signal:AbortSignal.timeout(30000)
  });
  if (resp.status === 409) throw new Error('Revisa la cuenta y la carpeta data/bitacora.');
  if (resp.status === 403) throw new Error('Revisa los permisos de Dropbox.');
  if (!resp.ok || (await resp.json())['.tag'] !== 'folder')
    throw new Error('No se pudo verificar la carpeta. Reintenta.');
}

async function uploadNote(filename, content, {overwrite=false}={}) {
  await writeAccess('bitacora',overwrite);
  if (!filename || /[\\/]/.test(filename)) throw new Error('Nombre de archivo inválido.');
  const resp = await request('https://content.dropboxapi.com/2/files/upload', {
    headers:{'Content-Type':'application/octet-stream',
      'Dropbox-API-Arg': JSON.stringify({path:DROPBOX_PATH+'/'+filename,
        mode:overwrite?'overwrite':'add',autorename:!overwrite,mute:false})},
    body:content
  });
  if (!resp.ok) throw new Error('Dropbox rechazó la subida ('+resp.status+').');
  const data = await resp.json();
  const path = data.path_display || data.path_lower;
  if (!data.name || /[\\/]/.test(data.name) || !path ||
      path.toLowerCase() !== (DROPBOX_PATH+'/'+data.name).toLowerCase() ||
      (overwrite && data.name.toLowerCase() !== filename.toLowerCase()))
    throw new Error('Destino sin confirmar.');
  return {ok:true,method:'dropbox',name:data.name,path};
}

const production = '/ZALINEL SUITE/data/produccion';
const turnFile = /^produccion_turno_[^/\\]+\.json$/i;
const noteFile = /^BIT_[^/\\]+\.html$/i;
function checkRead(resp) {
  if (resp.status === 409) throw new Error('No se encontró la carpeta o el archivo. Actualiza el listado.');
  if (resp.status === 403) throw new Error('Sin permiso de lectura. Revisa Dropbox en Inicio.');
  if (!resp.ok) throw new Error('Error de lectura en Dropbox ('+resp.status+').');
}
async function listFiles(path, pattern) {
  const files = new Map();
  let cursor;
  do {
    const resp = await request('https://api.dropboxapi.com/2/files/list_folder'+(cursor?'/continue':''), {
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(cursor ? {cursor} : {path}),
      signal:AbortSignal.timeout(30000)
    });
    checkRead(resp);
    const page = await resp.json();
    for (const entry of page.entries) {
      if (entry['.tag']==='file' && pattern.test(entry.name))
        files.set(entry.name, {name:entry.name, modified:entry.server_modified, size:entry.size,rev:entry.rev});
    }
    cursor = page.has_more ? page.cursor : null;
  } while (cursor);
  return [...files.values()];
}
async function readFile(folder,pattern,name,signal) {
  if (typeof name!=='string' || !pattern.test(name)) throw new Error('Nombre de archivo inválido.');
  const arg = JSON.stringify({path:folder+'/'+name})
    .replace(/[^\x20-\x7e]/g, c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  const resp = await request('https://content.dropboxapi.com/2/files/download', {
    headers:{'Dropbox-API-Arg':arg}, signal:signal || AbortSignal.timeout(30000)
  });
  checkRead(resp);
  return resp;
}

const maintenance='/ZALINEL SUITE/data/cronograma';
const bundleFile=/^cronograma[^/\\]*bundle[^/\\]*\.json$/i;
// La revisión procede de la misma respuesta que los datos, nunca del listado.
async function scheduleSnapshot(name){
  const response=await readFile(maintenance,bundleFile,name);
  const meta=JSON.parse(response.headers.get('Dropbox-API-Result')||'{}');
  const text=await response.text();
  const path=maintenance+'/'+name;
  const rev=meta.path_lower===path.toLowerCase()?meta.rev:null;
  return {name,rev,modified:meta.server_modified,text,doc:JSON.parse(text.replace(/^\uFEFF/,''))};
}
// Comprobar el padrón vigente antes de ejecutar tareas o eliminar pedidos.
async function verifyAssetPermission(key,required){
  if(moduleKey!==key||!active)throw Error('Abre el módulo desde Inicio.');
  const {level,usuario}=await checkAccess(key);
  if(level!==required)throw Error('Tu perfil no permite esta acción.');
  const doc=await AccesosTerreno.registro(request);
  const row=doc.usuarios.find(u=>u.id===usuario.id&&u.estado==='Activo');
  const asset=(await catalogo()).find(a=>AccesosTerreno.same(a.scope,usuario.asset.scope));
  if(!row||row.credencial?.sal!==usuario.revision||row.nombre!==usuario.nombre||
     !asset?.allowed.includes(key)||AccesosTerreno.assignments(row)[asset.id]?.[key]!==required)
    throw Error('El perfil cambió. Actualiza el acceso desde Inicio.');
  await checkAccess(key);
  return usuario;
}
async function commitSchedule(snapshot,next){
  const usuario=await verifyAssetPermission('cronograma','Ejecución');
  const {name,rev,text}=snapshot;
  const original=JSON.parse(text.replace(/^\uFEFF/,''));
  const same=c=>AccesosTerreno.same(c,usuario.asset.scope);
  if([original.cron?.contexto,original.exec?.contexto,next.cron?.contexto,next.exec?.contexto].some(c=>c&&!same(c)))
    throw Error('El archivo contiene contextos incompatibles.');
  if(!rev||!bundleFile.test(name)||!same(original.contexto)||!same(next.contexto)||
     original.record_type!=='zal_cronograma_bundle'||original.record_type!==next.record_type||
     original.cron.record_id!==next.cron.record_id||next.exec.cronograma_ref!==next.cron.record_id)
    throw Error('Revisa el activo o actualiza el cronograma. Falta una revisión válida.');
  const rows=original.exec.ejecuciones,updated=next.exec.ejecuciones,added=updated.at(-1);
  if(updated.length!==rows.length+1||JSON.stringify(updated.slice(0,-1))!==JSON.stringify(rows)||
     !added?.ejecucion_id||!same(added.contexto)||added.ejecutado_por!==usuario.nombre||
     !original.cron.tareas.some(t=>t.id===added.tarea_id&&(!t.contexto||same(t.contexto)))||
     rows.some(r=>r.ejecucion_id===added.ejecucion_id||(r.tarea_id===added.tarea_id&&r.fecha===added.fecha)))
    throw Error('Ejecución repetida o historial incompatible.');
  const before=original.cron.tareas,after=next.cron.tareas;
  const changed=before.filter((t,i)=>JSON.stringify(t)!==JSON.stringify(after[i]));
  if(before.length!==after.length||changed.length!==1||changed[0].id!==added.tarea_id||
     before.some((t,i)=>t.id!==after[i].id)||before.filter(t=>t.id===added.tarea_id).length!==1)
    throw Error('La ejecución solo puede actualizar una tarea existente.');
  const task=changed[0];
  if(task.estado==='cancelado'||task.estado==='realizado'||task.estado==='ejecutado'||task.tipo==='evento-op-suite'||
     task.operation_event_ref||String(task.origen||'').startsWith('operation_suite_evento_'))
    throw Error('La tarea no admite ejecución móvil.');
  const path=maintenance+'/'+name;
  const body=JSON.stringify(next,null,2);
  const arg=JSON.stringify({path,mode:{'.tag':'update',update:rev},autorename:false,strict_conflict:true})
    .replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  const uncertain='Guardado sin confirmar. Actualiza y comprueba el historial antes de reintentar.';
  let response;
  try{
    response=await request('https://content.dropboxapi.com/2/files/upload',{
      headers:{'Content-Type':'application/octet-stream','Dropbox-API-Arg':arg},body,signal:AbortSignal.timeout(30000)
    });
  }catch{throw Error(uncertain)}
  if(response.status===409)throw Error('Dropbox rechazó el cambio. Actualiza el cronograma y revisa la tarea.');
  if(!response.ok)throw Error(uncertain);
  try{
    const meta=await response.json();
    if(!meta.rev||meta.path_lower!==path.toLowerCase())throw Error();
    const confirmed=await scheduleSnapshot(name);
    if(confirmed.rev!==meta.rev||confirmed.text!==body)throw Error();
    return confirmed;
  }catch{throw Error(uncertain)}
}
const folder='/ZALINEL SUITE/data/programa';
const program=/^programa__activo__zh780l-40__\d{4}-\d\d__pedidos\.json$/i;
const listPrograms=()=>listFiles(folder,/^programa__activo__zh780l-40__\d{4}-\d\d__pedidos[^/\\]*\.json$/i);
async function saveProgram(name,text,rev,action){
  await writeAccess('programa');
  if(action==='eliminar'||action==='anular'){
    if(!rev)throw Error('Actualiza el pedido antes de anularlo o eliminarlo.');
    await verifyAssetPermission('programa','Edición');
  }
  if(!AccesosTerreno.same(JSON.parse(text).contexto,active.asset.scope))throw Error('Programa de otro activo.');
  if(!program.test(name)) throw Error('Archivo de programa inválido.');
  const path=folder+'/'+name;
  const mode=rev?{'.tag':'update',update:rev}:'add';
  const resp=await request('https://content.dropboxapi.com/2/files/upload',{
    headers:{'Content-Type':'application/octet-stream','Dropbox-API-Arg':JSON.stringify({path,mode,autorename:false,strict_conflict:true})},
    body:text,signal:AbortSignal.timeout(30000)
  });
  if(resp.status===409) throw Error('El programa cambió. Actualiza antes de volver a editar.');
  checkRead(resp);
  const result=await resp.json();
  if(!result.rev||result.path_lower!==path.toLowerCase())throw Error('Guardado sin confirmar.');
  const verified=await readFile(folder,program,name);
  if(await verified.text()!==text)throw Error('El programa cambió tras guardar.');
  return result.rev;
}
let active, session, moduleKey;
async function checkAccess(key) {
  const token=getDropboxRefreshToken();
  const usuario=AccesosTerreno.sesion();
  const level=AccesosTerreno.nivel(usuario,key);
  if(!usuario?.asset||!token||token!==getDropboxRefreshToken()||level==='Sin acceso'||
    (active&&(active.id!==usuario.id||active.revision!==usuario.revision||!AccesosTerreno.same(active.asset.scope,usuario.asset.scope)||session!==token||level!==AccesosTerreno.nivel(active,key))))
    throw Error('Acceso no disponible. Verifica tus permisos en Inicio.');
  if(['programa','turnos','pulse'].includes(key)&&!AccesosTerreno.same(usuario.asset.scope,AccesosTerreno.legacy))
    throw Error('Este módulo requiere ZH780L-40.');
  active=usuario;session=token;moduleKey=key;
  return {level,usuario};
}
async function writeAccess(key,overwrite){
  if(!active||moduleKey!==key)throw Error('Verifica tu acceso en Inicio.');
  const {level}=await checkAccess(key);
  if(key==='programa'?level!=='Edición':!(level==='Total'||(level==='Registro'&&!overwrite)))
    throw Error('Tu perfil no permite esta acción.');
}
async function catalogo(){
  const read=async name=>JSON.parse((await (await readFile('/ZALINEL SUITE/config',/^(activos|contextos)\.json$/,name)).text()).replace(/^\uFEFF/,''));
  const [assets,contexts]=await Promise.all([read('activos.json'),read('contextos.json')]);
  return AccesosTerreno.catalog(assets,contexts);
}
async function abrirAlta(pin){
  const path='/ZALINEL SUITE/data/usuarios/usuarios.json';
  const A=AccesosTerreno;
  const token=getDropboxRefreshToken();
  const resp=await request('https://content.dropboxapi.com/2/files/download',{
    headers:{'Dropbox-API-Arg':JSON.stringify({path})},signal:AbortSignal.timeout(20000)});
  if(!resp.ok)throw Error('No se pudo consultar el padrón de Terreno.');
  const rev=JSON.parse(resp.headers.get('Dropbox-API-Result')||'{}').rev;
  if(!rev)throw Error('Dropbox no informó la revisión del padrón.');
  const doc=A.validarRegistro(await resp.json());
  if(!await A.validarAdmin(doc.alta_admin,pin))throw Error('Clave de administrador incorrecta.');
  const expires=Date.now()+300000;
  let used=false;
  const save=async ({nombre,usuario,password,permisos,legacy})=>{
    usuario=A.normalize(usuario);
    nombre=nombre.trim();
    if(!nombre||!usuario)throw Error('Completa el nombre y el usuario.');
    if(doc.usuarios.some(u=>u.usuario===usuario))throw Error('Ese usuario ya existe.');
    if(legacy&&doc.notas_anteriores_id)throw Error('Las notas anteriores ya tienen titular.');
    const credencial=await A.crearClave(password);
    const row=A.guardar({id:crypto.randomUUID(),usuario,nombre,credencial},'Activo',permisos);
    const next={...doc,version:3,usuarios:[...doc.usuarios,row]};
    if(legacy)next.notas_anteriores_id=row.id;
    const body=JSON.stringify(A.validarRegistro(next),null,2)+'\n';
    if(used||Date.now()>expires||token!==getDropboxRefreshToken())
      throw Error('Vuelve a validar la clave de administrador.');
    used=true;
    const upload=await request('https://content.dropboxapi.com/2/files/upload',{
      headers:{'Content-Type':'application/octet-stream','Dropbox-API-Arg':JSON.stringify({
        path,mode:{'.tag':'update',update:rev},autorename:false,strict_conflict:true
      })},body,signal:AbortSignal.timeout(30000)});
    if(upload.status===409)throw Error('Conflicto al guardar. Revisa el padrón y vuelve a abrir Crear usuario.');
    if(!upload.ok)throw Error('Dropbox rechazó el guardado. Revisa el permiso de edición.');
    const result=await upload.json();
    if(!result.rev||result.path_lower!==path.toLowerCase()||token!==getDropboxRefreshToken())
      throw Error('Guardado sin confirmar. Revisa Usuarios y permisos.');
    const verified=await A.registro(request);
    if(!verified.usuarios.some(u=>u.id===row.id&&u.usuario===usuario&&u.credencial?.hash===credencial.hash))
      throw Error('Alta sin confirmar. Revisa Usuarios y permisos.');
    return usuario;
  };
  save.catalogo=await catalogo();
  save.hasOwner=!!doc.notas_anteriores_id;
  return save;
}
return Object.freeze({
  abrirAlta,
  checkAccess, registro:async()=>{
    const [doc,catalogoTerreno]=await Promise.all([AccesosTerreno.registro(request),catalogo()]);
    return {...doc,catalogoTerreno};
  },
  listPrograms,saveProgram,readProgram:async name=>(await readFile(folder,program,name)).text(),
  listSchedules:()=>listFiles(maintenance,bundleFile),
  scheduleSnapshot,commitSchedule,
  readSchedule:async name=>(await scheduleSnapshot(name)).doc,
  listTurns:()=>listFiles(production,turnFile),
  readTurn:async (name,signal)=>(await readFile(production,turnFile,name,signal)).json(),
  listNotes:()=>listFiles(DROPBOX_PATH,noteFile),
  readNote:async (name,signal)=>(await readFile(DROPBOX_PATH,noteFile,name,signal)).text(),
  hasSession:isDropboxLinked, link:startDropboxAuth, finishLink,
  unlink:clearDropboxTokens, checkFolder, uploadNote});
})();

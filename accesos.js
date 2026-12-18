// Política funcional de Terreno. Los permisos efectivos de archivos pertenecen a Dropbox.
window.AccesosTerreno = (() => {
  const modulos = {
    bitacora:['Sin acceso','Lectura','Registro','Total'],
    turnos:['Sin acceso','Lectura'],
    pulse:['Sin acceso','Lectura'],
    programa:['Sin acceso','Lectura','Edición']
  };
  const estados = ['Pendiente','Activo','Suspendido'];
  function validarPersona({id,nombre,correo}) {
    if(typeof id!=='string'||!/^dbid:[A-Za-z0-9_-]{8,120}$/.test(id)||
       typeof nombre!=='string'||!nombre.trim()||nombre.length>200||
       typeof correo!=='string'||!/^[^\s@]+@[^\s@]+$/.test(correo)||correo.length>254)
      throw Error('Identidad de Dropbox inválida.');
    return {id,nombre:nombre.trim(),correo:correo.toLowerCase()};
  }
  function validarRegistro(doc){
    if(doc?.record_type!=='terreno_usuarios'||doc.record_id!=='terreno-global'||
       doc.version!==1||typeof doc.administrador!=='string'||!/^[^\s@]+@[^\s@]+$/.test(doc.administrador)||!Array.isArray(doc.usuarios))
      throw Error('Padrón de Terreno incompatible.');
    const ids=new Set(), mails=new Set([doc.administrador]);
    for(const u of doc.usuarios){
      const person=validarPersona(u);
      if(u.administrador!==undefined||ids.has(u.id)||mails.has(person.correo)||u.correo!==person.correo)
        throw Error('Identidad duplicada o sin normalizar.');
      ids.add(u.id);mails.add(u.correo);
      guardar(u,u.estado,u.permisos);
    }
    return doc;
  }
  function identidad(perfil) {
    if (perfil?.email_verified !== true || !perfil.account_id || !perfil.email?.trim())
      throw Error('Verifica tu correo en Dropbox antes de continuar.');
    const correo = perfil.email.trim().toLowerCase();
    return validarPersona({id:perfil.account_id, correo, nombre:perfil.name?.display_name || correo});
  }
  function solicitud(persona) {
    return {...persona, estado:'Pendiente', permisos:{}, solicitud:new Date().toISOString()};
  }
  function buscar(usuarios, persona) {
    const filas = usuarios.filter(u => u.id === persona.id);
    if (filas.length > 1 || (filas.length && filas[0].correo !== persona.correo))
      throw Error('La cuenta requiere revisión del administrador.');
    return filas[0];
  }
  function nivel(usuario, modulo) {
    const valor = usuario?.permisos?.[modulo];
    return usuario?.estado === 'Activo' && Object.hasOwn(modulos,modulo) &&
      modulos[modulo].includes(valor) ? valor : 'Sin acceso';
  }
  function guardar(usuario, estado, permisos) {
    if (!estados.includes(estado)) throw Error('Estado desconocido.');
    const validos = {};
    for (const [clave, opciones] of Object.entries(modulos)) {
      if (!opciones.includes(permisos[clave])) throw Error('Permiso inválido.');
      validos[clave] = permisos[clave];
    }
    if (estado === 'Activo' && Object.values(validos).every(v=>v==='Sin acceso'))
      throw Error('Asigna al menos un módulo antes de activar.');
    return {...usuario, estado, permisos:validos, actualizado:new Date().toISOString()};
  }
  // request es el cliente autenticado de dropbox-core. Nunca recibe la contraseña.
  async function consultar(request) {
    const post = (ruta,options) => request('https://'+ruta,{...options,signal:AbortSignal.timeout(20000)});
    const perfil = await post('api.dropboxapi.com/2/users/get_current_account',
      {headers:{'Content-Type':'application/json'},body:'null'});
    if (!perfil.ok) throw Error('Pulsa Volver a enlazar para autorizar tu identidad en Dropbox.');
    const persona = identidad(await perfil.json());
    const path = '/ZALINEL SUITE/data/usuarios/usuarios.json';
    const resp = await post('content.dropboxapi.com/2/files/download',
      {headers:{'Dropbox-API-Arg':JSON.stringify({path})}});
    if (!resp.ok) throw Error('No se pudo leer el registro de usuarios.');
    const registro = validarRegistro(await resp.json());
    if(persona.correo===registro.administrador) return {persona,usuario:{...persona,administrador:true,estado:'Activo',
      permisos:{bitacora:'Total',turnos:'Lectura',pulse:'Lectura',programa:'Edición'}}};
    if (!Array.isArray(registro.usuarios)) throw Error('Registro inválido.');
    return {persona, usuario:buscar(registro.usuarios,persona) || null};
  }
  // Una solicitud nunca contiene permisos ni modifica el padrón administrativo.
  async function solicitar(request) {
    const {persona,usuario}=await consultar(request);
    if (usuario) return {estado:usuario.estado,usuario,persona};
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(persona.id));
    const key=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    const path='/ZALINEL SUITE/data/usuarios/solicitudes/'+key+'.json';
    const body=JSON.stringify({record_type:'terreno_solicitud',record_id:persona.id,...persona,solicitud:new Date().toISOString()});
    const resp=await request('https://content.dropboxapi.com/2/files/upload',{
      headers:{'Content-Type':'application/octet-stream','Dropbox-API-Arg':JSON.stringify({
        path,mode:'add',autorename:false,strict_conflict:true
      })},body,signal:AbortSignal.timeout(20000)
    });
    if (resp.status===403 || resp.status===409) {
      const reason=(await resp.json()).error_summary || '';
      if(reason.includes('no_write_permission') || reason.includes('no_access'))
        return {estado:'Sin enviar',persona};
      if(reason.startsWith('path/conflict/file/'))return {estado:'Solicitud existente',persona};
    }
    if(!resp.ok)return {estado:'Sin enviar',persona};
    const saved=await resp.json();
    if(!saved.rev || saved.path_lower!==path.toLowerCase())throw Error('Solicitud sin confirmar.');
    return {estado:'Pendiente',persona};
  }
  return {validarRegistro,validarPersona,modulos, estados, identidad, solicitud, buscar, nivel, guardar, consultar, solicitar};
})();

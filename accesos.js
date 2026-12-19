// Política funcional de Terreno. Los permisos efectivos de archivos pertenecen a Dropbox.
window.AccesosTerreno = (() => {
  const modulos = {
    bitacora:['Sin acceso','Lectura','Registro','Total'],
    turnos:['Sin acceso','Lectura'],
    pulse:['Sin acceso','Lectura'],
    programa:['Sin acceso','Lectura','Edición'],
    cronograma:['Sin acceso','Lectura']
  };
  const estados = ['Pendiente','Activo','Suspendido'];
  function nivel(usuario, modulo) {
    const valor = usuario?.permisos?.[modulo];
    return usuario?.estado === 'Activo' && Object.hasOwn(modulos,modulo) &&
      modulos[modulo].includes(valor) ? valor : 'Sin acceso';
  }
  function guardar(usuario, estado, permisos) {
    if (!estados.includes(estado)) throw Error('Estado desconocido.');
    const validos = {};
    for (const [clave, opciones] of Object.entries(modulos)) {
      if (clave==='cronograma' && permisos[clave]===undefined) {validos[clave]='Sin acceso';continue;}
      if (!opciones.includes(permisos[clave])) throw Error('Permiso inválido.');
      validos[clave] = permisos[clave];
    }
    if (estado === 'Activo' && Object.values(validos).every(v=>v==='Sin acceso'))
      throw Error('Asigna al menos un módulo antes de activar.');
    return {...usuario, estado, permisos:validos, actualizado:new Date().toISOString()};
  }
  // Las cuentas de Terreno son independientes del enlace de almacenamiento.
  const normalize=value=>String(value||'').trim().toLowerCase();
  const sessionKey='zalinel_terreno_prod_sesion_v2';
  function validarRegistro(doc){
    if(doc?.record_type!=='terreno_usuarios'||doc.record_id!=='terreno-global'||
       ![1,2].includes(doc.version)||!Array.isArray(doc.usuarios)||!doc.administrador)
      throw Error('Padrón de Terreno incompatible.');
    const ids=new Set(),names=new Set();
    for(const u of doc.usuarios){
      if(!u.id||ids.has(u.id)||!u.nombre)throw Error('Usuario incompleto o repetido.');
      ids.add(u.id);
      if(u.usuario){
        if(!/^[a-z0-9._-]{1,64}$/.test(u.usuario)||names.has(u.usuario))
          throw Error('El usuario ya existe o contiene caracteres inválidos.');
        names.add(u.usuario);
        if(u.credencial?.algoritmo!=='PBKDF2-SHA256'||u.credencial.iteraciones!==600000||
           !u.credencial.sal||!u.credencial.hash)throw Error('Configura una contraseña para el usuario.');
      }
      guardar(u,u.estado,u.permisos);
    }
    if(doc.notas_anteriores_id&&!ids.has(doc.notas_anteriores_id))throw Error('Revisa el titular de las notas anteriores.');
    return doc;
  }
  const encode=bytes=>btoa(String.fromCharCode(...bytes));
  async function derivar(password,salt){
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
    const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,256);
    return encode(new Uint8Array(bytes));
  }
  async function crearClave(password){
    if(!password.trim())throw Error('Escribe una contraseña personal.');
    const salt=crypto.getRandomValues(new Uint8Array(16));
    return {algoritmo:'PBKDF2-SHA256',iteraciones:600000,sal:encode(salt),hash:await derivar(password,salt)};
  }
  function perfil(doc,u){
    return {id:u.id,usuario:u.usuario,nombre:u.nombre,estado:u.estado,permisos:u.permisos,
      notasAnteriores:doc.notas_anteriores_id===u.id,revision:u.credencial.sal};
  }
  async function ingresar(doc,name,password){
    const user=doc.usuarios.find(u=>u.usuario&&u.usuario===normalize(name)&&u.estado==='Activo');
    if(!user||await derivar(password,Uint8Array.from(atob(user.credencial.sal),c=>c.charCodeAt(0)))!==user.credencial.hash)
      throw Error('Usuario o contraseña incorrectos, o cuenta inactiva.');
    return perfil(doc,user);
  }
  function recordar(user){
    localStorage.setItem(sessionKey,JSON.stringify({...user,verificado:Date.now()}));
  }
  function sesion(){
    try{
      const u=JSON.parse(localStorage.getItem(sessionKey));
      return u?.id&&u.usuario&&u.estado==='Activo'&&u.revision?u:null;
    }catch{return null}
  }
  function salir(){localStorage.removeItem(sessionKey)}
  async function registro(request){
    const path='/ZALINEL SUITE/data/usuarios/usuarios.json';
    const resp=await request('https://content.dropboxapi.com/2/files/download',{
      headers:{'Dropbox-API-Arg':JSON.stringify({path})},signal:AbortSignal.timeout(20000)});
    if(!resp.ok)throw Error('No se pudo leer usuarios.json. Revisa el enlace de Dropbox.');
    return validarRegistro(await resp.json());
  }
  async function validarAdmin(c,pin){
    if(c?.algoritmo!=='PBKDF2-SHA256'||c.iteraciones!==600000||!c.sal||!c.hash)
      throw Error('Falta configurar la clave de administrador en la Suite.');
    return await derivar(pin,Uint8Array.from(atob(c.sal),v=>v.charCodeAt(0)))===c.hash;
  }
  return {validarAdmin,validarRegistro,modulos,estados,nivel,guardar,normalize,crearClave,ingresar,perfil,
    sessionKey,recordar,sesion,salir,registro};
})();

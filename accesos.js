// Política funcional de Terreno. Los permisos efectivos de archivos pertenecen a Dropbox.
window.AccesosTerreno = (() => {
  const modulos = {
    bitacora:['Sin acceso','Lectura','Registro','Total'],
    turnos:['Sin acceso','Lectura'],
    pulse:['Sin acceso','Lectura'],
    programa:['Sin acceso','Lectura','Edición'],
    cronograma:['Sin acceso','Lectura','Ejecución']
  };
  const estados = ['Pendiente','Activo','Suspendido'];
  function nivel(usuario, modulo) {
    const valor = usuario?.permisos?.[modulo];
    return usuario?.estado === 'Activo' && Object.hasOwn(modulos,modulo) &&
      modulos[modulo].includes(valor) ? valor : 'Sin acceso';
  }
  const base='zh780l-40', none='Sin acceso';
  const fields=['cliente_id','planta_id','area_id','proceso_id','activo_id'];
  const legacy={cliente_id:'quipasur',planta_id:'san_bernardo',area_id:'galpon_zh780l',proceso_id:'fabricacion_mangas',activo_id:base,nivel:'activo'};
  const same=(a,b)=>fields.every(k=>a?.[k]&&a[k]===b?.[k]);
  const empty=()=>Object.fromEntries(Object.keys(modulos).map(k=>[k,none]));
  function catalog(doc,ctx){
    const known=new Set(),result=[];
    for(const a of doc.activos){
      if(!['activo','experimental'].includes(a.estado))continue;
      const id=a.activo_id;
      if(!id||known.has(id)||!fields.every(k=>typeof a[k]==='string'&&a[k])||!Array.isArray(a.modulos_habilitados))
        throw Error('Revisa los identificadores del catálogo de activos.');
      known.add(id);
      const parent=ctx.contextos.find(c=>c.contexto_id===a.contexto_id);
      if(!parent||fields.slice(0,4).some(k=>parent[k]!==a[k]))throw Error('Contexto incompatible con '+id);
      if(!['activo','experimental'].includes(parent.estado))continue;
      const names=['cliente','planta'].map(k=>ctx[k+'s'].find(c=>c[k+'_id']===a[k+'_id'])?.nombre||a[k+'_id']);
      const hierarchyLabels={};
      for(const [i,kind] of ['cliente','planta','area','proceso'].entries()){
        const row=(ctx[kind+'s']||[]).find(c=>c[kind+'_id']===a[kind+'_id']&&fields.slice(0,i).every(k=>c[k]===undefined||c[k]===a[k]));
        hierarchyLabels[kind]=row?.nombre||a[kind+'_id'];
      }
      const scope={...Object.fromEntries(fields.map(k=>[k,a[k]])),nivel:'activo'};
      const allowed=Object.keys(modulos).filter(k=>['bitacora','cronograma'].includes(k)?
        a.modulos_habilitados.includes(k):same(scope,legacy)&&a.modulos_habilitados.includes('operation_suite'));
      if(allowed.length)result.push({id,scope,allowed,hierarchyLabels,site:names.join(' · '),name:(a.nombre||id)+(a.estado==='experimental'?' · Experimental':'')});
    }
    if(!result.length)throw Error('No hay activos habilitados para Terreno.');
    return result;
  }
  const assignments=u=>u.permisos_por_activo??{[base]:u.permisos};
  const permitted=(a,p)=>Object.fromEntries(Object.keys(modulos).map(k=>[k,
    a.allowed.includes(k)&&modulos[k].includes(p?.[k])?p[k]:none]));
  function guardar(usuario,estado,map){
    if(!estados.includes(estado)||!map||typeof map!=='object'||Array.isArray(map))throw Error('Perfil inválido.');
    let enabled=false;
    const validos=Object.fromEntries(Object.entries(map).map(([id,p])=>{
      if(!id||!p||typeof p!=='object')throw Error('Revisa los permisos por activo.');
      const values=empty();
      for(const [key,levels] of Object.entries(modulos)){
        if(key==='cronograma'&&p[key]===undefined)continue;
        if(!levels.includes(p[key]))throw Error('Permiso inválido para '+id);
        values[key]=p[key];
        if(p[key]!==none)enabled=true;
      }
      return [id,values];
    }));
    if(estado==='Activo'&&!enabled)throw Error('Habilita un activo con al menos un módulo.');
    return {...usuario,estado,permisos:validos[base]||empty(),permisos_por_activo:validos,actualizado:new Date().toISOString()};
  }
  function editor(host,assets,user){
    host.replaceChildren();
    const map=assignments(user),rows=[];
    const missing=Object.keys(map).filter(id=>!assets.some(a=>a.id===id));
    if(missing.length){
      const warning=document.createElement('p');
      warning.textContent='Fuera del catálogo activo. Se conservarán sus permisos al guardar · '+missing.join(', ');
      host.append(warning);
    }
    const labels={bitacora:'Bitácora',turnos:'Visor turno · Ficha',pulse:'Visor turno · Indicadores',programa:'Programa',cronograma:'Cronograma'};
    for(const a of assets){
      const group=document.createElement('fieldset');
      group.style.cssText='min-width:0;border:1px solid #42516a;border-radius:10px;margin:8px 0;padding:12px;display:grid;gap:9px';
      const title=document.createElement('label'),on=document.createElement('input');
      on.type='checkbox';on.checked=Object.hasOwn(map,a.id);on.style.cssText='width:18px;min-height:18px;margin:0;accent-color:#ffb400';
      title.style.cssText='display:flex;align-items:center;gap:9px;font-weight:bold';
      title.append(on,a.name);
      const site=document.createElement('small');site.textContent=a.site;
      const body=document.createElement('div');body.style.cssText='display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr))';
      const selects={};
      for(const k of a.allowed){
        const label=document.createElement('label'),select=document.createElement('select');
        label.textContent=labels[k];select.name=a.id+'.'+k;
        select.style.cssText='width:100%;min-width:0';
        for(const v of modulos[k])select.add(new Option(v,v));
        selects[k]=select;label.append(select);body.append(label);
      }
      const apply=p=>{for(const [k,el] of Object.entries(selects))el.value=permitted(a,p)[k]};
      const read=()=>({...empty(),...Object.fromEntries(Object.entries(selects).map(([k,el])=>[k,el.value]))});
      apply(map[a.id]);
      const actions=document.createElement('div');
      actions.style.cssText='display:flex;gap:6px;flex-wrap:wrap;grid-column:1/-1';
      function action(text,fn){
        const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;actions.append(b);
      }
      const consult=Object.fromEntries(a.allowed.map(k=>[k,'Lectura']));
      action('Consulta',()=>apply(consult));
      if(selects.programa)action('Programación',()=>apply({...consult,programa:'Edición'}));
      const copy=document.createElement('select');copy.setAttribute('aria-label','Copiar permisos de otro activo');
      copy.style.maxWidth='100%';actions.append(copy);
      copy.onchange=()=>{const from=rows.find(r=>r.a.id===copy.value&&r.on.checked);if(from)apply(from.read());copy.value=''};
      body.append(actions);group.append(title,site,body);host.append(group);
      rows.push({a,on,body,copy,read});on.onchange=sync;
    }
    function sync(){
      for(const r of rows){
        r.body.style.display=r.on.checked?'grid':'none';
        r.copy.replaceChildren(new Option('Copiar permisos de…',''));
        for(const other of rows)if(other!==r&&other.on.checked)r.copy.add(new Option(other.a.name,other.a.id));
        r.copy.hidden=r.copy.length<2;
      }
    }
    sync();
    return ()=>{
      const result=Object.fromEntries(rows.filter(r=>r.on.checked).map(r=>[r.a.id,r.read()]));
      for(const [id,levels] of Object.entries(result))if(Object.values(levels).every(v=>v===none))throw Error('Asigna permisos o desmarca '+id);
      for(const id of missing)Object.defineProperty(result,id,{value:map[id],enumerable:true});
      return result;
    };
  }
  // Las cuentas de Terreno son independientes del enlace de almacenamiento.
  const normalize=value=>String(value||'').trim().toLowerCase();
  const sessionKey='zalinel_terreno_prod_sesion_v3';
  function validarRegistro(doc){
    if(doc?.record_type!=='terreno_usuarios'||doc.record_id!=='terreno-global'||
       ![1,2,3].includes(doc.version)||!Array.isArray(doc.usuarios)||!doc.administrador)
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
      guardar(u,u.estado,assignments(u));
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
  const oldKey='zalinel_terreno_prod_sesion_v2';
  const choice=id=>'zalinel_terreno_prod_activo_v1_'+id;
  function perfil(doc,u){
    const map=assignments(u);
    const assets=doc.catalogoTerreno.filter(a=>Object.hasOwn(map,a.id))
      .map(a=>({...a,levels:permitted(a,map[a.id])})).filter(a=>Object.values(a.levels).some(v=>v!==none));
    const last=localStorage.getItem(choice(u.id));
    const selected=assets.find(a=>a.id===last)||(assets.length===1?assets[0]:null);
    return {id:u.id,usuario:u.usuario,nombre:u.nombre,estado:u.estado,assets,asset:selected,
      permisos:selected?.levels||empty(),notasAnteriores:doc.notas_anteriores_id===u.id,revision:u.credencial.sal};
  }
  function choose(user,id){
    const asset=user.assets.find(a=>a.id===id);
    if(!asset)throw Error('Activo no autorizado.');
    const updated={...user,asset,permisos:asset.levels};
    localStorage.setItem(choice(user.id),id);
    localStorage.setItem(sessionKey,JSON.stringify(updated));
    return updated;
  }
  function previous(){
    try{return JSON.parse(localStorage.getItem(oldKey))}catch{return null}
  }
  async function ingresar(doc,name,password){
    const user=doc.usuarios.find(u=>u.usuario&&u.usuario===normalize(name)&&u.estado==='Activo');
    if(!user||await derivar(password,Uint8Array.from(atob(user.credencial.sal),c=>c.charCodeAt(0)))!==user.credencial.hash)
      throw Error('Usuario o contraseña incorrectos, o cuenta inactiva.');
    return perfil(doc,user);
  }
  function recordar(user){
    user.verificado=Date.now();
    localStorage.setItem(sessionKey,JSON.stringify(user));
    localStorage.removeItem(oldKey);
  }
  function sesion(){
    try{
      const u=JSON.parse(localStorage.getItem(sessionKey));
      return u?.id&&u.usuario&&u.estado==='Activo'&&u.revision?u:null;
    }catch{return null}
  }
  function salir(){localStorage.removeItem(oldKey);localStorage.removeItem(sessionKey)}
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
  return {catalog,editor,assignments,same,legacy,validarAdmin,validarRegistro,modulos,estados,nivel,guardar,normalize,crearClave,ingresar,perfil,
    choose,previous,sessionKey,recordar,sesion,salir,registro};
})();

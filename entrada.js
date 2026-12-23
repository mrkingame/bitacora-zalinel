// Los módulos usan la sesión local sin consultar el padrón remoto.
window.entrarTerreno=async function(key,init){
  let stopped=false;
  const block=message=>{
    if(stopped)return;
    stopped=true;
    window.ZalinelProgramWatch?.stop();
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());
    const link=document.createElement('a');
    link.href='./?v=182';link.textContent='Volver al inicio';link.style.color='#ffbf38';
    document.body.replaceChildren(document.createTextNode(message+' '),link);
    document.body.style.cssText='display:block;padding:32px;color:white;background:#111722;font:16px/1.6 system-ui';
    document.documentElement.classList.remove('verificando');
  };
  window.addEventListener('storage',e=>{
    if(!e.key||e.key==='zalinel_dropbox_refresh_token')block('Cambió la sesión de Dropbox.');
    if(e.key===AccesosTerreno.sessionKey){
      const prev=JSON.parse(e.oldValue||'null'),next=AccesosTerreno.sesion();
      if(!next||prev?.id!==next.id||prev?.revision!==next.revision||!AccesosTerreno.same(prev?.asset?.scope,next.asset?.scope)||
        AccesosTerreno.nivel(prev,key)!==AccesosTerreno.nivel(next,key))block('Cambió la sesión de Terreno.');
    }
  });
  window.addEventListener('pagehide',()=>document.documentElement.classList.add('verificando'));
  window.addEventListener('pageshow',async e=>{
    if(!e.persisted||stopped)return;
    try{
      await ZalinelDropbox.checkAccess(key);
      document.documentElement.classList.remove('verificando');
    }catch{block('Vuelve a verificar tu acceso.')}
  });
  try{
    const access=await ZalinelDropbox.checkAccess(key);
    if(stopped)return;
    document.querySelectorAll('[data-active-asset]').forEach(el=>el.textContent=access.usuario.asset.name);
    await init(access);
    window.ZalinelProgramWatch?.start(access.usuario);
    document.documentElement.classList.remove('verificando');
  }catch(e){block(e.name==='Error'?e.message:'No se pudo verificar el acceso.')}
};

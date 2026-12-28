'use strict';
(() => {
 const el=id=>document.getElementById(id),A=window.AccesosTerreno,db=window.ZalinelDropbox;
 let user=null,level=null,view='bandeja',inbox='bitacora',readerOpened=false,refreshing=false;
 // Android/PWA can restore a stale layout viewport after navigation or the keyboard.
 // Fit the entire flex layout, not just the button, inside the actual visible height.
 const viewport=window.visualViewport;
 function fitVisibleViewport(){
  if(!viewport||Math.abs(viewport.scale-1)>0.02){document.documentElement.style.removeProperty('--centro-visible-height');return}
  const h=Math.floor(Math.min(window.innerHeight,viewport.height));
  if(h>0)document.documentElement.style.setProperty('--centro-visible-height',`${h}px`);
 }
 function refitAfterReturn(){fitVisibleViewport();requestAnimationFrame(()=>requestAnimationFrame(fitVisibleViewport));setTimeout(fitVisibleViewport,250)}
 fitVisibleViewport();
 viewport?.addEventListener('resize',fitVisibleViewport);
 window.addEventListener('resize',fitVisibleViewport);
 window.addEventListener('pageshow',refitAfterReturn);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refitAfterReturn()});
 const fields=['cliente','planta','area','proceso','activo'];
 const status=(text)=>el('centro-status').textContent=text;
 const canWrite=()=>['Registro','Total'].includes(level);
 function paint(){
  for(const key of ['temas','bandeja','canales'])el('centro-'+key).hidden=view!==key;
  document.querySelectorAll('.main-tabs [data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
  document.querySelectorAll('[data-inbox]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.inbox===inbox)));
  el('centro-mensajes').hidden=inbox!=='mensajes';
  el('reader').hidden=inbox!=='bitacora';
  if(view==='bandeja'&&inbox==='bitacora'&&!readerOpened&&user){readerOpened=true;el('reader').dispatchEvent(new Event('buzon:abrir'))}
  el('centro-note-dock').hidden=!canWrite();
 }
 function selectView(next){if(!user)return;view=next;paint();el('centro-main').scrollTop=0;}
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>selectView(b.dataset.view));
 document.querySelectorAll('[data-inbox]').forEach(b=>b.onclick=()=>{if(!user)return;inbox=b.dataset.inbox;paint();el('centro-main').scrollTop=0});
 function permittedCurrent(){const s=A.sesion();return s&&user&&s.id===user.id&&s.revision===user.revision&&A.same(s.asset?.scope,user.asset.scope)&&A.nivel(s,'bitacora')===level}
 el('centro-note').onclick=()=>{
  if(!canWrite()||!permittedCurrent())return;
  try{const pass=crypto.randomUUID();sessionStorage.setItem('zalinel_terreno_prod_crear_nota_v1',JSON.stringify({pass,user:user.id,asset:user.asset.id,expires:Date.now()+60000}));location.assign('bitacora.html?v=1111&origen=centro&crear='+encodeURIComponent(pass))}
  catch{status('No se pudo abrir el editor. Revisa el almacenamiento del navegador.')}
 };
 el('centro-refresh').onclick=async()=>{
  if(!user||refreshing)return;refreshing=true;el('centro-refresh').disabled=true;status('Verificando acceso…');
  try{const a=await db.checkAccess('bitacora');if(!permittedCurrent()||a.level!==level)throw Error('Cambió el acceso.');
    if(view==='bandeja'&&inbox==='bitacora'){el('reader-refresh').click();status('')}else status('Acceso local verificado. General y Directo se abren en el portal protegido.')}
  catch{user=null;level=null;el('centro-main').hidden=true;el('centro-note-dock').hidden=true;status('');location.replace('./?v=1111')}
  finally{refreshing=false;el('centro-refresh').disabled=false}
 };
 entrarTerreno('bitacora',async access=>{
  user=access.usuario;level=access.level;
  const labels=fields.map(k=>user.asset.hierarchyLabels?.[k]||String(user.asset.scope?.[k+'_id']||'').replace(/[_-]/g,' ')).filter(Boolean);
  el('centro-hierarchy').textContent=labels.join(' / ');
  el('centro-main').hidden=false;paint();
 });
})();
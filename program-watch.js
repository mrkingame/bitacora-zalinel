/* Observación de Programa mientras una pantalla de Terreno esté visible.
   No cambia moduleKey de Dropbox ni escribe pedidos. */
(function(g){
 'use strict';
 const C=g.ZalinelProgramAlerts,A=g.AccesosTerreno,db=g.ZalinelDropbox,Push=g.ZalinelProgramPush;
 const PERIOD=15000,PERMISSION_PERIOD=300000, PREFIX='zalinel_program_watch_v1:';
 let pushMessage='';
 let active=null,key='',timer=null,busy=false,allowedAt=0,error='',host=null,pushBusy=false,cycle=0;
 const localUser=()=>A.sesion();
 let channels={};
 const levels={programa:['Lectura','Edición'],bitacora:['Lectura','Total']};
 const local=(u,m)=>levels[m].includes(A.nivel(u,m));
 const permitted=u=>!!(u?.asset&&db.hasSession()&&A.same(u.asset.scope,C.CTX)&&(local(u,'programa')||local(u,'bitacora')));
 const userKey=u=>PREFIX+JSON.stringify([u.id,u.revision,u.asset.scope.activo_id]);
 const state=()=>{try{return JSON.parse(localStorage.getItem(key)||'null')||{initialized:false,files:{},pending:[],startedAt:new Date().toISOString()}}catch{throw Error('No se pudo leer el estado de avisos.')}};
 function save(s){localStorage.setItem(key,JSON.stringify(s))}
 const button=(parent,label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b};
 let bell,panel,badge,diagnosis,check,prefsHost,signature='',serial=0;
 function ensureUI(){
   if(!bell){
     panel=document.createElement('dialog');
     panel.className='zpa';panel.id='program-notices';panel.setAttribute('aria-label','Avisos de Terreno');
     const close=button(panel,'×',()=>panel.close());
     close.className='zp-close';close.setAttribute('aria-label','Cerrar avisos');
     host=document.createElement('div');const nexoLink=document.createElement('a');nexoLink.textContent='Comunicaciones ›';nexoLink.href='https://zalinel-identidad.terreno-push-cloudflare.workers.dev/avisos';nexoLink.style.color='#91cfff';nexoLink.target='_blank';nexoLink.rel='noopener noreferrer';panel.append(nexoLink,host);
     prefsHost=document.getElementById('settings-notices')||document.createElement('div');
     bell=button(document.body,'',()=>{render();if(!bell.hidden&&!panel.open){panel.showModal();bell.setAttribute('aria-expanded','true')}});
     bell.className='zp-bell';bell.setAttribute('aria-haspopup','dialog');bell.setAttribute('aria-controls',panel.id);
     bell.setAttribute('aria-expanded','false');
     panel.onclose=()=>bell.setAttribute('aria-expanded','false');
     bell.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0c0 5 2 6 2 7H3c0-1 2-2 2-7Zm5 10q2 3 4 0"/></svg><span aria-live="polite"></span>';
     badge=bell.lastElementChild;
   }
   const reader=document.querySelector('#reader[open]');
   const home=document.getElementById('home-controls');
   const bar=reader?.querySelector('.terreno-bar')||document.querySelector('#noteBar:not([hidden])')||(home&&!home.closest('.topbar').hidden?home:null)||document.querySelector('.terreno-bar:not(#noteBar)')||document.querySelector('#home-tools')||document.body;
   if(bell.parentNode!==bar){if(bar===home)bar.insertBefore(bell,document.getElementById('open-config'));else bar.append(bell);}
   if(panel.parentNode!==(reader||document.body))(reader||document.body).append(panel);
 }
 async function diagnose(count){
   const run=++serial;
   const d=await Push.diagnostic(active);
   if(run!==serial||!active||bell.hidden)return;
   const prefs=Push.device()?.prefs||{programa:true};
   const ok=Object.keys(channels).some(m=>channels[m]&&prefs[m])&&d.permission==='granted'&&d.subscribed&&d.receipt&&d.worker==='activo'&&allowedAt&&Push.configured()&&Push.supported();
   const permission={granted:'permitido',default:'sin autorizar',denied:'bloqueado',unsupported:'no disponible'}[d.permission];
   bell.dataset.status=ok?'green':Push.supported()&&Push.configured()?'amber':'gray';
   bell.title='Avisos de Terreno · '+count+' pendientes · '+(ok?'Configurados localmente':'Revisar activación');
   bell.setAttribute('aria-label',bell.title);
   diagnosis.textContent='Navegador · '+permission+'\nServicio local · '+d.worker+'\nSuscripción · '+(d.subscribed===null?'sin verificar':d.subscribed?'presente':'ausente')+'\nAlta del servidor · '+(d.receipt?'guardada':'sin constancia')+'\n'+
     (d.permission==='denied'?'Habilita los avisos en los permisos del sitio. ':'')+'Revisa también los permisos de Android. La prueba local no comprueba el servidor.';
   check.disabled=pushBusy||d.permission!=='granted'||d.worker!=='activo';
 }
 async function tryLocal(){
   if(pushBusy||check.disabled||!active)return;
   const run=cycle;pushBusy=true;pushMessage='Solicitando prueba local…';render();
   try{await Push.testLocal();if(run===cycle)pushMessage='El navegador aceptó la prueba. Si no la ves, revisa los avisos del dispositivo.'}
   catch{if(run===cycle)pushMessage='Falló la prueba local. Revisa los permisos e inténtalo de nuevo.'}
   finally{pushBusy=false;render()}
 }
 function render(){
   if(!active)return;
   if(!permitted(localUser())||key!==userKey(localUser())){stop();return}
   ensureUI();bell.hidden=host.hidden=false;
   if(prefsHost.isConnected){prefsHost.hidden=false;const empty=document.getElementById('settings-notices-empty');if(empty)empty.hidden=true;}
   let s;try{s=state()}catch(e){error=e.message;s={pending:[]}}
   const list=allowedAt&&channels.programa&&local(localUser(),'programa')?s.pending||[]:[],tones=list.map(e=>C.tone(e.action));const tone=['red','amber','blue'].find(t=>tones.includes(t))||'';
   const count=list.length?String(list.length):error?'!':'';
   if(badge.textContent!==count)badge.textContent=count;
   bell.dataset.tone=panel.dataset.tone=tone;
   diagnose(list.length);
   const next=JSON.stringify([list,error,pushMessage,pushBusy,!!allowedAt,!!Push.device(),channels,Push.device()?.prefs,g.Notification?.permission]);
   if(signature===next||prefsHost.querySelector('dialog[open]'))return;
   signature=next;
   const advancedOpen=!!prefsHost.querySelector('.zp-advanced')?.open;host.replaceChildren();prefsHost.replaceChildren();
   const title=document.createElement('h3');title.textContent=list.length?'Programa · '+list.length+(list.length===1?' cambio pendiente':' cambios pendientes'):'Avisos de Terreno';host.append(title);
   if(list.length){
     const ul=document.createElement('ul');
     for(const e of C.ordered(list)){const item=document.createElement('li');item.dataset.tone=C.tone(e.action);item.textContent=C.message(e);ul.append(item)}
     host.append(ul);
     const actions=document.createElement('div');actions.className='zpa-actions';
     const link=document.createElement('a');link.target='_blank';link.rel='noopener';link.href='programa.html?v=190';link.textContent='Ver Programa';if(!location.pathname.endsWith('/programa.html'))actions.append(link);
     // Marcar solo los avisos que el usuario acaba de ver, no otros recibidos simultáneamente.
     const ids=new Set(list.map(e=>e.key)),scope=key;
     const review=button(actions,'Revisé los cambios',async()=>{
       if(scope!==key||review.disabled)return;
       review.disabled=true;
       try{
         await locked(async()=>{const v=state();v.pending=v.pending.filter(e=>!ids.has(e.key));save(v)});
         if(scope===key){render();const msg=document.createElement('small');msg.setAttribute('role','status');msg.textContent='Revisión guardada en este dispositivo.';host.hidden=false;host.append(msg);
           setTimeout(()=>{if(msg.isConnected){msg.remove();render()}},2400)}
       }catch{error='No se guardó la revisión local. Vuelve a intentarlo.';render()}
     });
     host.append(actions);
   }else{const p=document.createElement('small');p.textContent='No tienes cambios pendientes.';host.append(p)}
   const config=document.createElement('a');config.textContent='Configuración de avisos';config.href='index.html#configuracion';config.className='zp-config-link';if(document.getElementById('open-config'))config.onclick=e=>{e.preventDefault();panel.close();g.dispatchEvent(new Event('zalinel:open-settings'))};else{config.target='_blank';config.rel='noopener'}host.append(config);
   if(pushMessage){const msg=document.createElement('p');msg.setAttribute('role','status');msg.textContent=pushMessage;prefsHost.append(msg)}
   if(error){const p=document.createElement('p');p.textContent=error;host.append(p)}
   {
     const advanced=document.createElement('details');advanced.className='zp-advanced';advanced.open=advancedOpen;const summary=document.createElement('summary');summary.textContent='Diagnóstico y pruebas';advanced.append(summary);
     diagnosis=document.createElement('p');diagnosis.className='zp-info';advanced.append(diagnosis);
     const actions=document.createElement('div');actions.className='zpa-actions';const extra=document.createElement('div');extra.className='zpa-actions';
     const d=Push.device();
     if(d){
       const prefs=d.prefs||{programa:true,bitacora:false};
       for(const [module,label] of [['programa','Programa'],['bitacora','Bitácora']]){
         if(!channels[module]||!local(localUser(),module)||!Push.sameUser(active))continue;
         const toggle=button(actions,label+(prefs[module]?' · Sí':' · No'),async()=>{
           if(pushBusy||!allowedAt||!channels[module]||!local(localUser(),module)||!Push.sameUser(localUser()))return;
           const run=cycle;pushBusy=true;pushMessage='Guardando preferencias…';render();
           try{
             await Push.preference(active,module,!prefs[module]);
             if(run===cycle)pushMessage=label+(prefs[module]?' desactivado':' activado')+' en el servidor.';
           }catch{if(run===cycle)pushMessage='Sin confirmación. Revisa el acceso y reintenta.'}
           finally{pushBusy=false;render()}
         });
         toggle.disabled=pushBusy||!allowedAt;
         toggle.setAttribute('aria-pressed',String(!!prefs[module]));
       }
       const b=button(extra,'Desactivar todo',async()=>{if(pushBusy)return;const run=cycle;pushBusy=true;pushMessage='Desactivando avisos…';render();try{const result=await Push.disable();if(cycle===run)pushMessage=result}catch(err){if(cycle===run)pushMessage=err.message}finally{pushBusy=false;render()}});b.disabled=pushBusy;
     }else{
       const denied=g.Notification?.permission==='denied';
       const label=denied?'Permiso bloqueado':!Push.configured()?'Avisos con la app cerrada · Inactivos':!Push.supported()?'Push no disponible':'Activar avisos';
       const b=button(actions,label,()=>openEnroll());b.disabled=denied||!allowedAt||!Push.configured()||!Push.supported()||pushBusy;
     }
     check=button(extra,'Prueba local',tryLocal);check.disabled=true;
     advanced.append(extra);prefsHost.append(actions,advanced);
   }
 }
 function openEnroll(){
   if(pushBusy||!active||!allowedAt||!permitted(localUser())||key!==userKey(localUser()))return;
   const dlg=document.createElement('dialog'),form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input'),p=document.createElement('p');
   label.textContent='Código de activación para '+[channels.programa?'Programa':'',channels.bitacora?'Bitácora':''].filter(Boolean).join(' y ');input.type='password';input.autocomplete='off';input.maxLength=100;input.required=true;label.append(input);form.append(label,p);
   const cancel=button(form,'Cancelar',()=>{if(!pushBusy)dlg.close()});const submit=button(form,'Activar',()=>{});submit.type='submit';submit.onclick=null;
   form.onsubmit=async e=>{
     e.preventDefault();if(pushBusy||!active||!allowedAt||!permitted(localUser())||key!==userKey(localUser()))return;
     pushBusy=true;input.disabled=submit.disabled=cancel.disabled=true;p.setAttribute('role','status');p.textContent='Activando…';const u=active,run=cycle;pushMessage='';
     try{await Push.setup(u,input.value,{...channels});if(run!==cycle||!permitted(localUser())||userKey(localUser())!==userKey(u)){if(Push.sameUser(u))await Push.disable();throw Error('Cambió la sesión.')}pushMessage='Avisos activados para este dispositivo.';dlg.close()}
     catch(err){p.textContent=err.message}
     finally{pushBusy=false;input.value='';input.disabled=submit.disabled=cancel.disabled=false;render()}
   };
   dlg.addEventListener('close',()=>{dlg.remove();render()});dlg.addEventListener('cancel',e=>{if(pushBusy)e.preventDefault()});dlg.setAttribute('aria-label','Activar avisos');dlg.append(form);prefsHost.append(dlg);dlg.showModal();input.focus();
 }
 async function locked(fn,skip=false){
   const scope=key;if(!scope)return;
   if(navigator.locks?.request)return navigator.locks.request(scope,{mode:'exclusive',...(skip?{ifAvailable:true}:{})},lock=>{if(lock&&key===scope)return fn()});
   if(key===scope)return fn()
 }
 async function verifyRemote(u){
   const doc=await db.registro();
   const row=doc.usuarios.find(r=>r.id===u.id&&r.estado==='Activo'&&r.credencial?.sal===u.revision);
   const scope=doc.catalogoTerreno.find(a=>A.same(a.scope,C.CTX));
   const permissions=row?.permisos_por_activo?.[scope?.id]??(row?.permisos_por_activo?null:row?.permisos);
   return Object.fromEntries(Object.keys(levels).map(m=>[m,!!(scope&&(!scope.allowed||scope.allowed.includes(m))&&row&&local(u,m)&&levels[m].includes(permissions?.[m]))]))
 }
 async function poll(){
   if(busy||document.hidden||!active)return;
   const u=localUser(),scope=key,run=cycle;
   const valid=()=>active&&cycle===run&&key===scope&&permitted(localUser())&&scope===userKey(localUser());
   if(!permitted(u)||scope!==userKey(u)){stop();return}
   busy=true;
   try{await locked(async()=>{
     if(!valid()||document.hidden)return;
     if(!allowedAt||Date.now()-allowedAt>=PERMISSION_PERIOD){
       allowedAt=0;
       const ok=await verifyRemote(u);
       if(!valid()||document.hidden)return;
       channels=ok;
       if(!ok.programa&&!ok.bitacora){stop();if(Push.device())await Push.disable();return}
       allowedAt=Date.now()
     }
     if(!valid()||document.hidden)return;
     if(!channels.programa){error='';return}
     const s=state(),files=await db.listPrograms(),events=[],months=[];let allOk=true,changed=!s.initialized;
     for(const f of files.filter(f=>C.NAME.test(f.name))){
       if(!valid()||document.hidden)return;
       const prev=s.files[f.name];
       if(prev?.rev===f.rev)continue;
       try{
         const doc=JSON.parse((await db.readProgram(f.name)).replace(/^\uFEFF/,''));
         const snap=C.snapshot(f.name,doc,f.rev);
         const result=C.diff(prev,snap,{baseline:!s.initialized&&!prev,since:s.startedAt});
         changed=true;s.files[f.name]=result.state;events.push(...result.changes);
         if(result.changes.length)months.push(C.NAME.exec(f.name)[1]);
       }catch{allOk=false}
     }
     if(!valid()||document.hidden)return;
     s.initialized=true;
     const known=new Set((s.pending||[]).map(e=>e.key));
     s.pending=(s.pending||[]).concat(events.filter(e=>!known.has(e.key)));
     if(changed)save(s);
     error=allOk?'':'No se pudieron verificar todos los archivos. Se volverá a intentar.';
     if(events.length)g.dispatchEvent(new CustomEvent('zalinel:program-changes',{detail:{count:events.length,months}}));
   },true)}
   catch{error='No se pudieron comprobar los cambios de Programa; se reintentará.'}
   finally{busy=false;render()}
 }
 function stop(){channels={};pushMessage='';cycle++;if(timer)clearInterval(timer);timer=null;active=null;key='';allowedAt=0;error='';signature='';serial++;if(host){bell.hidden=true;panel.close();prefsHost.querySelector('dialog[open]')?.close();prefsHost.replaceChildren();if(prefsHost.isConnected){prefsHost.hidden=true;const empty=document.getElementById('settings-notices-empty');if(empty)empty.hidden=false;}host.replaceChildren();host.hidden=true}}
 function start(user){
   if(Push.device()&&(!Push.sameUser(user)||!db.hasSession()||(user?.asset&&A.same(user.asset.scope,C.CTX)&&!permitted(user))))Push.disable().catch(()=>{});
   if(!permitted(user)){stop();return}
   const scope=userKey(user);if(active&&scope===key){render();return}
   stop();active=user;key=scope;render();poll();timer=setInterval(poll,PERIOD)
 }
 g.addEventListener('storage',e=>{
   if(e.key===A.sessionKey||e.key==='zalinel_dropbox_refresh_token'||!e.key){
     const u=localUser();if(!permitted(u)||!active||userKey(u)!==key){stop();if(Push.device()&&(!Push.sameUser(u)||!db.hasSession()||(u?.asset&&A.same(u.asset.scope,C.CTX)&&!permitted(u))))Push.disable().catch(()=>{})}
   }else if(e.key===key||e.key==='zalinel_push_device_v1')render()
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
 document.getElementById('reader')?.addEventListener('buzon:abrir',render);
 g.addEventListener('focus',()=>{if(active)render()});
 g.addEventListener('pagehide',()=>{if(timer)clearInterval(timer);timer=null});
 g.addEventListener('pageshow',()=>{if(active&&!timer){timer=setInterval(poll,PERIOD);poll()}});
 g.ZalinelProgramWatch={start,stop,poll};
})(window);

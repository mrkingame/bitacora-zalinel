/* Observación de Programa mientras una pantalla de Terreno esté visible.
   No cambia moduleKey de Dropbox ni escribe pedidos. */
(function(g){
 'use strict';
 const C=g.ZalinelProgramAlerts,A=g.AccesosTerreno,db=g.ZalinelDropbox,Push=g.ZalinelProgramPush;
 const PERIOD=15000,PERMISSION_PERIOD=300000, PREFIX='zalinel_program_watch_v1:';
 let pushMessage='';
 let active=null,key='',timer=null,busy=false,allowedAt=0,error='',host=null,pushBusy=false,cycle=0;
 const localUser=()=>A.sesion();
 const permitted=u=>!!(u?.asset&&db.hasSession()&&A.same(u.asset.scope,C.CTX)&&['Lectura','Edición'].includes(A.nivel(u,'programa')));
 const userKey=u=>PREFIX+JSON.stringify([u.id,u.revision,u.asset.scope.activo_id]);
 const state=()=>{try{return JSON.parse(localStorage.getItem(key)||'null')||{initialized:false,files:{},pending:[],startedAt:new Date().toISOString()}}catch{throw Error('No se pudo leer el estado de avisos.')}};
 function save(s){localStorage.setItem(key,JSON.stringify(s))}
 const button=(parent,label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b};
 const settingsPage=()=>/\/(?:programa\.html|index\.html)?$/.test(location.pathname);
 function ensureUI(){
   if(host?.isConnected)return;
   const style=document.createElement('style');
   style.textContent='.zpa{box-sizing:border-box;margin:10px auto;padding:10px 12px;width:min(calc(100% - 20px),540px);border:1px solid #43516a;border-radius:12px;background:#182331;color:#eaf2fc;font:14px/1.4 system-ui}.zpa[hidden]{display:none!important}.zpa[data-tone=blue]{background:#112c47;border-color:#50a9ff}.zpa[data-tone=amber]{background:#392c17;border-color:#ffc346}.zpa[data-tone=red]{background:#3b2027;border-color:#ff857f}.zpa h3{font-size:15px;margin:0 0 5px}.zpa p{margin:4px 0;color:inherit}.zpa ul{max-height:140px;overflow:auto;padding-left:20px;margin:7px 0}.zpa li{margin-bottom:4px}.zpa .zpa-actions{display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin:7px 0}.zpa button,.zpa a{cursor:pointer;background:#243449;color:inherit;border:1px solid #60718a;border-radius:7px;padding:8px;min-height:38px;font:inherit;text-decoration:none}.zpa button:disabled{cursor:default;color:#b8cbe0;font-size:12px;background:none;border:none;padding:0;min-height:0}.zpa small{color:#b8cbe0}.zpa dialog{background:#182331;color:#eaf2fc;border:1px solid #60718a;border-radius:12px;width:min(90%,390px);padding:16px}.zpa input{width:100%;box-sizing:border-box}';
   document.head.append(style);
   host=document.createElement('aside');host.className='zpa';host.hidden=true;host.setAttribute('aria-label','Avisos de Programa');host.setAttribute('aria-live','polite');
   const target=document.querySelector('#reader[open] .terreno-bar')||document.querySelector('.topbar')||document.querySelector('.terreno-bar')||document.querySelector('header');
   if(target)target.insertAdjacentElement('afterend',host);else document.body.prepend(host);
 }
 function render(){
   ensureUI();
   if(!active||!permitted(localUser())||key!==userKey(localUser())){host.hidden=true;return}
   let s;try{s=state()}catch(e){error=e.message;s={pending:[]}}
   const list=allowedAt?s.pending||[]:[],tones=list.map(e=>C.tone(e.action));const tone=['red','amber','blue'].find(t=>tones.includes(t))||'';
   host.hidden=!list.length&&!error&&!settingsPage();
   if(host.hidden)return;
   host.dataset.tone=tone;
   if(host.querySelector('dialog[open]'))return;
   host.replaceChildren();
   const title=document.createElement('h3');title.textContent=list.length?'Programa · '+list.length+(list.length===1?' cambio pendiente':' cambios pendientes'):'Avisos de Programa';host.append(title);
   if(list.length){
     const ul=document.createElement('ul');
     for(const e of C.ordered(list)){const item=document.createElement('li');item.textContent=C.message(e);ul.append(item)}
     host.append(ul);
     const actions=document.createElement('div');actions.className='zpa-actions';
     const link=document.createElement('a');link.href='programa.html?v=181';link.textContent='Ver Programa';if(!location.pathname.endsWith('/programa.html'))actions.append(link);
     // Marcar solo los avisos que el usuario acaba de ver, no otros recibidos simultáneamente.
     const ids=new Set(list.map(e=>e.key)),scope=key;
     const review=button(actions,'Revisé los cambios',async()=>{
       if(scope!==key||review.disabled)return;
       review.disabled=true;
       try{
         await locked(async()=>{const v=state();v.pending=v.pending.filter(e=>!ids.has(e.key));save(v)});
         if(scope===key){render();const msg=document.createElement('small');msg.textContent='Revisión guardada en este dispositivo.';host.hidden=false;host.append(msg);
           setTimeout(()=>{if(msg.isConnected){msg.remove();render()}},2400)}
       }catch{error='No se guardó la revisión local. Vuelve a intentarlo.';render()}
     });
     host.append(actions);
   }else if(settingsPage()){const p=document.createElement('small');p.textContent='Revisión cada 15 s mientras Terreno está visible.';host.append(p)}
   if(pushMessage){const msg=document.createElement('p');msg.setAttribute('role','status');msg.textContent=pushMessage;host.append(msg)}
   if(error){const p=document.createElement('p');p.textContent=error;host.append(p)}
   if(settingsPage()){
     const actions=document.createElement('div');actions.className='zpa-actions';
     const d=Push.device();
     if(d){
       const b=button(actions,'Desactivar push',async()=>{if(pushBusy)return;const run=cycle;pushBusy=true;pushMessage='Desactivando avisos…';render();try{const result=await Push.disable();if(cycle===run)pushMessage=result}catch(err){if(cycle===run)pushMessage=err.message}finally{pushBusy=false;render()}});b.disabled=pushBusy;
     }else{
       const label=!Push.configured()?'Avisos con la app cerrada · Inactivos':!Push.supported()?'Push no disponible':'Activar avisos con Terreno cerrado';
       const b=button(actions,label,()=>openEnroll());b.disabled=!allowedAt||!Push.configured()||!Push.supported()||pushBusy;
     }
     host.append(actions);
   }
 }
 function openEnroll(){
   if(pushBusy||!active||!allowedAt||!permitted(localUser())||key!==userKey(localUser()))return;
   const dlg=document.createElement('dialog'),form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input'),p=document.createElement('p');
   label.textContent='Código de activación entregado por administración';input.type='password';input.autocomplete='off';input.maxLength=100;input.required=true;label.append(input);form.append(label,p);
   const cancel=button(form,'Cancelar',()=>{if(!pushBusy)dlg.close()});const submit=button(form,'Activar',()=>{});submit.type='submit';submit.onclick=null;
   form.onsubmit=async e=>{
     e.preventDefault();if(pushBusy||!active||!allowedAt||!permitted(localUser())||key!==userKey(localUser()))return;
     pushBusy=true;input.disabled=submit.disabled=cancel.disabled=true;p.textContent='Activando…';const u=active,run=cycle;pushMessage='';
     try{await Push.setup(u,input.value);if(run!==cycle||!permitted(localUser())||userKey(localUser())!==userKey(u)){if(Push.sameUser(u))await Push.disable();throw Error('Cambió la sesión.')}pushMessage='Avisos activados para este dispositivo.';dlg.close()}
     catch(err){p.textContent=err.message}
     finally{pushBusy=false;input.value='';input.disabled=submit.disabled=cancel.disabled=false;render()}
   };
   dlg.addEventListener('close',()=>{dlg.remove();render()});dlg.addEventListener('cancel',e=>{if(pushBusy)e.preventDefault()});dlg.append(form);host.append(dlg);dlg.showModal();input.focus();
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
   return !!(scope&&(!scope.allowed||scope.allowed.includes('programa'))&&row&&['Lectura','Edición'].includes(permissions?.programa))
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
       if(!ok){stop();if(Push.device())await Push.disable();return}
       allowedAt=Date.now()
     }
     if(!valid()||document.hidden)return;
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
 function stop(){pushMessage='';cycle++;if(timer)clearInterval(timer);timer=null;active=null;key='';allowedAt=0;error='';if(host){host.querySelector('dialog[open]')?.close();host.replaceChildren();host.hidden=true}}
 function start(user){
   if(Push.device()&&(!Push.sameUser(user)||!db.hasSession()||(user?.asset&&A.same(user.asset.scope,C.CTX)&&!permitted(user))))Push.disable().catch(()=>{});
   if(!permitted(user)){stop();return}
   const scope=userKey(user);if(active&&scope===key){render();return}
   stop();active=user;key=scope;render();poll();timer=setInterval(poll,PERIOD)
 }
 g.addEventListener('storage',e=>{
   if(e.key===A.sessionKey||e.key==='zalinel_dropbox_refresh_token'||!e.key){
     const u=localUser();if(!permitted(u)||!active||userKey(u)!==key){stop();if(Push.device()&&(!Push.sameUser(u)||!db.hasSession()||(u?.asset&&A.same(u.asset.scope,C.CTX)&&!permitted(u))))Push.disable().catch(()=>{})}
   }else if(e.key===key)render()
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
 g.addEventListener('pagehide',()=>{if(timer)clearInterval(timer);timer=null});
 g.addEventListener('pageshow',()=>{if(active&&!timer){timer=setInterval(poll,PERIOD);poll()}});
 g.ZalinelProgramWatch={start,stop,poll};
})(window);

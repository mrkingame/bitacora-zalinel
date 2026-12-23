(function(g){
 'use strict';
 const KEY='zalinel_push_device_v1';
 function device(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch{return null}}
 function base(){const v=g.ZalinelPushConfig?.apiBase;if(!v)return '';const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Dirección de servicio inválida.');return u.href.replace(/\/$/,'')}
 const configured=()=>!!g.ZalinelPushConfig?.apiBase;
 const supported=()=>!!(g.isSecureContext&&g.Notification&&g.PushManager&&navigator.serviceWorker);
 async function api(path,options={}){
   const url=base();if(!url)throw Error('Servicio push aún no configurado.');
   const r=await fetch(url+path,{...options,mode:'cors',redirect:'error',referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(r.status===429)throw Error('Demasiados intentos. Espera un minuto y vuelve a intentar.');
   if(r.status===403&&options.method==='DELETE')throw Object.assign(Error('Baja no reconocida.'),{revokedOrUnknown:true});
   if(!r.ok)throw Error(r.status===403?'Código de activación inválido o permiso revocado.':'El servicio de notificaciones no respondió correctamente.');
   if(options.method==='DELETE'){
     if(r.status!==204)throw Error('Revocación sin confirmar.');
     return null;
   }
   if(options.method==='POST'&&r.status!==201)throw Error('Alta sin confirmar.');
   return r.json();
 }
 function applicationKey(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0))}
 async function registration(){return navigator.serviceWorker.register(new URL('program-sw.js',location.href),{scope:'./',updateViaCache:'none'})}
 async function setup(user,code){
   if(!configured()||!supported())throw Error('Notificaciones push no disponibles en este dispositivo.');
   if(!user?.id||!user.revision||!code?.trim())throw Error('Ingresa el código de activación.');
   // Solicitud de permiso iniciada únicamente por el botón de activación.
   if(Notification.permission==='denied')throw Error('Habilita las notificaciones en los ajustes del navegador.');
   if(await Notification.requestPermission()!=='granted')throw Error('No se concedió permiso de notificaciones.');
   if(device())throw Error('Desactiva primero los avisos existentes.');
   await registration();const reg=await navigator.serviceWorker.ready;
   const {publicKey}=await api('/v1/public-key');
   let sub=await reg.pushManager.getSubscription();
   if(sub&&!await sub.unsubscribe())throw Error('Revisa la suscripción anterior en el navegador.');
   sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:applicationKey(publicKey)});
   try{
     const result=await api('/v1/subscriptions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:code.trim(),userId:user.id,subscription:sub.toJSON()})});
     if(!result?.id||!result.revokeToken)throw Error('Alta sin confirmar. Solicita otro código.');
     try{localStorage.setItem(KEY,JSON.stringify({id:result.id,token:result.revokeToken,userId:user.id,revision:user.revision}))}
     catch(e){try{await api('/v1/subscriptions/'+encodeURIComponent(result.id),{method:'DELETE',headers:{Authorization:'Bearer '+result.revokeToken}})}catch{}throw e}
   }catch(e){await sub.unsubscribe().catch(()=>{});throw e}
 }
 async function disable(){
   const old=device();let localOk=false,serverOk=false,unknown=false;
   // Conservar la autorización de baja para reintentar si el servidor no responde.
   if(supported()){
     try{
       const r=await navigator.serviceWorker.getRegistration(new URL('./',location.href));
       const sub=await r?.pushManager.getSubscription();
       localOk=!!r&&(!sub||await sub.unsubscribe()||!await r.pushManager.getSubscription());
     }catch{}
   }
   if(old){
     try{await api('/v1/subscriptions/'+encodeURIComponent(old.id),{method:'DELETE',headers:{Authorization:'Bearer '+old.token}});serverOk=true}catch(e){unknown=!!e.revokedOrUnknown}
   }
   if(old&&localOk&&unknown){
     // Puede haber caducado o haberse revocado desde administración.
     if(device()?.id===old.id)localStorage.removeItem(KEY);
     return 'Avisos desactivados en este navegador. El servidor no reconoció la baja. Verifica el dispositivo con administración.';
   }
   if(old&&!serverOk){
     throw Error(localOk?'Avisos desactivados en este navegador. Reintenta la baja del servidor.':'No se confirmó la baja. Reintenta con conexión.');
   }
   if(old&&device()?.id===old.id)localStorage.removeItem(KEY);
   return localOk?'Avisos desactivados en este dispositivo y en el servidor.':'El servidor confirmó la baja de avisos.';

 }
 function sameUser(user){const d=device();return !d||!!(user&&d.userId===user.id&&d.revision===user.revision)}
 g.ZalinelProgramPush={configured,supported,device,setup,disable,sameUser};
})(window);

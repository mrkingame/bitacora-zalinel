/* No intercepta fetch, no cambia la caché de la aplicación ni accede a Dropbox. */
'use strict';
const ROOT=self.registration.scope;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let p={};try{p=event.data?.json()||{}}catch{}
 const count=Number.isSafeInteger(p.count)&&p.count>0?Math.min(p.count,999):1;
 const tone=['blue','amber','red'].includes(p.tone)?p.tone:'amber';
 const title=tone==='red'?'ZALINEL · Programa modificado':tone==='blue'?'ZALINEL · Nuevo programa':'ZALINEL · Reprogramación';
 const body=count===1?'Hay un cambio en Programa. Abre Terreno para revisarlo.':count+' cambios en Programa. Abre Terreno para revisarlos.';
 // Sin datos sensibles en la pantalla de bloqueo; el detalle exige abrir Terreno.
 event.waitUntil(self.registration.showNotification(title,{body,icon:new URL('icon-192.png',ROOT).href,badge:new URL('icon-192.png',ROOT).href,tag:typeof p.tag==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(p.tag)?p.tag:'zalinel-programa',data:{module:'programa'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
   const url=new URL('programa.html?v=180',ROOT).href;
   for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
     if(c.url.startsWith(ROOT)&&new URL(c.url).pathname===new URL(url).pathname){await c.focus();return}
   }
   await self.clients.openWindow(url);
 })());
});

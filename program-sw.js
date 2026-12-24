/* No intercepta fetch, no cambia la caché de la aplicación ni accede a Dropbox. */
'use strict';
const ROOT=self.registration.scope;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let p={};try{p=event.data?.json()||{}}catch{}
 const notes=p?.module==='bitacora';
 const title=notes?'Cambio en Bitácora':'Cambio en Programa';
 const body='Abre Terreno para revisar los cambios.';
 // Sin datos sensibles en la pantalla de bloqueo; el detalle exige abrir Terreno.
 event.waitUntil(self.registration.showNotification(title,{body,icon:new URL('icon-192.png',ROOT).href,badge:new URL('icon-192.png',ROOT).href,tag:typeof p?.tag==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(p.tag)?p.tag:'zalinel-programa',data:{module:notes?'bitacora':'programa'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
   const notes=event.notification.data?.module==='bitacora';
   const url=new URL(notes?'bitacora.html?abrir=buzon&v=1100':'programa.html?v=190',ROOT).href;
   for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
     if((!notes||new URL(c.url).searchParams.get('abrir')==='buzon')&&c.url.startsWith(ROOT)&&new URL(c.url).pathname===new URL(url).pathname){await c.focus();return}
   }
   await self.clients.openWindow(url);
 })());
});

(function(){
 'use strict';
 let pending,installed=false;
 const mode=matchMedia('(display-mode: standalone)');
 const get=id=>document.getElementById(id);
 function update(){
   const b=get('install-app');
   const done=installed||mode.matches||!!navigator.standalone;if(b)b.hidden=done;
   if(get('install-state'))get('install-state').textContent=done?'Terreno ya está instalado en este dispositivo.':'Instala Terreno para abrirlo como aplicación.';
 }
 window.addEventListener('beforeinstallprompt',e=>{
   e.preventDefault();pending=e;update();
 });
 window.addEventListener('appinstalled',()=>{
   installed=true;pending=null;update();get('install-help')?.close();
 });
 mode.addEventListener?.('change',update);
 window.addEventListener('pageshow',update);
 document.addEventListener('DOMContentLoaded',()=>{
   const b=get('install-app'),help=get('install-help');
   update();
   b.onclick=async()=>{
     if(pending){
       const event=pending;
       pending=null;b.disabled=true;
       try{
         await event.prompt();
         await event.userChoice;
         return;
       }catch{}finally{b.disabled=false;update()}
     }
     get('install-guide').textContent=!isSecureContext?'Abre la versión HTTPS para instalar Terreno.':
       /iPad|iPhone|iPod/.test(navigator.userAgent)?'En Safari, toca Compartir y luego Agregar a pantalla de inicio.':
       !('onbeforeinstallprompt' in window)?'Este navegador no ofrece instalación directa. Abre Terreno en Chrome para Android y revisa su menú de instalación.':
       'En Chrome, abre ⋮ y busca Instalar aplicación o Agregar a pantalla principal → Instalar. Si solo ofrece un acceso directo, revisa si ZALINEL ya está en tus aplicaciones.';
     help.showModal();
   };
 });
})();

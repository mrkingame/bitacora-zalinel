# ZALINEL TERRENO

Aplicacion movil HTML asociada a `ZALINEL SUITE`.

## Fuente actual

La version operativa vigente se toma desde:

- `index.html` como inicio movil de ZALINEL Terreno
- `bitacora.html` como modulo Bitacora Terreno

## Instalacion en celular

1. Abrir la URL del repo en Chrome (Android)
2. Menu del browser → "Agregar a pantalla de inicio"
3. La app queda como icono en el menu del celular

## Dropbox

Enlazar desde la portada publicada en https://mrkingame.github.io/bitacora-zalinel/.
La portada recibe el retorno PKCE. Activar account_info.read en Dropbox y volver a enlazar.
El correo verificado del titular y los perfiles por ID + correo viven en /ZALINEL SUITE/data/usuarios/usuarios.json.
Restringir la escritura del padrón al administrador. La lista es visible para quienes pueden leer la carpeta.
Las solicitudes se envían automáticamente a data/usuarios/solicitudes. Dar edición en esa subcarpeta a los invitados y mantener el padrón en lectura. No contienen tokens.
Los perfiles controlan la interfaz. Cada módulo necesita conexión al ingresar. Dropbox controla los archivos.
Las notas antiguas de este navegador quedan para el titular. Los demás usuarios tienen claves locales por ID.
El boton de estado permite verificar, volver a enlazar o desconectar en este navegador.
Los modulos cargan dropbox-core.js y usan ZalinelDropbox con operaciones por carpeta.
La comprobacion de lectura no garantiza que una subida haya finalizado.

## Operation Suite

turnos.html consulta en modo lectura /ZALINEL SUITE/data/produccion.
Lista metadatos de produccion_turno_*.json y descarga el registro elegido bajo demanda.
La fecha del listado es orientativa. El detalle usa payload.fecha y el contexto del JSON.
No se incluyen datos de produccion ni credenciales en el repositorio.

## Bitacora

El Buzon consulta archivos BIT_*.html de Dropbox en tandas de hasta seis archivos.
La busqueda filtra los mensajes cargados. Las fotos vienen dentro del HTML,
se descartan en la lista y se recuperan al abrir el detalle. Solo lectura.

Bitacora exporta HTML hacia Dropbox en `/ZALINEL SUITE/data/bitacora` cuando DBX esta enlazado.
Si Dropbox no confirma la subida, la nota queda pendiente para reintentar.

## Pulse y Programa

Pulse consulta turnos ZH780L-40 por tandas, con fechas de los JSON y periodos
de calendario terminados en el ultimo turno cargado. El cumplimiento usa el
programa diario por formato. Los meses con conflicto no aportan metas.

Programa lee y guarda en data/programa, usando el contrato mensual de
Operation Suite. Una tanda debe corresponder a un solo mes. Valida la
revision de Dropbox y verifica el contenido tras guardar. No hay bloqueo
frente a ediciones offline sin sincronizar en otro equipo.
Programa y Pulse usan el archivo mensual principal aunque existan copias
en conflicto. Si solo quedan copias, no se crea un reemplazo automatico.
El acceso depende de los permisos de la cuenta Dropbox vinculada.

## Criterio de versionado

- este repositorio debe guardar la app vigente y su documentacion minima
- los respaldos locales se conservan fuera de Git
- la carpeta `CODEX/` puede mantener notas de trabajo, pero no sus backups historicos

## Relacion con la Suite

`ZALINEL TERRENO` sigue siendo una aplicacion separada, pero forma parte del ecosistema operativo de ZALINEL y
debe mantenerse coherente con la arquitectura de `ZALINEL SUITE`.

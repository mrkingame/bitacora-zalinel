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
La portada recibe el retorno PKCE y comprueba acceso a la carpeta de Bitacora.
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

## Criterio de versionado

- este repositorio debe guardar la app vigente y su documentacion minima
- los respaldos locales se conservan fuera de Git
- la carpeta `CODEX/` puede mantener notas de trabajo, pero no sus backups historicos

## Relacion con la Suite

`ZALINEL TERRENO` sigue siendo una aplicacion separada, pero forma parte del ecosistema operativo de ZALINEL y
debe mantenerse coherente con la arquitectura de `ZALINEL SUITE`.

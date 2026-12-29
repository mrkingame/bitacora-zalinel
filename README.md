# ZALINEL TERRENO

Aplicacion movil HTML asociada a `ZALINEL SUITE`.

## 1.17.0 · 29/12/2026 20:00 (Chile)

Programa identifica los pedidos pendientes en gris y los reprogramados en azul por día y formato. El cumplimiento figura como «No confirmado» mientras no haya producción verificada. Sin cierre automático ni cambios de sesión o permisos.

## 1.16.0 · 29/12/2026 06:33 (Chile)

Centro de Comunicaciones y avisos en la campana existente. Tópicos críticos, filtros y contadores por ámbito, compromiso de fecha por lectores autorizados y cierre exclusivo del autor con permiso vigente. Carga paralela de temas y tópicos, contactos bajo demanda. Nexo verifica identidad personal y audiencia. Recuento de no leídos por página solo en el portal. D1 007 y 008 aditivas, sin avisos retroactivos ni altas individuales.

## Fuente actual

La version operativa vigente se toma desde:

- `index.html` como inicio movil de ZALINEL Terreno
- `centro-comunicaciones.html` como Centro de Comunicaciones (etapa 3)
- `bitacora.html` como redactor Bitacora Terreno

## Seleccionar activo

Toca el activo de trabajo al inicio para ver los activos asignados a tu sesión. Seleccionar uno actualiza los módulos disponibles; el activo actual queda marcado. **Por jerarquía** filtra por cliente, planta, área y proceso, usando exclusivamente las asignaciones de la sesión; no concede permisos a ámbitos superiores.

## Instalación y avisos en Android

1. Abre [Terreno](https://mrkingame.github.io/bitacora-zalinel/) en Chrome, abre **Configuración** > **Aplicación** y toca **Instalar**. Si no aparece el diálogo del navegador, revisa el menú de Chrome y busca **Instalar aplicación** o **Agregar a pantalla principal → Instalar**. El botón se oculta al ejecutar Terreno en modo independiente.
2. Con acceso a Programa, abre la campana para leer cambios; abre Configuración > Avisos para activarlos y hacer pruebas. El contador indica cambios pendientes. Gris indica que el servicio no está disponible, ámbar indica que hay que revisar la activación y verde que el dispositivo tiene permiso, suscripción y constancia local de alta para esa cuenta. El indicador no consulta el estado actual del servidor.
3. Si ya tienes el alta, conserva la sesión y pulsa **Prueba local**. Si no ves el aviso, revisa los permisos del sitio en Chrome y los de la aplicación en Android. Si lo ves, falta verificar por separado el envío desde el servidor. Instalar la aplicación no garantiza la entrega.
4. Para una prueba completa usa un dispositivo de ensayo, sin datos operativos. Comprueba el alta, un aviso de fondo, la apertura de Programa con un borrador y la baja. El diagnóstico local no muestra claves ni direcciones de suscripción.

Referencias de instalación de [Chrome](https://web.dev/articles/install-criteria) y [gestión del diálogo](https://web.dev/learn/pwa/installation-prompt).

## Dropbox

Enlazar desde la portada publicada en https://mrkingame.github.io/bitacora-zalinel/.
Dropbox OAuth PKCE vincula el almacenamiento del dispositivo. En Configuración > Usuarios y permisos se crean usuarios personales de Terreno en data/usuarios/usuarios.json. El padrón v3 admite perfiles v1 y v2. Publicar Terreno v1.0.0 antes de guardar usuarios desde Configuración.
Crear usuario en la pantalla de ingreso requiere el verificador alta_admin del padrón. El alta usa la revisión de Dropbox y confirma la escritura. El PIN es un control local.
La contraseña de Terreno se verifica en el cliente. No reutilizar contraseñas corporativas.
La sesión persiste en localStorage. La portada actualiza el perfil al volver tras 15 minutos o con Actualizar acceso. Sin conexión se conserva el perfil anterior. Cerrar sesión mantiene Dropbox enlazado. Desconectar Dropbox elimina ambas sesiones locales.
Los permisos de la interfaz no limitan el token de Dropbox. Para retirar un dispositivo, revocar la autorización en Dropbox.

## Activo de trabajo

La portada combina config/activos.json y config/contextos.json de Dropbox con los permisos por activo de usuarios.json. Al guardar un perfil se usa permisos_por_activo, con permisos como proyección de ZH780L-40. Sin mapa se conserva el acceso previo únicamente en ZH780L-40. Cada usuario recuerda su última selección. Un único activo se abre automáticamente. Para cambiar permisos en este dispositivo usar Dropbox enlazado → Actualizar acceso.
El alta y Configuración admiten perfiles rápidos y copia de permisos compatibles. Las restricciones son de interfaz y no limitan la cuenta de almacenamiento.
Programa y Visor turno se limitan al contexto productivo ZH780L-40. Cronograma utiliza el activo elegido en Inicio. Bitácora exporta el contexto en zalinel-bit-contexto, conserva el formato BIT_ y las claves antiguas de ZH780L-40. El buzón clasifica los HTML sin contexto como ZH780L-40. Los archivos se leen en tandas.

## Operation Suite

turnos.html consulta en modo lectura /ZALINEL SUITE/data/produccion.
Lista metadatos de produccion_turno_*.json y descarga el registro elegido bajo demanda.
La fecha del listado es orientativa. El detalle usa payload.fecha y el contexto del JSON.
No se incluyen datos de produccion ni credenciales en el repositorio.

## Centro de Comunicaciones — etapa 3

El Centro abre los últimos tópicos del activo en el portal protegido por Access. Los tópicos generales y privados conservan su historial. El chat desplegable permite entrar a General, Directo y canales privados según permisos. Se muestran hasta 100 mensajes por conversación autorizada sin borrar el historial. +Nota, lector y filtros de Bitácora siguen disponibles.

## Bitacora

El Buzon consulta archivos BIT_*.html de Dropbox en tandas de hasta seis archivos.
La busqueda filtra los mensajes cargados. Las fotos vienen dentro del HTML,
se descartan en la lista y se recuperan al abrir el detalle. Solo lectura.

Bitacora exporta HTML hacia Dropbox en `/ZALINEL SUITE/data/bitacora` cuando DBX esta enlazado.
Si Dropbox no confirma la subida, la nota queda pendiente para reintentar.

Las notas se confirman tras verificar la escritura local. La edición de texto y fotos se aplica al guardar. Web Locks coordina las pestañas del mismo origen por usuario y activo. Sin Web Locks se comprueban los datos antes y después de escribir, sin exclusión mutua. Actualizar con ↻ conserva el borrador de una nota nueva.

La exportación requiere HTTPS. El índice conserva las firmas anteriores y usa SHA-256 para nuevos recibos. Si falta una nota local de un HTML compartido, no se sustituye ese archivo. Si Dropbox responde y falla el registro local, reintentar en la misma pestaña recupera el recibo. Si la pestaña se cerró o la respuesta no llegó, comprobar el buzón antes de repetir. La protección por revisión de archivos remotos de Bitácora queda pendiente.

## Pulse y Programa

Operation Suite integra Pulse. El listado usa metadatos de Dropbox. La selección individual consulta un turno y el programa del mes. Los filtros por nombre usan la fecha de turno al final del archivo. Ver indicadores descarga solo candidatos del periodo y valida fechas del JSON. Actualizar limpia la caché en memoria.
Los permisos turnos (ficha) y pulse (indicadores) se conservan de forma independiente. pulse.html redirige al visor unificado.

Programa lee y guarda en data/programa, usando el contrato mensual de
Operation Suite. Una tanda debe corresponder a un solo mes. Valida la
revision de Dropbox y verifica el contenido tras guardar. No hay bloqueo
frente a ediciones offline sin sincronizar en otro equipo.
Programa y Pulse usan el archivo mensual principal aunque existan copias
en conflicto. Si solo quedan copias, no se crea un reemplazo automatico.
El acceso depende de los permisos de la cuenta Dropbox vinculada.

Programa ofrece Semana, Mes y Hoy. Mes muestra los pedidos por día, permite navegar por meses y seleccionar una fecha para consultar, crear o editar pedidos según el permiso. Hoy abre la vista diaria en la fecha vigente y permite avanzar o retroceder por día. El historial se filtra por la vista activa.

Nuevo pedido selecciona la fecha vigente en Santiago salvo al tocar un día en Mes. En ese caso muestra y utiliza la fecha seleccionada. El botón + conserva el día elegido. Anular o eliminar un pedido requiere Edición de Programa en el activo, confirmación explícita y una nueva consulta del padrón antes de escribir. La eliminación es definitiva e incluye las reprogramaciones del pedido. Los avisos con autor se conservan en payload.avisos_terreno del mismo JSON mensual. Anular conserva el pedido y permite restaurarlo en Operation Suite. El guardado exige la revisión de Dropbox y verifica el contenido.

## Revisión del piloto 1.8.1

La URL pública del piloto se configura en program-push-config.js. No contiene secretos. Antes de publicar, comprobar lo siguiente con una copia aislada por HTTPS y el origen autorizado exacto en el Worker. No abrir la copia desde file://.

1. Confirmar TLS, /health con ok verdadero y CORS para GET /v1/public-key y las solicitudes OPTIONS de POST y DELETE. El origen de producción es https://mrkingame.github.io, sin ruta. Un origen de ensayo distinto requiere su propia autorización en el piloto.
2. Usar Chrome Android y un perfil de prueba con acceso a Programa. Comprobar que un perfil sin permiso no ofrece el alta. En Inicio, abrir la campana, pulsar Activar avisos, ingresar un código personal vigente y conceder permiso. Verificar el mensaje de alta y el estado administrativo. No compartir códigos, tokens ni capturas de las solicitudes.
3. Con Terreno cerrado normalmente y el teléfono bloqueado, provocar un cambio ficticio autorizado. Debe aparecer «Cambio en Programa» sin cantidades, formato ni autor. Al tocarlo se abre Programa. Repetir con un borrador abierto y comprobar que se conserva.
4. Desactivar push, comprobar la baja administrativa y repetir el cambio. Si solo se confirmó la baja local, reintentar con conexión. Si el servidor no reconoce la baja, consultar a administración. Los avisos internos de la app abierta continúan funcionando.

## Avisos de Programa

Terreno consulta la revisión de los JSON de Programa cada 15 segundos mientras una pantalla esté visible, descarga solo revisiones nuevas y muestra avisos de colores. La primera consulta establece una línea base; cada usuario y activo conserva sus avisos pendientes por navegador. No modifica datos de Programa ni cambia el permiso de escritura del módulo abierto. El botón Revisé los cambios confirma solo los avisos mostrados.

Push con Terreno cerrado requiere desplegar el servicio de notificaciones por separado (ver documentación de la entrega). Con program-push-config.js vacío está desactivado de forma explícita. El service worker no intercepta solicitudes ni administra la caché. El administrador genera un código de activación de un solo uso para cada usuario; la notificación de bloqueo no contiene datos de producción.

## Criterio de versionado

Terreno lleva su propia versión X.Y.Z, independiente de la Suite. El pie de index.html identifica la entrega instalada y su hora en Santiago de Chile (datetime con desfase UTC). Es un valor fijo de la entrega.

- X cambia con la arquitectura o el alcance mayor y reinicia Y y Z.
- Y cambia con la lógica operativa, cálculos, flujos o integraciones y reinicia Z.
- Z cambia con ajustes visuales, textos o correcciones sin cambios de lógica.

Al cerrar cada entrega, aplicar una sola vez el nivel mayor que corresponda. Actualizar juntos versión, fecha y hora del pie y el historial siguiente. No contar respaldos, pruebas, sincronizaciones ni cambios de datos.

## Cronograma

El visor lee los archivos de cronograma con tareas y ejecuciones en /ZALINEL SUITE/data/cronograma. Publicar v1.1.0 y actualizar los dispositivos antes de asignar Ejecución. Elegir Lectura o Ejecución para cada activo en Usuarios y permisos. Pulsar Actualizar acceso en la portada. Sin permiso se oculta el visor.
Por ejecutar muestra las tareas de hoy y vencidas con los filtros activos. La ficha habilita la ejecución con responsable automático, hora del celular y observaciones opcionales. Una ejecución por tarea y día. Las programaciones puntuales se cierran sin cambiar la programación base. Las tareas futuras, canceladas y eventos de Operation Suite son de consulta. La creación y reprogramación se mantienen en la Suite.
Al confirmar se comprueban el perfil, el activo y la revisión del archivo original. Se exige una revisión válida de la descarga y se usa update con strict_conflict. El resultado se descarga otra vez para verificar revisión y contenido. Ante un conflicto se conserva el texto mientras la ventana esté abierta y se requiere revisión manual antes de repetir. El dictado requiere compatibilidad y permiso de micrófono.
Cada activo usa el contexto completo, la modificación más reciente y, en empate, el nombre canónico. El archivo sin contexto solo se usa como respaldo para ZH780L-40 y se identifica en pantalla. Al cambiar las reglas de fechas de cronograma-core.html, comparar las funciones equivalentes de cronograma-fechas.js.
Hoy y Semana cuentan las actividades del calendario (lunes a domingo), incluidas las canceladas, con los filtros aplicados. Vencidas sigue la próxima fecha pendiente de la Suite. Sin programar muestra tareas abiertas sin fecha ni próxima intervención fechada.

## Historial de Terreno

- 1.11.0 · 25/12/2026 17:55 (Santiago de Chile). Centro de Comunicaciones, primera etapa: lector Bitácora integrado en Bandeja, registro original mediante botón Nota y cabecera común. Comunicaciones cerradas hasta alta individual. Validación Edge con datos y perfiles ficticios; sin cambios de sesión, almacenamiento, avisos ni archivos de datos. Pendiente Android físico.
- 1.10.3 - 24/12/2026 18:23 (Santiago de Chile). Cronograma: omitir una ocurrencia no cancela repeticiones futuras; proyecciones canceladas corregidas. Reconoce reprogramaciones puntuales y estado En evento, con ejecución bloqueada mientras Operation Suite mantiene el evento abierto. Conserva historial, contexto y revisión Dropbox. Sin cambios de sesión, permisos ni Worker.
- 1.10.2 - 24/12/2026 15:45 (Santiago de Chile). Configuración centralizada, campana e iconos horizontales, Dropbox y sesión personal en Configuración. Selector rápido de activos autorizados con filtros por cliente, planta, área y proceso. Sin cambios de permisos, datos ni Worker servidor.
- 1.10.1 — 24/12/2026 09:39 (Santiago de Chile). Tarjetas guardadas de Bitácora: tipo y hora, clasificación en filas adaptables y acciones táctiles de editar/eliminar visibles sin desplazamiento horizontal. Sin cambios en captura, borradores, permisos, contratos, avisos, datos ni Worker servidor.
- 1.10.0 — Publicada el 24/12/2026 07:28 (Santiago de Chile). Bitácora prioriza la redacción, selector de siete tipos con descripción, clasificación opcional sin criticidad preasignada y cabecera simplificada. Conserva contratos y permisos; exporta etiquetas como texto escapado y conserva borradores entre modalidades sin guardar metadatos ocultos. Sin cambios del Worker servidor, ni de almacenamiento. Pendiente validación Android física.

- 1.9.0 · Candidata local del 23/12/2026 19:38 (Santiago de Chile). Avisos push independientes de Programa y Bitácora. Piloto ZH780L-40 para Lectura o Total de Bitácora. Las altas anteriores conservan Programa y pueden habilitar Bitácora desde la campana. Requiere el Worker compatible. El contador de la campana sigue siendo de Programa.
- 1.8.2 · 23/12/2026 19:09 (Santiago de Chile). Instalación desde portada, campana con pendientes, diagnóstico y prueba local. Revisión en Edge con servicios simulados. Pendiente Android físico.
- 1.8.1 · 23/12/2026 18:36 (Santiago de Chile). Piloto HTTPS para avisos con Terreno cerrado. Alta mediante código personal, baja confirmada y notificación genérica. Revisión local sin modificar las sesiones ni los pedidos. Pendiente validación de extremo a extremo en Android.
- 1.8.0 · 23/12/2026 17:56 (Santiago de Chile). Programa incorpora calendario mensual interactivo, unifica Día/Hoy y añade avisos automáticos en Terreno y soporte push optativo. Sin cambios del contrato JSON ni de la lógica de escritura de pedidos. Probado en Edge con datos simulados. Push nativo deshabilitado hasta configurar el servicio y validarlo en Android.
- 1.7.0 · 23/12/2026 06:32 (Santiago de Chile). Cronograma conserva duracion_dias por tarea o programación puntual. El rango incluye ambos extremos y se registra el inicio como fecha programada original. Sin cambios de sesión.
- 1.6.0 · 22/12/2026 18:56 (Santiago de Chile). Programa incorpora anulación y avisos con nombre de usuario en la misma revisión de Dropbox. Sin migración de sesión. Prueba en Edge con Dropbox simulado, pendiente validación móvil.

- 1.5.0 · 21/12/2026 22:03 (Santiago de Chile). Bitácora verifica el guardado, conserva borradores ante fallos y protege las exportaciones incompletas. Pruebas en Edge con datos simulados. Sin migración. Pendiente prueba en celular.

- 1.4.1 · 21/12/2026 21:21 (Santiago de Chile). Cabecera común de Cronograma en Bitácora, Buzón, Visor turno y Programa. Usar cabecera.css y terreno-bar en nuevos módulos, con regreso al nivel anterior y actualización de la vista sin perder borradores.

- 1.4.0 · 21/12/2026 21:05 (Santiago de Chile). Cronograma tacha cada ejecución en su fecha programada. La fecha real queda en el historial y sigue controlando el registro diario. Prueba aislada con PM-027 y cambio de año. Sin migración.

- 1.3.0 · 21/12/2026 20:58 (Santiago de Chile). Eliminación de pedidos con Edición y fecha actual en Nuevo pedido. Pruebas móviles con Dropbox simulado, revisión concurrente y revocación de permiso.

- 1.2.0 · 19/12/2026 12:15 (Santiago de Chile). Cronograma reconoce las frecuencias semestral (182 días) y anual (365 días) de la Suite 0.52.0; antes se mostraban cada 7 días. Al ejecutar, la próxima intervención parte del día programado y no de la fecha del celular, igual que la Suite 0.52.2; así una ejecución atrasada ya no duplica la siguiente.

- 1.1.0 · 19/12/2026 10:36 (Santiago de Chile). Ejecución móvil de mantención por activo, notas con dictado, fecha programada original y protección por revisión de Dropbox.

- 1.0.0 · 19/12/2026 09:48 (Santiago de Chile). Selector general de activo, permisos por equipo, aislamiento de notas y módulos dinámicos.

- 0.2.0 · 19/12/2026 00:18 (Santiago de Chile). Visor de Cronograma por activo con calendario, filtros, detalle e historial. Permiso de lectura independiente.

- 0.1.0 · 19/12/2026 00:06 (Santiago de Chile). Primera referencia de versión en portada. Se conserva la aplicación existente sin migraciones ni numeración retroactiva.

## Archivos del proyecto

- este repositorio debe guardar la app vigente y su documentacion minima
- los respaldos locales se conservan fuera de Git
- la carpeta `CODEX/` puede mantener notas de trabajo, pero no sus backups historicos

## Relacion con la Suite

`ZALINEL TERRENO` sigue siendo una aplicacion separada, pero forma parte del ecosistema operativo de ZALINEL y
debe mantenerse coherente con la arquitectura de `ZALINEL SUITE`.

- 1.11.1 - 26-12-2026 08:00 (Santiago de Chile). Correccion del boton Nota al regresar del editor: ajuste del area visible en Android/PWA y margen inferior seguro. Filtro de Bitacora: fecha primero, tipo, criticidad e impacto. Pruebas Edge con navegacion y viewport reducido simulado; pendiente Android fisico. Sin cambios de datos ni avisos.

- 1.12.0 - 28-12-2026 01:37 (Santiago de Chile). Mi sesion central abre perfil HTTPS verificado; conserva sesion operativa, Dropbox y permisos vigentes. Sin modificar avisos ni datos. Comunicaciones reales aun deshabilitadas.

- 1.13.0 - 28-12-2026 10:15 (Santiago de Chile). General y Directo desde Canales en una pestaña protegida. Se conservan la sesión local, Bitácora y los avisos existentes. Pruebas en Edge con datos ficticios. Pendiente Android físico.

- 1.14.0 - 28-12-2026 10:57 (Santiago de Chile). Tópicos, canales privados y chat desplegable. Se conserva la sesión y la cabecera del módulo. Pendiente validar Android físico.

- 1.15.0 - 28-12-2026 20:16 (Santiago de Chile). Centro de Comunicaciones: diseño de Claude para escritorio y móvil con cabeceras institucionales distintas. Jerarquía autorizada, temas, foro con respuestas vinculadas y estados, fecha comprometida en resolución y conclusión; chat General, Canales y Privados. Se muestran los últimos 100 mensajes por conversación sin borrar historial. Bitácora histórica en Suite de solo lectura y nota rápida en Terreno. D1 005/006 aditivas; fotos deshabilitadas y permisos superiores sin concesiones. Pruebas locales Edge/Miniflare; pendiente validación física y dos usuarios reales.

- 1.15.1 - 28-12-2026 21:45 (Santiago de Chile). Centro abre directamente el foro protegido en otra pestaña. Bitácora conserva el selector para crear notas y leer el buzón. Sin cambios de sesión, permisos ni almacenamiento.

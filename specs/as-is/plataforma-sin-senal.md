# As-is · Sin señal (APK): qué se ve, qué se guarda y qué sale después

> Fecha de corte: **26/11/2026**. Nace del reclamo de José (lunes 24/11, obra en Aucallama, zonas sin
> red ni datos): no cargaban los chats ni los servicios, no pudo registrar fotos, videos ni ubicaciones,
> ni hacer la visita técnica. Este archivo junta el modelo sin señal de toda la app; cada módulo
> conserva su detalle en su propio as-is.

## 1. La regla

- **Lo que ya se vio, se ve sin señal.** Cada lista y cada detalle que el server mandó queda en el
  teléfono y se pinta primero; la red confirma o corrige por detrás.
- **Lo que se hace, se encola.** Cada escritura es un hecho con su clave propia (idempotente), en una
  cola en disco con sus archivos copiados a `documentDirectory`. Sale sola cuando vuelve la red.
- **El server manda.** Una respuesta fresca reemplaza la copia; una negativa (sin acceso, no existe)
  la borra. Un 401 real vacía todo, como siempre (`forgetRevokedSession`).
- **Nada se borra solo.** Lo rechazado queda a la vista con su motivo.

## 2. Qué funciona hoy

| Qué | Sin señal | Dónde |
| --- | --- | --- |
| Arranque con sesión guardada | Entra a la lista; solo un 401 real cierra la sesión | `App.tsx`, `auth/arranque.ts` |
| **Arranque de la PWA sin señal** (22/12) | El service worker guarda con la app los scripts de fuera de `/assets/` (`/tema-inicial.js`, `/arranque.js`): primero la red, sin señal el guardado | `web/public/sw.js` |
| Lista de chats | La copia del disco (hasta 50), también si la red falla antes que el disco | `chat/ChatListScreen.tsx`, `chat/chatsGuardados.ts` |
| Selectores de chat (formularios, barra de audio) | La misma copia | `ui/TabsShell.tsx` |
| Mensajes de un chat | Los guardados en SQLite (abiertos antes, llegados en vivo o hidratados) | `chat/mensajesGuardados.ts` |
| Hidratador de historiales | Corre al arrancar y otra vez al reconectar (como mucho cada 10 min) | `App.tsx`, `chat/networkReturn.ts` |
| Texto | Cola `lilachat-outbox`, sale al conectar | `chat/outboxStore.ts` |
| **Ubicación (fija y en tiempo real)** | **La misma cola que el texto** desde el 18/12; ver §3-quater | `chat/useClipSharing.tsx`, `location/sendQueuedLocation.ts`, `shared/outbox.ts` |
| Fotos, videos, voz y archivos del chat | Cola `lilachat-cola-archivos`, copia en `documentDirectory/cola-archivos/` | `chat/colaDeArchivos.ts` |
| Espacios, chats del espacio y canales de cliente | Copia del disco por espacio (`lilachat:space-cache:`) | `spaces/spaceCache.ts` |
| Pestaña «Servicios» de un chat abierto sin pasar por la lista del espacio | El cliente sale de las listas guardadas de todos los espacios | `spaces/clients/useSpaceClients.ts` |
| **Canal de cliente en la web (PWA)** (22/12) | Los clientes de cada espacio se guardan en la base local de la persona (`meta`, `space-clients:<espacio>`); abierta sin señal, el canal conserva su ícono y sus pestañas (Servicios, Cuenta, Checklist) y la lista del espacio su sección «Clientes». Cerrar sesión borra la base Abierta en frío sin conexión la web no tiene token: desde el 31/12 la lista lee igual la copia, y quien pide la copia mientras se lee espera esa misma lectura (antes salía sin «Clientes» y el cliente como canal con candado: la segunda lectura volvía vacía) | `web/src/spaces/clients/useSpaceClients.ts` |
| **Detalle de un servicio** (pedidos, informes, mapa, Drive) | **Copia del disco** con la línea «Sin señal · datos guardados el …» y «Reintentar» | `spaces/clients/useServiceAsk.ts`, `savedServiceAnswers.ts`, `shared/savedServiceAnswer.ts` |
| Lista del Drive | Copia del disco | igual |
| **Detalle y Drive de un servicio en la web (PWA)** (30/12) | La base local de la persona (`meta`, `service-answer:…`), mismo motor que el APK; «Sin conexión · datos guardados el …». Las fotos de lila vistas quedan en el service worker (`obrix-drive-pictures`, 300, 1 MB cada una). Subir o abrir lo no visto avisa que hace falta conexión. Cerrar sesión borra la base y las cachés del Drive | `web/src/spaces/clients/keptServiceAnswers.ts`, `useServiceAsk.ts`, `web/public/sw.js`; ver `obra-drive.md` §2-quater |
| **Visita técnica** (datos, entrevista, puntos, fotos y videos, terminar) | **Cola de campo** + copia en el teléfono; ver §3-bis | `spaces/visits/useVisit.ts`, `visitJobs.ts`, `shared/visitOffline.ts` |
| ⚡ de un chat | La última lista de acciones guardada | `chat/commands/useChatCommands.ts` |
| **Formularios del ⚡ (PWA y APK)** | **Se abre la copia y el envío queda en cola**; ver §3-ter | `web/` y `app/src/chat/commands/offline/`, `shared/formDesk.ts` |
| **Pendientes y checklist del canal** | El plan guardado; marcar y subir evidencia van por la cola de campo | `chat/workPlan/useWorkPlan.ts`, `evidenceUpload.ts`, `shared/taskOffline.ts` |
| **Observaciones (REG-OBS, LEV-OBS) e IAA** | El informe guardado; registrar, levantar y medir un área van por la cola de campo | `spaces/clients/fieldWriteJobs.ts`, `shared/fieldWrites.ts` |
| **Mapa de la obra** | El último mapa que dibujó Portal (sin «Abrir en Portal» sin red) | `spaces/clients/ServiceMapPanel.tsx` |
| **«Registrar avance»** | Avance y fotos en un trabajo de la cola; la foto sube al Drive primero, con su clave | `workMap/manualProgressJobs.ts` |
| **Etapas: inicio, fin y avance** (23/12) | Cada extremo y cada avance es un trabajo `stage_write` de la cola; la lista guardada se ve sin señal | `clients/stages/stageJobs.ts`, ver `obra-etapas.md` |
| Informe nuevo de un tipo nunca abierto | Con señal, abrir «Servicios» deja listos los formularios de cada tipo | `reports/reportQueueStore.ts` › `prepareReportTypes` |
| Informes de campo (secciones y fotos) | Cola propia, ver `obra-informes.md` | `spaces/clients/reports/reportQueueStore.ts` |
| **Fotos, videos y documentos al Drive del servicio** | **Cola de campo**: se guardan en el teléfono y suben solos | `spaces/clients/fieldQueueStore.ts`, `useDriveUpload.ts`, `shared/fieldQueue.ts` |
| **Subir con la app atrás** | Con algo pendiente, el socket no se pausa y el servicio en primer plano lo sostiene hasta terminar. Cuentan también las fotos de Despachos (`deskUploads.ts`). Se enciende y apaga solo por `serviceKeeper.ts`: nunca antes de 10 s de encenderlo, o Android cierra la app (17/12) | `chat/useUploadHold.ts`, `uploadHold.ts` |
| **Subir con la app CERRADA** | El sistema despierta `lilachat-colas` con red (WorkManager, cada 15 min o más): si en el disco queda algo, conecta, todas las colas salen, también las fotos y cambios de Despachos, y se desconecta (8 min como mucho por vez) | `sync/drainInBackground.ts`, `backgroundDrainPlan.ts` |
| Vuelta de la red | El socket reconecta en el acto (no espera hasta 30 s) y todas las colas salen | `App.tsx`, `chat/socketClient.ts` › `reconnectNow` |

### Todo el camino sin internet, de punta a punta (31/12)

José (31/12): para llegar al mapa se elige el canal del cliente, luego el servicio y recién ahí carga el mapa; ¿todo ese
camino abre sin internet? Probado en la web/PWA:

- **Web/PWA** (`scripts/e2e-web-offline-map.mjs`, contra el arnés con la web armada y su service worker, Chrome de 412 px
  con WebGL de la GPU): con conexión, espacio → canal del cliente → «Servicios» → servicio → «Mapa» → «Bajar mapa para usar
  sin señal» (887 KB, zona de 2,8 × 2,9 km). Después se cerró la pestaña, el navegador quedó sin conexión
  (`/api/health` no responde) y una pestaña nueva abrió la app en frío: lista de chats, canal con sus pestañas, la lista de
  servicios, el servicio con «Sin conexión · datos guardados el 31 dic, 11:23 a. m.» y el mapa con las calles de alrededor y
  los tramos con sus progresivas. Verde. La prueba encontró tres fallas, arregladas el mismo día: la sección «Clientes»
  faltaba en frío (arriba; la prueba ahora la exige), el menú «Más» del mapa no tomaba los toques en la web angosta y un navegador sin WebGL
  tumbaba la app (`obra-mapa-rediseno.md`).
- **APK** (`app/e2e/map-offline-path.sh`, tablet `lilarte-tablet`, debug contra el arnés, verde el 31/12): con señal abre el
  mapa y lo guarda (`map-field-download.yaml`; si el teléfono ya lo tiene, no lo baja otra vez), cierra la app, pone el
  emulador en modo avión, comprueba que el server no responde (`ping 10.0.2.2`) y abre la app en frío: la lista con
  «Clientes · 1», el canal, «Servicios», el servicio con «Sin señal · datos guardados el 31 dic, 11:52 a. m.» y el mapa con
  las calles de alrededor y los tramos (`map-offline-path.yaml`, 53 s). Capturas miradas. Metro llega por `adb reverse`,
  que no es la red del teléfono: el modo avión no lo corta.

### Detalle del servicio guardado (26/11)

- Reemplaza la regla del 30/10 «el Detalle no se guarda». Se guarda solo lo que el server ya le mandó
  a ESTA persona: la plata sale del lado del server para quien no la ve (`withoutMoney`).
- Se guardan `detail` y `files`. Nunca `account` ni `billing` (plata).
- Clave `lilachat:space-cache:<spaceId>:service-<kind>:<clientId>:<serviceId>`: `forgetSpace` y el
  cierre de sesión la borran con el resto del espacio. Más de 1,5 M caracteres no se escribe.
- Al abrir: la copia se pinta al instante con «Datos guardados el … · actualizando…», y la respuesta
  fresca la reemplaza. Sin señal queda «Sin señal · datos guardados el …» con «Reintentar»; al
  reconectar el socket se pide sola otra vez. Una negativa del server borra la copia.
- **Precarga:** abrir «Servicios» con señal guarda el detalle de los servicios abiertos (pendiente y
  en ejecución) que no tengan copia o la tengan de hace más de 6 h. De a uno, hasta 8 por visita, y se
  corta al primer «sin señal». Así el servicio de la obra ya está en el teléfono antes de salir.
- El error sin copia ahora trae «Reintentar» (antes había que volver y abrir de nuevo).

### Cola de campo (26/11)

- Un trabajo = un hecho con su clave (`FieldJob.key`, que viaja como `clientUploadId`: Portal no
  duplica un reenvío). Índice en AsyncStorage `lilachat:field-queue`; cada archivo copiado a
  `documentDirectory/field-queue/`. Lo que un trabajo ya terminó (`done`, p. ej. un `mediaId`) se
  guarda y no se repite.
- Sale solo con el socket conectado: al conectar (`alConectar`), al encolar y en cada reintento que
  vence. Sin red no hay temporizador corriendo. Un trabajo cada 1,5 s.
- `watchFieldRun` lee cada paso (abrir, enviar, aviso, subida): sin respuesta → reintenta para siempre
  con espera creciente hasta 60 s; server ocupado, 401, 408, 429 o un aviso que no llegó → reintenta,
  y a los 8 se rinde con «No se pudo enviar después de varios intentos. Toca «Reintentar».»; cualquier
  otra negativa (p. ej. 413) queda a la vista con las palabras de Portal.
- **Drive:** foto, video (con su sello de hora y GPS), documento y pegar del portapapeles van siempre
  por la cola, con señal o sin ella: «Guardado en el teléfono. Se sube al Drive solo, apenas haya
  señal.». Al llegar, la lista del Drive se vuelve a pedir y dice «Archivo subido al Drive.».
- **Franja del servicio** (`FieldQueueStrip`, sobre todas las pestañas y en el Drive solo): «N
  pendientes en el teléfono · salen solos apenas haya señal» y cada rechazado con «Reintentar» y
  «Descartar» (pregunta antes: borra la foto del teléfono).
- Al cerrar sesión se borra todo (`forgetFieldQueue`).

### Pendientes sin señal (26/11)

- El plan de etapas se guarda (`lilachat:space-cache:chat:<chat>:stages`) y se muestra sin red.
- Marcar o reabrir una tarea es un trabajo `task_toggle` que dice el estado que quiere (`done`): el server
  (`checklistRoutes.ts`) responde igual si ya está así, así que un reenvío nunca la vuelve a cambiar. Un
  toque nuevo de la misma tarea reemplaza al que esperaba (`supersededTicks`). La lista dibuja los toques
  en espera (`projectStages`).
- La evidencia es un trabajo `task_evidence`: el archivo sube como mensaje del canal con la clave del
  trabajo como `clientKey` (el server devuelve el mismo mensaje en un reenvío) y luego se une a la tarea
  (el server une un `seq` una sola vez). El `seq` queda guardado: un reintento solo une.
- Franja de pendientes del canal sobre «Pendientes».

### Observaciones e IAA sin señal (26/11)

- Registrar o levantar una observación y guardar un área medida (AR o foto con wincha) son trabajos
  `observation` de la cola: el pedido con su `entry_id`, los valores y cada foto o video con sus campos
  (`captura`). Portal encuentra el primero en un reenvío por `entradaId` y, sin `informeId`, lo archiva en
  el informe abierto del servicio (`findOpenReport`, verificado 26/11): nada espera a otro trabajo.
- El informe que Portal mandó se guarda (`lilachat:space-cache:<espacio>:field-report:<servicio>:<tipo>`)
  y se muestra sin red; una negativa de Portal gana a la copia. Al llegar un registro, el informe se pide
  otra vez. La franja de la cola sale arriba de las dos pantallas.
- Editar y quitar un área también son trabajos `observation`, sin archivos (`isDirectFieldWrite`): solo se
  lee el «Hecho» de Portal. Editar reescribe la medida entera, así que un reenvío queda igual; quitar dos
  veces es una negativa de Portal, visible con «Descartar». Mientras esperan, la lista ya los muestra
  (`projectAreaReport`: el área quitada no sale, la editada sale con su medida, y los totales cuadran).

### Mapa y «Registrar avance» sin señal (26/11)

- El mapa que Portal dibujó se guarda (`lilachat:space-cache:work-map:<cliente>:<servicio>`) y se
  muestra cuando la lectura falla; sin red no hay enlace a Portal.
- «Registrar avance» dentro de un servicio (`ServiceScopeContext`) es un trabajo `map_progress`: las fotos
  se guardan en el teléfono y, al salir, cada una sube al Drive con su clave (su `mediaId` queda guardado:
  un reintento no la sube dos veces) y después el avance con esos ids; Portal responde un reenvío del
  mismo `entry_id` como ya marcado. Sigue esperando la aprobación de un administrador.
- Las demás ediciones del mapa (calles, tramos, etapas, trabajos, borrar, importar, croquis) siguen
  necesitando señal.

### Formularios de cada tipo de informe (26/11)

Con señal, al abrir «Servicios» se lee una vez por espacio y proceso cada tipo de informe que el
teléfono nunca abrió (`prepareReportTypes`): leer un informe nuevo no crea nada en Portal (lo crea su
primera sección). Así un CTL-PIS o un CON-CAP nunca abierto se puede empezar sin red. Las observaciones
y el IAA tienen sus propios documentos y no entran aquí.

### Subir con la app atrás (26/11)

- Sin «Conexión permanente» el socket se pausa al ir atrás (así llega el push) y las colas solo salen
  con el socket. Desde el 26/11, mientras haya algo pendiente (cola de campo, informes, archivos y
  textos del chat, sin contar lo rechazado), el servicio en primer plano se enciende **con la app
  adelante** (Android no deja encenderlo desde atrás) y al ir atrás el socket no se pausa. Cuando no
  queda nada, el servicio se apaga y el socket se pausa como siempre.
- Mientras sostiene, el server ve a la persona en línea y no manda push: es solo el rato de la subida.
- Con la app cerrada (deslizada o matada por el sistema), desde el 26/11 la tarea `lilachat-colas`
  (`expo-background-task`, ya en el APK por el respaldo) despierta con red cada 15 min o más: lee las cuatro
  colas del disco (campo, informes, archivos y textos del chat, sin lo rechazado) y, solo si queda algo y la
  app no está viva, conecta el socket; todo sale por `alConectar`; para con dos chequeos vacíos seguidos o a
  los 8 min (`drainStep`) y desconecta, salvo que la app haya vuelto adelante. Se registra con la sesión y se
  borra al cerrarla. «Forzar detención» desde Ajustes de Android sí la apaga hasta abrir la app.

### Subidas que se reintentan (26/11)

`isRetryableUploadStatus` (`shared/media.ts`): 401, 408, 429, 502, 503 y 504 vuelven a la cola. Antes
solo 503: un corte del proxy mientras el server reiniciaba dejaba la foto en «No se envió» para
siempre. 400, 403, 413 y el resto siguen siendo «este archivo no va».

## 3. Lo que todavía necesita señal (pendiente, por lotes)

| Qué | Por qué hoy falla | Lote |
| --- | --- | --- |
| Chats secretos | La clave del otro no se guarda | aparte |
| Editar y borrar mensajes | **Ya van a la cola desde el 18/12** (§3-quater): se ven al instante y salen al volver la red | — |
| Zumbido y guiño | `nudge.tsx` (APK) y `sendNudgeBySocket` (web) emiten `msg.send` por el socket sin cola: sin red avisan y no quedan. Un zumbido que llega tarde no tiene sentido | queda así |
| Programar un mensaje (`/schedule`) | Lo agenda el server con su reloj: pide señal y lo dice | queda así |
| Crear el chat «Tú» al reenviar, buscar GIFs, abrir el contacto del teléfono | Piden red (o el selector del sistema) antes de encolar | queda así |
| Publicar un informe, PDF, «Terminar unidad» | Los hace Portal en el momento: exigen red y lo dicen | queda así |

## 3-bis. La visita técnica sin señal (26/11)

Hechos verificados en Portal `main` (`portalSiteVisitTools.ts`, `site-visit.repository.ts`): crear la
visita (`guardar_visita` de «Datos» sin `visitaId`) se deduplica por `entradaId` (`entryKey =
visita:<entradaId>`, índice único); un punto, por `entradaId` dentro de la visita; una foto, por
`clientUploadId` (en serie). La foto guarda su `takenAt`; **el punto no** (Portal le pone la hora del
server: hace falta un campo nuevo en `MARK_VISIT_POINT_ARGS`, decisión de José). Leer el borrador sin
visita no escribe nada.

- **Toda escritura va por la cola de campo**, con señal o sin ella: «Datos», entrevista, conclusión
  (`visit_section`), punto con su foto (`visit_point`), foto o video suelto (`visit_photo`) y
  «Terminar» (`visit_finish`). Motor `shared/visitOffline.ts`; envíos `app/spaces/visits/visitJobs.ts`.
- **Visita nueva sin señal:** «Crear visita» abre «Datos» desde la plantilla del espacio y la visita
  nace en el teléfono como `local-<clave>`; la clave es el `entradaId` de su «Datos» (nuestro server
  la deja pasar desde `2566f9fe`). Sale primero; lo demás de esa visita espera su id de Portal
  (`visitJobBlocked`) y la pantalla cambia sola a ella (`resolveLocalVisit`, `lilachat:field-visit-ids`).
  «Terminar» sale último, cuando no queda nada más de la visita; si Portal dice «Falta: …», queda
  rechazado a la vista con eso.
- **Lectura:** lo que manda el server se guarda (`visitCopies.ts`: la plantilla y cada visita por id) y
  la pantalla dibuja la cola encima (`projectVisit`): el punto nuevo con su número, lugar, hora y
  «Sin enviar»; fotos, videos y respuestas en sus cifras. Sin señal: la copia guardada o la plantilla.
  Una visita nueva sin enviar sale en «Visitas abiertas» (`localVisitRows`).
- **Plantilla lista antes de salir:** al cargar el ⚡ de un chat que ofrece «Visita técnica» se pide
  la visita sin id (no escribe en Portal) y se guarda, como mucho cada 6 h por espacio.
- **El ⚡ sin señal:** la lista de acciones de cada chat se guarda (§3-ter); sin red el ⚡
  muestra la última.
- Las secciones se llenan con el formulario dibujado en el teléfono desde el esquema de la visita
  (`visitSectionForm`), no con una corrida de la app de Portal.
- Siguen necesitando red y lo dicen: «Ver PDF» y «Abrir croquis»; en una visita que todavía no llegó
  al Portal dicen «Primero la visita tiene que llegar al Portal…».
- Descartar la creación de una visita nueva se lleva todo su trabajo (`keysGoingWith`).
- **Hora del punto (26/11, encendida):** el teléfono manda `taken_at` y nuestro server lo pasa como
  `tomadoEn` (`pointFieldTime`: no más de 5 min adelante ni 30 días atrás; ISO con Z). Portal lo declaró en
  `marcar_punto_de_visita` (ee4028fff, en producción 16:48Z; un valor que no parsea rechaza el punto, uno
  fuera de rango toma la hora del server, un reenvío conserva la guardada). Su huella cambió: hasta que
  José la reaprueba en Agentes → Herramientas, todo punto falla con `tool_unavailable`, con hora o sin ella.
  José la reaprobó el 26/11. El E2E de ese día mostró que el pedido del punto no llevaba `taken_at` (solo la
  foto tenía la hora): desde el 26/11 `visitPointRequest` lo pone, en la cola con la hora guardada y con señal
  con la del momento; `siteVisitDoor.test.ts` cubre que llegue como `tomadoEn` y que una hora futura no pase.
- **Compresión:** las tomas de la cámara van enteras y nuestro server las achica una vez al quemar el
  sello (foto con sharp, video con ffmpeg, `stampedForward.ts`); las fotos de galería se achican en el
  teléfono (`shrinkPhotoFile`) antes de entrar a la cola, en el Drive y desde el 26/11 también en la
  visita. Un video de galería sale tal cual (no hay compresor de video en el teléfono); las miniaturas
  las genera el almacenamiento de Portal al recibir.
- Franja de la visita (`FieldQueueStrip` con su id local y el real).

- **E2E 26/11 (emulador, Test, `.e2e-visit-report.md`):** crear la visita sin señal, punto con foto, foto
  suelta, video y «Terminar» en cola; al volver la red la pantalla pasa sola a VIS-2026-0091 y todo sale
  en orden; dos cortes en pleno envío: una sola visita y ninguna foto doble. Arreglado tras el E2E: una
  lectura de la visita sin respuesta de agentes (`visit_draft_failed`) se reintenta, no se rechaza
  (`visitReadPasses`); el «Falta: …» de Portal no se muestra mientras la visita tiene algo en cola (solo
  Portal lo puede volver a decir); «Guardado en el teléfono» se va cuando ya no queda nada de la visita.
  Abierto: el video sube (Portal responde < 300) pero el documento de la visita no lo lista ni lo cuenta
  (`cifras.videos`): pedido a la sesión de Portal.

## 3-ter. Los formularios del ⚡ sin señal (José 17/12)

Un operador de planta no registró un ingreso de material porque no le llegaba el wifi. «Cuando tenga señal eso se sube».

- **Cuáles** (`OFFLINE_FORMS`, `shared/formSends.ts`): ingreso de material, medir tanque, horómetro, consumo, gasto, gasto de
  servicio, pago, asistencia y movimiento de material. Los demás necesitan señal y lo dicen. Despachos tiene su propia cola:
  `despachos-de-planta.md` › «Sin señal».
- **Asistencia y movimiento** quedan con la hora en que se hicieron (`done_at`), no la del envío. Probado contra Portal en TEST COMPANY
  y contra Inframaq en `qa-lilachat` (17/12): cada envío mandado dos veces, un solo registro y la hora real. La firma toma la foto y la
  ubicación en el momento del toque, sin red; la copia no trae las marcas del día. Dos firmas salen en el orden en que se hicieron.
- **Plata:** las copias de pago y gasto se guardan solo si ese lugar le ofrece la acción a esa persona, y se borran cuando deja
  de ofrecerla. Donde agentes no abrió el reintento, una respuesta en duda queda «Por confirmar» y no se reenvía sola. Un pago
  abierto desde la Cobranza de un servicio necesita señal: su formulario viene con el servicio puesto y no tiene copia.
- **App ocupada:** si al enviar contesta un texto en vez del formulario (Inframaq con muchas llamadas por minuto), se reintenta 4 veces,
  unos 4 minutos, antes de mostrarlo como no registrado.
- **«Corregir»** muestra otra vez las fotos que el envío ya tenía (`keptPhotos.ts`).
- **Límite:** un campo que se carga al elegir otro y no es una lista con `x-refresh` llega vacío en la copia.
- **Dónde:** PWA y APK desde el 17/12, con el mismo motor (`shared/formDesk.ts`).
- **La copia.** Con señal, al abrir un chat o el ⚡ del espacio se piden los formularios de ese lugar con sus listas
  (`POST …/form-copies` → `forms.prefetch` de agentes), como mucho cada 6 h; también se guarda cada uno al abrirlo. El de
  ingreso guarda una copia por empresa. Sin señal se abre la copia y dice «Sin señal · opciones guardadas hoy a las 07:40»;
  solo ofrece las empresas cuyas listas están guardadas. La copia no lleva el estado del día de cada trabajador, y otro
  día no propone la fecha vieja. Una hora nunca sale de la copia: es la de abrir el formulario.
- **Abierto desde un lugar que ya sabe una respuesta (José 22/12, el gasto de un servicio desde «Cuenta»):** sin señal
  usa la misma copia (`placedCopy`, `shared/formSends.ts`): las listas guardadas para esa respuesta si las hay, y sin los
  campos que el lugar ya contesta (el servicio); esos viajan con el envío (`placeValues`), como con señal. Sin copia dice
  «Sin señal. Este formulario todavía no está guardado…» también desde un lugar (antes, ese caso no se guardaba nunca y
  Obrix decía «los gastos no están activos»). Como nadie contesta todavía `forms.prefetch` (ni agentes ni Portal, 22/12),
  el formulario que un lugar abre con señal se guarda también, **una copia por lugar** (`placedCopyKey`: la clave del
  formulario + `@servicioId=…`); vive y se va con la copia de su formulario (`copyOwnerOf` en `keepOnlyCopiesOf`). Así,
  basta registrar una vez con señal en ese servicio para que el siguiente gasto funcione sin señal.
- **Sin señal es también un wifi que no responde:** con copia, el formulario se espera 6 s; la foto no retiene a nadie
  más de 5 s y el envío, 12 s.
- **La foto** se achica en el teléfono y se guarda antes de subir, con su hora. Sin señal no hay lectura por IA: se
  escribe a mano.
- **El envío** se guarda en el teléfono ANTES de salir (`shared/formDesk.ts`). Si no llega la respuesta, o la página se
  cierra a la mitad, la cola lo termina: «Guardado en el teléfono. Se envía al volver la señal».
- **Nunca dos veces.** Cada formulario nace con la clave de su envío. El `_id` de su corrida en el server sale de persona y
  clave (`server/src/bots/queuedForms.ts`), así que todo reintento lleva el mismo `command_id`, y agentes escribe una vez
  por `command_id` y valores durante 30 días. La corrida vive 29 días desde el envío. Ya enviado una vez, no se vuelven a
  pedir sus listas (podrían no ofrecer lo que ese envío ya usó).
- **La hora** es la de cuando se tocó «Registrar» (`done_at`). El teléfono manda su hora de entonces y la de ahora, y el
  server cuenta el tiempo entre las dos: un reloj mal puesto no mueve nada.
- **Franja sobre toda la app** (`KeptForms.tsx`): «1 registro por enviar» o, en rojo, «1 registro por revisar». Al tocarla:
  lo rechazado con su motivo, «Corregir» (abre el formulario con lo que tenía) y «Descartar»; lo que nadie sabe si se
  guardó («Por confirmar», `unconfirmed`) nunca se reenvía solo. Con muchos intentos sin éxito, «Reintentar».
- **Sale** al volver la red, al volver a la página, al abrir la PWA y en cada reintento. Con la PWA cerrada no sale. Los del
  mismo formulario van en el orden en que se hicieron. Con dos pestañas, envía una sola.
- **Dónde se guarda en la web:** Cache Storage (`commands/offline/formVault.ts`), porque IndexedDB a veces no abre en un
  teléfono. Cerrar sesión lo borra todo. Perder una acción o el lugar borra sus copias.
- **Dónde se guarda en el APK:** cada copia es un archivo en `documentDirectory/form-copies/` (`formVault.ts`; una fila de
  AsyncStorage no aguanta un formulario con sus listas). Los envíos van por la **cola de campo** (`app_form`,
  `formJobs.ts`): salen también con la app atrás o cerrada (`lilachat-colas`). Al volver la red no esperan su próximo
  intento (`fieldJobsNow`: desde el 17/12 vale para todo lo de campo, no solo formularios). Las acciones de cada lugar viven ahí también (antes, en AsyncStorage). La franja
  (`KeptFormsFrame`) empuja la pantalla hacia abajo, no la tapa.
- **Límites:** un formulario a medio llenar se pierde si la página se recarga antes de «Registrar». La primera vez en un
  teléfono hace falta haber abierto ese chat con señal.

## 3-quater. Todo lo que se manda sin señal (José 18/12)

José, sin señal («Conectando…»): su texto quedó con el reloj, pero al compartir la ubicación salió «No se pudo compartir la
ubicación.». Después pidió que **todo** funcione sin red, en chats individuales, canales e hilos. La auditoría encontró que
solo el texto, las fotos, los videos, las notas de voz y los archivos usaban cola; el resto llamaba directo al server.

| Qué se manda | Antes | Ahora |
| --- | --- | --- |
| Texto, respuesta, hilo, @mención | cola | cola (igual) |
| Foto, video, nota de voz, archivo | cola de archivos | cola de archivos (igual; probado con la red cortada) |
| **Ubicación** (fija y en tiempo real) | HTTP directo | cola, `kind: 'location'` |
| **Sticker** | HTTP directo | cola, `kind: 'sticker'` |
| **GIF** (elegido con señal, enviado sin ella) | HTTP directo | cola, `kind: 'gif'` |
| **Reenviar** un mensaje a otro chat | HTTP directo | cola, `kind: 'forward'` |
| **Contacto** (APK) | HTTP directo | cola, `kind: 'contact'` |
| **Reacción, edición, borrar para todos** | solo con señal | cola, `kind: 'react' \| 'edit' \| 'delete'` |

- **Una sola cola** (`shared/outbox.ts`, APK `chat/outboxStore.ts`, web `local/colaDeEnvio.ts`): FIFO, `clientKey` que no cambia en los
  En la web, un texto encolado se dibuja desde `local/justQueued.ts` hasta que la base lo muestra (misma `clientKey`; si la escritura falla, se quita) (22/12).
  reintentos, 409 o `duplicate` = enviado, 5xx o sin red = reintento, 400 = «No se envió». Salen por HTTP (`isHttpKind`:
  ubicación, sticker, GIF, reenvío, contacto; `chat/sendQueuedHttp.ts` y `web/sync/sendQueuedByHttp.ts`) o por su evento del
  socket (`isActionKind`: `msg.react`, `msg.edit`, `msg.delete`).
- **Se ve al instante.** Lo que se manda queda en el chat con el reloj: la ubicación como su tarjeta (el mapa sale de las
  teselas; sin red, fondo gris con el pin), el sticker y el GIF con su imagen, el contacto como «👤 Nombre», el reenvío como
  «↪ Reenviado» hasta que llega el mensaje real. Una reacción, edición o borrado se pinta sobre su mensaje
  (`applyQueuedActions`) y el eco del server lo reemplaza.
- **Solo cuenta la última palabra** (`enqueueAction`): una reacción nueva reemplaza a la que esperaba sobre ese mensaje, una
  edición a la edición, y borrar descarta lo que esperaba (y nada se encola sobre un borrado).
- **Los 15 minutos de editar** se miden desde que la persona editó, no desde que hubo red: el frame lleva `madeAt` y el server usa
  `editClockOf` (si falta, es futuro o pasó más de un día, cuenta su propio reloj).
- **Un rechazo definitivo** de una acción (pasó el plazo, el mensaje ya no existe) no tiene burbuja que marcar: sale de la cola y
  el chat lo dice en su banda de aviso (APK `onActionFailed`, web `alFallarAccion`). Borrar lo ya borrado cuenta como hecho.
- **En tiempo real:** los minutos viajan en la cola; la ventana empieza cuando el server la recibe, y el teléfono empieza a
  seguirla en ese momento, esté abierto el chat o salga con la app cerrada (`lilachat-colas`).
- **Web:** la cola de IndexedDB hace lo mismo. Stickers, GIFs y reenvíos entran por `local/queueDoor.ts`, la puerta que abre el
  hook de sincronización. Se quitó el «GIF en camino» aparte (`gifsInFlight`): la cola ya lo dibuja.
- **Límites:** un GIF solo se puede elegir con señal (se busca en GIPHY); el contacto lo elige el selector del teléfono, y la
  web no comparte contactos.

## 4. Pruebas

- **Todo sin señal:** `shared/outbox.test.ts` (encolar, orden tras el texto, reintento, 409, 400, 401, última palabra, vista
  encima de los mensajes, reloj de editar), `app/chat/sendQueuedHttp.test.ts`, `app/chat/rowKindsShared.test.ts`,
  `web/local/colaDeEnvio.test.ts`, `enPantalla.test.ts`, `web/sync/sendQueuedByHttp.test.ts`, `ShareLocationDialog.test.tsx`,
  `GifPanel.test.tsx`, `forwardTo.test.ts`.
  E2E 18/12 (emulador, wifi y datos apagados con la app abierta, «Conectando…»): en el chat 1:1 reacción ❤️, edición, sticker y
  texto quedan con el reloj o pintados y llegan al volver la red; borrar para todos deja la lápida al instante y sale al volver.
  En el canal general: ubicación fija y de 15 min (queda siguiendo al teléfono), nota de voz y foto quedan con el reloj y
  llegan. Web (obrix.constroad.com, modo sin conexión): ubicación llega al volver. Sin probar en emulador: GIF (se elige con
  señal), contacto (selector del sistema) y reenviar; los cubren las pruebas de arriba.

- **Formularios sin señal:** `shared/formSends.test.ts`, `formDesk.test.ts`; `server/bots/queuedForms.test.ts`;
  `web/commands/offline/formQueueStore.test.tsx`; `app/commands/offline/formDeskStore.test.ts`. E2E 17/12 (PWA de 390 px, server local, datos inventados): en frío y sin
  red, ingreso con foto, recarga y envío único al volver; respuesta perdida con recarga a mitad: un solo registro; wifi que
  no responde; rechazo y «Corregir». APK (emulador, mismo server local): nunca abierto el formulario y sin red, ingreso con
  foto, app cerrada y envío único al volver; wifi que no responde, rechazo y «Corregir»; horómetro enviado con el proceso
  muerto y la app fuera de la pantalla. Falta un teléfono real y un iPhone.

- **Shared:** `savedServiceAnswer.test.ts` (copia fresca, sin señal, negativa, copia rota, precarga,
  línea), `media.test.ts` (`isRetryableUploadStatus`).
- **Shared:** `visitOffline.test.ts` (ids locales, plantilla, proyección, orden de salida, descartar), `fieldQueue.test.ts` (`blocked`).
- **Server:** `siteVisitDoor.test.ts` (la sección conserva el `entry_id` del teléfono).
- **E2E 26/11 (emulador, Test):** detalle guardado sin red, foto al Drive en cola y subida al volver la red, lista de chats sin red: pasan. La visita sin señal: §3-bis.
- **APK:** `chat/networkReturn.test.ts` (en línea, vuelta de la red, hidratador cada 10 min).
- **E2E sin red:** pendiente en el emulador (`adb shell svc data disable` + `svc wifi disable` con la
  app ya abierta, `rn-app-loop` §4b).

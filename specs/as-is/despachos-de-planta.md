# Despachos de planta — as-is

Contrato: Portal `specs/DISPATCH-OBRIX.spec.md` §3 (15 herramientas) y agentes `dispatch.requested`. Diseño aprobado por
José el 16/12: `.stitch-work/out_o9/v13`, pestaña Despachar. Portal guarda los datos, agentes firma por la persona y
Obrix dibuja: aquí no se guarda nada de un despacho.

## 1. Motores (`shared/src`, con tests)

- `plantDispatch.ts` lee las respuestas de Portal. Una fila sin empresa o con un estado desconocido no se dibuja; una
  respuesta que no es una cola da `null`, nunca un día vacío.
- `plantQueueView.ts`: orden de la cola, filtro por empresa, avance por m³ y los viajes del pedido. La empresa se dibuja
  solo si la planta trabaja para más de una (`showsCompany`).
- `plantUnit.ts`: los tres pasos, lo que falta, la hoja de salida, la temperatura, la placa de emergencia, el chofer nuevo
  y el cierre. Decide si puede salir lo que dice Portal (`falta`), no el teléfono.
- `plantExtras.ts`: laboratorio, tanques y la hora de Lima.
- `dispatchTools.ts`: las herramientas permitidas y qué hacer con cada respuesta (`next`): `same` repite el mismo
  `request_id`, `new` corrige y usa uno nuevo, `read` relee la cola, `stop` no repite. Solo una respuesta con `data` es un sí: un `{ ok: true }` se vuelve a pedir. Un envío sin respuesta dice
  «Todavía no sabemos si se guardó». `repeated` llega sin la fila: se relee.

- `dispatchCalls.ts`: las llamadas, iguales en la app y la web. Reintenta con el mismo `request_id`, relee la unidad cuando
  no se sabe si se guardó y pide otro permiso de subida si el primero llega repetido.

## 2. Servidor

- `GET /api/workspaces/:id/dispatch/door?chat_id=` → `{ open }`, sin llamar a agentes.
- `POST /api/workspaces/:id/dispatch/tools` `{ tool, args, request_id, chat_id? }` → `{ data }`, `{ data: null, repeated }`
  o `{ error, code, message, campo?, falta?, retry_after_s? }` (`bots/dispatchDoor.ts`). `tool` sale de una lista cerrada.
- El permiso es el atajo `cola_de_despachos` (`bots/itemDoor.ts`, el mismo camino que las visitas técnicas) y se revisa en
  cada lectura y escritura. Obrix firma un `access` de 2 minutos que nunca llega al teléfono. Nunca para un invitado: ni
  el rol `guest` del espacio ni quien llega por un canal compartido. En incógnito solo se lee.
- Nace apagado en toda instalación, también en las no migradas (`appItems.ts`, `ALWAYS_BORN_OFF`); encendido, es solo
  para admins hasta elegir personas. Como toda app, un admin lo ve en el 1:1 con la app aunque esté apagado (José 02/11).

- Una foto con sello tomada desde el ⚡ del espacio (sin chat) pasa por `/api/stamped-forward` con `spaceId`.

## 3. Pantallas

- **17/12** · Web en el teléfono: «Atrás» en Despachos va de la unidad a la cola y de la cola al chat; el visor de evidencias tiene los gestos de `media/TouchStage.tsx`. Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».
  - Con algo escrito o tomado sin guardar, salir (Atrás, Escape, la × o tocar fuera) pregunta «¿Descartar lo que escribiste?»: conductor nuevo, temperatura, cierre, inicio de producción y foto del laboratorio. Salir con una foto subiendo no la corta: termina sola (E2E local 17/12).

- `dispatchDesk.ts` (shared) guarda el estado y hace las acciones, una a la vez; la app y la web solo lo dibujan.
  `dispatchHost.ts` mantiene la única pantalla abierta: girar el teléfono o cambiar el ancho no la cierra.
- Web, `web/src/spaces/dispatch/`: `DispatchScreen` (en la raíz, `Shell.tsx`), `QueueView`, `UnitView`, `UnitSheets`,
  `MomentSlots`, `evidenceCamera.ts`, `PlantMenu`. Se abre desde el ⚡ del espacio y el de un chat.
- La empresa se ve en la fila, en una franja fija durante toda la unidad y en la hoja de salida (José 16/12). Con una
  sola empresa no se dibuja. Con `puedeEscribir: false` no hay acciones.
- «Descargar» en el visor de evidencias (25/12): el APK guarda la foto o el video en Descargas con su nombre (`downloadToPhone`, aviso «Guardado en Descargas»); la web la guarda sin salir del visor (`saveOnClick`). Antes abría el navegador.
- App, `app/src/spaces/dispatch/`: las mismas piezas, más `UnitSteps` y `EvidenceViewer`. `DispatchScreenHost` vive en
  `NavegacionDeSesion` y el aviso en su propia capa (`ABOVE_OVERLAYS`), encima de una hoja abierta. En un teléfono
  girado el pie va al final del scroll; en tablet el contenido mide 720 como máximo.
- El aviso sale bajo la cabecera, para no tapar «Volver» ni el menú. Un sí dura 4 s; un rechazo o un «Deshacer», 8 s
  (`noticeMs`, `shared/src/dispatchDesk.ts`).
- Un envío cortado sin respuesta se repite solo una vez a los 2 s, con su misma clave (`sendTwice`); un rechazo no.
- Una foto se ve mientras sube; si falla, «Reintentar» usa la misma clave. Quitar ofrece «Deshacer». En los cuatro cuadros no hay ×: a ese tamaño tapaba el centro de la foto; se toca la foto y se elimina en el visor.
- **Fotos sin señal** (`dispatchShelf.ts`): cada foto se copia en el aparato hasta que sube o se descarta. La app la
  guarda en `documentDirectory/dispatch-uploads/`; la web, en la base local de la persona. Al volver a abrir Despachos
  suben solas, con su misma clave. La cola dice «Queda 1 foto por subir». Duran 7 días y se borran al cerrar sesión.
- **Foto guardada sin señal no es un error (E2E 17/12).** La cámara dice «Sin señal: se suben solas al volver» y el
  cuadro dice «Sin señal · Se sube sola», sin «Reintentar» en rojo (`waitsForSignal`, estado `kept` de la ráfaga). Al volver
  la señal sube una vez: lo que ya subió y se lee otra vez del teléfono no se manda de nuevo, y con la pantalla cerrada las
  pasadas del mismo día usan un solo escritorio por espacio (`dispatchHost.idleDesk`). Antes quedaba un cuadro fantasma
  «Reintentar» que ya no tenía archivo. Probado en el emulador: comenzar, placa y conductor sin señal llegaron una vez,
  cada uno con la hora del toque (`done_at`).
- **Sin señal (José 17/12, `dispatchOffline.ts`).** Entre la pantalla y la red: recuerda el día de hoy y la flota de cada
  empresa ya abierta. En la cola y en la unidad dice «Sin señal · datos de las 07:40 · 3 cambios por enviar · para terminar
  hace falta señal» (`KeptPlantLine`).
  - **Quedan en cola**, en orden y cada uno con su `request_id`: comenzar, placa, conductor (también uno nuevo), planta y
    temperatura. Las fotos ya quedaban. Lo que Portal rechaza queda a la vista con su motivo y «Entendido».
  - **Hora real (17/12):** lo que esperó lleva `done_at` (el momento del toque) y `sent_at`; el server de Obrix cuenta lo que pasó
    entre las dos (`doneAtOf`) y manda `done_at` ISO junto a `request_id`, fuera de `args`, solo en `iniciar_despacho` y
    `preparar_despacho`. Agentes lo firma para Portal. La salida del vale es el momento de «Terminar», que necesita señal.
  - **Necesitan señal y lo dicen:** terminar (genera el vale y avisa), cancelar, placa de emergencia, producción, tanques,
    laboratorio y cierre. Terminar nunca se adelanta a lo que espera.
  - Al volver la red, o al abrir Obrix, sale todo solo aunque Despachos esté cerrado (`sendWaitingDispatches`), también las
    fotos. En el APK también con la app cerrada: la tarea de fondo (`drainInBackground`) las manda cuando hay red,
    cada 15 min como mínimo. Minimizada, sigue viva mientras algo sube (`deskUploads.ts`). En la web, al volver a abrirla.
  - Una subida no frena «Terminar»: basta que Portal tenga una foto; el resto llega solo (`finishLine`, José 17/12).
  - Antes de enviar lo de una unidad se la vuelve a leer: si otra persona la cambió, nada se pisa y se dice «Otra persona
    cambió esta unidad…». `ya_despachado`, `sin_iniciar` y `no_existe` paran lo que queda de esa unidad; `ya_iniciado` es un sí.
  - Guardado junto a los formularios sin señal (`plantMemory.ts`): cerrar sesión lo borra; perder el acceso también.
  - La PWA abierta en frío sin red todavía no tiene sesión: Despachos abre igual y sigue con la que llega (`renewDesk`).
  - E2E 17/12 (PWA de 390 px, abierta en frío sin red, datos inventados): comenzar, placa, conductor y temperatura; recarga, y al
    volver la red los cuatro llegan en orden. En el APK pasó lo mismo en el emulador (17/12): abierto en frío sin red, cuatro cambios, app cerrada, y al volver la red salieron solos sin abrir «Despachos». Contra Portal, en TEST COMPANY (17/12, PWA sin red con la página abierta): los cuatro llegaron una vez y en orden; el mismo `request_id` dos veces, un solo cambio.
  - Una unidad que el teléfono nunca vio no se inventa. «Comenzar» tarde no avisa a nadie; solo corre la alerta de «pedido
    abierto más de 18 h» (Portal, 17/12).
- **«Sin señal» solo sin enlace (José 18/12).** `online()` de la app usa `hasLink` (`isConnected !== false`), no `isInternetReachable`: un wifi que Android no «valida» (falla su sonda de Google) marcaba sin señal con el servidor respondiendo y nadie podía iniciar. Con red y sin respuesta, `dispatchOffline` dice «Despachos no respondió. Inténtalo de nuevo.», nunca «Sin señal».
- Prueba: `E2E_QUICK_ACTIONS=1 npx tsx scripts/e2e-dali.ts` trae una planta de mentira (`scripts/e2eDispatch.ts`):
  «MAL001» se rechaza y «LEN001» pierde la respuesta. En la app, `app/.maestro/dispatch.yaml` y después
  `dispatch-plant.yaml`, con el mismo arnés.
- La temperatura con decimales («148.5») se dibuja más chica (`figureIsLong`): antes perdía el último dígito.
- **Termómetro**: se toma, se lee, se corrige (+, −, o escribiendo) y se guarda dentro de la cámara, sobre su foto
  (`MeasurePanel`, José 17/12). Al tocar la temperatura guardada se abre sobre su misma foto. «Escribir a mano» está en la
  cámara; sin permiso de cámara, o en una computadora, sale la hoja. Mientras se lee (2 a 4 s) una banda recorre la foto,
  gira un indicador y dice «Leyendo el número…» (`ScanBand`); se puede escribir, y una lectura tardía
  nunca pisa lo escrito. La temperatura se guarda solo cuando la persona confirma, y recién ahí sube su foto: una
  descartada no queda en Portal (`saveTemperature`, E2E 16/12). Con agentes en `unavailable` se escribe a mano y la
  foto siguiente se vuelve a pedir.
- **Termómetro desde la galería (José 18/12, APK).** La cámara del termómetro tiene el botón de galería: elige una foto del teléfono (un video se rechaza), se lee con la misma lectura de agentes y se abre sobre el mismo panel donde se corrige (+, −, escribir); recién al confirmar sube como foto del termómetro (`measureFromGallery`, `CameraMeasure.given`). Antes la galería solo agregaba una foto suelta que no se leía.
- **Producción** (`PlantProduction`): una fila por empresa en la cola. «Comenzar producción» pide la foto y la muestra antes de
  avisar. Con un viaje en curso o despachado ya está en marcha y no hay fila (`productionToDo`): basta el avance por pedido; «Finalizar producción» sale recién con
  todas las unidades de la empresa despachadas (`productionView` y `paceOf`, José 17/12).
- **Laboratorio** (`LabView`): una foto va a uno o varios pedidos del día. Sin señal se guarda igual que las demás.
- **Fotos por momento (José 17/12, `shared/src/unitMoments.ts` y `MomentSlots`):** Ingreso, Temperatura, Salida y Galería, los cuatro
  en una fila. Foto o video en todos menos la temperatura. Lo elegido en «Galería» y las fotos de antes van debajo, en su
  cuadrícula. Otra del mismo momento: se toman varias seguidas, o «Tomar otra» en el visor. El momento va al inicio del nombre del archivo («Ingreso-…», «Salida-…»), que Portal conserva;
  renombrar no lo quita. Con una foto se puede terminar; las que faltan se avisan en el paso 3 y en la hoja de salida.
- **Evidencias seguidas (José 17/12):** la cámara queda abierta y cada toma sube sola, sin revisión (`desk.uploadForBurst`,
  una tras otra). Quitarla desde la cámara la descarta si espera y la borra en Portal si ya llegó, por el `mediaId` de la
  respuesta o el único archivo nuevo; si no se sabe cuál es, dice «Quítala desde la lista». El termómetro sigue siendo una.
- **Tanques** (`TanksView`): nivel en centímetros → galones y aditivo, cálculo de Portal. Avisar es otro toque.
  «Calcular aditivo» sale solo en los de asfalto (`contenido: 'pen'`). Portal lo manda desde el 17/12, visto
  en Test; si faltara, sale en todos.
  Cada tanque se llena con el color que le puso la empresa en Portal (`color`, hex); sin él, el acento (`tankColor.ts`, 17/12).
- **Título de la unidad** (`unitTitle`): la carga mientras espera o se carga; la placa cuando ya salió. El cliente va en la
  franja de la empresa; con una sola empresa, bajo la carga. El diseño sale si el pedido lo tiene.
- **Cierre** (`ClosingSheet`): sale solo con la última unidad del pedido. Con `sin_informe` se cierra solo y lo avisa. Responsable: quien despacha, reemplazable.
  Se puede omitir.
- **Al terminar se vuelve a la cola** con «ABC-123 salió. Vale generado.»; con la última unidad, tras el cierre (`leaveFinished`, José 17/12).
- `sinSede: true` → «Planta sin asignar» en la fila y en la unidad, antes de comenzar. No bloquea.
- `POST /api/workspaces/:id/dispatch/photo` guarda una foto que no es evidencia (un día) y devuelve `photo_id`; Más de 10 MB: 413 con el motivo (`formFileUpload.ts`).
  `POST …/dispatch/thermometer` pide su lectura a agentes. El servidor cambia `fotoId` por la dirección firmada y
  descarta cualquier `fotoUrl` que mande el teléfono (`bots/dispatchPhotos.ts`).

## 4. Pendiente

- La lectura del termómetro está encendida en agentes desde el 16/12 a las 21:00 (19 de 22 bien, 1 mal). Cada foto se pide:
  `unavailable` también es un modelo que tardó, y antes una sola apagaba las siguientes hasta recargar.
- Las herramientas no responden en producción hasta que José las apruebe en agentes. Sin el atajo publicado no se ve nada.
- `produccion_de_planta`, `avisar_aditivo_de_tanque` y `terminar_despacho` mandan WhatsApp de verdad. Probados contra el
  Portal real en el espacio Test el 17/12, en la web.
- Sin probar en un teléfono real ni en un iPhone.
- **E2E en Test, 22/12 (agentes `1919aeb`):** pedido de 3 unidades; dos en la web (Chrome de José) y una en el APK 199
  (emulador `lilachat-qa`), con producción, termómetro (foto, galería y a mano), video, cierre y fin de producción.
  #planta tuvo UNA tarjeta «Pedido · N unidades» redibujada en su lugar (25 → 50 → 75 de 75 m³), sin mensajes nuevos;
  fotos, video, vale y certificado de cubicaje llegaron al hilo del pedido en el canal del cliente.
  - **Subida colgada (web):** la primera foto tras un rato sin tráfico a Portal quedó en «Subiendo…» ~4 min (conexión
    vieja de Chrome; curl al mismo permiso respondía en 1 s). `fetchUpload` ahora corta a los 30 s más lo que el archivo
    pide a ~160 kbps (`uploadDeadlineMs`, tope 10 min) y `sendTwice` la reenvía con su misma clave.
  - **m³ sin redondear:** «CVB-567, 24.207216000000003 m³» en el paso 3 y la hoja de salida. `cubicLine` deja dos
    decimales como máximo (fila, hoja e insignia del volquete, app y web). El APK lo recibe con la próxima OTA.
  - Las fotos de cámara del emulador salen negras (límite conocido del emulador, no de Obrix).

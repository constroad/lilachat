# As-is · Chat: medios y archivos

## 1. Qué es

Todo lo que no es texto en un mensaje: fotos, videos, notas de voz, documentos y PDF.
Incluye la cámara del chat con sello, el clip, el visor, el reproductor y la biblioteca «Medios».
Los archivos viven en el disco propio de Lilachat (pendiente 82); los viejos siguen en lila.

**Fecha de corte:** 06/12/2026.

## 2. Qué hace hoy

### APK (`app/src/chat/`, `app/src/media/`, `app/src/settings/storage/`)

**Enviar**
- Clip ordenado (diseño `m-01`): `AttachSheet.tsx`, con «Fotos recientes» primero (13/11) y la galería entera (pendiente 113). Desde el 16/12 las opciones van en una sola cuadrícula de cuatro por fila con íconos de color sólido (prototipo `adjuntar`).
- Varios a la vez (pendiente 112): `attachSelection.ts`, `useAdjuntosDelChat.ts`, `useArchivosDelChat.ts`.
- Vista previa antes de enviar con pie y «HD»: `EnviarFotos.tsx`, `envioDeFotos.ts`, `shrinkPhoto.ts`. El pie usa el campo del chat (`writingBar/`, 16/12), uno por foto. La × de una miniatura en espera ya no abarca su centro: tocarla la abre (`StagedStrip.tsx`).
- Recortar y girar antes de enviar (01/11, como WhatsApp): `crop/CropEditor.tsx`, `CropFrame.tsx`, `cropPhoto.ts`, `useCropPreview.ts`; los números del marco en `shared/src/cropMath.ts` (17/12, antes en el APK).
- Dibujar antes de enviar (17/12, José: «dibujar trazos tanto en el apk como en el pwa»): en «Enviar fotos» (la vista que abre tocar una miniatura del campo, o la cámara), el lápiz junto a «Recortar» abre `draw/DrawEditor.tsx` encima, como el recorte: cinco colores, tres grosores y «Deshacer», los mismos de la web (`shared/src/photoMarkup.ts`). La foto de pantalla es la copia chica del recorte; el trazo en vivo es el lápiz del editor de stickers, ahora compartido (`draw/PenLayers.tsx`, también lo usa `StickerCanvas.tsx`). «Listo» pinta los trazos en la foto a tamaño real con un WebView oculto que corre un canvas (`draw/useStrokeBurner.tsx`, `burnerPage.ts`): el APK no tiene Skia ni captura de vistas y un módulo nativo nuevo no sale por OTA; `react-native-webview` ya está en el APK. Un HEIC pasa antes a JPEG con `expo-image-manipulator`. La foto pintada reemplaza a la elegida, conserva su pie y su sello (lo quema el server) y sigue por la misma cola. Atrás cierra el dibujo, no la foto.
- Fotos elegidas esperan como miniaturas dentro del campo (13/11): `StagedStrip.tsx`. Desde el 15/12 (`specs/CHAT-MOTION.spec.md`, lote c) cada miniatura nueva crece de 0,6 a 1 con fundido (240 ms, 30 ms entre una y otra), la que se quita se achica (180 ms) y las demás cierran el hueco, y la franja abre su alto en 240 ms: el texto baja suave. Los tiempos salen de `shared/src/chatMotion.ts`.
- Pegar una imagen copiada: `useClipboardImage.ts`, `PasteImageChip.tsx`.
- Reintento (26/11): 401, 408, 429, 502, 503 y 504 vuelven a la cola (`isRetryableUploadStatus`); antes solo 503.
- Subida con anillo de progreso: `mediaUpload.ts`, `AnilloDeSubida.tsx`, `progresoDeSubida.ts`, `colaDeArchivos.ts` + `colaDeArchivosMotor.ts`, `mensajeSubido.ts`. CHAT-MOTION d (16/12): el arco avanza animado entre los avisos de 4 %; la foto va a media opacidad y a 0,92 mientras sube, y queda plena y crece a su tamaño al enviarse (`UploadedPicture.tsx`, `uploadVisual`). Si falla, la burbuja muestra «Reintentar» sobre la foto.
- Video liviano ANTES de subir (17/12, José: «que achique el video en el teléfono también»): un video de 4 MB o más se
  convierte en el teléfono a mp4 H.264, lado largo ≤ 1280 y 2 Mbps, igual que la copia del server (`shared/src/lighterVideo.ts`).
  Módulo nativo `app/modules/video-shrink` (Media3 Transformer 1.9.0, la MISMA versión de `expo-video`), de disco a disco;
  `lighterVideo.ts` + `lighterVideoFlow.ts`. Uno a la vez. Va el original si ahorra menos de 30 %, si demora más de 1,5 veces lo que
  dura (ni abrir el codificador ni el tiempo con la app guardada cuentan), si el teléfono no puede, con «HD» o con sello. El anillo usa 40 % para convertir. Cancelar el que se convierte suelta al siguiente de la cola.
  Mientras convierte, el original ya está en la cola en disco (`lightening`): si la app se cierra, al volver va el original. En un chat
  secreto no se guarda hasta sellarlo. Sin el módulo (APK anterior) va el original, como antes.
- Cancelar una subida (17/12): la × en el centro del anillo, también mientras el video se achica. Corta el trozo en curso, saca lo que ya
  estaba en el server (`DELETE` de tus; sin señal vence a las 24 h) y sigue el próximo. Desde que subió el último byte ya no se puede
  (`canCallOff`): el mensaje se está creando. `colaDeArchivos.ts › cancelFile`.
- Subida reanudable por trozos (30/11, José: «si tenemos el paquete tus…»): `resumableUploads.ts` lee del disco un trozo de 4 MB por vez
  (`File.open` + `readBytes`, nunca el video entero en memoria) y lo manda por XHR. La dirección de cada subida a medias queda en
  AsyncStorage (`lilachat-subidas-reanudables`, por `clientKey`): un corte o cerrar la app sigue desde donde quedó.
  Al descartar el archivo o cerrar sesión se olvida. El tamaño que se declara es el real del disco (`sizeOnDisk`).
- Subida trabada tras un corte (José 17/12, `shared/src/uploadRescue.ts`): antes esperaba su techo (5 min; 10 en Drive) con la cola detrás.
  Ahora se corta si ningún byte avanza en 30 s (60 s si el archivo va entero) y, al reconectar el socket, si lleva 5 s quieta (20 s entero).
  Sigue con su misma clave: no duplica. Vale para chat, Drive, formularios y despachos (`subidaXhr.ts`, `xhrTransport`).
  Si la señal vuelve a mitad de una pasada, lo que falló sale al terminar, sin su espera.
  En la web (`signalReturn.ts`), lo que falló por señal vuelve a salir solo; antes pedía «Reintentar».
- La foto aparece al instante en la burbuja mientras sube (20/10).
- Responder con foto o archivo a un mensaje citado (10/11): `useAdjuntosDelChat.ts` lleva `replyToSeq`.
- Desde la pestaña «WhatsApp» de un cliente (24/12): `useAdjuntosDelChat({ whatsapp })` y `pickFile(caption)`; cada archivo lleva su `whatsapp` en la cola (APK y web) y el server lo envía al grupo al llegar el último del lote (`obra-canal-cliente-y-tutoriales.md`).

**Cámara única del APK** (`camara/`, 13/11: «solo un componente cámara»)
- `Camera.tsx`: la usan el chat, los informes, los formularios, las observaciones, el Drive, los despachos y las fotos de
  grupo y de perfil (José 17/12: «solo usamos una, no diferentes versiones»). `Lens.tsx` es el único que toca `CameraView`,
  salvo el lector de códigos; la selfie de la firma es `SelfieRing.tsx`, redonda, sobre ese mismo lente.
- **A pantalla completa como One UI (17/12):** la imagen llena todo y los controles van encima, translúcidos
  (`CameraTop`, `CameraPanel`, `CameraControls`, `glass.ts`, `cameraLayout.ts`). La web lleva desenfoque; el APK no (no hay `expo-blur`).
- **Queda abierta (17/12, «¿cómo tomo otra foto?»):** con `burst` en el pedido, cada toma se entrega al instante y sube sola,
  una tras otra; la miniatura redonda lleva la cuenta y un anillo mientras sube, y al tocarla salen «Lo que tomaste» con su ✕.
  El botón de abajo dice «Cancelar» o «Listo · 3 fotos». Motor: `shared/src/cameraBurst.ts`. Se usa en evidencias de
  despacho, listas de fotos y pasos de formularios y en el Drive (ahí sin ✕). Las de una sola foto siguen con «Repetir» / «Usar foto».
- `CameraAsk`: `burst`, `crop` (proporción fija para grupo y perfil, sin sello), `hint`, `onGallery`.
- Foto y video (hasta 3:00, `shared/src/videoClock.ts › MAX_VIDEO_SECONDS`): `ModeSwitch.tsx`, `useVideoRecording.ts`, `VideoPreview.tsx`.
- Sello en vivo tipo Timemark (hora, fecha, día, dirección, GPS; nunca el nombre): `StampOverlay.tsx`, `useLiveStamp.ts`, `StampedPreview.tsx`.
- **La dirección del sello (18/11):** en el APK la pide primero el geocodificador del teléfono (`Location.reverseGeocodeAsync`, el mismo que usa Timemark), con un tope de 4 s. `devicePlaceOf` en `shared/src/devicePlace.ts` arma el texto: calle, lote, distrito y código postal, sin el país. Esa dirección viaja con la foto en el campo `place`. El server la limpia (`cleanPlace`, 120 caracteres como máximo) y la quema (`placeOfShot`). Sin ella, el server la busca en Nominatim como antes. La PWA siempre usa Nominatim: el navegador no tiene geocodificador, y OpenStreetMap no tiene muchas calles de los distritos de afuera de Lima. Por ejemplo, para la planta sale «Lurigancho, Lima, Lima Metropolitana» donde Timemark dice «Avenida Central Mz.126 - Lt.80».
- Logo del espacio por chip (arriba a la derecha): `CameraChips.tsx`, `cameraLogoPref.ts`.
- Un video del teléfono nunca va entero a una imagen (17/12): la burbuja en camino, la tira de adjuntos, el selector y el álbum muestran un cuadro JPEG que saca `video-shrink` (`frame`, `useVideoFrame.ts`, `videoFrameCache.ts`). Antes el cargador de imágenes leía el archivo completo a memoria: 90 MB por miniatura y, con dos videos grandes, la app se cerraba.
- Tomar una foto no suena (`shutterSound: false` en `Lens.tsx`, la cámara única; `silentShutter.test.ts`, 17/12).
- Zoom (25/11, como la cámara de Samsung): chips `.6 · 1 · 2 · 3 · 5 · 10x`, solo los que alcanza el lente;
  desde el 17/12 en fila sobre el disparador; slider logarítmico al mantener presionado un chip o pellizcar, que se oculta a los 2 s.
  Motor compartido `shared/src/cameraZoom.ts`; APK `ZoomControls.tsx` + `zoom.ts`; web `WebZoom.tsx`.
  El rango del lente: en el APK lo manda `onCameraReady` ({ minZoom, maxZoom }) del parche; en la web,
  `MediaTrackCapabilities.zoom` (sin .6x: Chrome solo da la lente principal). Flash: `flash.ts`.
  El zoom manda la razón en negativo; lo entiende el parche `app/patches/expo-camera+57.0.6.patch`.
  Ese parche solo llega al APK con `expo.autolinking.android.buildFromSource: ["expo-camera"]` en
  `app/package.json`: sin eso Gradle usa el AAR precompilado de `local-maven-repo` y lo ignora.
- En horizontal, controles en columna a la derecha (13/11).
- Entrada del chat: `CamaraDelChat.tsx` («Para:», recientes, disparador; diseño `f2-app-camara`). Host: `CameraHost.tsx`, pedidos `cameraRequests.ts`.
- Formularios: `FormCamera.tsx` con «Repetir» y «Usar foto».

**Ver**
- Burbuja de foto, video, GIF, archivo: `MessageMedia.tsx`, `bubbleWidths.ts`, `cardWidth.ts`.
- Álbum en cuadrícula como WhatsApp (23/10): `AlbumGrid.tsx`; motor `shared/src/albums.ts`.
- Visor de fotos y videos: `VisorDelChat.tsx`, `VisorDeImagen.tsx`, `PaginaDelVisor.tsx`, `visor.ts`.
- La foto crece desde su burbuja y vuelve al cerrar (02/11, como Telegram): `ViewerTransition.tsx`, `zoomFromBubble.ts`, `photoOrigin.ts`.
- El visor pregunta antes de borrar para todos (13/11).
- **«Reenviar» en el visor (06/12):** botón `btn-reenviar-foto` en la cabecera de `VisorDeImagen.tsx`, para foto, video, GIF o archivo.
  - Abre la misma `ForwardScreen` de la pulsación larga y manda por referencia (`POST /api/chats/:id/reenviar`).
  - La pantalla va en la capa de la ventana (`fullWindow`), como el visor; en la capa del chat quedaba debajo.
  - La regla es la de la pulsación larga: `shared/src/accionesDeMensaje.ts › viewerForwardSteps`. En un chat secreto no aparece.
  - El aviso «Reenviado a …» sale dentro del visor. Lo pasan el chat (`ChatScreen`) y el hilo (`useThreadPhotoViewer`).
  - Los archivos del Drive de un servicio (`spaces/clients/useFileViewer.tsx`) usan el mismo visor sin «Reenviar»: no son mensajes.
- Video subido: `expo-video`, sigue sonando con la pantalla apagada (pendiente 74): `uploadedVideoSource.ts`. Un video de la red se guarda en el teléfono al verlo (`useCaching`, caché de `expo-video` de 1 GB, sale lo menos usado): volver a verlo no lo baja de nuevo (José 12/12).
- Video de YouTube, Instagram, Facebook o TikTok dentro de la app: `VideoEmbedPlayer.tsx` (sin mini reproductor flotante).
- Guardar y compartir: `guardarYCompartir.ts`. «Descargar» de un video guía a guardarlo en la app de la red (01/11).

**Notas de voz**
- **Luz, onda y «Audio | Texto» (José 17/12, prototipo «Hablar con Lila»; rama `claude/voz-obrix`, sin publicar ni probar en un teléfono).**
  - Motor `shared/src/voiceLight.ts`: la luz `badge` sube desde el pie con el volumen (−50 dB es silencio, −12 la llena), sube rápido (28 % del camino
    por cuadro de 60) y baja lento (7 %), igual a 60 y 120 cuadros. Solo opacidad y escala. Con «reducir movimiento», luz fija en 0,35.
  - APK `app/src/chat/voice/` (`VoiceLight`, `LiveWave`, `VoiceHalo`, `RecordingBar`): todo en el hilo de UI (`liveVoice.ts`, módulo). Web `web/src/chat/voice/`: un bucle
    de cuadros que se apaga solo. La luz va detrás de los mensajes; el grabador de los stickers no la enciende.
- **Hablar con Lila (José 17/12, prototipo aprobado; sin pruebas en pantalla todavía).** Motor `shared/src/talkWithLila.ts`: la frase termina tras 1,2 s de silencio
  (máximo 30 s; sin voz en 15 s se graba de nuevo), se escribe, va como `/lila` con `spoken: true` y la respuesta se lee con `POST /api/voice/say { commandId }`:
  solo una respuesta de Lila a esa misma persona (`agentesListen.ts › sayWithAgentes`). Sin voz (Voice Studio apagado) responde escrito y sigue escuchando.
  Una propuesta solo sale al canal con un «sí» dicho (`saidYes`) o un toque.
  - Solo sale cuando agentes toma lo hablado sin publicarlo: `GET /api/voice/kinds` trae `talk`, que mira la puerta `/v1/voice/spoken` de agentes (401 sin firma).
    Hasta entonces la fila no aparece: por voz nada se publica sin «sí». Ninguna llamada de pago se suma: es el mismo `/lila` que escrito (José 17/12).
  - Entrada: en el chat propio con el asistente, la píldora «Hablar con Obrix» (`hablar-con-obrix`) sobre la barra, con el campo vacío (18/12, `talkButtonShows`; el ⚡ de ese chat ya no trae la fila); en un canal con `/lila`, el ⚡ → «Hablar con Obrix», primera y única fila de Lila (`withTalkRow`); escribir `/lila` sigue igual. La barra se vuelve
    `TalkBar` (APK y web, `voice/`): «Escuchando…» o lo dicho en cursiva, micrófono grande que late, silenciar su voz, «Enviar al canal» cuando hay propuesta y cerrar.
    Las respuestas son las efímeras de siempre («Solo tú lo ves»). Al cerrar, «Conversación de voz · N s» sobre la barra. El micrófono se cierra mientras ella habla.
  - Chat propio con Lila (José 17/12): el 1:1 con la app de Agentes del espacio abierto (`GET /api/workspaces/:id/lila-chat`, `lilaChat.ts`), primera fila de «Apps» desde el 18/12 y solo con el interruptor del espacio prendido (ver `plataforma-espacios-y-canales.md`)
    en la lista del espacio (sección `lila` de `spaceSections`), solo de esa persona; cambia con el espacio y sin esa Lila no hay chat (nunca la de Obrix).
    Ahí lo escrito sin «/» sale solo como un `/lila` (`ownLilaLine`); el server guarda la línea como mensaje propio sin avisarle a la app (`keepAskerLine`:
    sin `message.created`, una sola llamada) y su respuesta queda como mensaje de ella. Sin señal, el texto vuelve al campo. El micrófono abre la
    conversación de voz, y cada frase dicha queda igual como mensaje propio. Ahí la barra de comandos de la app no muestra «/lila».
  - Micrófono y grabadora compartidos (18/12): `useLilaTalk.ts` expone `useTalkRecorder` (grabadora + bucle de frases) y `playSpoken`; `LilaTalk.announce` dice una línea propia solo si está escuchando. Los usa también el chat de Obrix de la cobranza (`obra-canal-cliente-y-tutoriales.md`), con otra puerta de voz (`/api/voice/say-line`). El comportamiento de «Hablar con Lila» no cambia.
  - E2E local: `E2E_VOICE=1 npx tsx scripts/e2e-dali.ts` (`scripts/e2eVoice.ts`) instala a Lila y responde sus puertas de voz como agentes. Cliente: `LilaChats` + `useLilaChat` (`shared/src/lilaChat.ts`), se olvida al salir.
  - Falta: las pruebas en pantalla (APK y PWA, claro y oscuro) contra agentes en Test.
  - Qué se ofrece lo dice el server (`GET /api/voice/kinds`, cada 10 min): «Texto» sale solo si agentes tiene la ruta y hay un espacio que firme. Sin eso no hay selector; luz y onda quedan igual.
    Otra opción del selector entra en `RecordingKind` (`dictation.ts`).
  - «Audio | Texto» sale al grabar sin el dedo. Sostener y soltar siempre manda audio. Con Texto, `POST /api/voice/transcribe` (`voiceRoutes.ts`) pide las palabras a
    agentes (`agentesListen.ts`, firmado) y quedan en el campo, detrás de lo ya escrito; nunca se envían solas.
  - Si falla, no hay señal o pasa de 3 min: el motivo y «Enviar como audio» (`DictationDesk`, `shared/src/dictation.ts`). Cambiar de chat no pierde la nota; cerrar la app, sí.
  - Un chat secreto no lo ofrece, y el server lo rechaza (409). Ni el audio ni las palabras van a logs. Freno: 20 por minuto y persona.
  - Agentes lo escucha con whisper en la mini de ConstRoad (`/v1/voice/transcribe`, en vivo 17/12, 3c0c03a): sin proveedor de afuera ni costo, y no guarda nada. Va de a uno,
    en la misma fila que Dali: se espera hasta 95 s. En la mini: 4 s de audio en 1,4 s; 57 s en 3,7 s. Los nombres de lugares pueden salir mal («Lurín» → «Lourine»). Falta el E2E firmado. Los hilos del APK y de la web siguen sin micrófono.
- Grabar como WhatsApp: `BotonDeVoz.tsx`, `useGrabadorDeVoz.ts`, gestos `gestoDeVoz.ts` (soltar envía, deslizar cancela, subir bloquea).
- Opciones y modo de audio: `opcionesDeGrabacion.ts`, `audioMode.ts`. Grabar con la pantalla bloqueada pide el permiso de avisos en Android 13+: sin él (`needsForegroundRecording`), la nota se graba igual, en primer plano (17/12: antes el micrófono no hacía nada).
- La pantalla no se bloquea mientras grabas (pendiente 115): `recordingWakeLock.ts`.
- Burbuja con onda: `NotaDeVoz.tsx`, `VoiceNoteView.tsx`, `notaDeVozMotor.ts`, caché `voiceNoteCache.ts`, nombre `voiceNoteName.ts`.
- Sigue sonando fuera del chat con barra arriba (22/10): `NowPlayingBar.tsx`, `voicePlayer.ts`, `releasePlayer.ts`.
- Audios seguidos (04/11): `useVoiceNoteQueue.ts`.

**Documentos y PDF**
- Tarjeta de archivo: `TarjetaDeArchivo.tsx`.
- El PDF muestra su primera página recortada desde arriba y «N páginas» (17/11).
- Tocar ofrece «Abrir» o «Descargar» (17/11): `fileActions.ts`.
  - «Abrir» deduce el tipo por la extensión (kml, kmz, xlsx, docx, dwg…). Si nadie lo abre, sale la hoja de compartir.
  - «Descargar» (25/12) baja el archivo dentro de Obrix y lo escribe en Descargas con su nombre real, sin pedir permiso; si el nombre ya está, «(1)», «(2)»… Avisa «Descargando…» y «Guardado en Descargas: <nombre>». Si el teléfono no deja escribir ahí, abre la pantalla «Guardar» del sistema con el nombre puesto (`saveToDownloads.ts`, nombres en `downloadName.ts`). Todo «Descargar» del APK pasa por `fileActions.ts › downloadToPhone`: el chat, Despachos, el Drive del servicio, «Descargar PDF para cliente» (`Avance para el cliente <día>.pdf`, `clientPdfFileName`) y «Descargar KMZ». «Descargar» del visor de fotos sigue guardando en la galería. Antes pasaba el enlace al navegador, y en el Samsung de José se abría el visor y no se guardaba.
  - **«Abrir» rápido (25/12, José: «demora una vida hasta que sale abrir con alguna app»).** Cada «Abrir» bajaba el
    archivo entero a la cache, sin nada en pantalla, y recién entonces salía la lista de apps; la vez siguiente lo bajaba
    otra vez. Ahora `guardarYCompartir.ts › bajarACache` guarda UNA copia por dirección (`openCopyPath`:
    `cache/abrir/<clave>/<nombre>`) y la reusa: la segunda vez la lista sale al instante. La primera baja a `.part` con
    `createDownloadResumable` y `FileOpeningHost.tsx` (montado en `App.tsx`, sobre cualquier visor) muestra el nombre,
    «Descargando… 45 %», la barra y «Cancelar» (`fileOpening.ts`); no aparece si tarda menos de 250 ms. Cancelar no es
    un error. Lo usan también «Compartir» y «Guardar en la galería». Log sin datos: `[open-file] ready {ms, cached}`.
    El host de producción entrega 0,7–3 MB/s medido desde la oficina (bundle web de 2,7 MB: 0,9–3,7 s).
- Visor de PDF en la app (pendiente 7): `pdf/PdfViewerScreen.tsx`, `PdfPageView.tsx`, `usePdfDocument.ts`, `usePdfViewer.tsx`, `pdfSource.ts`.
- Zoom con dos dedos en el visor (17/11): `pdf/pdfLayout.ts`. Al soltar salta al paso más cercano: 100, 125, 150, 200, 250, 300, 400, 600, 800, 1200 o 1600 % (hasta 300 % antes del 29/12).
- **Zoom hasta 1600 % y nítido (29/12, José: «como tiene solo zoom de 300 no logro ver bien el mapa», un plano vial A3).**
  Los pasos y sus reglas son de shared (`pdfZoom.ts`; el lugar de cada página y el scroll tras el zoom en `pdfPageLayout.ts`),
  iguales en el APK y la web: «+»/«−», pellizco y doble toque (este sigue 100 → 200 % y vuelve a 100 %, regla del 18/11).
  La página se dibuja una vez con tope (1600 px de ancho en el APK); pasado ese tope (`pdfDetailWidth`, densidad hasta 2×,
  ancho máximo 32 768 px) se dibuja de nuevo SOLO lo que está en pantalla. APK: cuadros de 512 px (`pdfTilesByPage`,
  hasta 36 a la vez, ~1 MB cada uno) con `renderTile` del módulo nativo `pdf-pages` (PNG, `Matrix` de PdfRenderer), pedidos
  150 ms después de que la página se queda quieta (`usePdfTiles.ts`, `PdfPageView.tsx › PdfTileView`); un cuadro que sale de
  la pantalla antes de dibujarse se salta (`forgetTile`). Un APK anterior al 29/12 no tiene `renderTile`: llega hasta 1600 %
  pero sin cuadros nítidos (`canDrawPdfTiles`). **Hoy `renderTile`/`forgetTile` no están en el módulo** (revertidos el 29/12 para
  publicar el zoom por OTA): el APK actual llega a 1600 % sin cuadros nítidos; vuelven con el próximo APK (reaplicar 5be61405).
- Doble toque en el visor (18/11): de 100 % pasa a 200 % sobre el punto tocado; desde cualquier otro zoom vuelve a 100 % (`zoomAfterDoubleTap`).
- Scroll y zoom separados (30/11, José: un scroll rápido también ampliaba). Un toque del doble toque falla si el dedo se mueve más de 12 dp (`PDF_DOUBLE_TAP_MAX_DISTANCE`). Antes dos deslizamientos rápidos contaban como doble toque. El doble toque tampoco amplía hasta 400 ms después del último scroll (`doubleTapZoomAllowed`), así frenar un deslizamiento no es zoom. Con un solo dedo el pellizco no cambia la escala. Zoom entre 100 % y 1600 % (29/12).
- Un enlace de una tarjeta a un PDF, foto o video abre el visor de Lilachat (14/11).
- **Word y Excel dentro de Obrix (25/12, José: «cuando comparten un docx no puedo abrirlo»).** Un docx, doc, xlsx, xls,
  csv u otro documento de oficina (`shared/src/officeDocs.ts › isOfficeDocument`) se abre en el MISMO visor de PDF:
  `pdfSource.ts › chatOfficeDocs` pide `GET /api/chats/:chatId/files/:seq/pdf` con la sesión (`ChatPdf.headers`), y
  mientras el server convierte dice «Preparando el documento…» (responde 202 y el visor vuelve a preguntar, como con
  Portal). Descargar, «Abrir con otra app» y «Compartir» entregan el PDF (ver «Descargar el PDF convertido», abajo).
  Si no se pudo convertir: «No se pudo preparar este documento para verlo aquí. Ábrelo con otra app.»
  También en los hilos (`useThreadPhotoViewer` usa `usePdfViewer`: ahí el PDF tampoco se abría en la app). Un chat
  secreto no lo usa (el server no ve sus archivos). Los archivos de Portal (`useFileViewer`) siguen con otra app.
- **«Convertir a PDF» en el chat (25/12, José: «¿no debería sugerirlo en el mismo chat?»).** Bajo la tarjeta de un Word,
  Excel u otro documento de oficina sale el chip «Convertir a PDF» (`officePdf/OfficePdfChip.tsx`, `convertir-pdf-<seq>`),
  en cualquier chat menos uno secreto (`OfficePdfProvider` en `ChatScreen`). Toca → «Convirtiendo a PDF…» y
  `POST /api/chats/:chatId/files/:seq/pdf` con su `clientKey` (`officePdfClientKey`); el PDF llega al chat por el
  socket como un mensaje de quien lo pidió, en respuesta al documento (y en su hilo si estaba en uno), con su primera
  página como cualquier PDF. Un error sale en la línea del chat.
- **Planos CAD (DWG y DXF) como PDF (29/12, José: «si me envían un archivo cad, ¿puedo convertirlo en PDF?»).** Un
  DWG o DXF es de la familia `cad` de `officeDocs.ts` (por nombre, o por tipo: `image/vnd.dwg`, `application/acad`,
  `image/vnd.dxf`…), así que sale el mismo chip y se abre en el mismo visor, en cualquier chat que no sea secreto (hilos
  incluidos). El visor lo marca `plan` (`ChatPdf.plan`) y, si no se pudo dibujar, dice «No se pudo convertir este
  plano. Descárgalo para verlo.» (`OFFICE_PDF_TEXT.cadUnconvertible`).
  Desde el 29/12 tocar el plano abre el visor de planos (`chat-visor-de-planos.md`); el chip sigue con el PDF.
  Desde el 30/12 la tarjeta del plano es el diseño A («como WhatsApp»): vista previa, fila del archivo con la hora y
  el chevron «Más opciones», y «Ver plano» | PDF con líneas finas, con la tinta de la burbuja
  (`chat-visor-de-planos.md` › «La tarjeta del plano en el chat»).
- **Lo que publica una app (29/12).** Un documento de una app (Dali, Lila, Portal) llega como subida (`POST
  /api/bots/files` y luego `files: [{ file_id }]`): cada archivo es su propio mensaje con `media`, igual que el de una
  persona, así que lleva el chip y se convierte. La galería `files` con URL (`BotFilesAlbum`) solo admite fotos y
  videos (`validateBotFiles`), nunca un documento. Así publica agentes lo que manda un grupo de WhatsApp a su canal en
  el espacio de Dali (`inbox/mirror.ts`).
- **Canal de un grupo de WhatsApp (29/12, José: «que funcione en los grupos de WhatsApp»).** Ahí el chip solo abre el
  visor (`OfficePdfProvider`/`OfficePdfProviderWeb` con `viewOnly`, por `chat.whatsapp`): agentes manda al grupo del
  cliente lo que una persona publica en ese canal, así que un PDF publicado le llegaría al cliente. El server lo
  refuerza: el `POST` en un chat con `whatsappId` responde 409 «En el canal de un grupo de WhatsApp el PDF solo se ve
  aquí: no se envía al grupo.».
- **Descargar el PDF convertido (29/12, José: «No puedo descargar como PDF luego de convertir a PDF»).** Antes los
  tres botones del visor entregaban el original (el .dwg o el .docx): en el canal de un grupo de WhatsApp y en la
  pestaña «WhatsApp», donde el PDF no se publica, no había forma de guardarlo. Ahora, con el PDF ya abierto:
  - APK (`pdf/usePdfFileActions.ts`, lo que entrega cada botón en `pdfSource.ts › pdfViewerFiles`, con test):
    «Descargar» (`btn-pdf-descargar`) pregunta «Descargar PDF» o «Descargar original (.dwg)»; «Compartir»
    (`btn-pdf-compartir`) y «Abrir con otra app» (`btn-pdf-otra-app`) entregan el PDF. El PDF es la copia que el
    visor ya bajó con la sesión a la cache (`usePdfDocument` devuelve su `uri`, después de los 202), así que no se
    baja de nuevo. A Descargas va como `pdfNameOf(original)`: «Planta típica.pdf». Al compartir o abrir sale con el
    nombre seguro de la cache («Planta_t_pica.pdf», `nombreDeArchivo`, como cualquier documento).
  - Mientras el PDF se prepara, o si falló, cada botón dice «El PDF todavía se está preparando. Mientras tanto puedes
    usar el original.» o «No se pudo convertir a PDF. Puedes usar el original.» y ofrece solo el original con su
    nombre: «Descargar original (.dwg)», «Compartir original (.dwg)», «Abrir original con otra app». El botón de la
    pantalla de error dice «Abrir original con otra app» (`btn-pdf-abrir-afuera`).
  - Web (`PdfViewer.tsx`): el ícono de descarga (`pdf-descargar`, «Descargar PDF») guarda el blob que ya está en el
    visor como «Planta típica.pdf»; al lado, la píldora «Original» (`pdf-descargar-original`, «Descargar original
    (.dwg)») baja el documento. Sin PDF, el ícono baja el original y lo dice («Descargar original (.dwg)»).
    `FullscreenFileViewer` acepta `download` y `originalDownload`.
  - Textos y nombres compartidos: `shared/src/convertedPdf.ts` (`convertedPdfFilesOf`, `originalActionLabels`).
  - Igual en los tres lugares: un chat o hilo normal, el canal de un grupo de WhatsApp y la pestaña «WhatsApp» del
    canal de cliente.
- **Lo ya enviado no se migra (29/12):** la conversión se hace al pedirla, desde el `media` guardado (nombre o tipo);
  un mensaje de noviembre sin tamaño se convierte igual (`whatsappMirrorPdf.test.ts`).

**Del chat y del teléfono**
- «Compartido en el chat» con pestañas Media · Docs · Links: `CompartidoEnElChat.tsx`.
  **Todo el chat desde el server (12/12)**. José: «solo se muestran algunas fotos y videos, no todos
  como en WhatsApp o Telegram; si hago scroll a la conversación recién allí se muestran». La pestaña
  armaba la lista con los mensajes que la conversación tenía cargados. Ahora `useChatShared.ts` pide
  `GET /api/media/chat/:chatId` por pestaña: la primera página al abrir, la siguiente a 600 px del
  final (`sharedInChat.ts › isNearEnd`), y las cifras de cada pestaña son las del chat entero.
  Mientras llega, una grilla de 9 placeholders. Un chat secreto sigue con la copia del teléfono
  (`clasificarMedias`): el server no ve sus archivos. Una foto o un documento que la conversación no
  tenía se suma a la lista del visor (`useSharedForViewer.ts` + `withSharedMessages`) y se abre ahí.
  **Álbumes de una app (12/12):** las fotos y videos que Inframaq manda en `files` (los despachos de #planta) salen uno
  por uno en Media (`fileIndex`) y cuentan uno por uno; se abren en el visor de archivos, entre ellos. La lógica pura
  la comparten el APK y la web: `shared/src/chatShared.ts`.
- «Medios» de todos mis chats por mes, con «Todo» y búsqueda: `app/src/media/MediaScreen.tsx` (diseño `busqueda-archivos`).
  Toque largo en una foto, video o documento: la misma hoja que un archivo del Drive (`DriveFileSheet`, José 19/11,
  diseño cc-05) con «Ver en el chat», Copiar enlace, Copiar archivo, Compartir y Descargar (`mediaItemAsFile`).
- Almacenamiento por chat: `app/src/settings/storage/StorageScreen.tsx`, `StorageFilesScreen.tsx`, `localBuckets.ts`.
- Chats secretos: fotos, videos, documentos y notas de voz cifrados de punta a punta (29/10): `secretMedia.ts`, `secretMediaFiles.ts`, `app/src/crypto/sealedFiles.ts`.

### Web/PWA (`web/src/chat/`, `web/src/media/`)

- Clip: `AttachMenu.tsx` (diseño `m-01`): la misma cuadrícula, con las cinco opciones de la web; la explicación de cada una es su `title` (16/12).
- Diálogo de envío con pie, «HD» y quitar: `EnviarArchivos.tsx` (`SendFilesDialog`), `stagedFiles.ts`, `StagedFilesWeb.tsx`. El pie y enviar son la barra del chat (`writingBar/`, 16/12). Desde el 15/12 (CHAT-MOTION c) las miniaturas de `StagedFilesWeb` crecen al llegar (30 ms entre una y otra), la que se quita se achica 180 ms antes de irse y la franja abre su alto; cada archivo tiene una clave estable, así quitar uno no reanima los siguientes. El anillo web (`AnilloDeSubida.tsx`) anima su arco, y la foto va a media opacidad hasta enviarse (`PictureInBubble.tsx`, lote d). Keyframes `motion-*` en `index.css`, tiempos de `shared/src/chatMotion.ts`.
- Archivos en espera dentro del campo; el botón dice «Enviar» (13/11).
- Editar una foto antes de enviarla (17/12, José: «no puedo tocar el thumbnail para editarlo o recortar»): tocar la miniatura de una foto JPEG, PNG o WebP en el campo abre `media/photoEdit/PhotoEditorWeb.tsx` (cargado aparte, `lazyChunk`). «Dibujar»: cinco colores, tres grosores y «Deshacer»; «Recortar»: esquinas, bordes o el marco entero, y «Restablecer». «Listo» dibuja la foto en un canvas a su tamaño real (`paintMarkup.ts › renderEditedPhoto`, `createImageBitmap` respeta el EXIF), con los trazos y el recorte de `shared/src/photoMarkup.ts`, y la editada reemplaza a la elegida en la misma cola de subida (`ConversacionConAcciones.tsx`). Un GIF, un video o un documento siguen abriendo el diálogo de envío. Sin giro (el APK sí lo tiene). Atrás del teléfono cierra el editor.
- Pegar imagen: el texto escrito pasa como pie (`TypedCaption`, 11/11). Enter envía, Shift+Enter no.
- Subida y compresión: `mediaUpload.ts`, `shrinkPhoto.ts`, `colaDeArchivos.ts`, `colaDeArchivosWeb.ts`, `progresoDeSubida.ts`, `AnilloDeSubida.tsx`.
- Video liviano antes de subir (17/12): `lighterVideo.ts`, mismas reglas que el APK, con WebCodecs y `mediabunny` 1.66.0 (MPL-2.0,
  gratis, sin modificar; se baja solo al convertir). Corre en la página, sin workers: la CSP no cambia. El sonido se copia tal cual. La
  copia vive en memoria: si pesaría más de 200 MB, va el original. Lo que dejó otra página sin enviar (`takenUp`) va sin convertir. «HD»
  aparece también con un video. La burbuja de un video en curso muestra el marco oscuro y el anillo (antes salía vacía).
- Cancelar una subida (17/12): la misma × y las mismas reglas que el APK (`CancelUpload.tsx`, `colaDeArchivos.ts › cancel`). Un documento
  en curso muestra su nombre, el anillo y la × (antes, burbuja vacía).
- Subida reanudable (30/11): el mismo motor que el APK, con trozos `Blob.slice` del archivo. La dirección vive en memoria
  (`memoryResumeStore`): un corte se reanuda mientras la pestaña siga abierta; al recargar, el archivo sube desde cero. Un 502/504 se reintenta como en el APK (`isRetryableUploadStatus`).
- **Un archivo sin enviar sobrevive a cerrar la web** (16/12, `unsentFiles.ts` sobre `web/src/local/asideStore.ts`): cada
  uno se guarda en Cache Storage tal como se eligió, antes de comprimirlo (17/12), con su pie, hilo, álbum y sello hasta enviarse o descartarse. No usa IndexedDB, así que
  sirve también cuando la base no abre. Al abrir otra página se comprime y se retoma solo, con la misma `clientKey`; la pestaña que lo
  envía tiene su candado y otra no lo repite. Cerrar sesión o «Borrar la copia» lo borra. Si el navegador no lo acepta,
  la franja `local/UnsavedBand.tsx` dice qué falta enviar y el navegador pregunta antes de cerrar (un teléfono no
  pregunta al deslizar la app: ahí solo avisa la franja).
- Burbuja: `BurbujaDeMensaje.tsx`, estilo de foto `photoBubbleStyle.ts`; una foto vertical sale entera (04/11).
- Álbum: `AlbumGridWeb.tsx`. Visor: `VisorDeFotos.tsx` (foto, video y PDF, sin negro).
- «Reenviar» en el visor (06/12): botón `visor-reenviar`. Cierra el visor y abre `DialogoReenviar`: el diálogo (`Overlay`, z-30) quedaría debajo del visor (z-40).
  Misma regla (`viewerForwardSteps`); nada que siga subiendo (`estado`) ni de un chat secreto.
- PDF: tarjeta con la primera página `PdfCardWeb.tsx` («3 páginas · 255 KB · PDF», 17/11).
- PDF dentro de la web: `PdfViewer.tsx` a pantalla completa (`media/FullscreenFileViewer.tsx`, 25/11), servido por `GET /api/chats/:id/files/:seq`.
  Desde el 29/12 lo dibuja pdf.js (`pdfjs-dist` 5.3.31, Apache-2.0, en su propio trozo y con su worker del mismo origen,
  sin `eval`): `chat/pdf/pdfJs.ts`, `PdfPagesWeb.tsx`, `PdfPageCanvasWeb.tsx`, `pdfWebLayout.ts`. Píldora «− 100 % +»
  en la barra (`PdfZoomPill.tsx`, `pdf-ampliar`/`pdf-reducir`/`pdf-zoom`), hasta 1600 %; ⌘/Ctrl + rueda o el pellizco del
  trackpad, dos dedos en el teléfono y doble clic (`usePdfGesturesWeb.ts`), con el punto bajo el puntero fijo. Solo las
  páginas a una pantalla de la vista guardan su dibujo (≤ 4 MP); pasado ese tope, un lienzo del tamaño de la pantalla por
  página redibuja lo visible 150 ms después de quedarse quieta, primero fuera de la vista y luego en su lugar. Si pdf.js no
  abre el PDF, queda el visor del navegador (`pdf-visor-navegador`). En un navegador sin `URL.parse` (Chrome < 126) pdf.js
  dibuja sin worker, más lento pero igual.
- Word y Excel (25/12): `OfficeFileCardWeb.tsx` (nombre, «DOCX · 12 KB» y descarga al lado) abre `PdfViewer` con
  `office`, que pide `/api/chats/:id/files/:seq/pdf` y espera los 202 con `untilPdfReady`. Sin visor o en un chat
  secreto queda el enlace de descarga (`FileLinkWeb`).
- «Convertir a PDF» en la web (25/12): el mismo chip bajo `OfficeFileCardWeb` (`officePdf/OfficePdfChipWeb.tsx`,
  `OfficePdfProviderWeb` en `ConversacionConAcciones`, nunca en un chat secreto); un error sale como aviso.
  Un plano DWG o DXF (29/12) va igual; `PdfViewer` con `plan` dice «No se pudo convertir este plano. Descárgalo para
  verlo.». `PdfViewer` acepta `path` para otra dirección del PDF (la pestaña «WhatsApp» del canal de cliente).
  Tocar el plano abre el visor de planos (29/12, `web/src/plan/`, `chat-visor-de-planos.md`).
- Descargar con su nombre: `media/downloadFile.ts` (25/12) en el archivo del chat, la tarjeta de PDF sin visor, los comprobantes de deudas, el visor de fotos y el visor a pantalla completa. Lo nuestro (`/media/`) va con `?download=` (el server responde `attachment`); lo de otro host se baja con `fetch` y se guarda como blob; solo si ese host no deja leerlo se abre en otra pestaña. Ya no hay `target="_blank"`: la PWA instalada no sale de la página. Una foto sin nombre se guarda como `Obrix-<fecha>-<hora>.<tipo>` (`savedFileName`, shared).
- Cámara del celular en la web (12–13/11): `camera/WebCamera.tsx`, `useWebCamera.ts`, `CameraControls.tsx`, `BurstShots.tsx`, `useBurst.ts`, `SelfieRing.tsx`, `shotStamp.ts`, `ComposerCameraButton.tsx`. La misma cara y la misma toma seguida que el APK (17/12). Sin `<input capture>`; una computadora sigue con el selector de archivos. «Atrás» va por pasos: grabación, revisión u hoja, cámara.
- Notas de voz: `useGrabadoraDeVoz.ts`, `BarraDeGrabacion.tsx`, `nivelDeAudio.ts`, `NotaDeVoz.tsx`, `voicePlayer.ts`, `NowPlayingBar.tsx`, `useVoiceNoteQueue.ts`.
- La nota de voz sigue sonando en otro chat, con su barra arriba de la lista (22/10).
- Velocidad 1× · 1,5× · 2× · 3× en la web (`nextPlaybackRate`, 27/11); el APK para en 2× (`NATIVE_MAX_PLAYBACK_RATE`:
  expo-audio no pasa de 2×). `voicePlayer.ts` pone también `defaultPlaybackRate` y la vuelve a poner en `loadedmetadata`.
- Sin `durationMs` en el mensaje (el audio de un bot sin `duration_ms`), la web lee la duración del archivo
  (`loadedmetadata`/`durationchange`, `useKnownDurationMs`) en vez de mostrar 0:00; sin onda dibuja barras neutras.
- Videos: `VideoEmbedOverlay.tsx` (YouTube y otros), mini reproductor `web/src/media/MiniVideoPlayer.tsx`, `miniPlayer.ts`.
- «Medios»: `web/src/media/MediaDialog.tsx`.
- «Compartido en el chat» en la info (12/12): `info/ChatSharedSection.tsx` + `info/useChatShared.ts`. Antes eran 3 miniaturas
  de lo que ese navegador ya había bajado (`ArchivosDelChat.tsx`, borrado). Ahora es lo mismo que el APK: Media · Docs · Links del
  chat entero desde `GET /api/media/chat/:chatId`, la página siguiente al acercarse al final (IntersectionObserver), la cuenta
  real en cada pestaña, y un chat secreto con la copia local. Una foto de una persona que el navegador tiene abre el visor del
  chat; lo demás, el visor de archivos (`usePortalFileViewer`). Un enlace abre en otra pestaña.
  Cada foto, video o documento lleva el «⋮» del Drive (`DriveFileMenu`): hoja inferior en el celular, menú flotante
  en la computadora (José 19/11). «Enlace copiado» sale como aviso flotante con check (`ui/FloatingNotice.tsx`).
- Almacenamiento del navegador: `web/src/storage/StorageChoice.tsx`.

### Server (`server/src/`)

- Subida por trozos (30/11): `@tus/server` 1.10 + `@tus/file-store` en `/api/media/tus` (`mediaTus.ts`), detrás de la sesión.
  Antes de crear nada mira el tamaño declarado contra el techo y que la persona sea miembro del chat (413 o 403 con el motivo).
  Cada subida queda a nombre de quien la creó: otra persona recibe 404 en HEAD y PATCH. `Location` relativa (detrás de Cloudflare).
  Los trozos esperan en `CHAT_UPLOAD_TMP` o en la carpeta temporal del sistema (`lilachat-subidas`), NUNCA bajo `CHAT_STORAGE_ROOT`:
  crear esa carpeta al arrancar escribiría en el disco de arranque sin el USB. Lo que nadie terminó se borra a las 24 h (revisión cada hora).
- Mensaje de una subida terminada: `POST /api/media/complete` (JSON con `uploadId` y los mismos campos del multipart). El archivo pasa
  del temporal al disco de medios por stream (`MediaUploader.uploadFile`), nunca entero en memoria; después se borran los trozos.
  Si ya no están (vencieron, o el mensaje ya existe) responde el mensaje repetido (200) o 410 para que el cliente suba de nuevo.
- Pipeline común (`mediaPublish.ts`): validación, reintento por `clientKey` ANTES de guardar, membresía y chat secreto, sello de la
  cámara (solo hasta 200 MB: se lee entero), tipo real de la imagen por sus primeros bytes, guardado, mensaje, socket, hilo y apps.
- Multipart viejo: `POST /api/media` (`mediaRoutes.ts`), para los APK de antes del 30/11. En memoria, tope 100 MB
  (`LEGACY_MULTIPART_MAX_BYTES`): esas versiones ya cortan en 90 MB por su cuenta. Más que eso: 413 «Ese archivo pesa más de 100 MB. Actualiza Lilachat para enviar archivos de hasta 1 GB.» Lee `MessageTarget` para respuesta e hilo (10/11).
- Tipo real por los bytes, no por la etiqueta del teléfono (14/11): `trueImageMime` de shared.
- Límite ÚNICO (30/11): `shared/src/media.ts › MAX_UPLOAD_BYTES` = **1 GB** por archivo, para foto, video, audio y documento, en chat
  individual, grupo o canal. Lo leen el APK, la web y el server. El mensaje dice los dos tamaños: «Ese archivo pesa 1.2 GB y el
  máximo por archivo es 1.0 GB.» (`uploadSizeProblem`). Un archivo sellado puede pesar sus etiquetas de más (`declaredSizeCeiling`).
  Lilachat no tiene cuota de almacenamiento por persona ni por espacio: no hay otro límite que explicar.
- Respaldo en lila (sin `CHAT_STORAGE_ROOT` o con el disco ausente): lila no recibe más de 100 MB fuera de `drive/`; un archivo
  más grande se rechaza antes del viaje (`buildLilaUploader().uploadFile`).
- Disco propio (pendiente 82): `mediaDisk.ts`, `localMediaUploader.ts`, `mediaInit.ts`, `discoInit.ts`. Raíz `CHAT_STORAGE_ROOT`.
- Servir: `GET /media/*` (`mediaServeRoutes.ts`) con rangos (206); `?download=<nombre>` responde `attachment` (17/11).
- Servir sin ejecutar (auditoría 15/12/2026): todo `/media` lleva `X-Content-Type-Options: nosniff`. Un `.html`,
  `.svg`, `.xml` o `.js` subido se sirve con `Content-Security-Policy: sandbox` y como descarga: abierto por su enlace
  ya no corre en el origen de Lilachat ni pide la sesión. Fotos, videos, audio y PDF no cambian. `/media/ota/*` da 404:
  los teléfonos leen el OTA por `/api/ota`. `/media` sigue sin sesión (URL con 64 bits del hash); la propuesta de
  URL firmadas está en `specs/AUDITORIA-LEGAL-SEGURIDAD-2026-12.md`.
- Compresión de fotos con la escalera de Portal (28/10): `photoShrink.ts`.
- Video de una unidad de control de pista (30/11): la misma cámara (60 s) o la galería, al Drive del servicio por
  `subir_al_drive` con el sello que quema el server; luego se ata a la unidad. Ver `obra-informes.md`.
- Sello de la cámara del chat, quemado una vez al comprimir: `chatMediaStamp.ts` (foto), `videoStamp.ts` (video con ffmpeg, AAC).
- Video liviano al llegar (12/12, `videoCompact.ts`): un video de 4 MB o más se guarda como copia mp4 H.264 con el lado largo ≤ 1280, ~2 Mbps, AAC 96k y el índice al principio (`faststart`), como WhatsApp, para que empiece mientras baja. Codificador de hardware de la Mac (`h264_videotoolbox`), `libx264` si no está, tope de 90 s. Si falla o no ahorra al menos 20 %, queda el original. La subida espera la copia. Cubre lo que sube el APK y la web; los videos ya enviados siguen como estaban. El mensaje guarda el tamaño y el tipo de lo guardado (`storedMime`: la copia es `video/mp4`). Medido en producción el 13/12: un clip 1080p de 14,4 MB quedó en 1,39 MB, servido con `Accept-Ranges`.
- Video que ya llega liviano (17/12, `videoFacts.ts`): H.264, lado largo ≤ 1280 y hasta 2,8 Mbps no se vuelve a convertir. Si su índice
  está al final, solo se mueve al principio (`ffmpegIndexFirst`, sin recodificar).
- Videos YA enviados (13/12, `videoBackfill.ts`): con `VIDEO_BACKFILL_CHAT=<chatId>[,…]` en el entorno, el server al arrancar hace la copia liviana de cada video de 4 MB o más de ese chat, junto al original (`<nombre>_720.mp4`), y el mensaje pasa a apuntarla (url, tamaño, `video/mp4`) en una sola escritura. El original queda: un teléfono con la dirección vieja la sigue viendo. Uno tras otro, tope de 30 min por video. Una copia no se vuelve a copiar. Al terminar, el log dice que se quite la variable.
- Primera página del PDF (17/11): `pdfThumbnail.ts` con `pdfjs-dist` y `@napi-rs/canvas`. Tope 15 s y 40 MB. Guarda `media.thumbUrl` y `media.pages`.
  El mismo dibujo sirve la página 1 de un PDF del Drive de un servicio (`pdfPreviewJpeg`, 30/12; ver `obra-drive.md` §2-ter).
- Relleno de PDF viejos: `pdfThumbnailBackfill.ts`. En la mini, desde la RAÍZ de la release: `node_modules/.bin/tsx server/src/pdfBackfillCli.ts` (sin `--apply` solo cuenta). `npm run pdf:miniaturas -w server` falla allí: corre en `server/` y `env.ts` no encuentra el `.env`, que Torre enlaza en la raíz.
- PDF por Lilachat con chequeo de membresía: `GET /api/chats/:chatId/files/:seq` (`fileViewRoutes.ts`).
- **Documento de oficina como PDF (25/12):** `officePdfRoutes.ts`. `GET /api/chats/:chatId/files/:seq/pdf` solo para
  miembros, nunca en chat secreto ni sobre un borrado (404); espera 8 s y si no terminó responde 202 con
  `Retry-After: 2`. Freno: 10 conversiones nuevas por minuto y persona (429); una copia ya hecha no cuenta. Tope 25 MB
  (`OFFICE_CONVERT_MAX_BYTES`, 413 con los dos tamaños).
  - Motor (`officePdf/`): si la máquina tiene LibreOffice (`soffice`) lo usa para todo; si no, el Chrome de la máquina
    sin cabeza (`pdfEngines.ts`, perfil propio, nunca el Chrome abierto) imprime el HTML que arma `officeHtml.ts`:
    docx con `mammoth` (BSD-2), xlsx con `jszip` + `@xmldom/xmldom` (`sheetRows.ts`: valores, fechas, %, miles; hasta
    3000 filas y 40 columnas por hoja, con aviso) y csv propio (`,` o `;`, Latin-1 si no es UTF-8). doc, xls, ppt y
    los OpenDocument sin LibreOffice: 422 «Este formato todavía no se puede convertir en Obrix». El HTML lleva
    `Content-Security-Policy: default-src 'none'`: ni scripts ni pedidos afuera. `--blink-settings=scriptEnabled=false`
    hacía que Chrome no imprimiera nada (25/12).
  - Una conversión a la vez (cola), dos pedidos del mismo archivo comparten la misma. La copia vive en
    `<tmp>/obrix-office-pdf/<sha256 de la url>.pdf` y se borra a los 7 días. Medido en la Mac: docx o csv en < 1 s.
  - Se descartó `exceljs`: trae `unzipper` con una falla alta conocida (zip slip).
  - **Planos CAD (29/12, `officePdf/cadPdf.ts`).** Va antes que LibreOffice, solo con herramientas libres que Obrix no
    instala: DWG → DXF con `dwg2dxf` de LibreDWG (GPL; `/opt/homebrew/bin`, `/usr/local/bin` o `/usr/bin`); DXF →
    SVG con el complemento de dibujo de `ezdxf` (MIT, Python puro; necesita `pillow`), que dibuja el espacio modelo
    en una sola A3 (apaisada si el plano es más ancho), fondo blanco, márgenes de 10 mm, con textos, cotas, bloques y
    sombreados; SVG → PDF con el mismo Chrome sin cabeza. Python se corre con `-I` (el plano es un archivo ajeno). El
    Python que se usa es el primero que importa `ezdxf`: `~/.obrix-cad/bin/python3` (venv propio), luego el de
    Homebrew y el del sistema; se busca una vez por proceso. `cadSvg.ts` (puro) oscurece en los `<style>` del SVG los
    colores claros (brillo > 0,6 → 0,45; un eje amarillo no se ve en papel) y arma la página del tamaño del dibujo con
    la misma política cerrada. Sin una de las herramientas, un archivo que no es plano o un espacio modelo vacío:
    422 «No se pudo convertir este plano. Descárgalo para verlo.» y en el log `[cad-pdf] conversion failed: <ext> step=<paso>
    <motivo>`. Mismo tope, freno, cola y copia de 7 días que un documento. Medido en la Mac: DXF de 37 KB en ~1 s,
    DWG de 20 KB en ~0,9 s. Pruebas con archivos reales en `officePdf/fixtures/` (`plano-prueba.dxf`, hecho con
    ezdxf, y `plano-prueba.dwg`, guardado por LibreDWG `dxf2dwg`); `cadPdf.test.ts` se salta sin las herramientas.
    Se descartó PyMuPDF (AGPL) y matplotlib/PySide6 (`ezdxf[draw]`, cientos de MB): el SVG lo imprime Chrome.
  - **Planos rotos (29/12, José: «No funciona el convertir el archivo dwg a pdf»).** Su DWG de Civil 3D (AutoCAD
    2018, 14,6 MB, 35 560 entidades) pasaba `dwg2dxf` y fallaba al medir: LibreDWG deja en el estilo de cota de un
    LEADER o una DIMENSION (XDATA `ACAD DSTYLE`) un `dimtxsty` que apunta a un XRECORD, y ezdxf se cae con
    `Invalid DXF attribute "name" for entity XRECORD`. Desde entonces el dibujo (`officePdf/cadDrawScript.ts`, el
    Python que corre con `-I`) no pierde el plano por una entidad mala:
    - Lectura: `recover` de ezdxf; si lo rechaza (DXF cortado por un `dwg2dxf` que murió, una lista de XDATA sin
      cerrar), se vuelve a leer su parte sana sin XDATA (`salvaged`). El DXF binario se lee con `readfile` y se
      audita. Un BOM o un `$DWGCODEPAGE` viejo (cp1252) los resuelve `recover`.
    - Referencias: una capa, tipo de línea, estilo de texto o estilo de cota que no existe pasa a `0`, `BYLAYER` o
      `Standard`; un handle del DSTYLE que no apunta a un STYLE, BLOCK_RECORD o LTYPE se quita (`repaired`).
    - Medida: cada entidad se mide sola; la que no se puede se mide por sus partes, y lo que queda se cuenta
      (`unmeasured`). Las capas apagadas o congeladas y las entidades invisibles no cuentan ni se dibujan.
    - Encuadre (con 50 entidades o más; lo que se deja fuera se cuenta en `strays`): si un hueco vacío entre los
      centros mide más de 3 veces el grupo más grande, el dibujo se parte ahí y queda el grupo con más trazo (líneas,
      arcos, círculos, polilíneas, sombreados, sólidos…), y así hasta que no haya otro hueco. Luego, si ese grupo
      tiene 20 trazos o más, se dejan fuera los textos y bloques cuyo centro cae más allá del trazo más la mitad de
      su lado mayor. Sin trazo, cuenta todo. Caso real (José 29/12, en la mini con 1efe793b): su plano UTM (~7 700
      entidades en x≈266 000, y≈8 720 000) salió como tres puntos, porque LibreDWG copió ~27 900 MTEXT e INSERT de
      Civil 3D a y≈−8,7 M y y≈−17,4 M, y el filtro anterior por percentiles los dejaba (eran mayoría). Fixture:
      `utm-etiquetas-espejo.dxf`.
      Al final se quitan las marcas sueltas de las puntas, una punta por vez hasta que no quede otra: en cada eje, un
      grupo de hasta el 1 % de las entidades (4 como mínimo) de un extremo, de cualquier tipo (líneas, cotas, MTEXT,
      bloques), cuyos centros quedan a más del 15 % de lo que mide el resto (su lado mayor) y cuyas cajas quedan a
      más del 3 % de la caja del resto. Entre todos los grupos nunca se quita más del 2 % (8 como mínimo): más que
      eso es parte del dibujo. Va al final porque, antes del corte por el trazo, los rótulos espejados a millones de
      unidades hacían que el resto midiera ~26 M y nada pareciera lejos (DWG real de José, 30/12: con a7cb9d83 la
      página no cambió). Evidencia: el 29/12 dos marcas de José a ~50 % dejaban el plano y el perfil en ~48 % del
      ancho (`marcas-sueltas.dxf`); el 30/12 su lámina tenía 4 líneas y cotas de C-PROP-LOTS a 3 003 unidades a la
      derecha (26 % del ancho, bajo el 30 % de antes; `lotes-lejanos.dxf`, y con los rótulos espejados
      `utm-lotes-y-espejos.dxf`). Quitarlas lleva su ancho de 11 554 a 8 544 (~35 % más grande en la página). Los 4
      MTEXT e INSERT a 441 unidades a la izquierda (~4 %) se quedan: rótulos tan cerca son del plano. Se quedan
      también un perfil a 21 % (tiene 42 entidades) y un cajetín dibujado al lado como un solo bloque a 200 unidades
      (`cajetin-al-lado.dxf`: su centro está a 17 %, pero su caja casi toca el plano). Las entidades con puntos NaN
      tampoco entran.
    - Copia guardada: la clave lleva `PDF_CACHE_VERSION` (`cad-5`, 30/12); al subirla, ninguna copia vieja se vuelve a
      servir (el PDF de los tres puntos se hace de nuevo). Una conversión fallida no deja copia, y un PDF que Chrome
      deja a medias (código de salida distinto de 0) tampoco se guarda.
    - Espacio: si el modelo está vacío, se dibuja la primera presentación que tenga dibujo (`space: "paper"`).
    - Dibujo: una entidad que no se puede dibujar se deja fuera y se cuenta (`undrawn`); un sombreado con líneas a
      menos de 1/4000 del plano sale como relleno, con 5 s como máximo por sombreado. Las fuentes SHX o TTF que la
      máquina no tiene salen con la de reserva de ezdxf (chino, árabe, cirílico y griego se ven). Los objetos de
      Civil 3D (`AECC_*`) y los `ACAD_PROXY_ENTITY` sin gráfico propio se saltan; una XREF ausente no dibuja nada.
    - El tipo sale de los primeros bytes, no del nombre (`cadFormatOf`): un DXF con nombre `.dwg` se dibuja directo
      y un DWG con nombre `.dxf` pasa por `dwg2dxf`. Un DWG cifrado o dañado da el mensaje de siempre.
    - Registro: cada falla dice el paso (`step=dwg2dxf|draw|chrome|setup`) y las últimas 20 líneas de su stderr,
      cada ruta reducida al nombre del archivo (`stderrTailOf`). `runToFile` guarda solo los últimos 16 KB del
      stderr, así miles de avisos de LibreDWG no lo matan. Si `dwg2dxf` sale con error pero escribió un DXF, se
      dibuja igual y se avisa. Una conversión buena registra el tiempo y los conteos (solo números).
    - Tiempo: cada paso CAD tiene 240 s (`CAD_ENGINE_TIMEOUT_MS`; un documento sigue con 60 s). Medido en la Mac
      (M4) con un plano sintético: 35 560 entidades (DXF de 10,5 MB) en 12,4 s de punta a punta; 200 000 (60 MB) en
      97 s, con 51 s de dibujo y 2,2 GB de memoria. Leer un DXF cuesta ~0,23 s por MB: el de José (92,8 MB) son
      ~21 s solo de lectura. Si pasa de ~1,5 min, el visor se queda en «generando», pero la conversión sigue y la
      copia queda: la siguiente vez abre.
    - Pruebas: `cadPdfEdgeCases.test.ts`, un archivo por familia de fallas en `officePdf/fixtures/`, hechos por
      `make_cad_fixtures.py` (con un número, arma `escala.dxf` de ese tamaño;
      `CAD_SCALE_ENTITIES=35560 npx vitest run cadPdfEdgeCases` lo mide).
  - En la mini (la gestiona Torre) hace falta: `brew install libredwg` y
    `/opt/homebrew/bin/python3 -m venv ~/.obrix-cad && ~/.obrix-cad/bin/pip install ezdxf==1.4.5 pillow`, con el
    usuario que corre el server; luego reiniciar Obrix (la búsqueda del motor queda guardada por proceso).
  - `POST` la misma dirección (`{ clientKey }`) publica el PDF en el chat por `publishChatFile` (el mismo camino de una
    subida: miniatura, socket, hilo y apps), como respuesta al documento (`replyToSeq`) y en su hilo (`hiloDe`). El mismo
    `clientKey` dos veces da el mensaje ya hecho (200, `duplicate`). Sin clave, 400; un extraño, 404.
- Medios cifrados de chats secretos: `sealedUpload.ts` (el server solo ve la forma).
- Biblioteca «Medios»: `GET /api/media/library` (`mediaLibraryRoutes.ts`).
- «Compartido en el chat» (12/12): `GET /api/media/chat/:chatId?tab=media|docs|links&before=` en el
  mismo router. «Media» = fotos y videos juntos. Solo para miembros (403 si no), desde lo que vació
  (`memberChatFloor`), sin borrados ni sobres cifrados. Páginas de 60 por fecha; la primera trae
  `counts` de las tres pestañas (`countDocuments` por el índice `{chatId, kind, at}`).
- Almacenamiento: `GET /api/me/storage`, `GET /api/me/storage/chats/:chatId/files` (`storageRoutes.ts`).
- Reenviar foto o archivo: copia la referencia, no el archivo (`reenvio.ts`, `forwardedCopyOf`). Tarjetas, ubicaciones y contactos también desde el 14/12: ver `chat-mensajes.md`.
- Onda de la nota de voz: `ondaDeVoz.ts`. Miniatura en el push: `pushPreview.ts`.
- Una foto de la cámara hacia un boleto de subida de Portal: `stampedForward.ts` (`/api/stamped-forward`).

### Shared (`shared/src/`)

- Medios y límite único: `media.ts` (`MAX_UPLOAD_BYTES`, `uploadSizeProblem`), `fileNames.ts` (`readableFileName`, `downloadUrlOf`), `pdfCard.ts` (`isPdfMedia`, `pdfCardLineOf`).
- Fotos: `photoSizing.ts`, `photoViewer.ts`, `albums.ts`, `messageThumbs.ts`.
- Sello: `timemarkStamp.ts`, `photoStamp.ts`, `videoClock.ts`.
- Voz: `notaDeVoz.ts`, `voiceNote.ts`, `ondaDeVoz.ts`, `nowPlaying.ts`.
- Video embebido: `videoEmbed.ts`. Visor de archivos: `fileViewer.ts`.
- Biblioteca y pestañas: `mediaLibrary.ts`, `mediasDelChat.ts`. Almacenamiento: `storage.ts`.
- Cifrado de medios: `mediaCrypto.ts`.
- Editar una foto antes de enviarla (17/12): `cropMath.ts` (el marco del recorte, movido desde el APK para que lo use la web) y `photoMarkup.ts` (trazos y recorte como fracciones de la foto entera, deshacer, `markupPlan` que los lleva a los píxeles reales, `canEditPhoto`).
- Subida reanudable (30/11): `resumableUpload.ts` (cliente tus 1.0.0 puro: crear, HEAD, PATCH por trozos de 4 MB, reanudar,
  reenviar un trozo perdido hasta 3 veces con espera, `xhrTransport` común al APK y la web) y `chatUpload.ts` (campos del mensaje
  `chatUploadFieldsOf`, `sendChatFile` = trozos + `POST /api/media/complete`).

## 3. Diferencias APK vs web

| Función | APK | Web |
| --- | --- | --- |
| Recortar antes de enviar | Sí, también girar (`crop/`) | Sí, sin girar (`media/photoEdit/`, 17/12) |
| Dibujar trazos antes de enviar | Sí (`draw/`, 17/12) | Sí (`media/photoEdit/`, 17/12) |
| Zoom en el PDF hasta 1600 % (29/12) | Pellizco, botones y doble toque; cuadros nativos | Pellizco, ⌘/Ctrl + rueda, botones y doble clic; pdf.js |
| Abrir/Descargar con otra app | Sí (`fileActions.ts`) | Descarga con nombre |
| Medios de chats secretos | Cifrados de punta a punta | No abre chats secretos |
| Cámara con sello | Sí, cámara única | Sí en el navegador del celular (12/11) |
| Cámara en horizontal | Sí (controles a la derecha) | No verificado |
| Logo del espacio en el sello (el «logo de la cámara» si el espacio tiene uno, si no el del espacio: `stampLogoOf`, 27/11) | Sí (chip) | Sí (preferencia `lilachat.camara.logo`) |
| Audio del video con pantalla apagada | Sí (`expo-video`) | No aplica |
| Mini reproductor de video | No (descartado para YouTube por sus términos) | Sí (`MiniVideoPlayer.tsx`) |
| Adjuntar en un hilo | Sí desde el 06/12 (ver `chat-hilos.md`) | Sí (ver `chat-hilos.md`) |

## 4. Historia reciente

- **29/12** · José: «el visor del PDF como tiene solo zoom de 300 no logro ver bien el mapa». Zoom hasta 1600 % en el APK y la web, nítido: se redibuja solo lo que está en pantalla (cuadros nativos en el APK, que necesita APK nuevo; pdf.js en la web). Ver «Documentos y PDF».
- **17/12** · José: «no puedo tocar el thumbnail para editarlo o recortar; así mismo debería dibujar trazos tanto en el APK como en el PWA». Web: la miniatura de una foto en el campo abre el editor (`media/photoEdit/`), con dibujar y recortar. APK: «Enviar fotos» suma el lápiz (`draw/`). Mismo motor en `shared/src/photoMarkup.ts`; la foto sale a tamaño real.
- **17/12** · José (PWA en Android): «cuando abro una imagen se ve la siguiente». La tira de miniaturas se centraba con `scrollIntoView`, que también desplaza al visor (`overflow-hidden` se puede desplazar por código), y la foto de al lado, que espera a la derecha para el deslizamiento, entraba a la vista. Ahora la tira calcula su propio desplazamiento (`viewerChrome.ts › stripScrollFor`), el visor es `overflow-clip` y el escenario `overflow-x-clip` (`TouchStage.tsx`), así que nada lo desplaza. Vale para el chat, el Drive de un servicio y las evidencias de despacho.
- **17/12** · José: «abro una imagen y no puedo pellizcar con 2 dedos para hacer zoom». El visor de la web no tenía gestos. Ahora, con el dedo, hace lo mismo que el APK (`media/TouchStage.tsx`, gestos en `media/stageGestures.ts`, números en `media/photoGestures.ts`): pellizcar hasta 4× con el punto entre los dedos fijo, doble toque a 2,5× donde se tocó, arrastrar con zoom, deslizar a la foto de al lado, arrastrar arriba o abajo para cerrar (el negro se va y se ve el chat) y un toque para esconder las barras. En el teléfono la foto ocupa todo el ancho y no hay flechas; con mouse no cambia nada. Un video solo desliza y cierra. Lo usan el chat, el Drive de un servicio y las evidencias de despacho.
  - Con algo escrito sin guardar, salir (Atrás, Escape, la × o tocar fuera) pregunta «¿Descartar lo que escribiste?» también en el comentario de una foto por enviar.

- **15/12 (One UI, lote 3):** la grilla de `MediaScreen.tsx`, el álbum (`AlbumGrid.tsx`, `BotFilesAlbum.tsx`), la tarjeta de archivo (`TarjetaDeArchivo.tsx`) y la hoja de adjuntar (`AttachSheet.tsx`) se miden con el ancho de su columna (`useAvailableWidth`, `ui/availableWidth.tsx`): con el riel y el chat al lado de la lista, el ancho de la ventana mentía.
- **15/12 (One UI, lote 2): visores de imagen, video y PDF con el diseño del prototipo (`out_o9/v5`, `viewer()`).**
  - **Imagen y video, APK** (`VisorDeImagen.tsx`, `ui/viewerStyle.ts`):
    - Fondo negro, con la barra de arriba en degradado de negro a transparente y botones redondos de 40.
    - Arriba a la izquierda cerrar; al lado el autor en 15 bold y debajo «2 de 5 · hoy 7:52» (`viewerSubtitle` en `chat/viewerChrome.ts`, puro con test). A la derecha, las acciones que ya existían.
    - Una tira de miniaturas de 44 con radio 12: la actual con anillo blanco, las demás a 0,55.
    - Una pista que nombra solo los gestos que existen (`viewerHint`).
  - **Video, APK** (`ViewerVideoControls.tsx`): deja los controles nativos. Lleva el botón central de vidrio de 72, una barra de 4 px con perilla (tocar o arrastrar para saltar), el tiempo actual y el total, silenciar, la velocidad 1×/1,5×/2× y la pantalla completa.
  - **Entrada:** el vuelo desde la burbuja sigue igual. Sin vuelo, el visor crece de 0,94 a 1 con un fundido en 260 ms (`ViewerTransition.tsx`, `ui/useViewerEntrance.ts`, que también usa la foto de perfil). Con movimiento reducido no hay animación.
  - **PDF, APK** (`pdf/PdfViewerScreen.tsx`):
    - Barra clara con flecha atrás, el nombre en 15 bold y debajo **«Abriendo el PDF…»** mientras se descarga o Portal responde 202, o «N páginas» (`pdfViewerSubtitle` en `pdfLayout.ts`, con test).
    - El zoom en una píldora «− 100 % +», «Descargar» (`btn-pdf-descargar`, a Descargas con `downloadToPhone`; de un documento convertido, el PDF o el original a elegir, 29/12) y «Abrir con otra app».
    - Las páginas blancas con sombra sobre `fondo-chat`. Mientras carga, una página esqueleto estática con un indicador en primary.
    - La píldora «‹ 1 / 3 ›» y «Compartido en el chat», con la abierta en anillo primary.
  - **Web:** `VisorDeFotos.tsx` tiene la misma barra, la tira de miniaturas y el video con los mismos controles (`ViewerVideo.tsx`). El PDF del chat (`PdfViewer.tsx` → `FullscreenFileViewer` con `tone="light"`) muestra la barra clara, «Abriendo el PDF…» y el esqueleto. Las animaciones están en `index.css` (`oneui-viewer-in`), solo con `prefers-reduced-motion: no-preference`.
  - **Diferencias con el prototipo:**
    - La web usa el visor de PDF del navegador: no tiene píldora de zoom, ni paginado propio, ni «Compartido en el chat».
    - La web muestra la fecha en lugar del autor.
    - El PDF del APK no tiene tope de ancho de 520, porque en un teléfono no se alcanza.
    - Las cuentas del video están repetidas en `app/` y `web/` (`viewerChrome.ts`); queda pendiente pasarlas a `shared/`.
- **12/12:** José, en un grupo con videos pesados: tardaban mucho en empezar y volver a verlos los bajaba otra vez. Causa: los videos de la galería se subían tal cual (17–50 Mbps) y el reproductor del APK no guardaba nada. Ahora el server guarda una copia liviana con el índice al principio y el APK guarda lo visto.
- **30/11:** Aracely no pudo mandar un video de 90 MB en un chat individual. Causa: el techo por tipo de `shared/src/media.ts`
  (`MAX_BYTES_BY_KIND.video` = 90 MiB = 94.371.840 bytes; un «90 MB» del teléfono suele pasarlo). El APK y la web lo cortaban antes de
  subir con «Ese archivo pesa más de 90 MB.» (`validateMedia`), y el server tenía el mismo tope en multer, EN MEMORIA. No dependía del
  tipo de chat: grupo y canal tenían el mismo techo. Lilachat no usaba tus: el paquete vive en lila-app y Portal, no acá. Ahora:
  un solo techo de 1 GB, subida por trozos con tus (reanudable, con progreso) en el APK y la web, y el server guarda por stream.
  La compresión de la cámara de la casa no cambió. El APK viejo sigue con 90 MB hasta que reciba la OTA.

- **06/12:** José: «cuando abro una imagen en un chat o canal no puedo reenviarla a otro chat o canal». Causa: el visor
  solo ofrecía sticker de GIF, descargar, compartir con otra app y eliminar (`VisorDeImagen.tsx › ViewerHeader`; web
  `VisorDeFotos.tsx`, cabecera sin reenviar). «Reenviar» solo vivía en la pulsación larga. Ahora el visor lo ofrece con la
  misma pantalla y la misma regla. APK por OTA; web por deploy.

- **30/11:** el visor de PDF del APK ampliaba con un scroll rápido. El doble toque de `react-native-gesture-handler` no tenía tope de distancia (`maxDist` sin valor en Android), así que dos deslizamientos seguidos eran un doble toque. Ahora tiene tope, espera a que la lista se quede quieta, y un solo dedo no hace zoom (`PdfViewerScreen.tsx › usePdfPinch`). La web usa el visor del navegador y no tenía la falla.

- **17/10 (FL9b):** varias fotos con pie y notas de voz como WhatsApp.
- **19–20/10:** fotos al instante, comprimidas, con «HD». Reenviar fotos y archivos.
- **20/10 (0.1.106):** cámara propia con la foto al instante.
- **21/10:** pegar la imagen copiada (0.1.116). El audio sigue con la pantalla bloqueada (0.1.115). Visor web con video y PDF.
- **22/10:** visor de PDF en la app (pendiente 7). La nota de voz sigue al salir del chat (0.1.137). Videos embebidos.
- **23/10:** medios en el disco propio, sin lila (pendiente 82). Álbum en cuadrícula. Video con la pantalla apagada.
- **28/10:** una sola regla para comprimir fotos, la de Portal. Pendientes 111–113: clip sin acciones, varios a la vez, galería entera.
- **29/10:** fotos, videos, documentos y notas de voz cifrados en chats secretos.
- **29/10:** «Medios» con «Todo» y búsqueda.
- **01/11:** recortar y girar la foto (con arreglos del gesto «atrás» a 40 dp). «Descargar» del video.
- **02/11 (plan 1, F2):** la foto crece desde su burbuja.
- **04/11:** audios seguidos. Una foto vertical sale entera en la web.
- **12/11:** la cámara del chat con el sello tipo Timemark, foto y video. También en la web del celular.
- **25/11:** el zoom nunca funcionó en un APK (0.1.183–0.1.191). El AAR precompilado de expo-camera
  ignoraba el parche y todo valor negativo caía en 1x. Se compila desde el código fuente desde la 0.1.192.
- **13/11:** una sola cámara en el APK. Logo arriba a la derecha. Zoom en columna, pellizco y .6x. Miniaturas en espera dentro del campo.
- **17/12:** la cámara a pantalla completa y abierta entre fotos, en la app y la web; se quitaron las selfies sueltas y la cámara del sistema.
- **13/11:** el visor pregunta antes de borrar para todos. La raíz del hilo muestra su foto.
- **14/11:** el tipo de imagen sale de los bytes. Una tarjeta con enlace a PDF, foto o video abre el visor.
- **17/11:** José no pudo bajar «METRADOS 161126.kml»: «Abrir» o «Descargar» en el APK, nombre propio en la web.
- **17/11:** José mandó «Cotizacion-103.pdf» y solo salía el nombre: primera página en el chat, relleno de los viejos y zoom con dos dedos.
- **18/11:** José tocó dos veces el PDF y no hizo zoom. Doble toque: 200 % sobre el punto, y otra vez a 100 %. Las mejoras del visor del 17/11 no le llegaban porque no se había publicado la OTA; salió el 18/11.
- **20/11:** un video de ~50 MB se subía sin avisar nada —ni barra ni error—. La web no tenía ningún techo de tiempo en su `XMLHttpRequest`: una subida colgada se quedaba esperando para siempre. El techo de la app y del salto server→lila, 120 s, también se quedaba corto para un archivo grande en una red lenta. Ahora los tres comparten `UPLOAD_TIMEOUT_MS` (`shared/src/media.ts`, 300 s): una subida colgada avisa «La subida tardó demasiado» y se puede reintentar.
- **27/11:** el audio de un bot salía en 0:00 con la onda plana; José pidió 3×. Duración y onda por la API de bots,
  duración leída del archivo en la web, 3× en la web.
- **25/11:** José: «el visor en la web no se abre como lo hace WhatsApp». La foto y el video ya ocupaban la pantalla; el PDF abría en un modal chico. Ahora el PDF del chat (`PdfViewer`) y el de Portal (`PortalPdf`) usan `media/FullscreenFileViewer.tsx`: fondo negro a pantalla completa, nombre y fecha arriba, «Abrir en otra pestaña», «Descargar» y cerrar (o Escape), y el documento con todo el alto. Test: `PortalFileViewer.test.tsx`. En el E2E se veía la app detrás del fondo (`bg-black/95`): el visor del PDF y el de fotos pasan a negro sólido, y el PDF ocupa todo el ancho, sin márgenes.
- **16/12:** el visor de PDF puede abrirse antes de conocer el archivo (`ChatPdf.awaited` en el APK): dice «Abriendo el PDF…», no descarga
  ni ofrece abrirlo con otra app, y cuando llega la dirección lo muestra sin cerrarse. Lo usa «Ver PDF» de una tarjeta (`bots-api-y-tarjetas.md`).

- **25/12:** José no podía abrir un docx: sin Word ni Docs en el teléfono, «Abrir» no hacía nada. Ahora Word y Excel
  se ven dentro de Obrix (APK y web) como el PDF que hace el server; «Abrir con otra app» y «Compartir» siguen.
  «Abrir» reusa la copia del teléfono y muestra el avance. Y bajo cada Word o Excel sale «Convertir a PDF».
- **29/12:** José: «No puedo descargar como PDF luego de convertir a PDF». El visor entregaba el original. Ahora
  descargar, compartir y abrir con otra app entregan el PDF, y el original queda como «Descargar original (.dwg)».

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `m-01-clip-ordenado` | Implementado | `app/src/chat/AttachSheet.tsx`, `web/src/chat/AttachMenu.tsx` |
| `f2-app-camara` | Implementado | `app/src/chat/camara/CamaraDelChat.tsx` |
| `cam-01-camara-vertical` | Implementado | `camara/StampOverlay.tsx`, `CameraChips.tsx`; web `WebCamera.tsx` |
| `cam-02-camara-horizontal` | Implementado en el APK | `camara/Camera.tsx`; web no lo cita |
| `cam-03-revision` | Implementado | `camara/FormCamera.tsx`, `Camera.tsx`; web `WebCamera.tsx` |
| `cam-04-video-listo` | Implementado | `camara/ModeSwitch.tsx`, `CamaraDelChat.tsx` |
| `cam-05-video-grabando` | Implementado | `camara/useVideoRecording.ts`, `shared/src/videoClock.ts`, `camara/videoTake.ts` |
| `cam-06-video-revision` | Implementado | `camara/VideoPreview.tsx` |
| `visor-archivos` | Implementado | `VisorDeImagen.tsx`, `pdf/PdfViewerScreen.tsx` |
| `busqueda-archivos` | Implementado | `app/src/media/MediaScreen.tsx`, `web/src/media/MediaDialog.tsx` |

El sello va abajo a la izquierda aunque `cam-01` y `cam-03` lo dejen a media altura (nota del INVENTARIO).

## 6. Pendientes y deuda conocida

- **Subida reanudable sin E2E real (30/11).** Verificado con tests (shared, server con `@tus/server` real, web). Falta mandar un video
  de más de 100 MB desde el APK y la web contra producción, cortar la red a la mitad y ver que sigue. Requiere deploy del server
  (`npm ci` instala `@tus/*`) y la OTA del APK.
- **Disco de los trozos:** sin `CHAT_UPLOAD_TMP`, esperan en el disco de arranque de la mini hasta 24 h. Si se llena, apuntarlo al USB.
- **Nota de voz sin tope propio:** antes tenía 25 MB como defensa ante una grabación olvidada en el bolsillo; ahora rige 1 GB.

- **Web sin giro antes de enviar.** Recorta y dibuja desde el 17/12 (`media/photoEdit/`), pero no gira.
- **PDF en la web sin zoom propio:** depende del visor del navegador. Verificado en código (`PdfViewer.tsx`).
- **Backlog 67 / F12.3 dice que la media de chats secretos viaja en claro.** El código ya la cifra desde el 29/10 (`sealedUpload.ts`, `secretMedia.ts`). El backlog quedó sin tachar. Verificado en código.
- **Relleno de miniaturas de PDF viejos:** corrido el 18/11 por lila-2 (release `20261118-000140-18cc63cc`): 48 sin miniatura, 33 dibujadas, 15 no porque piden contraseña (pdf.js no los abre). Quedan solo con el nombre.
- **El script `pdf:miniaturas` no lee el `.env` en la mini** (cwd `server/`). Arreglarlo o dejar la ruta desde la raíz. Sin hacer.
- **Respuesta con foto en el hilo del APK tras el OTA:** sin verificar en pantalla. Según spec (13/11).
- **Sello con una tarjeta real y con datos lentos:** no verificado.
- **Mini reproductor flotante para YouTube:** no se hace; los términos de YouTube lo prohíben. Según spec (pendiente 6).

## 7. Pruebas

- **Shared:** `accionesDeMensaje` (`viewerForwardSteps`, 06/12), `media` (techo único), `resumableUpload`, `chatUpload`, `fileNames`, `pdfCard`, `photoSizing`, `photoViewer`, `albums`, `messageThumbs`, `timemarkStamp`,
  `photoStamp`, `videoClock`, `notaDeVoz`, `voiceNote`, `ondaDeVoz`, `nowPlaying`, `videoEmbed`, `fileViewer`,
  `mediaLibrary`, `mediasDelChat`, `mediaCrypto` (`shared/src/*.test.ts`).
- **Server:** `pdfThumbnail`, `pdfThumbnailBackfill`, `chatMediaStamp`, `videoStamp`, `photoShrink`, `localMedia`,
  `mediaTarget`, `fileView`, `mediaLibrary`, `disco`, `stampedForward`, `mediaTus` (crear con 90 MB, 600 MB y 1 GB; 413 con un byte
  más; dueño de la subida; `complete` por stream, repetido y vencido) (`server/src/*.test.ts`).
- **APK:** `archivoDescargado`, `clipboardImage`, `zoomFromBubble`, `photoOrigin`, `visor`, `attachSelection`,
  `envioDeFotos`, `colaDeArchivosMotor`, `progresoDeSubida`, `mensajeSubido`, `uploadedVideoSource`, `secretMedia`,
  `voicePlayer`, `useVoiceNoteQueue`, `recordingWakeLock`, `gestoDeVoz`, `opcionesDeGrabacion`, `notaDeVozMotor`,
  `voiceNoteName`, `releasePlayer`, `audioMode`, `camara/cameraRequests`, `camara/zoom`, `crop/cropMath`,
  `pdf/pdfLayout`, `pdf/pdfSource` (`app/src/chat/**`). Shared: `pdfZoom` (pasos, detalle y cuadros, 29/12).
- **Web, PDF (29/12):** `chat/pdf/pdfWebLayout.test.ts`, `chat/pdf/PdfZoom.web.test.tsx` (pdf.js simulado: «+» hasta 1600 %,
  doble clic, sin pdf.js el visor del navegador). E2E 29/12: Playwright a 1440 y 390 con el arnés (`E2E_DRIVE=1 E2E_WA_OLD=1`),
  «Planta típica.pdf» a 1600 %: detalle 1440×839 px nítido; APK: `app/.maestro/pdf-zoom-plan.yaml`.
- **Web:** `BurbujaDeMensaje.file`, `VisorDeFotos` (incluye «Reenviar», 06/12), `AlbumGridWeb`, `photoBubbleStyle`, `EnviarArchivos`, `stagedFiles`,
  `mediaUpload`, `shrinkPhoto`, `colaDeArchivos`, `progresoDeSubida`, `NotaDeVoz`, `voicePlayer`, `nivelDeAudio`,
  `useVoiceNoteQueue`, `NowPlayingBar`, `camera/shotStamp`, `camera/cameraControls`, `camera/cameraRequests`,
  `media/MiniVideoPlayer`, `media/miniPlayer`, `media/media`, `storage/StorageChoice`.
- **Maestro:**
  - `app/.maestro/chat-file.yaml`: «Descargar» del KML muestra «Guardado en Descargas» y queda en `/sdcard/Download/METRADOS 161126.kml` sin pasar por el navegador (arnés `scripts/e2e-dali.ts`).
  - `app/.maestro/chat-office.yaml` (25/12, verde en `lilarte-tablet` con `com.lilachat.app.e2e`): docx y xlsx en el chat
    con «Convertir a PDF», el Word en el visor («2 páginas», `btn-pdf-compartir`), «Abrir con otra app» con el docx
    original y el PDF del Excel publicado en el chat. Web (Playwright sin ventana contra el arnés): subir docx y xlsx,
    visor con «Preparando el documento…» (2,7 s) y los dos PDF en el chat en 2,8 s. «Abrir» en el emulador: 1,5 s la
    primera vez (bajada), 95 ms la segunda (copia).
  - `app/.maestro/converted-pdf-download.yaml` (29/12, verde en `lilarte-tablet` con `com.lilachat.app.e2e`, arnés
    con `E2E_DRIVE=1 E2E_WA_OLD=1`): «Planta típica.dwg» del canal de cliente, «Cortes.dxf» de la pestaña «WhatsApp» y
    «Plano del grupo.dwg» del canal del grupo, cada uno descargado como PDF; «Descargar original (.dwg)»; «Compartir»
    con el PDF y «Abrir con otra app» con el lector de PDF. En `/sdcard/Download` quedaron «Planta típica.pdf»,
    «Cortes.pdf» y «Plano del grupo.pdf» (los tres empiezan con `%PDF`) y «Planta típica.dwg» (`AC1015`). Web
    (Playwright sin ventana contra el arnés, `E2E_MEDIA_HOST=127.0.0.1`): los tres bajan como `<nombre>.pdf` con
    `%PDF`, y la píldora «Original» baja el DWG.
  - `app/.maestro/chat-pdf.yaml`: tarjeta con la página y «4 páginas · 3.3 KB · PDF», visor «1 / 4», doble toque a «200 %» y de vuelta a «100 %» (verde el 18/11). El pellizco se mandó aparte con `adb root` + `sendevent`.

- **Cámara con medida (José 18/12).** `CameraMeasure.given` abre la cámara de formularios sobre una foto de la galería ya en lectura (el termómetro de Despachos); sin `given`, lee la foto que se toma.
- **Grabación (22/12, «Video recording failed: Unknown error»).** Es el `ERROR_NO_VALID_DATA` de CameraX: detener antes de que lleguen los primeros cuadros (reproducido en el emulador: cambiar a Video, grabar y detener a los 0,8 s), y expo-camera lo dice «Unknown error». Ahora detener antes de 1,5 s espera hasta ahí (`stopWaitMs`); un segundo toque mientras arranca detiene en vez de iniciar otra (antes daba «A recording is already in progress» y dejaba una grabación huérfana); y un fallo se dice en palabras sobre el obturador por 5 s (`videoFailureOf`): «El video salió vacío…», «Obrix necesita el micrófono…» (sin alerta) o «No se pudo grabar el video…». E2E en el emulador con el bundle nuevo: los dos casos dan un video real.

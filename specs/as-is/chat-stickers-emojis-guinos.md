# As-is · Chat: stickers, emojis, guiños, zumbido y GIF

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`.

## 1. Qué es

Lo expresivo del chat. Un panel con cuatro pestañas (`shared/src/panelTab.ts`): Emojis, Stickers, GIF y Guiños.
Además, el zumbido de Messenger, los emojis propios del espacio y los atajos «:hug».
Tono adulto: nada chibi ni infantil (decisión de José, §74).

**Fecha de corte:** 07/12/2026.

## 2. Qué hace hoy

### APK (`app/src/chat/`)

**Panel**
- Panel en el lugar del teclado, sin rebote: `PanelDeEmojis.tsx`, `EmojiToggle.tsx`, `EmojiStickerPanel.tsx`.
- **Flota sobre el chat** (16/12, José, opción B; `ChatBottom.tsx`): 10 dp a los lados, 8 bajo la barra de escribir y 10 abajo
  (o el margen del sistema, si es mayor), radio 30, sombra y color `sheet` (#f3f3f5 en claro, #1c1c1f en oscuro). Alrededor se ve el
  fondo del chat. La zona conserva el alto del teclado: al pasar del teclado al panel la barra no se mueve. Las celdas miden
  con el ancho de la hoja (`MeasuredWidth`), no con el de la pantalla, en dp enteros.
- Con el teléfono de lado el panel baja para que la barra de escribir siga a la vista (`fitPanelTo`, tope = alto de la ventana
  menos 190, mínimo 180). Antes medía 340 y la tapaba. Al girar el teléfono el panel se cierra: el chat cambia de lugar.
- Con las animaciones de Android apagadas la conversación también sube con el panel (`ReduceMotion.Never` en `contentLift`, 16/12).
- **La grilla existe solo con el panel en pantalla** (16/12). Al entrar al chat se arma oculto el marco (pestañas y editores), no la
  grilla: esta se monta un cuadro después de abrir y se suelta cuando el panel terminó de bajar (`emojiPanel/panelBody.ts`,
  `usePanelBodyMounted`). Antes quedaba montada detrás del chat, con sus stickers animándose.
- Recuerda su última pestaña (21/10). Solo el botón emoji/teclado escucha al panel (plan 1, F4).
- Emojis: todas las categorías en una sola vista con barra que salta, «Recientes» primero (01/11): `emojiPanel.ts`, `emojiPanel/emojiLayout.ts`.
- «Recientes» quieto mientras el panel está abierto (30/11, José: tocar el mismo emoji varias veces mandaba otros). Antes cada toque lo pasaba al frente y la grilla se corría bajo el dedo. Los toques se guardan y se aplican al cerrar el panel del chat o al desmontarse (hoja de reacciones). Motor `shared/src/emojiRecents.ts` (`openRecents`, `pickRecent`, `closeRecents`).
- Atajos «:hug» con sugerencias en el chat (30/10) y en el hilo (17/11): `emojiShortcode/useEmojiShortcode.ts`, `EmojiSuggestions.tsx`.

**Stickers** (`stickers/`)
- Panel con Recientes · Favoritos · Mis stickers y «Crear»: `StickerPanel.tsx`, `useStickers.ts`, `stickersApi.ts` (diseño `s1-app-panel-stickers`).
- La grilla es una lista por filas (16/12, `stickers/stickerPanelRows.ts`): al abrir monta solo lo visible y, terminada la entrada, un
  panel de margen a cada lado. Antes dibujaba y animaba todos los stickers a la vez.
- Paquetes: «Lila» (24, WebP) y «En movimiento» (animado). El animado se reproduce como Lottie desde el 11/11 (0.1.182): `LottieStickerView.tsx`.
- Crear sticker desde una foto (diseño `s1-app-crear-sticker`): `CreateSticker.tsx`, `StickerCanvas.tsx`, `CutoutTools.tsx`, `useStickerCutout.ts`.
  - Recorte del sujeto con ML Kit en el teléfono; borrar y restaurar sobre el recorte (20/10).
  - Texto arrastrable, colores y borde; guarda en «Mis stickers» como WebP 512×512.
- Sticker recibido sin burbuja, con la hora debajo y reacciones: `StickerMessage.tsx`.
- Guardar el sticker de otro y marcarlo favorito. Responder con sticker (21/10).
- Dos stickers seguidos de la misma persona van en una fila (01/11).
- Sticker desde un enlace (06/12, diseños `sl-02`, `sl-04`, `sl-07`): un enlace de YouTube, Shorts, TikTok, Instagram, Facebook o X pegado en la barra de escribir ofrece «Hacer sticker» en la tira del enlace (`LinkPreviewWhileTyping.tsx`, `btn-hacer-sticker-enlace`; aparece aunque la tarjeta del enlace no haya llegado). En el reproductor de videos va al lado de «Descargar» (`VideoEmbedPlayer.tsx`, `btn-hacer-sticker-video`; la burbuja no suma botones).
  - `stickerLinkStore.ts` (un flujo a la vez, montado en `App.tsx` como `StickerLinkHost`): el progreso llega por el socket (`sticker-link:progress`); solo con el socket caído, un GET cada 3 s hasta 100 s. Motor puro `stickerLinkFlow.ts`.
  - «Preparando» (`LinkPreparingSheet.tsx`, sl-04): tarjeta del video, «Leer el enlace», «Traer una vista previa liviana» con %, «Preparar las miniaturas». Un error es UNA línea en la misma hoja. Atrás la esconde y el trabajo sigue: «Recortar» se abre solo al estar listo.
  - El arrastre de la tira es el mismo que el del editor de la galería: `trimPan.ts` (`trimPanHandlers`), usado por `VideoTrimStrip.tsx` y `LinkTrimTimeline.tsx`.
  - «Recortar» (`LinkTrimScreen.tsx`, `LinkTrimTimeline.tsx`, `useLinkPreview.ts`, motor `shared/src/stickerLinkLayout.ts`; sl-07): vista previa por streaming (expo-video, URL firmada) con reproducir, bucle y sonido; «Encuadre: Cuadrado» (el cuadro se arrastra a los lados) o «Completo» (`Segmentado` de la casa, tonal); barra del video entero (un toque mueve el tramo); 20 s de tira con un cuadro por segundo del server, dos asas y la línea de reproducción; INICIO y FIN con ±0,1 s; «4,5 s · máx. 6 s». Los tiempos son del video entero (un video largo trajo solo su minuto).
  - «Siguiente» pide el clip al server, lo baja a la caché y abre `CreateVideoSticker` con «Sonido original» y sin tira (`clipReady`, `openLinkClipInEditor` en `chatGifEditor.ts`). Guarda y envía por las rutas de siempre.
- Un solo mosaico «Crear» con «Foto, video o GIF» (26/11, diseño `sc-01a`): abre la galería con fotos y videos (`pickStickerSource.ts`); `stickerSource.ts › stickerSourceKind` decide el editor. Una foto va al recorte (`CreateSticker.tsx`, recibe la foto por `StickerPhotoContext`, ya no abre la galería); un video o un GIF, al editor con sonido. Ya no hay «Desde un video» ni «Desde un GIF».
- «Convertir en sticker animado» de un GIF del chat (barra del mensaje, toque en el GIF y visor) abre el mismo editor con ese GIF, para ponerle sonido (26/11): se baja a la cache (`chatGifEditor.ts`) y lo dibuja `GifStickerEditorHost.tsx`, montado en `App.tsx`. «Enviar» lo manda al chat del GIF. Un GIF de chat secreto no se convierte.
- Sticker con sonido desde un video o un GIF (26/11, diseños `ss-01`, `ss-02`, `ss-03`): `CreateVideoSticker.tsx` con tramo de hasta 6 s (`VideoTrimStrip.tsx`, `videoStickerTrim.ts`, vista en bucle `useClipPreview.ts`) y hoja de sonido `StickerSoundSheet.tsx` (original, grabar `VoiceClipRecorder.tsx`, elegir un audio del teléfono, sonidos de Lilachat, sin sonido; `videoStickerSound.ts`).
  - Un GIF se ve con expo-image (expo-video no lo reproduce), sin tira de tramo: va entero desde el inicio (`startMs=0`, `endMs=6000`; el server lo corta a su largo). Sin «Sonido original»; empieza en «Sin sonido».
  - Sin texto sobre el sticker: el «Aa Texto» del diseño no está.
  - Si las miniaturas del tramo fallan (expo-video no lee la cantidad de cuadros de algunos archivos), la tira queda lisa con un aviso en consola.
  - En el chat, hilo y canal llega silenciado con el parlante `stickerSound.tsx`; al tocarlo suena 3 veces (`stickerSoundController.ts`) y la animación sigue mientras suena.
  - El parlante no queda «sonando» sin sonido (07/12, José: «desde el 2.º o 3.º parece que se reproduce y no suena»). `stickerSoundStatus.ts` lee cada estado del reproductor: si el archivo no se puede reproducir (`error`) o algo más lo pausa (expo-audio pausa todo al perder el foco de audio o al ir a segundo plano), el parlante vuelve a «Escuchar», el reproductor se suelta. Solo el archivo que falla deja reporte (`stickerSound.load`, con el nombre del archivo). Una pausa ya no se reporta (15/12): una llamada, el audio de otra app o salir de Lilachat es uso normal y le llegaba a José como error rojo. Antes solo se oía `didJustFinish`: sin red quedaba en «Detener» para siempre (reproducido en emulador).
  - Soltar un sonido corto = `pause()` + `remove()` + `release()` (`disposeSoundPlayer.ts`, también en `winkSounds.ts`). `release()` solo dejaba cada reproductor en la lista nativa de expo-audio (uno por toque) y sin pausa el foco de audio quedaba tomado.
  - Abierto (07/12): la causa en el teléfono de José NO está confirmada. En el emulador, con red, A → B → C, repetir y cambiar a mitad sonaron siempre. Mirar `stickerSound.load` en el log del server la próxima vez: desde el 15/12 dice qué archivo falló. La hora del log es la de ENVÍO (el reporte puede esperar en el teléfono), no siempre la del fallo.

**GIF** (`gifs/`)
- Pestaña GIF con GIPHY: `GifPanel.tsx`, `GifGrid.tsx`, búsqueda a pantalla completa `GifSearchScreen.tsx`, `gifsApi.ts`, `gifOptions.ts`.
- La burbuja aparece al instante mientras el server guarda el GIF, y sin señal espera con su reloj: el GIF y el sticker van a la cola de envío (`shared/outbox.ts`, 18/12; `gifsInFlight` ya no existe).
- GIF animado en la burbuja; en la lista dice «GIF», no «Foto».
- Responder con un GIF a un mensaje citado (10/11). GIF nítidos con la versión de 200 px (10/11).
- Web (26/11): el GIF llena su burbuja como una foto, 300 px de ancho con 3 px de borde; sin texto lleva la hora encima (ver `chat-mensajes.md`).

**Guiños**
- Pestaña «Guiños» con tarjetas del personaje: `WinkPanel.tsx` (diseño `m-02`).
- Grupos (`shared/src/winks.ts › winkPanelGroups`): la temporada vigente primero, luego «Te ataco», «Personajes», «Obra y pistas» y «Emojis».
- Guiño a pantalla completa: `WinkOverlay.tsx`, `WinkCharacter.tsx`, `WinkSketch.tsx`, envoltura global `FunScreen.tsx`.
- En Android se reproduce con imágenes, ~46 cuadros por segundo (21/10): `winkImages.ts`, `winkTiles.ts`, `winkPlay.ts`, sonidos `winkSounds.ts`.
- Tarjeta del guiño en el chat con miniatura y «Devolver» para un ataque recibido: `nudge.tsx`.
- No se repite al volver a entrar; un guiño borrado no se reproduce: `funSeen.ts`, `funAvailable.ts`.
- Se elige y se borra como cualquier mensaje (01/11).
- En un grupo, solo si un admin los enciende: tarjeta «Diversión» `GroupFunCard.tsx` (diseño `m-05`).
- Responder con un guiño a un mensaje citado (10/11).

**Zumbido**
- Sacude toda la pantalla unos 2 s, suena y vibra; también vibra a quien lo manda y se puede repetir: `nudge.tsx`, `FunScreen.tsx`.
- Línea del chat con hora (diseño `m-04`).

**Emojis propios del espacio** (`reacciones/`)
- Sección «De <espacio>» en el panel de reacciones: `SpaceEmojiGrid.tsx` (diseño `c-06`).
- Agregar uno con imagen, nombre `:casco-ok:` y vista previa: `AddCustomEmojiSheet.tsx`, `app/src/spaces/customEmojis.tsx` (diseño `c-07`).
- Se dibujan en las reacciones: `ReactionGlyph.tsx`.

- Opciones de un sticker guardado (27/11, diseños `sa-01`, `sa-02`): mantener presionado abre `StickerOptionsSheet.tsx` (el sticker en grande, «Animado · sin sonido» o «con sonido · Risa», y «Agregar/Cambiar sonido», «Quitar sonido», «Exportar para WhatsApp», favoritos, «Quitar de Mis stickers»; `stickerOptionsOf`). El sonido usa la misma hoja `StickerSoundSheet.tsx` sin «Sonido original» (`SavedStickerSoundSheet.tsx`, decisiones en `savedStickerSound.ts`): «Guardar sonido» manda solo lo que cambió; atrás o el fondo solo cierran. Las hojas viven en `useSavedStickerSheets.tsx`.
- «Exportar para WhatsApp» (27/11, diseño `sa-05`): `StickerExportSheet.tsx` + `stickerExport.ts`. El video con su sonido se baja con la sesión y va a la galería (permiso de solo escritura) o a compartir; la imagen WebP/PNG, a compartir.
- Pestaña GIF (27/11, diseño `sa-04`): la pastilla «+ Sonido» (micrófono + texto) en cada GIF y mantener presionado («Enviar GIF» / «Hacer sticker con sonido») abren el editor con ese GIF sin mandarlo (`chatGifEditor.ts › openGiphyGifInEditor`, por `GET /api/gifs/:id/file`). También en «Buscar GIF», que se cierra al abrir el editor.
  - José 27/11: «aparece un iconito de sonido, pero en realidad no es sonido… cuando lo toco se agrega de frente». La nota musical sola se leía como «este GIF suena» y el botón vivía DENTRO del `Pressable` que envía. Ahora es hermano del mosaico (`GifGrid › SoundStickerPill`), dice «Abriendo…» con spinner mientras baja el GIF, y ese mosaico no envía mientras tanto. Un toque a la vez: `gifOptions.ts › createGiphySoundStickerOpener`.
- Escuchar antes de guardar (José 27/11: «el botón de play es recontra inestable… no tiene ningún feedback»): `soundPreview.ts` usa el mismo controlador que el chat (`createStickerSoundController` con `replay: () => false`: suena una vez) y `useClipPreviewPlaying(uri)` dice si ese archivo suena. «Tu voz» (`VoiceClipRecorder › ListenVoiceButton`), la voz de Valeria/Daniel, el audio del teléfono (`ListenChip`) y el botón de la fila de sonido del editor pasan a «Detener» (relleno con el acento) mientras suenan, y un toque lo para. «Tu voz está lista» muestra cuánto dura (`AudioClip.ms`). El reproductor de expo-audio está en `expoLoopPlayer.ts`.

### Web/PWA (`web/src/chat/`)

- Sticker desde un enlace (06/12): «Hacer sticker» en la tira del enlace que se escribe (`VistaPreviaAlEscribir.tsx`, `btn-hacer-sticker-enlace`) y en el reproductor (`VideoEmbedOverlay.tsx`, `btn-hacer-sticker-video`). Lo pide `stickers/stickerLinkAsk.ts` y lo atiende la conversación abierta (`ConversacionConAcciones.tsx`, carga diferida de `LinkStickerDialog.tsx`; un chat secreto no lo abre). Sin diseño de escritorio: la composición móvil de sl-04 y sl-07 en el `Overlay` de siempre.
  - «Preparando» pregunta por GET cada 1,5 s solo mientras corre (hasta 100 s); cerrar la ventana cancela el trabajo. Un error es una línea en la misma ventana.
  - «Recortar» (`LinkTrimPanel.tsx`): `<video>` con la URL firmada, reproducir, bucle y sonido; cuadrado arrastrable o completo; barra del video entero; la MISMA tira del editor (`VideoTrimStrip.tsx`, ahora con `offsetMs` para que los tiempos sean del video entero y `frameAt` para los cuadros del server) sobre 20 s que solo se mueven cuando el tramo sale de ellos; INICIO/FIN ±0,1 s; «4,5 s · máx. 6 s». «Siguiente» baja el clip como archivo y abre `CreateStickerFromVideo` con él (ahí la tira vuelve a aparecer sobre el clip ya corto: es el editor de siempre).
- Panel: `PanelDeEmojis.tsx`, `stickers/EmojiStickerPanel.tsx`; cierra con clic afuera o Escape; colores en oscuro (21/10). Es una hoja `sheet` de radio 30, suelta sobre la barra, fuera de la tarjeta `sobre-la-barra` (16/12), con 440 px de ancho como máximo en escritorio. **En un teléfono** va debajo de la barra, en el lugar del teclado, con su alto y a todo el ancho (ocho emojis por fila, como el APK), con ⌫ y «Volver al teclado»; mantener pulsado un sticker abre sus opciones en una hoja (16/12, `plataforma-fluidez-y-planes.md`).
- «Recientes» quieto mientras el panel está abierto (30/11), como en el APK. `emoji-picker-react` reordena su lista en `localStorage` (`epr_suggested`) en cada clic. `emojiPickerRecents.ts` la deja como estaba hasta cerrar y entonces guarda los toques en orden. Depende de la versión fijada 4.22.3.
- Atajos «:hug»: `emojiShortcode/useEmojiShortcode.ts`, `EmojiSuggestions.tsx`.
- Stickers: `stickers/StickerPanel.tsx`, `useStickers.ts`, `stickersApi.ts`, `StickerMessage.tsx`, `LottieSticker.tsx` + `lottiePlayer.ts` (diseño `s1-web-stickers`).
- Crear sticker: `stickers/CreateStickerWeb.tsx`, recorte `cutoutWeb.ts` (MediaPipe, Apache 2.0), máscara `mask.ts`, composición `composeWeb.ts`.
- Un solo «Crear» en el panel («Foto, video o GIF», diseño `sc-01a`, José 26/11): un selector de archivos; `stickerSourceOf` (`videoSticker.ts`) manda la foto al recorte (`CreateStickerWeb.tsx`, `initialPhoto`) y el video o GIF al modal con sonido.
- Sticker con sonido desde un video o GIF (26/11, diseños `ss-03`, `ss-04`): `stickers/CreateStickerFromVideo.tsx` (modal; un GIF se ve en `<img>`, va entero hasta 6 s y sin «Sonido original»), tramo de hasta 6 s `VideoTrimStrip.tsx`, sonido `StickerSoundPicker.tsx` (original, grabar `VoiceRecorder.tsx`, subir, sonidos de Lilachat, sin sonido); decisiones puras en `videoSticker.ts`. «Guardar en Mis stickers» y «Enviar».
  - En el chat llega silenciado con un botón de parlante (`StickerMessage.tsx`); al tocarlo suena 3 veces seguidas (`stickerSoundLoop.ts`), uno a la vez en la página.
- «Convertir en sticker animado» sobre un GIF del chat abre ese mismo modal con el GIF (`GifStickerDialog.tsx`, `fetchGifFile`), para ponerle sonido.
- Menú del mensaje: «Guardar en Mis stickers», «Agregar a favoritos», «Convertir en sticker animado» (`MenuDelMensaje.tsx`).
- GIF: `gifs/GifPanel.tsx`, `GifInBubble.tsx` (se mueve y se detiene), `gifsApi.ts`.
- Guiños: `WinkPanel.tsx`, `WinkOverlay.tsx`, `WinkCharacter.tsx`, `WinkSketch.tsx`, `sketchFrames.ts`, `winkSounds.ts`.
  El arte (`WinkCharacterArt.tsx`, `WinkSketchArt.tsx`, con `winkArt.ts`) llega en su propia pieza la primera vez que se
  dibuja un guiño: era 420 KB del script principal de la web (17/12, la PWA tardaba 4 s en arrancar). Para saber si un
  dibujo es un objeto basta `winkPropIds.ts`, generado junto con `winkArt.ts`.
  - Los botones del guiño en su componente; se borra desde su menú (01/11).
  - El guiño de otro chat ya no suena al cambiar de chat (21/10).
- Zumbido: mueve toda la ventana y suena (`nudge.tsx`).
- Ajuste del grupo: `info/GroupFunRow.tsx`. Lo visto: `funSeen.ts`.
- Emojis propios: `reacciones/SpaceEmojiSection.tsx`, `AddCustomEmojiDialog.tsx`, `ReactionGlyph.tsx`.

- Opciones de un sticker guardado (27/11, José: «quiero agregarle audio sin volver a buscar el GIF»; diseño `sa-03`): «⋯» al pasar el cursor (`StickerCellMenu.tsx`) con «Agregar/Cambiar sonido», «Quitar sonido», «Exportar para WhatsApp», favoritos y «Quitar de Mis stickers» (`stickerOptionsOf`, shared). El menú va en un portal con posición fija (`menuPlaceOf`): dentro del panel con scroll se cortaba en el borde (E2E 27/11). El sonido se elige en `StickerSoundDialog.tsx` (sin «Sonido original»; abre en su preset). Un sticker del paquete se guarda primero (`useStickers › setSound`).
- «Exportar para WhatsApp» (27/11, diseño `sa-05`): `StickerExportDialog.tsx` descarga el video con su sonido (MP4 del server) y la imagen WebP/PNG. WhatsApp no recibe sonido desde otras apps: el sonido se pone en su «Crear sticker» con ese video (beta 2.26.47, 25/11).
- Pestaña GIF (27/11, diseño `sa-04`): «Sticker con sonido» en cada GIF (al pasar el cursor; siempre en pantalla táctil) abre el editor con ese GIF sin mandarlo (`GET /api/gifs/:id/file`, `giphyGifFile`).

### Server (`server/src/`)

- Stickers (`stickersRoutes.ts`, en `/api`): `GET/POST /stickers`, `PATCH/DELETE /stickers/:id`, `POST /stickers/from-message`, `POST /stickers/from-pack`, `POST /chats/:chatId/stickers` (enviar).
- Sticker animado propio desde un GIF (`animatedStickerRoutes.ts`, `animatedSticker.ts`): `POST /stickers/animated`, `POST /stickers/from-gif`. WebP animado 512×512, hasta 6 s y 500 KB, con sharp.
- Sticker con sonido desde un video (26/11): `POST /stickers/from-video` (`videoStickerRoutes.ts`), multipart con `file` (video o GIF hasta 60 MB; `isStickerClipMime`), `audio` opcional, `startMs`, `endMs` y `sound` (`original`, `file`, `none`, `preset:<id>`).
  - `soundSticker.ts`: ffmpeg corta el tramo a GIF de 12,5 cuadros por segundo (80 ms, exacto en GIF: el dibujo va al ritmo del sonido) y sharp lo deja en WebP animado 512×512; el sonido sale aparte en AAC mono de 64 kbps. Uno a la vez en la mini.
  - Un sonido grabado o elegido se queda entero hasta 6 s; un GIF más corto se repite debajo mientras suena (José 27/11: «mi voz está cortada»; antes se cortaba al largo de una vuelta del GIF).
  - Un video sin pista de sonido queda como sticker sin sonido, sin error. Los sonidos de Lilachat no se suben: apuntan a `/sonidos/wink-*.mp3` de la web (`webOrigin.ts`).
  - `Sticker.audioUrl` y `Message.media.audioUrl` viajan al enviar y al guardar el sticker de otro.
- Modelo y vista: `stickerModel.ts`, `stickerView.ts`.
- GIF (`gifRoutes.ts`, en `/api/gifs`): `GET /` (disponible), `GET /search`, `POST /send`. La llave de GIPHY no sale del server; el GIF se guarda en nuestro disco.
- Guiños y zumbido (`zumbido.ts`): en 1:1 siempre; en grupo solo si un admin lo permitió; uno de cada tipo cada 10 s por persona y chat.
- Encender guiños y zumbidos en un grupo: `PATCH /api/chats/:chatId/fun` (`funRoutes.ts`).
- Emojis propios: `GET/POST /api/workspaces/:id/emojis`, `DELETE /api/workspaces/:id/emojis/:emojiId` (`workspaceRoutes.ts`, `customEmojiCatalog.ts`, `customEmojiModel.ts`).
- Mensajes: `kind` `sticker`, `zumbido` y `guino` (`Message.wink` con el id del catálogo).

- Sonido de un sticker guardado (27/11): `POST /stickers/:id/sound` (`stickerSoundRoutes.ts`), multipart `sound` (`file`, `none`, `preset:<id>`; `original` no aplica) y `audio`. Solo el dueño (404 si no). El audio se queda entero hasta 6 s (`cutStickerSound`; ya no lee el dibujo: cortarlo a una vuelta dejaba la voz a medias, José 27/11). Lo ya enviado conserva su sonido.
- Voces renombradas (José 01/01/2027, «si pasalos a Alex y Camila»): en agentes `valeria` la lee Camila y `daniel` la lee Alex (voces peruanas de Edge). Los ids no cambian; solo la etiqueta y el detalle de `STICKER_VOICES` («Camila · Peruana · mujer», «Alex · Peruano · hombre»). Los stickers ya guardados conservan su audio.
- Voz como sonido (27/11, José: «voces… las de latino español»; «solo admins, y deja solo Valeria y Daniel»): `shared/src/stickerVoice.ts` (`STICKER_VOICES`, `canUseStickerVoice`, `voiceTextOf` ≤ 120, `stickerVoiceFileName` → `sticker-voz-<voz>.m4a`). La etiqueta «Voz de Valeria» sale del campo `soundVoiceId` del sticker (`stickerModel`, `toClientSticker`, `LibrarySticker`): el servidor de medios renombra los archivos, así que el nombre no sirve (E2E 27/11 decía «Sonido propio»). Otro sonido lo borra. El sonido `voice:<voz>` llega con `voiceText` y `spaceId`; `server/src/stickerVoice.ts › spokenSoundOf` revisa la frase y que sea owner/admin activo del espacio ANTES de pedir el audio (403/400), y traduce lo de agentes a 503 «La voz no está disponible ahora», 429 tope del espacio. Sirve para un sticker guardado (`stickerSoundRoutes`), uno hecho de video (`videoStickerRoutes`) y «Escuchar» (`POST /stickers/voice/preview`). El audio sale de agentes, `POST /v1/voice/speech` (agentes 871d7c9; Voice Studio en la MacBook de José): `server/src/agentesVoice.ts › speakWithAgentes` firma como los eventos (`x-lilachat-installation/-timestamp/-signature`, HMAC con el `signingSecret` de una instalación viva, EN ESE ESPACIO, de cualquier app alojada en agentes (`agentesDoorFor`: el host del webhook de la app de desarrollador Lila; en producción Lila no tenía instalaciones y Dali, Portal e Inframaq sí, 27/11) en el host de esa app; espera 20 s. Un 503 se pide una vez más (José 27/11: el primer intento fallaba con Voice Studio frío y el segundo andaba); un 429, un 400 o un timeout no se repiten. La APK espera hasta 45 s el «Escuchar». Medido 27/11: 12 KB en 12,6 s con Voice Studio frío. Agentes corta a 6 s, cachea 90 días y pone tope de 5/min y 30/24 h por espacio. Web (diseño `sv-01`): «Voz» con la etiqueta «Solo admins» en «Sonido del sticker» (`SpokenVoiceOption.tsx`, la tarjeta común en `SoundOption.tsx`), frase con contador n/120, Valeria o Daniel y «Escuchar» (`previewStickerVoice`); aparece solo si `useStickerVoiceDoor` da puerta: `stickerVoiceSpaceOf` (shared) toma el espacio abierto si lo administro y, si no (Personal, un chat directo, un espacio donde soy miembro), el primero que administro (José 27/11: «aún no veo el generar voz»); quien no administra ninguno no la ve. Viaja como `SoundPick` `spoken` → `voice:<voz>` + `voiceText` + `spaceId` (`appendSoundParts`). APK: la misma opción en la hoja «Sonido del sticker» (`SpokenVoiceOption.tsx`; la tarjeta común pasó a `SoundOptionCard.tsx`), para un sticker guardado y uno hecho de video; `SoundChoice` `spoken` (`spokenVoice.ts`: campos `voiceText`/`spaceId`, resumen «Voz de Daniel»). «Escuchar» guarda el audio en la caché (`audioBase64Of` + `btoa`, uno solo a la vez) y lo toca con `previewClip`; la puerta (`useStickerVoiceDoor`) cuelga de `useStickers`.
- Exportar (27/11): `GET /stickers/:id/export.mp4` (`stickerExportRoutes.ts`, `stickerVideo.ts`): sharp saca cada cuadro sobre blanco y ffmpeg arma el MP4 con su sonido (libx264, si no h264_videotoolbox, si no mpeg4). Solo si se mueve o suena (`stickerExportOf`). Si el sticker tiene sonido y no se puede leer, responde 503: nunca un video mudo (E2E 27/11). Un sticker animado con sonido repite su dibujo (`-stream_loop -1`) y el video dura lo más largo entre una vuelta y el sonido (ffprobe), hasta 6 s: antes se cortaba a una vuelta y la voz quedaba a medias. Verificado en producción: H.264 + AAC, 512 × 512.
- `GET /api/gifs/:gifId/file` (`gifRoutes.ts`): el GIF de 200 px de GIPHY para el editor, sin mandarlo.
- Sticker desde un enlace (06/12, `specs/STICKER-DESDE-ENLACE.spec.md`), `stickerLinkRoutes.ts` en `/api`:
  - `POST /sticker-links` `{ url }` → 202 `{ job }`. La lista cerrada de `stickerLinkSourceOf` corre ANTES de yt-dlp (400 «Esta red no está soportada»: SSRF). Sin yt-dlp, 503 «El servidor todavía no puede bajar videos» y una línea en el log.
  - El progreso va a la sala `user:<id>` (`sticker-link:progress`, `{ job }`) y `GET /sticker-links/:jobId` lo repite. `DELETE` cancela. El trabajo de otra persona da 404.
  - `stickerLinkJobs.ts`: una descarga a la vez y 3 en cola (más → 503 «Hay muchos pedidos»); un trabajo por persona (el mismo enlace devuelve el mismo); 30 descargas reales por hora y 100 por día (429; `stickerLinkQuota.ts`). Un video que sale del caché, uno que falla o uno cancelado no cuenta (José 09/12: el límite se acababa probando). Tope de 90 s por trabajo. La vista previa se cachea 30 min por `extractor-id` + tramo y se comparte; el caché queda bajo 2 GB, sale lo más viejo. En memoria: un reinicio vacía la carpeta (`$TMPDIR/lilachat-sticker-links`).
  - `stickerLinkWork.ts`: sondeo `--dump-single-json`, plan (`linkFetchPlanOf`: hasta 10 min entero; de 10 min a 3 h, 1 min desde el `t=`; en vivo o más de 3 h, rechazo), vista previa 360p video+audio unidos en MP4 (en la mini no hay formato 18), ffprobe, y un cuadro por segundo para la tira. Una falla borra su carpeta.
  - `stickerLinkFetch.ts`: argumentos de yt-dlp y ffmpeg en arreglo (`spawn` sin shell, `--use-extractors` de las cinco redes, el enlace después de `--`), `classifyYtDlpError` (privado, sesión, «no eres un bot»/403 → bloqueado, país, en vivo, red, sin video, pesado). Cada falla registra la versión de yt-dlp.
  - Archivos firmados 30 min (`?t=`, HMAC aparte del de bots): `preview.mp4` (Range 200/206), `frames/<n>.jpg`, `clips/<id>.mp4`. Firma falsa 404, vencida o sin vista previa 410.
  - `POST /sticker-links/:jobId/clip` `{ startMs, endMs, frame: square|full, cropX }` → 201 `{ url, durationMs }`. ffmpeg corta exacto (re-codifica), «Cuadrado» recorta antes de escalar a 512. Uno a la vez, 20 s, 30 por 10 min por persona. El clip sube después por `POST /stickers/from-video` sin cambios.
  - Binarios: `YTDLP_BIN` o `yt-dlp` del PATH; `FFMPEG_BIN`/`FFPROBE_BIN` igual.

### Shared (`shared/src/`)

- Panel: `panelTab.ts`. Atajos: `emojiShortcode.ts` + `emojiNamesData.ts` (carga diferida).
- Stickers: `stickers.ts` (paquete «Lila» y «En movimiento»), `stickerEditor.ts`, `stickerMask.ts`, `stickerRows.ts`, `animatedStickers.ts`.
- Stickers con sonido: `soundStickers.ts` (`isStickerClipMime`: video o GIF; `clipHasOwnSound`: solo el video trae sonido; tramo `clipWindowOf` de 0,5 a 6 s, `parseStickerSound`, 8 sonidos de Lilachat `STICKER_SOUND_PRESETS`, 3 reproducciones `STICKER_SOUND_PLAYS`).
- Lottie: `lottie/` (`svgToLottie`, `rigToLottie`: una parte del guiño en SVG pasa a formas Lottie, revisado píxel a píxel).
- Guiños: `winks.ts` (catálogo `WINKS`, `winkPanelGroups`, `canReturnWink`, `shouldPlayFun`, `NUDGE_SHAKE`), `winkArt.ts`, `winkDances.ts`, `winkTimeline.ts`, `winkSeasons.ts`, `winkSketches*.ts` (Halloween, Navidad, Año Nuevo, San Valentín, Día de la Madre, Fiestas Patrias, rockero, ataque), `winkEmojis.ts`.
- Lo ya reproducido: `funLedger.ts`. Zumbido: `nudge.ts`.
- GIF: `gifs.ts` (host permitido, tope 4 MB, sugerencias «Gracias», «Listo», «Jajaja»…).
- Emojis propios: `customEmojis.ts` (PNG, WebP o GIF hasta 256 KB; la reacción guarda `:nombre:`).
- Reacciones: `reacciones.ts`.

- `soundStickers.ts` (27/11): `stickerOptionsOf` (las opciones de un sticker guardado), `stickerExportOf`, `stickerSoundLabelOf`, `soundPresetIdOf`.
- `stickerLinks.ts` (06/12): `stickerLinkSourceOf` (cinco redes, X incluida, `t=`), `linkFetchPlanOf`, `nudgeTrim` (±0,1 s), `zoomWindowOf` (20 s), `formatClipTenths` («0:12,4»), `squareCropOf`, `stickerLinkClipOf`, `stickerLinkRefusalText`, `initialLinkTrim`, `clipLengthChip`, `stickerLinkFrameUrl`, tipos del trabajo. `videoEmbed.ts` sigue sin X: X no tiene reproductor embebido.

## 3. Diferencias APK vs web

| Función | APK | Web |
| --- | --- | --- |
| Recorte del sujeto del sticker | ML Kit en el teléfono | MediaPipe en el navegador |
| Guiño fluido | Imágenes pre-renderizadas (~46 fps) | SVG animado en la GPU |
| GIF a pantalla completa | `GifSearchScreen.tsx` | Panel |
| Zumbido | Sacude la pantalla y vibra | Mueve la ventana; sin vibración |
| Emoji propio en el texto | No: solo en reacciones | No: solo en reacciones |

Lo demás (paquetes, Mis stickers, favoritos, GIF, guiños, temporadas, zumbido, ajuste del grupo) existe en las dos.

## 4. Historia reciente

- **17/12** · Web en el teléfono: «Atrás» cierra el panel de emojis y el editor de stickers (`useDismiss`, `CreateStickerWeb`). Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».
  - Con algo escrito o tomado sin guardar, salir (Atrás, Escape, la × o tocar fuera) pregunta «¿Descartar lo que escribiste?» en el editor de stickers, con una foto elegida.

- **16/12 (panel flotante, José eligió la opción B):** medido en el emulador: chat 276 MB, panel con stickers abierto 344, cerrado 333 y
  274 a los 30 s. Igual que antes del cambio de forma.
- **16/12 (memoria del panel del APK, José):** abrir un chat cargaba el panel de stickers oculto y cerrarlo no lo soltaba. Medido en el
  emulador (Android 35, PSS, la biblioteca de José, pestaña Stickers, mismo chat), 0.1.195 → arreglo: chat abierto 515 → 298 MB;
  panel abierto 515 → 365; cerrado 515 → 358, y 300 a los 30 s; otro chat 346 → 320. Seis aperturas seguidas no acumulan. Al abrir,
  la primera fila sale a los ~180 ms (antes al instante, ya cargada; con las filas de abajo decodificando a la vez eran ~450).
  Bajar rápido por toda la grilla llega a 441 MB y baja al cerrar.
- **15/12 (One UI, lote 3):** el panel de stickers (`StickerPanel.tsx`), el sticker en el chat (`StickerMessage.tsx`), el de emojis (`PanelDeEmojis.tsx`) y el de guiños (`WinkPanel.tsx`) reparten sus celdas con el ancho medido de su columna (`useAvailableWidth`), no con el de la ventana: en tablet el chat va al lado de la lista.
- **15/12 (One UI, lote 2): panel Emoji · Stickers · GIF · Guiños, editor y hoja «Sonido del sticker» según el prototipo (`out_o9/v5`).**
  - **16/12:** la pestaña activa del panel va rellena de tinta (`bg-on-surface`, texto `background`), como los chips y el
    `.fc.on` del prototipo; antes usaba el color de la burbuja propia, entonces violeta.
  - **Panel** (`EmojiStickerPanel.tsx` del APK y de la web): hoja `background` de radio 30 con una agarradera de 36×4. Las pestañas son píldoras de 34 y la activa va rellena. «Borrar» está a la derecha, solo en el APK.
  - **Emoji:** buscador redondo de 44, etiquetas de 12 extrabold en mayúsculas, celdas de radio 12 y categorías abajo con la actual en primary (`PanelDeEmojis.tsx`).
  - **Stickers:** chips `.fc`, grilla de 4 con celdas de radio 18 sobre `surface`. La primera celda es «Crear · Foto, video o GIF», punteada (`StickerPanel.tsx`).
  - **GIF:** 2 columnas de 96 de alto y radio 16, con «+ Sonido» abajo a la derecha y «Powered by GIPHY» (`GifGrid.tsx`, `GifPanel.tsx`, `GifSearchScreen.tsx`).
  - **Guiños:** grilla de 4 (`WinkPanel.tsx`).
  - **Editor** (`CreateSticker.tsx`, `CutoutTools.tsx`, `StickerCanvas.tsx`, `CreateVideoSticker.tsx`, `CreateStickerWeb.tsx`):
    - Pantalla negra con la barra de los visores.
    - Lienzo con damero y contorno punteado, y la píldora «Quitando el fondo…» mientras recorta.
    - Herramientas con ícono y etiqueta de 11, más una fila de píldoras: Fondo automático, Borrar y Restaurar.
    - Abajo, «Para: <chat> · Sticker personal», «Guardar en Mis stickers» en blanco de 48 y enviar redondo de 48.
  - **Hoja de sonido** (`StickerSoundSheet.tsx`, `SoundOptionCard.tsx`, `SpokenVoiceOption.tsx`, `StickerSoundPicker.tsx`, `SoundOption.tsx`): título de 18 extrabold y una lista `.acts` con filas de 52. «Voz · SOLO ADMINS» va en su propia tarjeta, con los chips Camila y Alex.
  - **Movimiento:** las celdas suben 10 px, cada una 35 ms después de la anterior, solo las 10 primeras (`panelMotion.ts` con test en las dos plataformas, `panelEntering.ts` con Reanimated). El editor sube 40 px. Con movimiento reducido no se mueve nada.
  - **Diferencias:**
    - La web no tiene «Borrar» en el panel.
    - El selector de emojis de la web (`emoji-picker-react`) conserva las categorías arriba.
    - En la web, «Guardar en Mis stickers» es una casilla con forma de píldora y el audio dice «Elegir un audio».
    - El editor de video del APK no dice «Para: <chat>».
    - La hoja de sonido del APK conserva el radio de `ui/Sheet.tsx`.
- **14/12:** un sticker reenviado dice «Reenviado» arriba, como WhatsApp (`StickerMessage.tsx` del APK y la web). Se reenvía por referencia: mismo archivo, sin volver a subir. Ver `chat-mensajes.md`.
- **30/11:** José: tocar el mismo emoji varias veces seguidas no mandaba el mismo. La fila «Recientes» se reordenaba en cada toque, en el APK (`PanelDeEmojis.tsx › useRecents`) y en la web (`emoji-picker-react`). Ahora queda quieta mientras el panel está abierto.

- **19/10 (0.1.97):** panel de emojis y @menciones.
- **20/10 (0.1.111–0.1.113):** stickers como WhatsApp: recorte, editor, paquete «Lila», borrar y restaurar; stickers en el hilo.
- **21/10:** zumbido (§71). Guiños con personajes adultos y groove (0.1.117), con remate y 21 sonidos (0.1.118). José rechazó la primera versión chibi.
- **21/10 (0.1.120):** guiños fluidos en Android (de 14 a ~46 cuadros por segundo), miniatura del guiño, el zumbido vibra a quien lo manda. José: «el chanchito lo veo muy lento».
- **21/10:** paquete animado «En movimiento». El panel recuerda su pestaña. El zumbido viejo no vuelve a sonar.
- **22/10:** GIF con GIPHY por el server (0.1.138). Convertir un GIF en sticker animado propio. Guiños de Halloween y temporadas.
- **23/10:** guiños de Navidad, Año Nuevo, San Valentín, Día de la Madre, Fiestas Patrias y «Rockero furioso» (pendientes 73 y 77).
- **28/10:** emojis propios del espacio (pendiente 19). Zumbidos y guiños no se repiten al volver (pendiente 107).
- **30/10:** atajos «:hug» en web y app.
- **01/11:** «Te ataco», 12 guiños que le pegan a la pantalla del otro, y «Devolver». 70 emojis animados más. Emojis en una sola vista con scroll. Stickers de a dos.
- **02/11:** José: «aún se siente tosco». Sticker, guiño y zumbido responden al toque; el guiño entra un cuadro después de cerrar el panel (plan 1, F4).
- **02/11:** José rechazó los guiños «Telenovela»; eligió «Te ataco».
- **10/11:** responder con GIF o guiño; GIF nítidos.
- **11/11 (0.1.182):** el paquete animado se reproduce como Lottie, también en canales e hilos. URL versionada para los Lottie.
- **17/11:** «:hug» en el hilo.
- **26/11:** stickers animados con sonido desde un video, como los de WhatsApp del 25/11 (José aprobó `ss-01…ss-04`).
- **06/12:** sticker desde un enlace de YouTube, Shorts, TikTok, Instagram, Facebook o X (`sl-02`, `sl-04`, `sl-07`). El server baja una vista previa con yt-dlp (cambia §187).

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `s1-app-panel-stickers` | Implementado | `stickers/StickerPanel.tsx`, `EmojiStickerPanel.tsx`, `StickerMessage.tsx` |
| `s1-app-crear-sticker` | Implementado | `stickers/CreateSticker.tsx`, `StickerCanvas.tsx` |
| `s1-web-stickers` | Implementado | `web/src/chat/stickers/StickerPanel.tsx`, `CreateStickerWeb.tsx` |
| `s1-pack-lila` | Implementado | `shared/src/stickers.ts` (`lila-1`) |
| `m-02-guinos-panel` | Implementado | `WinkPanel.tsx` (app y web) |
| `m-03-guino-recibido` | Implementado (referencia) | `WinkOverlay.tsx` |
| `m-04-lineas-del-chat` | Implementado | `nudge.tsx` (app y web), `web/src/chat/nudge.test.tsx` |
| `m-05-ajustes-diversion` | Implementado, sin «Quién puede mandarlos» (sin backend) | `GroupFunCard.tsx`, `info/GroupFunRow.tsx` |
| `s-04-directo-guino-e-hilo` | Implementado (referencia de la tarjeta del guiño) | §79 del spec |
| `x-a…x-e`, `y-a`, `y-b`, `y-c` | Fuente del arte | `shared/src/winkArt.ts`, `WINK_PROPS` |
| `w-a…w-e` (chibi) | Rechazado | INVENTARIO: «NO vale» |
| Guiños «Telenovela» | Rechazado por José (02/11) | INVENTARIO |
| Guiños «Te ataco» | Implementado | `shared/src/winkSketchesAttack.ts` |
| `c-06-emojis-propios-panel` | Implementado | `reacciones/SpaceEmojiGrid.tsx`, `SpaceEmojiSection.tsx` |
| `c-07-agregar-emoji` | Implementado | `reacciones/AddCustomEmojiSheet.tsx`, `AddCustomEmojiDialog.tsx` |
| `ss-01-crear-sticker-video` | Implementado, sin «Aa Texto» | `app/src/chat/stickers/CreateVideoSticker.tsx` |
| `ss-02-sonido-del-sticker` | Implementado (la captura se corta abajo) | APK y web: selector de sonido |
| `ss-03-chat-sticker-sonido` | Implementado | `StickerMessage.tsx` (app y web) |
| `ss-04-web-sticker-sonido` | Implementado | `web/src/chat/stickers/CreateStickerFromVideo.tsx` |
| `sc-01a-crear-sticker-uno` | Implementado (APK), sin la nota con flecha | `app/src/chat/stickers/StickerPanel.tsx` (`btn-crear-sticker`) |
| `multimedia-emojis` | Implementado (referencia) | §48.2 del spec |
| `sl-02-compositor-enlace-pegado` | Implementado: «Hacer sticker» en la tira del enlace y en el reproductor, no en la burbuja (José 06/12) | `LinkPreviewWhileTyping.tsx`, `VideoEmbedPlayer.tsx` (APK); `VistaPreviaAlEscribir.tsx`, `VideoEmbedOverlay.tsx` (web) |
| `sl-04-preparando-video` | Implementado, error en línea | `stickers/LinkPreparingSheet.tsx` (APK), `web/.../LinkStickerDialog.tsx` |
| `sl-07-recortar-fragmento` | Implementado; el segmentado es el tonal de la casa (§48), no el sólido de Stitch | `stickers/LinkTrimScreen.tsx` (APK), `web/.../LinkTrimPanel.tsx` |

## 6. Pendientes y deuda conocida

- **Los emojis propios solo sirven para reaccionar,** no dentro del texto. Verificado en código (`customEmojiToken` solo lo usan `ReactionGlyph` y la grilla).
- **«:hug» no se prueba con Metro** (el `import()` diferido de la tabla de nombres no resuelve en el monorepo). Según spec (17/11).
- **«Quién puede mandarlos» en la tarjeta Diversión:** no existe; el ajuste es encendido o apagado para todo el grupo. Según INVENTARIO y verificado en código (`funRoutes.ts`).
- **GIF depende de `GIPHY_API_KEY`:** sin llave, `GET /api/gifs` dice que no está disponible. Verificado en código.
- **Sticker desde un enlace depende de yt-dlp en la mini** (y de `deno` para el desafío de YouTube). yt-dlp se desactualiza: hace falta `brew upgrade yt-dlp` periódico. Solo YouTube se probó de verdad (06/12, MacBook: 23 s, 0,9 MB, 6,7 s de punta a punta); TikTok, Instagram, Facebook y X, no.

## 7. Pruebas

- **Shared:** `soundStickers`, `stickerLinks`, `stickerLinkLayout`, `stickers`, `stickerEditor`, `stickerMask`, `stickerRows`, `animatedStickers`, `winks`, `winkArt`,
  `winkDances`, `winkTimeline`, `winkSeasons`, `winkSketches`, `winkSketchesAttack`, `funLedger`, `nudge`, `gifs`,
  `customEmojis`, `emojiShortcode`, `reacciones`, `lottie/svgToLottie`, `lottie/rigToLottie` (`shared/src/**/*.test.ts`).
- **Server:** `stickers` (incluye `from-video`), `soundSticker` (ffmpeg real), `animatedSticker`, `zumbido`, `stickerLinkFetch` (ffmpeg real: tira y clip cuadrado con sonido), `stickerLinkRoutes` (yt-dlp falso, sin red) (`server/src/*.test.ts`).
- **APK:** `stickers/stickerLinkFlow`, `stickers/stickerSource`, `stickers/chatGifEditor`, `stickers/videoStickerTrim`, `videoStickerSound`, `stickerSoundController`, `stickers/stickerSoundStatus`, `disposeSoundPlayer`, `emojiPanel`, `emojiPanel/emojiLayout`, `emojiPanel/panelBody`, `stickers/stickerPanelRows`, `winkPlay`, `funSeen`, `funAvailable`, `stickers/stickersApi`,
  `stickers/stickerRenderers`, `gifs/gifOptions`.
- **Web:** `stickers/LinkStickerDialog` (hoja, error en línea, ±0,1 s, vista previa firmada, «Siguiente»), `stickers/videoSticker`, `stickerSoundLoop`, `CreateStickerFromVideo`, `stickers/StickerPanel`, `StickerMessage`, `LottieSticker`, `lottieFiles`, `stickersApi`, `mask`,
  `gifs/GifPanel`, `nudge`, `funPlayback`, `funSeen`, `sketchFrames`, `reacciones/customEmojis`.
- **Maestro:** ninguno.

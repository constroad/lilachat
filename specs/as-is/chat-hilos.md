# As-is · Chat: hilos

## 1. Qué es

Un hilo es una conversación colgada de un mensaje (la raíz), como en Slack.
Cada respuesta es un mensaje más del chat, marcado con `hiloDe` (el `seq` de la raíz).
El chat principal la oculta, salvo que vaya con «También enviar al chat».
No hay hilos de hilos, de avisos, de lo borrado ni en chats secretos.

**Fecha de corte:** 06/12/2026.

## 2. Qué hace hoy

### APK (`app/src/chat/`)

- **Chip debajo de la raíz:** `ChipDeHilo.tsx` (diseño `e3-app-chip-hilo`).
  - Leído: contador gris y borde tenue.
  - Sin leer: borde y fondo de marca, pastilla «Nuevo»; el lector dice «Hay respuestas sin leer» (16/11).
  - Lo alimentan `useHilosEnElChat.ts`, `useResumenesDeHilos.ts` y la instantánea por chat `hilosVistos.ts › seenThreadsOf`.
- **Pantalla del hilo:** `HiloScreen.tsx` (diseño `e3-app-hilo`).
- **Carriles: dos hilos en una tarjeta (23/12).** La tarjeta del pedido del cliente trae un hilo de planta y uno de obra. Una fila con `lane` de una tarjeta de app (en el chat, en su detalle o en la raíz del hilo abierto) abre el hilo de ESA tarjeta en ese carril: `useHilosEnElChat › abrir(seq, { lane, title })`, que llega por `accionesDeTarjeta › openThread` / `openLane`. `HiloScreen` muestra la raíz (la tarjeta, no su resumen) y solo `repliesOfLane` (`threadLane.ts › threadViewOf`), con el título de la fila. Sin barra de escribir, adjuntos, pegar ni checklist: abajo, «Ver todo el hilo» lo reabre entero. Carril vacío: «Todavía no hay nada aquí.». El chip y abrir sin carril siguen como siempre.
  - Raíz arriba con su tarjeta, su foto o su archivo y el pie (`ThreadRootBody`, 13/11; desde el 25/12 en `ThreadRoots.tsx`).
  - **Grupo de WhatsApp del cliente (25/12).** En el canal de un cliente con grupo, para un admin del espacio: la barra de una respuesta con foto, video o documento suma «Enviar al grupo de WhatsApp» (`reaccion-enviar-al-grupo`), y la raíz, el botón `btn-enviar-al-grupo-raiz`. Abren la misma hoja del chat (`useChannelWhatsapp › sendToGroup`, que recibe el hilo abierto con `withThreadMessages` para encontrar sus fotos y su álbum). La marca «En el grupo · X» va bajo la foto de la raíz y de cada respuesta (`WhatsappMarkRow`); el contexto se pone DENTRO del `Modal` del hilo, porque un overlay solo conserva los contextos de `contextBridge.tsx`. Regla: `threadReply.ts › threadSendToGroup`. En una respuesta con foto (`ThreadMediaReply`) el toque largo sobre la foto abre la barra (antes la foto se lo quedaba y la barra nunca salía), y con marca la hora pasa a su propio renglón bajo ella (E2E del APK, 25/12).
  - Respuestas con la misma burbuja del chat; con «grupos como lista», filas planas (`FlatMessageRow.tsx`, diseño `s-02`). Desde el 25/11 un espacio también dibuja burbujas. **28/11**: la burbuja de una respuesta de bot dibuja su tarjeta (`BotCardView`, p. ej. el progreso) o su álbum (`BotFilesAlbum`) en vez del `body`, que es solo el resumen para la lista y los avisos (`threadBotContentOf` en `app/src/chat/threadReply.ts`). El cambio del 25/11 (3d0af72a) sacó los hilos de espacio de `FlatMessageRow`, que sí dibujaba la tarjeta, y en el APK se leían «4 fotos y 1 video» y «Avance del pedido». La web ya usaba `BurbujaDeMensaje` y quedó cubierta con un test. **25/12**: con tarjeta y `files` (la observación de campo de Portal) dibuja la tarjeta y debajo el álbum, también en la raíz (`ThreadRootBody`).
  - Respuesta con foto, nota de voz o archivo: `ThreadMediaReply.tsx`, `threadReply.ts › isThreadMediaReply` (13/11).
  - Visor de fotos que recorre la raíz y las respuestas: `useThreadPhotoViewer.tsx`, `threadReply.ts › threadPhotoMessages`.
  - Campo con @menciones, atajos «:hug» (17/11), editar lo propio y borrar mi respuesta («Eliminar para todos»).
  - «También enviar al chat».
  - **El campo (10/12):** desde el 16/12 es el mismo del chat, `writingBar/useWritingField.ts` (reglas en `shared/src/composerField.ts`), con la misma barra: «+», píldora y enviar. Lo que se escribe es del teléfono; la app lo remonta solo para escribir (borrador, editar, emoji, mención). El emoji y el ⌫ del panel actúan en el cursor, no al final.
  - **Foco y cursor del campo (10/12):** abrir o cambiar de hilo escribe el borrador SIN foco: si el campo había quedado enfocado detrás de «Atrás», el teclado se abría solo y lo escrito iba al compositor del chat. Tras una mención o «:hug» el cursor se ubica a los 0 y 150 ms y otra vez al recibir el foco (`placeOnFocus`), porque el campo que nace con foco lo manda al final.
  - **Al abrir (12/12):** la lista queda oculta hasta que el server contesta con las respuestas del hilo (`remoteLoaded` de `useHilosEnElChat`) y su alto deja de cambiar, con tope de 1,2 s (`threadReveal.ts`, misma regla `RevealWhenSettled` del chat). Sin red se muestra enseguida. Se muestra UNA vez, ya al final. Antes pintaba las respuestas del teléfono y saltaba al llegar las del server.
  - **La lista (10/12):** `threadListEnd.ts` y `useThreadListEnd.ts`. Abre al final y lo sigue hasta que la persona la mueve; vuelve a seguirlo si regresa al final o envía algo. Baja un cuadro después de medir, como el chat: en el mismo evento el hilo largo abría arriba. Antes, cualquier cambio de alto bajaba al final.
  - **Adjuntar foto, video o archivo (06/12):** clip `btn-clip-hilo` y cámara `btn-camara-hilo` (solo con el campo vacío) en `useThreadAttachments.tsx`.
    - Reusa las piezas del chat: `AttachSheet` (galería, fotos recientes y «Documento»; sin evento ni encuesta), `ChatCamera`, `StagedStrip`, `EnviarFotos` y `useChatAttachments`.
    - Va por la misma cola persistida (`encolarArchivo`, subida reanudable incluida) con destino `threadUploadTarget` (`hiloDe` y, si se marcó, `enElChat`). La casilla se desmarca después de enviar, como con un texto.
    - Lo escrito pasa como pie de las fotos en espera. Abrir otro hilo descarta las fotos en espera.
    - Mientras sube, la foto se ve en el hilo (`pendingOfThread` + `filaDeArchivoEnCola` con `hiloDe`) y el chat la oculta (`useChatWindow` filtra con `visibleEnElChat`), salvo «También enviar al chat».
  - **Pegar la imagen copiada (06/12):** la misma pastilla del chat (`PasteImageChip` + `useClipboardImage`) sobre el campo del hilo. Sale con el teclado en el campo, el hilo abierto y sin editar (`threadCanPaste`). La imagen pegada espera con las otras fotos y se manda con lo escrito como pie.
  - **Respuesta rechazada para siempre (06/12):** debajo sale «No se envió · Toca para reintentar» (`FailedSendNotice.tsx`, la misma línea del chat). Tocarla abre la elección del chat, `useMensajeFallido`: «Borrar», «Cancelar» o «Reintentar», para un archivo o un texto. En el formato Slack la fila entera responde (`FlatMessageRow › onFailed`). Decide `threadReply.ts › failedReplyOf`.
  - Checklist dentro del hilo: `ChecklistEnElChat.tsx` + `agenda/CreateChecklistScreen.tsx` (botón `btn-checklist-hilo`).
  - Reacciones en el hilo: `reacciones/BarraDeReacciones.tsx`, `useReaccionesEnPantalla.tsx`.
  - Tarjetas de apps con sus botones también en el hilo (`TarjetaDelChat.tsx`, 05/11).
- **Abrir un hilo:**
  - Menú del mensaje «Responder en hilo» (`SeleccionDeMensaje.tsx`).
  - En el formato Slack, «Responder» abre el hilo (`shared/src/hilos.ts › replyOpensThread`, pendiente 110).
  - Tocar un aviso abre el espacio, el mensaje y el hilo (25/10).
  - Banda «Ana respondió en un hilo · Ver» sobre el chat: `ThreadRepliesBanner.tsx` (16/11), abre el hilo más reciente sin ver.
- **Cita de una respuesta enviada al chat:** «Respondió en el hilo de Wilson: …» (`CitaDeRespuesta.tsx compact`, 11/11).
- **Pestaña «Hilos» de Actividad:** `app/src/activity/ActivityScreen.tsx` (Menciones · Hilos · Reacciones). Desde el 16/12 (prototipo `hilos` y `menciones`, APK y web) las filas de cada día van en una tarjeta, la fila entera abre el mensaje o el hilo, y un hilo dice «3 respuestas · 7:58».

### Web/PWA (`web/src/chat/`)

- En un teléfono (16/12): abrir un hilo no levanta el teclado, enviar no lo cierra y el panel de emojis va en el lugar del teclado, como en el chat (detalle en `plataforma-fluidez-y-planes.md` › Plan 3).
- **Carriles: dos hilos en una tarjeta (23/12).** Igual que en el APK: una fila con `lane` (en la tarjeta, su detalle o la raíz del panel) abre ese carril del hilo de la tarjeta (`CardLaneContext` → `onAbrirHilo(seq, { lane, title })` → `useHilosWeb › carril`). `PanelDeHilo` muestra la raíz como tarjeta, solo las respuestas del carril (`hilos/threadLane.ts › threadViewOf`) con el título de la fila, y en vez de la barra «Ver todo el hilo». Carril vacío: «Todavía no hay nada aquí.».
- Panel del hilo como tercera columna a la derecha: `hilos/PanelDeHilo.tsx` (diseño `e3-web-hilo`). Desde el 16/12 su barra es la del chat (`writingBar/`): «+» para adjuntar, emoji y cámara dentro de la píldora, campo que crece y el panel de emojis como hoja propia, que sigue abierto al elegir uno.
- En el panel no se eligen varios mensajes (14/12): el panel quita `selection` del contexto, así «Seleccionar» no sale y las respuestas nunca muestran casilla. Reenviar una respuesta sigue siendo de a una desde su menú.
  - En el teléfono, un modal abre encima del hilo (12/11).
  - Envuelto en `ErrorBoundary`: si falla, «No se pudo mostrar el hilo.» y el chat sigue (pendiente 4).
- Chip con nuevas: `hilos/ChipDeHilo.tsx`. Datos: `hilos/useHilosWeb.ts`.
- Botón de hilo al pasar el mouse: `BotonDeHilo.tsx`.
- Cita de respuesta en el chat: `ThreadQuote` dentro de `BurbujaDeMensaje.tsx`.
- En el panel: clip para adjuntar (`btn-adjuntar-hilo`) y pegar imagen con el texto escrito como pie (10/11 y 11/11).
- En el panel, el emoji va donde está el cursor o sobre lo seleccionado (10/12, `insertEmoji`).
- En el panel: menciones, «:hug» (17/11), emojis y stickers, checklist (`agenda/CreateChecklistOverlay.tsx`).
- Marca de lectura en estado; aplica `visto` de `GET /hilos` y hace `POST /visto` con el hilo abierto (16/11).
- Pestaña «Hilos» de Actividad: `web/src/activity/ActivityDialog.tsx`.

### Server (`server/src/`)

- Reglas y resumen: `hilos.ts`.
  - La raíz guarda `hilo`: respuestas, `ultimaEn`, `ultimaSeq` y los 3 últimos autores.
  - `interesadosEnElHilo`: la raíz y quienes respondieron reciben el aviso.
- Envío: `socket.ts › msg.send` acepta `hiloDe` y `enElChat`; emite `msg.hilo` a los miembros.
- Borrar una respuesta descuenta el resumen (`msg.delete` emite `msg.hilo`).
- Fotos, GIF y guiños en un hilo: las rutas de medios y de GIF leen `MessageTarget` (10/11).
- Rutas (`hilosRoutes.ts`, en `/api/chats`):
  - `GET /:chatId/hilos`: resúmenes por raíz, con `visto`.
  - `GET /:chatId/hilos/:raiz`: el hilo entero; abrirlo mueve la marca de lectura. Los clientes no confían en la forma: un 200 sin la lista es un hilo vacío (APK `remoteThreadOf`, web `useHilosWeb`; también `hilos` de la lista de resúmenes), porque en lilachat 0.1.190 eso tumbó la pantalla del chat con «Cannot convert undefined value to object» (27/11).
  - `POST /:chatId/hilos/:raiz/visto`: marca lo visto en vivo.
- Marca de lectura por hilo: `threadReads.ts`, en `Receipt.threadSeq` (raíz → seq), sin colección ni índice nuevo.
  - Hilos con respuestas antes de `THREAD_READ_SINCE` (16/11 12:00 UTC) siguen con la marca del chat.
- Bots: una app responde en un hilo con `thread_of`; un `thread_of` ajeno al canal da 400 `invalid_thread` (07/11).

### Shared (`shared/src/`)

- `hilos.ts`:
  - `visibleEnElChat`, `canOpenThread`, `replyOpensThread`.
  - `textoDelChipDeHilo`, `hayRespuestasNuevas`, `respuestasDelHilo`, `aplicarResumenDeHilo`.
  - `threadQuoteLine` (tope `THREAD_QUOTE_MAX` = 80).
  - `threadsWithNewReplies` y `newRepliesLine` (la banda).
- `messageTarget.ts`: el destino de un envío (`replyToSeq`, `hiloDe`, `enElChat`).
- `flatLayout.ts`: filas planas del modo Slack. `activity.ts`: pestaña «Hilos».

## 3. Diferencias APK vs web

| Función | APK | Web |
| --- | --- | --- |
| Adjuntar foto, video o archivo en el hilo | Sí desde el 06/12: clip, cámara, galería y pegar imagen (`useThreadAttachments.tsx`) | Sí (`btn-adjuntar-hilo` y pegar); sin botón de cámara propio (el selector del celular la ofrece) |
| Nota de voz dentro del hilo | No | No (el panel no tiene micrófono) |
| GIF o guiño dentro del hilo | No (`ThreadPicker` ofrece emojis y stickers) | No verificado (usa `EmojiStickerPanel`) |
| Ver una respuesta con foto, voz o archivo | Sí (`ThreadMediaReply.tsx`) | Sí (`BurbujaDeMensaje`) |
| Disposición | Pantalla completa | Tercera columna (modal encima en el teléfono) |
| Banda «respondió en un hilo» | Sí (`ThreadRepliesBanner.tsx`) | No: `threadsWithNewReplies` solo lo usa el APK |
| Stickers en el hilo | Sí (`ThreadPicker.tsx`) | Sí |
| Checklist en el hilo | Sí | Sí |
| Enviar al grupo de WhatsApp (25/12) | Barra de la respuesta y botón bajo la raíz | Menú de la respuesta y botón bajo la raíz |

## 4. Historia reciente

- **25/12** · José: «desde un hilo también podemos enviar al grupo de WhatsApp como lo hacemos desde el chat principal?». No se podía. Ahora la raíz y las respuestas con foto, video o documento lo ofrecen, con la misma regla (admin, cliente con grupo), la misma hoja y la misma ruta del server; la marca va bajo sus fotos. Web: `Conversation` pasa sus marcas al panel (`onWhatsappMarks`) y recibe el hilo abierto (`thread`). APK (OTA, solo JS) y web.

- **25/12** · José: «cuando toque una foto que salga en opciones el CTA de enviar a WhatsApp con mensaje para editar por foto». El visor de una foto del álbum de un bot trae «Enviar al grupo de WhatsApp»; en el APK también el toque largo sobre la miniatura. Detalle en `obra-canal-cliente-y-tutoriales.md`. APK (OTA, solo JS), web y server.
- **25/12** · José: en el teléfono, cada observación del hilo «Registro de observaciones» dibujaba un cuadrado NEGRO bajo la tarjeta. Causa: cada observación trae UNA foto o video y `albumGrid(1)` devuelve `[]` (un álbum de persona es de 2 o más), así que `BotFilesAlbum` pintaba solo su fondo negro. El E2E anterior pasó con 2 archivos. Ahora `botAlbumGrid` (shared) da una sola baldosa a pantalla completa para 1, y la grilla de siempre para 2 o más (APK y web).
- **25/12** · José: en el hilo del informe, la observación del ingeniero salía sin sus fotos ni videos. agentes manda la tarjeta y el álbum (`files`) en el mismo mensaje y el hilo dibujaba solo la tarjeta. Ahora va la tarjeta y debajo el álbum, que abre el visor (`botMessageParts` en `shared/src/bots.ts`). APK (OTA, solo JS) y web.

- **23/12** · Carriles: dos hilos en una tarjeta (José: la tarjeta del pedido del cliente lleva un hilo de planta, por unidad fotos, videos, vale, guía y cubicaje, y uno de obra, las 4 fotos de recepción). Un hilo sigue siendo uno: la respuesta de una app trae `thread_lane` (se guarda como `hiloCarril`) y una fila de la tarjeta con `lane` abre ese carril, solo lectura, con «Ver todo el hilo». APK (OTA, solo JS) y web. Archivos: `shared/src/threadLanes.ts`, `app/src/chat/threadLane.ts`, `web/src/chat/hilos/threadLane.ts`.

- **17/12** · Web en el teléfono: «Atrás» cierra el hilo y deja el chat abierto (`PanelDeHilo` usa `useBackCloses`). José: «ingreso a un hilo, doy atrás y … se sale y vuelve al home». Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».
  - Editando una respuesta, «Atrás» primero deja la edición.

- **15/12** · One UI, lote 2: debajo de una burbuja, el chip de hilo es un enlace en el acento (13 bold, ícono de hilo, cantidad de respuestas y hora de la última), con la píldora «Nuevo» si hay respuestas sin leer. En el formato plano conserva la caja con avatares. Archivos: `app/src/chat/ChipDeHilo.tsx` y `web/src/chat/hilos/ChipDeHilo.tsx`. Con esto el APK deja de igualar el chip al ancho de la burbuja (se borra `bubbleWidths.ts`).
- **12/12** · APK: abrir un hilo ya no muestra las respuestas del teléfono y salta cuando llegan las del server: espera oculto (tope 1,2 s) y aparece una vez, al final (`threadReveal.ts`).
- **10/12** · APK y web: José, al corregir el medio de una respuesta en un hilo fallaba, como en el chat el 30/11. Causa: el campo del hilo es propio y no recibió aquel arreglo. El emoji y el ⌫ del panel iban siempre al final. En el APK, la mención y «:hug» partían de un texto guardado aparte que no se actualizaba al abrir un borrador, editar o enviar, y el campo era controlado por una pantalla que se redibuja con cada tecla.
- **16/10:** deslizar para responder en el hilo nativo (FL2b).
- **20/10 (E3a, 0.1.104):** primera versión. Server con `hiloDe` y resumen. APK con chip, pantalla y «También enviar al chat». Web en panel.
- **20/10:** tarjetas que abren hilo y «Responder en hilo» bajo los emojis (0.1.107). Stickers y editar en el hilo (0.1.113).
- **20/10:** en un 1:1 el hilo nombra a la otra persona. Bug web: cerrar el hilo dejaba la página en blanco; mitigado con `ErrorBoundary`.
- **21/10 (0.1.120):** hilos más grandes (José: «aparecen pero son muy pequeños»). Checklist en hilos.
- **25/10:** tocar un aviso abre el hilo (B3, por OTA).
- **28/10:** pendiente 110: en el formato Slack, responder va al hilo. Borrar mi respuesta desde la app.
- **30/10:** una raíz que es recordatorio, encuesta, evento o checklist se ve como su tarjeta.
- **04/11:** «Ver hilo» salta a la última respuesta. La respuesta de una app se ve sin recargar.
- **05/11:** los botones de una tarjeta funcionan en un hilo.
- **10/11:** responder y escribir en un hilo con foto, GIF o guiño. José: «en un hilo no puedo pegar una imagen». Clip y pegar en la web.
- **11/11:** la cita nombra el original; un original borrado no se cita. Stickers animados (Lottie) también en hilos.
- **13/11:** la raíz muestra la foto y abre el visor. Las respuestas con foto, voz o archivo se dibujan como en el chat (APK).
- **16/11:** cada hilo tiene su marca de lectura. Banda «respondió en un hilo». El chip cambia de color al leer. José: «el punto morado no indica nada».
- **17/11:** «:hug» en el hilo (APK y web).
- **06/12** · APK: pegar una imagen copiada en el hilo, como en el chat. Causa: el campo de `HiloScreen.tsx` es un `TextInput` propio; la pastilla «Pegar la imagen copiada» solo la montaba `Composer.tsx` (`useClipboardImage` y `PasteImageChip`). El campo de texto de React Native no recibe imágenes del teclado. Llega por OTA.
- **06/12** · APK: una respuesta del hilo rechazada para siempre mostraba la marca y no ofrecía nada. Causa: `HiloScreen.tsx` no recibía el `useMensajeFallido` del chat, y su burbuja no tenía la línea «No se envió». Ahora sale la misma línea y la misma elección del chat («Borrar» o «Reintentar»). Llega por OTA.
- **06/12** · APK: José, «en un hilo no puedo adjuntar fotos, videos ni archivos». Causa: el campo de `HiloScreen.tsx` solo tenía emojis, texto y enviar; el clip y la cámara vivían en `Composer.tsx`, que el hilo no usa. Además, la fila pendiente de un archivo (`filaDeArchivoEnCola`) no llevaba `hiloDe`: se habría dibujado en el chat y no en el hilo. El server ya aceptaba `hiloDe` en las dos rutas de medios (`mediaPublish.ts › messageTargetOf`, también la de tus). Llega por OTA.
- **19/11** · Web: el chip «Hilos» ya no queda en 1 con todo leído. «Menciones y actividad» copia sus conteos al chip (`syncActivityChips`), y abrir un hilo o ver una respuesta pide la lista del espacio otra vez (`ACTIVITY_READ_EVENT`). La causa de fondo estaba en el server: el conteo del chip (`activityCounts`) no traía `seq` y no encontraba el cursor propio del hilo; ahora sí, y cuenta igual que el diálogo.

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `e3-app-chip-hilo` | Implementado | `app/src/chat/ChipDeHilo.tsx` |
| `e3-app-hilo` | Implementado | `app/src/chat/HiloScreen.tsx` (`pantalla-hilo`) |
| `e3-web-hilo` | Implementado | `web/src/chat/hilos/PanelDeHilo.tsx`, `hilos/ChipDeHilo.tsx` |
| `s-02-hilo-abierto` | Implementado en modo Slack | `HiloScreen.tsx`, `shared/src/flatLayout.ts` |
| `s-04-directo-guino-e-hilo` | Referencia del chip grande | §79 del spec (0.1.120) |
| Banda de respuestas | Sin diseño | Decisión propia (16/11) |

## 6. Pendientes y deuda conocida

- **Banda con una respuesta real de otra persona sin verificar.** En el emulador hay una cuenta. Según spec (16/11).
- **Teclado abierto en el hilo** (reporte de José): no se reprodujo; se pidió captura. Según spec (16/11).
- **Respuesta con foto en la APK después del OTA sin verificar en pantalla.** Según spec (as-is 13/11).
- **E2E de pegar y adjuntar en hilo en Test** quedó pendiente en el commit `0fb9c9b7`; la web lo probó en producción el 11/11. Según spec y commit.
- **Web sin la banda «respondió en un hilo».** Verificado en código.
- **Hilos viejos (antes del 16/11)** usan la marca del chat: abrir el chat los da por leídos. Verificado en código (`THREAD_READ_SINCE`).

## 7. Pruebas

- Shared: `shared/src/hilos.test.ts`, `messageTarget.test.ts`, `flatLayout.test.ts`.
- Server: `server/src/threadReads.test.ts`, `server/src/bots/botThreadReply.test.ts`.
- APK: `app/src/chat/hilosVistos.test.ts`, `threadReply.test.ts` (`threadUploadTarget`, `pendingOfThread`, `failedReplyOf`, `threadCanPaste`, 06/12), `filasDelChat.test.ts` (`filaDeArchivoEnCola` con `hiloDe`).
- Web: `web/src/chat/hilos/PanelDeHilo.test.tsx`, `hilos/ChipDeHilo.test.tsx`, `BotonDeHilo.test.tsx`, `ThreadQuote.test.tsx`, `activity/activity.test.tsx`.
- Maestro: ninguno.

# As-is · Chat: mensajes y pantalla del chat

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`. El logo de la cabecera de la lista (web `ChatList`, `PhoneListHeader`, `ChatRail`) se dibuja una vez por carga de página.

- **«Guardar en el Drive» (22/12):** en el canal del cliente, la barra de selección del APK trae la acción `drive` (carpeta con flecha, junto a responder) y el menú del mensaje y la barra de selección de la web traen «Guardar en el Drive», solo para fotos, videos y documentos y para quien ve el Drive del canal. La burbuja muestra debajo dónde quedó (`message.driveCopy`, evento `msg.driveCopy`, guardado también en el historial local). Detalle en `obra-drive.md` §2-bis.
- **«Agregar al informe» (23/12):** en el canal del cliente, la barra de selección del APK trae la acción `informe` (`ClipboardPlus`, tras responder e hilo) que late mientras todo lo elegido son fotos; la web la trae en la barra de selección y en el menú del mensaje. La burbuja muestra debajo a qué informe y tramo fue (`message.reportCopies`, evento `msg.reportCopy`, guardado también en el historial local) y un aviso con «Deshacer». Detalle en `obra-informes.md` §2, «Foto del chat al informe».
- **Marca y acción del grupo de WhatsApp (23/12, solo admins):** bajo una foto, un video, un documento o un álbum del canal del cliente sale «En el grupo · X» o «Sin enviar al grupo», según `marks` del GET de WhatsApp. En el APK la marca va junto a la del Drive y la hora pasa a su propia línea. La barra de selección del APK suma la acción `whatsapp` («Enviar al grupo de WhatsApp», después de Drive), solo cuando todo lo elegido son fotos, videos o documentos; en la web va en el menú del mensaje (`btn-enviar-al-grupo`), solo si queda algo sin enviar del mensaje o de su álbum. La web dibuja la marca con `WhatsappMarkChip`, después de la del Drive. En un hilo vale lo mismo (25/12): la foto de una respuesta (`ThreadMediaReply.tsx`) abre su barra con pulsación larga, y con marca la hora baja a su línea; ver `chat-hilos.md`.
- **Marcas de un bot (25/12):** píldora bajo la burbuja (`message.botMarks`, evento `msg.botMarks`) en chat, filas planas e hilo, APK y web. Detalle en `bots-api-y-tarjetas.md`.
- **Enviar al grupo de WhatsApp (23/12):** en el canal de un cliente con grupo, un admin envía una foto, un video, un PDF u otro documento desde el menú del mensaje: se abre una ventana con las miniaturas, un mensaje opcional, «Cancelar» y «Enviar N». Ya no hay banner automático sobre el composer (José 23/12). Los mensajes quedan marcados con `message.whatsappForward`. Detalle en `obra-canal-cliente-y-tutoriales.md` («WhatsApp del cliente»). Abre con el texto de los mensajes elegidos (26/12, `bots-api-y-tarjetas.md`).

## 1. Qué es

La conversación de Lilachat: escribir, leer y actuar sobre cada mensaje.
Cubre el compositor, las acciones del mensaje (responder, editar, borrar, reenviar,
fijar, destacar, info), los acuses, «escribiendo», los temporales, los programados,
la búsqueda y las tarjetas de enlace. Hilos, medios, agenda y stickers tienen su archivo.

**Fecha de corte:** 06/12/2026.

## 2. Qué hace hoy

### APK (`app/src/chat/`)

**Pantalla y lista**
- Pantalla del chat: `ChatScreen.tsx`, cabecera `EncabezadoDelChat.tsx`, menú ⋮ `ChatMenuSheet.tsx` (hoja con un ícono por opción, 16/12) + `chatHeaderMenu.ts`. `HeaderDropdown.tsx` queda para la flecha de llamar y el ⋮ de la lista. En la web del teléfono la lista no lleva ⋮ (17/12): se crea desde el lápiz y «No leídos» trae «Marcar todo como leído» (`ChatList.tsx`). Una foto, video, GIF o álbum llena su burbuja sin borde, como el APK: sin texto ni autor no lleva burbuja detrás (17/12). El campo del hilo dice «Responder…»: el texto largo se partía en dos líneas.
- **Información del chat** (16/12, prototipo `info`): foto de 92, nombre, «Canal de CONSTROAD · 12 miembros» (`shared/src/chatInfoLine.ts`) y una tarjeta con las acciones que el chat admite: Llamar, Video, Buscar (solo APK: la web aún no busca dentro del chat) y Silenciar, también en grupos y canales. Debajo, tarjetas, y Miembros · Media · Ajustes como control segmentado. Piezas: APK `DetailActions.tsx`, `ActionCard.tsx`, `ChatSettingsTab.tsx`, `useMuteSetting.ts`; web `chat/info/ChatInfoActions.tsx`, `ChatSettingsTab.tsx`. `DetailTabBar` del APK queda para la ficha de una app.
- Lista de mensajes: `ListaDeMensajes.tsx`, filas `MessageRow.tsx` / `FlatMessageRow.tsx` (modo Slack), celdas `messageCells.ts`, `useDibujarFila.tsx`.
- Ventana y paginación: `useChatWindow.ts`, `messageWindowRows.ts`, `paginacion.ts`, `storedRows.ts`.
- El chat frío nace pintado desde el disco (plan 1, F5a, 02/11).
- Al abrir, la lista espera oculta a estar medida y la muestra UNA vez, ya ubicada (`revealWhenSettled.ts`): cuenta 120 ms sin cambios de alto desde su primer armado (`onLoad`), con un tope de 700 ms desde ese armado y de 1,5 s si el armado no llega. Ya mostrada, nada la vuelve a ubicar (`shown`).
- Antes de mostrarse espera también lo que ya sabe que viene, con tope de 1,2 s (`openingHold.ts`): en un grupo, el detalle de miembros (nombres, fotos, la marca de la app sobre la tarjeta de un bot); y si el chat tenía no leídos que el teléfono aún no tiene (`lastSeq` de la lista mayor que el último guardado), esos mensajes; y, con no leídos, la página de saneo del server (`serverPageReady` de `useChat`) SOLO si a la página del teléfono le falta un `seq` entre los 20 leídos de encima del divisor y el último del chat (`gapBeforeDivider`, 14/12): si `prefetchUnread` ya los guardó se muestra al toque y la página concilia después; con un hueco espera, porque traería mensajes leídos que antes aparecían encima del divisor 0,4 s después (E2E 13/12). Pasado el tope se muestra igual y, si llegan después, va al divisor una sola vez. Sin red no espera nada (`useIsOffline`, `expo-network`): lo que falta no puede llegar.
- Los no leídos se traen ANTES de abrir (`prefetchUnread.ts`, plan puro en `prefetchPlan.ts`): la lista personal y la de un espacio piden por `sync.pull` lo que falta de hasta 12 chats con no leídos ya guardados en el teléfono (un pedido, 400 ms después del último cambio de la lista) y lo guardan en el disco y en la memoria. Al apoyar el dedo en una fila (`warmBeforeOpen`) se lee su primera página del disco y se pide su detalle de miembros (`warmChatDetail` en `useGrupo.ts`, un solo pedido por chat aunque lo pidan la fila y la pantalla). El detalle (`/detail`) se guarda en el teléfono, en la tabla `chat_detail` de la misma base cifrada de los mensajes (`chatDetailCopy.ts`, 14/12): `useGrupo` lo lee en el render de apertura, suelta `detailReady` con esa copia y la refresca del server por detrás una vez por sesión (o al llegar `chat.changed`). Se borra al cerrar sesión.
- Las bandas «Ponme al día» y «Respuestas nuevas en N hilos» flotan sobre el borde de arriba de la lista, con fondo opaco: al llegar tarde ya no empujan la conversación. «Ponme al día» (prototipo aprobado el 18/12, APK y web) es una línea: «N sin leer», «Ponme al día» y ×; al pedirlo, Lila lee con los tres puntos y los segundos reales, y el resumen se abre debajo («Solo tú lo ves», «Listo»). Al cerrarse, al tocar «Listo» o al leer hasta el final (solo si no se pidió), se pliega desde arriba en 180 ms y se va. Motor puro `shared/src/catchUp.ts`. La del chat secreto sigue en su lugar, porque lo reserva desde el principio.
- Historial local cifrado con SQLCipher (`mensajesGuardados.ts`, plan 1 F5b, 02/11).
- El video de un mensaje se guarda en el teléfono al verlo (`uploadedVideoSource.ts › useCaching`, 12/12); detalle en `chat-medios-y-archivos.md`.
- Divisor de no leídos y botón «bajar» con contador: `divisorNoLeidos.ts`, `useDivisorNoLeidos.tsx`, `finalDeLaConversacion.ts`.
  La flecha sale solo si queda algo debajo de la pantalla (`awayFromEnd`, 16/12), que no es lo mismo que «no seguir el
  final»: al abrir en un divisor que cabe en la última pantalla, la lista queda soltada y a la vez al final, y la flecha
  se quedaba tapando la hora del último mensaje. Se mira con cada scroll, con cada cambio de alto y al mostrarse la lista
  (250 ms después, nunca mientras se ubica); tocarla la quita al instante. Android avisa con los mismos eventos el envión del dedo
  y un scroll animado de la app: solo cuenta como dedo el que sigue a un arrastre (`startFling`/`endFling`); antes la
  flecha parpadeaba al tocarla y podía quedarse en un chat que bajaba solo al abrir. El autobajado de FlashList
  (`autoscrollToBottomThreshold`) se enciende recién al terminar de abrir: a medio armar, la lista creía estar al final y
  un chat con muchos no leídos acababa abajo en vez de en su divisor. Si el divisor cabe en la última pantalla, al terminar
  de abrir el chat sigue el final (`settle`). En la web la misma regla (`listFollow.ts › awayFromEnd`)
  corre también al ir a un mensaje fijado de la última pantalla, al cambiar el alto del contenido y el de la lista; con 16 px o
  menos por debajo (el margen de la lista) el último mensaje ya se ve entero y no hay flecha.
- Saltar a un mensaje (búsqueda, aviso, cita): `useIrAMensaje.ts`, `anchorAfterJump.ts`, `scrollSafely.ts`.
- Mensaje largo colapsado con «Leer más»: motor `shared/src/mensajeLargo.ts` (700 caracteres o 15 líneas).
- Burbujas en TODOS los chats desde el 25/11 (José, capturas de WhatsApp y Telegram): los canales y grupos de un espacio también. Las filas planas estilo Slack solo con «grupos como lista» (`drawsAsList`): `FlatMessageRow.tsx`, `ui/groupsAsList.ts`, `settings/GroupsAsListSetting.tsx`, motor `shared/src/flatLayout.ts`. En un espacio «Responder» sigue abriendo el hilo (`usesFlatLayout` decide el comportamiento, `drawsAsList` el dibujo). Las filas planas también llevan burbuja (José 25/11: «para toda la chat en general»): ajena `bg-burbuja-ajena`, la mía `bg-primary/15`; una tarjeta o un sticker van sin burbuja. Un sticker con sonido lleva su parlante en la burbuja, el hilo (`HiloScreen.tsx`) y la fila plana: silenciado hasta tocarlo, uno a la vez (`media.audioUrl` en `socketClient.ts`; ver `chat-stickers-emojis-guinos.md`). «Convertir en sticker animado» sobre un GIF (barra de reacciones, menú del GIF y visor) abre el editor de sticker con sonido con ese GIF.
- Sonidos del chat (stickers con sonido y guiños): el reproductor se pausa, se quita de la lista nativa y se libera (`disposeSoundPlayer.ts`, 07/12). El estado del parlante está en `chat-stickers-emojis-guinos.md`.
- Colores de burbuja (`shared/src/tokens.ts`): la propia es la tinta del prototipo, **negra en claro (`#141416`) y blanca en oscuro (`#f4f4f5`)** (José 16/12; antes violeta); la ajena, blanca en claro y `#161618` en oscuro. Lo que va dentro de la propia (cita, voz, archivo, enlace, contacto, ubicación) usa `on-burbuja-propia` y su opacidad, nunca blanco o negro fijo. El visto leído usa `check-leido-propio`. La web usa los mismos tokens (`bg-burbuja-propia`, `bg-burbuja-ajena`), con esquinas `rounded-2xl` y la punta recortada en la primera del bloque. Un prospecto de Dali lleva la etiqueta «WhatsApp» junto a su nombre en la burbuja.
- Tarjeta de documento como la de WhatsApp (25/11, segunda vuelta): una franja baja de la primera página pegada arriba (alto 0,42 del ancho, desde el encabezado), debajo un panel más oscuro (`bg-black/15`) con el nombre en peso normal en dos líneas y «5 páginas · 1.5 MB · PDF». Sin borde ni tarjeta dentro de la burbuja; sin icono cuando hay página. En el APK mide el 72 % de la pantalla, hasta 300 dp (`TarjetaDeArchivo.tsx`); en la web, hasta 300 px (`PdfCardWeb.tsx`).
- En la web la hora y los checks van DENTRO de cada burbuja, abajo a la derecha (antes iban debajo, en un renglón aparte por bloque); entre mensajes, 2 px dentro del bloque y 8 px entre bloques. El sticker, sin burbuja, la lleva debajo.
- Tamaño de letra del chat (`settings/ChatFontSetting.tsx`) y fondo (`FondoDelChat.tsx`).
- Fondo de la conversación: desde el 15/12 lo elige cada persona (José: los dibujitos de obra «rompen lo premium»).
  Por defecto «Degradado» (luz suave del acento desde la esquina de arriba). Catálogo, galería y sincronía APK/web en
  `plataforma-ajustes-tema-disposicion.md` §«Fondo del chat». Los dibujos del 26/11 (`shared/src/chatWallpaper.ts`,
  64 íconos de Lucide en un mosaico de 256 px) siguen como la opción «Dibujos de obra». La web lo pinta en el
  contenedor de `ListaDeMensajes` y la APK en `FondoDelChat.tsx`: los dos quietos al hacer scroll. La web suma un ⋮
  en la cabecera del chat (`chat/background/ChatHeaderMoreMenu.tsx`) con «Fondo del chat».
- Línea «Reenviado» (`ForwardedLabel.tsx`, 13/11).
- Línea de quién pidió la respuesta de una app (`sharedBy`, APK `MessageRow` y web `SharedLines`): «Ana usó /clima» para un comando, «Pedido por Ana» para una acción del «+» (`shortcut`, 18/12). Va arriba de la tarjeta, 12 px y apagada; un horario no la lleva. Detalle en `bots-api-y-tarjetas.md`.

**Compositor**
- **Formularios del ⚡ de un chat (16/12):** el `Composer` los abre con `AppForm`. Si es uno por pasos, girar el teléfono no pierde lo escrito (`bots-comandos-formularios-y-horarios.md`).
- **Una sola barra de escribir (José 16/12):** chat, canales, hilos y pie de las fotos usan las piezas de `app/src/chat/writingBar/`: `useWritingField.ts` (el campo: texto, cursor, borrador, vaciar, emoji, mención), `WritingField.tsx` y `WritingBar.tsx` (barra, píldora, «+», enviar). Un arreglo ahí vale para las cuatro. La web hace lo mismo con `web/src/chat/writingBar/` (`useWritingField.ts`, `WritingBar.tsx`, `EmojiPanel.tsx`). Cada pantalla solo aporta lo suyo: el chat, voz, ⚡ y comandos; el hilo, «También enviar al chat»; las fotos, HD y recorte.
- Barra: `Composer.tsx`, `ChatBottom.tsx`, `campoDeTexto.ts`, teclado sincronizado (`useScrollConTeclado.tsx`). Con el teclado o el panel abiertos la barra sube sobre la lista; detrás lleva el fondo del chat (`fondo-de-la-barra`), así una tarjeta de más arriba no se ve entre el «+», la píldora y enviar (José 18/12, #planta). El hilo hace lo mismo con su fondo. Otra parte de la app escribe en el campo, sin enviar, con `composerInsert.ts` (16/12: los chips de respuesta rápida de Dali).
- Borrador por chat: `borradores.ts` («Borrador: …» en la lista). Una sola lectura del disco compartida: antes, quien llegaba mientras otro leía recibía el mapa vacío.
- Cursor del campo (30/11, José: al editar en medio del texto se borraba lo que no tocó). El campo no es controlado. El texto y el cursor salen del mismo evento `onChange` (Android manda `selection` junto con el texto). Cada escritura de la app (borrador, editar, emoji, mención, vaciar) deja el cursor donde puso el texto, nunca el del texto anterior. Un borrador que llega del disco después de las primeras teclas no pisa lo escrito. Motor `shared/src/composerField.ts`. El atajo «:hug» ya no redibuja la barra en cada tecla o movimiento del cursor.
- Panel de emojis en el lugar del teclado: `PanelDeEmojis.tsx`, `EmojiToggle.tsx` (detalle en `chat-stickers-emojis-guinos.md`). Abrir un chat arma solo el marco del panel; su grilla existe mientras está en pantalla (16/12, `emojiPanel/panelBody.ts`).
- Atajos «:hug» con sugerencias: `emojiShortcode/useEmojiShortcode.ts`, `EmojiSuggestions.tsx`.
- @menciones con sugerencias: `useMenciones.ts`, `useMentionCandidates.ts`, `SugerenciasDeMencion.tsx`.
- `@todos` y `@aquí` en grupos (`shared/src/menciones.ts`).
- «X no está en el canal, ¿agregarlo?»: `useOutsideMentions.tsx` (25/10).
- Tarjeta del enlace mientras se escribe: `LinkPreviewWhileTyping.tsx` (`text`, `jwt`, `chatId`), `useVistaPrevia.ts`. La tira espera 600 ms sin tipear, muestra miniatura, título y descripción, y una X que la quita para ese enlace. Si el enlace es un video de YouTube/Shorts, TikTok, Instagram, Facebook o X (`stickerLinkSourceOf`) y hay un chat abierto, suma la pastilla «Hacer sticker» (`btn-hacer-sticker-enlace`, diseño `sl-02`) y la tira aparece aunque la tarjeta no haya llegado: en ese caso muestra el enlace en monoespaciado. La pastilla abre el flujo del sticker (`stickers/stickerLinkStore.ts`; detalle en `chat-stickers-emojis-guinos.md`). En la agenda (`CreateReminderScreen`, `CreateEventScreen`) se usa sin `chatId`: sin pastilla.
- Pegar una imagen copiada: `useClipboardImage.ts`, `PasteImageChip.tsx`.
- Un video pesado se achica en el teléfono antes de subir (17/12); mientras tanto su burbuja ya está, con el anillo y una × para cancelarlo. Detalle en `chat-medios-y-archivos.md`.
- Fotos, videos y archivos salen por la subida reanudable (30/11): trozos de 4 MB, hasta 1 GB por archivo, con progreso y retomando tras un corte (`mediaUpload.ts`, `resumableUploads.ts`; detalle en `chat-medios-y-archivos.md`).
- Word, Excel y planos DWG o DXF (29/12) se ven dentro de Obrix como PDF, con «Convertir a PDF» bajo la tarjeta; «Abrir» reusa la copia (25/12). Detalle en `chat-medios-y-archivos.md`.
- Cola de salida sin red: `outboxStore.ts` + motor `shared/src/outbox.ts`; reintento `useMensajeFallido.ts`. La línea «No se envió · Toca para reintentar» es `FailedSendNotice.tsx`, la misma en la fila del chat y en la respuesta de un hilo (06/12; ver `chat-hilos.md`). Lo que frenó un bloqueo se reintenta solo al conectar y con `chat.changed` (24/12; ver `plataforma-perfil-contactos-privacidad.md`).
- Sin señal (26/11, `plataforma-sin-senal.md`): la lista pinta la copia del disco aunque la red falle antes que el disco (antes quedaba «Sin conversaciones»); `TabsShell` también la usa; la vuelta de la red reconecta el socket en el acto (`networkReturn.ts`, `reconnectNow`) y el hidratador corre otra vez al reconectar, como mucho cada 10 min.
- El socket abre solo con un token vivo (03/12, `socketClient.ts` `openWithCurrentToken`, motor `gateHandshake` en `auth/sessionRenewal.ts`): con el JWT vencido pide la renovación y abre con el nuevo, en vez de un apretón de manos que el server rechaza con «unauthorized» (284 de ~1.000 errores en LilaStore). Si el token renovado también parece vencido, el reloj del teléfono está adelantado y decide el server. `ChatListScreen` mide `arranque-a-lista` con `measureOnceSinceBoot` (ver `plataforma-fluidez-y-planes.md`).
- Programar mensaje (mantener presionado «Enviar»): `ProgramarMensajeModal.tsx`, `useProgramados.ts`, `ProgramadosDelChat.tsx`, `programados.ts`.

**Acciones sobre un mensaje**
- Selección y barra de acciones: `SeleccionDeMensaje.tsx`, `useSeleccionDeMensajes.ts`, `useAccionesDeSeleccion.ts`.
- Pulsación larga sin saltos (14/12): la selección vive en un almacén fuera del estado de React (`selectionStore.ts`); cada celda (`MessageCellView` en `drawMessageCell.tsx`) lee con `useSyncExternalStore` solo si SUS mensajes están elegidos y si hay modo selección, así elegir un segundo mensaje redibuja dos filas y no todas. `soltar` devuelve siempre el mismo conjunto vacío. El gesto de deslizar para responder se arma una vez por fila y se apaga por dentro con un valor compartido (`DeslizarParaResponder.tsx`).
- La barra de emojis y sus opciones («Responder en hilo», «Convertir en sticker animado») ya no van dentro de la lista: flotan sobre la burbuja en una capa del `OverlayHost` (`MessageMenuOverlay.tsx`, `useMessageMenu.tsx`), arriba si cabe y si no abajo (`menuPlacement.ts`), con escala y fundido de 140 ms y la conversación oscurecida alrededor del mensaje (solo la lista, la cabecera con las acciones queda clara). La capa deja pasar los toques: tocar otro mensaje lo suma y cierra el menú; arrastrar la lista lo cierra y deja la selección; atrás suelta la selección. Cada burbuja, celda y la lista se registran para medirse (`messageAnchors.ts`). La burbuja se oscurece y se achica a 0,98 al tocarla (`bubblePress.ts`, hilo de UI, 80 ms de espera para que un scroll no la haga parpadear) y abrir el menú da un golpe háptico medio.
- Montaje liviano (14/12): el hilo, el visor, la hoja de adjuntar, «Enviar fotos», la cámara, programar y crear se montan la primera vez que se abren y quedan (`useFirstUse` en `chatMountHelpers.ts`). Los pedidos secundarios (destacados, ocultos, programados, fijados, enlaces, resúmenes de hilos, acciones de apps, puerta de visita) esperan 300 ms a que el chat termine de abrir (`chatOpening.ts`) para no competir con la página de saneo. La conversación aparece con un fundido de 120 ms (`ListaDeMensajes.tsx`).
- Qué acción aparece lo decide `shared/src/accionesDeMensaje.ts` (también en la web).
- Acciones: Responder, Responder en hilo, Copiar, Reenviar, Destacar, Fijar/Desfijar, Editar, Info, Eliminar.
- Abrir un hilo en el APK no confía en la forma de la respuesta del server: un 200 sin la lista es un hilo vacío (`remoteThreadOf`, `useHilosEnElChat`, `useResumenesDeHilos`); en lilachat 0.1.190 tumbaba la pantalla del chat (27/11). Detalle en `chat-hilos.md`.
- «Denunciar» (19/11, Google Play): un solo mensaje ajeno, vivo, que no sea aviso ni tarjeta de una app (`canReportMessage` de `shared/src/reports.ts`). Va último en la barra (`barraDeSeleccion.ts`, suele quedar en «⋮») y abre `app/src/reports/ReportSheet.tsx`. Detalle en `plataforma-perfil-contactos-privacidad.md`.
- Deslizar para responder: `DeslizarParaResponder.tsx`, `gestoDeRespuesta.ts`; cita `CitaDeRespuesta.tsx`.
- «Responder» abre el teclado con el cursor en la barra (21/10): `useRespuestaYEdicion.ts`.
- Editar: solo lo propio, solo texto, 15 minutos (`shared/src/editarMensaje.ts`, `editedMessage.ts`).
- Eliminar para todos: solo el autor; un admin borra la tarjeta de una app (13/11). Motor `shared/src/eliminarMensaje.ts`.
- Lo borrado se vacía de verdad: texto, sobre y archivo (`camposDeLapida`).
- La vista previa de la lista dice «Se eliminó este mensaje» (`TEXTO_ELIMINADO`, en cursiva) en vivo, al que borró y al otro. Lista personal: `ChatListScreen.tsx` con `aplicarBorradoALista`. Lista de un espacio y bandeja de Dali: `spaces/useSpaceChatsLive.ts` escucha `msg.deleted` desde el 03/12 y aplica `applyLiveChatEvent` (`shared/src/listaEnVivo.ts`).
- Eliminar para mí: se oculta en todos mis dispositivos (13/11): `ocultos.ts`, `hiddenRows.ts`. Lo que llega de la red sin una lista de números no suma nada (`mergeHidden`, 27/12: una respuesta sin `seqs` tumbaba el chat en 0.1.195).
- Reenviar: `reenviar/ForwardScreen.tsx` (frecuentes, recientes y elegidos), `frecuenciasDeEnvio.ts`. Sus dos campos (buscar y «Añadir un mensaje…») usan `defaultValue`, no `value` (José 18/12: con `value` el teclado devolvía texto viejo y corregir una palabra en medio lo desordenaba).
  También desde el visor de fotos y videos (06/12): ver `chat-medios-y-archivos.md`.
- Compartir hacia Lilachat desde otra app: `reenviar/IncomingShareHost.tsx`, `incomingShare.ts`.
  - 10/12 (José: «me abre el teclado pero ya no veo el input»): la barra «Añadir un mensaje…» de «Compartir en» y «Reenviar a» sube con el teclado (`KeyboardAvoidingView` en `ForwardScreen.tsx`). De borde a borde la ventana no se encoge sola, y era la única pantalla con campo al pie sin él.
  - El orden del menú de compartir no es nuestro. Instagram dibuja su propia primera fila con apps fijas; Lilachat sale recién en «Más», el menú de Android. Ahí Android ordena por uso y deja fijar una app. Lo que falta de nuestro lado es publicar los chats frecuentes como accesos directos (Direct Share): pide un APK nuevo.
- Fijar: franja «1 de N» `FranjaDeFijados.tsx`, hoja de duración `HojaDeFijarMensaje.tsx`, lista `fijados/ListaDeFijados.tsx`, tarjeta en la info `fijados/TarjetaDeFijados.tsx`.
- La franja de fijados está desde el primer cuadro (18/12, `pinnedAtOpen.ts`): sale de los fijados que trae la fila tocada (`pinnedFromEntry`, ruta del chat) o de la lista en memoria que tiene el chat (la personal o la del espacio, `spaceChatsCache`). Después la lista del server la refresca. Antes, en un canal de espacio llegaba ~670 ms después, ya mostrada la conversación, y la achicaba 53 dp de golpe (emulador: alto de la lista 748 → 695 a los 713 ms; con el arreglo, 695 desde el primer armado).
- Fijados: hasta 50; 24 h, 7 días, 30 días o sin vencimiento; en un grupo solo admins (`shared/src/mensajesFijados.ts`).
- Destacados (estrella personal): `destacados/ListaDeDestacados.tsx`, `TarjetaDeDestacados.tsx`, `useDestacadosDelChat.ts`.
- Info del mensaje: `InfoDelMensaje.tsx`; leído/entregado por persona con hora (13/11).
- Reacciones: `reacciones/BarraDeReacciones.tsx`, `PastillaDeReacciones.tsx`, `HojaDeReacciones.tsx` (una por persona).

**Estado y presencia**
- Acuses en vivo (checks): `useAcuses.ts`, `acuseVivo.ts`, `hastaDondeLeer.ts`, `readElsewhere.ts`.
- «Confirmaciones de lectura» apagables: `settings/ReadReceiptsSetting.tsx` (30/10).
- «Escribiendo…»: `useAvisoDeEscribiendo.ts`, `useEscribiendoDelChat.ts`.
- Última vez: `useUltimaVez.ts`, subtítulo `useChatSubtitle.ts`.
- Lo leído en otro dispositivo apaga el aviso del teléfono: `noticeSync.ts` (16/11).
- Teléfono sin avisos (permiso negado o sin token): banda «Los avisos están apagados» sobre la lista, `PushOffBand.tsx` + `pushOffNotice.ts` (22/12). Detalle en `plataforma-avisos-push.md`.
- El permiso de avisos se pide antes que el de contactos y vuelve a pedirse en el arranque siguiente mientras Android muestre su diálogo (`notificationPermissionStep`, `onePerSession` en `pushTokenSend.ts`, 22/12).

**Del chat**
- Buscar en el chat: `BuscadorDelChat.tsx`, `useBuscarEnChat.ts`, `ResultadosDeMensajes.tsx`.
- Búsqueda global de mensajes desde la lista: `ChatListScreen.tsx` → `GET /api/chats/search`.
- Mensajes temporales (24 h, 7 días, 90 días): `DisappearingRow.tsx`, `disappearSetting.ts`, `useWithoutDisappeared.ts`.
- Exportar chat en `.txt`: `ExportChatRow.tsx`, `exportChat.ts`.
- Tarjetas de enlace en la burbuja: `LinkPreviewCard.tsx` (`url`, `jwt`, `mine`, `chatId`), `linkPreviewCache.ts`, `TextoConEnlaces.tsx`. La usan la fila del chat (`MessageRow` vía `links/NoteLinkBubble.tsx`, `FlatMessageRow.tsx`), la respuesta de un hilo (`HiloScreen.tsx`) y los recordatorios (sin `chatId`). Mientras viaja reserva su lugar; una foto ancha va arriba y un ícono cuadrado chico al costado (se recuerda para la próxima). Tocar un video lo reproduce dentro de la app (`VideoEmbedPlayer.tsx`); lo demás abre el navegador.
- Reproductor de videos (`VideoEmbedPlayer.tsx`): el reproductor propio de la red en una página sellada, «Abrir en <red>» y, abajo, «Descargar» (guía para guardarlo en la app de la red) y «Hacer sticker» (`btn-hacer-sticker-video`) cuando la tarjeta conoce su chat y el enlace es de las cinco redes: cierra el video y abre el flujo del sticker.
- Aviso destacado en el chat (recordatorio que suena, evento que empieza): `HighlightedNotice.tsx`.
- Detalle del chat › «Compartido en el chat» (12/12): `ChatDetailScreen.tsx` usa `useChatShared.ts`, que pide al
  server los medios del chat entero por pestaña. El visor de `ChatScreen.tsx` abre también lo que la
  conversación no tenía cargado (`useSharedForViewer.ts`). Detalle en `chat-medios-y-archivos.md`.
  La web hace lo mismo en la info del chat (`web/src/chat/info/ChatSharedSection.tsx`); los álbumes de una app
  (Inframaq) salen foto por foto. Lógica pura común: `shared/src/chatShared.ts`.

- **Carriles del hilo de una tarjeta (23/12, APK y web):** una fila de una tarjeta de app con `lane` abre el hilo de esa tarjeta mostrando solo las respuestas de ese carril (`hiloCarril`), sin barra de escribir y con «Ver todo el hilo». La raíz del hilo ahora dibuja la tarjeta entera (antes, solo su resumen), así sus filas cambian de carril. Detalle en `chat-hilos.md`.

- **Cola de archivos y el grupo de WhatsApp del cliente (24/12):** cada archivo de la cola (`colaDeArchivos.ts`, `ArchivoEnCola.whatsapp`) puede llevar `whatsapp {groupKey, serviceId?, batch, total}`, persistido con él; `mediaUpload` lo manda con los demás campos (`chatUploadFieldsOf`). Lo pone la caja de la pestaña «WhatsApp» (`useAdjuntosDelChat({ whatsapp })`); el chat no lo usa (`obra-canal-cliente-y-tutoriales.md`). En la web, lo mismo en `ArchivoPendiente.whatsapp`.

### Web/PWA (`web/src/chat/`)

- **Si el navegador no abre la base local** en 4 s (o no contesta una lectura), la web sigue con una en memoria que llena el servidor (`web/src/local/baseLocal.ts › usableBase`, 16/12). La pantalla solo lee de la base: trabada, los chats personales quedaban vacíos sin aviso, también al cerrar y abrir la app, porque Chrome sigue vivo. Lo que estaba en cola en la base trabada sale cuando esa base vuelve a abrir. **Un texto sin enviar no se pierde al cerrar la app** (16/12): mientras la base no contesta o la cola vive en memoria, cada mensaje tiene una copia en `localStorage` (`web/src/local/unsentCopy.ts`), que se borra al enviarse, descartarse o cerrar sesión. Cada vez que se abre la página se vuelve a probar la base del teléfono: si abre, la copia pasa a ella; si no, vuelve a la cola en memoria. Enviarlo dos veces no lo duplica (`clientKey`). Los adjuntos a medio subir y los informes de obra sin enviar se guardan aparte, en Cache Storage (`asideStore.ts`, ver `chat-medios-y-archivos.md` y `obra-informes.md`). La lista y la página del chat que llegan antes de que se decida qué base usar se escriben en la que responde (`useSincronizacion.ts`); antes, recargar dentro de un chat lo mostraba vacío. Lo que el navegador no acepta guardar lo dice la franja `UnsavedBand.tsx`, con pregunta al cerrar.
- En un teléfono (16/12): enviar no cierra el teclado; el panel de emojis va debajo de la barra, en el lugar del teclado, con ⌫ y sin enfocar el campo; el chat y la lista se deslizan a la vez (`motion/screenMove.ts`) (detalle en `plataforma-fluidez-y-planes.md` › Plan 3).
- Abrir sin saltos (12/12, igual que el APK): la web abre siempre al final. Desde el 16/12 (IA link 346) dibuja «N mensajes no leídos» con la misma píldora del APK, sin cambiar dónde abre (`unreadDividerView.tsx`, regla en `shared/src/unreadDivider.ts`): sale si la fila que abrió el chat anotó sus no leídos (hoy, la bandeja y el tablero de Dali) o si el resumen aún los trae. Mientras la lista se ve, un `sync.pull` trae lo que falta de hasta 20 chats atrasados ya guardados en la base local, personales y de espacios, primero los de no leídos (`sync/prefetchBehind.ts`, `useChatOpenWarmup.ts`), y pide los miembros de hasta 5 con no leídos. Apretar una fila o dejar el puntero 150 ms encima pide su página más nueva (si está atrasada) y sus miembros (`chat/chatWarmup.ts`). Al abrir, la conversación queda oculta, con el fondo visible, hasta tener el último mensaje o la respuesta de la página, y los miembros, con tope de 1,2 s (`chat/openReveal.ts`); se muestra una vez, al final, y recién cuando su alto quedó quieto dos cuadros, tope 400 ms (`useShowWhenSettled`: el virtualizador mide las filas un cuadro después y el chat guardado aparecía 198 px arriba del final, medido el 13/12). `useDetalleDelChat` da los miembros guardados del chat nuevo desde el primer render y comparte el pedido; reabrir un chat ya no vuelve a pedir `/detail` mientras la respuesta de esta sesión tenga menos de 5 min y no haya cambiado la versión (`chatDetailNeedsFetch` en `shared/src/chatDetailCopy.ts`, 14/12).
- Conversación: `Conversation.tsx`, `ConversacionConAcciones.tsx`, `contextoDeLaConversacion.tsx`.
  La info del chat (`PanelDeInfo`) recibe sus tarjetas de `ConversacionConAcciones`: checklists, recordatorios
  (`tarjetas/RemindersCard.tsx`, 27/11; editar = quien puede crear recordatorios), fijados y destacados.
- Lista: `ListaDeMensajes.tsx`, `filasDeLaConversacion.ts`, `useMessageWindow.ts`, `windowOnScreen.ts`.
- Burbuja: `BurbujaDeMensaje.tsx` (también las líneas de aviso del sistema), `TextoDelMensaje.tsx`, `LinkedText.tsx`.
- Tarjeta de un bot: `BotCardView.tsx`. Una acción puede traer `open: { route }` en vez de un `button.click`:
  `'service'` navega al tab Servicios interno; `'quote-embed'` (20/11) abre el editor de Portal embebido
  (`QuoteEmbedWeb.tsx`, reusa `PortalEmbedFrame`) — solo web, igual que el embed de un informe. Detalle del
  contrato en `bots-api-y-tarjetas.md`.
- Base local (local-first): `web/src/local/*`, sincronía `web/src/sync/*`.
- Compositor: `Composer.tsx`, `composerInsert.ts`, borrador por chat `chatDrafts.ts` (28/10).
- Atajos «:hug»: `emojiShortcode/useEmojiShortcode.ts`.
- Menciones: `useMencionesDelCampo.ts`, `useMentionCandidatesWeb.ts`, `SugerenciasDeMencion.tsx`, `OutsideMentionNotice.tsx`.
- Enlace al escribir: `VistaPreviaAlEscribir.tsx`, `useVistaPrevia.ts`; en la burbuja `TarjetaDeEnlace.tsx`. Un video de las cinco redes suma «Hacer sticker» en esa tira (`btn-hacer-sticker-enlace`, también sin tarjeta) y en el reproductor `VideoEmbedOverlay.tsx` (`btn-hacer-sticker-video`). Los dos lo piden por `stickers/stickerLinkAsk.ts`; la conversación abierta (`ConversacionConAcciones.tsx`) lo atiende con `LinkStickerDialog.tsx` (carga diferida; no en un chat secreto) y lo olvida al cerrarse.
- En un chat con «Categorías» encendido (de notas; desde el 30/11 también de a dos o un canal, en la fila plana tipo Slack), la burbuja de un enlace muestra la tarjeta que guardó el server (`links/StoredLinkInBubble.tsx`) y su columna toma toda la fila, con las acciones al pasar el mouse (reaccionar, hilo, ⋮) apiladas en una sola columna a su lado; el resto de las burbujas mide hasta el 68 %. «Solo pide comentar» va bajo el autor de la tarjeta. Detalle en `chat-notas.md`.
- Menú del mensaje (flecha al pasar el mouse): `MenuDelMensaje.tsx`; diálogos `DialogosDelMensaje.tsx` (eliminar, info).
  En una pantalla táctil, mantener presionado un mensaje 450 ms abre ese menú con los seis emojis rápidos arriba, como el
  APK (`messagePress.ts`, 17/12); el dedo al soltarse no toca lo que había debajo y el texto no se selecciona. El mouse sigue igual.
- Borrado en la lista lateral: la lista personal lo aplica en la base local (`sync/useSincronizacion.ts` `onBorrado` → `aplicarBorradoALista`). La de un espacio lo recibe desde el 03/12: `Shell.tsx` reenvía `msg.deleted` como `{ type: 'deleted' }` a `spaces/useSpacesWeb.tsx` `onChatEvent`, que aplica `applyLiveChatEvent`. Un borrado de un chat que no está en la lista no pide nada al server.
- «Denunciar» en ese menú (19/11): mismo criterio que el APK; abre `web/src/reports/ReportDialog.tsx` desde el propio menú.
- Acciones: `useAccionesSobreMensajes.ts`, copiar `copiarTexto.ts`.
- Fijar: `FranjaDeFijados.tsx`, `DialogoFijar.tsx`, `useFijarEnLaWeb.ts`, `fijados/ListaDeFijados.tsx`.
- Destacados: `destacados/ListaDeDestacados.tsx`, `useDestacadosWeb.ts`.
- Reenviar: `reenviar/DialogoReenviar.tsx` con frecuentes. También desde el visor (06/12).
  - Destinos (14/12): el espacio abierto, «Chats personales» y los otros espacios activos (no los de incógnito),
    agrupados y con un solo buscador; «Chats frecuentes» arriba, de todos. Un canal compartido sale una vez.
    Motor puro `reenviar/forwardTargetGroups.ts`; los canales y DMs de cada espacio salen de `spaceChatsCache`
    (`reenviar/useSpaceTargets.ts`, el mismo pedido que la lista del espacio). `Shell.tsx` pasa `forwardSpaces`.
  - Varios a la vez (14/12): «Seleccionar» en el menú del mensaje (no en un hilo ni en un chat secreto). Cada
    fila lleva su casilla y la fila entera es un botón; shift-clic toma el rango; un álbum entra entero; Esc o la
    X cierran. La barra flotante (`seleccion/SelectionBar.tsx`) dice cuántos y abre «Reenviar N mensajes».
    Motor puro `seleccion/messageSelection.ts` (`isSelectable`, `orderedBatch`); estado fuera de React
    (`seleccion/useMessageSelection.ts`): elegir uno redibuja solo esa fila (`seleccion/SelectableRow.tsx`,
    puesto en `ListaDeMensajes.tsx`).
  - Envío: `reenviar/forwardTo.ts`, a cada destino cada mensaje por referencia, del más viejo al más nuevo, y
    al final la nota.
- Reacciones al pasar el mouse: `reacciones/BotonDeReaccionar.tsx`, `PastillaDeReacciones.tsx`.
- Acuse de leído: `acuseDeLeido.ts` (hasta lo último visible y al volver a la pestaña).
- Privacidad de lectura: `web/src/privacy/ReadReceiptsChoice.tsx`.
- Temporales: `info/DisappearingRow.tsx`, `useWithoutDisappeared.ts`.
- Exportar chat: `info/ExportChatRow.tsx`.
- Título de la pestaña con no leídos: `tituloDeLaPestana.ts`.

- **Carriles del hilo de una tarjeta (23/12, APK y web):** una fila de una tarjeta de app con `lane` abre el hilo de esa tarjeta mostrando solo las respuestas de ese carril (`hiloCarril`), sin barra de escribir y con «Ver todo el hilo». La raíz del hilo ahora dibuja la tarjeta entera (antes, solo su resumen), así sus filas cambian de carril. Detalle en `chat-hilos.md`.

### Server (`server/src/`)

- Modelos: `chatModels.ts` (`Message`, `Chat`, `Receipt`). `Message.kind`: text, image, video, audio, file, event, poll, reminder, checklist, system, sticker, zumbido, guino, contact, location.
- Campos clave: `replyToSeq`, `menciones`, `hiloDe`, `enElChat`, `reacciones`, `editedAt`, `deletedAt`, `disappearsAt`, `forwarded`, `envelope` (chat secreto).
- `Receipt`: `readSeq`, `deliveredSeq`, `readLog`/`deliveredLog` (hora, 13/11), `threadSeq` (16/11).
- Socket (`socket.ts`): `msg.send`, `msg.edit`, `msg.delete`, `msg.react`, `read.set`, `deliver.set`, `typing`, `sync.pull`.
- Envío central: `chatService.ts › sendMessage` (membresía, `seq`, idempotencia por `clientKey`).
- Rutas en `/api/chats` (`chatRoutes.ts`): `GET /:chatId/messages`, `POST /:chatId/read`, `GET /search`, `POST /:chatId/schedule`, `GET /scheduled`, `DELETE /scheduled/:id`, `GET /:chatId/messages/:seq/info`, `PUT /:chatId/disappearing`, `POST /:chatId/borrar-para-mi`.
- Denuncias: `POST /api/reports` (`reportRoutes.ts`); con un mensaje guarda su copia como evidencia (`reports.ts`).
- Editar un mensaje fijado avisa `chat.changed` (`refreshPinnedText` en `mensajesFijados.ts`, 17/12): la franja lee el texto de la lista de chats.
- Otras rutas: `fijadosRoutes.ts` (`POST/DELETE /:chatId/fijados`), `hiddenMessages.ts` (`/:chatId/ocultos`), `reenvioRoutes.ts` (`POST /:chatId/reenviar`), `destacadosRoutes.ts` (`/api/chats/:chatId/destacados`, `/api/destacados`), `chatExportRoutes.ts` (`GET /:chatId/export`), `readAll.ts`.
- Vista previa de enlaces: `GET /api/enlaces/vista-previa` (`vistaPreviaRoutes.ts`, `vistaPrevia.ts`, `traerVistaPrevia.ts`, `vistaPreviaPorSitio.ts`: YouTube, TikTok, Instagram, Facebook y Google Maps).
- Programados: `scheduledMessages.ts` (tick con candado `sentAt`).
- Temporales: `disappearingMessages.ts` (barrido que vacía como «Eliminar para todos»).
- Acuses y privacidad: `acusesDelChat.ts`, `entregaPorAviso.ts`, `readPrivacy.ts` (en 1:1; grupos y canales siempre).
- «Escribiendo»: `typingRelay.ts` (miembros en caché unos segundos).
- Info: `infoDeMensaje.ts`. Fijados: `mensajesFijados.ts`. Reenvío: `reenvio.ts` (copia por referencia lo que dice `forwardedCopyOf`; nada borrado ni cifrado).
- Avisos push del mensaje: `pushService.ts`, `pushPreview.ts`, `repartoDePush.ts` (de otros módulos; aquí solo se usan).

### Shared (`shared/src/`, motores puros)

- Acciones: `accionesDeMensaje.ts`. Editar: `editarMensaje.ts`. Borrar: `eliminarMensaje.ts`.
- Fijados: `mensajesFijados.ts`, `textoDelFijado`. Destacados: `destacados.ts`. Reenvío: `reenvio.ts`.
- Qué lleva una copia reenviada: `forwardedCopy.ts` (`forwardedCopyOf`, `isForwardable`). Plan de varios: `planDeReenvio` y `forwardsByReference` en `accionesDeMensaje.ts`.
- Menciones: `menciones.ts`, `mentionCandidates.ts`. Atajos de emoji: `emojiShortcode.ts` + `emojiNamesData.ts` (carga diferida).
- Acuses: `acuses.ts`. Escribiendo: `escribiendo.ts`. Temporales: `disappearing.ts`.
- Búsqueda: `busquedaDeMensajes.ts` (subcadena, regex escapado). Exportar: `chatExport.ts`.
- Enlaces: `enlaces.ts`, `vistaPrevia.ts`. Mensaje largo: `mensajeLargo.ts`.
- Lista en vivo: `listaEnVivo.ts` (personal: `aplicarMensajeALista`, `aplicarBorradoALista`…; lista de un espacio: `applyLiveChatEvent`, mensaje + mi acuse + borrado, usado por la web y el APK).
- Ventana de mensajes y sincronía: `messageWindow.ts`, `sync.ts`, `conciliarMensajes.ts`, `almacenDeMensajes.ts`, `outbox.ts`.
- Destino de un envío (respuesta, hilo, «también al chat»): `messageTarget.ts`.
- Compositor: `textoDelComposer.ts`, `composerField.ts` (cursor del campo del APK). Diseño plano: `flatLayout.ts`.

- Confirmaciones en la web (27/11): eliminar una lista de chats y quitar un emoji del espacio preguntan con
  `ui/useConfirm` (diálogo propio), nunca con `window.confirm`, que congelaba la pestaña. Un test de fuente
  (`ui/nativeConfirmUsage.test.ts`) impide que vuelva.

## 3. Diferencias APK vs web

| Función | APK | Web |
| --- | --- | --- |
| Buscar dentro del chat | Sí (`BuscadorDelChat.tsx`) | No: lupa atenuada «Buscar (próximamente)» (`Conversation.tsx`) |
| Búsqueda global de mensajes | Sí (`ChatListScreen.tsx`) | No: solo «Buscar chats» por nombre (`ChatList.tsx`) |
| Programar mensaje | Sí | No hay UI ni llamada a `/schedule` |
| Chat secreto | Lee y escribe | No: «Este chat secreto se lee y se escribe en tu teléfono» |
| Compartir desde otra app | Sí (`IncomingShareHost.tsx`) | No aplica |
| Deslizar para responder | Sí | No (menú o flecha) |
| Historial local | SQLCipher en el teléfono | Base local del navegador (`web/src/local`) |
| Destacados en chat secreto | No (el server no ve el texto) | No |

Lo demás (editar, borrar, reenviar, fijar, destacar, info, reacciones, menciones,
«:hug», temporales, exportar, acuses) existe en las dos con el mismo motor compartido.

## 4. Historia reciente (16/10 → 03/12)

- **18/12** · «Apps» y la cabecera del chat propio con el asistente vuelven a mostrar la marca y el nombre de la app que lo atiende (Portal), con su línea normal, como cualquier otra app (José lo revirtió). La entrada a la voz es la píldora «Hablar con Obrix» (`hablar-con-obrix`, `TalkWithObrixButton`) sobre la barra del chat propio, solo con el campo vacío y donde la voz está disponible (`talkButtonShows`); abre la misma conversación de voz (`TalkBar`). Ahí el ⚡ ya no lista «Hablar con Obrix» ni los `/obrix`/`/lila` (`withoutAssistantRows`); en los demás chats con el asistente el ⚡ sigue con su fila.
- **17/12** · La foto del grupo y la de perfil salen de la cámara única de Obrix y se recortan con `CropEditor` en su proporción (`fotoDeGrupo.ts`).
- **17/12** · **Tarjeta de ubicación según el prototipo** (`out_o9/v5`, `.media`; José: «sale horrible, no se parece en nada»), APK y web. Va suelta, sin burbuja, sobre `surface`: mapa de lado a lado (260×130) con el marcador rojo, título, una línea («Hasta las 9:00», la dirección o la precisión) con la hora y los checks, y «Abrir en Maps» / «Abrir en Waze» en una fila. En oscuro el mapa también es oscuro (filtro sobre los mosaicos, `DARK_MAP`). Con cita, «Reenviado» o «Compartido por» conserva la burbuja. Medidas y textos en `shared/src/locationCard.ts`. La hoja del APK (`ShareLocationSheet`) usa las piezas de One UI sobre el fondo de hoja (`tone="background"`: sobre `surface` sus botones no se veían).
- **18/12** · **Todo lo que se manda entra a la cola del texto** (APK y web): ubicación, sticker, GIF, reenvío, contacto, y también reaccionar, editar y borrar para todos. Quedan con el reloj o pintados al instante y salen al volver la red, con su `clientKey` (un 409 cuenta como enviado). Antes salía «No se pudo compartir la ubicación.» y editar o borrar pedían señal. Detalle: `plataforma-sin-senal.md` §3-quater.
- **17/12** · La web ya **envía** la ubicación: «+» → «Ubicación» (`ShareLocationDialog`, `useBrowserPlace`), por `POST /chats/:id/locations`. En tiempo real solo desde el APK, que sigue enviando cerrado. En un chat secreto no aparece.
- **17/12** · Web en el teléfono: «Atrás» cierra lo que está encima del chat (menús, «Información», enlaces, selección, respuesta o edición) antes de salir a la lista, como el APK. Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».

- **15/12 (One UI, lote 2, APK y web): la tarjeta de un bot va suelta, sin burbuja**, como `.gi` + `botCard()` del prototipo (José: «saca la tarjeta del bot de la burbuja como el prototipo»). En un grupo lleva al lado el avatar de 28 de quien la publicó, y ya no lleva el nombre del autor ni la hora fuera de la tarjeta; la hora que importa la dice la tarjeta misma («Actualizado…» o su pie).
  - **APK:** `cardGoesBare` en `burbuja.ts`, con test. `MessageRow.tsx` deja la burbuja sin color y con radio 20 parejo, y `BotCardView` recibe `bare`, sin margen.
  - **APK, arreglo del 15/12 (lote 3, visto en el emulador):** en un teléfono parado la columna de la burbuja medía como mucho el 80 % de la fila (unos 278 dp en uno de 411) y la tarjeta 320: se cortaba su lado derecho («Actualizado» sin la hora, «12» sin «m³»). Ahora la columna de una tarjeta de bot ocupa la fila entera, como la de un enlace guardado (`bubbleTakesWholeRow` en `burbuja.ts`, con test; `BubbleColumn` en `links/NoteLinkBubble.tsx`). En el panel de la tablet no pasaba porque la fila es más ancha.
  - **Web:** en `BurbujaDeMensaje.tsx` la tarjeta va en `tarjeta-suelta-<clientKey>`, con test en `BurbujaDeMensaje.card.test.tsx`.
  - **Sigue en burbuja:** una tarjeta borrada (es la lápida) o una que cita otro mensaje. La fila plana (formato Slack) ya la dibujaba suelta.
- **15/12 (One UI, lote 2, APK):** la pantalla de chat sigue el prototipo aprobado (`.stitch-work/out_o9/v5`).
  - **Cabecera** (`EncabezadoDelChat.tsx`): fila de 62 dp sobre `bg-background`, sin borde, con el botón atrás redondo de 42. La imagen mide 40: círculo para la persona, baldosa de radio 14 en el tono de `channelToneOf` con `#` para un canal, baldosa de tinta `bg-on-surface` con un edificio para un cliente. Título en 17 bold y subtítulo en 12. Los íconos de la derecha van juntos, de 40 dp de ancho y 48 de alto (José 16/12, `headerIcon.ts`): enlaces (solo con categorías, ver `chat-notas.md`), llamar, video y `⋮`. El teléfono (`btn-llamadas`) abre el menú de siempre; la cámara (`btn-videollamada`) inicia la videollamada con un toque.
  - **Burbujas** (`burbuja.ts`, `MessageRow.tsx`, `TextoConHora.tsx`):
    - Radio 20 con cola de 6; una foto o un video solo, radio 18 sin cola. Relleno de 8/12/6 y el autor en 13 extrabold con su color.
    - La hora sobre la foto va en una píldora `bg-black/45`.
    - El día y «no leídos» son píldoras de 12 bold.
    - Las reacciones van en una píldora `bg-surface` con aro de 2 en el color del fondo, sobre el borde de la burbuja.
    - El chip de hilo es un enlace en primary 13 bold, «N respuestas · última HH:MM»; con eso desaparece `bubbleWidths.ts`.
  - **Compositor** (`Composer.tsx`, `ComposerContextBar.tsx`): flota sobre el fondo del chat. A la izquierda, un «+» redondo de 50 de vidrio. En el centro, la píldora `min-h-50`, radio 25, con el emoji a la izquierda y la cámara a la derecha. A la derecha, el micrófono o enviar, redondo de 50 en primary. Las barras de «Editando» y «Respondiendo» son tarjetas redondeadas.
  - **Movimiento** (medido de los videos de Claude Code, José 15-16/12, `specs/CHAT-MOTION.spec.md`; motor `shared/src/chatMotion.ts`, puro con test). Con `useReducedMotion()` no hay ninguna animación:
    - **Entrar y salir:** la transición del sistema (`animation: 'default'`, `NavegacionDeSesion.tsx`): el chat entra desde la derecha con fundido y la lista cede a la izquierda; al volver, al revés. En el panel de tablet, sin stack, entra 36 dp desde la derecha (`ChatPushIn`, `ChatOpeningMotion.tsx`). Los mensajes ya no suben en cascada al abrir.
    - **Enviar un texto:** al tocar enviar, la burbuja aparece sobre el texto del campo y sube a su lugar (320 ms). La dibuja `SendFlightLayer.tsx`, última hija de `ChatBottom`, en el marco de la barra de escribir: dentro de la lista el scroll la recortaba. La fila real espera invisible y la reemplaza al aterrizar (`sendFlight.ts`, puro con test). Sale en el toque (22/12): la burbuja sube y la lista se levanta con el scroll en el hilo de UI desde el cuadro en que se dibuja la burbuja, sobre un espacio al final del contenido del alto de la fila (`sendGlide.ts`, `useScrollConTeclado`); FlashList monta la fila en ese espacio (JS, a veces tarde) y recién entonces la burbuja cede a su fila (`roomReady`). Mientras vuela, solo el vuelo mueve el scroll (`glideOwnsScroll`): el relevo entre una transformación y el scroll bajaba la lista un cuadro (José 22/12). Antes esperaba ≈ 200 ms quieta al hilo de JS (CHAT-MOTION §5-bis). El campo ya no se vuelve a montar al enviar, así el teclado no se cierra y se abre; con varias líneas, baja a una en 240 ms (`useFieldCollapse.ts`). No vuelan un enlace, una cita, un texto largo, un comando ni la vista de lista de un espacio (`flies`, `textFlies`).
    - **Lo que llega en vivo** (`LiveArrivals` de `shared`, puro con test, y `ArriveLive.tsx`, que envuelve cada celda): la fila de otro sube 18 dp y entra 14 dp desde su lado (320 ms; ≤ 3 y con el chat al final); una foto propia sube 36 dp. La lista se desliza al final en vez de saltar (`useFinalDeLaConversacion`). Web: `useLiveRise.ts`.
    - **Cabecera** (`HeaderFold.tsx`): en 40 dp de historial el subtítulo se apaga, el nombre baja al medio de la barra, la foto se achica a 0,8 y aparece una línea; la barra no cambia de alto. La lista avisa su scroll cada 100 ms y cada aviso se desliza en el hilo de UI. Si alguien escribe, el subtítulo vuelve.
    - **Miniaturas y subida:** ver `chat-medios-y-archivos.md`. La franja queda montada aunque esté vacía, a alto 0.
  - **Web** (mismo día):
    - **Cabecera** (`Conversation.tsx`): 62 px sin borde, «Volver» redondo de 42 en el teléfono y foto de 40 (`Avatar` con `tone`, `ChannelTile size="header"`, `ClientTile`). Un canal va sin «#» en el nombre: ya está en su cuadro, como en el APK (16/12). Enlaces, llamar, video y ⋮ van juntos, de 40 (16/12, `headerIcon.ts`).
    - **Fondo:** el fondo del chat lo pinta el contenedor de la conversación (`fondo-de-la-conversacion`), detrás de la lista y de la barra.
    - **Burbujas** (`BurbujaDeMensaje.tsx`, `TextoDelMensaje.tsx`): radio 20 con cola de 6 en la última de cada racha, máximo 80 % y la hora flotando en la última línea (`flow-root`). En grupos, la foto de 28 de la persona va en su primer mensaje. Reacciones en píldora sobre el borde y chip de hilo en el acento.
    - **Compositor** (`Composer.tsx`, `BarraDeGrabacion.tsx`): flota. «+» de vidrio de 50, la píldora `bg-surface/85` con `backdrop-blur` y el micrófono o enviar redondo de 50. Lo que va sobre la barra se agrupa en la tarjeta `sobre-la-barra`; el panel de emojis y stickers es una hoja propia, encima (16/12). El ⚡ de los chats con acciones va dentro de la píldora, gris y sin relleno junto a la cámara, y se esconde al escribir, como en el APK (José 16/12).
    - **Al grabar (17/12, APK y web):** la barra es ✕ de vidrio, la píldora con el tiempo y la onda en vivo, y enviar, que late con la voz. Encima, «Audio | Texto» solo si el server lo ofrece; con Texto, lo dicho queda escrito en el campo (`voice/`, `RecordingBar.tsx`). Detalle en `chat-medios-y-archivos.md`.
    - **Chat propio con Lila (17/12, APK y web):** ahí una línea sin «/» va solo como un `/lila` y el server la guarda como mensaje propio (la app no la oye dos veces); su respuesta queda como mensaje de ella. El micrófono (`btn-hablar-con-lila` en el APK) abre la conversación de voz en vez de grabar una nota. La barra de comandos de la app no muestra «/lila» ahí. Detalle en `chat-medios-y-archivos.md`.
    - **Micrófono compartido (18/12, APK y web):** `useLilaTalk.ts` expone `useTalkRecorder` (grabadora + bucle de frases) y `playSpoken` (reproduce la voz que manda el server); «Hablar con Lila» se porta igual. El chat de Obrix de la cobranza de un servicio los reutiliza (`obra-canal-cliente-y-tutoriales.md`). `Conversation` pasa su `chatId` a «Cuenta» para esa voz.
    - **Animaciones** (`index.css`, solo con `prefers-reduced-motion: no-preference`; `conversationMotion.ts`, puro con test):
      - `oneui-chat-push` al abrir la conversación.
      - `oneui-chat-back` cuando la lista del teléfono vuelve de un chat (`rail/ListColumn.tsx`, `lastChatClosed.ts`).
      - `oneui-chat-rise` en las filas de la primera pantalla, una sola vez: escalonado de 35 ms, tope en 315 ms.
    - **Sin cambiar:** el texto sigue en el tamaño que eligió la persona («Mediana» = 14 en la web, `ui/chatFont.ts`). El separador de no leídos llegó a la web el 16/12 (§2).
  - **Diferencias justificadas con el prototipo:**
    - La burbuja propia es negra en claro y blanca en oscuro, como el prototipo (José 16/12; reemplaza su decisión del 18/10 y 25/11).
    - La baldosa del canal no muestra el candado ni el ícono de obra, porque `ChatScreen` no recibe la visibilidad ni el tipo del canal.

- **18/12 (APK y web):** volver al final de un chat con pocos no leídos ya no dibuja «0 sin leer · Ponme al día» mientras se pliega (`CatchUpBanner.tsx`, regla en `bots-asistente-rutinas-pendientes.md`).
- **25/12 (APK y web):** un mensaje de app con tarjeta y álbum (`card` + `files`) dibuja los dos: la tarjeta y debajo las fotos y videos, que abren el visor (`botMessageParts` en `shared/src/bots.ts`; `MessageRow`, `FlatMessageRow`, `HiloScreen` y `BurbujaDeMensaje`). Antes se veía solo la tarjeta (José: la observación de campo de Portal sin sus fotos). Solo tarjeta o solo álbum, igual que antes. Un álbum de UN archivo (la observación trae una foto o un video) llena el cuadrado con él (`botAlbumGrid`); antes era un cuadrado negro. Al tocar una foto, el visor ofrece «Enviar al grupo de WhatsApp» con el mensaje de la observación para editar (en el APK también el toque largo en la miniatura); ver `obra-canal-cliente-y-tutoriales.md`.
- **23/12 (APK):** el blanco de #administracion (video de José del 18/12: al pasar de «Conectando…» a conectado, la conversación desaparecía hasta salir del chat). Reanimated 4.5 le entrega a React el estilo final de cada animación entre 1 y 2 s después de terminar y luego lo olvida; si justo entonces la app estaba en segundo plano o trabada más de 1 s, lo olvidaba sin entregarlo, y el siguiente cambio dibujaba la lista con su primer estilo, opacidad 0 (igual el subtítulo de la cabecera). Ahora, si esa pasada llega tarde, cada vista animada declara otra vez su estilo (`ui/settledStyles.ts`, instalado por `ui/guardSettledStyles.ts` en `index.ts`; vale para toda la app). Emulador, abrir un canal, salir y volver: antes en blanco 5 de 5, ahora visible 3 de 3. Apagar esa pasada del todo NO sirve: Reanimated recorre su registro en cada evento y la app se colgó. Al actualizar Reanimated, el test de `settledStyles` avisa si cambió. Sin probar en teléfono real.
- **18/12 (APK):** José, video de #administracion y #planta de Inframaq: al abrir, la franja del fijado aparecía ~0,8 s después y empujaba la conversación ya mostrada. Un canal de espacio no está en la lista personal y la franja esperaba la lista del espacio, pedida tras la entrada. Ahora nace con los fijados de la fila tocada (`pinnedAtOpen.ts`). Sin probar en teléfono real: un fijado nuevo que llega mientras el chat abre todavía mueve la lista.
- **12/12 (noche, APK):** José comparó en video cómo abren WhatsApp, Telegram y Lilachat. Medido a 20 cuadros por segundo al abrir #cotizaciones: el canal aparecía en el último mensaje leído, a los ~250 ms bajaba solo al divisor porque los 3 no leídos llegaban recién por `sync.pull`, y ~300 ms después el detalle de miembros agregaba «Portal» y el avatar a cada tarjeta y todo se movía otra vez; en #flujo-caja, la banda de hilos llegaba tarde y empujaba la lista. Ahora los no leídos se traen desde la lista, la pantalla espera (tope 1,2 s) los no leídos y el detalle, y las bandas flotan. El hilo hace lo mismo con sus respuestas del server (`chat-hilos.md`). La web recibe el mismo arreglo.
- **12/12:** abrir un canal con tarjetas ya no las muestra en un lugar y salta a otro (José, #planta). Se mostraba con las alturas estimadas: el reposo de 120 ms contaba desde antes del primer armado, y el tope de 0,9 s desde la apertura (un armado lento se mostraba sin medir). Además, después de mostrarse, cada medición tardía volvía a llamar a la ubicación inicial.
- **16/12:** el resumen fijo del chat de una deuda cambia de forma (prototipo v9) y trae «Me prestó más» a un toque. Detalle en `chat-notas.md`.
- **11/12:** en el chat de una deuda, la línea de la próxima cuota se toca y abre su cuota y sus fechas; la cita de una tarjeta de deuda sigue el nombre y el monto de hoy. Detalle en `chat-notas.md`.
- **10/12:** la lista personal tiene el chip «Deudas» antes de «Borradores», y el botón de listas dice «+ Lista». Detalle en `chat-notas.md`.
- **10/12:** los montos y la cuota de una deuda se seleccionan una sola vez al enfocar (`app/src/chat/debts/useOverwrite.ts`); ningún dígito se pierde al escribir rápido. Eliminar un chat dice qué se borra según sea deuda, notas o conversación (`deleteChatsPrompt.ts`, `MenuDeChat.tsx`). Detalle en `chat-notas.md`.
- **10/12:** José (grabación, web): al subir despacio desde el final, la lista volvía sola abajo, en chats, grupos y canales. Causa: `sigueEnElFinal` daba por «pegada al final» toda posición a menos de 160 px, y al medirse las filas que entran por arriba cambiaba el alto y `useFollowTheEnd` bajaba. Ahora decide el gesto (`web/src/chat/listFollow.ts`): subir suelta la lista en el acto; bajar cerca del final o llegar a él la pega. `ListaDeMensajes.test.tsx` repite la grabación.
- **10/12 (APK):** la lista principal no rebota al subir (medido en el emulador: 0 px en 13 arrastres). La del hilo sí bajaba al final con cualquier cambio de alto: ahora usa su propia regla, `threadListEnd.ts` (ver `chat-hilos.md`). Abrir un hilo ya no deja el foco en el compositor del chat.

- **03/12:** web de producción, jose.test borró «QA web 9526154c» con «Eliminar para todos». La burbuja cambió en los dos lados, pero la lista lateral siguió con el texto hasta recargar. Causa: la lista de un ESPACIO no escuchaba `msg.deleted`. Web: `Shell.tsx` solo pasaba mensajes, acuses y cambios a `useSpacesWeb` (`SpaceChatEvent` no tenía borrado). APK: `useSpaceChatsLive.ts` solo escuchaba `msg.new`, `receipt` y `chat.changed`. Afectaba a quien borró y a quien recibió, en web y APK. La lista personal ya lo aplicaba. Arreglo: `applyLiveChatEvent` en `shared/src/listaEnVivo.ts`, usado por las dos. Sin cambio en el server.

- **30/11:** José: al poner el cursor en medio del texto, la edición no se aplicaba y se borraba texto que no tocó. El panel de emojis, su ⌫, las menciones y «:hug» editan sobre `textoRef` en `seleccion`. `seleccion` no se movía cuando la app reescribía el campo (borrador, editar, vaciar), y llegaba por un evento aparte del texto. Además, un borrador leído tarde reemplazaba lo ya escrito. `Composer.tsx` usa `composerField.ts`. La web (`textarea` controlado, sin transformar el valor) no tenía la falla.

- **27/11:** José cambia el criterio del 20/11: el nombre de la cabecera del
  chat va en UNA línea cortada con «…», como WhatsApp (chats individuales,
  Dali, canales y canales de cliente). Web `Conversation.tsx` (`truncate`,
  `titulo-del-chat`), app `EncabezadoDelChat.tsx` (`numberOfLines={1}`).
- **20/11:** José, de nuevo, nombre de obra cortado a una línea en la cabecera
  del chat (web `Conversation.tsx`, app `EncabezadoDelChat.tsx`): ahora 2
  líneas (`line-clamp-2`/`numberOfLines={2}`), sin techo de alto en el
  contenedor que las recorte.
- **Servicio en primer plano** (APK): se enciende y se apaga solo por `chat/foregroundService.ts` (`serviceKeeper.ts`). Lo piden «Conexión permanente» y lo que falta subir; se apaga cuando ninguno lo necesita y nunca antes de 10 s de encenderlo, porque Android cierra la app.
- **19/11:** en un canal de cliente, `Conversation.tsx` deja la cabecera y las pestañas del canal sobre un servicio abierto desde 768 px; solo en el celular el servicio ocupa todo (diseños cc, ver `obra-canal-cliente-y-tutoriales.md`).

- **16/10:** el historial vive en el teléfono (SQLite y respaldo cifrado). Lo mío queda leído en mis otros equipos.
- **17/10:** editar mensajes (FL9b) y buscar en el chat (FL9c).
- **18/10:** «Info» del mensaje (FL9f) y la tarjeta de los enlaces.
- **19/10:** emojis, @menciones y tarjeta al escribir (0.1.97). Barra como WhatsApp, borradores y mensajes largos (0.1.98).
- **19/10:** fijar mensajes y barra de selección en una línea (0.1.101). Web W0–W2: local-first y paridad de mensajes.
- **20/10:** reacciones, chat contigo («Tú»), fijados como Slack (50, sin vencimiento) y reenviar como WhatsApp (0.1.105).
- **20/10:** «Destacados» aprobado por José. Vista previa de YouTube, TikTok, Instagram y Facebook.
- **21/10:** «Responder» abre el teclado. Formato Slack en canales (diseño `s-01`).
- **25/11:** look de WhatsApp y Telegram: burbujas con color en los dos lados también en los espacios, violeta pleno en oscuro, PDF contenido en la burbuja.
- **22/10:** abrir un mensaje viejo con su contexto. Lo borrado se lee borrado. «Bajar» dice cuántos sin leer.
- **23/10:** un enlace de Google Maps muestra el punto (pendiente 80).
- **23/11:** la tarjeta de ubicación (`LocationCard`/`LocationCardWeb`) gana «Abrir en Waze» junto a
  «Abrir en Maps» (`locationWazeLink` en `shared/src/sharedLocation.ts`); muestra `name`/`address` cuando
  vienen. La reusa, sin cambios de UI propios, el bot post de una ubicación forwardeada de WhatsApp
  (ver `bots-api-y-tarjetas.md`).
- **25/11:** una tarjeta «INFORME» de un canal de cliente lleva «Abrir informe» (web y APK, `BotCardView`); el mensaje le pasa su `clientRef`. Detalle en `obra-canal-cliente-y-tutoriales.md`.
- **25/11:** el visor de fotos y videos (`VisorDeFotos.tsx`) tiene fondo negro sólido, como WhatsApp (antes `bg-black/95` dejaba ver el chat).
- **27/11:** nota de voz a 3× en la web (el APK para en 2×) y su duración leída del archivo cuando el mensaje no la trae; una fila de tarjeta con `url` se abre al tocarla. Detalle en `chat-medios-y-archivos.md` y `bots-api-y-tarjetas.md`.
- **26/11 (web):** una foto, video, GIF o álbum llena su burbuja como WhatsApp Web (`PictureInBubble.tsx`, `photoBubbleStyle.ts`): 300 px de ancho (o lo que deje la burbuja en el celular), su forma entre 4:5 y 1,91:1 recortada con `object-cover`, 3 px de borde (`p-[3px]` en la burbuja). Sin texto, la hora y los checks van sobre la foto con un degradado; el video muestra su duración abajo a la izquierda. Un video de WhatsApp sin medidas toma la forma de su miniatura al cargar (antes salía como una tira angosta). El nombre, la cita y el texto conservan su margen.
- **25/10:** tocar un aviso abre el espacio, el mensaje y el hilo. Aviso de menciones fuera del canal.
- **28/10:** saltar a un mensaje lo mantiene en vista. En la web, el campo es de cada chat y guarda su borrador.
- **30/10:** atajos «:hug», confirmaciones de lectura apagables, temporales (24 h, 7 d, 90 d) y exportar chat (R31/10).
- **02–03/11 (plan 1, fluidez):** SQLCipher, chat frío pintado del disco, una fila nueva no redibuja las demás. José: «aún se siente tosco».
- **09/11:** ningún salto cae por `scrollToIndex out of range` (reporte `3921979f`).
- **11/11:** la cita del hilo nombra el original; un original borrado no se cita. Pegar conserva lo escrito (web).
- **13/11:** «Eliminar para mí» en todos mis dispositivos. «Reenviado». Hora en «Info». Incógnito solo lee.
- **13/11:** un admin del canal o del espacio borra para todos la tarjeta de una app.
- **16/11:** avisos: el teléfono suena con la web abierta; leer en otro lado apaga el aviso; todo mensaje que llega se guarda.

- **28/11** Hilo del APK: una respuesta de bot con `card` (p. ej. «Avance del pedido» con barra de
  progreso) o con `files` (álbum «N fotos y M video») se dibuja con `BotCardView` / `BotFilesAlbum`,
  como en el chat principal (`threadBotContentOf` en `app/src/chat/threadReply.ts`). Desde el 25/11
  (3d0af72a) la burbuja del hilo solo pintaba el texto de resumen. La web no tenía la falla.
- **12/12:** la pestaña Media del detalle muestra todo el chat desde el server, no solo lo cargado en la
  conversación (José: «solo se muestran algunas fotos y videos»). Ver `chat-medios-y-archivos.md`.
- **14/12:** reenviar copia el mensaje entero, no solo el texto (José 13/12: «reenvío alguna tarjeta a otro canal
  y no se reenvía, solo texto, y ni siquiera dice reenviado»). Causa: `reenvio.ts` copiaba solo `kind`, `body` y
  `media`; una tarjeta de app llegaba como su resumen y una encuesta, como una tarjeta sin datos. Ahora
  `forwardedCopyOf` (`shared/src/forwardedCopy.ts`, motor puro) decide la copia y el server la guarda con
  «Reenviado»:
  - Texto, foto, video, audio, archivo, PDF y sticker: el mismo `media` (mismo `mediaId`, sin volver a subir).
    Un álbum conserva su id: varias fotos reenviadas juntas se agrupan otra vez.
  - Tarjeta de app (`card`) y su álbum (`files`): la misma tarjeta, sin `actions` ni `command` en sus filas.
    Esos botones llaman a la app del chat original (un informe abre con los permisos de su espacio). La copia
    agrega la línea «Sus botones funcionan solo en el chat original.». `clientRef`, `sharedBy` y `prospect` no
    viajan.
  - Ubicación: el punto, nombre y dirección; nunca el seguimiento en vivo del original.
  - Contacto: el mismo contacto.
  - Encuesta, evento, recordatorio, lista y deuda viven en su chat: llegan como texto con su resumen y dónde
    responder («Se vota en el chat donde se creó.»).
  - No se reenvían: zumbido, guiño, aviso del grupo, mensaje secreto, borrado o vacío.
  - Clientes: la pulsación larga ofrece «Reenviar» con `forwardsByReference` (tarjeta, ubicación y contacto sin
    texto también). El APK manda varios elegidos de a uno y en orden (`ForwardScreen.sendTo`). La web también
    desde el 14/12 (ver abajo).
  - «Reenviado» también en stickers (APK y web) y notas de voz (web); burbujas, tarjetas, ubicación y contacto
    ya lo tenían.
  - Tests: `shared/src/forwardedCopy.test.ts` (cada tipo), `accionesDeMensaje.test.ts` (plan en orden),
    `server/src/reenvio.test.ts` (tarjeta, ubicación, contacto, encuesta, sticker y zumbido).
- **14/12 (web):** José aprobó cerrar los dos huecos que dejó el arreglo del reenvío. «Reenviar» solo listaba los
  chats personales: no se podía pasar una tarjeta de un canal a otro. Ahora lista el espacio abierto, los personales y
  los otros espacios, agrupados y con buscador. Y hay selección múltiple («Seleccionar» en el menú, shift-clic para un
  rango) que manda varios juntos y en orden, como el APK. Solo `web/`.
  - Tests: `reenviar/forwardTargetGroups.test.ts` (grupos, orden, búsqueda sin tildes, frecuentes, canal compartido
    una vez, secretos fuera), `seleccion/messageSelection.test.ts` (clic, rango, álbum, lote ordenado, qué se elige),
    `reenviar/forwardTo.test.ts` (orden por destino, «Tú» nuevo, corte en el primer rechazo).
- **06/12:** «Reenviar» desde el visor de fotos y videos, en el APK y la web (José: abría una imagen y no podía
  reenviarla). Misma regla que la pulsación larga: `viewerForwardSteps` en `shared/src/accionesDeMensaje.ts`.
- **15/12:** Rediseño One UI de la lista de chats (lote 1, APK y web). Personal: buscador en píldora, chips con
  borde (el activo relleno de tinta), «Archivados» en su tarjeta, las filas en una tarjeta redondeada y «Marcar todo
  como leído» de 13 px. El lápiz pasó a ser el botón redondo junto a la barra de abajo (`NewChatRoundButton`). La
  lista informa su scroll para plegar «Chats». Detalle en `plataforma-espacios-y-canales.md`.
- **15/12 (noche):** la cabecera ya no salta. En la lista personal, «Chats», el buscador y «Leer todo» van en el
  encabezado de la `FlashList` (animada, `useAnimatedScrollHandler`) y se desplazan con ella; la barra de selección y
  la cabecera de Archivados quedan fijas arriba. En la web la barra compacta entra con un fundido que sigue al
  scroll.
- **15/12 (noche):** al volver a la app y al reconectar, los avisos nativos de chats ya leídos en otro lado se quitan
  (`chat/noticeSync.ts`, `reconcileNotices`), y tras limpiar un aviso el resumen del grupo se reconstruye cuando
  Android ya aplicó la cancelación (`settleNoticeSummary`). Detalle y cadena de causa en `plataforma-avisos-push.md`.
- **16/12:** paleta del prototipo One UI en los dos modos (detalle en `plataforma-ajustes-tema-disposicion.md`). El lápiz
  redondo, el micrófono, «Enviar» (chat e hilo) y los contadores y puntos de no leídos usan el token `badge`/`on-badge`
  (`#6a45d9` en claro, `#8b6cf0` con blanco en oscuro), no `primary`: en oscuro el acento es un lila claro para texto.
  En la web, los chips de filtro de la lista personal (`FiltrosDeLaLista`) son los `.fc` del prototipo, como los del APK:
  el activo relleno de tinta, los demás con borde; la cuenta en el acento.
- **16/12 (líneas y tamaños, José):** las filas de la lista llevan la línea fina del prototipo entre una y otra, desde donde empieza el
  texto (`ROW_LINE_CLASS` en el APK, `ROW_LINES` en la web), el nombre en negrita de 16, la foto de 48 y, en la web, la vista
  previa de 14, la hora de 12 y el contador de 22 (`FilaDeChat.tsx`, `ChatListScreen.tsx`, `phoneListLayout.ts`).
- **16/12:** las respuestas «Solo tú lo ves», el panel «/» y el comando elegido son tarjetas propias sobre la barra. En la web salieron de la tarjeta común (`OverTheBar`). Detalle: `bots-comandos-formularios-y-horarios.md`.
- **16/12:** «Ver PDF» en la tarjeta de una app abre el visor en el toque, sin pasar por el panel «Solo tú ves esto»:
  `BotCardView` pasa a `runLine` las palabras del botón. La regla y los casos están en `bots-api-y-tarjetas.md`.
- **16/12 (barras unificadas, José: «arreglar lo mismo en diferentes escenarios no debería ser así»):** había cuatro campos con sus botones en el APK y tres en la web. Ahora hay uno por plataforma (`writingBar/`). `useThreadField.ts` se borró. De paso: con «Atrás» el teclado se oculta y el campo conserva el foco, así que escribir en él desde la app ya no reabre el teclado; en la web, un texto puesto por la app deja el cursor al final, Enter en medio de una palabra del IME no envía y Escape sobre las sugerencias solo las cierra a ellas.
- **16/12 (motion en la web):** la cabecera del chat se pliega con el scroll (`motion/headerFold.ts` escribe variables CSS en `[data-chat-fold]`, sin render; con alguien escribiendo, la línea se ve entera). El texto enviado vuela del campo a su lugar (`motion/sendFlight.ts`: una copia de la burbuja sobre la barra, la fila espera oculta) y los mensajes de arriba suben en vez de saltar, también cuando escribe otra persona (`motion/useArrivalMotion.ts`). No vuelan un enlace, una respuesta con cita, fotos, un comando ni el formato Slack. Con movimiento reducido nada vuela. Desde el 22/12 la fila pendiente se dibuja en el mismo toque desde la memoria (`local/justQueued.ts`), sin esperar a IndexedDB (100-600 ms con el campo ya vacío).
- **18/12 (está escribiendo, José 17/12: «como lo muestra Claude Code»):** quien escribe sale al final de la conversación, donde caerá su mensaje: su foto (hasta tres en un grupo) y tres puntos que giran como un anillo visto de costado (`shared/typingOrbit.ts`: un punto a los 200 ms, se abre en tres en 200 ms, cada vuelta 590 ms; tope de unos 43 s y después quietos). La fila abre su alto en 160 ms y se va en un cuadro cuando llega el mensaje; quien lee arriba no se mueve. La cabecera lo sigue diciendo. APK `typing/TypingRow.tsx` (pie de `ListaDeMensajes`, no en una ventana de mensajes viejos), web `typing/TypingRow.tsx`. Con movimiento reducido, los puntos quietos. En el hilo no hay fila: el socket no avisa quién escribe en un hilo. E2E local (18/12): `scripts/e2eMotion.ts` en el arnés de Dali (`/motion/typing`, `/motion/card`, `E2E_LILA_DELAY_MS`), probado en el emulador y en la web; en la web la lista sigue a la fila cuando termina de abrirse (`onOpened`).
- **18/12 (abrir un canal en el divisor, José 17-18/12, video de #planta):** el divisor de no leídos va justo debajo de lo que flota arriba de la lista (se mide la banda; `dividerPlacement` en `divisorNoLeidos.ts`). Al 15 % de la pantalla, el primer no leído quedaba debajo de «Ponme al día». Lo que la lista puso lejos del final no se pega al final al asentarse si todavía no hubo un evento de scroll (`settle` en `finalDeLaConversacion.ts`), y el autoscroll propio de FlashList (`autoscrollToBottomThreshold`) solo está encendido mientras la lista sigue el final. Las dos vías podían llevar la lista del divisor al final cuando una foto terminaba de cargar. El salto del video no se reprodujo en el arnés (55 no leídos, 11 fotos con y sin tamaño, segunda página, llegadas en vivo): el arreglo cierra las dos vías que lo permiten. Con más no leídos que una página (55 y una página de 50), el divisor caía en la primera fila cargada y, si la página anterior llegaba después de mostrarse, la lista quedaba arriba del todo: ahora ese divisor es provisional (`dividerIsFinal`) y la lista vuelve al divisor real cuando llega la página. Arnés: `/motion/photos` y `&pin=1` en `scripts/e2eMotion.ts`.
- **16/12:** al grabar una nota de voz el campo sale de la pantalla y vuelve con lo que hay escrito en ese momento (`mountToReturn`). Antes volvía con el último texto que había puesto la app, ya enviado, y podía abrir el teclado.

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `fl6-conversacion` | Implementado (referencia) | FL6 ✅ 17/10 y auditoría FL13d (§48.2 del spec) |
| `chat-grupo`, `multimedia-emojis` | Implementado (referencia) | §48.2: avatar al pie del último mensaje del bloque |
| `fm-app-seleccion` | Implementado | `app/src/chat/FranjaDeFijados.tsx` |
| `fm-app-duracion` | Implementado | `app/src/chat/HojaDeFijarMensaje.tsx` |
| `fm-web-fijado` | Implementado | `web/src/chat/FranjaDeFijados.tsx` |
| `f1-app-reacciones` | Implementado | `reacciones/BarraDeReacciones.tsx`, `PastillaDeReacciones.tsx` |
| `f1-app-quien-reacciono` | Implementado | `reacciones/HojaDeReacciones.tsx` |
| `f1-app-reenviar` | Implementado | `reenviar/ForwardScreen.tsx` |
| `f1-app-fijados` | Implementado | `FranjaDeFijados.tsx`, `fijados/ListaDeFijados.tsx` (app y web) |
| `f1-app-info-fijados` | Implementado | `descripcion/DescripcionDelGrupo.tsx`, `fijados/TarjetaDeFijados.tsx` |
| `f1-web-reacciones-reenviar` | Implementado | `reacciones/BotonDeReaccionar.tsx`, `reenviar/DialogoReenviar.tsx` |
| `f1-web-info-fijados` | Implementado | `web/src/chat/info/DescripcionDelChat.tsx` |
| `e-17-menciones-sugerencias-*` | Implementado | `SugerenciasDeMencion.tsx` (app y web), `shared/src/menciones.ts` |
| `s-01-grupo-formato-slack` | Solo con «grupos como lista» (25/11) | `FlatMessageRow.tsx`, `shared/src/flatLayout.ts`, `GroupsAsListSetting.tsx` |

La banda «Ana respondió en un hilo · Ver» no tiene diseño de Stitch (decisión propia, 16/11).

## 6. Pendientes y deuda conocida

- **16/12:** al abrir los emojis sin teclado, una vez de ocho en el emulador la lista subió unos 40 dp de menos y la barra tapó parte del último mensaje. No se pudo repetir; mirar `useScrollConTeclado.tsx › useFollowLift`.
- **Web sin búsqueda de mensajes.** La lupa dice «Buscar (próximamente)». Verificado en código (`web/src/chat/Conversation.tsx`).
- **Web sin programar mensajes.** No hay UI ni llamada a `/api/chats/:id/schedule`. Verificado en código.
- **Web no abre chats secretos.** Muestra el aviso de usar el teléfono. Verificado en código.
- **Destacados no funciona en chats secretos.** Verificado en código (`destacadosRoutes.ts`).
- **Avisos que requieren APK nuevo:** que el toque abra el mensaje o hilo exacto, apagar el aviso con la app cerrada, llevar el texto en el toque. Según spec (§«Avisos… José 16/11»).
- **Aviso con datos lentos sin verificar** en el teléfono de José (APK 0.1.189). Según spec.
- **«:hug» no se prueba con Metro:** el `import()` diferido de la tabla no resuelve en el monorepo; el bundle de producción sí. Según spec (17/11).
- **Punto del riel en dos espacios sin E2E de navegador** (11/11). Según spec.
- **Editar el último mensaje en un chat de espacio:** la lista del espacio tampoco escucha `msg.edited` (web y APK). La vista previa queda con el texto viejo hasta recargar. Verificado en código (03/12), sin arreglar.
- **Borrado en la lista de un espacio sin E2E** (03/12): el server de desarrollo usa la base de producción. Probado con unitarias de `applyLiveChatEvent` y tipos de web y APK.

## 7. Pruebas

**Unitarias (shared):** `listaEnVivo` (incluye `applyLiveChatEvent`, 03/12), `accionesDeMensaje`, `editarMensaje`, `eliminarMensaje`, `mensajesFijados`, `textoDelFijado`,
`destacados`, `reenvio`, `menciones`, `mentionCandidates`, `emojiShortcode`, `acuses`, `escribiendo`, `disappearing`,
`busquedaDeMensajes`, `chatExport`, `enlaces`, `vistaPrevia`, `mensajeLargo`, `messageWindow`, `sync`,
`conciliarMensajes`, `almacenDeMensajes`, `outbox`, `messageTarget`, `textoDelComposer`, `composerField`, `emojiRecents`, `reacciones`, `reports` (todos `shared/src/*.test.ts`).

**Server:** `editarMensaje`, `hiddenMessages`, `readReceipts`, `acusesDelChat`, `readAll`, `destacados`, `deletePinned`,
`deleteAppCard`, `reenvio`, `scheduledMessages`, `disappearingMessages`, `typingRelay`, `chatExportRoutes`,
`vistaPrevia`, `vistaPreviaPorSitio`, `vistaPreviaRoutes`, `chatNotifications` (`server/src/*.test.ts`); denuncias en `server/test/reports.test.ts`.

**APK:** `divisorNoLeidos`, `messageWindowRows`, `messageCells`, `hiddenRows`, `disappearSetting`, `readElsewhere`,
`borradores`, `burbuja`, `gestoDeRespuesta`, `linkPreviewCache`, `programados`, `rowKindsDeleted`, `editedMessage`,
`acuseVivo`, `anchorAfterJump`, `scrollSafely`, `paginacion`, `sonarPorMensaje`, `barraDeSeleccion` (`app/src/chat/*.test.ts`).

**Web:** `MenuDelMensaje`, `useAccionesSobreMensajes`, `Composer`, `composerInsert`, `chatDrafts`, `acuseDeLeido`,
`FranjaDeFijados`, `useFijarEnLaWeb`, `TarjetaDeEnlace`, `SugerenciasDeMencion`, `useMencionesDelCampo`,
`useMentionCandidatesWeb`, `useOutsideMentionsWeb`, `useWithoutDisappeared`, `useMessageWindow`,
`dialogoEliminar.appCard`, `destacados/destacados`, `info/ExportChatRow`, `info/DisappearingRow`, `copiarTexto`.

**Maestro:** ninguno propio de mensajes. `app/.maestro/multiseleccion.yaml` es de la lista de chats.

- **`hasLink` (José 18/12).** Junto a `isOnline` (que sigue gobernando la recuperación del socket), `hasLink` dice si hay enlace sin mirar la validación de Android; lo usan los formularios y Despachos sin señal.
- **Canal de cliente sin señal en la web (22/12).** `Conversation.tsx` pasa el usuario a `useClientsOfChannelSpace`, que lee los clientes guardados, así que el canal conserva su ícono y sus pestañas. «Servicios» se abre también sin token en memoria (arranque en frío sin señal): el servicio responde desde lo guardado.

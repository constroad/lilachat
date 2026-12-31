# As-is · Llamadas (1:1, grupales, video, enlaces e historial)

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`.

> Fecha de corte: **19/11/2026**. Fuentes: código de `main`, `git log` desde el 06/10,
> `specs/ARCHITECTURE.spec.md` (§62, §95, §106, §109, §148, §153, §154, §159),
> `specs/AS-IS-0.1.170.spec.md` (13/11 noche, APK 0.1.183) y `design/stitch/INVENTARIO.md`.

## 1. Qué es

Llamadas de voz y video de Lilachat, con WebRTC entre los dispositivos. El server solo
reparte señales (es un «cartero»); los medios van directo o por TURN.

- **1:1** (`call.*`): chats de dos personas, nunca un chat bloqueado.
- **Grupales** (`groupcall.*`): grupos y canales, malla de hasta 4 (`GROUP_CALL_MAX`).
  Nunca un chat secreto. Es un protocolo aparte para no tocar la 1:1.
- **Llamada programada** y **enlace de llamada**: solo en chats de dos.
- No hay servidor de medios (SFU). No se graban llamadas.

## 2. Qué hace hoy

### 1:1

- Ofrecer, sonar, contestar, rechazar, colgar. Timbre de 30 s (`CALL_TIMEOUT_MS`) y
  45 s para conectar (`CALL_CONNECT_TIMEOUT_MS`, `shared/src/call.ts`).
- La oferta se guarda en memoria mientras suena (`server/src/llamadas.ts`): quien
  conecta en ese tiempo (por ejemplo, al tocar el push) la recibe con sus candidatos ICE
  (hasta 40). Un reinicio del server corta la llamada.
- Contestar en un dispositivo corta el timbre en los demás (`contestada-en-otro`).
- **Timbre huérfano (José 17/11).** José llamó a Wilson: le salió «no contestó» y la pantalla
  de Wilson siguió en llamada; al rellamar, «está en otra llamada». El server se reinició 14 veces
  ese día y el timbre vive en memoria. Tres arreglos:
  - Al vencer el timbre en el server, todos los miembros reciben `call.end` con
    `motivo: 'sin-respuesta'` por socket, no solo el push que apaga la pantalla nativa.
  - Al conectar, el server manda `call.ringing { chatIds }` (vacío también). Un teléfono que
    sigue sonando en un chat que no está en la lista la da por terminada (`isStaleRing`).
  - Una oferta nueva en el chat que todavía suena reemplaza al timbre viejo, en vez de
    responder «ocupado» (`incomingOfferAction`, motor en `shared/src/call.ts`, APK y web).
- **La misma oferta otra vez no tumba la llamada (José 19/11, videollamada a Araceli).** Al
  reconectar, el server vuelve a mandar la oferta del timbre. El arreglo del 17/11 la tomaba como
  oferta nueva: cerraba el peer a mitad de «Contestar» y la llamada moría al instante (Telegram:
  `call.ice.buffer`, «Peer Connection is closed»). Ahora:
  - La misma oferta (mismo SDP) se ignora. Cualquier oferta mientras se contesta (`answeringAt`)
    también. Solo una oferta distinta, sin contestar, reemplaza al timbre.
  - Un timbre que se está contestando nunca es «huérfano» (`isStaleRing`).
  - Los candidatos en cola dejan de aplicarse si el peer se cerró, y eso no se reporta como error.
- **Bloquear el teléfono o cambiar de app ya no corta la llamada (José 19/11).** «Cuando la
  pantalla se bloquea o cambio de app se corta la llamada; no he colgado». Ya había pasado.
  - **Causa (código):** una llamada contestada no tenía cómo recuperarse. Al perder el camino
    de red, ICE pasaba a `failed` y la app colgaba al instante (`call.end` «desconectada»);
    con `disconnected`, a los 30 s. Nadie reiniciaba ICE (cero `restartIce`/`iceRestart` en
    APK, web y shared). Bloquear o salir de la app puede cambiar o dormir la red del
    teléfono: el 22/10 ese mismo teléfono cortó la descarga del APK al bloquearse.
  - **Descartado con el código:** el socket no se pausa en llamada (`pausaDelSocket`); el
    server no termina una 1:1 cuando un socket se cae; la OTA no recarga en llamada; el
    servicio «Llamada en curso» (`microphone`) existe desde el 18/10.
  - **Arreglo:** con la llamada ya conectada, `failed` se lee «Reconectando…», no «fallo».
    Quien llamó reinicia ICE con una oferta nueva (`call.restart` con `restartId`). El otro
    contesta (`call.restart.answer`) o, si detecta el corte él, le pide el reinicio
    (`call.restart` sin SDP). Solo ofrece quien llamó: nunca dos ofertas a la vez. Al volver
    el socket con la llamada reconectando, el reinicio se manda de nuevo. Una respuesta vieja
    no se aplica (`answersCurrentRestart`). Los candidatos esperan a que salga su oferta o su
    respuesta. Tope para rendirse al reconectar: 60 s (`RECONNECT_WAIT_MS`); sin haber
    conectado nunca, 30 s como antes.
  - Reglas puras en `shared/src/callRecovery.ts`; el flujo completo (oferta, respuesta,
    pedido, candidatos retenidos, medidas) en `shared/src/iceRestarter.ts`, el MISMO para APK
    (`app/src/calls/useIceRestart.ts`) y web (`web/src/calls/useWebIceRestart.ts`). Así una
    llamada APK↔web se recupera en los dos sentidos, llame quien llame. El server solo
    reenvía (`callSignalStep` → `relay`): un reinicio nunca suena, contesta ni termina.
  - **Diagnóstico:** `llamada-reconectada` (ms perdido y reinicios) y
    `llamada-perdida-sin-red` (se rindió) quedan en el diagnóstico de LilaStore.
  - **Nativo, para el próximo APK (rama local `feat/call-cpu-wake-lock`, fuera de `main`):**
    el servicio «Llamada en curso» toma un `PARTIAL_WAKE_LOCK` (tope 4 h) mientras dura la
    llamada. Hoy solo lo tiene el servicio de conexión, y solo con «Conexión permanente». No
    va a `main` todavía: con `runtimeVersion: fingerprint`, tocar el módulo nativo cambia la
    huella y la OTA del reinicio de ICE no llegaría a los teléfonos con 0.1.189.
- **Cada toque de la notificación se aplica una sola vez (19/11).** `Puente.emitir` guarda el
  toque 40 s como pendiente Y lo entrega en vivo. El proveedor volvía a leer ese pendiente en
  cada render (su efecto dependía de `aplicarAviso`, que cambia en cada uno): un «Colgar» de
  una llamada podía colgar la siguiente del mismo chat dentro de esos 40 s. Ahora
  `createNoticeTapInbox` (`app/src/calls/noticeTaps.ts`) lee el pendiente solo en el arranque
  en frío, y un toque entregado en vivo consume su copia pendiente. Solo JS: va por OTA.
- **APK con la app cerrada:** llamada entrante a pantalla completa con tono y «deslizar
  para contestar» (`DeslizarParaContestar.tsx`, módulo nativo `llamada-entrante`:
  `AvisoDeLlamada.kt`, `LlamadaEnCurso.kt`). Contestar o rechazar con el teléfono
  bloqueado usa un token corto del push, sin sesión.
- **Pantalla según el prototipo One UI** (José 16/12, `callScreen` de `out_o9/v5`), igual en los dos modos, con los tokens
  `call-*` (`plataforma-marca.md`):
  - **Voz:** degradado oscuro, la foto de 120 en el tono de la persona (`CallStage.tsx`), nombre de 28 y «02:14 · Cifrada»;
    botones de 64 con su nombre («Altavoz», «Silenciar», «Más»; la web no tiene altavoz) y colgar aparte, rojo, de 72.
  - **Video:** el otro llena la pantalla; barra flotante de 76 con micrófono, cámara, girar, compartir pantalla, más y colgar
    (`callControls`, puro con test); mi vista de 100×140 abajo a la derecha, con borde blanco.
  - **Emojis siempre a la vista** al contestar (`QUICK_CALL_EMOJIS`: 👍 👏 😂 🙏) junto a «Stickers». 🙏 se sumó al catálogo.
  - **Grupal:** los demás llenan la pantalla, cada uno sobre su color (`call-tile-1…4`), yo en la vista chica (`callStageOf`).
  - Con el teléfono de lado, la persona va a la izquierda y los controles a la derecha.
  - «Más» (`CallMoreSheet`, hoja de tarjetas): los siete efectos, altavoz en video, cancelación de ruido, «Enviar mensaje» y
    «Guiños y stickers». En la web solo la cancelación de ruido.
  - Sin «Teclado» (Obrix no marca números) y sin «Video» en una llamada de voz (pediría renegociar).
- Minimizar en una pastilla con reloj.
- Girar cámara frontal / trasera (`cameraSwitch.ts`); la vista propia sin espejo con la trasera.
- Apagar mi cámara no oculta la del otro (`cameraOn` aparte, 13/11).
- Guiños y stickers dentro de la llamada (`call.reaction` con `key`). Sin ack en 4 s:
  «{nombre} no lo recibió. Puede que tenga que actualizar Obrix.».
- Cancelación de ruido encendida por defecto, recordada por persona
  (`shared/src/callAudio.ts`). APK: claves `goog*`; web: las estándar.
- **Compartir pantalla:** web en videollamadas con cámara (`getDisplayMedia`); APK desde
  0.1.175 con servicio `mediaProjection` (`screenShare.ts`, `useScreenShare.ts`).
- **Ventana chica (PiP, APK 0.1.183):** una videollamada se achica al salir de la app
  (`pip.ts`, `Pip.kt`, plugin `withCallPictureInPicture`). Se dibuja `PipCallView`. El
  servicio «Llamada en curso» pasa a `microphone|camera` en video.
- **Minimizada, la videollamada no se achica (José 02/12).** «Cambio de pantalla para ver un
  archivo para enviar o leer un mensaje y se corta la llamada». En el emulador (Android 15,
  0.1.193) ninguna llamada de voz ni de video se cortó al minimizar, leer el chat, abrir el
  selector de documentos o de fotos, ni al salir a otra app. Lo que sí se probó en video:
  el selector que abre la propia app dispara `onUserLeaveHint`, Android achicaba TODA la app
  (con el chat, no `PipCallView`) y al cerrar el selector la mandaba atrás (`TO_BACK`). La
  llamada seguía, escondida: parecía cortada. Ahora `wantsPip(state, video, minimized)` solo
  arma la ventana chica con la pantalla de la llamada al frente. Solo JS: va por OTA.
  - **Sin reproducir en voz:** queda medir en el teléfono de José con `adb logcat`. En la
    prueba, otro teléfono de la cuenta contestó, quedó mudo y no respondió al reinicio de
    ICE; la web se rindió a los 60 s (`desconectada`). Apunta a un teléfono que congela la
    app de fondo, sin prueba. La misma tarde, contestando en el emulador (voz, video y
    desde el aviso) tampoco se cortó: servicio `microphone` en primer plano, proceso sin
    congelar. Si Android rechaza arrancar el servicio «Llamada en curso», el error ya no se
    traga: `llamadaNativa.enCurso` lo devuelve y sale como `call.service` en el diagnóstico.
- **La llamada de voz también se achica a la ventana chica (José 02/12).** «Si lo corregiste en
  video, ¿por qué no aplicas el mismo patrón?». Con la videollamada en la ventana chica la app
  sigue en pantalla y el teléfono no la duerme; la de voz quedaba de fondo y en su teléfono se
  cortaba al abrir otra app. `wantsPip(state, minimized)`: toda llamada contestada con su
  pantalla al frente. `PipCallView` dibuja, en voz, el nombre y el reloj.
- **La ventanita se ve entera (03/12).** En su teléfono la llamada aguantó al abrir otra app,
  pero la ventanita mostraba un recorte de la app («Dispositivos», o la esquina de la pantalla de
  llamada). `useWindowDimensions` no se achica en la ventanita: RN dibuja la vista chica pero sigue
  informando el tamaño del teléfono, así que `PipCallView` nunca salía. Ahora el proveedor mide
  su propia vista (`onLayout` de una capa invisible) y con eso decide `isPipWindow`.
- **La pantalla no se apaga en ninguna llamada, de voz o de video (José 01/12).** «Mi teléfono
  está a 15 segundos, se bloquea la pantalla y se cuelga la llamada». La videollamada ya la
  sostenía desde el 04/11; la de voz no. `callHoldsScreen(state)` vale de «llamando» a
  «terminada», sin mirar el video. Las grupales la sostienen mientras dure. APK con
  `useCallScreenHold` (`expo-keep-awake`, etiqueta `call`), web con `useScreenWakeLock.ts`.
  Sin sensor de proximidad: pegado a la oreja la pantalla sigue encendida. El arreglo de
  fondo es el `PARTIAL_WAKE_LOCK` nativo (rama `feat/call-cpu-wake-lock`, próximo APK).
- **Renovar la sesión ya no corta una llamada contestada (03/12).** En el emulador (build de
  desarrollo, sesión recién iniciada) contestar con «Contestar» del aviso cortó la llamada a los
  2 s: el peer se cerró sin `call.end` y el otro quedó en «Reconectando…». Volver adelante renueva
  el token (`renewIfDue`; tras arrancar, la primera vez siempre). Con el token nuevo,
  `useProfileGate` volvía a «checking» si el teléfono no recordaba el perfil completo en memoria
  (pasa en la primera sesión tras ingresar). `App.tsx` tapaba entonces todo con la pantalla de
  carga y desmontaba la sesión, con `ProveedorDeLlamadas` adentro: su limpieza cerraba el peer.
  Ahora un token renovado de la MISMA persona conserva la última respuesta del perfil mientras se
  vuelve a preguntar (`profileAnswerOnNewToken`, `shared/src/profile.ts`). Solo JS: va por OTA.
  Evidencia: tres registros de push en 11 s tras contestar (montaje de nuevo), no se reprodujo
  con el perfil ya recordado. Un colgado de video que no llegó al otro (02/12) no se reprodujo
  el 03/12 (tres colgados llegaron); sigue abierto.

### Grupales

- Sala por chat en memoria (`server/src/groupCalls.ts`). Motor puro
  `shared/src/groupCall.ts` (`joinGroupCall`, `leaveGroupCall`, `gridOf`, `groupCallBanner`).
- Malla: el que entra ofrece a todos los que ya están. Un participante = un socket.
- El server solo reparte señales entre dos personas de la misma sala.
- Eventos: `groupcall.join` (ack con `peers` y `names`), `groupcall.leave`,
  `groupcall.signal {to, kind}`, `groupcall.get`, `groupcall.reaction`,
  `groupcall.reaction.ack`. Hacia los clientes: `groupcall.state`, `groupcall.ring` (cuando
  la sala nace, con `chatName`), `groupcall.left`. Código: `server/src/groupCallSocket.ts`.
- En el chat: franja «Videollamada en curso · N personas · Unirse».
- **Al nacer suena como una 1:1 (José 17/12).** En la app, pantalla completa con tono, Rechazar y
  deslizar para contestar (`GroupRingScreen`, `useGroupRinging`), 30 s. En la web, la tarjeta con
  Ignorar / Unirse.
- **Con el teléfono bloqueado o la app cerrada**, el server manda un push solo-datos
  (`server/src/groupCallPush.ts`) y el módulo nativo de la 1:1 enciende la pantalla. El aviso lleva
  `chatId = group:<chatId>` (`groupCallNoticeId`): así la app sabe que el toque es de una grupal
  (`groupNoticeStep`). Solo lo recibe quien declara `llamada-grupal-nativa`; los demás, el aviso
  común y solo sin conexión. Deja de sonar en los teléfonos de quien entra, y en todos cuando la
  sala queda vacía. Rechazar es solo de ese teléfono. Silenciar el grupo no calla la llamada.
- **La app vuelve detrás del bloqueo solo cuando algo terminó** (`useLockRelease`, 1:1 y grupal). Hasta
  el 17/12 también lo hacía al arrancar: con la app cerrada, la pantalla se encendía y se apagaba al
  segundo, antes de que llegara la llamada.
- Mientras llega la llamada que abrió la app se ve «Cargando la llamada…» y no la lista de chats
  (`NoticeCover`, hasta 8 s, 1:1 y grupal).
- Quien abre por el aviso pide la sala con `groupcall.get`, que trae `chatName` y `names`.
- Cuadrícula de hasta 2×2 con el nombre de cada uno; minimizada, la misma pastilla.
- Guiños, stickers y girar la cámara también en grupales (29/10).

### Línea en el chat e historial

- Cada llamada deja una línea de sistema (`kind: 'system'`, evento `llamada`): «Llamada
  perdida», «Llamada sin respuesta», «Llamada de voz · 02:13», «Videollamada grupal ·
  3 personas · 02:30». Valor compacto `voz|video:<seg>[:gN]` o `perdida`
  (`shared/src/registroDeLlamada.ts`). La frase la arma cada cliente según quién mira.
- **Pestaña «Llamadas»** (APK desde el 16/12, prototipo `callsList`; web desde el 21/10):
  `app/src/calls/CallsScreen.tsx` y `web/src/calls/CallsDialog.tsx`, con Todas · Perdidas ·
  Programadas. Lee `GET /api/calls/history` (las de todos mis chats, personales y de mis
  espacios) y `GET /api/agenda/events` (las programadas son eventos con `call`). La línea
  («Entrante · 4 min», «Perdida», «Videollamada · 6 personas»), el filtro y el orden salen de
  `shared/src/callHistory.ts` y `callFilters.ts`. El botón de la fila devuelve la llamada con la
  misma clase; un grupo abre su llamada grupal (`isGroupCall`). «Unirme» sale solo mientras la
  programada admite entrar. El APK la guarda en `callsCache` (se borra al cerrar sesión) y la
  vuelve a leer al volver a la pestaña o a la app, al terminar una llamada y al deslizar; sin
  consultas periódicas. No hay botón de llamada nueva: se llama desde un chat o el Directorio.
  **Forma validada (31/12):** una respuesta 2xx sin la lista `calls` (`callLinesOf`, shared)
  o sin `events` es un fallo, no una página: no se guarda en `callsCache` ni en disco, el APK
  la reporta a LilaStore con su forma (`origin: llamadas`, solo las claves, nunca el
  contenido) y muestra «No se pudieron cargar». Una copia ya guardada a la que le falta una
  lista se dibuja vacía y se vuelve a pedir una vez (`drawableCallsPage` en `callList.ts`).
  La web aplica la misma validación en `CallsDialog`.
- Devolver una llamada perdida: opciones en la línea y recordatorio personal (21/10).

### Programada y enlace

- **Programar llamada** (menú de la cámara, APK y web): un evento con `call: { video }`.
  Avisa a los dos 5 minutos antes. «Unirse a la llamada» desde 10 min antes hasta 1 h
  después (`callJoinState`, `shared/src/scheduledCall.ts`). 400 en un grupo.
- **Enlace de llamada:** `POST /api/chats/:chatId/call-link` →
  `https://lilachat.constroad.com/llamada/<chat>-<v|a>-<firma>` (HMAC, no se guarda).
  `GET /api/call-links/:token` lo valida: solo miembros (403 con motivo); alterado, 404.
  APK: App Links `pathPrefix /llamada`, pregunta «¿Llamar a …?». Web:
  `CallLinkFollower.tsx`, `pendingCallLink.ts` (espera al ingreso, aguanta un 401).

### Red (ICE)

- `GET /api/calls/ice` → servidores ICE. El server pide credenciales efímeras a
  Cloudflare TURN (`server/src/turnCredentials.ts`). Si falla, cae a STUN
  (llamada solo en redes que se ven). Las credenciales nunca van fijas en el APK.

### Superficies

- **APK** (`app/src/calls/`): `ProveedorDeLlamadas.tsx` (llamadas de la sesión),
  `useCall.ts`, `CallScreen.tsx`, `CallStage.tsx`, `CallControls.tsx`, `CallReactions.tsx`,
  `PipCallView.tsx`, `llamadaNativa.ts`, `estadoDeMedios.ts`, `noiseSuppression.ts`,
  `tonoDeLlamando.ts`, `iceServers.ts`, `useCallScreenHold.ts`, `useIceRestart.ts`; grupales en
  `app/src/calls/group/` (`useGroupCall.ts`, `GroupCallScreen.tsx`, `useGroupReactions.ts`,
  `groupCallView.ts`). Módulo nativo `app/modules/llamada-entrante`.
- **Web** (`web/src/calls/`): `CallProvider.tsx`, `useWebCall.ts`, `callPeer.ts`,
  `CallOverlay.tsx`, `callParts.tsx`, `CallMoreMenu.tsx`, `CallReactions.tsx`, `CallsDialog.tsx`,
  `callTones.ts`, `useScreenWakeLock.ts`, `useWebIceRestart.ts`, `CallLinkFollower.tsx`, `pendingCallLink.ts`;
  grupales en `web/src/calls/group/` (`useWebGroupCall.ts`, `GroupCallOverlay.tsx`).
  `web/src/socketTurn.ts`.
  El aviso de llamada entrante con la pestaña detrás lleva la silueta `icons/badge-96.png` como ícono chico (17/12).
- **Server:** `socket.ts` (relevo `call.offer`, `call.answering`, `call.answer`,
  `call.ice`, `call.end`, `call.reject`, `call.restart`, `call.restart.answer`, `call.reaction`), `llamadas.ts`,
  `cicloDeLlamada.ts`, `callRoutes.ts` (`POST /api/calls/rechazar`,
  `POST /api/calls/answering`, `GET /api/calls/history`, `GET /api/calls/ice`),
  `callHistory.ts`, `callLinks.ts`, `groupCalls.ts`, `groupCallSocket.ts`,
  `turnCredentials.ts`.
- **Shared:** `call.ts`, `callMedia.ts` (motor de medios común desde 22/10),
  `callRecovery.ts` e `iceRestarter.ts` (reinicio de ICE, 19/11), `callAudio.ts`,
  `callReactions.ts`, `callHistory.ts`, `groupCall.ts`, `registroDeLlamada.ts`,
  `scheduledCall.ts`.

### Dependencias

Cloudflare TURN (credenciales efímeras). Push FCM para el aviso con la app cerrada. No
depende de Portal ni de Inframaq.

## 3. Diferencias APK vs web

| Tema | Web/PWA | APK |
| --- | --- | --- |
| Entrante con la app cerrada | Aviso del navegador | Pantalla completa nativa, deslizar para contestar |
| Pestaña «Llamadas» | Columna de la lista o ventana completa | Pestaña de la barra (16/12) |
| Compartir pantalla | `getDisplayMedia` | Servicio `mediaProjection` (desde 0.1.175) |
| Girar cámara en grupal | Pista nueva en cada sender | `applyConstraints` sobre la misma pista |
| Ventana chica | — | PiP nativo (0.1.183) |
| Cancelación de ruido | Restricciones estándar | Claves `goog*` de libwebrtc |
| Pantalla encendida | `useScreenWakeLock` | Servicio en primer plano |

## 4. Historia reciente (06/10 – 17/11)

- **17/10** La llamada suena fuera del chat; entrante a pantalla completa con la app
  cerrada; línea en el chat.
- **18/10** La llamada no se corta al cambiar de app; la contestada desde el aviso recibe
  los ICE.
- **20/10** El teléfono recibe siempre el aviso aunque figure conectado. Tono de llamando.
- **21/10** Devolver una llamada perdida.
- **22/10** Motor de medios compartido; la web hace y contesta llamadas; «Llamadas» en el
  riel web; llamada programada y enlace de llamada.
- **23/10** Girar la cámara; guiños y stickers en la llamada.
- **28/10** Mi cámara vuelve a verse; contestar bloqueado ya no corta; controles como
  WhatsApp, minimizar, efectos, aviso de guiño no recibido.
- **29/10** Llamadas grupales (malla de 4) en APK y web; cancelación de ruido; compartir
  pantalla en la web; guiños y girar en grupales.
- **30/10** APK 0.1.175: compartir pantalla en el teléfono.
- **04/11** Videollamada sin bloqueo.
- **11/11** Traza de la llamada para diagnóstico.
- **13/11** Apagar mi cámara no oculta la del otro.
- **14/11** APK 0.1.183: PiP y cámara viva de fondo.
- **17/11** Timbre huérfano: `call.end` al vencer, `call.ringing` al conectar y la oferta
  nueva del mismo chat reemplaza la vieja. Sin probar entre dos teléfonos.
- **19/11** La oferta repetida al reconectar ya no reemplaza el timbre ni corta al contestar.
- **19/11** Bloquear o cambiar de app ya no corta: reinicio de ICE en el APK (OTA) y en la
  web, relevo en el server; `PARTIAL_WAKE_LOCK` del servicio de llamada en una rama para el APK siguiente. Sin probar
  entre dos teléfonos.
- **01/12** La llamada de voz también mantiene la pantalla encendida (OTA y web).
- **02/12** Minimizada, la videollamada ya no se achica al abrir un selector o un archivo (OTA).
- **02/12** La llamada de voz también pasa a la ventana chica al salir de la app (OTA).
- **31/12** La pestaña «Llamadas» caía en «Algo se rompió en esta pantalla» (teléfono de José,
  OTA 6b44671b, 3 veces en 7 s): una página con `scheduled` y sin `calls` entraba a la caché
  porque `fetchCalls` confiaba en la forma del 2xx (`jsonCall` da `{}` con un cuerpo vacío, a
  propósito, por los 204). Quedaba fresca 30 s y en disco, y «Reintentar» volvía a caer sobre
  ella. Ahora la forma se valida al recibir y al dibujar.

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| c-02 videollamada controles | Reemplazado por el prototipo One UI (16/12); «Agregar persona» quedó diferido | `callBarLayout.ts`, `CallControls.tsx` |
| c-03 más opciones | Implementado | `CallMoreMenu.tsx`, `noiseSuppression.ts` |
| `llamada-voz.png`, `video-llamada.png` | Diseños viejos de referencia, sin auditoría registrada | — |

## 6. Pendientes y deuda conocida

- **Sin probar:** audio y video reales entre dos teléfonos en una grupal; la E2E usó
  `scripts/demo-group-call.ts`, que solo firma señales (según spec §159).
- **Sin confirmar en un teléfono real:** que la videollamada ya no se corte al cambiar de
  app con el PiP y el servicio de cámara (según as-is 0.1.170), y el reinicio de ICE del
  19/11 entre dos teléfonos (bloquear, cambiar de app, pasar de wifi a datos).
- Grupales: sin servicio «Llamada en curso»: con la app de fondo Android puede cortar el audio.
- Grupales: el server saca a quien pierde el socket (`dropSocket`) y no hay reinicio de ICE.
- **Fuera de alcance (deuda, según spec §159):** programar y enlace en grupos, pasar a
  video a mitad de la llamada, más de 4 personas (pide un SFU), «Agregar persona» a una 1:1.
- Salas y timbres en memoria: un reinicio del server corta toda llamada en curso
  (decisión de diseño).
- El 17/11 el server se reinició 14 veces, todas por deploy (lila-2 leyó `deploy.log`; ninguna
  caída). Fue un push por commit. Cada deploy corta las llamadas en curso: los push van por lote.
- Un «ocupado» de un solo dispositivo termina la llamada para todos los del que recibe
  (`call.reject` → `alTerminar`). Sin cambiar.

## 7. Pruebas

- **Shared:** `call.test.ts`, `callMedia.test.ts`, `callRecovery.test.ts`,
  `iceRestarter.test.ts`, `callAudio.test.ts`,
  `callReactions.test.ts`, `callHistory.test.ts`, `groupCall.test.ts`,
  `registroDeLlamada.test.ts`, `scheduledCall.test.ts`.
- **Server:** `llamadas.test.ts`, `cicloDeLlamada.test.ts`, `groupCalls.test.ts`,
  `turnCredentials.test.ts`; de socket, `test/llamadaDesdeElAviso.test.ts` (el reinicio se
  reenvía y no deja línea de «terminada»).
- **APK:** `calls/callList.test.ts` (incluye la página sin `calls` del 31/12), `calls/iceServers.test.ts`, `cameraSwitch.test.ts`, `callBarLayout.test.ts`,
  `estadoDeMedios.test.ts`, `screenShare.test.ts`, `llamadaNativa.test.ts`, `noticeTaps.test.ts`, `pip.test.ts`,
  `group/groupCallView.test.ts`.
- **Web:** `CallOverlay.test.tsx`, `CallReactions.test.tsx`, `CallsDialog.test.tsx`,
  `useWebCall.test.tsx` (con el reinicio de ICE como quien llama y como quien contesta),
  `useScreenWakeLock.test.tsx`, `pendingCallLink.test.ts`,
  `group/useWebGroupCall.test.tsx`, `group/GroupCallOverlay.test.tsx`.
- **Maestro:** `app/.maestro/calls-tab.yaml` (31/12): la pestaña «Llamadas» con sus filtros, también
  sobre una copia en disco sin `calls` (el encabezado dice cómo sembrarla). Sin flujo de una llamada en curso.
- **Script E2E:** `scripts/demo-group-call.ts` (un par que firma señales).

# As-is · Plataforma · Avisos, push, sonidos e insignias

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`.

## 1. Qué es

Cómo se entera una persona de un mensaje o una llamada cuando no está mirando:
push por FCM (APK) y Web Push (navegador), el aviso dibujado por la app, el doble check
sin abrir la app, responder o marcar leído desde el aviso, abrir el chat al tocarlo,
sonidos e insignia de no leídos.

Los avisos por tema de las apps (`notice_topics`) están en `bots-api-y-tarjetas.md`.

**Fecha de corte:** 15/12/2026 (APK 0.1.193; el aviso nativo cambió el 16/11 y vuelve a cambiar en el APK 0.1.195, versionCode 196).
Fuentes: código, `git log`, `specs/ARCHITECTURE.spec.md` §35, §45.28–§45.29, §137,
§179 y §26.

## 2. Qué hace hoy

### Server

- **La regla:** la notificación es el timbre, no la entrega. Al abrir, el cliente
  sincroniza por cursor (`pushSender.ts`).
- **A quién** (`pushService.ts`, `notifyOffline`): decide destinatarios y texto.
  - Desde el 16/11 un teléfono no se silencia por la presencia de la persona (antes,
    una pestaña web abierta o un socket dormido lo callaban). Solo se salta la pestaña
    del navegador mientras está en línea.
  - Nivel por chat: `todo`, `menciones` o `nada` (`shared/src/menciones.ts`),
    silenciar por tiempo y por horario (rutinas).
  - Llamadas y mensajes llegan al teléfono aunque la persona figure conectada (20/10).
- **Transporte** (`pushTargets.ts`): Android por FCM; web por Web Push con VAPID.
  - FCM HTTP v1 con cuenta de servicio en base64 en el entorno (`credencialFcm.ts`).
    La API legacy de FCM la apagó Google en 2024.
  - Web Push con la librería `web-push` (`webPushSender.ts`).
- **Un token, un envío** (`repartoDePush.ts`): sin duplicados entre devices con el mismo
  token; gana el push de datos (lo dibuja la app).
- **Higiene de tokens:** un token `UNREGISTERED` se borra; cada hora se resume lo que
  respondió FCM (`pushTally.ts`, desde el 05/11).
- **Vista previa** (`pushPreview.ts`): apagada, el aviso dice quién escribió pero no qué
  ni la foto.
- **Rutas** (`pushRoutes.ts`, `/api/push`):
  - `GET /key`: la clave pública VAPID.
  - `POST /entregado`: el teléfono confirma la entrega con un token corto del mensaje
    (`entregaPorAviso.ts`, `tokenDeRespuesta.ts`). Da el doble check sin abrir la app.
    Desde el 16/11 cada confirmación deja una línea con la demora desde el envío. Desde el
    APK 0.1.195 la línea suma `fcm=<entregada>/<original>`: la prioridad con
    la que FCM entregó el push y la pedida. Un `normal/high` es un push alto que Android
    retuvo (Doze o app degradada); `high/high` con demora grande apunta a otra cosa.
  - `POST /responder` y `/leido`: responder y marcar leído desde el aviso
    (`respuestaDesdeAviso.ts`).
  - `POST|DELETE /subscribe`: suscripción Web Push.
  - El token FCM se registra en `POST /api/chats/push-token`.
- **Aviso sin chat** (`pushPlainNotice`, 19/11): FCM y Web Push a unas personas, sin mirar presencia ni nivel del chat, con `chatId` vacío (tocarlo solo abre la app). Lo usan las denuncias (`reports.ts`).
- **«Ana quiere unirse»** (`joinRequestPush.ts`, 16/12): una solicitud pendiente avisa a los dueños y admins
  activos del espacio, en sus teléfonos y navegadores, con la app abierta o no. Título: el espacio; sin
  teléfono ni correo; sin nombre, «Alguien quiere unirse»; con la vista previa apagada, «Solicitud nueva».
  No va a miembros, a ocultos ni a quien la pide. Una por persona y espacio cada 24 h
  (`REQUEST_NOTICE_GAP_S`): la colección `joinrequestnotices` usa `_id` `<espacio>:<persona>`, sin índice propio.
  Un fallo del push no toca la solicitud. `tipo: 'solicitud'` + `workspaceId`: al tocarla, la app
  (`spaces/requestsNotice.ts`) y la web (`/solicitudes/<espacio>`, `spaces/pendingRequests.ts`) abren las
  solicitudes de ese espacio. Lleva un `tag` por espacio: la nueva reemplaza a la anterior, y cuando ya no
  queda ninguna pendiente la app y la web la retiran si están abiertas o al volver a ellas. Con la app
  cerrada queda en la barra: quitarla exigiría código nativo. Con el proceso muerto y la tarea viva, Expo
  puede perder el toque antes de cargar; por eso el push lleva además `lilachat.mensaje.chatId: 'solicitud'`
  y `lilachat.mensaje.workspaceId`, que el módulo propio recoge al reanudar (`pushSender.ts`,
  `noticeDestination`). Sirve en los APK ya instalados. El aviso de agenda lleva `'agenda'` por lo mismo
  (en el emulador se perdía 6 de 6 veces), y la pestaña que abre un aviso se mantiene cuando el arranque entra al
  espacio recordado (`bottomTabs.ts › tabAfterModeChange`): ese cambio devolvía la Agenda a Chats. No hay un «no molestar» general que respetar:
  el silencio y el horario son de cada chat.
- **Avisos de la agenda** (`reminderCron.ts › sendAgendaNotice`): recordatorios, adelantos, eventos, cumpleaños de
  mañana (`birthdays.ts`) y tareas asignadas (`taskReminders.ts`). El teléfono por FCM (los que dibujan la pantalla
  completa, como datos) y el navegador por Web Push, uno por dispositivo. Hasta el 16/12 la suscripción del navegador
  iba a FCM como si fuera un token y la web no recibía ninguno. En la web, cada aviso de agenda tiene su `tag`; tocarlo
  abre su chat, o `/agenda` si es personal (`web/src/agenda/agendaLink.ts`). Un recordatorio o un evento caduca en el
  servicio del navegador a los 10 min.
- **Miniatura y avatares** en el push: foto del grupo o contacto, y del autor (§111, §113).

### APK

- **Registro del token** (`app/src/chat/pushRegistration.ts`): al entrar, al rotar y al
  volver a la app, también dentro de un espacio (05/11).
  - **El permiso** (22/12): sin marca propia de «ya se preguntó». En cada arranque y al volver,
    con el permiso concedido se registra sin diálogo; sin él, se pide mientras Android aún
    muestre su diálogo (dos veces) y después la banda ofrece «Abrir ajustes»
    (`notificationPermissionStep` en `chat/pushTokenSend.ts`). Se pide ANTES que el de
    contactos: la precarga de la agenda al arrancar espera `firstPushAskSettled`.
  - Un registro a la vez, por sesión (`onePerSession`): el diálogo manda la app al fondo y la
    vuelta no encola otro; un JWT renovado reintenta en vez de reusar el 401 del guardado.
- **Teléfono mudo** (22/12): si el permiso de avisos está negado o el teléfono no dio token,
  la pestaña Chats muestra la banda «Los avisos están apagados» (`chat/PushOffBand.tsx`,
  motor `chat/pushOffNotice.ts`). «Activar» vuelve a pedir el permiso si Android aún muestra
  el diálogo; si ya no, abre los ajustes de la app, y al volver el token se registra solo.
  «Ahora no» la oculta 3 días. Cada teléfono mudo deja UNA línea en los errores de LilaStore
  (origen `push`: `notifications_denied` o `push_token_failed`), una vez por tipo.
- **Aviso nativo** (`app/modules/llamada-entrante/.../AvisoDeMensaje.kt`):
  - Recibe el push de datos aunque la app esté cerrada.
  - Desde 0.1.189: primero dibuja el texto sin red, después confirma la entrega,
    después pide las imágenes (8 s) y redibuja con `setOnlyAlertOnce`.
  - `MessagingStyle` agrupado por chat, resumen, número de mensajes (`setNumber`).
  - Acciones Responder y Marcar como leído (`ReceptorDeMensaje`).
  - Canal `mensajes-v2` (`shared/src/aviso.ts`, `CANAL_MENSAJES`).
  - `NoticeThumbnail.kt`: miniatura. Ícono monocromo `assets/notification-icon.png`.
- **Llamada y recordatorio a pantalla completa:** `AvisoDeLlamada.kt`, `ReminderAlarm.kt`,
  `ui/FullScreenCallsPrompt.tsx` (pide el permiso de pantalla completa).
- **Abrir desde el aviso:** `ui/noticeOpener.ts`, `ui/destinoDeAviso.ts`,
  `ui/useAbrirDesdeAviso.ts`, `ui/openChatRequest.ts`. Abre el espacio, el mensaje y el
  hilo (25/10). Sobrevive al refresco del JWT y a la carga diferida de expo-updates.
- **Limpiar avisos** (`chat/useLimpiarAvisoDelChat.ts`, `chat/noticeSync.ts`): mi propio
  acuse de lectura (leído en la web u otro teléfono) borra los avisos de ese chat
  (16/11). Cada mensaje que llega por socket se guarda en el teléfono, así el toque pinta
  al instante.
  - Desde el 15/12, al volver a la app y en cada reconexión, `reconcileNotices` lista los
    avisos nativos en pantalla (`getPresentedNotificationsAsync`: expo los ve «ajenos», solo
    con su id `0x2B00 xor hashCode(chatId)`, `shared/src/nativeNotice.ts`), pregunta a
    `POST /api/push/avisos-leidos` cuáles son de chats ya leídos y los quita.
  - Tras limpiar un aviso, `settleNoticeSummary` reconstruye el resumen 1,5 s después
    (cuando Android ya aplicó la cancelación) y lo quita si quedó solo.
  - APK 0.1.195 (nativo): el push `tipo: leido` (prioridad NORMAL, solo a teléfonos con
    la capacidad `leido-nativo`) quita el aviso de un chat leído en otro lado aunque la
    app esté cerrada (`AvisoDeMensaje.readElsewhere`); el resumen se arma sin el chat recién
    cancelado, con la hora de su mensaje más nuevo y sin volver a alertar.
- **Aviso local** con la app abierta: `chat/avisoLocal.ts`.
- **Sonido:** el del canal de Android; `llamando.m4a` para llamadas; los guiños traen
  sus propios sonidos (`app/assets/sonidos`).
- **Conexión permanente:** `modules/servicio-socket` (servicio en primer plano)
  mantiene el socket vivo; se enciende en Ajustes.
- **Vista previa:** `settings/NoticePreviewSetting.tsx`.

### Web/PWA

- **Activar** (`web/src/push.ts`, `enablePush`/`disablePush`): fila en Ajustes.
- **Franja** «Activa las notificaciones» (`notify/NotificationsBanner.tsx`,
  `notificationsOffer.ts`). En iPhone sin instalar avisa que hace falta instalar.
  En el teléfono el texto va a lo ancho y los dos botones debajo (17/12: salía en siete líneas).
- **Aviso del navegador** con la pestaña abierta: `notify/browserNotice.ts`.
- **Service worker** (`web/public/sw.js`): `push` muestra la notificación, con la silueta `icons/badge-96.png` como ícono chico (17/12);
  `notificationclick` abre el chat.
- **Sonido** (`sonidos/sonidoDeMensaje.ts`): tono sintetizado con Web Audio. Suena lo que
  no estoy mirando; no lo mío, ni lo silenciado, ni avisos del sistema. Se despierta con
  el primer toque.
- **Insignia:** `navigator.setAppBadge` con los no leídos y el título de la pestaña con
  pendientes (`Shell.tsx`, `useTituloConPendientes`).
- **Vista previa:** `privacy/NoticePreviewChoice.tsx`.

### Shared

- `aviso.ts` (`armarAviso`, canal), `menciones.ts` (niveles, `ringsFor`),
  `muteDuration.ts`, `routines.ts`, `hiddenNotice.ts`, `nudge.ts`, `noticeTopics.ts`.

## 3. Diferencias APK vs web

| Tema | APK | Web/PWA |
| --- | --- | --- |
| Transporte | FCM, push de datos | Web Push (VAPID) |
| Quién dibuja | La app (Kotlin), agrupado por chat | El service worker |
| Doble check sin abrir | Sí (`/push/entregado`) | No |
| Responder desde el aviso | Sí | No verificado |
| Llamada con pantalla bloqueada | Pantalla completa nativa | No suena bloqueado (límite del navegador) |
| Sonido | Canal de Android | Web Audio, solo con la pestaña viva |
| Insignia | `setNumber` del aviso | `setAppBadge` |
| iPhone | No hay app | Solo instalada en inicio y tras un gesto |

## 4. Historia reciente

- **17/10** · El aviso lo dibuja la app y acusa la entrega con la app cerrada (FL8.2).
  Llamada a pantalla completa con la app cerrada (FL8.1).
- **18/10** · Avisos sin duplicar; «Responder» y «Marcar como leído» desde el aviso.
- **20/10** · El teléfono recibe siempre el aviso de llamada y mensaje. Sonido de mensaje
  en la web. @todos y @aquí.
- **22/10** · Miniatura en el push y en la lista; fotos en el push de mensajes; aviso a
  admins el día antes del cumpleaños.
- **25/10** · Destino del aviso en el push: tocarlo abre espacio, mensaje e hilo (B3).
  Cuatro arreglos del toque en frío.
- **28/10** · Un aviso tocado con la app cerrada llega aunque expo-updates retrase la
  carga (0.1.172).
- **29/10–30/10** · Silenciar por horario y por tiempo. Vista previa apagable.
- **05/11** · El teléfono registra el token también dentro de un espacio; un token
  vencido deja rastro. Franja de avisos en la PWA de iPhone.
- **16/11** · El teléfono suena con la web abierta; leer en otro lado limpia el aviso;
  lo que llega por socket queda guardado. APK 0.1.189: el aviso se dibuja antes de
  cualquier red. Motivo: dos fotos en #planta nunca avisaron; con datos lentos el
  proceso moría antes de dibujar.
- **15/12** · El aviso «de la 1:21 a las 2:24» y el contador de 25: la app concilia los avisos
  nativos con el server al volver; el resumen se reconstruye cuando Android ya aplicó la
  cancelación; el APK 0.1.195 limpia lo leído en otro lado con la app cerrada.
- **22/12** · Nikole (Globofast) no recibía avisos en el teléfono. Causa: sus dos ingresos
  en Android (19/11 y 16/12) quedaron sin token de push en la base, igual que todo ingreso
  en Android desde el 19/11 (Jensen, José Leopoldo, José Pachas). El permiso se pide una sola
  vez, al entrar a la lista y justo después del de contactos; un «no» dejaba el teléfono mudo
  para siempre y nada en pantalla lo decía. Probado en el emulador con instalación limpia: con
  «Permitir» el token llega; con «No permitir» no hay token. Arreglo: la banda de teléfono
  mudo y el reporte a LilaStore.
  Revisión de la causa (mismo día, base de producción en lectura + emulador): los teléfonos con
  el permiso concedido sí renuevan su token (su `updatedAt` sigue al `lastSeenAt`). Sin token:
  10 de 27 Android activos desde el 08/12; 4 personas reales (Nikole, Jensen, José Leopoldo,
  José Pachas) y 6 aparatos de prueba de José. Las 4 son personas nuevas que entraron por
  correo desde el 09/11. En el emulador, una persona nueva ve primero el diálogo de contactos;
  el de avisos queda en cola y sale recién después del formulario «Completa tu perfil», y la
  app ya había marcado «preguntado» antes de mostrarlo: un «no» o un diálogo perdido no se
  volvía a pedir nunca. Arreglo: avisos primero, sin marca propia, Android decide.

### 15/12 · Aviso «atrasado» y contador falso: cadena de causa

Reporte de José (Samsung, APK 0.1.193): el «🤣🤣» de Aracely, que el chat muestra a la
1:21 p. m., apareció como notificación a las 2:24 p. m.; el ícono decía 25 sin leer.

Evidencia y cadena (lo verificado y lo que no):

1. **Lo que se vio a las 2:24 es el RESUMEN del grupo, no el aviso del chat.** Captura de la
   bandeja: título «Lilachat», encabezado «1 mensaje de 1 chat · 2:24 PM» y la línea
   «Aracely Gomez Baldera: 🤣🤣». Ese texto solo lo arma `AvisoDeMensaje.updateSummary`
   (InboxStyle, `setContentTitle("Lilachat")`); el aviso de un chat es MessagingStyle con el
   nombre de quien escribe. La captura del chat muestra que José ya había respondido en
   ese chat a las 2:15 p. m., o sea que el mensaje ya estaba leído.
2. **El resumen se reconstruía con datos viejos y con la hora del momento.**
   `limpiar(chatId)` (al abrir el chat o volver a la app con él abierto) hacía
   `cancel(id)` y en la línea siguiente `updateSummary()`, que lee `activeNotifications`.
   En Android `cancel` y `notify` solo ENCOLAN el cambio (NotificationManagerService lo
   aplica en su handler), así que la lectura inmediata todavía incluye el chat recién
   cancelado: el resumen se volvía a publicar con ese chat, sin `setWhen` (hora = la del
   re-publicado) y quedaba solo en la bandeja cuando el aviso del chat desaparecía.
   **Verificado en código**; reproducción en el emulador: pendiente (ver §6).
3. **El server manda a tiempo; FCM/Android retiene los push de ese teléfono.** Log de Torre
   (`chat · aplicación`, 15/12, solo lectura): en el mismo mensaje, Aracely
   (`6adccc2c…`) acusa a 2-10 s del envío y el usuario `6a87c797…` a **3502,7 s y 3504,2 s**
   (chat `6b21d945…`, seq 2 y 3, los dos llegados juntos a las 20:21:50-52). El mismo
   usuario tuvo otros en ráfaga: 842-847 s (18:35:41-46), 1801 s, 1808 s y 2377 s; el resto
   de los miembros, segundos. El tiempo sale del `iat` del token de entrega, firmado al
   mandar el push: el envío salió a tiempo y la demora está entre FCM y el teléfono. La
   línea exacta del «🤣🤣» de la 1:21 ya no está (Torre muestra las últimas 200 líneas) y
   el id de usuario no se cruzó con la base (lectura no autorizada en esta sesión): que
   `6a87c797…` sea José se infiere de los chats que comparte con Aracely, falta confirmarlo.
   El push sale `android.priority: HIGH` (**verificado en código**). Android baja de
   prioridad los HIGH de una app cuyos HIGH no dibujan nada, y esta app mandaba HIGH
   también los silenciosos (chat silenciado, solo acusan entrega); con la app adelante
   tampoco dibuja. Arreglo: el push silencioso va NORMAL. Qué retuvo exactamente
   (degradación, Doze o la «suspensión profunda» de Samsung) lo dirá el campo
   `fcm=<entregada>/<original>` del acuse desde el APK 0.1.195.
4. **El contador del ícono no bajaba al leer en otro lado con la app dormida.** Los avisos
   de un chat solo se quitaban al abrirlo en el teléfono o si la app estaba viva y su socket
   oía el acuse; leído en la web con la app dormida, el aviso, sus líneas guardadas (hasta 7,
   `setNumber`) y el resumen seguían en la bandeja, y el siguiente push sumaba encima
   (**verificado en código**: `sumarLinea` solo poda por `limpiar`). La cuenta exacta que
   hace One UI con esos números no se puede medir en el emulador (Pixel muestra un punto).

## 5. Diseños de Stitch

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `e-18` Avisos del chat (app y web) | Implementado en APK; web **no verificado** | Hoja de avisos migrada a `Sheet` (F1, 02/11); spec §67 lo usó como criterio de E3b |
| `a-01` Recordatorio sonando, `a-02` Evento por empezar | Fuera de este grupo (agenda) | INVENTARIO |

No hay un diseño Stitch del aviso del sistema: sigue a WhatsApp (§45.29).

## 6. Pendientes y deuda conocida

- El aviso nativo con datos lentos no se puede simular en el emulador: lo prueba José en
  su teléfono. **Según commit** `bd80fe37` (16/11).
- En iPhone la PWA no recibe llamadas con la pantalla bloqueada ni mantiene el socket en
  fondo. **Según spec** (PLANES §3.2).
- No se probó en un iPhone real que llegue un aviso con la app cerrada. **Según spec**
  (PLANES §3.5).
- iOS nativo no existe: haría falta emisor APNs en el server (plan 2, I2). **Según spec**;
  `app.json` no tiene `ios.bundleIdentifier` (**verificado en código**).
- El comentario de cabecera de `pushSender.ts` aún habla de `FCM_SERVER_KEY`; la
  credencial real es la cuenta de servicio de `credencialFcm.ts`. **Verificado en
  código** (comentario viejo).
- Responder desde el aviso en la web: **no verificado**.
- 15/12: confirmar que `6a87c797…` es José y, con el APK 0.1.195, leer `fcm=` en los
  acuses tardíos; en su Samsung revisar que Lilachat no esté en «Aplicaciones en suspensión
  profunda».

## 7. Pruebas

**Unit (server):** `server/src/readNotices.test.ts` (avisos de chats leídos y push `leido`),
`server/test/pushSender.test.ts`, `pushService.test.ts`,
`pushImage.test.ts`, `respuestaDesdeAviso.test.ts`, `llamadaDesdeElAviso.test.ts`,
`server/src/pushRoutes.test.ts`, `pushTargets.test.ts`, `pushPreview.test.ts`,
`repartoDePush.test.ts`, `credencialFcm.test.ts`, `entregaPorAviso.test.ts`,
`chatNotifications.test.ts`, `serviceWorker.test.ts`.

**Unit (shared):** `nativeNotice.test.ts` (id del aviso nativo = `String.hashCode` de Java,
valores sacados de jshell), `aviso.test.ts`, `menciones.test.ts`, `muteDuration.test.ts`,
`routines.test.ts`, `hiddenNotice.test.ts`, `noticeTopics.test.ts`.

**Unit (APK):** `app/src/chat/noticeReconcile.test.ts`, `app/src/ui/noticeOpener.test.ts`, `destinoDeAviso.test.ts`,
`openChatRequest.test.ts`, `fullScreenPrompt.test.ts`, `permisos.test.ts`.

**Unit (web):** `web/src/notify/notificationsOffer.test.ts`, `browserNotice.test.ts`,
`web/src/sonidos/sonidoDeMensaje.test.ts`, `web/src/pwa/swRoutes.test.ts`.

**Maestro:** ninguno.

**E2E registrado:** rn-smoke del APK 0.1.189 en el emulador, 3 aperturas limpias (16/11).

**E2E nativo del APK 0.1.195 (16/12, emulador Android 35, el APK de release encima del 0.1.194):** con la
app cerrada (`am kill`) y `adb root`, el push se entrega al receptor de FCM con `am broadcast -n
com.lilachat.app/com.google.firebase.iid.FirebaseInstanceIdReceiver -a com.google.android.c2dm.intent.RECEIVE`
y los campos de `pushService.ts`, con chats inventados y sin `entrega` (así no sale nada a producción). Pasó:
«leido» quita el aviso y el resumen, y no vuelven; con dos chats, al leer uno el resumen queda con el otro y
la hora de SU mensaje; una lectura parcial conserva lo nuevo y no vuelve a contar lo leído; en Doze forzado
dibuja y limpia. No cubre la entrega real de FCM en Doze ni el `fcm=` del acuse.

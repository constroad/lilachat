# As-is · Plataforma · Ingreso, sesiones y dispositivos vinculados

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`.

## 1. Qué es

Cómo entra una persona a Lilachat y cómo se mantiene la sesión.
Cubre el código por teléfono o correo (vía constroad-auth), el ingreso por espacio
estilo Slack, la sesión JWT, la web vinculada por QR y los dispositivos vinculados.

**Fecha de corte:** 17/11/2026 (APK 0.1.189, versionCode 190).
Fuentes: código, `git log` desde el 16/10, `specs/INGRESO-POR-ESPACIO.spec.md`
y `specs/ARCHITECTURE.spec.md` §5, §5.1, §5.2 y §6.4.

## 2. Qué hace hoy

### Server

- **Rutas de ingreso** (`server/src/authRoutes.ts`, montado en `/api/auth`):
  - `POST /otp/request` y `/otp/verify`: el teléfono es la identidad. El código va por
    WhatsApp; el correo solo si la app manda `preferEmail` («Envíalo a mi correo»).
  - `POST /email/request` y `/email/verify`: entrar por correo (desde el 04/11).
  - `POST /session`: renueva el JWT validando el dispositivo contra constroad-auth.
  - `POST /salir`: cierra la sesión.
  - Las dos puertas terminan en `openSession`.
  - `openSession` cancela un «Borrar mi cuenta» pendiente y responde
    `accountDeletionCancelled: true` (19/11). `/session` y la web vinculada de una cuenta
    cerrada dan 401 «Pediste borrar tu cuenta…»; `requireSession` y el socket la rechazan al
    instante (`closedAccounts.ts`, en memoria). Detalle en `plataforma-perfil-contactos-privacidad.md`.
- **constroad-auth** (`server/src/authClient.ts`): el teléfono nunca le habla.
  El server tiene la llave. Pide el código, lo verifica y valida el dispositivo.
- **Registro abierto:** `REGISTRO_ABIERTO = true` (`authRoutes.ts:41`).
  El gate de invitados sigue en `invitationGate.ts` (respuesta genérica anti-enumeración).
- **Respaldo por correo:** solo vale el correo **verificado** (`backupEmailOf`, desde el 22/10).
- **Cuenta por correo:** guarda `mail:<uuid>` en `users.phone` (`internalPhoneKey`,
  `shared/src/phone.ts`). `isRealPhone` distingue; `formatPhoneDisplay` devuelve vacío.
- **Invitaciones al entrar:** `claimPhoneInvites` reclama las de teléfono al verificar.
  Las de correo esperan a «Unirme» (`GET /api/workspaces/invitations`,
  `POST …/invitations/:id/accept`).
- **Sesión:** JWT propio de 24 h, HS256 fijo al verificar (`server/src/sessions.ts`, `SESSION_TTL`).
- **Un límite no revoca** (auditoría 15/12/2026): si constroad-auth contesta `demasiadas_peticiones` (su
  límite por IP, y Lilachat le llama desde una sola) o un 5xx sin JSON (`error`), `/session` y la
  verificación del código responden 503 y reintentan. Solo un rechazo real (`credencial_invalida`) da 401.
  `identidadDeSesion.ts` resuelve el usuario por el dispositivo, no por el texto de identidad.
- **Web en cookie:** el secreto del dispositivo web viaja en cookie `HttpOnly`,
  `SameSite=Strict`, `Path=/api/auth`, 400 días (`cookieDeDispositivo.ts`).
  «Mantener la sesión iniciada» apagado la deja sin `Max-Age`.
- **QR para vincular la web** (`vincularRoutes.ts`):
  - Web: `POST /api/auth/vincular/iniciar`, `/rotar`, `/esperar`.
  - Teléfono: `POST /api/vinculos/consultar`, `/aprobar`, `GET /api/vinculos`,
    `DELETE /api/vinculos/:deviceId`.
  - Las vinculaciones en curso viven en memoria (`vinculaciones.ts`): token del QR
    rota cada 20 s y vence a los 60 s. Se guardan hashes.
  - Webs vinculadas: `dispositivosVinculados.ts`. Revocar pega al instante
    (se consulta con caché de 1 min).
  - Límite por IP en memoria (`limiteDeIntentos.ts`).
- **Versión mínima:** `requireMinimumBuild` (`minimumVersion.ts`) responde 426 a una app
  bajo el mínimo de LilaStore. Detalle en `plataforma-versiones-ota-respaldo.md`.

### APK

- **Flujo de entrada** (`app/src/onboarding/SignInFlow.tsx`, arranca en `entry`):
  **Rediseño One UI (José 16/12/2026, prototipo `out_o9/v9`, sección «Ingreso»).** Todas las pantallas se
  arman con `ui/form/FormPage` y `EntryHero` (el logo que se dibuja y responde, ver `plataforma-marca.md`).
  1. `WorkspaceEntryScreen`: correo y «Continuar» (se enciende con un correo válido). Debajo, «Entrar con
     mi número» y «Usar sin espacio de trabajo». Al pie, «Privacidad · Seguridad infantil»
     (`LegalLinks.tsx`, abre las páginas públicas en el navegador; 19/11). El prototipo dice «aceptas los
     Términos»: no hay página de términos, así que quedan los enlaces reales.
  2. `PhoneScreen` + `PhoneField`: el número en grande, de a tres (`groupedPhone`), con los ceros que faltan
     dibujados detrás (`phoneGhost`); el teclado se abre solo y acepta pegar `+51 …`. «Entrar con mi correo».
  3. `EmailCodeScreen` / `OtpScreen` sobre `CodeStep` y `useSignInCode`: el sexto dígito entra solo. Con un
     código malo las casillas quedan en rojo y la tecla siguiente empieza el nuevo (`typedCode`,
     `shared/src/signInFields.ts`). Si nadie lo pudo revisar (sin señal, 429, 5xx: `canRetryCode`) sale
     «Intentar de nuevo» con el mismo código. Reenvío con cuenta regresiva (60 s), «Cambiar de correo»; con
     número, «Enviar a mi correo» y «Cambiar el número».
  4. `YourSpacesScreen` (en `app/src/spaces/`): una fila por espacio (toda la fila lo abre), «Te invitaron»
     con «Unirme», «Unirme con un código» y «Crear un espacio». Mientras carga o acepta, se mueven los
     bloques del logo.
  5. `CreateUserScreen` (i-04, con el diseño anterior): nombre completo, cumpleaños (día y mes obligatorios
     desde el 14/11) y foto opcional.
  - Motor puro: `onboarding/machine.ts`.
- **Puerta de perfil:** `useProfileGate.ts` + `CompleteProfileScreen.tsx`. Detalle en
  `plataforma-perfil-contactos-privacidad.md`.
- **Credencial:** en el llavero (`app/src/auth/credentialStore.ts`, `deviceId.ts`).
- **Arranque local-first:** `auth/arranque.ts` abre con la credencial guardada y
  concilia por detrás.
- **Renovación mientras vive** (`auth/sessionRenewal.ts`, `useSessionRenewal.ts`):
  - Renueva al volver a primer plano si pasaron 12 h.
  - Renueva al instante si el socket es rechazado (`unauthorized`).
  - Reintenta cada 30 s, nunca en bucle. Un 401 borra la sesión.
  - **El socket no abre con un JWT vencido** (03/12, `gateHandshake` +
    `socketClient.ts › openWithCurrentToken`). Antes el arranque con el JWT guardado y la
    vuelta del fondo tras más de 24 h abrían el socket antes de que la renovación
    respondiera: el server decía `unauthorized` (284 de ~1.000 errores de socket en
    LilaStore, versionCode 181–194). Se curaba solo al llegar el JWT nuevo (mediana
    1,6 s). Ahora el socket pide la renovación y espera; abre con el token nuevo.
    Si el token renovado también parece vencido, el reloj del teléfono está adelantado:
    desde ahí decide el server, como antes. Un token ilegible también lo decide el server.
- **Dispositivos vinculados:** Ajustes › `DispositivosVinculadosAjuste.tsx` lista y
  revoca. `EscanerDeVinculacion.tsx` + `useEscanerDeVinculacion.ts` leen el QR de la web.
  Motor: `settings/vinculos.ts`. Máximo 4 vinculados (`MAXIMO_DE_VINCULADOS`).

### Web/PWA

- **Puertas** (`web/src/auth/AccessScreens.tsx`):
  - Pantalla ancha: el QR del teléfono, como WhatsApp Web (`PantallaDeVincular.tsx`,
    QR como un solo camino SVG en `caminoDelQr.ts`).
  - Pantalla angosta: el correo y su código (`EmailSignIn.tsx`).
  - Con número: `PhoneSignIn.tsx` (antes `IngresoPorTelefono.tsx`).
  - Desde el 16/12 las tres llevan el prototipo `out_o9/v9`: `EntryPage.tsx` (columna, `EntryHero`,
    `CodeCells`) y `CodeStep.tsx` (`useCodeEntry`: el código del correo y el del número, con las mismas
    reglas que el APK). La puerta del QR conserva su disposición en dos columnas.
  - Debajo de cualquier puerta, «Privacidad · Seguridad infantil» (`web/src/legal/LegalFooter.tsx`).
- **Páginas públicas** `/privacidad` y `/seguridad-infantil` (19/11, Google Play): se abren con o
  sin sesión, antes de la puerta (`web/src/App.tsx`, `legalPageHere`). Ver
  `plataforma-perfil-contactos-privacidad.md` y `specs/PLAY-STORE.spec.md`.
- **Enlace del correo:** `/login/callback?d=<correo>&c=<código>` (`emailLink.ts`).
  Muestra el código y «Entrar aquí»; el código se gasta con ese toque.
  `?d=` sin código abre «Entrar con mi correo» con el correo escrito (`emailHintOf`).
- **QR escaneado con la cámara:** abre `CodigoParaLaApp.tsx`, que explica dónde escanearlo.
- **Después del código:** `YourSpacesPage.tsx` (i-03) y `CreateUserPage.tsx` (i-04).
- **Sesión:** `web/src/sesion/useSesion.ts`; perfil en `localStorage`, JWT solo en
  memoria (`web/src/api.ts`), secreto del dispositivo en la cookie. Se recupera sola si el
  socket cae (`useSocket.ts`).
  - **Solo «Cerrar sesión» desvincula** (15/12, José: «escaneo el QR y me cierra la otra
    sesión»). `logout` llama a `/auth/salir`, que borra el dispositivo vinculado.
    Un 401 automático nunca lo llama: si `/auth/session` responde 401, la sesión se olvida
    solo en ese navegador (`olvidarAqui`). Un segundo 401 con el mismo token corta ese
    pedido y nada más. Antes, un doble 401 pasajero desvinculaba la web para siempre.
  - **Renovación con límite** (17/12, José: la PWA quedó cargando más de 20 s). Sin JWT no cargan ni
    los chats ni los espacios. `POST /auth/session` se corta a los 20 s (`SESSION_TIMEOUT_MS`, más que los 12 s que el server espera a constroad-auth) y se
    repite a 1, 2, 4, 8 y 15 s; al volver la red o la pestaña, enseguida. Antes no tenía límite, los
    reintentos esperaban ese mismo pedido y un solo fallo costaba 15 s. El server anota cada
    renovación que falla o tarda más de 2 s (`[auth] renovación`), sin datos de la persona.
  - La primera carga de la lista de chats que falla se vuelve a pedir sola, a los 2, 4, 8 y luego cada
    15 s, con la app al frente (`sync/firstLoadRetry.ts`). El 17/12 el server dejó de contestar 20 min
    y la lista solo aparecía al salir de la app y volver.
    Lo mismo la lista de espacios (`useMySpaces`) y los chats de un espacio (`useRetryWhileFailed`).
  - **Traza de un arranque lento** (17/12): si la lista de chats tarda más de 5 s en verse, la web manda
    una vez sus marcas de tiempo (renovación, base, socket, lista pedida, filas pintadas, ida y vuelta
    de la app) a `POST /api/boot-trace`, pública (sin sesión también, 1 KB, pocas por IP y minuto), que
    deja una línea `[web-boot]` con las marcas, el sha del bundle, si es PWA y si es una web vinculada; sin
    usuario ni dispositivo (`web/src/boot/bootTrace.ts`, `server/src/bootTraceRoute.ts`). Sin chats a los
    90 s, manda lo que haya. A los 30 s de la primera línea sale una segunda con todas las marcas vistas, también
    `list-saved`, `space-list` (lista de un espacio), `messages` y `messages-saved` (página de un chat). El server además deja `[slow]` por cada `POST /api/auth/session` (también de
    una web vinculada) o `GET /api/chats` que pase de 2 s o no termine en 2xx: ruta, status, ms y vinculado.
  - **La lista del server se pinta sin esperar a la base** (17/12): mientras la base local no tenga
    chats, la pantalla muestra la lista que trajo `GET /chats` (`sync/shownChats.ts`); en un teléfono
    que escribe lento en IndexedDB la lista ya no espera esa escritura. La traza marca `list-saved`.
    Lo mismo con un chat abierto (`shownMessages`): mientras la base no tiene un mensaje confirmado del chat,
    se ve la última página que dio el server; «no hay mensajes» solo sale si el server también lo dijo (17/12).
  - **Varias webs a la vez:** vincular otra no toca las demás (test «vincular una segunda
    web NO cierra la primera»). Una sesión temporal (sin «Mantener la sesión») que lleva
    más de 24 h sin uso se borra al contar el tope de 4 (`contarVinculados`): su cookie ya
    murió con el navegador y ocupaba un lugar.

### Shared

- `shared/src/vinculacion.ts`: formato del QR, rotación (20 s), máximo (4), prefijo
  `vinculado-`.
- `shared/src/signInFields.ts`: `typedCode`, `typedPeruPhone`, `groupedPhone`, `phoneGhost` (16/12).
- `shared/src/phone.ts`: `normalizePeruPhone`, `internalPhoneKey`, `isRealPhone`.
- `shared/src/workspaces.ts`: `owesItsName`, `accountOwesItsName`, `countdownLabel`,
  `invitedByLine`, `SpaceInvitation`.
- `shared/src/sessionCache.ts`: caché de sesión que pinta lo visto y revalida.
- `shared/src/invitacion.ts`: texto y enlace de invitación (WhatsApp, LilaStore).

## 3. Diferencias APK vs web

| Tema | APK | Web/PWA |
| --- | --- | --- |
| Primera pantalla | Correo (i-01) | QR en pantalla ancha; correo en angosta |
| Secreto del dispositivo | Llavero del teléfono | Cookie `HttpOnly` |
| Vincular | Escanea el QR y lista/revoca vinculados | Muestra el QR; no lista vinculados |
| Renovación | Motor propio por tiempo y por rechazo del socket | Se recupera sola al caer el socket |
| Enlace del correo | No lo abre; el código se escribe | `/login/callback` muestra el código |
| «Mantener la sesión» | No aplica | Casilla en el QR |

## 4. Historia reciente

- **19/10** · Web W0–W5: sesión web en cookie `HttpOnly`, QR para vincular la web
  y dispositivos vinculados en la app (0.1.100). Motivo: la web guardaba el secreto
  en `localStorage` (riesgo de XSS).
- **21/10** · Quien invitó recibe «X se unió a Obrix» en su 1:1.
- **22/10** · El código de respaldo por correo va solo al correo verificado.
  Motivo: quien invitaba con su correo podía entrar como ese número.
- **22/10** · «Completa tu perfil» antes de entrar (0.1.133). El correo pasa a
  opcional; solo el respaldo lo pide (0.1.144).
- **26/10** · El QR de vincular se dibuja negro también en modo oscuro.
- **04/11** · La app renueva el JWT mientras vive y el socket rechazado se recupera
  solo. Motivo: un proceso de 27 h quedó en «Conectando…».
- **04/11** · Ingreso por espacio como Slack: rutas de correo, cuenta con clave
  interna, cuatro pantallas en app y web. APK 0.1.180 (181), sin OTA.
- **04/11** · El botón del correo lleva a `lilachat.constroad.com` y gasta el código
  solo con un toque (los antivirus abren los enlaces).
- **08/11** · `/auth/session` partido; un 200 vacío de constroad-auth ya no lo tumba.
- **09/11** · El enlace de invitación ya no pide el nombre a quien lo tiene.
- **12/11** · El callback de la llave en Torre y `CONSTROAD_AUTH_CALLBACK` pasan a
  `lilachat.constroad.com`. Antes el botón llevaba a `chat.constroad.com`.
- **14/11** · i-04 pide el cumpleaños a la cuenta nueva por correo.

- **19/11** · Correo: un código vencido dice «Toca «Reenviar el código» y te llega otro» (invitados de Globofast).
- **19/11** · Pie «Privacidad · Seguridad infantil» en el ingreso (web y APK) y páginas públicas para Google Play.
- **19/11** · Borrar la cuenta: el ingreso con código dentro de 30 días cancela el borrado, y la
  página pública `/borrar-cuenta` reusa las tres puertas (correo, teléfono, QR).

## 5. Diseños de Stitch

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `i-01` Entra a tu espacio | Implementado | `WorkspaceEntryScreen.tsx`, `EmailSignIn.tsx`; E2E 04/11 en spec |
| `i-02` Código por correo | Implementado | `EmailCodeScreen.tsx`, `OtpBoxes.tsx` |
| `i-03` Tus espacios | Implementado | `YourSpacesScreen.tsx`, `YourSpacesPage.tsx` |
| `i-04` Crea tu usuario | Implementado; foto opcional **sin probar** | `CreateUserScreen.tsx`, `CreateUserPage.tsx`; spec §6 |
| `w5-web-vincular` | Implementado | `PantallaDeVincular.tsx` |
| `w5-app-vinculados` | Implementado | `DispositivosVinculadosAjuste.tsx` |
| `w5-app-escaner` | Implementado | `EscanerDeVinculacion.tsx` |
| `otp.png`, `registro.png` (F1) | Reemplazados en la práctica por i-01/i-02 | `PhoneScreen.tsx` sigue como opción |

Las capturas de `i-01` a `i-04` no están en `design/stitch/` local (verificado con `ls`).

## 6. Pendientes y deuda conocida

- `/email/verify` crea la cuenta sin mirar `REGISTRO_ABIERTO`. Si el registro se
  cierra, hay que cerrarlo también. **Verificado en código** (`authRoutes.ts:233-241`).
- La foto opcional de i-04, «Unirme con un código» y «Crear un espacio» desde i-03
  no se probaron en el emulador. **Según spec** (INGRESO §6).
- Pedir permiso de contactos a una cuenta de correo: pendiente de decidir.
  **Según spec** (INGRESO §6).
- El texto del correo de constroad-auth va en voseo («Entrá»). Se pidió a su sesión
  pasarlo a neutro. **Según spec** (INGRESO §9).
- El correo de invitación perdió los pasos por equipo (APK, Safari, computadora).
  **Según spec** (INGRESO §9).
- Ventanas de la sesión: REST no renueva solo; una app 24 h en primer plano llega
  con el token vencido hasta que el socket cae. Reconectar tarda hasta 30 s.
  **Según spec** (§6.4).
- El rechazo por token vencido no se probó en la app instalada. **Según spec** (§6.4).
- `app/.maestro/alta.yaml` espera la pantalla del teléfono como primera
  («Ingresa tu número…»). Desde el 04/11 la primera es la del correo: el flujo está
  desactualizado. **Verificado en código.**
- Las vinculaciones y el límite de intentos viven en memoria. Con más de un proceso
  habría que moverlos. **Verificado en código** (decisión, no fallo).

## 7. Pruebas

**Unit (server):** `server/test/authRoutes.test.ts`, `server/test/emailSignIn.test.ts`,
`server/test/invitationGate.test.ts`, `server/test/vincularDispositivos.test.ts`,
`server/src/authClient.test.ts`, `sessions.test.ts`, `identidadDeSesion.test.ts`,
`cookieDeDispositivo.test.ts`, `vinculaciones.test.ts`, `limiteDeIntentos.test.ts`,
`socketRefusal.test.ts` (socket.io real), `minimumVersion.test.ts`.

**Unit (shared):** `vinculacion.test.ts`, `phone.test.ts`, `workspaces.test.ts`,
`sessionCache.test.ts`, `invitacion.test.ts`.

**Unit (APK):** `app/src/auth/sessionRenewal.test.ts`, `arranque.test.ts`,
`app/src/onboarding/machine.test.ts`, `app/src/settings/vinculos.test.ts`.

**Unit (web):** `web/src/auth/AccessScreens.test.tsx`, `EmailSignIn.test.tsx`,
`emailLink.test.ts`, `caminoDelQr.test.ts`, `useVinculacionPorQr.test.ts`,
`web/src/sesion/useSesion.test.ts`.

**Maestro:** `app/.maestro/alta.yaml` (alta por teléfono hasta la pantalla del código;
desactualizado, ver §6). No hay flujo Maestro para el ingreso por correo.

**E2E manual registrado:** 04/11, web 375 px y emulador con server local y
constroad-auth falso (INGRESO §6). 12/11, invitación real por correo en producción.

# Auditoría legal y de seguridad de Lilachat — 15/12/2026

Origen: dos enlaces que José guardó en el chat «IA links» para todas sus apps:
- **320**: la parte legal en 10 puntos.
- **326**: seguridad en 16 puntos.

En Perú manda la **Ley 29733** de datos personales. La revisión cubre el APK (`app/`), la web (`web/`), el server (`server/`) y `shared/`, sobre `main` del 15/12.

Estados: **OK** · **falta** · **riesgo** · **no aplica**. Esfuerzo: **S** < 1 h · **M** medio día · **L** > 1 día.
Las rutas son relativas a la raíz del repo y los números de línea son del 15/12.

## Resumen

- **Un hallazgo alto, ya cerrado.** Un `.html` o `.svg` subido al chat se servía desde el mismo origen y ejecutaba código. Abierto por su enlace, podía pedir el JWT con la cookie del dispositivo y robar la cuenta. Ahora va en sandbox y como descarga (§3, S1).
- **Un hallazgo alto en la sesión, ya cerrado.** El límite por IP de constroad-auth devolvía 401, que la app toma como revocación. Una avalancha anónima de pedidos de código podía cerrar la sesión de todos. Ahora es 503 y se reintenta (S2).
- **Arreglados además:** el algoritmo del JWT fijo en HS256, Express ya no anuncia su nombre, `/media/ota/*` responde 404 y el `.gitignore` cubre cualquier `.env.*`.
- **Para José**, en el orden en que conviene decidirlas:
  1. Términos de uso y aceptación registrada.
  2. Correcciones de la política de privacidad.
  3. Explicación antes del permiso de contactos.
  4. Pastilla «IA» para Lila.
  5. URL firmadas para `/media`.
  6. Subir dependencias.
  7. Límite propio en `/api/auth/*`.
- **Sin secretos que rotar** en los 1 860 commits. El repo `constroad/lilachat` es **público**.

---

## 1. Legal (enlace 320)

| # | Punto | Estado | Evidencia | Esfuerzo | Nota |
|---|---|---|---|---|---|
| L1 | La política de privacidad existe y se puede abrir (web) | OK | `web/src/App.tsx:44-45`, `web/src/legal/LegalFooter.tsx:6`, `web/src/auth/AccessScreens.tsx:74` | — | El pie con «Privacidad» aparece debajo de todas las pantallas de ingreso web. |
| L2 | La política se puede abrir desde el APK y con la sesión iniciada | riesgo | `app/src/onboarding/WorkspaceEntryScreen.tsx:84` es el único uso de `LegalLinks`. No aparece en `app/src/settings/PantallaDeAjustes.tsx` | S | Ya dentro de la app no hay enlace, ni en el APK ni en la web. |
| L3 | Contenido de la política según la Ley 29733 | riesgo | `web/src/legal/privacyPolicy.ts`: responsable con RUC (`:24-28`), datos (`:30-40`), encargados (`:56-66`), plazos (`:77-83`), derechos ARCO por correo (`:125`), fecha (`:20`) | S | Faltan cuatro cosas, en §1.1. |
| L4 | Términos de uso legibles antes de aceptar | falta | `shared/src/legalPages.ts:8` define solo `privacy` y `childSafety` | M | No hay `/terminos`, ni en el APK ni en la web. |
| L5 | Casillas de consentimiento desmarcadas y aceptación guardada | falta | No hay casilla en `app/src/onboarding` ni en `web/src/auth`. No hay campos `consent`, `acceptedAt` ni versión en `server/src` | M | No queda constancia de quién aceptó qué versión ni cuándo. |
| L6 | Borrar la cuenta (APK, web y página pública) | OK | Server: `server/src/accountDeletion.ts:52,71`, `accountPurge.ts:98,111`, cron en `index.ts:113`. Plazo de gracia de 30 días: `shared/src/accountDeletion.ts:11`. APK: `PantallaDeAjustes.tsx:189`. Web: `Shell.tsx:549`. Página pública: `App.tsx:42`. Política: `privacyPolicy.ts:88-90` | — | Quien perdió el acceso a su número o correo solo puede pedirlo por correo. |
| L7a | Aviso de que responde un bot (Dali, Portal y apps instaladas) | OK | Avatar de robot: `app/src/ui/Avatar.tsx:52`. Pastilla «App»: `shared/src/flatLayout.ts:26`. Web: `ConversacionConAcciones.tsx:253` | S | Una foto de perfil tapa el robot (`Avatar.tsx:50`) y un cargo tapa la pastilla (`flatLayout.ts:30`). |
| L7b | Aviso de que responde una IA (`/lila`) | riesgo | `server/src/assistantReply.ts:29-35,92-100` escribe como un usuario común «Lila», sin el campo `app` (`chatDetail.ts:124`) | S | Nada indica que es una IA. |
| L7c | Respuesta automática de una persona | riesgo | `server/src/autoReply.ts:110-113` envía con el `senderId` de la persona. El campo `autoReply` del modelo (`chatModels.ts:407`) no lo muestra ningún cliente | S | No es IA, pero parece escrita a mano en ese momento. |
| L8 | Patrones oscuros y precio antes de pagar | no aplica | No hay pagos ni planes en `app`, `web`, `server` ni `shared`. La única cuenta regresiva es la de reenviar el código (`app/src/onboarding/useCountdown.ts`) | — | «Tienes que actualizar» (`BandaDeActualizacion.tsx:41`) es un aviso técnico. |
| L9 | Enlace de baja en correos promocionales | no aplica | Todo correo sale por constroad-auth: códigos e invitaciones (`server/src/authClient.ts:83-89`, `workspaceInviteRoutes.ts:14`) | — | Todos son transaccionales. |
| L10 | Licencias de fuentes, imágenes, sonidos y stickers | riesgo | `app/LICENSE` es el MIT de la plantilla de Expo («650 Industries», commit `42512b5d`). No hay página de créditos | S–M | Origen sin documentar: 662 guiños (`app/assets/guinos`), `web/public/stickers/lila-*` y `llamando.m4a`. Declarados: Inter (OFL), Lucide (ISC), `emoji-picker-react`, Lottie y GIPHY con su «Powered by» (`GifPanel.tsx`). |
| L11 | Permiso de contactos (Ley 29733 y Google Play) | riesgo | `app/App.tsx:238` lo pide al abrir la app. El texto de `app/app.json:104` es solo para iOS. El server no guarda los números (`server/src/contactRoutes.ts:73-80`) | M | En Android sale el diálogo del sistema sin explicar para qué. |
| L12 | Ubicación y huella | OK | `app/app.json:164-166`: ubicación sin segundo plano. La huella la maneja el teléfono | — | La política lo cubre en `:36` y `:107-116`. |
| L13 | Menores | OK con nota | `privacyPolicy.ts:119` y `childSafety.ts:59` dicen «mayores de 18 años». Hay canal de denuncia | S | No se pide la edad al registrarse. |
| L14 | Inscripción del banco de datos ante la ANPD | falta | — | Trámite | Lo hace José: inscribir «Usuarios de Lilachat» y declarar que hay datos que salen del país. |
| L15 | Banner de cookies (web) | no aplica | La única cookie es la del dispositivo, necesaria para la sesión (`server/src/cookieDeDispositivo.ts`). No hay analítica ni píxeles | S | Google Fonts se carga desde Google (`web/index.html:31-34`): Google ve la IP del visitante y la política no lo dice. |

### 1.1 Qué le falta al texto de la política (`web/src/legal/privacyPolicy.ts`)

1. **Datos que salen del país, uno por uno.** Hoy solo se menciona Anthropic (`:59`). Faltan:
   - Firebase Cloud Messaging (Google) para los avisos.
   - Cloudflare, por donde pasa todo el tráfico.
   - GIPHY.
   - Google Fonts.
   - La región de MongoDB Atlas (`:72`).
2. **Qué recibe la IA.** El texto dice «lo que escribes a Lila». En realidad se envían hasta 40 mensajes recientes del chat, de cualquier miembro (`shared/src/assistant.ts:18`, `server/src/assistantService.ts:144`). Tampoco figura la voz de los stickers (`server/src/agentesVoice.ts`).
3. **Derechos ARCO.** Falta el plazo de respuesta, citado del reglamento vigente (DS 016-2024-JUS, vigente desde el 30/03/2025; falta confirmar el artículo), y el derecho a reclamar ante la Autoridad Nacional de Protección de Datos Personales.
4. **Fecha.** El texto es del 19/11/2026 y no menciona funciones posteriores, como la voz de los stickers o el avance por GPS en el mapa de obra.

**No lo corregí.** Es un texto legal que compromete a ConstRoad y José tiene que aprobarlo.

---

## 2. Seguridad (enlace 326, skill `constroad-security` en modo auditoría)

| # | Punto | Estado | Evidencia | Sev. | Esfuerzo | Nota |
|---|---|---|---|---|---|---|
| S1 | XSS guardado en `/media` | **arreglado** | Antes: `shared/src/media.ts:104` guardaba la extensión original y `server/src/app.ts` montaba `/media` antes de `cabecerasDeSeguridad`, así que salía sin CSP ni `nosniff`. Ahora: `server/src/mediaServeRoutes.ts` (`ACTIVE_EXTENSIONS`) | alta | S | Ataque: subir `factura.html` y mandar el enlace. Al abrirlo, el script hacía `POST /api/auth/session` con la cookie del dispositivo y se llevaba el JWT. Ahora `.html/.svg/.xml/.js` van con `CSP: sandbox` y como descarga, y todo `/media` lleva `nosniff`. Test: `server/src/localMedia.test.ts`. |
| S2 | Un 429 de constroad-auth cerraba sesiones | **arreglado** | `server/src/authRoutes.ts` (`RETRYABLE_AUTH_CODES`). Límite: `constroad-auth/src/index.ts:75-82`, 30 por minuto por IP | alta | S | Lilachat llama desde una sola IP. Inundar `/api/auth/email/request` sin sesión agotaba el cupo, `/session` respondía 401 y la app borraba la credencial. Ahora `demasiadas_peticiones` y los 5xx sin JSON dan 503. Test: `server/test/authRoutes.test.ts`. |
| S3 | Límite propio en `/api/auth/*` | falta | `authRoutes.ts:147,188,233,244` no tienen límite propio. Sí lo hay en `vincularRoutes.ts:39`, `profileRoutes.ts:66`, `workspaceRoutes.ts:58`, `bots/botRoutes.ts:65` y `stickerLinkRoutes.ts:72` | media | S–M | Cada código acepta 3 intentos y cada destino recibe 5 envíos por hora, en constroad-auth. Falta el freno por IP del cliente (`cf-connecting-ip`). Propuesta P7. |
| S4 | Login seguro (OTP) | OK | `authRoutes.ts:49,185,241` (`GENERIC_OTP_RESPONSE`, `GENERIC_VERIFY_ERROR`) | — | — | Sin contraseñas. La respuesta es la misma para un destino conocido y uno desconocido. El código vive 7 días (`constroad-auth/src/config.ts:54`): es una decisión documentada. |
| S5 | Token de sesión | **arreglado** | `server/src/sessions.ts`: JWT de 24 h, ahora con `algorithms: ['HS256']` al verificar | baja | S | Test: `server/src/sessions.test.ts`. |
| S6 | Revocar un dispositivo que entró por código | falta | `server/src/requireSession.ts:38-43` corta al instante solo las webs vinculadas. `/salir` (`authRoutes.ts:288-297`) borra la cookie pero no revoca en constroad-auth | media | M | Propuesta P8. |
| S7 | Cookies de sesión `httpOnly`, `Secure` y `SameSite` | OK | `server/src/cookieDeDispositivo.ts:20-27`: `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`. `Secure` cuando `x-forwarded-proto` es https | — | — | Es la única cookie. En la web el JWT vive en memoria (`web/src/api.ts:16`). En el APK va en SecureStore (`app/src/auth/credentialStore.ts:10`). |
| S8 | Secretos fuera del cliente | OK | La única variable pública es `EXPO_PUBLIC_API_URL`. Se buscaron patrones de secreto en `web/dist`, `app/dist-ota` y `dist`: nada. `google-services.json` solo trae la clave cliente | — | — | `sourcemap: false` (`web/vite.config.ts:69`). |
| S9 | Secretos con valor por defecto literal | OK | `server/src/sessions.ts:13-19`: sin `JWT_SECRET`, producción no arranca | — | — | |
| S10 | Aislamiento: nadie ve los datos de otro | OK | ~30 rutas y eventos revisados: `chatService.ts:39-41,144,231,277,356,403,537`, `socket.ts:135` (no hay `join` del cliente), `fileViewRoutes.ts:23`, `eventRoutes.ts:85-113`, `debtService.ts:25-27`, `workspaces.ts:190-196`, `bots/botMessages.ts:36-52` | — | — | Detalle menor: `miembrosDelChat.ts:69` deja saber si un id de chat existe (riesgo bajo). |
| S11 | Validación en el server y asignación masiva | OK | Validadores en `shared/` (`validateBotPost`, `validateFormValues`, `checkDebtMovement`). Los `$set` salen de listas permitidas (`workspaces.ts:255-262`) | baja | L (zod) | No hay `create(req.body)` ni `$set: req.body`. |
| S12 | Consultas parametrizadas (inyección NoSQL) | riesgo bajo | Las regex se escapan (`chatService.ts:543`, `mediaLibraryRoutes.ts:43`). No hay `$where`. Express usa el `qs` extendido sin `query parser` simple | media | S | En lo revisado todo pasa por `typeof` o `String()`. Basta un handler futuro que lo olvide para que `?x[$ne]=` llegue a un filtro. Propuesta P9. |
| S13 | Montos recalculados en el server | OK | Deudas: solo las mueve el dueño (`debtService.ts:25-27`) y el saldo sale de los movimientos (`debtView.ts`). Topes y «no pagar de más» en `shared/src/debts.ts:177-188`. Concurrencia con `__v` | — | — | Lilachat no guarda montos de gastos: el total lo pone Portal. El reparto de formularios se valida en el server (`bots/botForms.ts:212`). |
| S14 | Rutas de admin cerradas | OK | `server/src/adminRoutes.ts:20-24`, `operators.ts:10,41-44`: sesión más superadmin leído de la base | — | — | |
| S15 | XSS en la web | OK | No hay markdown ni `dangerouslySetInnerHTML` con datos del usuario (solo arte fijo: `WinkSketch.tsx`). Los enlaces exigen http(s) (`shared/src/enlaces.ts:15`). CSP sin `unsafe-inline` (`cabecerasDeSeguridad.ts:31-59`) | — | — | |
| S16 | SSRF | OK con nota | La vista previa de enlaces bloquea IPs privadas, fija el DNS y revalida cada redirección (`vistaPrevia.ts:79-111`, `traerVistaPrevia.ts:15-24`). Stickers: lista de hosts (`shared/src/stickerLinks.ts:83`) | baja | S | Los webhooks de bots (`bots/botEvents.ts:68`) siguen redirecciones. Solo los configuran desarrolladores de una lista. |
| S17 | Debug apagado en producción | OK | Errores genéricos (`app.ts:296-312`). Sin rutas `/debug`. `X-Powered-By` **quitado** (`app.ts`, test en `server/test/health.test.ts`) | baja | S | Detalle menor: unos 30 handlers async sin `asyncRoute` (`chatRoutes.ts`, `meRoutes.ts`). Si Mongo falla, el pedido se cuelga en vez de dar 500. |
| S18 | HTTPS y HSTS | riesgo bajo | No hay `Strict-Transport-Security` en `cabecerasDeSeguridad.ts` | baja | S | Cloudflare quizá la agregue: falta verificarlo en el panel. |
| S19 | Dependencias (`npm audit --omit=dev`) | riesgo | Raíz: 4 críticas, 6 altas, 1 moderada. `app/`: 2 críticas, 11 altas, 15 moderadas | media | M | Detalle en §2.1. Propuesta P6. |
| S20 | Secretos en el historial de git | OK | 1 860 commits revisados con patrones de Mongo, PEM, AWS, Anthropic, OpenAI, Telegram, GitHub y tokens `lota_`. Solo aparecen fixtures, marcadores y la clave cliente de Firebase | — | — | Nada que rotar. El `.gitignore` solo cubría `.env` exacto y `app/.env.production` llegó a commitearse una vez (`8d6d09a3`, sin secretos). Ahora cubre `.env.*` y deja pasar `.env.example`. |
| S21 | Subidas multipart viejas en memoria | riesgo | `server/src/mediaRoutes.ts:19-27`: hasta 100 MB en RAM por pedido | media | M | Varias subidas a la vez presionan la mini de 8 GB. Solo afecta a APK anteriores al 30/11. |
| S22 | Flood por Socket.IO | falta | `socket.ts:82` (`maxHttpBufferSize` 1 MB). No hay límite por evento | baja | M | Requiere sesión. |
| S23 | `GET /api/bots/members` entrega teléfonos | riesgo bajo | `bots/botRoutes.ts:85-89` | baja | M | Lo hace sin pedir un permiso específico. Cambia el contrato con Agentes. |

### 2.1 Dependencias que alcanzan producción

| Paquete | Dónde | Sev. | ¿Arreglo sin cambio de versión mayor? | ¿Se alcanza en producción? |
|---|---|---|---|---|
| mongoose 9.9 y driver mongodb | server | crítica | sí | Driver: una respuesta cruzada por timeout es plausible con carga. Mongoose: los avisos de `sanitizeFilter` no aplican porque no se usa. |
| multer | server | alta | sí | Sí: DoS en subidas. |
| engine.io, ws, socket.io-adapter | server | alta | sí | Sí: DoS antes de autenticar. |
| body-parser, qs | server | alta | sí | Sí: DoS. |
| proxy-addr | server | crítica | sí | No: no se usa `trust proxy`. |
| maplibre-gl 5.24.0 | web | crítica | 5.24.2 | Bajo: los popups no usan `setHTML`. |
| shell-quote, cross-spawn, node-forge, @expo/cli… | app | crítica y alta | sí | No: son herramientas de build y no viajan en el APK. |

**No ejecuté `npm audit fix`.** Mueve el lockfile y `node_modules` del checkout que comparten otras sesiones. Además mongoose y el driver merecen correr la suite completa con la base de pruebas.

---

## 3. ¿`/media` sin sesión es aceptable?

**Cómo funciona hoy:**
- `GET /media/*` no pide sesión (`server/src/mediaServeRoutes.ts`, montado en `app.ts`).
- La ruta de cada archivo es `apps/lilachat/<chatId>/<tipo>-<fecha ISO>_<16 hex del SHA-256 del contenido>.<ext>` (`localMediaUploader.ts:95-99`).
- Las miniaturas van en `thumbs/<SHA-256 completo>.jpg`.
- No se puede listar la carpeta: responde 404, por `dotfiles: 'deny'` y `safeRelative`.

**Quién puede conocer una URL:**
- Todos los miembros del chat, incluidos los clientes de los canales de cliente (`messageView.ts:40-42`).
- Google, por el aviso de FCM con la miniatura (`pushService.ts:158-161,223`). Los chats secretos se excluyen.
- Los miembros del espacio, por la ficha de prospecto (`bots/prospectDesk.ts:143`).
- **Los bots y agentes ya reciben URL firmadas de 15 minutos** (`bots/botFiles.ts:20-48`, `botTriggers.ts:57-62`).

**Veredicto: adivinar la URL no es realista; el problema es que no se puede revocar.**
- 64 bits de hash más la fecha no se sacan por fuerza bruta.
- Pero la URL no caduca. Un ex miembro conserva las que vio y Google las recibe en los avisos.
- «Eliminar para todos» quita el mensaje pero **el archivo queda en disco** (`chatService.ts:376-380`), igual que en la purga de espacios (`workspacePurge.ts:17-20`).
- La respuesta sale con `Cache-Control: public, max-age=31536000, immutable`, así que Cloudflare puede guardar la copia un año.
- Como el repo es público, el formato del nombre también lo es.
- Para fotos de obra y documentos de clientes no basta con dejarlo así.

**Lo que ya se arregló hoy:**
- El XSS (S1).
- `/media/ota/*` ya no se sirve: era el mismo disco, pero los teléfonos leen el OTA por `/api/ota`.

**Propuesta P5:** URL firmadas con vencimiento (`?exp=&sig=`). Esfuerzo M.
- **Cómo:**
  - Se reutiliza el HMAC de `bots/botFiles.ts`.
  - Se firma al armar la URL absoluta (`toAbsoluteMediaUrl` en `messageView.ts`).
  - `mediaServeRoutes` valida la firma sobre la ruta y responde `Cache-Control: private`.
- **Plazos:**
  - Mensajes: 24 h, renovadas cada vez que el cliente pide la página del chat.
  - Avisos: 7 días.
- **Caché del APK:** sigue funcionando si la clave de caché de la imagen es la ruta sin firma (`cacheKey` en expo-image).
- **Transición:** durante unas semanas se acepta sin firma lo subido antes de la fecha de corte.
- **Qué se rompe:**
  - Avisos viejos, pasado su plazo.
  - URLs guardadas fuera de Lilachat. En Portal no apareció ninguna referencia a `/media/apps`; falta confirmarlo.
  - Los archivos que se guardan sin conexión por URL (`mensajesGuardados.ts`, `guardarYCompartir.ts`): hay que revisarlos.
- **Defensa de fondo, opcional (M):** servir los medios desde un subdominio sin cookies, por ejemplo `media.lilachat.constroad.com`.
- **Por qué no las otras opciones:**
  - Sesión más membresía por archivo (L): obliga a una cookie de sesión nueva en la web y a cambiar 84 `<Image>` del APK.
  - Dejarlo y documentarlo (S): no resuelve borrados ni ex miembros.
- **Complemento (S):** que «Eliminar para todos» mueva el archivo a una papelera. Las miniaturas compartidas por hash necesitan contar referencias antes de borrarse.

---

## 4. Propuestas para José

| # | Propuesta | Esfuerzo | Qué cambia para el usuario |
|---|---|---|---|
| P1 | **Términos de uso** en `/terminos`, enlazados junto a «Privacidad» antes del alta y en Ajustes | M (más el texto) | Se ve un enlace más. |
| P2 | **Aceptación registrada**: al crear la cuenta, una casilla **desmarcada** «Acepto los Términos y la Política de privacidad». El server guarda la fecha y la versión. Si la versión cambia, se pide de nuevo | M | Un paso más al registrarse. |
| P3 | **Política corregida** (§1.1) y enlace «Privacidad» en Ajustes del APK y la web | S | Nada. |
| P4 | **Aviso de IA y de automático**: pastilla «IA» en los mensajes de Lila, «Respuesta automática» en los de `autoReply`, y que la pastilla o el robot de un bot nunca los tape una foto ni un cargo | S | Se ve una etiqueta. |
| P5 | **URL firmadas para `/media`** (§3) y papelera al «Eliminar para todos» | M | Nada visible. Avisos de más de 7 días sin imagen. |
| P6 | **Subir dependencias**: `npm audit fix` sin `--force` en la raíz y `maplibre-gl` 5.24.2, con la suite completa y deploy | M | Nada. |
| P7 | **Límite por IP en `/api/auth/*`** con `crearLimiteDeIntentos` y `cf-connecting-ip`. En constroad-auth: cupo propio por llave de servicio o reenviar la IP del cliente | S + M | Nada, salvo frente a un ataque. |
| P8 | **Revocar dispositivos**: lista con «Cerrar sesión» en la app, y que `/salir` revoque en constroad-auth | M | Una pantalla nueva. |
| P9 | `app.set('query parser', 'simple')` y envolver los ~30 handlers async con `asyncRoute` | S | Nada (falta correr la suite). |
| P10 | **Explicación antes del permiso de contactos** en Android, y pedirlo al usarlo, no al abrir la app | M | Una pantalla antes del diálogo. |
| P11 | **Licencias**: reemplazar `app/LICENSE` (MIT de Expo) por un aviso de propiedad de ConstRoad, página «Créditos y licencias» y registro del origen de guiños, stickers y `llamando.m4a` | S–M | Un enlace en Ajustes. |
| P12 | **Inter servida desde la propia web** en vez de Google Fonts | S | Nada. |
| P13 | **HSTS**: confirmar en Cloudflare o agregarlo en `cabecerasDeSeguridad.ts` | S | Nada. |
| P14 | **Trámites de José**: inscribir el banco de datos ante la ANPD, comunicar los datos que salen del país y restringir la clave de Firebase en GCP al paquete y SHA-1 del APK | — | — |

## 5. Lo que se arregló en este cambio

| Arreglo | Archivo | Test |
|---|---|---|
| `.html/.svg/.xml/.js` de `/media` con `CSP: sandbox` y como descarga; `nosniff` en todo `/media`; un escape roto ya no cuelga el pedido | `server/src/mediaServeRoutes.ts` | `server/src/localMedia.test.ts` |
| `/media/ota/*` responde 404 | `server/src/mediaServeRoutes.ts` | `server/src/localMedia.test.ts` |
| El límite o un 5xx de constroad-auth da 503, no 401 | `server/src/authRoutes.ts` | `server/test/authRoutes.test.ts` |
| JWT verificado solo en HS256 | `server/src/sessions.ts` | `server/src/sessions.test.ts` |
| Sin `X-Powered-By` | `server/src/app.ts` | `server/test/health.test.ts` |
| `.gitignore` cubre `.env.*` | `.gitignore` | `git check-ignore` |

**As-is actualizados:** `specs/as-is/chat-medios-y-archivos.md` y `specs/as-is/plataforma-ingreso-y-sesiones.md`. El segundo además corrige que la web guarda el JWT en memoria, no en `localStorage`.

## 6. Lo que le falta a la skill `constroad-security` (para su dueño)

Texto propuesto para agregar al §7, «Modo auditoría», después de la última casilla:

```markdown
- [ ] Archivo subido servido desde el MISMO origen de la app con su extensión original:
      un `.html`/`.svg`/`.xml`/`.js` abierto por su enlace corre junto a la cookie de sesión.
      Va con `X-Content-Type-Options: nosniff` siempre y, para esos tipos,
      `Content-Security-Policy: sandbox` + `Content-Disposition: attachment`
      (o un origen de medios sin cookies). Ojo: un `app.use(cabeceras)` montado
      DESPUÉS de la ruta de medios no la cubre.
- [ ] HTML o markdown del usuario renderizado (`dangerouslySetInnerHTML`, `v-html`,
      `rehype-raw`, `marked`) sin sanear con DOMPurify; enlaces con `javascript:`.
- [ ] Cookie de sesión sin `HttpOnly` + `Secure` + `SameSite`; token de sesión en
      `localStorage` (cualquier XSS se lo lleva).
- [ ] Monto, precio, saldo o total que el server acepta del cliente en vez de
      recalcularlo de las líneas; un usuario que mueve el saldo de otro.
- [ ] Un 429 o 5xx de un servicio de identidad tratado como revocación: si la app
      llama desde UNA IP, el límite por IP del servicio es de toda la app y un
      flood anónimo desloguea a todos (§1 «la ausencia de respuesta nunca revoca»
      incluye «me limitaron»).
- [ ] `jwt.verify` sin `algorithms` fijo.
- [ ] `npm audit --omit=dev` con críticas/altas alcanzables en producción
      (en los gates, no solo a mano).
- [ ] Secretos en el HISTORIAL de git (no solo en HEAD): `git log --all -p` con
      patrones o gitleaks; si el repo es público, todo lo que apareció se ROTA (§2c).
- [ ] `.gitignore` con `.env.*` + `!.env.example`, no una lista de nombres.
- [ ] URL de archivos privados "de capacidad" (sin sesión) que no vencen: ¿quién
      más las recibe (push, clientes externos, ex miembros, CDN con `public`)? y
      ¿el archivo se borra al borrar el mensaje?
```

También convendría agregar al §5 una línea: «Express: `app.disable('x-powered-by')`; `query parser` simple si ninguna ruta usa corchetes».

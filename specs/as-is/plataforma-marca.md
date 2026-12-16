# As-is · Plataforma · Marca: Obrix

## 1. Qué es

El nombre visible y el logo de la app de chat de ConstRoad. Desde el **15/12/2026** se llama
**Obrix** (antes Lilachat). José eligió el nombre y el logo en el prototipo One UI
(`.stitch-work/out_o9/v5/index.html`, opción «Nombre: Obrix», color «Grafito + lila»).

**Fecha de corte:** 15/12/2026.

## 2. Qué hace hoy

### Logo

- **Una sola geometría** en `shared/src/marca.ts` (`LOGO`, `svgDelLogo`): una baldosa grafito de
  esquinas redondeadas con cuatro bloques; tres blancos y el de abajo a la derecha en el acento
  lila. El prototipo lo dibuja en 32 unidades (radio 10, bloques de 6 en 9 y 17); acá va en 1024.
- **Colores de los tokens**, sin hex sueltos: `logoTile` y `onLogoTile` en `shared/src/tokens.ts`
  (claro: baldosa grafito y bloques blancos; oscuro: baldosa clara y bloques casi negros) y el
  acento `primary` (claro) o `brandPrimary` (oscuro). El test `marca.test.ts` lo exige.
- El riel de la web no tiene colores propios desde el 16/12: usa el fondo de la lista y el acento, en los dos modos
  (se quitaron `rail`, `onRail`, `railActive` y `onRailActive`).
- `<Logo>` lo dibuja igual en el APK (`app/src/ui/Logo.tsx`) y en la web (`web/src/ui/Logo.tsx`).
- **Íconos generados, nunca a mano:** `npx tsx scripts/iconos-de-la-app.mts` escribe:
  - APK (`app/assets/`): `icon.png`, `android-icon-foreground.png` (solo bloques, en el 66 % central),
    `android-icon-background.png` (grafito liso), `android-icon-monochrome.png` (bloques blancos,
    para el ícono temático), `splash-icon.png`, `favicon.png`, `store-icon.png` (el que sube LilaStore)
    y `notification-icon.png`.
  - El ícono chico de las notificaciones de llamada, por densidad
    (`app/modules/llamada-entrante/android/src/main/res/drawable-*/notification_icon.png`).
  - Web (`web/public/icons/`): `icon-192.png`, `icon-512.png`, `maskable-512.png` y
    `apple-touch-icon.png` (a sangre) y la tarjeta al compartir `og-1200x630.png`.
- El ícono y el nombre del APK son **nativos**: una OTA no los cambia, hace falta un APK nuevo.

### Logo animado (José 15/12/2026, como el de Kasalia)

- **Un solo guion** en `shared/src/markMotion.ts`: cada bloque blanco se traza (contorno metido medio
  trazo hacia adentro, así el dibujo terminado es el logo quieto), se rellena, y el acento aparece al
  final creciendo de 0,9 a 1. Todo termina en ~1,1 s. Después, si se pide, **3 pulsos** de opacidad y
  se queda quieto: nunca una animación sin fin (Maestro no asienta). Con «reducir movimiento», el logo
  completo desde el primer cuadro.
- **Web** (`web/src/ui/ObrixMark.tsx` + keyframes `obrix-*` en `index.css`): se dibuja en el ingreso
  por correo y en «Vincular» (`EmailSignIn.tsx`, `PantallaDeVincular.tsx`) y en la espera del perfil
  (`BootSplash.tsx`, `pantalla-cargando`, con pulso). `<Logo>` es el `ObrixMark` quieto.
- **APK** (`app/src/ui/ObrixMark.tsx`, Reanimated + react-native-svg; `strokeDashoffset` con
  `withTiming`): se dibuja en el ingreso (`PhoneScreen`, `WorkspaceEntryScreen`). En el arranque
  (`pantalla-cargando` de `App.tsx`) empieza **redondo, como el ícono del splash nativo** de Android
  (160 dp, `SPLASH_MARK_DP`, siempre grafito, también en modo oscuro), se vuelve baldosa en 420 ms y
  pulsa 3 veces. Medido en el emulador (15/12): splash nativo → ~2 s de ventana gris mientras carga el
  JS (ya pasaba antes) → la marca → la lista.

- **En el ingreso responde a la persona (José 16/12, prototipo `out_o9/v9`):** `markFeedback` en
  `shared/src/markMotion.ts`, con test. Al terminar de dibujarse suelta **dos ondas** que se apagan solas;
  cada dígito del código hace saltar un bloque (`hopBlockOf`); mientras la petición está en camino los
  bloques se turnan y son el indicador de carga (se detienen con la respuesta y, si nunca llega, a los
  60 s); con un código malo se sacude. Con «reducir movimiento», nada de eso. Se pide con `answer` en
  `ObrixMark` (web: keyframes `obrix-wave/hop/busy/shake`; APK: `app/src/ui/markAnswer.tsx`); sin
  `answer`, el logo es el de siempre.

- **Cabecera (José 15/12: «¿por qué no veo la animación cuando recargo?»):** el logo de la lista de
  chats se dibuja **una vez por carga de página o arranque de la app** (`claimOpeningDraw` en
  `shared/src/markMotion.ts`; `draw="opening"` en `ChatList.tsx`, `PhoneListHeader.tsx` y
  `ChatRail.tsx` de la web, `motion="opening"` en `ChatsHeader.tsx` del APK). Una cabecera que se
  vuelve a montar en la misma corrida (otra pestaña, otro espacio) muestra el logo quieto.

### Nombre visible

- «Obrix» en todo lo que lee una persona: `app.json › name` (el nombre bajo el ícono) y los textos de
  permisos de Android; el manifest, el `<title>`, `apple-mobile-web-app-title` y los `og:*` de la web;
  las pantallas del APK y de la web (ingreso, bienvenida, ajustes, bloqueo, actualización,
  invitaciones, novedades); los avisos nativos (`AvisoDeMensaje.kt`, `ServicioEnPrimerPlano.kt`) y
  los de la web (`sw.js`, `browserNotice.ts`); los mensajes del server (426, formularios viejos,
  avisos de «se unió»); las páginas legales (`web/src/legal/`); el nombre de los archivos que
  baja el teléfono (`Obrix-AAAA-MM-DD-HHMM-n.jpg`) y del chat exportado (`Chat de Obrix con ….txt`).
- **Los correos** salen de constroad-auth con el nombre de `nombres-de-app.ts`: `lilachat → Obrix`
  (repo constroad-auth, 15/12/2026). La llave sigue siendo `lilachat`.
- Quedan con el nombre viejo, a propósito, los identificadores: las cabeceras `X-Lilachat-*` del API
  de bots (contrato con apps de terceros), el agente `LilachatBot/1.0` de las vistas previas, el
  `User-Agent` de los mosaicos de mapa, campos como `selloLilachat` o `enLilachat` y los comentarios.
- Las notas de versiones viejas ya publicadas en LilaStore conservan su texto; las nuevas salen con
  «Obrix <versión>» (`releaseNotesText`).
- **Tonos de personas y canales (16/12):** `avatar1`…`avatar6` y `onAvatar` en `shared/src/tokens.ts`, los seis sólidos del
  prototipo; cómo se usan, en `plataforma-ajustes-tema-disposicion.md`.
- **Panel flotante (16/12):** token `sheet` (`#f3f3f5` en claro, `#1c1c1f` en oscuro), el gris de la hoja de emojis y stickers.
- **Llamadas (16/12):** tokens `call-top`, `call-bottom`, `call-stage`, `call-bar`, `call-end`, `call-tile-1…4` y `on-call`, iguales en
  los dos modos: la llamada siempre va sobre su fondo oscuro (`llamadas.md`).
- **Paleta y letra (16/12):** la del prototipo One UI («Grafito + lila», `out_o9/v5`) en `shared/src/tokens.ts`:
  grafito y negro neutros con el lila como acento (`#6a45d9` / `#b39dff`). La web dibuja con Manrope
  (`typography.fontFamily`, cargada en `web/index.html`); el APK, con la fuente del sistema hasta que la embeba.

## 3. La dirección: obrix.constroad.com (José 15/12/2026)

- **Dirección principal:** `obrix.constroad.com` (`shared/src/appHosts.ts`: `APP_WEB_URL`). Con ella se
  generan las invitaciones, los enlaces de llamada, las páginas legales, las URL de medios y el
  callback de constroad-auth. Torre la sirve con el hostname de la app `chat`.
- **`lilachat.constroad.com` queda como alias** (su regla del túnel no se borra):
  - una página que abre una persona (GET con `text/html`) va con **302** a la misma ruta en obrix
    (`server/src/canonicalHost.ts`; 302 y no 301 para poder deshacerlo);
  - la API, el socket, la OTA, `/.well-known` y el service worker responden ahí mismo: los APK
    hasta la 0.1.194, los bots, Portal y la OTA siguen llamando a la dirección vieja;
  - los enlaces compartidos antes se siguen leyendo (`APP_ORIGIN_PATTERN` acepta las dos) y los
    medios guardados con la dirección vieja siguen siendo nuestros (`ownMediaRelative`).
- **En la web hay que volver a entrar una vez:** la sesión, los datos locales (IndexedDB) y los avisos
  del navegador son por dirección. La PWA instalada con la dirección vieja abre la nueva en el navegador.
- **APK 0.1.195:** API (`app/lila.json`) y OTA (`updates.url`) en obrix; los App Links abren las dos
  direcciones.

## 3-bis. Lo que NO cambió con el nombre (y por qué)

Si cambia, se cortan las apps instaladas y las sesiones:

| Qué | Valor que se queda |
| --- | --- |
| Paquete Android | `com.lilachat.app` (cambiarlo es otra app: cada teléfono reinstala y pierde sus datos) |
| `slug` de Expo | `lilachat` |
| Slug en LilaStore | `lilachat` |
| App en Torre | `chat` |
| Cookies, storage keys, cabecera `x-lilachat-build`, `X-Lilachat-*` del API de bots, paquete `@lilachat/shared` | Igual |

## 4. Pruebas

**Unit:** `shared/src/appHosts.test.ts` y `server/src/canonicalHost.test.ts` (la dirección y el alias); los tests de textos de shared, server, app y web esperan «Obrix»; `shared/src/marca.test.ts` (geometría del prototipo, colores de tokens, zona
segura del adaptativo, variante a sangre y monocroma); `shared/src/markMotion.test.ts` (orden, fin,
reducir movimiento, morph del splash); `web/src/ui/ObrixMark.test.tsx` (quieto, dibujado, sin
movimiento, pulso finito).

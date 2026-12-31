# As-is · Plataforma · Versiones, OTA, actualización y respaldos

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`.

## 1. Qué es

Cómo llega código nuevo a cada equipo y cómo se protegen los datos:

- APK por LilaStore, actualización dentro de la app y versión mínima.
- OTA propia de Expo (solo JavaScript) firmada por José.
- La web: versión nueva y service worker.
- «Novedades» de cada versión, según a quién le toca.
- Respaldo nocturno del server y respaldo cifrado de cada teléfono.
- Reportes de errores de la app.

**Fecha de corte:** 31/12/2026. APK en el repo: **0.1.200 (versionCode 201)**, runtime
`41594a76…` leído del APK (`app/ota-runtime.json`; un worktree en `.claude/worktrees/` resuelve el mismo).
Fuentes: código, `git log`, `specs/DEPLOY.spec.md` §4 y §4-bis,
`specs/ARCHITECTURE.spec.md` §37, §44, §97, §106, §119, §137, y `docs/RESPALDOS-RUNBOOK.md`.

## 2. Qué hace hoy

### Server

- **OTA propia** (`server/src/ota/otaRoutes.ts`, `otaProtocol.ts`, `otaStore.ts`,
  `otaCertificate.ts`; montada en `/api/ota` antes del `express.json`):
  - Públicas: `GET /manifest` y `GET /assets/:hash`. Exige `expo-platform: android`.
  - Del publicador, con `OTA_PUBLISH_TOKEN`: `PUT|HEAD /assets/:hash`, `POST /updates`.
  - Verifica la firma con el certificado público; nunca firma.
  - Guarda en `ota/` del disco de medios, las últimas 10 por runtime.
    Sin disco: 503 con `Retry-After`, nunca 404.
  - 06/11: un server que reinicia ya no pide una marcha atrás falsa.
- **Versión mínima** (`minimumVersion.ts`): lee el mínimo de LilaStore
  (`/api/v1/apps/lilachat/min-version`), lo recuerda 10 min y responde **426** a una app
  que manda `x-lilachat-build` menor. Sin respuesta de LilaStore no bloquea a nadie.
  `/crash` y `/health` quedan abiertos. Desde el 16/12/2026 el mínimo es **196** (0.1.195, Obrix).
- **¿Tiene el APK?** `GET /api/me/android-app` lo responde con el token de push
  (`androidApp.test.ts`). Lo usa la franja de instalar de la web.
- **Service worker de la web** (`serviceWorker.ts`): `/service-worker` (y `/sw.js`) con
  `no-store`; la versión sale del hash del `index.html`. `staleAssets.ts` sirve los
  archivos con versión en el nombre.
- **Respaldo nocturno** (F7, `backupCron.ts` + `backupRunner.ts`):
  - `mongodump` + manifiesto de media → `tar.gz` en `BACKUP_DIR`.
  - Corre si ya pasó las 04:00 de Lima y no hay uno de hoy (no depende del minuto).
  - Retención 30 días (`shared/src/backup.ts`).
  - Manual: `POST /api/backup/run`, solo operadores. Export de un chat:
    `GET /api/backup/export/:chatId` (la membresía es el permiso).
  - Restaurar: `scripts/restore.ts`.
- **Respaldo de cada teléfono** (F12.1, `respaldoRoutes.ts`, `/api/respaldos`):
  - Depósito: recibe un archivo cifrado que no puede abrir.
    `PUT /` por streaming con `x-huella`; `POST /huellas`; `GET /ultimo`; `GET /estado`;
    `GET /:nombre`.
  - Guarda 2 por persona (`RESPALDOS_QUE_QUEDAN`), tope 200 MB.
  - Activarlo pide correo verificado, salvo a quien ya tenía respaldos.
  - Disco externo `/Volumes/CONSTROAD-BACKUP/lilachat-datos` con marca `.lilachat`
    (`respaldoDisco.ts`, `disco.ts`, `plazo.ts`): ausente o colgado → 507.
  - Cada intento se cuenta por motivo y por día (`backupAttempts.ts`, 23/10).
  - Copia diaria a restic en la mini: `scripts/copia-a-la-mini.sh` (7/4/12).
- **Reportes de errores** (`crashRoutes.ts`, `POST /api/crash`): sin sesión, a propósito.
  Lista cerrada de apps (`lilachat`, `lilastore`, `timon`), tope de tamaño, 60 por minuto.
  Va al log de errores y a Telegram, deduplicado.

### APK

- **OTA silenciosa** (`app/src/updates/`): `SilentUpdateHost.tsx` +
  `useActualizacionSilenciosa.ts`. Revisa al abrir, al volver y cada 30 min (5 min entre
  revisiones). **Aplica** solo al volver tras ≥ 2 min fuera, sin llamada y sin cola de
  envío (`applyPolicy.ts`). Nunca recarga en fondo. Hasta el 01/12 eran 10 min: la gente
  seguía días con el código viejo porque no salía tanto ni tocaba «Reiniciar» (José 01/12).
  - `heldWork.ts` (17/12): ni el reinicio solo ni «Reiniciar» / «Actualizar» ocurren con algo abierto encima (puede ser un formulario a medias), fotos en el campo o una nota de voz grabándose. Antes, 2 min fuera de la app borraban un formulario a medias.
  - La píldora se dibuja sobre toda hoja o panel (17/12): dentro de un espacio casi todo lo es (servicio, despacho, hilo) y quedaba tapada. Solo el bloqueo de la app y una llamada la ocultan.
  - `UpdatePromptHost.tsx` + `updatePrompt.ts` (José 28/11): una píldora bajo la cabecera,
    sobre cualquier pantalla (canales de Espacios incluidos), montada en
    `NavegacionDeSesion`. Con una OTA ya bajada dice «Hay una actualización · Reiniciar»
    (`restartDecision`: no durante una llamada; con mensajes o fotos sin enviar avisa y
    espera). Con un APK nuevo y la banda de la lista tapada (chat o canal abierto, otra
    pestaña) dice «Obrix X · Actualizar» y lleva a la banda. Sin revisiones propias: lee
    `useUpdates()` y el aviso que publica `useActualizacionesDeLaApp`.
  - `runningCode.ts`: Diagnóstico dice «Incluido en el APK» o «Actualización <id>».
  - `updatesLogFile.ts`: vacía el log de expo-updates al arrancar (se comía la memoria).
- **APK nuevo** (`app/src/settings/`):
  - `versionApi.ts` pregunta a LilaStore. Sin respuesta dice «no se pudo», nunca «al día»
    (`actualizacion.ts`).
  - `BandaDeActualizacion.tsx` arriba de la lista; descartable por versión
    (`avisoDeActualizacion.ts`).
  - `useActualizador.ts`: baja el APK con progreso, **verifica el sha256**
    (`installDecision.ts`, falla cerrado) y abre el instalador (`modules/instalador-apk`,
    `installSession.ts`). La pantalla no se apaga mientras baja; un corte reintenta una
    vez (`updateRetry.ts`).
  - `BuscarActualizacionesAjuste.tsx` y `abrirTienda.ts`: mandan a LilaStore o al navegador.
  - `UpdateLockScreen.tsx` (`updateLock.ts`): bajo el mínimo, no se descarta.
  - `NovedadesDeLaVersion.tsx` + `WhatsNewHost.tsx`: «Novedades» una vez.
- **Respaldo del teléfono** (`app/src/respaldo/`):
  - Cifrado con la passphrase (`passphraseDeRespaldo.ts`, `shared/respaldoCifrado.ts`,
    scrypt). Sin passphrase no hay recuperación.
  - Por trozos y por huella (`planDeRespaldo.ts`, `correrRespaldo.ts`,
    `archivosDeRespaldo.ts`, `libroDeRespaldos.ts`).
  - En fondo con WorkManager; sube con wifi y cargando (`tareaDeFondo.ts`,
    `condicionesDelTelefono.ts`).
  - Restaurar: `restaurar.ts`, `planDeRestauracion.ts`, `settings/RestaurarRespaldo.tsx`
    (sale sola en un teléfono nuevo).
  - Ajustes: `RespaldoAjuste.tsx`, `BackupScreen.tsx` (`backupApi.ts`). «Respaldo del
    servidor» solo para operadores.
  - `missingKeyReport.ts`: reporta una clave que falta.
- **Una app de desarrollo no reporta al server** (`__DEV__` en `reportToServer`, 10/12): una prueba del emulador llegaba al Telegram de José como si fuera un teléfono.
- **Reporte de errores:** `ui/ErrorBoundary.tsx` + `ui/reportarError.ts`; cola de
  pendientes (`shared/crashReport.ts`, hasta 10).

### Web/PWA

- **Versión nueva** (`web/src/ui/webUpdate.ts`, `newVersion.ts`, `NewVersionBand.tsx`):
  un solo aviso «Hay una versión nueva», sobre cualquier pantalla (Personal, espacios, chat, hilo, formulario) desde `App.tsx`: píldora bajo la cabecera (17/12; antes solo en la lista de Personal y en Dali). «Ahora no» lo aparta 30 min. Dos señales: el SW que espera y el `index.html`
  publicado. Se pregunta al volver a la pestaña y, con ella al frente, cada 30 min. «Recargar» no recarga si hay un formulario con algo escrito (`useHeldForm`, dentro de `useAskToClose`), archivos en el campo, una nota de voz grabándose o algo sin enviar (`local/unsavedWork.ts`): lo dice.
- **Service worker** (`web/public/sw.js`, registrado por `pwa/serviceWorker.ts` solo en
  producción): precarga el shell, assets cache-first, push y clic. Al abrir, la app guardada responde en el acto y la
  red la renueva detrás para la próxima vez (17/12: esperar la red dejaba hasta 4 s el ícono quieto de Android antes del
  logo que se mueve); sin app guardada, la red con 4 s de espera. La versión nueva se activa al tocar «Recargar». «Recargar» siempre pasa por `activarVersionNueva` (18/12: con solo la señal del bundle nuevo hacía un `reload` simple y el worker en espera no se activaba, la banda quedaba en «Instalando…»): le pide `activar` al worker en espera y, si el mando no cambia en 4 s, recarga igual.
- **Versión visible:** commit corto en Ajustes (`webVersion.ts`, `__WEB_VERSION__`).
- **Chunks diferidos** que fallan tras recargar: `lazyChunk.ts`.
- **Novedades:** `ui/WhatsNewDialog.tsx`.
- **Instalar:** ver `plataforma-ajustes-tema-disposicion.md`.
- **Respaldo:** la web no tiene respaldo propio (es local-first con IndexedDB y el
  server tiene todo).

### Shared

- `releaseNotes.ts`: el catálogo de novedades, `ReleaseAudience` (`all`, `personal`,
  `spaces`), `notesToShow`, `updateMatters` (avisar solo a quien le toca).
- `otaPublish.ts`: manifiesto, `assertRuntimeMatches`, `rollbackDirective`, conteo de
  hosts de desarrollo en el bundle.
- `backup.ts`, `respaldoCifrado.ts`, `respaldoPorTrozos.ts`, `crashReport.ts`.

## 3. Diferencias APK vs web

| Tema | APK | Web/PWA |
| --- | --- | --- |
| Código nuevo | OTA en silencio; nativo pide APK | Cada deploy; banda «Recargar» |
| Versión mínima | 426 del server + pantalla que bloquea | No aplica (no manda build) |
| Novedades | `WhatsNewHost` | `WhatsNewDialog` |
| Respaldo | Cifrado por el teléfono al disco de la mini | No hay |
| Errores | `/api/crash` con cola local | Solo a la consola (`ui/ErrorBoundary.tsx`); no llama a `/api/crash` |

## 4. Historia reciente (APK y OTA)

- **22/10** · Pantalla que bloquea bajo la mínima (0.1.136). El server responde 426
  (0.1.144). Actualizar con sesión propia del instalador (0.1.146).
- **23/10** · Medios propios sin lila; cada intento de respaldo cuenta (0.1.155).
  Novedades una vez por versión.
- **24/10** · Avisar de una versión solo a quien le toca (`audience`).
- **25/10** · OTA propia y 0.1.171. Las dos primeras OTA traían la URL del emulador:
  rollback y el publicador ahora se niega.
- **28/10** · 0.1.172 (aviso en frío), 0.1.173 (contestar bloqueado), 0.1.174
  (ubicación en vivo).
- **29/10–30/10** · Vaciar el log de expo-updates; 0.1.175 más liviano.
- **01/11** · 0.1.176: Lilachat como destino de «Compartir».
- **02/11** · 0.1.177 a 0.1.179: plan de fluidez (ver `plataforma-fluidez-y-planes.md`).
- **04/11** · 0.1.180: ingreso por espacio, sin OTA (entra al runtime).
- **06/11** · 0.1.181: mapa nativo.
- **11/11** · 0.1.182: stickers animados en Lottie.
- **13/11** · 0.1.183: videollamada en ventana chica.
- **15/11** · 0.1.184 a 0.1.188: medición AR del IAA.
- **16/11** · 0.1.189: el aviso se dibuja antes de cualquier red.
- **15/12** · **0.1.194 (195): Lilachat pasa a llamarse Obrix** (nombre, ícono, splash y logo animado;
  `plataforma-marca.md`). Probada encima de la 0.1.193 en el emulador: la sesión y los chats siguen,
  sale «Novedades · Obrix 0.1.194»; `rn-smoke` 3/3. Mínima en LilaStore **195** el mismo día: todo
  teléfono con un APK anterior ve su pantalla que bloquea (con el texto viejo, «Actualiza Lilachat») y el server
  le responde 426, así que se actualiza desde la app. OTA `eee7e90a` al runtime nuevo `361abfb1`.
- **16/12** · **0.1.195 (196): la API y la OTA del APK pasan a `obrix.constroad.com`.** LilaStore
  `6b22751f`, sha256 `3404ca62…`, igual al de la descarga. Instalada encima de la 0.1.194: la sesión
  sigue, `rn-smoke` 3/3. Mínima **196** el mismo día: con `x-lilachat-build: 195` las dos direcciones
  responden 426. Un OTA nuevo solo llega a quien tiene la 0.1.195.
- **17/12** · **0.1.196 (197): ícono nuevo de Obrix** (publicado el 17/12, sobre c663d438), dos piezas (`plataforma-marca.md`). José: «se ve muy pequeño» y «se parece mucho al de
  Windows». Cambia lo nativo (ícono, splash, aviso), así que su runtime de OTA es otro. El logo de adentro y su animación van también en la OTA de la 0.1.195.
- **16/12** · **Tres subidas de OTA cortadas por un 502** (chat-motion dos veces y la de la flecha):
  el publicador subía apenas se empujaba, y Torre desplegaba ese push 2-10 min después y reiniciaba
  el server en medio de la subida. El candado `app-probada` cuenta cada intento, así que cada corte
  costó otra prueba de arranque. Desde entonces `/api/health` dice el `sha` del release, `ota-publish`
  no sube nada hasta que el server corra el HEAD (tope 10 min) y cada asset reintenta un 502/503/504.
- **18/12** · OTA `0e6729b0` (git 140f101, runtime 61c830af = APK 199): voz y editor de fotos. **Trampa del
  fingerprint:** Expo guarda la RUTA de cada módulo nativo, no solo su contenido. El mismo commit resolvía
  `fbf09d24` en el checkout principal (su `app/node_modules` propio) y `61c830af` en un worktree que ve
  `app/node_modules` por symlink, igual que el build del APK; la guarda «cambió algo nativo» frenó la OTA sin
  haber cambio nativo. Se publica desde donde resuelve el runtime del APK (comprobar con
  `npx expo-updates runtimeversion:resolve --platform android` en `app/`). El candado `app-probada` toma el
  sello de `rn-smoke` del repo del `cd` que va después de `;` o `&&`.
- **15/12 (noche)** · **Ningún teléfono con 0.1.194 recibía los OTA.** El APK publicado (LilaStore
  6b21fa85, sha256 `dd536eb4…`) trae `assets/fingerprint` = `20a385af…`; `--record-apk` había anotado
  en `app/ota-runtime.json` el runtime que resolvía el checkout (`361abfb1`), y los OTA `eee7e90a`,
  `af55daad` y `85462f2f` fueron a ese runtime. En el log de Torre los teléfonos pedían
  `runtime=20a385af current=8e7c7564 -> noUpdateAvailable` (8e7c7564 = el bundle de fábrica);
  reproducido en el emulador con el mismo APK. El checkout principal y el que compiló el APK
  resuelven los dos `361abfb1`: la diferencia nace en el build (probablemente por el entorno del
  release; no verificado). Arreglo: `--record-apk` lee el runtime del APK (`runtimeOfApk`) y guarda
  aparte el que resuelve el checkout (`checkoutRuntime`); el OTA va al runtime del APK, y la guarda
  de «cambió algo nativo» compara el checkout contra `checkoutRuntime`.
- **28/11** · El aviso de versión y el «Reiniciar» de una OTA bajada salen sobre cualquier
  pantalla. Antes la banda vivía solo arriba de la lista de Chats: quien trabaja dentro de
  un canal no la veía, y una OTA bajada esperaba 10 min fuera de la app sin envíos.
- **17/12** · APK 0.1.198 (199) publicado desde `243d2294` (sha256 `f2e1317b…5547b42b63`,
  runtime `61c830af`, versión mínima sin cambio en 196). Smoke sobre la 0.1.197 instalada:
  24 de 25 aperturas en frío limpias, 12 de ellas con logcat completo (cero FATAL, ANR, OOM y
  JS; PSS 227 MB). Una apertura del tercer smoke falló **sin causa conocida**: corría a la vez
  el emulador de otra sesión y su log no se guardó. No se reprodujo.
- **23/12** · APK **0.1.199 (200)** publicado (release `403d8ae2`, LilaStore `6b2bf26f`, sha256
  `80b40c22…`, 51,5 MB, runtime **`3e034929`** anotado en `0163fd9e`). Trae el área adicional con AR
  y ocultar medidas. Smoke en `lilarte-tablet` (en `lilachat-qa` hay un build de debug con otra firma
  y da `INSTALL_FAILED_UPDATE_INCOMPATIBLE`).
- **24/12** · OTA `7ce842e9` (git `1dab9bb`, runtime `3e034929`): «Agregar al informe». Se publicó
  desde un clon de `origin/main` en `.claude/worktrees/ota-1224`. En el scratchpad, el mismo clon
  resolvía `8369ba8c` (las rutas relativas a `node_modules` entran en la huella). Además, el candado
  `app-probada` anota `last-publish` aunque el comando falle, y eso pidió tres smokes. Receta en
  `DEPLOY.spec.md` §4-bis.2.
- **31/12** · APK **0.1.200 (201)** publicado (release `13c9572b`, LilaStore `6b36baa7`, sha256 `242c5c15…`, 54 880 397 bytes, runtime
  **`41594a76`**, del APK y del checkout). Trae de vuelta `renderTile`/`forgetTile` del módulo
  `pdf-pages` (los cuadros nítidos del PDF hasta 1600 %, revertidos el 29/12) y el arreglo de
  «Llamadas» (`6d92309e`). Dos compilaciones murieron por disco (de 7,4 a 0,9 GB con otro emulador
  arriba) y una por `OutOfMemoryError` de R8 tras 18 min en frío; la siguiente, con un daemon nuevo,
  terminó en 7 min 31 s.
  Smoke en `lilarte-tablet` sobre 0.1.199: 3 aperturas en frío limpias (heap 19 MB). Zoom con el debug
  `com.lilachat.app.e2e` del mismo nativo contra el arnés (`E2E_DRIVE=1 E2E_WA_OLD=1`): `pdf-zoom-plan.yaml`
  verde, pero sus capturas de 1600 % caen en papel en blanco del plano (no prueban la nitidez); a mano
  sobre «SALA COMEDOR» la letra sale nítida a 1600 % y los cuadros (`0-t20096-…png`, 512 px) se dibujan.
  Descarga real `/d/6b36baa7…`: nombre, `etag`, tamaño y sha256 del archivo bajado iguales al local.

## 5. Diseños de Stitch

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `u-01-actualizacion-obligatoria` | Implementado (22/10) | `UpdateLockScreen.tsx`; spec §97. No está en INVENTARIO ni en local |
| `backup.png`, `configuracion-backup.png`, `restaurar.png` (F7) | Implementados con otro alcance (respaldo cifrado F12) | `BackupScreen.tsx`, `RestaurarRespaldo.tsx`; fidelidad no auditada |

## 6. Pendientes y deuda conocida

- **La OTA sigue en el server propio.** La decisión del 02/11 es pasarla a LilaStore
  con un APK nuevo. `app.json` → `updates.url` sigue en
  `lilachat.constroad.com/api/ota/manifest`. **Verificado en código.**
- El disco de respaldos en la mini: el backlog dice que producción respondía 507
  `disco_ausente` hasta montarlo. Estado actual **no verificado** (backlog 67).
- El respaldo nocturno guarda solo la LISTA de media: el comentario supone que los
  archivos viven en lila, pero desde el 23/10 están en el disco propio
  (`CHAT_STORAGE_ROOT`). Si ese disco tiene copia: **no verificado**.
- `updateLock.ts` dice que «el server todavía no rechaza versiones viejas»; desde el
  22/10 sí (426). **Verificado en código** (comentario viejo).
- OTA solo para Android (`expo-platform !== 'android'` → 400). **Verificado en código.**
- La web no reporta sus errores al server: un fallo en el navegador solo queda en la
  consola de quien lo sufre. **Verificado en código** (`web/src/ui/ErrorBoundary.tsx`;
  ningún archivo de `web/src` llama a `/api/crash`).
- Chrome advierte «archivo dañino» al bajar el APK desde la web; no se arregla desde el
  server. **Según spec** (backlog 50).
- LilaStore debería declarar `USE_FULL_SCREEN_INTENT` al actualizar. Derivado a su
  sesión. **Según spec** (backlog 55).

## 7. Pruebas

**Unit (server):** `server/src/ota/otaRoutes.test.ts`, `otaMount.test.ts`,
`otaCertificate.test.ts`, `minimumVersion.test.ts`, `androidApp.test.ts`,
`serviceWorker.test.ts`, `staleAssets.test.ts`, `backupCron.test.ts`,
`backupRoutes.test.ts`, `backupAttempts.test.ts`, `respaldoRoutes.test.ts`,
`disco.test.ts`.

**Unit (shared):** `releaseNotes.test.ts`, `otaPublish.test.ts`, `backup.test.ts`,
`respaldoCifrado.test.ts`, `respaldoPorTrozos.test.ts`, `crashReport.test.ts`.

**Unit (APK):** `app/src/updates/applyPolicy.test.ts`, `runningCode.test.ts`,
`updatesLogFile.test.ts`; `app/src/settings/actualizacion.test.ts`,
`actualizacionInfo.test.ts`, `avisoDeActualizacion.test.ts`, `installDecision.test.ts`,
`installSession.test.ts`, `updateLock.test.ts`, `updateRetry.test.ts`,
`novedades.test.ts`; `app/src/respaldo/planDeRespaldo.test.ts`,
`planDeRestauracion.test.ts`, `missingKeyReport.test.ts`.

**Unit (web):** `web/src/ui/webUpdate.test.tsx`, `newVersion.test.ts`,
`webVersion.test.ts`, `WhatsNewDialog.test.tsx`, `lazyChunk.test.ts`,
`lazyChunkUsage.test.ts`, `web/src/pwa/swRoutes.test.ts`.

**Scripts:** `scripts/qa-backup-restore.ts`, `scripts/verificar-copia.sh`.

**Maestro:** ninguno. Cada APK pasa `rn-smoke` en el emulador antes de publicar
(DEPLOY §4.5).

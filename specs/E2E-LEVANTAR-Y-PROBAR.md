# Obrix (antes Lilachat): levantar y probar de punta a punta, en la web y en el APK

> Para una sesión que arranca sin contexto (24/12/2026). Todo sale del repo, de
> `specs/DEPLOY.spec.md`, `specs/as-is/plataforma-pruebas-sin-jose.md`, los encabezados de
> `scripts/e2e-dali.ts` y `app/.maestro/*.yaml`, y los scripts de constroad-gates 1.61.5.
> Lo no comprobado dice **por confirmar**. Si algo deja de ser cierto, corrígelo aquí.
> Publicar en detalle: `DEPLOY.spec.md`. Módulos: `AS-IS-INDICE.md`.

En los bloques, `G` es la carpeta del plugin constroad-gates más nuevo:

```bash
G=$(ls -d ~/.claude/plugins/cache/constroad-skills/constroad-gates/*/ | sort -V | tail -1)
```

## 1. Qué es cada pieza y sus puertos

| Pieza | Qué es | Local | Producción |
| --- | --- | --- | --- |
| `server/` | Express + Socket.IO, un proceso. En producción sirve también `web/dist` | `:4003` (`server/src/config.ts`) | Torre, app `chat`, `https://obrix.constroad.com` (antes `lilachat.constroad.com`) |
| `web/` | PWA Vite + React + shadcn | `:4004`, proxy a `127.0.0.1:${LILACHAT_API_PORT:-4003}` (`web/vite.config.ts`) | la sirve el server |
| `app/` | APK Expo 57, paquete `com.lilachat.app`, fuera de los workspaces (su propio `node_modules`) | Metro en `:8092` (README) | LilaStore (APK) y `/api/ota/*` del server (OTA) |
| `shared/` | motores puros TS que usan los tres | — | — |
| Arnés E2E | `scripts/e2e-dali.ts`: Mongo en memoria, server real y stubs de agentes, Portal y constroad-auth | API `:4003`, stubs `:4013` | — |
| Túnel de bóveda | `boveda tunel`, el Mongo de bóveda | `:27017` | — |

- Versión hoy: APK **0.1.200 (versionCode 201)**, runtime **`41594a76`** (`app/ota-runtime.json`).
- Salud y commit en vivo: `curl -s https://obrix.constroad.com/api/health` (campo `sha`).
- `.claude/launch.json` trae `boveda-tunel`, `lilachat-server` (`dev:local`, 4003) y `lilachat-web` (4004).

## 2. Levantar en local

**Opción A, la de los E2E: el arnés efímero.** No toca producción; muere con Ctrl-C.

```bash
cd /Users/josezamora/projects/lilachat/.claude/worktrees/<tu-worktree>
E2E_API_PORT=4053 E2E_HOOK_PORT=4063 E2E_OUT_DIR=<tu scratchpad>/e2e npx tsx scripts/e2e-dali.ts
```

- Usuario QA: el teléfono y el código del arnés están en `scripts/e2e-dali.ts` (no son de José).
- Puertos propios si otra sesión usa 4003/4013. Lo que llega a los stubs: `<E2E_OUT_DIR>/events.json`.
- Banderas de escenario: `E2E_LILA_CHAT=1`, `E2E_LILA_CREATED=1`, `E2E_VOICE=1`
  (+`E2E_LILA_DELAY_MS`), `E2E_QUICK_ACTIONS=1`, `E2E_SHORTCUTS=<n>`, `E2E_FORMS=1|next`,
  `E2E_THERMOMETER=1`, `E2E_LEDGER=1`, `E2E_DRIVE=1`, `E2E_PLANTA=1` (chofer y tramos, 26/12), `E2E_PHOTOS_DIR`, `E2E_REPORTS_URL`,
  `E2E_QUOTE_PDF_URL`. Cada flujo de Maestro dice en su encabezado con cuáles arrancar.
- El flujo cambia los datos: cada corrida empieza con un arnés nuevo.
- `POST http://127.0.0.1:<E2E_HOOK_PORT>/bot-post` con cualquier cuerpo de la API de bots (`card`, `files`,
  `thread_of`…): Dali lo publica en #cotizaciones-qa y responde el mensaje con su `seq` (25/12). Con `client`
  (p. ej. `64b7f0c2a1b2c3d4e5f60901`, el de `E2E_DRIVE=1`, que tiene grupo de WhatsApp) va al canal de ese cliente;
  lo que llega al grupo queda en `<E2E_OUT_DIR>/whatsapp.json`.
- La foto de una zona del IAA que el server reenvía al boleto de Portal (`/api/public/additional-area-upload/`)
  queda entera en `<E2E_OUT_DIR>/iaa/` con sus campos al lado (`scripts/e2eArea.ts`, 28/12).
  `E2E_API_PORT=… E2E_OUT_DIR=… npx tsx scripts/e2eAreaPhoto.ts` la prueba sin AR: contorno sí, cifras no.

**Opción B: server y web contra bóveda** (`dev:local` lee el `.env` de la raíz). Son datos
reales: solo QA marcado en el espacio Test. Según `ARCHITECTURE.spec.md` (línea ~3907) la laptop
entra con un usuario de desarrollo; si es la misma base de producción: **por confirmar**
(trátala como producción). Necesita los dos procesos y el túnel arriba (README):

```bash
boveda tunel                                    # otra terminal; sin él: ECONNREFUSED 127.0.0.1:27017
npm run dev:local --workspace=server            # :4003
npm run dev --workspace=web                     # :4004 (predev copia mediapipe)
```

Con el panel: `preview_start` con `lilachat-server` y `lilachat-web`. Se apaga con
`preview_stop` al terminar y se cierra la pestaña (memoria `dev-server-e2e-up-only-for-the-e2e`).

**Dependencias:** `npm ci` en la raíz (shared, server, web). `app/` tiene su `node_modules`;
en un worktree suele ser un enlace a `/Users/josezamora/projects/lilachat/app/node_modules`.

## 3. Probar en la web

**Unitarios** (por tarea, rápidos; la suite completa va por lote en los gates):

```bash
python3 "${G}scripts/quick_check.py" .          # lo que cambió, en segundos
npm test --workspace=web                        # vitest; también shared y server
```

**Suite automática:** `bash "${G}scripts/e2e.sh" web`. Hoy el repo no declara suite (no hay
`playwright.config.ts`, ni `e2e` en `.constroad-gates.json`): sale con 3. La suite estaba
encargada a la sesión de Obrix el 23/12: **por confirmar** si llegó a otra rama.

**E2E contra el arnés** (sin teclear la sesión):

```bash
cd web && LILACHAT_API_PORT=4053 npx vite --port 4074 --strictPort
```

1. `GET http://127.0.0.1:4063/session` (con `?as=member` da un miembro, no un admin).
2. En la pestaña de `http://localhost:4074`, guarda la respuesta en `localStorage`
   (`lilachat.perfil` y `lilachat.credential`; la web muda la credencial a la cookie) y recarga.
3. Prueba con playwright-headless haciendo clic de verdad. Cargar una URL no prueba un flujo.

**E2E en el Chrome real de José** (una pestaña propia, que se cierra al terminar):
- Ingreso QA: «Entrar con mi correo» con `jose.test@yopmail.com`. El código se lee en
  `https://yopmail.com/en/?login=jose.test`, abierto en el Chrome de José (ahí ya pasó el
  CAPTCHA; el integrado y Playwright lo piden). Clic real en la fila.
- Tras el código sale «Tus espacios de trabajo»: la sesión se guarda solo al tocar «Abrir».
- El código de José solo hace falta para `/admin` (superadmin).
- Antes de cada Enter, lee el `h2` del `panel-conversacion`: tiene que ser el chat de QA.

## 4. Probar en el APK

**Emulador: solo con `emu.sh`** (toma el turno de `turno.sh`). AVDs: `lilachat-qa`,
`lilarte-tablet`, `lilafotos-qa`. `up` va solo o con `&&`, y el serial sale de SU salida:

```bash
S=$(bash "${G}scripts/emu.sh" up lilachat-qa | sed -n 's/^ANDROID_SERIAL=//p') && echo "$S"
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools JAVA_HOME=/opt/homebrew/opt/openjdk@17
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
adb -s "$S" shell "dumpsys package com.lilachat.app | grep -E 'versionCode|versionName|lastUpdateTime'"
# ... prueba ...
bash "${G}scripts/emu.sh" down                   # desde la misma carpeta; apaga solo el tuyo
```

- Exit 3 = «de otra sesión» o sin turno: paras (otro AVD o esperar en segundo plano). Exit 4 = memoria.
- `emu.sh status` y `turno.sh ver` dicen quién tiene qué. Hacen falta ≥ 6 GB libres de disco.
- `lilachat-qa` tenía un build de DEBUG (otra firma). Nunca `pm clear` ni desinstalar ahí:
  se pierde la sesión. `adb install -r` sí la conserva. **25/12:** tiene el release 0.1.199 (sin
  `DEBUGGABLE`, instalado el 24/12): no carga Metro y un debug no instala encima sin desinstalar.
  Tampoco hay un APK debug de Obrix compilado en el disco (`app/android` no existe): hay que compilarlo,
  con ≥ 6 GB libres, e instalarlo en un AVD sin Obrix (`lilarte-tablet`).
- El AVD vuelve a su instantánea al arrancar: mira el `versionCode` cada vez.
- Sin red: `adb -s "$S" shell svc wifi disable` y `svc data disable`; después `enable`.
  Antes de culpar a Metro: `adb -s "$S" shell ping -c 1 10.0.2.2`.

**Con sesión: build debug contra el arnés**, nunca la cuenta real de José ni su código.

```bash
cd app && EXPO_PUBLIC_API_URL=http://10.0.2.2:4053 npx expo run:android --port 8092
```

- `app/.env` trae `EXPO_PUBLIC_API_URL=http://10.0.2.2:4003` (desarrollo; no se commitea).
- Ingreso con el usuario QA del arnés (`scripts/e2e-dali.ts`). Varios flujos (`dali.yaml`, `alta.yaml`) ingresan solos.
- **25/12:** un archivo NUEVO creado con Metro ya arriba no se resuelve en un worktree de `.claude/` (el bundle falla y
  la app sigue con el viejo): reinicia Metro con `--clear` y confirma en `index.bundle` que trae tu cambio. El debug
  `com.lilachat.app.e2e` toma Metro de `debug_http_host` en sus preferencias; `clearState` lo borra, así que los
  flujos nuevos no usan `clearState` (ingresan solo si la app lo pide). El LogBox del debug puede tapar el pie del chat.
- **29/12:** con el debug `com.lilachat.app.e2e` ya instalado en `lilarte-tablet` alcanza con Metro propio
  (`EXPO_PUBLIC_API_URL=http://10.0.2.2:4053 npx expo start --port 8092 --clear < /dev/null`) y
  `adb reverse tcp:8092 tcp:8092`. Sin `CI=1`: con él Metro no vigila los archivos y la app sigue con el código viejo.
  En ese AVD la rotación 0 es apaisada: el `setOrientation: PORTRAIT` de Maestro la deja apaisada.
- Solo Metro con el debug ya instalado (`npx expo start --port 8092`): **por confirmar**, no
  está escrito en el repo. Si el debug carga un bundle ajeno (otra sesión en 8081): Metro propio
  y `adb reverse` (memoria `rn-smoke-dev-build-loads-foreign-metro`).

**Flujos de Maestro** (`app/.maestro/`, `appId: ${APP_ID}`; el debug del arnés es `com.lilachat.app.e2e`).
Se corren con `flow.sh` de constroad-gates (dice qué había en pantalla cuando un paso falla):

```bash
bash "${G}scripts/flow.sh" --device "$S" test -e APP_ID=com.lilachat.app.e2e app/.maestro/dali.yaml
bash "${G}scripts/flow.sh" --device "$S" test -e APP_ID=com.lilachat.app.e2e app/.maestro/dispatch.yaml app/.maestro/dispatch-plant.yaml
```

**El ingreso vive en UN subflujo (30/12).** Ningún flujo copia el ingreso ni usa `clearState` (es un `pm clear`:
borra el host de Metro del debug). Del 26 al 30/12 hubo 30 fallas en los primeros 12 pasos, siempre en la copia
del ingreso: el bundle frío tardó más que la espera, un toque llegó antes que su pantalla, o la app perdió la sesión
(cada arnés firma con un secreto nuevo y la app la suelta segundos después de pintar los chats).

| Subflujo | Qué hace | Termina en |
| --- | --- | --- |
| `_entrar.yaml` | abre la app, espera la primera pantalla (240 s), ingresa solo si la app lo pide (900000099 / 424242), elige el espacio; con `retry` si la sesión se cae a mitad | el nombre del espacio en `titulo-espacio` |
| `_cliente.yaml` | abre el canal del cliente `CLIENT` (por defecto «CONSORCIO QA-DRIVE») de la lista del espacio | `pestanas-canal` en pantalla |
| `_cliente-servicios.yaml` | `_cliente.yaml` y la pestaña «Servicios», cada toque tras su pantalla | un `abrir-servicio-<id>` en pantalla |
| `_salir.yaml` | «Cerrar sesión» de Ajustes, el camino de la app | la primera pantalla del ingreso |
| `_avisos-debug.yaml` | cierra el aviso «Open debugger to view warnings.» del debug, que tapa el pie (el botón del perfil, la barra) | — |

Un flujo nuevo empieza donde empieza lo nuevo:

```yaml
appId: ${APP_ID}
---
- runFlow: { file: _entrar.yaml }                                   # «Dali · Constroad QA»
- runFlow: { file: _cliente-servicios.yaml, env: { CLIENT: "CORPORACIÓN QA-PLANTA" } }
# ... desde aquí, solo lo que el flujo prueba
```

- `env: { SPACE: "" }` en `_entrar.yaml` deja la app en Personal («Usar sin espacio de trabajo»).
- Un `when` falso cuesta la espera de Maestro (~7 s): `_entrar.yaml` pregunta primero lo que es cierto con la
  sesión abierta y decide lo demás con `output.entrar`, que no cuesta nada.
- Un flujo que prueba el ingreso mismo (`alta.yaml`) empieza con `_salir.yaml`.
- El aviso del debug se cierra SOLO con `_avisos-debug.yaml` (su ✕). Un toque en el aviso mismo (o un `point`
  que cae en él) le pide a Metro abrir React Native DevTools en la Mac: el 30/12 abrió 14 ventanas y la app se cayó.
- Sin `clearState`, lo que la app recuerda pasa de un flujo al siguiente (la vista «Lista/Tablero» de Dali, el
  espacio abierto). Un flujo que cambia una preferencia la deja como la encontró (`dali-tablero.yaml` vuelve a «Lista»).
- En el teléfono el campo del número reagrupa por tres y su cursor queda una cifra antes del final: `_entrar.yaml`
  lee el número antes de enviarlo y, si salió mal, lo teclea en el orden que sale bien.

Probado el 30/12 (`_salir` → `_entrar` sin sesión → `_entrar` con sesión → `_cliente-servicios`), verde en tablet
apaisada, tablet vertical y teléfono vertical (1080x2340, 440 dpi). Ingreso solo, sin contar el arranque del bundle:
~45 s sin sesión; con sesión, 10-40 s (más si el encabezado tarda en mostrar el espacio).

**Fallas conocidas fuera del ingreso (30/12, tablet apaisada).** Pasan el ingreso y fallan en sus propios pasos;
la versión de `origin/main` (sin `clearState`, tras `_salir`) ingresa igual hasta ese punto:

| Flujo | Paso | Causa |
| --- | --- | --- |
| `dali.yaml` | 8, `scrollUntilVisible` «solo-consultas» | vista dividida: el gesto cae en el panel derecho, no en la lista |
| `notes-by-category.yaml` | 6, `assertNotVisible` del enlace | vista dividida: la vista previa de la lista muestra el mismo enlace |
| `own-obrix.yaml` | 3, `scrollUntilVisible` «Inframaq» | vista dividida: el gesto cae en el panel derecho |
| `chat-file.yaml`, `dali-documents.yaml`, `down-arrow.yaml` | 2 / al abrir | la app se cae (SIGSEGV de Hermes en el debug `com.lilachat.app.e2e`, `logcat -b crash`); al volver a correr ingresan |
| `dali-not-client.yaml` | 3, «vista-bandeja-all» | estado arrastrado: el flujo anterior dejó Dali en «Tablero» (ya lo deja en «Lista»). En `origin/main` su ingreso ni pasaba: espera «Verificar Número», texto que la app ya no tiene |
| `dali-tablero.yaml` | 6, «tablero-dali» tras su propio `launchApp` | la app reabre en Personal y no en Dali; en `origin/main` falla igual (paso 2) |
| `bot-marks.yaml` | 9, «btn-enviar» | el texto tecleado no llega al campo del chat (vista dividida); no se probó en `origin/main` |

No se corrieron el 30/12: los demás flujos de cliente, Drive, mapa y despachos con su arnés (la suite se cortó por
tiempo y disco), ni `bot-photo-whatsapp`, `chat-office` y `client-whatsapp-locked-*`, que piden datos o pasos a
mano que el repo no automatiza (`/bot-post`, documentos de la web, red y bloqueo).
- Lo que cuesta no es el subflujo: el debug vuelve a pedir y evaluar el bundle de Metro en cada `launchApp`
  (1-3 min con la Mac cargada). Con la sesión abierta, `_entrar.yaml` suma pocos segundos a eso.

`bash "${G}scripts/e2e.sh" apk` necesita `app/e2e/run.sh`, que hoy no existe (sale 3).

**Smoke del release** (lo exige el candado antes de publicar). En `lilarte-tablet`: el release
no instala sobre el debug de `lilachat-qa` (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`). Corre desde
la carpeta desde la que publicarás: el sello `.claude/rn-smoke-ok` queda en su raíz de git.

```bash
cd /Users/josezamora/projects/lilachat/.claude/worktrees/<carpeta-de-publicar>
bash "${G}scripts/rn-smoke.sh" com.lilachat.app 3 30 \
  --apk=/Users/josezamora/projects/lilachat/.claude/worktrees/pensive-maxwell-70ed06/app/dist/lilachat-0.1.199-200.apk \
  --avd=lilarte-tablet
```

Con `--avd`, el smoke levanta y apaga el emulador. El APK publicado solo se prueba así (abre
sin errores); lo funcional va en el debug contra el arnés.

**Capturas:** `adb -s "$S" exec-out screencap -p > <scratchpad>/x.png` y ábrela con Read. Una
captura que no miraste no prueba nada. Si todo se detiene, mira si la pantalla de la Mac está
bloqueada (`IOConsoleLocked`) antes de culpar a la memoria.

## 5. Datos de prueba

- **Arnés:** todo en memoria; se va con Ctrl-C. Lo preferido.
- **Producción:** solo el espacio **Test** (`6adbb02ec9d066b069307eb4`, con Inframaq en
  `qa-lilachat`) y la **TEST COMPANY** de Portal. Nunca Constroad ni Inframaq reales.
- **Siembras** (`scripts/seed-*.ts`): leen `--env-file=.env` (bóveda). Sin `--apply` son
  ensayo; limpian con `--limpiar`/`--clean` y verifican en cero.
- **Limpieza por el camino de la app:** «Eliminar para todos». Un `deleteOne` deja la burbuja
  en los teléfonos, también en el de José. Nunca `deleteMany` ni por fecha.
- Borra solo lo que creó TU sesión (ids de tus propias llamadas de crear). Varias sesiones
  comparten Test y TEST COMPANY.
- Una acción de canal de cliente se prueba también como miembro sin cuenta de Portal.
- Para saber si una cuenta tiene el APK: `platform: 'android'` con `pushToken`
  (`Device.platform` vale `android` por defecto, también en la web).

## 6. Publicar

Toda mejora va al APK **y** a la web en el mismo lote. OTA, APK y escrituras en producción
piden el OK explícito de José en la sesión que publica (un OK de otra sesión no vale para el
modo automático). Push con gates y build en verde: sin preguntar (memoria `no-commit-no-push`).

```bash
bash "${G}scripts/gates.sh" > <scratchpad>/gates.log 2>&1; echo "gates=$?"   # nunca con | tail
npm run build > <scratchpad>/build.log 2>&1; echo "build=$?"                 # la CI lo corre; los gates no
git push origin HEAD:main                                                    # comando aparte
```

1. **Esperar a Torre:** cada push a `main` despliega solo en ~1 min. `mcp__torre__app_status`
   o `wait_for_deploy` de `chat` hasta ver el sha; confirma en `/api/health`. Sin el deploy
   terminado no hay OTA (su reinicio cortó subidas con 502).
2. **¿OTA o APK?** OTA: JS y assets de `app/src`, `app/assets`, `shared/`. APK nuevo:
   `app/modules/*`, `app/plugins/*`, `app/app.json`, `app/package.json` (también scripts),
   `app/.gitignore`, una librería nativa. El publicador aborta solo si cambió lo nativo.
3. **OTA** desde un clon de `origin/main` en `.claude/worktrees/<nombre>` (nunca el checkout
   principal, que está sucio; nunca `/tmp` ni el scratchpad: otra profundidad = otro runtime):

```bash
git clone -q --branch main /Users/josezamora/projects/lilachat /Users/josezamora/projects/lilachat/.claude/worktrees/ota-<fecha>
cd /Users/josezamora/projects/lilachat/.claude/worktrees/ota-<fecha>
git remote set-url origin git@github.com:constroad/lilachat.git && git fetch -q origin main && git merge -q --ff-only origin/main
cp -cR <worktree-mismo-lock>/node_modules node_modules && cp -cR <worktree-mismo-lock>/shared/node_modules shared/node_modules
ln -s /Users/josezamora/projects/lilachat/app/node_modules app/node_modules && echo app/node_modules >> .git/info/exclude
cp /Users/josezamora/projects/lilachat/app/.env app/.env                    # trae el token: nunca imprimirlo
(cd app && npx expo-updates runtimeversion:resolve --platform android)       # = runtimeVersion de app/ota-runtime.json
```

   Luego el smoke de §4 **en esa carpeta**, y después un comando que SOLO publique:

```bash
cd /Users/josezamora/projects/lilachat/.claude/worktrees/ota-<fecha> && npx tsx scripts/ota-publish.mts 2>&1 | grep -v -i token | tail -5
```

   Exige rama `main`, árbol limpio (app, shared, `package*.json`) y HEAD == `origin/main`.
   Vale solo con la línea «Publicado y verificado en vivo». Después dile a José que cierre y
   abra la app dos veces.
4. **APK nuevo:** `DEPLOY.spec.md` §4 (versión y `versionCode` en `app/app.json`, notas en
   `shared/src/releaseNotes.ts`, `apk build`, `--record-apk`, `apk publish`, verificar descarga).

## 7. Trampas ya pagadas

- **Candado `app-probada.sh`:** pide un sello verde de `rn-smoke` más nuevo que el último
  intento de publicar, y anota `.claude/last-publish` CADA vez que deja pasar el comando,
  aunque luego falle o lo frene el modo automático. Nada antes del publish que pueda fallar.
- El candado lee el `cd` literal: `cd /ruta/absoluta`, nunca `cd $VAR`.
- El fingerprint guarda rutas relativas a `node_modules`: un clon en el scratchpad resolvió
  `8369ba8c` y el publicador dijo «Cambió algo nativo desde el APK 200».
- `gates.sh | tail && git push` = push en rojo: el pipe se come el código de salida.
- Mac compartida: como mucho 2 trabajos pesados a la vez; emulador solo con `emu.sh`;
  nunca `adb emu kill` sin `-s`; nunca `;` tras `emu.sh up`; serial siempre de su salida.
- `rn-smoke --apk` no reinstala si el `versionCode` es igual: tras recompilar, `adb install -r`
  y mira `lastUpdateTime`.
- El paquete es `com.lilachat.app`: `com.constroad.lilachat` no falla, pero no hace nada.
- Cada E2E web con un QA real vincula un dispositivo; al tope, aprobar da 409.
- El emulador llega a `10.0.2.2`: «cargó» no prueba el host del bundle publicado.
- Nunca pedirle a José un código de ingreso. Nunca imprimir `.env` ni tokens.
- Nunca ofrecer saltar el E2E del emulador: si no se puede, se dice por qué.
- «:hug» y otros `import()` diferidos no resuelven con Metro; el bundle de producción sí.

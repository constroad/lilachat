# Probar Obrix sin pedirle nada a José (as-is, 18/12/2026)

> Para una sesión que arranca sin contexto. Explica cómo sacar el código, levantarlo,
> probarlo en la web y en el APK, y publicarlo, **sin pedirle a José un código de
> ingreso ni que cierre sesiones**. Si algo de esto deja de ser cierto, corrígelo aquí
> en el mismo commit.

## 1. Reglas que no se negocian

- **Nunca** se le pide a José un código de ingreso (OTP) ni su contraseña. Las pruebas
  usan el arnés local, con usuario y código de QA propios. En producción solo se mira
  con la sesión que José ya tiene abierta en su Chrome, en una pestaña propia que se
  cierra al terminar.
- **No se archiva una sesión que todavía trabaja.** Antes de archivar, revisa con
  `get_session` el estado (`idle`) y que no tenga trabajo vivo. Si Remote Control
  está encendido, se apaga primero (`set_remote_control false`). Una sesión que espera
  la respuesta de José no se archiva.
- Los datos de QA en producción van solo al espacio **Test** (`qa-lilachat`, ver
  `inframaq-test-space-qa-lilachat` en las memorias) o a la TEST COMPANY de Portal, y se
  borran por el camino de la app («Eliminar para todos»). Nunca con `deleteMany`.
- **E2E antes del push**: un push a `main` publica la web en ~1 minuto (Torre).

## 2. Sacar el código

```bash
cd /Users/josezamora/projects/lilachat
git fetch origin && git status
```

- El checkout principal tiene archivos de otras sesiones sin commitear
  (`design/stitch/*`, `.e2e-*.md`, `design/capturas/`). **No se tocan.**
- Para trabajar, usa un worktree propio (la app de sesiones lo crea solo) o
  `git worktree add .claude/worktrees/<nombre> -b claude/<rama> origin/main`.
- Dependencias: `npm ci` en la raíz (instala `app/`, `web/`, `server/` y `shared/`).
  En un worktree, `app/node_modules` puede ser un enlace al del checkout principal.
  Eso importa para la OTA (§6).

## 3. Arnés local (sin tocar producción)

```bash
npx tsx scripts/e2e-dali.ts
```

Levanta Mongo en memoria, el servidor real de Obrix en `:4003`, y stubs de agentes,
Portal y constroad-auth en `:4013`. Todo muere con Ctrl-C.

- **Usuario de QA:** teléfono `900000099`, código `424242`. No es de José, así que se
  usa sin preguntar.
- **Puertos libres** si otra sesión ya usa los de siempre:
  `E2E_API_PORT=4053 E2E_HOOK_PORT=4063 E2E_OUT_DIR=<tu scratchpad>/e2e`.
- **Banderas** que siembran escenarios: `E2E_LILA_CHAT=1` (chat propio con Obrix),
  `E2E_LILA_CREATED=1`, `E2E_VOICE=1` (más `E2E_LILA_DELAY_MS`), `E2E_QUICK_ACTIONS=1`,
  `E2E_SHORTCUTS=1`, `E2E_FORMS=1`, `E2E_THERMOMETER=1`, `E2E_PHOTOS_DIR`,
  `E2E_REPORTS_URL` y `E2E_QUOTE_PDF_URL`. Para la cuenta de un servicio:
  `E2E_LEDGER=1`.
- **Puertas de movimiento** (`scripts/e2eMotion.ts`): `/motion/typing?who=rosa,marco&on=1`,
  `/motion/card?m3&t1&t2` y `/motion/photos?n=&dims=`.
- Lo que la app manda a los stubs queda en `<E2E_OUT_DIR>/events.json`.

## 4. Probar la web

```bash
cd web && LILACHAT_API_PORT=4003 npx vite --port 4074 --strictPort
```

(Usa el `E2E_API_PORT` que elegiste.) La sesión **no se teclea**:

1. Pide la sesión al arnés: `GET http://127.0.0.1:<E2E_HOOK_PORT>/session`.
2. En la pestaña de la web, guarda lo que devuelve en `localStorage` con las claves
   `lilachat.perfil` y `lilachat.credential`, y recarga.

Se prueba con playwright-headless, o en una pestaña propia del Chrome de José si hace
falta su sesión real (solo lectura, y la pestaña se cierra al terminar). Un E2E hace
clic de verdad. Cargar una URL no prueba un flujo.

## 5. Probar el APK

- El emulador se usa **solo** con `emu.sh` (plugin constroad-gates):
  `bash <constroad-gates>/scripts/emu.sh up lilarte-tablet`. Imprime
  `ANDROID_SERIAL=…`. Al terminar, `emu.sh down` desde el mismo directorio. Toca solo tu
  serial y nunca hagas `pm clear`.
- Entorno en **cada** comando:
  `ANDROID_HOME=/opt/homebrew/share/android-commandlinetools`,
  `JAVA_HOME=/opt/homebrew/opt/openjdk@17`, y los dos en el `PATH`.
- Contra el arnés: build debug con `EXPO_PUBLIC_API_URL=http://10.0.2.2:<E2E_API_PORT>`,
  ingreso con `900000099` / `424242`, y flujos de Maestro en `app/.maestro/`
  (`maestro --device "$ANDROID_SERIAL" test …`).
- Sin señal: con la app ya cargada, `adb shell svc data disable` y
  `adb shell svc wifi disable`. Después, `enable`.
- Para ver la app publicada: el APK 199 (0.1.198) de LilaStore, con la última OTA.

## 6. Publicar (push, deploy, OTA)

1. `bash <constroad-gates>/scripts/gates.sh` y, **en un comando aparte**,
   `git push origin HEAD:main`. La regla de José: con los gates en verde, se pushea sin
   preguntar.
2. **Deploy:** Torre despliega solo cada push, pero a veces no lo toma. Verifica el sha
   en `https://obrix.constroad.com/api/health`. Si en 5 minutos sigue el anterior:
   `mcp__torre__deploy app=chat` y luego `wait_for_deploy`.
3. **OTA** (`scripts/ota-publish.mts`):
   - Exige la rama `main` y HEAD == `origin/main`.
   - **El runtime tiene que ser `61c830af`** (el del APK 199). El checkout principal da
     un fingerprint falso (`fbf09d24`) porque cambian las rutas de los módulos. Por
     eso se publica **desde un worktree limpio cuyo `app/node_modules` sea el enlace**
     (hoy, `.claude/worktrees/fix-push-badge-header-14c70f`).
   - Pasos:
     1. `git -C /Users/josezamora/projects/lilachat merge --ff-only origin/main`
        (el `main` local avanza).
     2. En el worktree: `git checkout --ignore-other-worktrees main`.
     3. Smoke fresco **en ese mismo worktree**: `rn-smoke.sh com.lilachat.app 3 30
        --avd=lilarte-tablet`. El candado lee el `.claude/rn-smoke-ok` y el
        `.claude/last-publish` del repo donde haces `cd`, y el smoke tiene que ser
        posterior al último publish.
     4. `npx tsx scripts/ota-publish.mts`. El token está en `app/.env` del worktree, que
        no se commitea y no se imprime.
     5. Vuelve el worktree a su rama.
   - Si el auto mode bloquea el push, el deploy o la OTA, no se reintenta con otra forma
     del comando. Se le pregunta a José en UNA línea (tarjeta de pregunta) y se publica
     con su sí.

## 7. Dónde mirar cuando algo falla

- Logs del server en producción: los da la sesión `lila-2` (la mini). Las líneas
  `[web-boot]` y `[slow]` miden el arranque de la PWA.
- Errores de los teléfonos: `mcp__lilastore__phone_errors`.
- Estado de la OTA: `mcp__lilastore__ota_status` (o lo que imprime `ota-publish`).

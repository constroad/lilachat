# DEPLOY — publicar Lilachat (web + server y APK)

> Para quien nunca lo hizo. Todo lo de aquí se ejecutó el 25/10/2026 (release 0.1.170,
> commit `a874de5`, deploy de `74bebf1`) o se comprobó con un comando ese mismo día.
> Lo que NO se comprobó está marcado **[sin verificar]**. Nunca se escribe un valor de
> secreto: solo su NOMBRE y dónde vive. Si un documento viejo (`README.md:57`,
> `specs/ARCHITECTURE.spec.md` §12 y P1) contradice este, manda este: aquellos describen
> el plan, no lo que corre hoy.
>
> Raíz del repo: `/Users/josezamora/projects/lilachat` (máquina de José, usuario `josezamora`).
> La Mac mini (usuario `jose`) solo sirve; **aquí se compila y se prueba, allá no**.
>
> Los comandos usan la carpeta `/tmp/lilachat-release/` para logs y notas. Cada llamada a
> la terminal empieza de cero: las variables NO sobreviven de una llamada a otra, así que
> cada bloque las define. Un release a la vez en toda la máquina (otras sesiones comparten
> `/tmp`, el emulador y el árbol de git).

## 0. El mapa en 30 segundos

| Pieza | Qué es | Cómo llega a producción | Dónde corre |
| --- | --- | --- | --- |
| Server + web | UN proceso Node (`dist/index.js`): API, Socket.IO y la web (Express sirve `web/dist`) | `git push` a `main` → GitHub Actions → Torre despliega | Mac mini, `https://lilachat.constroad.com` |
| APK (`app/`) | App RN/Expo, fuera de los workspaces de npm (su propio `node_modules`) | Se compila en la máquina de José y se sube a **LilaStore** con `@constroad/lila-cli`. NO pasa por Torre | Teléfonos; se descarga de `lilastore.constroad.com` |
| Actualización OTA (solo el JavaScript de la app) | El bundle de `app/` firmado, que el server guarda y los teléfonos bajan en silencio | `npx tsx scripts/ota-publish.mts` en la máquina de José (sección 4-bis). NO pasa por Torre ni por LilaStore | Server: `https://lilachat.constroad.com/api/ota/*`; teléfonos con el APK del mismo runtime |

Un `git push` a `main` **despliega a producción**. Se hace solo con la orden de José para
ese cambio. Quién decide qué:

- **Qué se publica, cuándo y el `push`: José.** Sin su orden para ese cambio, se prepara
  todo (commit local, gates, build) y se le pide el visto bueno antes del push.
- **Versión:** la siguiente de parche (0.1.170 → 0.1.171) salvo que José diga otra.
- **`audience` de las notas:** `spaces` si el cambio solo importa a quien está en un
  espacio de empresa, `personal` si solo importa a quien tiene chats personales, `all`
  si importa a ambos (`shared/src/releaseNotes.ts`, `ReleaseAudience`).
- **Texto de las notas:** 4 líneas cortas, español neutro (tú, nunca voseo), lo que verá
  la persona, no lo que cambió en el código.

## 1. Lo que NO se hace (cada línea costó un incidente)

1. **No ejecutar tests ni builds de prueba en la mini.** Tiene 8 GB y atiende a usuarios;
   un test pesado allí dejó a Portal lento (comentario en `Portal/.github/workflows/deploy.yml`).
   Los tests corren aquí y en el runner de GitHub. (Torre sí hace `npm ci` + build en la mini
   al desplegar: es lo único que corre allí.)
2. **No juntar `gates.sh` y `git push` en un mismo comando**, ni poner `| tail` después de
   `gates.sh`: el pipe se come el código de salida y el hook que mira el sello se burla
   (un push salió en rojo el 20 y el 21/10). El push va en un comando APARTE, después de
   leer `gates=0`.
3. **No usar la CLI sin fijar la versión.** En la máquina de José hay un `npm link` global
   (`$(npm root -g)/@constroad/lila-cli` → `/Users/josezamora/projects/lila-cli`, versión
   0.10.0 NO publicada). `npx --yes @constroad/lila-cli` sin versión —y el alias `lila` de
   zsh, que es exactamente eso— corre ESA copia, no la del registro (0.9.0). Siempre
   `npx --yes @constroad/lila-cli@0.9.0`. El APK 0.1.170 se compiló sin fijar, es decir con
   la copia local; salió bien (firma y URL verificadas), pero no es reproducible.
   **Bug conocido de 0.9.0:** cuando LilaStore RECHAZA la subida (401, 409, 413, 422) la CLI
   muere con un `ReferenceError` (`respuesta.status`, `src/publish.mjs:305` de 0.9.0) y tapa
   el motivo. Está arreglado en la copia local 0.10.0 (`/Users/josezamora/projects/lila-cli/src/publish.mjs`).
   Entre 0.9.0 y 0.10.0 solo difieren `args.mjs`, `publish.mjs` y un archivo nuevo
   (`capturas.mjs`, el comando `app screenshots`); `build.mjs` es el mismo. El arreglo
   está en el repo de la CLI (commit `5fbcddb`, «v0.9.1»), que tampoco se publicó en npm:
   el registro termina en 0.9.0 (`npm view @constroad/lila-cli versions`). Publicar 0.10.0 en npm y subir el pin es
   decisión de José. Mientras tanto, un `ReferenceError` en `apk publish` significa
   «el server rechazó»: mira §5.
4. **No pasar el texto de las notas a `--notes`**: es la RUTA de un archivo, pegada con `=`
   (`--notes=/ruta/notas.txt`). Con el texto, o con un espacio en vez de `=`, falla con
   «No pude leer las notas en …» y no publica.
5. **No imprimir secretos**: ni `cat .env`, ni `echo $LILASTORE_TOKEN`, ni logs sin
   enmascarar. Los comandos de abajo leen el valor dentro del mismo comando.
6. **No tocar `app/.env` para un release.** Trae la URL de desarrollo
   (`EXPO_PUBLIC_API_URL`, el emulador). El release la sobrescribe con `app/lila.json`
   (`build.env.EXPO_PUBLIC_API_URL = https://lilachat.constroad.com`) y la CLI comprueba
   que quedó DENTRO del binario. El host se hornea en el APK: cambiarlo obliga a republicar.
7. **No usar `--enforce`** (fija la versión como MÍNIMA y obliga a todos a actualizar)
   sin orden de José. Hoy el mínimo es `0`.
8. **No editar archivos mientras compila el APK**: el bundle JS se arma a mitad de Gradle y
   se llevaría la edición a medias.
9. **No hacer QA en los espacios reales** (Constroad, Inframaq). Toda prueba va en el
   espacio «Test», y lo creado se borra por el camino de la app.
10. **No `pm clear` ni desinstalar en el emulador** `lilafotos-qa` para "limpiar": borra la
    sesión. Sirve `force-stop`.
11. **No `git add .`, ni `git stash`, ni `git checkout -- <archivo>` en el árbol**: se comparte
    con otras sesiones que tienen cambios sin commitear. Agregar archivos por nombre.
12. **Nunca `git push --force`**, ni `--no-verify`.

## 2. Secretos, variables y dónde viven

| Nombre | Para qué | Dónde vive | Quién lo lee |
| --- | --- | --- | --- |
| `TORRE_HMAC` | firma HMAC-SHA256 del disparo del deploy | Secret del repo `constroad/lilachat` en GitHub (Torre guarda el mismo para verificar) | `.github/workflows/deploy.yml` |
| `LILASTORE_TOKEN` | token de publicación de la app `lilachat` en LilaStore (formato `lsp_<id>_<secreto>`) | `.env` de la raíz del repo (gitignoreado) | `apk publish` (variable de entorno) |
| `LILACHAT_UPLOAD_STORE_FILE`, `LILACHAT_UPLOAD_KEY_ALIAS`, `LILACHAT_UPLOAD_STORE_PASSWORD`, `LILACHAT_UPLOAD_KEY_PASSWORD` | keystore de firma del APK | `~/.gradle/gradle.properties` (fuera del repo) | Gradle, vía `apk build` |
| `OTA_PUBLISH_TOKEN` | autoriza publicar actualizaciones OTA (`PUT/HEAD /api/ota/assets`, `POST /api/ota/updates`) | server: `.env` compartido de la mini (Torre → app `chat`); publicador: `app/.env` (gitignoreado). El MISMO valor en los dos | el server al arrancar; `scripts/ota-publish.mts` |
| Llave privada de las OTA (`~/.config/lilachat-ota/private-key.pem`, o `OTA_PRIVATE_KEY_PATH`) | firma cada actualización OTA; los teléfonos solo aceptan lo firmado con ella | SOLO la máquina de José, permisos 600. Nunca en el repo, en el chat ni en el server. **Respaldarla**: si se pierde, ningún teléfono acepta OTA hasta publicar un APK nuevo con otro certificado | `scripts/ota-publish.mts` |
| `EXPO_PUBLIC_API_URL` | URL del server que se hornea en el APK | `app/lila.json` (release) y `app/.env` (desarrollo) | `apk build` |
| `JWT_SECRET`, `MONGO_URL`, `CONSTROAD_AUTH_KEY`, `LILA_SERVER_URL`, `LILA_APP_JWT_SECRET`, `LILA_PUBLIC_URL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `BACKUP_DIR` (+ opcionales `TURN_URL`, `TURN_SECRET`; desde el 18/11 Lilachat no usa `ANTHROPIC_API_KEY`: el modelo lo pide a agentes) | server | `.env` compartido de la mini (`deploys/chat/shared/.env`, enlazado por `sharedFiles` en Torre) | el server al arrancar |

Sobre esa última fila: la lista completa está en `specs/ARCHITECTURE.spec.md` (P1,
línea 537, aunque su entrada de Torre está desfasada: manda `torre.apps.json`). `README.md`
lista solo cinco variables; no la uses como inventario.

Reglas:

- **Las variables del server las carga José en Torre** y se reinicia el servicio: el `.env`
  se lee una sola vez al arrancar. Un modelo no las deriva ni las pide a otra sesión.
- `LILASTORE_TOKEN` se guarda **hasheado** en LilaStore: no se puede ver de nuevo. Si se
  pierde, José crea otro en la consola de LilaStore y revoca el viejo. Un token = una app.
- **Vence el 22/11/2026** (`whoami`, 25/10). Renovarlo antes: si vence, `apk publish`
  responde 401 y, con 0.9.0, lo verás como un `ReferenceError`.
- La keystore firma todas las versiones. Si se pierde, Android no deja actualizar sobre lo
  instalado (la firma no puede cambiar) y hay que desinstalar en cada teléfono. La CLI trae
  `keystore backup|verify|fingerprint lilachat`.
- Comprobar de qué app es el token sin mostrarlo:

```bash
cd /Users/josezamora/projects/lilachat/app && LILASTORE_TOKEN="$(grep '^LILASTORE_TOKEN=' ../.env | cut -d= -f2- | tr -d '"')" npx --yes @constroad/lila-cli@0.9.0 whoami
```

Debe decir `app : lilachat (Lilachat)` y una fecha de vencimiento.

## 3. Publicar el server + la web

Torre (la mini) tiene registrada la app con id `chat` en `~/projects/torre/torre.apps.json`
(repo `constroad/torre`; ese archivo solo se cambia por PR): repo
`git@github.com:constroad/lilachat.git`, rama `main`, puerto interno 3004, `build:
npm-ci-build`, servicio launchd `com.constroad.chat`, health
`http://127.0.0.1:3004/api/health`, hostname `lilachat.constroad.com`, entrada
`dist/index.js`, `sharedFiles: [".env"]`.

### 3.1 Antes del commit y del push

Todo desde `/Users/josezamora/projects/lilachat`.

**El árbol es compartido.** Antes de nada:

```bash
cd /Users/josezamora/projects/lilachat && git status --short
```

Lo que aparezca y no sea tuyo (otras sesiones editan `web/src/spaces/*` y los specs, y hay
worktrees en `.claude/worktrees/`) NO se toca, NO se agrega y NO se esconde. Pero los gates
y `npm run build` corren sobre el árbol de trabajo (la regla de inglés escanea hasta lo no
trackeado) y la CI solo ve lo commiteado: un rojo causado por un archivo ajeno no es tuyo
de arreglar —avisa a José y espera— y un verde local puede no ser el de la CI. Para un
commit de release, agrega solo tus archivos por nombre:

```bash
cd /Users/josezamora/projects/lilachat && git add app/app.json shared/src/releaseNotes.ts && git commit -m "chore(release): 0.1.171 con <resumen corto>"
```

**La memoria de la Mac manda.** Un hook (`constroad-gates/1.8.0/hooks/memoria.sh`) BLOQUEA
antes de ejecutar cualquier llamada que empiece por `gates.sh`, `npm run build` o
`apk build` si la Mac está paginando; por eso la espera va en una llamada PREVIA, en
segundo plano (puede tardar hasta 20 min; una llamada normal corta a los 10):

```bash
bash ~/.claude/skills/web-app-loop/scripts/mem-guard.sh --wait
```

1. Los gates (tests de shared/server/web, lint + tsc + tests de `app`, regla de código en
   inglés y de español neutro). Escriben un sello atado al HEAD actual; cualquier commit o
   `--amend` posterior lo invalida y hay que repetirlos. No se midió su duración: córrelos
   en segundo plano (o con timeout de 600000 ms) y lee el log.

```bash
mkdir -p /tmp/lilachat-release && cd /Users/josezamora/projects/lilachat
bash ~/.claude/plugins/cache/constroad-skills/constroad-gates/1.8.0/scripts/gates.sh > /tmp/lilachat-release/gates.log 2>&1; rc=$?
echo "gates=$rc" >> /tmp/lilachat-release/gates.log; tail -25 /tmp/lilachat-release/gates.log; exit $rc
```

`1.8.0` es la versión instalada del plugin `constroad-gates` el 25/10; si hay otra, usar la
más nueva de `~/.claude/plugins/cache/constroad-skills/constroad-gates/*/scripts/gates.sh`.
Leer las líneas ✓/✗ y `gates=0`. Con `gates=1`, leer el log completo antes de seguir. (Con
el emulador abierto, dos tests del server —`server/src/localMedia.test.ts` y
`server/test/respuestaDesdeAviso.test.ts`— han fallado con «Parse Error: Expected HTTP/…»
por choque de puertos efímeros; pasan solos. Se repiten los gates; no se pushea en rojo.)

2. El build de la raíz. **Es obligatorio aparte de los gates**: la CI corre `npm run build`
   (shared → server → web) y compila también los tests del server con `tsc`; los gates no.
   Ya cayó la CI con los gates en verde (23/10).

```bash
mkdir -p /tmp/lilachat-release && cd /Users/josezamora/projects/lilachat
npm run build > /tmp/lilachat-release/build.log 2>&1; rc=$?; echo "build=$rc"; tail -5 /tmp/lilachat-release/build.log; exit $rc
```

### 3.2 Push (comando aparte, con la orden de José)

```bash
cd /Users/josezamora/projects/lilachat && git push
```

### 3.3 Qué pasa solo

`.github/workflows/deploy.yml` (sin filtro de rutas: **un push que solo toca `specs/*.md`
también despliega**):

1. Job `verificar` en GitHub: `npm ci`, `npm test --if-present`, `npm run build`.
2. Job `desplegar` (necesita `verificar`): firma `{"app":"chat","sha":"<GITHUB_SHA>"}` con
   `TORRE_HMAC` y hace POST a `https://torre.constroad.com/api/hooks/deploy`.
   `202` = encolado. `409` se trata como `::warning::` con salida 0: el run queda VERDE
   aunque ese commit no se haya desplegado. Según el código de Torre
   (`torre/src/app/api/hooks/deploy/route.ts`) Torre ya encola y solo contesta 409 si es
   Torre desplegándose a sí misma, así que para `chat` es raro; **[sin verificar]** que la
   Torre de la mini tenga esa versión. Por eso se verifica siempre en vivo (3.4).
3. Torre construye en la mini desde `git archive` (sin `.git`; la carpeta del release se
   llama `AAAAMMDD-HHMMSS-<sha7>`), reinicia el servicio y consulta el health.

Hoy (25/10) pasaron ~4 minutos entre el push y verlo en vivo.

### 3.4 Verificar que está en vivo

La web lleva el commit corto de 7 caracteres horneado en CADA build (`__WEB_VERSION__` en
`web/vite.config.ts`; se ve en Ajustes). Server y web salen del mismo release, así que ese
commit prueba el despliegue de ambos, incluso si el commit solo tocó el server o un spec.
Si no aparece en 10 minutos, imprime `NO_LLEGO`:

```bash
SHA=$(git -C /Users/josezamora/projects/lilachat rev-parse --short=7 HEAD); LLEGO=0
for i in $(seq 1 30); do
  ASSET=$(curl -s https://lilachat.constroad.com/ | grep -o 'assets/index-[A-Za-z0-9_-]*\.js' | head -1)
  if [ -n "$ASSET" ] && curl -s "https://lilachat.constroad.com/$ASSET" | grep -q "$SHA"; then echo "EN VIVO $SHA ($ASSET)"; LLEGO=1; break; fi
  sleep 20
done
[ "$LLEGO" = 1 ] || echo "NO_LLEGO $SHA"
curl -s https://lilachat.constroad.com/api/health
```

El health responde `{"status":"ok","service":"lilachat-server","version":"0.1.0","sha":"<sha7>"}`.
`version` es constante y no identifica el commit; `sha` sí: el server lo lee de la carpeta del release
de Torre (`AAAAMMDD-HHMMSS-<sha7>`, `server/src/releaseSha.ts`) y da `null` fuera de un release. Si dice `NO_LLEGO`: abrir
`https://github.com/constroad/lilachat/actions` (¿`verificar` en rojo? ¿`desplegar` con
409?) y los logs de Torre en `torre.constroad.com/logs?f=chat:app` (errores: pestaña
«chat · errores»). **Tú no puedes ver esas dos páginas** si no tienes sesión de GitHub
(`gh` no está autenticado para los agentes) ni de Torre: pídele a José el estado del run.

## 4. Compilar y publicar el APK

Todo desde la máquina de José (Android SDK y JDK 17 viven aquí).

### 4.1 Subir la versión (siempre ANTES de compilar)

1. `app/app.json`: `expo.version` (línea 5) y `expo.android.versionCode` (línea 21).
   Convención observada: `versionCode = parche + 1` (0.1.170 → 171, 0.1.171 → 172).
   LilaStore compara el `versionCode`, nunca el texto, y responde `409 version_no_avanza` si
   ya existe uno igual o mayor.
2. `shared/src/releaseNotes.ts`: entrada NUEVA arriba de `RELEASE_NOTES` con `version`,
   `audience` y las líneas de las notas (el test acepta de 1 a 4; la convención de José es
   **4**). La misma lista alimenta «Novedades» de la app y de la web y el texto de LilaStore.
3. Commit (§3.1), gates, build y push como en la sección 3. Compila el APK con el árbol
   limpio en `app/` y `shared/`: `git status --short app shared` debe salir vacío (el APK se
   lleva lo que haya en el disco, aunque no esté commiteado).

### 4.2 Compilar

Los `export` no son indispensables (la CLI resuelve JDK 17 y el SDK sola, `src/build.mjs`),
pero se dejan: con Gradle a mano, sin JDK 17 CMake muere con «A restricted method in
java.lang.System has been called», y `adb` solo está en el PATH con ellos. `PROY=lilachat-app`
evita que el candado de `heavy.sh` (`/tmp/<carpeta>-heavy-lock`, y la carpeta aquí se llama
`app`) lo compartas con otro repo que también tenga `app/`.

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17 ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
mkdir -p /tmp/lilachat-release && df -h / | tail -1          # hacen falta >= 6 GB libres (25/10: 10 GB)
cd /Users/josezamora/projects/lilachat/app
PROY=lilachat-app ~/.claude/skills/web-app-loop/scripts/heavy.sh npx --yes @constroad/lila-cli@0.9.0 apk build > /tmp/lilachat-release/apk-build.log 2>&1; rc=$?
echo "apk exit: $rc"; tail -8 /tmp/lilachat-release/apk-build.log | cut -c1-200; exit $rc
```

Va en segundo plano (o con timeout largo): Gradle tarda ~3 min (0.1.170: 3 min 10 s) más la
espera de memoria. Una compilación buena termina así:

```
✓ Firmado con CN=lilachat, OU=movil, O=ConstRoad, L=Lima, ST=Lima, C=PE
  huella: 82C794022AD622F6FDEE04F1FAB9ED498EBB5F8224A174DAC4293662D04A24C9
✓ EXPO_PUBLIC_API_URL → https://lilachat.constroad.com
✓ dist/lilachat-<versión>-<code>.apk · ~39 MB
```

Si la huella o la URL son otras: **no publicar** (firma de debug o URL de desarrollo
horneada). La huella no es secreta: es la que LilaStore tiene registrada para validar al
firmante.

**Anotar el APK recién compilado (obligatorio desde la 0.1.171).** El runtime de las OTA es el
*fingerprint* de lo nativo; cada APK tiene el suyo (entra hasta `versionCode`). El publicador
compara contra lo anotado aquí para negarse a mandar por OTA algo que cambió lo nativo, y toma de
aquí la línea base de hosts de desarrollo del bundle del APK (la guardia de 4-bis.2). Con el árbol
limpio y SIN tocar `app/.gitignore`, `package.json` ni `app.json` entre la compilación y este paso:

```bash
cd /Users/josezamora/projects/lilachat
npx tsx scripts/ota-publish.mts --record-apk=app/dist/lilachat-<versión>-<versionCode>.apk
```

Lee el bundle del APK (`assets/index.android.bundle`), se niega si no trae
`https://lilachat.constroad.com`, si trae `10.0.2.2` o si el gate `urls-locales.sh` encuentra otra
dirección local (4-bis.2, paso 4), y escribe `app/ota-runtime.json`
(`versionCode`, `runtimeVersion` y cuántas veces aparecen `10.0.2.2`, `127.0.0.1` y `localhost`).
Desde el 15/12/2026 `runtimeVersion` sale del APK (`assets/fingerprint`), que es lo que piden los
teléfonos, y `checkoutRuntime` guarda lo que resuelve el checkout; los dos pueden diferir (0.1.194:
`20a385af` en el APK, `361abfb1` en el checkout) y el OTA va SIEMPRE al del APK. Para confirmar a
qué runtime llega un OTA: `unzip -p <apk> assets/fingerprint` y, en el log de Torre, la línea
`[ota] manifest runtime=<ese> current=… -> manifest <id>`.
Se commitea con el release. Comprobación cruzada, una vez por cambio de versión de Expo: el
runtime que lleva el APK (`aapt dump xmltree <apk> AndroidManifest.xml | grep -A2
EXPO_RUNTIME_VERSION`) debe ser ese mismo.

### 4.3 Publicar en LilaStore

Las notas salen del mismo catálogo (hace falta haber corrido `npm run build` en la raíz para
que `shared/dist` tenga la entrada nueva). Revisa que el texto salga con la versión y el
`audience` correctos:

```bash
mkdir -p /tmp/lilachat-release && cd /Users/josezamora/projects/lilachat && node -e "
import('./shared/dist/releaseNotes.js').then((m) => { console.log(m.releaseNotesText(m.RELEASE_NOTES[0])); });
" > /tmp/lilachat-release/notes.txt && cat /tmp/lilachat-release/notes.txt
```

```bash
cd /Users/josezamora/projects/lilachat/app
APK=$(ls -t dist/lilachat-*.apk | head -1); echo "publicando $APK"
export LILASTORE_TOKEN="$(grep '^LILASTORE_TOKEN=' ../.env | cut -d= -f2- | tr -d '"')"
npx --yes @constroad/lila-cli@0.9.0 apk publish "$APK" --channel=stable --notes=/tmp/lilachat-release/notes.txt > /tmp/lilachat-release/apk-publish.log 2>&1; rc=$?
echo "publish exit: $rc"
sed 's/lsp_[A-Za-z0-9_-]*/lsp_***/g; s/Bearer [A-Za-z0-9._-]*/Bearer ***/g' /tmp/lilachat-release/apk-publish.log | tail -12; exit $rc
```

Éxito = `exit: 0` y una línea `✓ Publicada <versión> (<code>) · https://lilastore.constroad.com/d/<id>`.
El `<code>` que imprime es el que LilaStore leyó DEL BINARIO (`AndroidManifest.xml`), no el
que se creía subir. Un código de salida 0 solo prueba que el proceso terminó.

### 4.4 Verificar lo que baja una persona

1. La API de LilaStore dice la versión nueva (la que consulta la app para mostrar «Hay una
   versión nueva»). Sale con `Cache-Control: public, max-age=60`: justo tras publicar puede
   mostrar lo viejo; espera 60 s o agrega `&t=$(date +%s)`. El JSON trae hasta 10
   `novedades`; mira solo los primeros campos:

```bash
curl -s "https://lilastore.constroad.com/api/v1/apps/lilachat/min-version?desde=108&t=$(date +%s)" | python3 -c "import json,sys; d=json.load(sys.stdin); d.pop('novedades',None); print(json.dumps(d,indent=1))"
```

   Debe traer `latestVersion`, `latestVersionCode`, `sha256`, `size`, `downloadUrl`
   (`https://lilastore.constroad.com/d/<releaseId>`) y `minVersionCode` (hoy 0).

2. La descarga REAL entrega el archivo nuevo (la API puede decir la versión nueva con la
   descarga cacheada vieja, y es el fallo más caro de diagnosticar). Pon en `URL` el
   `downloadUrl` del paso 1:

```bash
URL="https://lilastore.constroad.com/d/<releaseId>"
curl -sI "$URL" | grep -iE "^HTTP|content-disposition|content-length|etag"
cd /Users/josezamora/projects/lilachat/app && shasum -a 256 "$(ls -t dist/lilachat-*.apk | head -1)"
```

   `content-disposition` debe nombrar `lilachat-<versión>-<code>.apk`; `etag` y `content-length`
   deben igualar el `sha256` y el tamaño del archivo local. (0.1.170: sha256 `70a4026e…3e60e79`,
   40 642 421 bytes, coincidieron.) Si el nombre es el de la versión anterior, está cacheada.

3. En un teléfono con la versión anterior aparece el aviso «Hay una versión nueva» y
   actualiza. La instalación en teléfonos reales pide permitir «instalar desde esta fuente»
   y, en Play Protect, **«Más detalles» → «Instalar de todos modos»** (el botón grande no
   instala).

### 4.5 Probar en el emulador (E2E) y cerrar

La guía completa para levantar y probar de punta a punta (web y APK) está en
[`E2E-LEVANTAR-Y-PROBAR.md`](E2E-LEVANTAR-Y-PROBAR.md). Lo mínimo (24/12/2026):

- El emulador se usa **solo con `emu.sh`/`turno.sh`** de constroad-gates, con tu serial. Si
  dice «de otra sesión», paras. Se apaga al terminar con `emu.sh down`. Nunca uses `adb emu kill`
  sin `-s`, nunca `pm clear` y nunca desinstales la app en `lilachat-qa`.
- `lilachat-qa` tiene un build de DEBUG con otra firma: el APK de release da
  `INSTALL_FAILED_UPDATE_INCOMPATIBLE` ahí. El smoke del release va en `lilarte-tablet`:

```bash
cd /Users/josezamora/projects/lilachat/.claude/worktrees/<carpeta desde la que publicas>
bash "$(ls -d ~/.claude/plugins/cache/constroad-skills/constroad-gates/*/ | sort -V | tail -1)scripts/rn-smoke.sh" com.lilachat.app 3 30 --apk=<ruta del apk> --avd=lilarte-tablet
```

- Una prueba con sesión iniciada en el APK va con un build de debug o QA contra un **servidor
  local con la cuenta QA**. Nunca se le pide a José un código de ingreso.
- Lo que crees va en el espacio «Test» y se borra con «Eliminar para todos» u otro camino de la
  app: un `deleteOne` en la base deja la burbuja en el caché del teléfono.

Después de publicar:

- Deja en `app/dist/` solo los 3 APK más recientes (convención para cuidar el disco):

```bash
cd /Users/josezamora/projects/lilachat/app && ls -t dist/lilachat-*.apk | tail -n +4 | xargs rm -f; ls dist
```

- La medición de peso (APK y bundle web) y la evidencia E2E se anotan en
  `specs/ARCHITECTURE.spec.md`: las secciones numeradas van de la más nueva a la más vieja y
  la última (`## 135.`) está en la línea 4912, así que la nueva (`## 136.`) se inserta
  justo ANTES de esa línea. Ese archivo tiene unas 12 000 líneas; léelo por rangos.

## 4-bis. Actualizaciones OTA (solo JavaScript, sin APK nuevo)

> **02/11/2026 — la OTA pasa a LilaStore.** Decisión de José: LilaStore aloja la
> OTA de Expo de todas las apps RN (`lilastore/specs/features/OTA-CENTRALIZADA.md`),
> con tokens `lso_` por app que se crean, revocan y regeneran desde su consola y
> su APK, y `lila ota publish` / `lila ota cert` en lila-cli 0.12.0. Esta sección
> describe lo que corre HOY y sigue valiendo hasta migrar. La migración se hace
> después, con José: `lila ota cert lilachat certs/certificate.crt`, `updates.url`
> → `https://lilastore.constroad.com/api/v1/apps/lilachat/ota/manifest`, APK nuevo
> (cambia el runtime), y recién ahí borrar `server/src/ota`, `scripts/ota-publish.mts`
> y el `OTA_PUBLISH_TOKEN` del `.env` en Torre.

Desde la 0.1.171 la app trae `expo-updates` apuntando a nuestro propio server
(`https://lilachat.constroad.com/api/ota/manifest`, sin EAS). Un cambio **solo de JavaScript o
assets** llega a los teléfonos en silencio; un cambio **nativo** sigue necesitando un APK.

### 4-bis.1 ¿OTA o APK?

| Cambió… | Va por |
| --- | --- |
| Pantallas, hooks, lógica, textos, imágenes/sonidos de `app/src` y `app/assets`, `shared/` usado por la app | **OTA** |
| `app/modules/*` (Kotlin), `app/plugins/*`, `app/app.json` (permisos, plugins, versión), `app/package.json` (dependencias **y scripts**), `app/.gitignore`, una librería nativa nueva | **APK** (y ese APK trae su runtime nuevo) |
| Server o web | `git push` (sección 3). No toca a la app |

No hace falta decidirlo a ojo: `ota-publish` calcula el runtime y **aborta** con «Cambió algo
nativo desde el APK <versionCode>: esto va en un APK, no por OTA» si no coincide con
`app/ota-runtime.json`. Una OTA **nunca cambia** `version` ni `versionCode` (entran al runtime).

### 4-bis.2 Publicar una OTA

Con `main` limpio y empujado (el script lo exige: árbol limpio en `app/`, `shared/` y los
`package*.json`, rama `main`, `HEAD == origin/main`):

```bash
cd /Users/josezamora/projects/lilachat
~/.claude/skills/web-app-loop/scripts/mem-guard.sh --wait          # llamada aparte si la Mac pagina
npx tsx scripts/ota-publish.mts                                    # exporta, firma, sube y verifica en vivo
```

Imprime `updateId`, runtime, git sha y tamaño del bundle, y solo dice `✓ Publicado y verificado
en vivo` si el server ya sirve ese manifest. **Antes de subir el primer archivo espera a que el
server corra el commit que publica** (`/api/health` en 200 con `sha` = HEAD; tope 10 min, y si se
pasa sale sin subir nada diciendo lo último que vio). Torre despliega cada push minutos después, y
su reinicio cortó tres subidas con un 502 el 16/12. Además, cada `HEAD`/`PUT` de un asset reintenta
un 502, 503 o 504 o una conexión caída hasta 5 veces (2, 4, 8 y 16 s), sin rehacer el resto:
`waitForServedCommit` y `retryTransient` en `shared/src/otaPublish.ts`, con test. `--dry-run` hace todo menos subir (y
`--no-git-checks` solo se combina con `--dry-run`, para ensayar con cambios sin commitear).
Lee el token de `OTA_PUBLISH_TOKEN` (entorno o `app/.env`) y la llave de
`~/.config/lilachat-ota/private-key.pem`; no imprime ninguno.

**Qué comprueba el publicador antes y después de subir (incidente del 25/10/2026).** Las dos
primeras OTA se publicaron con `EXPO_PUBLIC_API_URL=http://10.0.2.2:4003`: `app/.env` (desarrollo)
se coló en el bundle porque `expo export` no lee `app/lila.json` como `apk build`. Un teléfono que
la aplicó mostraba «Sin conexión». Se publicó el rollback (`--embedded`, 19:34:54Z) y desde
entonces el publicador:

1. exporta con las variables de `app/lila.json` → `build.env` (y sin heredar `EXPO_PUBLIC_*` del
   entorno del shell) y con `--clear`, porque la caché de transformación de Metro no distingue el
   valor de `EXPO_PUBLIC_*` y conservaba la URL vieja aun con el entorno correcto;
2. se niega a publicar (sin subir nada) si el bundle no trae `https://lilachat.constroad.com` o
   trae más `10.0.2.2`, `127.0.0.1` o `localhost` que el bundle del APK (línea base de
   `ota-runtime.json`; el APK trae dos `localhost` propios);
3. tras publicar, baja el bundle tal como lo sirve el server y repite la comprobación; si falla,
   dice que corras `--embedded` YA;
4. pasa el gate `urls-locales.sh` de constroad-gates (>= 1.9.0) sobre el bundle exportado (antes
   de subir), sobre el que sirve el server (después) y sobre el del APK al anotarlo con
   `--record-apk` (antes de `apk publish`). Busca cualquier dirección local o de prueba
   (`10.0.2.2`, `localhost:<puerto>`, `127.0.0.1:<puerto>`, `192.168.x.x`, ngrok, staging…), no solo
   `10.0.2.2`. Las excepciones viven en `.gates/urls-permitidas`, cada una con su porqué: hoy solo
   `http://localhost:8081/api/vinculos/aprobar` (el respaldo del servidor de desarrollo de
   react-native, pegado en la tabla de cadenas a nuestra ruta; nunca se llama desde un teléfono).
   Si un build reordena esa tabla, el gate falla y la línea se ajusta. Sin el script instalado el
   publicador se niega a seguir (`/plugin marketplace update constroad-skills`); también acepta
   `URLS_LOCALES_GATE=<ruta>`.

Lo que NO prueba el emulador: llega a `10.0.2.2` porque es la propia máquina de desarrollo, así
que «cargó» no demuestra nada. La prueba es el host que trae el bundle publicado.

**Desde dónde publicar (24/12/2026, OTA 7ce842e9).** El checkout principal
(`/Users/josezamora/projects/lilachat`) suele estar sucio o atrasado, y un worktree en HEAD
suelto no sirve (`Hay que publicar desde main`). Se publica desde un **clon de `origin/main`
dentro de `.claude/worktrees/<nombre>`**, a la misma profundidad que los worktrees:

```bash
git clone -q --branch main /Users/josezamora/projects/lilachat /Users/josezamora/projects/lilachat/.claude/worktrees/ota-<fecha>
cd /Users/josezamora/projects/lilachat/.claude/worktrees/ota-<fecha>
git remote set-url origin git@github.com:constroad/lilachat.git && git fetch -q origin main && git merge -q --ff-only origin/main
cp -cR <worktree con el mismo package-lock>/node_modules node_modules          # clon APFS: no ocupa disco
cp -cR <worktree con el mismo package-lock>/shared/node_modules shared/node_modules
cp -cR <worktree con el mismo package-lock>/app/node_modules app/node_modules  # es un symlink al checkout principal
echo app/node_modules >> .git/info/exclude                                       # el symlink no lo cubre «node_modules/»
cp /Users/josezamora/projects/lilachat/app/.env app/.env                         # trae el token; nunca imprimirlo
(cd app && npx expo-updates runtimeversion:resolve --platform android)           # tiene que dar el runtimeVersion de app/ota-runtime.json
```

- **La huella nativa guarda rutas relativas a `node_modules`.** El mismo clon en el scratchpad
  (otra profundidad) resolvió `8369ba8c` en vez de `3e034929`, y el publicador se negó con
  «Cambió algo nativo desde el APK 200». Movido a `.claude/worktrees/`, resolvió `3e034929`.
- **El candado `app-probada.sh` anota `.claude/last-publish` cada vez que deja pasar el comando**,
  aunque después falle o lo frene el modo automático. Un smoke solo vale si es posterior a esa
  marca. Orden: smoke en verde → un comando que SOLO publique (nada antes que pueda fallar).
- El candado lee la carpeta del `cd` literal del comando: con `cd $VAR` no la encuentra.
- Salida: `npx tsx scripts/ota-publish.mts 2>&1 | grep -v -i token | tail -5`.
- La OTA necesita el OK de José en la sesión que publica: un OK dado en otra sesión no basta para
  el modo automático.

### 4-bis.3 Cómo se aplica en el teléfono

`useActualizacionSilenciosa` (montado en `NavegacionDeSesion` vía `SilentUpdateHost`) revisa al
abrir, al volver a primer plano y cada 30 min (con 5 min mínimo entre revisiones) y baja la
actualización sin avisar. La **aplica** (`reloadAsync`) solo cuando, a la vez: hay una
descargada, la app vuelve a primer plano tras **≥ 10 min** en segundo plano, no hay llamada y la
cola de mensajes y la de archivos están vacías (`app/src/updates/applyPolicy.ts`). Nunca
recarga en segundo plano. Si no se dan, queda esperando (al abrir en frío entra sola).
Ajustes → Diagnóstico dice si corre «Incluido en el APK» o «Actualización <8 caracteres>» y el
runtime; cada petición lleva `x-lilachat-update: <updateId|embedded>`.

### 4-bis.4 Volver atrás

- **Publicar el código bueno otra vez**: `git revert <sha-malo>`, empujar, y
  `npx tsx scripts/ota-publish.mts`. Sale con `id` y fecha nuevos, así que los teléfonos lo
  toman aunque ya hubieran bajado el malo. (El publicador solo publica `main` empujado, nunca
  un commit viejo suelto: lo que está en vivo tiene que estar en el repo.)
- **Volver al código del APK**: `npx tsx scripts/ota-publish.mts --embedded` (publica una
  directiva firmada `rollBackToEmbedded` para el runtime de `app/ota-runtime.json`; no exporta
  nada y no exige que el árbol coincida).

### 4-bis.5 El server

`server/src/ota/*`, montado en `/api/ota` **antes** del `express.json` global (un asset
`application/json` llegaría vacío). Guarda en `ota/` del disco de medios (`CHAT_STORAGE_ROOT`),
nunca dentro de una release (un deploy la borraría):
`ota/assets/<sha256-base64url>` (+ `.json` con el content-type),
`ota/updates/<runtime>/<id>/{manifest|directive}.{json,sig}`, `latest.json` por runtime
(escrito de forma atómica) y `ota/no-update.{json,sig}`. Guarda las últimas 10 por runtime y
borra los assets huérfanos de más de 1 h. Sin disco responde 503 con `Retry-After`.

| Ruta | Quién | Qué |
| --- | --- | --- |
| `GET /api/ota/manifest` | **pública** (los teléfonos no tienen sesión) | exige `expo-protocol-version: 1`, `expo-platform: android`, `expo-runtime-version` (`^[A-Za-z0-9._-]{1,128}$`) o 400; multipart con la última firmada, `noUpdateAvailable` firmado si ya la tiene o no hay, 404 si nunca se publicó |
| `GET /api/ota/assets/:hash` | **pública** | el archivo por su SHA-256 (43 caracteres base64url), caché de un año, gzip si conviene |
| `PUT /api/ota/assets/:hash` | `Authorization: Bearer <OTA_PUBLISH_TOKEN>` | ≤ 50 MB; si los bytes no dan ese SHA-256, 422; `201` nuevo, `200` ya estaba |
| `HEAD /api/ota/assets/:hash` | token | `200`/`404` |
| `POST /api/ota/updates` | token | `{runtimeVersion, manifest | directive, signature, noUpdateSignature?}`; verifica la firma con `app/certs/certificate.crt` (422 si no corresponde), que el manifest sea del runtime y que todos sus assets existan (422 con la lista) |

Las dos rutas públicas contradicen a propósito la regla «toda ruta con sesión»: es el
protocolo, y lo que sirven ya va dentro de cada APK; lo que protege es la **firma** (el
teléfono ignora lo que no esté firmado con la llave privada, que el server no tiene).

### 4-bis.6 Qué verificar tras desplegar el server (sin token)

```bash
B=https://lilachat.constroad.com
curl -s -o /dev/null -w "manifest sin cabeceras: %{http_code} (400)\n" $B/api/ota/manifest
curl -s -o /dev/null -w "PUT sin token: %{http_code} (401)\n" -X PUT $B/api/ota/assets/$(printf 'a%.0s' {1..43})
curl -s -o /dev/null -w "POST sin token: %{http_code} (401)\n" -X POST $B/api/ota/updates -H 'content-type: application/json' -d '{}'
```

### 4-bis.7 Verificado en el emulador (25/10/2026)

Con el APK firmado 0.1.171 (runtime `77c1a8b2`, igual al calculado por `runtimeversion:resolve`) y
la primera OTA (`393d0e53…`, git `353bd75`, publicada 18:40:58Z), el log nativo
(`adb logcat -s dev.expo.updates`) dice, en el primer arranque, «Manifest code signing signature
verified successfully», 643 de 643 assets bajados, 0 fallidos y `DownloadComplete` con la
actualización pendiente. En el segundo arranque dice `CheckCompleteUnavailable`: el server solo
contesta `noUpdateAvailable` si `expo-current-update-id` es el último publicado, así que ese
teléfono corre la OTA. Falta ver «Código en uso» en Diagnóstico y el aplicado tras ≥ 10 min en
segundo plano (se hace con sesión iniciada). Para repetir la prueba sin sesión:
`adb logcat -c`, abrir la app y filtrar el log con `grep -v embeddedAssetFileMap` (el volcado de los
assets embebidos ocupa miles de líneas).

### 4-bis.8 Arranque con expo-updates y peso del APK (medido el 25/10/2026)

**Arranque en frío** (emulador Pixel 6 arm64, Android 15, un AVD propio y limpio, caché de páginas vaciada entre cada
corrida, 1 corrida de calentamiento descartada, 10 corridas medidas, sin sesión: la pantalla de ingreso). «Ingreso» es
desde `am start` hasta que la pantalla de ingreso pinta su botón (captura de pantalla cada ~150 ms); `am start -W` es solo
hasta el primer cuadro (la pantalla de carga), no ve el JavaScript.

| Versión | `am start -W` mediana / p90 | Ingreso mediana / p90 |
| --- | --- | --- |
| 0.1.170 (sin expo-updates) | 507 / 576 ms | 1748 / 1873 ms (control repetido al final: 1910 / 2090 ms) |
| 0.1.171 embebida (sin red) | 412 / 450 ms | 2118 / 2225 ms |
| 0.1.171 + OTA aplicada (sin red) | 388 / 459 ms | 2021 / 2119 ms |

Lectura: llegar a la pantalla de ingreso tarda unos **0,2–0,3 s más** (10–16 %) que en la 0.1.170; el ruido entre dos
corridas del mismo APK fue de ~0,16 s, así que la diferencia es real pero chica. **Arrancar desde una OTA no es más lento
que desde el código embebido** (2021 contra 2118 ms). Lo medido incluye todo lo que cambió entre las dos versiones, no
solo expo-updates. Reproducir: AVD aparte, `adb root`, wifi y datos apagados (`svc wifi disable; svc data disable`) para que
no se baje ninguna OTA mientras se mide; para la tercera fila, red encendida y dos arranques antes de apagarla.

**Qué pesa el APK 0.1.171** (40,2 MB, solo arm64-v8a, R8 y `shrinkResources` ya activos):

| Parte | Comprimido | Nota |
| --- | --- | --- |
| Librerías nativas (31) | 15,4 MB | `libjingle_peerconnection_so` (WebRTC) 5,2; `libreactnative` 2,2; `libbarhopper_v3` (ML Kit) 2,0 |
| `index.android.bundle` (Hermes) | 7,5 MB | |
| `classes*.dex` (3) | 7,3 MB | |
| 584 cuadros `assets/guinos/*.webp` | 4,4 MB | casi todo `res/`; 25 `webp` más son íconos |
| `org/bouncycastle/pqc/crypto/picnic` | 1,2 MB | tablas de una firma poscuántica que la app no usa |
| `resources.arsc` | 1,9 MB | |
| Modelos ML Kit (`mlkit_barcode_models`) | 0,8 MB | no se toca |
| 26 `mp3` + 1 `wav` | 0,28 + 0,15 MB | el `wav` pasado a `m4a` ahorra ~0,1 MB |

Lo barato que se puede quitar es **~1,3 MB (3 %)**: excluir `org/bouncycastle/pqc/crypto/picnic/**`
(`android.packagingOptions.excludes` en las propiedades de Gradle, que el `build.gradle` generado ya lee) y pasar el `wav`.
**No se hizo todavía a propósito:** cambiar el empaquetado cambia el *fingerprint* nativo, o sea el runtime de las OTA
(4-bis.1): desde ese commit `ota-publish` se niega a publicar hasta que haya un APK nuevo anotado con `--record-apk`. Va en
el siguiente APK, junto con lo que ya lo necesite, y se verifica ahí con `unzip -l` y un ingreso en el emulador. **No
entró en la 0.1.172** (salió por el arreglo de 4-bis.9 y no se quiso sumar otro cambio de empaquetado sin medirlo).
**Entró en la 0.1.175** (ARCHITECTURE §172): `expo-build-properties › android.packagingOptions.exclude` y el tono en `m4a`.
Lo grande —los 4,4 MB de guiños— solo baja si los cuadros dejan de ir dentro del APK (bajarlos al primer uso o por OTA),
que es una decisión de producto, no de empaquetado.

**Log de expo-updates (pendiente 13, 29/10/2026, por OTA).** Al arrancar, expo-updates purga su log
leyendo TODAS las líneas a memoria (`PersistentFileLog.readFileLinesSync`); con 40 MB dio
OutOfMemoryError. La app no lee ese log, así que `useActualizacionSilenciosa` lo vacía 20 s después
de arrancar con `Updates.clearLogEntriesAsync()` (escribe el archivo en blanco, no lo lee). El
recorte de ~1,3 MB de arriba entró en la 0.1.175, y desde ese APK `withNativeStartup` además vacía el log en
`MainApplication.onCreate` si pasa de 1 MB, antes de que expo-updates lo lea (una app que muere antes de su JS no
llega al vaciado de `index.ts`).

### 4-bis.9 Intents nativos con la carga retrasada (0.1.172, 28/10/2026)

Con `expo-updates` en release, la app carga tarde a propósito (`DelayLoadAppHandler`). Si el proceso
murió y la tarea sigue viva, Android relanza `MainActivity` y entrega el toque de una notificación por
`onNewIntent` antes de esa carga, y `ReactActivityDelegateWrapper` lo descarta sin avisar a ningún
listener. Desde la 0.1.172, el plugin `app/plugins/withMainActivityNewIntent.js` hace que
`MainActivity` guarde el intent (`setIntent`) y `llamada-entrante` lo atiende en `onResume`.

- **Todo módulo nativo que lea un intent tiene que mirarlo también en `onResume`**, no solo en
  `onCreate` y `onNewIntent`, y borrar sus extras al atenderlo para no repetirlo.
- **El plugin hace fallar el build** si `MainActivity` ya trae otro `onNewIntent` (de un módulo
  nuevo o de Expo): en ese caso se une a mano, no se pisa.
- `android/` se regenera en cada `apk build`: cualquier cambio a `MainActivity` va por plugin.

APK 0.1.172: versionCode 173, runtime `14d9450c`, publicado en LilaStore `stable` el 28/10/2026
APK 0.1.173: versionCode 174, runtime `110ed71a`, con «Contestar» desde el bloqueo como broadcast (pendiente 114).
(`https://lilastore.constroad.com/d/6ae1e472c97a234c836c302b`, 42 178 868 bytes). `minVersionCode`
sigue en 0: obligar a actualizar es decisión de José. Resultados del E2E: ARCHITECTURE §137 (B4).
APK 0.1.176: versionCode 177, runtime `62ff8b1c`, publicado en LilaStore `stable` el 01/11/2026
(`https://lilastore.constroad.com/d/6ae7f9fa3a5e366dfa9560a0`, 42 950 616 bytes): Lilachat como destino
de «Compartir» (ARCHITECTURE §186). `minVersionCode` sigue en 0.
APK 0.1.180: versionCode 181, runtime `79221c17`, publicado en LilaStore `stable` el 04/11/2026 sin OTA aparte: subir la versión cambia el runtime, así que el código nuevo llega con el APK.

OTA `5179d0eb` del 04/11/2026 sobre el runtime `79221c17` (git `36b0890`): solo llega a la 0.1.180. Lleva los arreglos del
formulario, audios seguidos, videollamada sin bloqueo, delta del tanque y hora por persona.

OTA `9be6cb82` del 04/11/2026 sobre el runtime `79221c17` (git `5eeea35`): solo llega a la 0.1.180. Lleva la foto de la marca
y el lugar en el detalle de personas. Se ven cuando Inframaq mande `evidence`.

OTA `05171242` del 04/11/2026 sobre el runtime `79221c17` (git `7e61ad6`): solo llega a la 0.1.180. Lleva «1 respuesta» en singular en Hilos.
Smoke verde. No se vio en el emulador: Test no tiene hoy un hilo de una respuesta en esa lista.

OTA `12cda85c` del 05/11/2026 sobre el runtime `79221c17` (git `bd09ddb`): solo llega a la 0.1.180. Lleva «Servicios por cobrar»
en la Cuenta, el año en las fechas de otro año y el toque en las filas con comando. Verificada en el emulador.

OTA `a86e8c73` del 05/11/2026 sobre el runtime `79221c17` (git `fee9f9f`): solo llega a la 0.1.180. La fila de una tarjeta guardada
corre aunque el comando esté apagado en ese canal. Verificada en el emulador con una tarjeta real.

OTA `9fceffbd` del 05/11/2026 sobre el runtime `79221c17` (git `4fa3d71`): solo llega a la 0.1.180. Un botón de tarjeta corre una
línea (Completar y Editar de /gastos) y las filas funcionan dentro de un hilo. Verificada en el emulador en Test.

OTA `17632b32` del 05/11/2026 sobre el runtime `79221c17` (git `a0cfebe`): solo llega a la 0.1.180. Una lista de opciones sin buscador
cierra el teclado: con él abierto, la hoja quedaba detrás. Verificada en el emulador en Test.

OTA `73269a02` del 05/11/2026 sobre el runtime `79221c17` (git `aa328e9`): solo llega a la 0.1.180. Buscar clientes encuentra a los archivados
y el buscador de una lista lee también la línea de abajo (un servicio por su cliente). Verificada en el emulador en Test.

OTA `b1e5b7cc` del 05/11/2026 sobre el runtime `79221c17` (git `895149c`): solo llega a la 0.1.180. La plata del canal de cliente
vive en Cuenta, con Cobranza por servicio, y una respuesta 2xx cortada ya no tumba las pestañas. Tres aperturas en frío limpias con
rn-smoke 1.15.0, que ahora lee los errores de JS. Verificada como admin en Test con datos reales de Portal (Consorcio Vial del Pacífico):
Cuenta, Cobranza por servicio con y sin deuda, volver con atrás, detalle del servicio sin montos y Drive. Falta probar a un miembro sin
montos en producción: Test tiene un solo miembro, y Portal reconoce a una persona solo por el correo vinculado con constroad-auth.

## 5. Errores conocidos y arreglo

| Síntoma | Causa | Arreglo |
| --- | --- | --- |
| CI cae en «Run npm run build» con gates verdes | los gates no compilan los tests del server | `npm run build` en la raíz antes del push |
| El hook bloquea el push: «el sello es de <otro commit>» | cambió HEAD después de los gates, o gates y push iban en el mismo comando | repetir gates; push en comando aparte |
| Una llamada con `gates.sh`/`npm run build`/`apk build` es «BLOQUEADA por memoria» | la Mac está paginando (el hook `memoria.sh`) | `mem-guard.sh --wait` en una llamada previa, en segundo plano; si no baja en 20 min, avisar a José |
| `apk build` cae en KSP con `OutOfMemoryError: Metaspace` (módulo `expo-updates`) | Gradle y Kotlin arrancan con 512 MB de Metaspace | ya lo sube el plugin `app/plugins/withGradleMemory.js` (`-Xmx2048m -XX:MaxMetaspaceSize=1024m`); si el build sigue colgado, un daemon viejo retiene el lock: `pkill -9 -f GradleDaemon` y repetir |
| `gates=1` por `english-only` | un nombre o comentario en español en líneas cambiadas (los textos de UI pueden quedar en español) | renombrar/traducir y repetir gates |
| Los gates se ponen rojos por un archivo que no es tuyo | cambio sin commitear de otra sesión en el árbol compartido | no lo toques; avisa a José y espera o repite cuando esa sesión cierre |
| `git push` rechazado (non-fast-forward) | alguien subió antes | no fuerces: detente y avisa a José |
| Run de Actions verde pero el commit no aparece en vivo | Torre contestó 409 (warning) | esperar el deploy en curso; si no llega, pedir a José un `workflow_dispatch` del workflow o un push nuevo; verificar con 3.4 |
| Run de Actions en rojo en `verificar` | tests o build fallan en el runner | no hay deploy (`desplegar` depende de `verificar`): corregir con un commit nuevo, nunca forzar |
| `✗ No pude leer las notas en …` | `--notes` recibió texto o un espacio | `--notes=/ruta/archivo.txt` pegado |
| `ReferenceError … respuesta` al publicar | 0.9.0 tapa el rechazo del server (§1.3) | mira estas causas: `versionCode` no subió (409 `version_no_avanza`), token de otra app, vencido (vence 22/11/2026) o línea ausente en `.env` (401), APK mal formado (422) o muy grande (413). Revisa con `whoami` y con la API de 4.4 |
| 401 al publicar | token de otra app, vencido o línea ausente en `.env` | `whoami` (sección 2); renueva José |
| `409 version_no_avanza` | `versionCode` no subió | subir `versionCode` en `app/app.json` y recompilar |
| `Unable to locate a Java Runtime` / `SDK location not found` | Gradle a mano sin `JAVA_HOME`/`ANDROID_HOME` | con `apk build` no ocurre (la CLI los resuelve); si usas Gradle, repetir los `export` de 4.2 |
| «A restricted method in java.lang.System has been called» | JDK 21+ | `JAVA_HOME=/opt/homebrew/opt/openjdk@17` |
| Build falla por espacio | disco lleno (APK viejos, snapshots del emulador) | `df -h /`; borrar APK viejos de `app/dist`; `adb emu kill` del emulador que no se usa |
| La subida corta con `524` | APK universal (`--abi=all`, ~96 MB): excede el límite de ~100 s de Cloudflare hacia LilaStore (`specs/ARCHITECTURE.spec.md`, nota de tamaño) | no pasar `--abi`: el valor por defecto es una sola arquitectura (arm64-v8a, ~39–40 MB) |
| La app instalada dice «Sin conexión» con wifi | APK con URL de desarrollo | no publicar sin la línea `✓ EXPO_PUBLIC_API_URL → https://lilachat.constroad.com` |
| Publiqué y la descarga sigue siendo la vieja | caché | comparar `content-disposition` y `etag` (4.4); no confiar en la API |
| Variable del server nueva "no existe" | el `.env` se lee solo al arrancar | José la carga en Torre y reinicia el servicio |

### Deshacer

- **Un deploy malo (web/server):** `git revert <sha>` (commit nuevo, nunca reescribir
  historia), gates, build, push con la orden de José: son otros ~4 min. Torre vuelve sola
  a la versión anterior si el servicio no responde el health tras reiniciar (lo dice el
  comentario del `deploy.yml` de Portal sobre la misma tubería; **[sin verificar]** para
  `chat`).
- **Un APK malo:** no se puede volver a publicar el mismo `versionCode` (409). Se corrige,
  se sube `versionCode` y se publica otro. Retirar una versión de la tienda se hace en la
  consola de LilaStore, y eso lo hace José **[sin verificar el procedimiento]**.

## 6. Lista de un release completo

1. [ ] `git status --short` revisado; `git status --short app shared` limpio; `app/app.json` y `releaseNotes.ts` subidos y commiteados por nombre.
2. [ ] Memoria libre → `gates=0` → `build=0`.
3. [ ] `git push` aparte, con la orden de José.
4. [ ] Web en vivo con el commit (3.4: `EN VIVO`).
5. [ ] `apk build` con `@0.9.0`, firma y URL correctas (4.2).
6. [ ] `apk publish` con `--notes=<ruta>` → `✓ Publicada` (4.3).
7. [ ] API + descarga real + sha256 iguales (4.4).
8. [ ] E2E en el espacio «Test» (web y emulador, si José lo pide) y limpieza verificada en cero (4.5).
9. [ ] Medición y `ARCHITECTURE.spec.md` actualizados (4.5).
10. [ ] `app/ota-runtime.json` escrito tras compilar y commiteado (4.2).
11. [ ] Informe a José: qué cambió, versión, enlace de descarga, qué quedó sin verificar.

## 7. Límites de este documento

- No se probó un `apk publish` con `--enforce`, la renovación del token, ni un rechazo del
  server con 0.9.0 (el bug del `ReferenceError` se leyó en el código, no se provocó).
- No se midió la duración de los gates ni de `npm run build`.
- Un lector independiente (sin contexto) revisó este documento el 25/10/2026: comprobó rutas,
  líneas y la entrada `chat` de Torre, y encontró los errores que ya están corregidos arriba.
  No pudo ver GitHub Actions, los logs de Torre, `~/.gradle/gradle.properties` ni los
  secretos, y el pin de `0.9.0` frente a `0.10.0` queda a decisión de José.
- El registro `torre.apps.json` y el secreto `TORRE_HMAC` se leen aquí pero no se cambian;
  si hay que tocarlos, es por PR a Torre y lo hace José.
- `apk build` reciente con 0.9.0 no se repitió: se compiló la 0.1.69 con él en una sesión
  anterior, y `build.mjs` es idéntico en 0.9.0 y 0.10.0, así que se espera el mismo
  resultado que el de 0.1.170.

# Sticker desde un enlace (YouTube, Shorts, TikTok, Instagram, Facebook, X)

**Pedido (José, 06/12/2026):** pegar el enlace de un video de YouTube, un Short o
cualquier red (ejemplo `https://youtu.be/q69xmwAffro`). Se abre un editor donde
se corta exactamente el fragmento que se quiere, y el sticker sale con el sonido
de ese fragmento. «Pídele a Stitch el diseño para esto, analízalo e impleméntalo».

**Estado:** FASE 2 (06/12). José aprobó el plan: todos lo usan, 0,5–6 s, el server
baja de las redes (cambia ARCHITECTURE §187), acepta el riesgo de términos de uso,
videos de más de 10 min traen 1 min desde el `t=`, las cinco redes. Implementado:
shared + server (§3.1–3.3), APK y web (§4). Flujo mínimo decidido por José el 06/12 (§2).

**Decidido por José (06/12):**
- **Lo usa todo el mundo**, no solo los admins (la «Voz» sí es solo para admins).
- **El tope del tramo no cambia:** `VIDEO_STICKER_MAX_MS = 6_000` y
  `VIDEO_STICKER_MIN_MS = 500` (`shared/src/soundStickers.ts:11-13`). Los
  stickers con sonido de WhatsApp duran unos 5 s.

## 1. Lo que ya existe y se reutiliza

Fuente: `specs/as-is/chat-stickers-emojis-guinos.md` (corte 30/11) y el código
leído el 06/12.

### Server (`server/src/`)

| Pieza | Dónde | Cómo se reutiliza |
| --- | --- | --- |
| Ruta del sticker con sonido | `videoStickerRoutes.ts:49-73` (`POST /stickers/from-video`) | Sin cambios: el clip cortado se sube por aquí, como un video de la galería |
| Conversor video → WebP 512 + AAC | `soundSticker.ts:56-75` (`videoToSoundSticker`) | Igual; uno a la vez en la mini (`createSerialRunner`) |
| Argumentos de ffmpeg del tramo | `soundSticker.ts:30-34` (`videoClipToGifArgs`), `:37-40` (`audioClipArgs`) | Modelo para el corte del clip del enlace (mismo `-ss`/`-t`), más el `crop` cuadrado |
| ffmpeg y ffprobe de la máquina | `soundSticker.ts:16`, `stickerVideo.ts:14-15`, `videoStamp.ts:11-12` (`FFMPEG_BIN`/`FFPROBE_BIN` o el PATH) | ffmpeg YA está en la mini: el export MP4 se verificó en producción (as-is §Server, 27/11) |
| Montaje de las rutas | `stickersRoutes.ts:146`, tipos en `app.ts:72` | La ruta nueva se monta al lado |
| Enlace firmado y con vencimiento | `bots/botFiles.ts:20-21` (HMAC), `:28-30` (`signed…Url`), `:40` (`verifyFileToken`) | Mismo patrón para la vista previa: la web no manda cabecera en `<video src>` |
| Sala por persona del socket | `socket.ts:67` (`user:<id>`) | El progreso del trabajo se avisa por ahí |
| Límite por ventana | `limiteDeIntentos.ts:6` (`crearLimiteDeIntentos`) | Tope por persona |
| Lector de enlaces | `linkReader.ts:113` (`readLinkCard`) | Título y miniatura de la tarjeta antes de bajar nada |
| Formato del 503/429 de un servicio externo | `stickerVoice.ts:21` | Mismos textos y códigos |

### Shared (`shared/src/`)

| Pieza | Dónde |
| --- | --- |
| Topes y tipos del sticker con sonido | `soundStickers.ts:11-19` (6 s, 0,5 s, 60 MB, 4 MB), `:42` (`StickerSound`), `:74-80` (`clipWindowOf`) |
| Reconocer la red de un enlace | `videoEmbed.ts:64-77` (`videoEmbedFor`: YouTube, TikTok, Instagram, Facebook; **falta X**) |
| Uno a la vez | `photoSizing.ts:153` (`createSerialRunner`) |

### APK (`app/src/chat/`)

| Pieza | Dónde | Cómo se reutiliza |
| --- | --- | --- |
| Editor del sticker con sonido | `stickers/CreateVideoSticker.tsx:44` (props `:26-34`) | Es el paso (d). Para un clip que llega cortado se oculta la tira, como ya se hace con un GIF (`:53`, `:107-109`) |
| Tira con dos asas y arrastre | `stickers/VideoTrimStrip.tsx:18-40` (`useTrimDrag`, PanResponder) | Base de la tira ampliada del paso (c) |
| Motor del tramo | `stickers/videoStickerTrim.ts:19-79` (`initialTrim`, `slideTrim`, `resizeTrim`, `trimFrame`, `formatClipLength`, `shouldLoopBack`, `stripFrameTimes`) | Se extiende con ±0,1 s y la ventana ampliada |
| Vista previa en bucle | `stickers/useClipPreview.ts:18-64` (expo-video, `timeUpdate`, vuelve al inicio) | Igual, con la fuente remota (`VideoSource.headers`) |
| Abrir el editor desde fuera del panel | `stickers/chatGifEditor.ts:47-51` (`openGiphyGifInEditor`: baja con `Authorization` a la caché) y `stickers/GifStickerEditorHost.tsx:6` | Mismo camino para el clip cortado |
| Subida | `stickers/stickersApi.ts:64` (`createStickerFromVideo`, 180 s en `:8`) | Sin cambios |
| Hoja de sonido | `stickers/StickerSoundSheet.tsx` | Sin cambios; arranca en «Sonido original» |
| Vista previa del enlace | `LinkPreviewCard.tsx` (antes `VistaPreviaDeEnlace.tsx`) | Base de la tira del enlace pegado con «Hacer sticker» (`sl-02`) |
| Reproductor del video con «Descargar» | `VideoEmbedPlayer.tsx:19`, `:67` (`btn-descargar-video`) | Al lado va «Hacer sticker» |

### Web (`web/src/chat/stickers/`)

| Pieza | Dónde |
| --- | --- |
| Editor modal del sticker con sonido | `CreateStickerFromVideo.tsx:109` (`initialClip` `:22`, `useVideoClip` `:37-64`) |
| Tira de tramo | `VideoTrimStrip.tsx:70` |
| Motor del tramo de la web (duplicado del de la APK) | `videoSticker.ts:17-62` |
| Abrir el editor con un archivo traído del server | `GifStickerDialog.tsx:11`, `stickersApi.ts:52` (`fetchGifFile`) |

### Lo que NO existe hoy

- **Texto sobre el sticker de video.** El «Aa Texto» de `ss-01` nunca se hizo
  (as-is: «Sin texto sobre el sticker»). El paso (d) entrega al editor tal como
  está: sonido, «Guardar en Mis stickers» y «Enviar». No hay «Listo».
- **Encuadre cuadrado.** Hoy el video se ENCAJA en 512 px
  (`force_original_aspect_ratio=decrease`, `soundSticker.ts:31`): un 16:9 sale
  de 512×288. El recorte del sujeto (ML Kit / MediaPipe) es solo para fotos.
- **yt-dlp en la mini.** As-is `chat-notas.md:178` (18/11): «Hoy ninguno de los
  dos [yt-dlp y whisper.cpp] está instalado». No lo volví a verificar en la mini.

## 2. Diseño (Stitch)

Proyecto `15540754270713720465`. Prompts en `.stitch-work/screens_sticker_link.py`.
Ids en `design/stitch/registro.jsonl` y `design/stitch/INVENTARIO.md`
(sección «Sticker desde un enlace»).

**Flujo mínimo (José 06/12: «es solo copiar link y pegarlo para que lo genere»).**
Tres pantallas nuevas y el editor que ya existe:

| Paso | Slug | Qué es |
| --- | --- | --- |
| 1 | `sl-02-compositor-enlace-pegado` | Se pega el enlace en el chat. La tira sobre la barra de escribir y la vista previa del enlace ofrecen «Hacer sticker» |
| 2 | `sl-04-preparando-video` | Hoja «Preparando»: leer el enlace, vista previa liviana, miniaturas. **Un error es UN mensaje en línea en esta misma hoja** (ver §3.2), no otra pantalla |
| 3 | `sl-07-recortar-fragmento` | Recorte: vista previa en bucle con sonido, encuadre, línea de tiempo en dos niveles, inicio y fin con ±0,1 s, tope de 6 s |
| 4 | — (ya existe) | `CreateVideoSticker.tsx` (APK) / `CreateStickerFromVideo.tsx` (web) con «Sonido original» ya elegido. Sin diseño nuevo |

Solo móvil (el APK es lo principal). La web reutiliza la composición en sus
diálogos de siempre.

**Descartado por José (06/12):** `sl-01` (tarjeta de enlace copiado en el
panel), `sl-03` (hoja «Desde un enlace»), `sl-05` (pantalla de errores),
`sl-06` (video largo), `sl-08` (editor con el sonido del clip) y las versiones
de escritorio. `sl-03` y `sl-05` alcanzaron a generarse y quedan en el
inventario solo como referencia; `sl-01` se perdió por timeout y `sl-06` se
cortó en curso.

Prototipo navegable (privado): https://claude.ai/artifact/QjVeZdtBxYsPfCxWsFLwbe
(sl-02 → sl-04 → sl-07; «Siguiente» abre el editor existente, que no se dibuja).

**El «Descargar» de la captura `sl-02`** vive hoy en el reproductor
(`VideoEmbedPlayer.tsx:67`), no en la burbuja. Al implementar, «Hacer sticker»
va junto a él en el reproductor y en la tira del enlace pegado; la burbuja no
suma botones sin que José lo pida.

## 3. Plan técnico

### 3.1 Bajar el video en el SERVER

**Herramientas** (gratis y libres): `yt-dlp` (Unlicense) + `ffmpeg` (ya está).

Evidencia (MacBook de José, 06/12): yt-dlp 2026.11.23 de Homebrew. Su fórmula
depende de `deno` (resuelve el desafío de JavaScript de YouTube) y de
`curl-impersonate`. `yt-dlp -J https://youtu.be/q69xmwAffro` tardó **6 s**:
23 s de video, 1280×720, público. El formato `18` (MP4 360p con H.264 + AAC en un
solo archivo) pesa **876 KB**, unos 38 KB por segundo de video.

**Flujo en dos pedidos:**
1. `POST /api/sticker-links` `{ url, startHintMs? }` → **202** `{ jobId }`.
   El trabajo corre aparte (Cloudflare corta a los ~100 s: `ARCHITECTURE.spec.md`,
   líneas 3218 y 3295):
   - Sondeo: `yt-dlp -J --no-playlist` → duración, en vivo, disponibilidad,
     identificador canónico (`extractor:id`).
   - Vista previa liviana: `-f "18/b[height<=360][ext=mp4]"`,
     `--max-filesize 40M`, `--no-playlist`, `--socket-timeout 15`.
   - Video largo: solo el minuto elegido, con
     `--download-sections "*12:30-13:30"`.
   - Miniaturas de la tira: ffmpeg arma UNA imagen de cuadros (1 por segundo
     en la ventana ampliada).
   - El progreso va por el socket a `user:<id>` (`sticker-link:progress`).
     `GET /api/sticker-links/:jobId` lo repite para la web sin socket.
2. Vista previa: `GET /api/sticker-links/:jobId/preview.mp4` con enlace
   firmado de 30 min (patrón `botFiles.ts`) y `Range`. expo-video la reproduce
   en streaming (`VideoSource.headers` existe en expo-video 57.0.3); la web
   la pone en `<video src>`.
3. `POST /api/sticker-links/:jobId/clip` `{ startMs, endMs, frame: 'square' | 'full', cropX }`
   → MP4 corto (≤ 6 s, con su sonido). ffmpeg corta exacto con re-codificación
   (`-ss` + `-t`, `crop` antes de `scale`).
4. El cliente baja ese MP4 a la caché y abre el editor de siempre con él
   (`openGiphyGifInEditor` / `fetchGifFile`). El sticker sale por
   `POST /stickers/from-video` **sin cambios en esa ruta**. Subir de vuelta
   unos 300-600 KB es más simple que un camino nuevo de conversión.

**Topes (propuesta):**

| Tope | Valor | Motivo |
| --- | --- | --- |
| Tramo del sticker | 0,5 a 6 s (**decidido**) | `VIDEO_STICKER_MAX_MS` |
| Video entero como vista previa | hasta **10 min** | ~23 MB a 360p |
| Video largo | de 10 min a **3 h**: se trae 1 min desde el `t=` del enlace; sin `t=`, el primer minuto | Sin pantalla propia (José 06/12: flujo mínimo) |
| Más de 3 h, en vivo, lista de reproducción | rechazo | |
| Archivo de vista previa | 40 MB (`--max-filesize`) | |
| Tiempo del trabajo | 90 s en total; 15 s por conexión | Por debajo de los ~100 s de Cloudflare, aunque el trabajo no depende de ese pedido |
| Corte del clip | 20 s (`timeout` de ffmpeg) | El pedido corto sí pasa por Cloudflare |
| Concurrencia | una descarga a la vez en la mini, cola de 3; más → 503 «Hay muchos pedidos. Prueba en un minuto.» | La mini sirve todas las apps |

**Calidad.** El clip sale de la vista previa de 360p. Un recorte cuadrado de un
16:9 da 360×360, que se agranda a 512. Si a José le parece blando, el corte
final baja solo esos 6 s a 720p con `--download-sections` (5 a 15 s más).
Decisión de José tras ver el primer sticker.

### 3.2 Redes

yt-dlp sin sesión (lo que se sabe de yt-dlp; **solo YouTube se probó**, el 06/12,
y en la MacBook, no en la mini):

| Red | Sin sesión | Nota |
| --- | --- | --- |
| YouTube y Shorts | Sí, si es público | Sin edad restringida ni solo miembros. YouTube puede pedir «confirma que no eres un bot» a una IP marcada |
| TikTok | Sí, casi siempre | Lo rompen seguido; yt-dlp se actualiza |
| Instagram (reels) | **Poco confiable** | Muchos piden sesión; la edad restringida nunca abre (ya pasa en IA Links, `chat-notas.md`) |
| Facebook | A veces | Videos y reels públicos; lo demás pide sesión |
| X | A veces | Posts públicos; lo protegido o sensible pide sesión |

Lo que pide sesión responde un error claro, en línea en la hoja «Preparando»
(`sl-04`), nunca una sesión nuestra. Textos (`stickerLinkRefusalText`):
«Este video no es público», «Es una transmisión en vivo», «El video dura más
de 3 horas», «Esta red no está soportada», «No se pudo traer el video. Prueba
de nuevo». Un video sin sonido no es error: el sticker sale mudo y se avisa.
Antes de implementar, correr en la mini un sondeo `-J` con 2 enlaces públicos por
red y anotar el resultado aquí.

`shared/src/videoEmbed.ts` no reconoce X: se agrega `x.com` y `twitter.com`.

### 3.3 Abuso y costo

- **Por persona:** 1 trabajo a la vez; 30 descargas reales por hora; 100 por día (José 09/12: el caché, los fallos y los cancelados no cuentan) (en
  memoria, como `crearLimiteDeIntentos`). Más → 429.
- **Caché por video** (`extractor:id`, no por texto del enlace): la vista previa
  dura 30 min y la comparten todos (dos personas con el mismo Short → una
  bajada). Tope de disco de 2 GB, se borra lo más viejo.
- **Caché del clip** por `id + inicio + fin + encuadre`: 30 min.
- Solo las redes de §3.2 (lista cerrada en shared).
- Registro (sin datos personales): red, duración, segundos de bajada, resultado.

### 3.4 Lo que José tiene que decidir

1. **⚠ Contradice una decisión suya.** El 01/11 (ARCHITECTURE §187, «Descargar»
   del reproductor), José eligió «no queremos que alguna red nos bloquee» y
   quedó: **«Nuestro servidor no descarga nada»**. Esto descarga desde la mini.
   Si una red bloquea la IP de la mini, también falla lo que ya lee desde ahí
   (IA Links lee Instagram y Facebook en `linkReader.ts`). Alternativa sin
   bajar nada: TikTok, Instagram y Facebook ya funcionan si la persona guarda
   el video en su teléfono y usa «Foto, video o GIF». YouTube no deja archivo.
2. **Riesgo legal, para que José lo acepte:** los términos de YouTube prohíben
   descargar fuera de sus propias funciones, y los clips son contenido de
   terceros.
3. **Redes:** solo las cinco de §3.2, o cualquier sitio que soporte yt-dlp.
   Propuesta: las cinco.
4. **Videos largos:** traer 1 min desde el `t=` del enlace (o el primero), o
   rechazarlos. Propuesta: traer ese minuto, sin pantalla extra.
5. **Instalar en la mini** (no lo hice): `brew install yt-dlp` (trae `deno` y
   `curl-impersonate`). El server lo busca como a ffmpeg: `YTDLP_BIN` o el
   PATH del plist (`ARCHITECTURE.spec.md`, línea 1047: launchd pasa solo el PATH
   declarado).
   yt-dlp se rompe cuando YouTube cambia: hace falta un `brew upgrade yt-dlp`
   semanal (tarea de launchd o de Torre). Lo instala José, o Torre a pedido suyo.

### 3.5 Piezas y tests (test primero)

**Shared** (`shared/src/stickerLinks.ts`, nuevo):
- `stickerLinkSourceOf(url)`: red, id, `t=` (`?t=750`, `&t=1m2s`, `#t=`),
  Shorts, `youtu.be`, `m.`, X. Tests: cada red, enlace raro, otra red, no-URL.
- `linkFetchPlanOf({ durationMs, isLive, startHintMs })`: entero, sección de
  60 s o rechazo. Tests: 10 min justos, 10 min + 1 s, 3 h, en vivo, `t=` más
  allá del final.
- `nudgeTrim(trim, edge, ±100, videoMs)`: respeta 0,5–6 s y los bordes.
- `zoomWindowOf(trim, videoMs)`: los ~20 s de la tira ampliada, sin salirse.
- `formatClipTenths(ms)` → «0:12,4».
- `squareCropOf(cropX, width, height)`: rectángulo par para H.264.
- `stickerLinkRefusalText(code)`: el mensaje en línea de `sl-04`, en español neutro.
- Los motores de tramo de la APK (`videoStickerTrim.ts`) y de la web
  (`videoSticker.ts`) están duplicados. Solo lo nuevo va a shared; unir lo
  viejo es otra tarea.

**Server:**
- `stickerLinkFetch.ts`: argumentos de yt-dlp (sondeo, vista previa, sección) y
  `classifyYtDlpError(stderr)` → `private | login | live | geo | unsupported | too-long | no-video | blocked`.
  Tests con stderr reales guardados.
- `stickerLinkJobs.ts`: un trabajo por persona, caché por id, vencimiento,
  tope de disco y cola.
- `stickerLinkRoutes.ts`: 202, estado, vista previa firmada con `Range`
  (200/206, firma vencida 410), clip, 400 de tramo, 429, 503. supertest con
  yt-dlp falso.
- `linkClipArgs` con `crop`: ffmpeg real, como `soundSticker.test.ts`.
- Un test real con red solo a mano (no en CI).

**APK:**
- `stickers/stickerLinkFlow.ts`: estados `idle → probing → fetching(%) → ready | failed`.
- Pantallas: «Hacer sticker» en la tira del enlace pegado y en el reproductor
  (`sl-02`), hoja «Preparando» con el error en línea (`sl-04`), recorte
  (`sl-07`) y `CreateVideoSticker` con un clip ya cortado: sin tira.
- Maestro: pegar el enlace, recortar, guardar. En el espacio Test, con
  limpieza.

**Web:** el mismo flujo con la composición de `sl-04` y `sl-07` en los
diálogos de siempre: tests de la hoja, del ±0,1 s y de la vista previa firmada.

### 3.6 APK nuevo u OTA

**OTA alcanza**, según lo instalado: expo-video 57.0.3 (fuente remota con
cabeceras, `generateThumbnailsAsync`), expo-clipboard, expo-file-system y el
PanResponder de la tira. No hace falta un módulo nativo: las miniaturas las arma
el server, así no depende de que expo-video lea cuadros de un archivo remoto. Si
la fase 2 agrega «Compartir» desde la app de YouTube, también entra por OTA: el
filtro `SEND` ya está en el APK (§186). Antes de publicar se verifica que el
runtime no cambió (`scripts/ota-publish.mts` lo rechaza solo).

El server y la web salen por el deploy de siempre, después de instalar yt-dlp
en la mini.

## 4. Implementado (06/12)

Commits locales en `feat/ctl-pis-lilachat`: shared + server, APK, web. Detalle en
`specs/as-is/chat-stickers-emojis-guinos.md` (Server, Shared, APK, Web).

- **Decisiones al implementar:**
  - X no entra a `videoEmbed.ts`: no tiene reproductor embebido. Se reconoce solo en
    `stickerLinks.ts` (la tira del enlace pegado ofrece «Hacer sticker»).
  - En la mini no hay formato 18: la vista previa une video 360p y audio en MP4
    (`bv*[height<=360][vcodec^=avc1]+ba[ext=m4a]/…`, `--merge-output-format mp4`).
  - yt-dlp corre con `--use-extractors` de las cinco redes, además de la lista cerrada:
    un enlace que se cuele nunca cae al extractor genérico.
  - La tira de cuadros: un JPEG por segundo de la vista previa (`frames/<n>.jpg`), no
    una sola imagen: Android no dibuja bien una imagen de miles de px de ancho.
  - El clip se pide con `POST …/clip` y se baja por GET firmado (`FileSystem.downloadAsync`
    solo hace GET).
  - El segmentado «Cuadrado / Completo» es el tonal de la casa (`Segmentado`, §48), no
    el sólido de Stitch.
  - La web no sigue el socket en este diálogo: GET cada 1,5 s mientras corre. Cerrar la
    ventana cancela el trabajo; en el APK, atrás solo esconde la hoja.
- **Probado de verdad (MacBook, 06/12):** `preparePreview` con yt-dlp 2026.11.23 sobre
  `https://youtu.be/q69xmwAffro`: 23 s, 640×360 con sonido, 0,9 MB, 23 cuadros, 6,7 s de
  punta a punta; el clip cuadrado salió bien. TikTok, Instagram, Facebook y X: sin probar.
- **Sin E2E en el emulador:** el server local usa la base de producción (`lilachat_db` por
  el túnel de bóveda, ARCHITECTURE §45.11), así que solo se probaron las capas puras,
  las rutas con supertest (yt-dlp falso, ffmpeg real) y la web con Testing Library.
- **La mini necesita:** yt-dlp (está en `/opt/homebrew/bin`, 2026.10.26, conviene
  actualizarlo) y `deno` para el desafío de YouTube; `YTDLP_BIN` es opcional (el PATH del
  plist ya trae `/opt/homebrew/bin`). Sin yt-dlp la ruta responde 503 y lo registra.
- **APK:** solo OTA (sin módulo nativo).

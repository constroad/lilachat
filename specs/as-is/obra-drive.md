# As-is · Drive del servicio

> Fecha de corte: **30/12/2026** (PWA sin conexión, §2-quater; el resto, 20/11). Fuentes: código de `main`, `git log` desde el 29/10,
> `specs/ARCHITECTURE.spec.md` (§169, §171, §175 y «Drive del servicio», 06/11 y 13/11) y
> `design/stitch/INVENTARIO.md`.

- **Sin señal (26/11):** toda subida al Drive pasa por la cola de campo y sale sola al volver la red; ver `plataforma-sin-senal.md`.
- **Miniaturas (30/12, José: «en el tab drive no se están mostrando los thumbnails en la obra de Pachacamac»):** ver §2-ter.
- **PWA sin conexión (30/12, José: «haz que el Drive abra sin internet en la PWA»):** ver §2-quater.

## 1. Qué es

La pestaña «Drive» de cada servicio del canal del cliente. Muestra y sube los archivos
que Portal guarda en el Drive de ese servicio: fotos, videos y documentos.

- José 06/11: «los videos no van en informes nunca». Fotos y videos sueltos entran por
  el Drive, en la raíz del servicio, sin informe.
- José 07/11: el Drive es de **todos los miembros del canal** (`canSeeDrive`). La marca
  vieja `files` se sigue leyendo; ya no hay marca «Drive» en los accesos.
- Los datos viven en Portal. Lilachat lista, sube y abre en su visor.

## 2. Qué hace hoy

- **Un solo botón «Subir»** (José 13/11: «nunca vi un diseño que tenga varios botones en un drive»).
- **20/11 (José: «no está como lo diseñaste», diseño cc-05):** sin la cabecera «DRIVE DEL SERVICIO · N
  archivos»; el buscador va justo bajo la franja de pegar, y el selector Lista / Cuadrícula a la derecha de
  los chips. **Mosaico por defecto** (web: `localStorage` solo guarda «lista» si se eligió; APK: arranca en
  cuadrícula). **Carpetas siempre en tarjetas** (ícono, nombre y «41 archivos», `driveFilesLabel`): 2 por
  fila en el teléfono, 3 en tablet, 4 en computadora; en lista y en cuadrícula. **Mosaico** por día de Lima
  («HOY · 19 NOV», sin el título «Recientes»): cada mosaico lleva la etiqueta del tipo arriba a la izquierda
  (`driveTypeTag`: JPG, MP4, PDF, XLSX, DOCX), la miniatura o el ícono del archivo, el nombre, «hoy 08:30 ·
  2.1 MB» (`driveTileLine`) y «⋮» (APK: «⋮» o toque largo; en el teléfono abre la hoja inferior). 2, 3 o 5
  por fila. La lista conserva «Recientes» y la línea «carpeta · peso · día» (`driveFileLine`).
- **19/11 (diseño cc-05):** «Pegar», la cámara y «Subir» van a la derecha de la barra del servicio
  (web). **Pegar:** Ctrl+V en cualquier parte del Drive sube la imagen o el archivo copiado; el botón
  «Pegar» lee el portapapeles (solo imágenes); la franja «Pega aquí una imagen o un archivo (Ctrl+V) o
  arrástralo» se ve en computadora (`web/src/spaces/clients/useDrivePaste.ts`). Lo pegado sin nombre se
  llama `pegado-AAAAMMDD-HHMMSS.png` (`shared/src/driveFileActions.ts` › `pastedDriveName`).
- **Menú «⋮» de cada archivo** (`driveFileActions`, web `DriveFileMenu.tsx`), en el orden de cc-05 móvil:
  Abrir vista previa, Copiar enlace, Copiar archivo (solo imágenes: el portapapeles del navegador lleva PNG;
  la web la redibuja a PNG), Compartir (donde hay hoja de compartir: `navigator.share` en la web, `Share` en
  el APK), «Marcar como antes / después» con «Vincula esta foto al reporte fotográfico» (solo foto con id;
  abre el visor con su barra) y Descargar. «Mover a carpeta» del diseño no está aquí; desde el chat sí (§2-bis).
- **Celular = hoja inferior** (José 19/11, cc-05 móvil): bajo 768 px (`useCompactShell`) el «⋮» abre una hoja
  desde abajo con miniatura, nombre, «Hoy 09:40 · carpeta · 1.8 MB» (`driveSheetLine`) y ✕; en la
  computadora sigue el menú flotante. Es el mismo componente en el Drive del servicio y en «Medios».
- **«Enlace copiado»** (José 19/11): aviso flotante abajo con check al copiar enlace o archivo
  (`web/src/ui/FloatingNotice.tsx`, `driveNoticeDone`); en el APK, el toast de Android.
- «Subir» ofrece «Tomar foto», «Grabar video», «Desde la galería» y «Documento»
  (`DRIVE_UPLOAD_OPTIONS`, `shared/src/driveView.ts`). Sin cámara en vivo: galería y documento.
- Botón de cámara junto a «Subir»: abre la cámara con FOTO / VIDEO, sello y GPS
  (stitch-design §5-ter: la evidencia abre la cámara al primer toque).
- Chips Todo · Fotos · Videos · Documentos (`filesOfKind`).
- Cuadrícula con miniaturas por día de Lima («Hoy · 13 nov», `driveDayGroups`) y
  carpetas en tarjetas. Columnas por ancho: 2, 3 o 5 (carpetas: 2, 3 o 4).
- Documentos: PDF, Word, Excel y PowerPoint. El tipo sale de la extensión
  (`documentTypeOf`): Android a veces manda `application/octet-stream`. Etiqueta PDF /
  XLSX encima de la miniatura.
- Visor: fotos y videos en el visor del chat; PDF en su visor con «Descargar». Un tipo
  desconocido abre una pestaña nueva (web).
- **Antes / después** (08/11): desde el visor se marca una foto como antes o después
  (`PhotoPhaseBar`, kind `photo_phase` → `marcar_foto_antes_despues`).
- Enlace al Drive del cliente (carpeta de Portal) en la lista de «Servicios».
- Importar calles del mapa: el KMZ o KML sale del Drive (ver `obra-mapa.md`).

### Subida

- Foto sin sello (galería): se achica al estándar de Portal y sube directo al boleto de
  Portal (`service-drive-upload`).
- Foto o video de la cámara de Lilachat: va a `POST /api/stamped-forward`. El server
  quema el sello, comprime una vez y reenvía al boleto (`server/src/stampedForward.ts`).
- Video: tal cual, tope 60 s y 50 MB. Documentos: tope 50 MB.
- Solo sube lo que el boleto anuncia en `upload.mimeTypes`. Si no: «Ese tipo de archivo
  no se puede subir al Drive.».

### Web/PWA

- `web/src/spaces/clients/ServiceDriveWeb.tsx`, `DriveParts.tsx` (menú «Subir», «Suelta
  aquí…» para arrastrar), `PortalFileViewer.tsx`, `useDriveUpload.ts`, `PhotoPhaseBar.tsx`.
- La vista elegida se recuerda en `localStorage` (`lilachat.drive.vista`); sin dato, mosaico.
- La cámara web (`WebCamera`) aparece en cualquier equipo con cámara.

### APK

- `app/src/spaces/clients/ServiceDrive.tsx`, `DriveGrid.tsx`, `DriveHeader.tsx`,
  `DriveUploadSheet.tsx` (hoja inferior), `FileThumb.tsx`, `useDriveUpload.ts`,
  `useFileViewer.tsx`, `PhotoPhaseBar.tsx`.
- La subida va por `subirPorXhr`: `fetch` no envía un archivo por su `uri`.
- **Pegar del portapapeles** (19/11): botón junto a la cámara; lee la imagen copiada (`expo-clipboard`,
  ya en el APK), la guarda como PNG y sube como foto de galería (`drivePaste.ts`, `useDriveUpload.pasteImage`).
  Sin imagen copiada: «No hay una imagen copiada para pegar.».
- **Hoja de cada archivo** (19/11, `DriveFileSheet.tsx`, diseño cc-05 móvil): «⋮» en la fila o toque largo en
  la fila o el mosaico. Cabecera con miniatura, nombre, «fecha · carpeta · tamaño» y ✕. Abrir vista previa,
  Copiar enlace, Copiar archivo (foto: se baja a la caché y va al portapapeles como imagen), Compartir (hoja de
  Android con el enlace), «Marcar como antes / después» y Descargar (25/12: a Descargas con su nombre, `downloadToPhone`; web: `downloadFile`). El aviso de copiado es el
  toast de Android. La misma hoja sirve a «Medios» (`app/src/media/MediaScreen.tsx`).
- La vista elegida se recuerda mientras la app está abierta; arranca en mosaico. El selector va junto a
  los chips; «Pegar», cámara y «Subir» quedan en su fila a la derecha (`DriveHeader`).

### Server

- `GET /api/workspaces/:id/clients/:clientId/services/:serviceId/files` → evento
  `client.files.requested` (`server/src/bots/clientFiles.ts`).
- `POST …/reports/forms` con kind `drive_upload` → herramienta `subir_al_drive`
  (devuelve el boleto) y kind `photo_phase` → `marcar_foto_antes_despues`
  (`bots/photoPhaseForm.ts`).
- `POST /api/stamped-forward` (sello y reenvío).
- `GET /media/drive-preview/<clave>?u=&v=`: página 1 de un PDF del Drive sin miniatura (§2-ter, `drivePreview.ts`).
- CSP: `connect-src` incluye `https://constroad.com` (sin eso el navegador corta la subida).

### Shared

`driveUpload.ts` (`isPortalUploadTicket`, `driveFileRefusal`, `formRunAnswer`),
`driveView.ts`, `serviceFiles.ts`, `photoPhase.ts`, `fileViewer.ts`, `workFiles.ts`.

### Dependencias

Portal guarda los archivos y emite el boleto (documentos desde 7822bc25). Agentes
filtraba los tipos del boleto y no dejaba pasar PDF; lo corrigió en a636426 (13/11).

## 2-bis. Guardar en el Drive desde el chat (José 22/12)

Prototipo aprobado «Obrix guardar en el Drive» (https://claude.ai/artifact/EBFujeAttQ36RbwV1kWyNA). En el canal del cliente,
una foto, un video o un documento ya enviado se guarda en el Drive de uno de los servicios del cliente, en una carpeta y con
el nombre que elige la persona; luego se puede mover a otro servicio o carpeta. Es el «Mover a» de IA Links.

- **Carpetas por RUTA**, no por id (`["Fotos de obra", "22 dic"]`): Portal busca o crea cada nivel, así sirve sin señal y
  una carpeta nueva no existe en Portal hasta que algo se guarda en ella.
- **Server a server** (`server/src/bots/driveSaves.ts`, `POST /api/workspaces/:id/clients/:clientId/drive-saves`
  `{seqs, serviceId, folder, names, key?}`): el teléfono solo manda el pedido; el server lee el archivo de NUESTRO disco
  (`readMediaBytes`), pide el boleto a `subir_al_drive` con `carpeta` («A/B», solo si no es la raíz) y lo sube con el nombre
  elegido y su extensión (`driveFileNameOf`). Responde 202 con la copia «saving» y sube después, uno a uno.
- **El mensaje guarda dónde quedó**: `message.driveCopy {serviceId, folder, name, status, by, at, mediaId?, message?}`
  (`queued` solo en el teléfono, `saving`, `done`, `failed`). Cada cambio va a todos los miembros como `msg.driveCopy`
  `{chatId, seq, driveCopy}`. Un `saving` de más de 15 min se lee como fallido (`isStaleSaving`: el server se reinició).
- **Mover** = si ya está `done` con `mediaId`, no se sube otra vez: `mover_archivo_de_servicio`
  `{servicioId (el de origen), archivoId, servicioDestinoId, carpeta?, nombre}` en la misma petición (200); si Portal lo
  rechaza, 409 con su motivo y el archivo queda donde estaba. Pedirlo igual a como ya está no hace nada.
- **Permiso**: el Drive del servicio destino (y del de origen al mover), `findAskedService(..., 'drive')`; solo mensajes de
  ESE canal, que sean foto, video o documento (`isDriveSavable`: no stickers, notas de voz ni borrados).
- `GET …/services/:serviceId/files` deja pasar `folders` (todas las carpetas como «A / B», vacías incluidas) cuando Portal
  las manda (`serviceFilesOf`).
- **Shared** `shared/src/driveSave.ts`: validación del pedido, nombres (`driveSaveNames`: «Riego (1)», «Riego (2)»),
  nombre original estilo cámara en hora de Lima (`originalDriveName`), carpetas hijas con las vacías y las creadas aquí
  (`driveChildFolders`), etiqueta de la burbuja (`driveCopyChip`), destino por defecto (`driveSaveTargetOf`).
- **APK** (`app/src/chat/driveSave/`): en el canal del cliente, toque largo en la foto (o varias) → ícono de carpeta con
  flecha en la barra de selección (`drive` en `barraDeSeleccion.ts`, junto a responder; solo si todas son guardables y quien
  mira ve el Drive) → hoja `DriveSaveSheet` (servicios en tarjetas, migas «Drive › …», carpetas con su conteo y
  «Nueva carpeta aquí», nombre con su extensión o «un nombre para todos» con «Riego (1)…», nota de GPS y botón
  «Guardar en «22 dic»»). Abre en el último servicio y carpeta usados (`obrix:drive-save:<cliente>` en AsyncStorage) o en el
  servicio en curso. El pedido va por la cola de campo (`drive_save`): con señal sale al toque, sin señal la burbuja dice
  «En cola · …» y sale sola; un rechazo devuelve el archivo a donde estaba con un aviso. La etiqueta bajo la foto o el
  álbum (`DriveChip.tsx`) dice «carpeta › subcarpeta · Servicio» (la carpeta primero: el nombre largo del servicio la
  tapaba) con ruedita, reloj, check o «No se guardó · Toca para reintentar», y el lector de pantalla oye el estado («En el
  Drive, guardado: …»); con etiqueta, la hora va en su propio renglón. Tocarla abre «Cambiar en el Drive» con «Está en …» y
  «Ya está aquí». Un álbum se elige entero con un toque largo (`withAlbumMates` en `shared/src/albums.ts`). El nombre se
  selecciona al tocarlo, así lo escrito lo reemplaza. Lo que esperaba en cola pasa a «guardando» al salir, y la respuesta del
  pedido solo pinta lo ya guardado: un «guardando» suyo llegaba después del «listo» del socket y dejaba la ruedita.
- **Web** (`web/src/chat/driveSave/`): lo mismo desde el menú del mensaje («Guardar en el Drive») o la barra de selección;
  la hoja es la de IA Links (`LinkSheet`: abajo en el celular, al centro en la computadora). Sin señal el pedido espera en
  `localStorage` (`obrix.driveSave.queue`) y sale al reconectar el socket o al volver la red del navegador; el menú de un álbum guarda todas sus fotos (`withAlbumMates`); `msg.driveCopy` se guarda en la base local (`applyDriveCopy`).
- **E2E local** (`scripts/e2eDrive.ts`, `E2E_DRIVE=1 npx tsx scripts/e2e-dali.ts`): cliente «CONSORCIO QA-DRIVE» con tres
  servicios, cuatro fotos en su canal y un Portal falso que guarda carpetas y mueve; `E2E_DRIVE_OLD_PORTAL=1` lo hace
  rechazar `carpeta` y mover, como el Portal de hoy. Lo que queda en cada Drive va a `<out>/drive.json`. En el APK lo
  recorre `app/.maestro/drive-save.yaml` (guardar en carpeta nueva con otro nombre, mover a otro servicio desde la etiqueta,
  álbum de tres con un nombre); verde el 22/12 en el emulador.
- **Portal** (en producción desde e8fd23b8a, 22/12): `carpeta` en `subir_al_drive` («A/B», busca o crea, sin
  mayúsculas ni tildes), la herramienta `mover_archivo_de_servicio` (sin `carpeta` deja la que tenía, por eso mover a la raíz
  manda `carpeta: ''`; responde `{archivoId, servicioId, carpeta, nombre}`), e `id` y `folders` («A / B», vacías incluidas)
  en `archivos_de_servicio`. Portal solo pide que el destino sea de la empresa: que sea del cliente lo cuida Obrix. agentes
  (22/12) deja pasar `folders` y trata `mover_archivo_de_servicio` como escritura del servicio; José aprobó las dos el 23/12.
- **E2E contra Portal real** (23/12, web en vivo 08d932c2, espacio Test, «Constructora Los Andes SAC» de TEST COMPANY): una
  foto guardada en una carpeta nueva de «Recapeo Av. Colonial» con otro nombre (la carpeta nació en Portal), y movida desde la
  etiqueta a la raíz de «test chosica 2» con otro nombre: en Portal quedó un solo archivo, en la raíz, y la pestaña Drive del
  servicio lo mostró. Limpio: archivo y carpeta borrados en Portal, el mensaje «Eliminar para todos». Con una foto con GPS de Lima
  en su EXIF, guardada en «test chosica 2»: el archivo de Portal es igual byte por byte (mismo SHA-256), GPS incluido. La
  ubicación va en el EXIF de la foto, no en los metadatos de Portal. Limpio igual.

## 2-ter. Miniaturas del Drive (José 30/12)

**Causa (con evidencia en el código de Portal):** cuando Portal no tiene miniatura de un archivo guarda el propio
archivo como `thumbnailUrl` (`Portal/src/server/media/registerLilaMedia.ts`: `persistedThumbnailUrl =
normalizedThumbnailUrl || url`; los PDF de informe nacen así, `saveReportPdf.ts` con `thumbnailStatus: pending`). Obrix
pintaba `thumb_url` sin mirar qué era: el PDF (o el MP4 de un video) entraba en un `<img>` / `expo-image`. En la PWA salía
un cuadro negro con el ícono de imagen rota; en el APK, el cuadro negro. Tampoco había respaldo si una miniatura de lila
no respondía (`.thumbs/…` de un PDF da 404: lila solo cae al original en fotos).

- **Qué se intenta** (`shared/src/driveThumb.ts`, `thumbCandidates`): solo imágenes. Se descarta un `thumbUrl` igual al
  archivo (salvo fotos) o que termina en `.pdf`, `.mp4`, `.docx`… Una foto prueba su miniatura y luego la foto. Sin nada
  que probar, o si todo falla (`nextThumbIndex`), el mosaico muestra el ícono del tipo (PDF rojo, hoja verde, foto, play).
  Nunca un cuadro negro ni el ícono roto.
- **Componentes:** `useThumbCandidate` (web `web/src/spaces/clients/useThumbCandidate.ts`, APK
  `app/src/spaces/clients/useThumbCandidate.ts`) en el mosaico (`DriveParts.tsx` / `DriveGrid.tsx`) y en `FileThumb`
  (lista, hoja del «⋮», galerías de bots, avance del mapa). `onError` pasa al siguiente.
- **Primera página del PDF** (`server/src/drivePreview.ts`): la lista del Drive (`clientServiceFiles`) le da a un PDF sin
  miniatura real el enlace `<CHAT_PUBLIC_URL>/media/drive-preview/<clave>?u=<PDF>&v=<modifiedAt>`. La clave es un HMAC
  del enlace y su versión (derivado de `JWT_SECRET`): el server solo dibuja lo que él firmó, solo de
  `https://lila.constroad.com/files/companies/` (fuera de producción también `qa-portal.constroad.com`, el Portal del
  arnés), sin seguir redirecciones, hasta 40 MB y que empiece con `%PDF-`. La primera vista baja el PDF, dibuja la
  página 1 con pdf.js (`pdfPreviewJpeg`, 480 px, como la tarjeta de PDF del chat), la guarda en
  `<CHAT_STORAGE_ROOT>/drive-previews/<clave>.jpg` y la sirve con un año de caché. Dos a la vez como mucho; el mismo
  pedido dos veces comparte el trabajo; un PDF que no se dibuja (contraseña, dañado) responde 404 sin caché y no se
  vuelve a bajar en una hora. Sin disco: 503 con `Retry-After`. Un PDF guardado de nuevo trae otro `modifiedAt`, otra
  clave y otra imagen.
- **Caché y sin señal:** APK, `expo-image` con `cachePolicy="disk"` y la lista del Drive guardada en el teléfono
  (`KEPT_KINDS`): lo visto una vez se ve sin señal. PWA: el service worker guarda `/media/drive-preview/*` en su propia
  caché (`obrix-drive-previews`, 400 como mucho, sobrevive a cada versión) y, desde el 30/12, las fotos de lila en
  `obrix-drive-pictures` (§2-quater).
- **Pruebas:** `shared/src/driveThumb.test.ts`, `server/src/drivePreview.test.ts`, `server/src/pdfThumbnail.test.ts`
  (`pdfPreviewJpeg`), `server/src/bots/clientFiles.test.ts`, `web/src/spaces/clients/ServiceDriveWeb.test.tsx` (PDF sin
  `<img>`, miniatura rota → foto → ícono), `web/src/pwa/swRoutes.test.ts`. Arnés: con `E2E_DRIVE=1` el servicio
  «Imprimación Av. Los Pinos» trae «Formato Control QA.pdf» (su `thumb_url` es el PDF; el stub sirve un PDF real en
  `/f/f-pdf-qa`), «riego-qa.mp4» (su `thumb_url` es un MP4) y «foto-sin-miniatura.jpg» (miniatura que no responde).
  Maestro: `app/.maestro/drive-thumbs.yaml`.

## 2-quater. La PWA sin conexión (José 30/12)

**Antes:** la web no guardaba nada de un servicio (`useServiceAsk`, «never stored», regla del 30/10 de §169 de
`ARCHITECTURE.spec.md`: las URL de lila no vencen, por eso solo se muestran dentro del canal privado). Sin conexión la
pestaña Drive no abría, aunque las vistas previas estuvieran en el service worker. El APK ya guardaba la lista desde el 26/11.

- **Qué se guarda y dónde:** lo mismo que el APK, con el mismo motor (`shared/savedServiceAnswer.ts`): `detail` (de él
  cuelgan las pestañas: sin él no había pestaña Drive que abrir) y `files`; nunca `account` ni `billing`
  (`web/src/spaces/clients/keptServiceAnswers.ts`, `KEPT_SERVICE_KINDS`). Va en la base local de la persona
  (`lilachat-<userId>`, tabla `meta`, clave `service-answer:<espacio>:service-<tipo>:<cliente>:<servicio>`), como los
  clientes del espacio (`useSpaceClients`). Otra persona en el mismo navegador no la lee; cerrar sesión borra la base
  entera. Sin perfil no se guarda nada. Más de 1,5 M caracteres no se escribe.
- **Al abrir** (`useServiceAsk`): la copia se pinta al instante y la respuesta fresca la reemplaza sin aviso. Sin
  conexión (o la PWA en frío sin token) queda la copia con la línea chica «Sin conexión · datos guardados el …»
  (`drive-sin-conexion` en el Drive, `detalle-sin-conexion` en Pedidos e Informes); al volver la red del navegador
  (`online`) se pide sola otra vez. Una negativa del server (sin acceso, no existe) gana y borra la copia.
- **Fotos de lila en el service worker** (`web/public/sw.js`, `keptLilaPicture`): solo `<img>` de
  `https://lila.constroad.com/files/companies/`. El worker las pide de nuevo con CORS y sin credenciales (lila deja
  pasar todo origen `*.constroad.com`): una respuesta opaca no se puede medir y el navegador la cuenta como megas.
  Miniaturas (`/.thumbs/`): primero la guardada. Fotos: primero la red, la guardada sin señal. Se guarda solo lo que
  llegó entero con su `Content-Length`, hasta 1 MB, y nunca un original protegido (`private, no-store`). 300 como
  mucho; se van las más viejas. Lo que CORS rechaza va como el pedido propio del navegador, como antes, y no se guarda.
- **Sin conexión:** «Subir» (y soltar, pegar o la cámara) dice «Sin conexión. Para subir al Drive hace falta
  conexión.» antes de abrir nada: la web no tiene cola de campo. Abrir un archivo: una foto vista antes abre en el
  visor (`opensOffline` la prueba con una `Image`, 3 s); un PDF, un video o una foto nunca vista dicen «Sin conexión.
  Este archivo se abre cuando vuelva la conexión.». Lo que nunca se vio muestra el ícono del tipo (§2-ter).
- **Cerrar sesión** borra también `obrix-drive-previews` y `obrix-drive-pictures` (`web/src/pwa/driveCaches.ts`, en
  `useSesion.olvidarAqui`).
- **Pruebas:** `keptServiceAnswers.test.ts`, `useServiceAsk.test.tsx`, `ServiceDriveWeb.offline.test.tsx`,
  `pwa/swRoutes.test.ts` («lila pictures of the Drive»), `pwa/driveCaches.test.ts`, `shared/savedServiceAnswer.test.ts`.
- **E2E 30/12** (arnés `E2E_DRIVE=1`, build de producción servido por el server con el service worker, Chrome headless
  con Playwright, teléfono 390 px y computadora 1366 px, claro y oscuro): con conexión se abre el Drive de «Imprimación
  Av. Los Pinos» y una foto en el visor; `setOffline`, recarga en frío y se vuelve a abrir la pestaña: lista, carpetas,
  chips con conteo, la miniatura vista y la nota «Sin conexión»; «Subir» avisa; la foto vista abre en el visor; el PDF
  avisa; una carpeta nunca abierta muestra el ícono. Lila la contestó Playwright (`route`) con CORS; la primera página
  del PDF no se probó en la web porque en el arnés su enlace apunta a `10.0.2.2` (el del emulador).

## 3. Diferencias APK vs web

| Tema | Web/PWA | APK |
| --- | --- | --- |
| «Subir» | Menú | Hoja inferior |
| Arrastrar y soltar | Sí | No |
| Recordar vista | `localStorage` | Solo mientras la app vive |
| Envío | `fetch` | `subirPorXhr` |
| Subir sin conexión | Avisa que hace falta conexión | Cola de campo, sube solo |
| Lista sin conexión | Base local de la persona (30/12) | Disco del teléfono (26/11) |

## 4. Historia reciente

- **29/10** Drive del servicio a pedido (`client.files.requested`, f-06).
- **30/10** Una sola pestaña de archivos, con miniatura y visor.
- **06/11** Subir fotos y videos. El Drive vive en el servicio; se borró la pestaña
  «Archivos» del canal (los archivos del canal se ven en Media).
- **07/11** El Drive es de todos los miembros del canal.
- **08/11** Marcar una foto como antes o después desde el visor.
- **12/11** La cámara con sello también para lo que va al Drive (APK y web del celular).
- **13/11** Documentos; un solo «Subir»; lista y cuadrícula; filtro por tipo; cámara a
  un toque; sello visible en «Enviar» y en el visor.
- **20/11** Pestaña como cc-05: mosaico por defecto con etiqueta de tipo y «hoy 08:30 · 2.1 MB»,
- **20/11** Chips con su conteo («Todo 18», `driveKindCounts`), «Carpetas · N» (`driveFoldersLabel`), chevron en cada carpeta y «N archivos» en cada día (web y APK).
  carpetas en tarjetas con «N archivos», sin la cabecera «Drive del servicio».
- **20/11** Navegación real por niveles (José: «no respeta la carpeta como Portal»): entrar a una carpeta
  con sub-carpetas mostraba TODOS sus archivos aplanados, en vez de solo sus propias sub-carpetas. Arreglado
  en `shared/src/serviceFiles.ts` — `driveFolders`/`filesInFolder` ahora toman la ruta completa
  (`readonly string[]`, como hace Portal con `parentId`/`folderId`), no solo el primer segmento. Breadcrumb
  de varios niveles («‹ Drive › Fotos de obra › Día 1», cada nivel menos el último es un enlace) en
  `ServiceDriveWeb.tsx` y `ServiceDrive.tsx`; BACK del APK sube un nivel a la vez antes de salir del servicio.

- **30/12** Miniaturas (José, Aucallama y Pachacamac): PDF con la página 1 dibujada por el server, ícono del tipo si
  no hay imagen o falla, nunca el cuadro negro (§2-ter).
- **30/12** La PWA abre el Drive sin conexión: lista y detalle guardados por persona, fotos de lila en el service
  worker, avisos de que subir o abrir lo no visto necesita conexión (§2-quater).

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| drv-01 lista | Implementado APK y web | `DriveHeader.tsx`, `DriveParts.tsx` |
| drv-02 cuadrícula | Implementado APK y web | `DriveGrid.tsx`, `driveDayGroups` |
| drv-03 subir | Implementado; la barra de progreso por archivo es una línea de estado | `DriveUploadSheet.tsx`, `DriveParts.tsx` |
| f-06 servicio con Drive | Implementado (el inventario dice «falta», está desactualizado) | 5 referencias en código |

Lo que Stitch inventó y no va: descripción de cada carpeta, peso en la tarjeta y
candado del PDF. Portal no manda esos datos.

## 6. Pendientes y deuda conocida

- **PWA sin conexión:** resuelto el 30/12 (§2-quater). Queda: la web no precarga los servicios abiertos como el APK
  (solo abre sin conexión lo que se abrió antes en ese navegador), no sube sin conexión (no hay cola de campo) y un PDF
  no abre sin conexión. La primera página del PDF solo pasa por el service worker si `CHAT_PUBLIC_URL` es el mismo
  origen que la PWA (no verificado en producción).
- **Video sin miniatura:** muestra el ícono de play; Obrix no saca un cuadro del video de Portal (lila lo hace si tiene
  ffmpeg y Portal guarda su `thumbnailUrl`).

- **Video grande en campo:** puede tardar minutos y no sigue en segundo plano. Si la app
  se cierra, la subida falla y se reintenta a mano (según spec, 06/11).
- **Miembro sin cuenta de Portal:** pedido a Agentes y Portal que respondan
  `client.files.requested` (07/11). No verificado si se cerró.
- Las pruebas no ven el `fetch` de Expo: una subida rota en el APK solo la detecta el
  E2E en el emulador (según spec).
- Sin conteo en la pestaña: Portal no lo manda.

## 7. Pruebas

- **Shared:** `driveUpload.test.ts`, `driveView.test.ts`, `driveThumb.test.ts`, `serviceFiles.test.ts`,
  `photoPhase.test.ts`, `fileViewer.test.ts`, `workFiles.test.ts`.
- **Server:** `bots/clientFiles.test.ts`, `drivePreview.test.ts`.
- **Web:** `ServiceDriveWeb.test.tsx`, `ServiceDriveWeb.offline.test.tsx`, `keptServiceAnswers.test.ts`,
  `useServiceAsk.test.tsx`, `PortalFileViewer.test.tsx`, `pwa/swRoutes.test.ts`, `pwa/driveCaches.test.ts`.
- **APK:** sin tests de render del Drive.
- **Maestro:** `chat-file.yaml` y `chat-pdf.yaml` prueban archivos del chat, no el Drive
  (no verificado su contenido en detalle). No hay flujo del Drive.
- **E2E documentado:** APK y web con dos PDF de QA en «QA-PISTA-APK — borrar» (13/11).

- **20/11** · cc-05 contra Stitch: Drive a todo el ancho del panel, nombre de archivo de 14 px, carpetas en
  carrusel en el teléfono y 4 por fila desde tablet, sin chevron y con radio de 12 px.

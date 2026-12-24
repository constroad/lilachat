# As-is · Informes de campo desde Lilachat

> Fecha de corte: **17/11/2026**. Fuentes: código de `main`, `git log` desde el 05/11,
> `specs/INFORMES-DESDE-LILACHAT.spec.md` (2 047 líneas), `specs/AS-IS-0.1.170.spec.md`
> y `design/stitch/INVENTARIO.md`. El Área adicional (IAA) y la visita técnica van en
> `obra-visita-e-iaa.md`.


- **Sin señal (26/11):** REG-OBS, LEV-OBS y las áreas medidas del IAA se guardan en el teléfono y salen por la cola de campo; el informe guardado se ve sin red. Ver `plataforma-sin-senal.md`.
## 1. Qué es

Decisión de José (05/11): «ya no se use public para generar informes sino que se haga
desde Lilachat». El ingeniero crea y llena los informes de campo desde el canal del
cliente: Servicios → el servicio → Informes → «Crear informe».

- **Lilachat captura; Portal guarda.** Lilachat no calcula, no pinta el PDF ni guarda
  el informe. Portal tiene las fórmulas, valida al publicar, arma el PDF y avisa.
- Un miembro **sin usuario de Portal** crea informes. La puerta es Lilachat:
  miembro del canal, servicio listado en el canal (`findAskedService`, `need: 'services'`).
- APK y web con **un solo motor** (`shared/src/fieldDocument.ts`, `reportSaves.ts`,
  `reportQueue.ts`, `reportScreen.ts`).

## 2. Qué hace hoy

### Tipos de informe

Fuente: `REPORT_TYPE_OPTIONS` en `shared/src/reportCreation.ts`.

| Código | Nombre | Se llena en Lilachat | Notas |
| --- | --- | --- | --- |
| CTL-IMP | Control de imprimación | Sí | Tramos con bandejas; «Agregar tramo» abre donde terminó el anterior. Basta una bandeja completa (19/11) |
| CTL-PIS | Control de pista | Sí | Unidades por despacho, 4 fotos con GPS por volquete, hasta 10 fotos adicionales |
| CON-CAP | Conformación de capa | Sí | GPS, calle y progresiva se llenan solos (`fieldAutofill.ts`) |
| FRE-PAV | Fresado de pavimento | Sí (desde 13/11) | Tramos con progresivas; fotos ANTES/DURANTE/DESPUES |
| RCP-CAM | Recepción de campo | Sí (desde 13/11) | Conformidad por calle con fotos |
| REG-OBS | Registro de observaciones | Sí (interruptor encendido desde 11/11) | Pantalla propia, 3 toques |
| LEV-OBS | Levantamiento de observaciones | Sí | Antes en el visor, después con cámara |
| IAA | Área adicional | Solo en el APK | Ver `obra-visita-e-iaa.md` |
| SOL-IMP | Solicitud de imprimación | Sí (desde 18/11; E2E web 18/11) | Zonas con largo, ancho y fotos; declaración y dos firmas. Web ancha: nace en el editor 2.0 |
| APR-ADI | Aprobación de adicional | Sí (desde 18/11; E2E web 18/11), solo con plata | Sustento, adicional y partidas; sin fotos. Web ancha: nace en el editor 2.0 |

**Hojas de bloques del editor 2.0** (16/11, `EDITOR_REPORT_TYPE_OPTIONS`): ACT-CNF,
REC-EXC, MET-RES, CAL-PROT, TOP-CMP, INF-ACT, PNL-FOT, CONT-SRV y DOS-OBR. Desde el
17/11 también VAL-SRV y LIQ-SRV, con montos (APR-ADI pasó a la lista pública el 18/11) (José: «sumarlos al
embed»; sin cobranza, Portal responde `no_billing`). Solo se crean en la web ancha y solo
quien ve montos (admin del espacio).

### Flujo de un informe (formulario por secciones)

1. «Crear informe» → elige el tipo → pregunta el **responsable** (menos REG-OBS/LEV-OBS).
2. **Hub** del informe (j-02): progreso «N de M secciones listas», una tarjeta por
   sección con su pastilla (Lista / A medias / Falta / Opcional).
3. **Tramos** (j-03) o **Unidades** (j-05/j-06, CTL-PIS).
4. Cada sección abre el formulario que manda Portal, con valores precargados. Abre
   sin señal. «Guardar» encola y cierra.
5. **Fotos** una por guardado, varias seguidas, con descripción y progresiva.
6. **Publicar** (j-04): lista lo que falta o «Todo listo» → nota → Portal genera el PDF
   y lo manda al canal.
7. **Ver PDF** de un borrador: vista previa dentro de la app (APK `ReportPreviewScreen`,
   15/11). Publicado: visor PDF de la app.
8. **Quitar una foto** ya enviada de un borrador (`remove_photo` → `quitar_foto_de_informe`).
9. **Terminar unidad** (CTL-PIS, todos los miembros, borrador o publicado; José 19/11 noche): revisión de las fotos y envío al grupo
   (`unit_album` → `enviar_fotos_de_unidad`). Detalle en spec INFORMES-DESDE-LILACHAT §24.
   Desde el 28/11 (Portal 8f5f021d) todas las fotos van en UNA llamada con `mensaje`: el campo «Mensaje para el grupo»
   de la revisión, precargado con `albumMessageOf` y editable (tope 200). Vacío no viaja y Portal usa su encabezado.
10. **Cola de descarga** (CTL-PIS, José 20/11, diseños pv2-01…pv2-04): la unidad que descarga en la tarjeta y la cola que
   ordena la persona («Siguiente ↑»; en la web también arrastrando). El orden lo guarda el server de Lilachat
   (`UnloadOrder`). «Terminar unidad» se bloquea si la anterior no tiene la foto de unidad vacía. La temperatura
   y el escantillón se escriben bajo la vista previa de su foto. En tablet/escritorio la cola va a la izquierda
   con ancho fijo de 320 px y la unidad ocupa el resto. Detalle en spec §25.
   **Unidad terminada (E2E 28/11):** la cierra Portal, no las fotos ni el `state` del ítem (`done` solo dice que
   están todos los datos y las 4 fotos). Terminada = línea «Terminó HH:MM» del `summary` (el `fieldWork.finishedAt`
   del despacho) o `albumEnviadoAt` (`isUnitFinished` en `reportUnits.ts`). Sale de «Descargando ahora» y de la cola
   abierta; la píldora dice «Terminó HH:MM» (`queueBadgeOf`). Con `albumEnviadoAt` la tarjeta dice
   «Enviadas al grupo el DD/MM a las HH:MM · N fotos» (`albumFotos` → `albumPhotoCount`) y «Reenviar fotos».
   Tras un envío bueno, `sendUnitAlbum` recarga el documento: la tarjeta cambia al instante, sin polling.
   **Editor 2.0 (web ancha):** 30/11: el botón flotante «Unidades» se retiró; la pestaña «Unidades» vive en el panel derecho del editor de Portal (f6b63f95d).

### Videos adicionales de la unidad (CTL-PIS, José 30/11)

José: «que también vayan los videos (opcional a selección del ingeniero)». Portal 44525ae4.

- **Dónde.** Bajo «Adicionales» de la tarjeta de la unidad, una tira «Videos adicionales · opcional (N)»
  (`UnitVideoStrip.tsx` en el APK, `UnitVideoStripWeb.tsx` en la web). Miniatura con insignia de play,
  «Quitar» por video (solo en borrador: Portal conserva los medios de un publicado) y tope de 5.
- **Documento.** Cada unidad trae la sección `videos` (`values.videos[]` con `medio: 'video'`). Su plantilla
  `{ id: 'videos', form: 'videos', tool: 'agregar_video_adicional', max: 5 }` no tiene esquema en `forms`:
  `fieldDocument.ts` la acepta por `TOOL_ONLY_FORMS` y no abre formulario. La lee `unitVideosOf`
  (`shared/src/unitVideos.ts`). No es foto: `sectionPhotos` no la ve, ni el PDF.
- **Subida, por la puerta de la casa.** Primero `subir_al_drive` (el ticket del Drive del servicio, hasta
  60 s), con el sello de la cámara que quema el server (`/api/stamped-forward`). Después
  `agregar_video_adicional { servicioId, informeId, tramoId, videoId, descripcion?, at? }` lo ata a la unidad
  (`kind: 'unit_video'` del server, `server/src/bots/unitVideoForm.ts`). `at` es la hora de la captura.
  - APK: «Grabar» abre la cámara propia (`captureUnitVideo` en `useDriveUpload.ts`, 60 s) y «Galería» el
    selector de videos. Va por la **cola de campo** (`unit_video`, `unitVideoJobs.ts`): sale sola con señal,
    el id del Drive queda en `done` y un reintento no vuelve a subir. «N videos en el teléfono» bajo la tira;
    un rechazo sale en la tira de la cola de campo del informe con «Reintentar» y «Descartar».
  - Web: «Agregar video» (`EvidenceInput` con 60 s): la cámara de Lilachat donde hay una, si no el selector de
    archivos `video/*`. Sube directo, sin cola, como el Drive de la web; «Subiendo video…» mientras tanto.
  - Un video de más de 60 s se rechaza en el teléfono. Un video repetido es éxito («Ese video ya estaba…»).
  - Un rechazo de Portal sobre `videoId` (5 videos, archivo fuera del Drive) se muestra tal cual. Cualquier
    otro fallo, como el 502 mientras José no apruebe la herramienta en Agentes, dice «No se pudo agregar el
    video; inténtalo de nuevo.» (`attachUnitVideo`, nunca lanza).
- **Quitar:** `quitar_foto_de_informe { fotoId: <videoId> }`, el mismo camino que una foto.
- **Al grupo (revisión de «Terminar unidad»).** Los videos salen junto a las fotos, con insignia de play, en
  su lugar entre las adicionales por fecha y hora (`unitAlbumOf`). Empiezan **desmarcados**
  (`freshAlbumMarks(album)`); las fotos siguen marcadas. Los marcados van en el mismo `fotos[]` de
  `enviar_fotos_de_unidad`, en UNA llamada. El conteo, el botón y el mensaje dicen ambos
  (`albumCountOf`, `albumCountLine`, `albumMessageOf`): «Unidad 1 · BBE 942 · Colocación N° 1 · 2 fotos y 1 video»,
  «Se enviarán 2 fotos y 1 video».

### Bandejas del CTL-IMP: basta una (José 19/11)

«Obliga a llenar las 3 bandejas». `sectionFormOf` marca cada bandeja con `x-sample` (solo en
CTL-IMP › `bandejas`, `SAMPLED_FORMS` en `shared/src/formSamples.ts`) y deja obligatoria solo la
bandeja 1. `validateFormValues` aplica la regla (`withSampleRule`), igual en APK, web y server:

- Una bandeja completa basta; puede ser la 2 o la 3.
- Una bandeja empezada se valida entera («Escribe un número.» en lo que le falta).
- Sin nada escrito se pide la bandeja 1. Un borrador guarda lo que haya.
- CON-CAP y los demás tipos no cambian: sus puntos numerados siguen todos obligatorios.

**La tasa de riego la calcula Portal**, no Lilachat: `shared/` solo muestra los `results` que
manda Portal. En Portal el promedio ya ignora las bandejas vacías (`averageNumbers` filtra
`null`, `src/components/field-reports/forms/imprimacionForm.utils.ts` 166–169 y 262–266): con
1 bandeja da su tasa. **Pendiente de Portal:** la sección «Bandejas» queda «A medias» y el
tramo no cuenta como listo con 1 bandeja, porque `imprimacionFields.ts` (35–37) marca las 9
casillas `required` y `stateOf` (`imprimacionDocument.ts` 75) exige todas; el aviso de
publicar dice «Falta un tramo con sus 3 bandejas».

### Ubicación mientras se lee el GPS (José 19/11)

Al abrir una sección con foto, el GPS se lee de una vez. `reportScreen` expone `place`
(`PhotoPlaceReading`: `reading`, `ready`, `failed`, y si la sección la exige) y `placeLineOf`
el texto: «Obteniendo ubicación…» con su indicador, «Ubicación lista.», o el error (exigida:
«No se pudo leer tu ubicación. Enciende el GPS y revisa el permiso de ubicación.»; si no:
«…la foto va solo con la hora.»). Se dibuja sobre los campos: `PlaceStatus.tsx` (APK, en
`AppFormSheet` › `status`) y `PlaceStatusWeb.tsx` (web, en `AppFormDialog` › `status`).
«Usar mi ubicación» (`PlaceButton`) ya tenía su «Buscando tu ubicación…».
Desde el rediseño `imp-*` la línea es una tarjeta con borde, el indicador y un pin.

### CTL-IMP compacto (diseños imp-01/02/03, José 19/11)

José en su teléfono: «botones grandes, diseños feos». Solo cambia cómo se dibuja; lo que se
guarda y lo que lee Portal no cambian.

- `sectionFormOf` marca `compact` cada sección de un CTL-IMP (`isCompactReport`,
  `shared/src/compactReportForms.ts`). Botón único de 52 px (web `PrimaryButton tall`, APK
  `SheetFooter`), campos de 44 px (APK `FormStyleContext.compact`; la web ya los tenía).
- «Ubicación» del tramo: las progresivas antes del carril (`compactSectionSchema`, orden de
  pantalla) y el carril en chips «Derecho · Izquierdo · Ambos» (`x-chips`). Guarda el mismo
  texto; un carril escrito antes sale como un chip más, elegido.
- «Bandejas»: una fila por bandeja (B1, B2, B3) con vacía, con asfalto y área, y su estado al
  final (`sampleRowsOf`, `shared/src/sampleRows.ts`): ✓ completa, ⚠ a medias con «Completa esta
  bandeja o déjala vacía» mientras se escribe, «OPC.» la vacía opcional. «Basta una completa»
  arriba. Web `SampleRowsWeb`, APK `SampleRowsView`.
- Tablet: web diálogo ancho y columna «Estado»; APK hoja de hasta 640 pt y tabla con «Estado»
  desde 560 pt.
- Sin hacer (diferencias en `design/stitch/auditorias/imp-0*.md`): cabecera con «Tramo 2 · JR
  CONCHUCOS» y «BORRADOR», «Desde 0+120 (fin del Tramo 1)», «Foto del riego» y la tasa en el
  formulario, «Guardar tramo» (cada sección se guarda sola: dice «Guardar»), progresivas y
  carril en una fila en tablet. La tarjeta de ubicación sale en las secciones con foto: la
  sección «Ubicación» no lee el GPS.

### Firmas y datos de ejemplo (diseños imp-04 e imp-05, José 20/11)

- «Responsables y firmas» del CTL-IMP: una tarjeta por rol (Responsable, Supervisado por,
  Cliente), una abierta a la vez. `compactSectionSchema` pone `x-section` por prefijo del campo;
  `roleCardsOf` (`shared/src/roleCards.ts`) arma las tarjetas. Una nota arriba en vez de
  «· opcional» por campo. Botón «Listo» (`compactSubmitLabelOf`). Se guardan los mismos campos.
- Sin firma dibujada: Lilachat no la captura en este formulario. Sin pastilla «SIN FIRMA».
- Aviso «¿Probando? · Completar datos de ejemplo» sobre las secciones de un borrador con algún
  `example` (`ExampleBannerWeb`, `ExampleBanner`). `fillExamples` guarda una sección tras otra
  por la cola, solo los campos vacíos (`shared/src/reportExamples.ts`). Una sección con un campo
  obligatorio sin ejemplo queda «Falta a mano». Cerrarlo se recuerda en el dispositivo.
- **24/12 (José: «no me dejó, no tuve feedback»):** Portal no manda ejemplo para la Ubicación de un tramo, así que esa
  sección ni entraba en el relleno y el aviso decía «4 secciones completadas» con el informe a medias y sin poder
  publicar. Ahora `exampleHandworkOf` suma a «Falta a mano» toda sección obligatoria sin terminar que el ejemplo no llena
  («Tramo 1 · Ubicación»), y esa línea sale en color de alerta (APK y web). «Completadas» sigue contando lo encolado: la
  tarjeta de la cola dice lo que aún se envía.
- `sectionAt` ahora pasa el `example` de una sección de primer nivel (antes solo el de un tramo).
- Sin chip «EJEMPLO»: no se sabe qué valores vinieron del ejemplo.

### Escribir y corregir en obra (17/12, antes de una imprimación real)

- **APK, corregir un texto ya escrito.** Un `TextInput` con `value` recibe su texto de vuelta en cada tecla y el cursor
  no avanza: en medio de «JR CONCHUCOS», «ABC» quedaba «CBA». El tramo llega escrito por el GPS, así que se corrige
  siempre. Los campos del informe, el responsable, las notas de observaciones y del álbum y `DecimalInput` escriben con
  `OwnedTextInput` (`inset` conserva el relleno de la caja). Lo fija `steps/editedInPlace.test.ts`. Escribir al final
  nunca falló. Los demás campos de la app (nombres de calles y capas del mapa, buscadores) siguen con `value`.
- **APK, el teclado al cerrar.** Cerrar un formulario con la X guarda antes el teclado (`AppFormSheet`, `leave`). Android se
  lo daba al cuadro del chat, oculto detrás, y tapaba la sección que se abría después.
- **Web, la coma.** `type="number"` descarta la coma sin avisar donde el navegador escribe con punto: «250,5» g se
  guardaba como 2505. Los números de un formulario usan `web/src/ui/NumberInput.tsx` (texto, teclado decimal); coma o
  punto valen, los lee `validateFormValues`.
- **E2E local con las reglas reales de Portal:** `scripts/e2eReports.ts` (`E2E_REPORTS_URL`) pone un canal de cliente con
  un miembro de campo sin cuenta de Portal y manda cada evento a un puente que corre las herramientas de Portal en
  memoria. CTL-IMP completo en APK y web a 390 px: tramo, bandeja, camión, foto con GPS y hora, sin señal con la app
  cerrada, publicar, PDF y tarjeta.
- **CON-CAP no se publica desde Obrix** (17/12): `RULES_BY_TYPE` de Portal no lo tiene y responde «Ese tipo de informe
  todavía no se publica desde aquí». Se llena bien y queda en borrador. Pendiente de Portal.

### Cola sin señal (los dos clientes)

- Todo guardado y toda foto pasan por la cola, con señal o sin ella. «Publicar» exige red.
- Documento local: AsyncStorage (APK) y `meta` de Dexie (web), por servicio y tipo.
- Sin red, 408, 429 y 5xx reintentan con espera creciente; 401 vacía la cola; el resto
  queda rechazado a la vista con «Corregir» y «Descartar».
- Un tramo nuevo lleva id `local-<clave>` hasta que Portal da el suyo.
- **Imprimación sin señal (Portal E2E 22/12, web 390 px y APK):**
  - Un tramo nuevo empieza donde terminó el anterior («Progresiva de» = su «hasta») y un CTL-IMP copia las bandejas
    vacías y sus áreas (`pesoSin1..3`, `area1..3`, nunca `pesoCon`), igual que Portal al crearlo, sin esperar la
    respuesta (`carriedValuesOf`, `shared/src/fieldDocument.ts`). Gana sobre el `nextValues` de Portal, que es más viejo.
  - Lo que ya llegó a Portal se ve enviado aunque fallen las lecturas que siguen (`withReached`, `reportScreen.ts`):
    antes una foto seguía «Pendiente de enviar» con la cola vacía hasta volver a abrir el informe. Cada cambio de la
    cola tiene sus reintentos de lectura, y un reintento viejo nunca pisa una lectura más nueva.
  - La tarjeta «Tramos» del hub dice el rango entero (primer «de» a último «hasta») y el peor veredicto con su tramo
    («Tramo 2: 0.9 lt/m² · Riego pasado (máx. 0.7)»), no solo el primero (`repeatCardOf`, `reportCreation.ts`). Entre dos
    del mismo tono gana el más lejos de su límite («(mín. 0.7)» o «(máx. 0.7)»), y dos tramos de la misma calle se
    nombran por su número.
  - Web abierta en frío sin señal (sin token en memoria): el detalle del servicio dice «Sin señal. Lo guardado en este
    teléfono se abre igual.» sin llamar a la API (`useServiceAsk.ts`) y la cola de informes lee el borrador guardado
    con solo el usuario (`reportQueueStore.ts`: sin token, cada envío cuenta como «sin red», nunca como 401).
  - E2E web 22/12 (arnés local con las herramientas reales de Portal): CTL-IMP MC-30 de 2 tramos y uno con Emulsión
    creado sin señal, llenados sin señal, publicados al volver; Portal recibió peso específico 0.93 y 1. Lo mismo en
    el APK (lilarte-tablet, bundle de la rama): cerrar y abrir sin señal, el borrador local se reabre con «Crear informe».
- **GPS y condiciones de CTL-IMP (lilachat 22/12, contrato Portal a02e13a6):**
  - Cada foto lleva la precisión del GPS en metros enteros (`DevicePlace.precisionM`, los dos `devicePlace.ts`). El server la pasa como `precisionM` junto al punto (`clientReports.ts`) y Portal dibuja el margen del pin.
  - Una foto que salió sin punto tras los 3 s (`PHOTO_PLACE_WAIT_MS`) sigue leyendo. Si el punto llega antes de que la foto salga de la cola, viaja con ella y la hora queda la de la captura (`queue.placeLate`).
  - `general.ubicacion` con `x-input: place-street` se llena sola con la calle del GPS y se puede editar. Obrix ya no la cambia a `place` (el botón queda solo para la que no trae input).
  - Calle, clima y temperatura sin señal salen de la última lectura que respondió el server (`withKeptConditions`, `fieldConditions.ts`):
    - la calle vale a 150 m o menos;
    - el clima, a 5 km o menos y por 3 h;
    - se guarda una sola lectura en el teléfono o el navegador (`keptConditions.ts`) y se borra al cerrar sesión.
  - El punto de cada control (`bandejas`: `lat`, `lng`, `precisionM`, con `x-input: gps`) lo llena la lectura al abrir el formulario (`useFieldAutofill`), también sin señal. Un tramo nuevo no lo hereda.
  - Si Portal ya trae `general.ubicacion` con el lugar del servicio («Lima»), Obrix no la cambia: solo llena lo que está vacío.
  - E2E 22/12 con el arnés y Portal 6a9689ed4, en web y APK (lilarte-tablet), con la app reabierta sin señal:
    - cada control llegó con su punto y ±5/6 m;
    - clima y temperatura salieron de la lectura guardada;
    - la foto llegó con `precisionM`.
- **Informe nacido sin señal (Portal, E2E del APK, 22/12):**
  - La cola lee el disco al abrir la app, aunque no haya señal (`queue.hydrate`, en las dos `reportQueueStore`). Antes solo lo leía una pasada, cuando conectaba el socket, y un informe creado sin señal se reabría vacío, sin su contador.
  - «Informes» lista arriba, con «Sin enviar», cada tipo con guardados sin id de Portal (`unsentReportsOf`, `withUnsentReports`). La fila abre ese tipo (`localReportOf`), donde la cola lo dibuja.
  - Cuando algo llega a Portal (sube `revision` de la cola), el detalle del servicio se vuelve a pedir y la lista y su conteo se actualizan solos.
  - Con señal, el APK vuelve a leer una vez por proceso los formularios de cada tipo, aunque ya los tenga (`prepareReportTypes`). Así llegan los campos nuevos de Portal, como «Ubicación del punto» o «Clima».
  - Las respuestas tardías de lo que manda la cola (guardados, fotos, quitar una foto, álbum) no aparecen como burbuja «Solo tú lo ves» en el chat (`keepQuiet`, `noticeIsFor`).
  - E2E en el APK (lilarte-tablet, arnés con Portal de main):
    - creado sin señal, se cerró la app y se reabrió sin señal;
    - apareció «Sin enviar» y el informe se reabrió con sus 3 cambios;
    - se agregó una foto, volvió la señal y todo quedó «Lista»;
    - se publicó, la lista pasó sola a «Publicado» y no quedó la burbuja en el chat.
  - Quedan de Portal: el camión hereda la lectura inicial, la longitud y el ancho, y sale «Lista» sin lectura final (`stateOf`: los heredados no van como `seeded`).
- Web: solo envía la pestaña con el candado (Web Locks).
- Al cerrar sesión se borra todo (`forgetReportQueue`; en la web, la base entera).

### Cámara con sello tipo Timemark (12–13/11, diseños cam-01…cam-06)

- APK: una sola cámara a pantalla completa (`app/src/chat/camara/FormCamera.tsx`,
  `StampOverlay.tsx`, `StampedPreview.tsx`). Chips «Logo» (`cameraLogoPref.ts`) y
  «GPS ±N m». Zoom .6x/1x/2x (`zoom.ts`, parche de `expo-camera`).
- Web/PWA: `web/src/chat/camera/WebCamera.tsx` en formularios, Drive y chat.
- Sello: hora grande, fecha, día y dirección. Coordenadas solo sin dirección. **Nunca
  el nombre de quien toma la foto.** Logo arriba a la derecha (13/11).
- **Quema el sello el server** (sharp, `stampTimemark` en `server/src/bots/photoStamp.ts`)
  con su hora y la dirección de Nominatim. Video con ffmpeg (`videoStamp.ts`).
- **Una sola compresión:** quien sella comprime. Portal guarda tal cual con
  `selloLilachat: true` (`agregar_foto_de_informe`, `agregar_foto_adicional`,
  `agregar_foto_de_parte`). Si una herramienta no declara la marca, sella Portal.
- La foto de cola guarda la hora en que se **tomó** (`QueuedPhoto.stamp`).

### «Enviar al grupo» (WhatsApp del cliente)

La casilla `enviarAlGrupo` de CTL-IMP y CTL-PIS llega solo a un admin del espacio.
El server la quita del documento de un miembro (`withoutGroupSend`).

En CTL-PIS, desde el 19/11 las fotos de una unidad salen al grupo solo con «Terminar unidad».
Antes, cualquier miembro del canal las revisa (`UnitAlbumDialog.tsx` en la web, `UnitAlbumSheet.tsx` en el APK).
La revisión va en 2 columnas en el teléfono (3–4 en tablet), con el dato encima de cada foto
(tipo · hora). Una adicional con el pie automático («… llegada n.º 2 …») se rotula «Adicional».
Portal ya no las manda al subir la foto de unidad vacía. La puerta del server pide `need: 'services'`
(miembro del canal y del espacio), no admin. El documento del informe ya no recibe la marca `admin`
(28/11): las etapas del servicio, que leen plata, la siguen usando en `ServiceDetail*`.

### Web/PWA

- Carpeta: `web/src/spaces/clients/reports/` (`CreateReportDialog.tsx`,
  `ReportDocumentWeb.tsx`, `ReportSectionsWeb.tsx`, `ReportUnitsWeb.tsx`,
  `ReportItemsWeb.tsx`, `PublishDialog.tsx`, `reportQueueStore.ts`, `useReportDraftRead.ts`,
  `useUnitsFlow.tsx`).
- Cola sin enviar (16/12): espera a la base que responde (`usableBase`); antes, una base trabada la dejaba quieta
  toda la sesión. Con la base en memoria, guardados, fotos y documentos se copian en Cache Storage
  (`web/src/local/asideStore.ts`) y vuelven a la cola al abrir otra página, sin repetirse (`clientKey`).
- **Editor 2.0 de Portal embebido** (`PortalEmbedWeb.tsx`, desde 11/11). En la web
  ancha (≥ 1024 px, `EMBED_MIN_WIDTH_PX`) un informe con `editor: 'v2'` abre el lienzo
  de Portal en un `iframe`. Crear en el editor: `EMBED_CREATE_TYPES` (los 8 tipos de
  campo, SOL-IMP y las 12 hojas de bloques).
  - Enlace: `https://www.constroad.com/embed/report/<id>#t=<token>`; token por
    miembro, 12 h, en el fragmento.
  - Mensajes v1: `portal-embed:ready`, `:dirty`, `:saved`, `:published`, `:closed`,
    `:error` y, hacia Portal, `:close-request`, `:theme`.
  - «Abriendo el editor del Portal…»; a los 15 s «Reintentar» (16/11). «Salir igual» a
    los 45 s si el guardado se traba.
  - «Editar croquis» abre el mapa de obra sobre el editor (ver `obra-mapa.md`).
  - **«Unidades»:** 30/11: el botón flotante «Unidades» se retiró; la pestaña «Unidades» vive en el panel derecho del editor de Portal (f6b63f95d). El editor vuelve a `z-50` fijo; Escape solo cierra el mapa o el editor.
- Web angosta (PWA del celular): el mismo formulario por secciones que el APK.

### APK

- Carpeta: `app/src/spaces/clients/reports/` (`CreateReportSheet.tsx`,
  `ReportDocumentScreen.tsx`, `ReportSections.tsx`, `ReportUnitsView.tsx`,
  `ReportItemsView.tsx`, `PublishSheet.tsx`, `reportQueueStore.ts`, `useFieldDocument.ts`,
  `photoRemoval.ts`, `devicePlace.ts`, `useWorkStreets.ts`).
- Vista previa del borrador: `app/src/spaces/clients/ReportPreviewScreen.tsx` (zoom,
  «Abrir en el navegador»).
- **Sin editor 2.0.** Solo los tipos públicos. Una hoja de bloques abre su ficha con
  el PDF y «Abrir en el Portal» (`apkReportTypes.test.ts`).
- Observaciones: `app/src/spaces/clients/observations/*` (lista con mapa, Nueva,
  Levantar). Botones de 72 px; objetivos de 56 dp o más.

### Server

- `POST /api/workspaces/:id/clients/:clientId/services/:serviceId/reports/draft`
  `{ type, report_id? }` → evento `client.report.draft.requested` → `{ document }`.
  Guarda el último documento por persona y servicio 24 h (`ReportDraftModel`).
- `POST …/reports/forms` abre UNA pieza como `BotCommandRun` (15 min). Kinds:
  `section`, `publish`, `remove_photo`, `unit_album`, `observation_register`, `observation_lift`,
  los de área y los del mapa. Errores: 400 sin `at` en una foto, 409 `draft_not_open`,
  409 `outdated_app`.
- `GET …/reports/:reportId/pdf` (PDF de Portal).
- `GET …/reports/:reportId/embed` y `POST …/reports/embed` (crear en el editor). Una
  hoja de bloques pide `need: 'money'` (`needsMoneyToCreate`): un miembro recibe 404.
- El envío va por `POST /api/chats/:chatId/commands/:commandId/form` (y fotos por `…/files`).
- Código: `server/src/bots/clientReports.ts`, `unitAlbumForm.ts`, `observationForms.ts`, `photoStamp.ts`,
  `formPhotoPlaces.ts`, `stampAsked.ts`.

### Shared

`fieldDocument.ts`, `reportCreation.ts`, `reportSaves.ts`, `reportQueue.ts`,
`reportScreen.ts`, `reportUnits.ts`, `unitAlbum.ts`, `reportPdf.ts`, `fieldAutofill.ts`,
`fieldConditions.ts`, `portalEmbed.ts`, `observations.ts`, `observationWrite.ts`,
`photoStamp.ts`, `timemarkStamp.ts`, `weatherBlock.ts`, `formSamples.ts`.

### Lo que depende de otros sistemas

- **Portal:** todas las herramientas (`informe_de_campo`, `guardar_seccion_de_informe`,
  `guardar_seccion_de_fresado`, `guardar_seccion_de_recepcion`, `publicar_informe`,
  `agregar_foto_de_informe`, `agregar_foto_adicional`, `agregar_foto_de_parte`,
  `quitar_foto_de_informe`, `enviar_fotos_de_unidad`, `registrar_observacion`, `levantar_observacion`,
  `abrir_editor_de_informe`, `crear_informe_en_editor`), las fórmulas, el PDF y el editor 2.0.
- **Agentes:** enruta los eventos con el `user` firmado. Cada herramienta nueva o
  cambiada la reaprueba José (si no, 502).

### Foto del chat al informe (José 23/12, prototipo «foto del chat al informe»)

- **Qué hace:** en el canal del cliente (APK y web), se eligen fotos que ya están en el chat (pulsación larga, varias,
  o el menú del mensaje en la web) y el ícono de informe (`ClipboardPlus`) abre «Agregar al informe»: los informes en
  borrador del servicio (radio, con su código, día y «N de 20 fotos»; por defecto el último usado en ese equipo), el
  tramo en chips (obligatorio, «Elige uno»), el momento en chips cuando la fila lo pide (FRE-PAV), una descripción
  opcional (≤200), los datos (la hora en que se mandó al chat; el GPS solo va en el sello de Obrix; las selladas por Obrix van tal cual, las otras
  las sella Portal; una foto ya en ese informe y tramo no se repite; caben 20 por informe) y el Cta de tinta
  «Agregar N fotos al Tramo 1». Mientras la selección se puede agregar, el ícono **late** (un anillo que crece y se
  apaga cada 1,6 s, siempre; quieto con movimiento reducido). Un video o un documento en la selección lo apaga y dice
  «Los videos no van al informe: solo fotos». Solo para quien ve los informes del servicio (`canSeeTab(access,
  'services')`, en el server `findAskedService(..., 'services')`).
- **Qué informes y con qué herramienta (contrato de Portal del 23/12):** todos los borradores se listan; cada uno toma la
  foto por la herramienta de su fila (`FormSection.tool` del documento de `informe_de_campo`) y siempre con `tramoId`
  = el id de la fila: CTL-IMP `agregar_foto_de_informe` (`controles[].id`), CTL-PIS `agregar_foto_adicional` (la
  unidad; su foto con tipo exige `tipoFoto`), CON-CAP (`densidades[].id`) y SOL-IMP (`zonas[].id`) la suya,
  RCP-CAM `agregar_foto_de_parte` (`calles[].id`) y FRE-PAV `agregar_foto_de_parte` con `tipoFoto` = el momento
  (`photoKind` de cada entrada de la plantilla: ANTES, DURANTE…). Sale apagado, con su razón: una sección de fotos
  sin fila, APR-ADI, IAA, REG-OBS/LEV-OBS y la visita técnica («Todavía no recibe fotos del chat»), un informe sin
  tramos todavía, y uno cuyo documento no llegó (el mensaje de Portal, p. ej. «Ese tipo de informe todavía no se
  llena desde aquí.»).
- **Server** (`server/src/bots/reportPhotoSaves.ts`): `GET …/clients/:clientId/services/:serviceId/report-photos`
  arma las filas (el detalle del servicio + el documento de cada borrador, sin guardar nada: `readReportDocument`);
  `POST …/clients/:clientId/report-photos` `{serviceId, reportId, type, tramoId, seqs, photoKind?, description?, key?}`
  vuelve a leer el documento, comprueba tramo, momento y cupo (409 con la razón), marca cada foto `saving`, contesta 202
  y luego llama a Portal una vez por foto con `foto` = el enlace firmado `/api/bots/files/m-<id>.<sig>` (15 min),
  `at` = la hora del mensaje, `clientKey` = `chat-` + sha256 de chat, seq, informe y tramo, `selloLilachat` solo si
  `media.stamped`, `descripcion` y `tipoFoto` cuando corresponden; nunca `enviarAlGrupo`. `POST …/report-photos/remove`
  llama `quitar_foto_de_informe` con el `fotoId`; si la foto todavía se estaba agregando, la etiqueta se va al momento y
  la foto se quita de Portal apenas Portal la confirma («Deshacer» a mitad de camino). El `fotoId` llega en
  `response.data` (el `structuredContent` de Portal, que agentes reenvía desde 4183291 del 24/12). Sin él (E2E 24/12:
  agentes no lo reenviaba) nada miente: quitar una `done` sin `photoId` se rechaza con 409 `no_photo_id`
  («…desde aquí no se puede quitar. Quítala en el Portal.»), y un «Deshacer» a mitad de camino vuelve a poner la
  etiqueta. Cada rechazo de quitar reemite `msg.reportCopy`, así la etiqueta reaparece en el teléfono y la web.
- **El mensaje guarda dónde quedó:** `message.reportCopies[]`, una entrada por informe y tramo `{serviceId, reportId,
  tramoId, label, status, by, at, photoId?, message?}` (`queued` solo en el teléfono, `saving`, `done`, `failed`). Cada
  cambio va a todos los miembros como `msg.reportCopy {chatId, seq, reportCopies}` (la lista entera). Un `saving` de
  más de 15 min se lee como fallido y se puede volver a agregar.
- **La burbuja:** bajo la foto o el álbum, «Control de imprimación › Tramo 1» con spinner, reloj (en cola), check o
  alerta; al tocarla, «En el informe» con «Ver en el informe» (abre el servicio con ese informe) y «Quitar del
  informe». Tras agregar, un aviso «Agregando N fotos…» y luego «Fotos agregadas a …», con «Deshacer» 5 s.
- **Sin señal:** el APK usa la cola de campo (`report_photo`, `report_photo_remove`); la web guarda la cola en
  `localStorage` (`obrix.reportPhoto.queue`) y sale al reconectar o volver la red. Las filas del último pedido se
  guardan por servicio (AsyncStorage / `localStorage`) y la hoja abre con ellas y la nota «Sin señal».
- **Motor puro:** `shared/src/reportPhotoSave.ts` (filas, plan, botón, datos, etiqueta, petición, copias); APK
  `app/src/chat/reportPhotoSave/`, web `web/src/chat/reportPhotoSave/`.

## 3. Diferencias APK vs web

| Tema | Web ancha (≥ 1024 px) | PWA angosta | APK |
| --- | --- | --- | --- |
| Crear CTL-IMP, CTL-PIS, CON-CAP, FRE-PAV, RCP-CAM, REG/LEV-OBS, IAA | En el editor 2.0 | Formulario por secciones | Formulario por secciones |
| Hojas de bloques (9) | Sí, solo admins | No | Solo ver ficha y PDF |
| IAA (medir) | Editor 2.0 | Banner «Se mide en el APK» | AR o foto + wincha |
| Cámara con sello | `WebCamera` | `WebCamera` | `FormCamera` |
| Galería | Portal sella | Portal sella | Lilachat sella solo la cámara propia |
| Disco de la cola | Dexie | Dexie | AsyncStorage |

## 4. Historia reciente

- **05/11** CTL-IMP se crea desde Lilachat (F1). Cola sin señal, fotos seguidas,
  formularios que abren sin red (F2).
- **06/11** CTL-PIS desde Lilachat: unidades por despacho, 4 fotos con GPS. Pedido de
  12 carros probado. Responsable antes del informe. Foto sin esperas: el GPS se lee al
  abrir. Quitar una foto enviada.
- **07/11** Fotos adicionales por unidad (j-07b, hasta 10). «Llegó» abre la foto de
  ingreso. «Ver PDF» junto a «Publicar».
- **09/11** Cada línea de «Todavía falta» abre la unidad que nombra.
- **11/11** REG-OBS y LEV-OBS encendidos; la web móvil también registra. Editor 2.0 de
  Portal embebido en la web.
- **12/11** CON-CAP con GPS, calle y progresiva solas. En la web ancha un informe nuevo
  nace en el editor. Cámara Timemark en informes y formularios; una sola compresión.
  «Enviar al grupo» solo admins. Auditoría de fotos en el celular (progreso por
  tarjeta, «Guardar» en vez de «Enviar»). Los 9 puntos de José.
- **13/11** FRE-PAV y RCP-CAM desde el canal. Sello visible en «Enviar» y en el visor.
- **14/11** La descripción de una foto de fresado nombra su momento y tramo.
- **15/11** IAA, FRE-PAV y RCP-CAM nacen en el editor en la web ancha. Vista previa
  del borrador dentro de la app (APK).
- **19/11** CTL-IMP: basta una bandeja completa; una a medias se valida entera
  (`formSamples.ts`). Indicador «Obteniendo ubicación…» y su error al leer el GPS de una foto.
  Rediseño compacto del formulario (`imp-*`): aprobado por José e implementado en web y APK.
- **20/11** CTL-PIS: cola de descarga ordenable y compartida (`unloadOrder.ts`), bloqueo de «Terminar unidad»
  si la anterior no salió, el dato bajo la foto y «Ver PDF» de ancho fijo (spec §25).
- **20/11 (E2E)** «Llegó HH:MM» de la cola sale solo de `horaLlegada` escrita, como la línea
  «falta hora de llegada» de Portal; ya no de la hora de la foto de ingreso. El bloqueo de
  «Terminar unidad» no aplica a la primera de la cola (no tiene anterior).
  Textos que se cortaban (390/1024 px) pasan a dos líneas: filas de la cola, etiquetas de foto,
  pies de foto de la revisión; «+ Agregar foto» fuera del scroll; banner de ejemplo con el botón
  abajo a todo el ancho. En el mapa del teléfono el pie sube para dejar ver la atribución.
- **30/11** CTL-PIS: videos adicionales por unidad (hasta 5, 60 s), opcionales en el envío al grupo
  (Portal 44525ae4). APK con cola de campo; web directo.
- **30/11**: el botón flotante «Unidades» se retiró; la pestaña «Unidades» vive en el panel derecho del editor de Portal (f6b63f95d).
- **30/11** CTL-PIS en el editor 2.0 de la web ancha: «Unidades» sobre el editor para terminar,
  enviar y reenviar las fotos de cada unidad (José: «debería también poder hacerse desde la web»).
- **28/11 (E2E)** CTL-PIS: tras «Terminar unidad» la tarjeta seguía en «Descargando» y con «Terminar unidad»,
  aun recargando. La unidad se daba por terminada solo con la foto de unidad vacía; Portal la cierra con
  «Terminó HH:MM» o `albumEnviadoAt`. Ahora se lee de ahí, nunca del `state`, en web y APK (`shared`).
- **28/11** «Terminar unidad» para todos, otra vez (José: «Debería estar para todos»). El código ya no lo
  restringía desde el 19/11 (2ba491e2); lo más probable es que Jeremy corriera código anterior. Se quitó la marca `admin` muerta del
  documento del informe y el test del server prueba que un miembro sin admin envía y un ajeno no.
- **19/11** CTL-PIS: «Terminar unidad» (al principio solo admins; esa noche, para todos). Revisión de las fotos con casillas,
  miniatura rota fuera sola, envío por `enviar_fotos_de_unidad` (spec §24).
- **16/11** Hojas de bloques en la web ancha. «Reintentar» del editor. Portal arregló
  el retraso de 60 s de su service worker (ec9a18f0).
- **23/12** Foto del chat al informe: «Agregar al informe» en el canal del cliente (APK y web), con el ícono que
  late, el tramo y el momento, la etiqueta bajo la burbuja, «Deshacer» y la cola sin señal.
- **24/12** E2E en TEST COMPANY: el `fotoId` no llegaba (agentes), así que «Deshacer» dejaba la foto en Portal. Ahora,
  sin id, quitar se rechaza y la etiqueta vuelve; la hoja ya no promete «y su GPS».

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| j-01 crear informe | Implementado | `CreateReportSheet.tsx`, `CreateReportDialog.tsx` |
| imp-04 firmas, imp-05 datos de ejemplo | Implementado (capturas y revisor pendientes) | `roleCards.ts`, `reportExamples.ts`, `ExampleBanner*`; auditorías `imp-04/05` |
| imp-01/02/03 CTL-IMP compacto | Implementado (capturas y revisor pendientes) | `CompactFields.tsx` web y APK, `compactReportForms.ts`, `sampleRows.ts`; auditorías `imp-0*.md` |
| j-02 hub | Implementado | `ReportDocumentScreen.tsx`, `ReportDocumentWeb.tsx` |
| j-03 tramos | Implementado | `ReportItemsView.tsx`, `ReportItemsWeb.tsx` |
| j-04 publicar | Implementado | `PublishSheet.tsx`, `PublishDialog.tsx` |
| j-05/j-06 unidades de pista | Reemplazado por pv2 (20/11) | `shared/src/reportUnits.ts` |
| pv2-01…pv2-04 cola de descarga | Implementado 20/11, captura pendiente | `ReportUnitsWeb.tsx`, `UnitCardWeb.tsx`, `ReportUnitsView.tsx`, `UnitCardView.tsx`, `shared/src/unloadQueue.ts`, `shared/src/unitMeasure.ts` |
| j-07b fotos adicionales | Implementado | 3 referencias en código |
| cam-01…cam-06 cámara | Implementado APK y web | `FormCamera.tsx`, `CamaraDelChat.tsx`, `WebCamera.tsx` |
| ob-01, ob-02, ob-03 observaciones | Implementado | `observations/*` (APK), `ObservationsWeb.tsx` |
| ob-07b lienzo con mapa | No implementado en Lilachat | sin referencia en código |

El inventario marca j-01…j-06 «pendiente de la mirada de José».

## 6. Pendientes y deuda conocida

- **E2E con un miembro no admin** desde un iPhone en Test: pendiente de José (según spec §7).
  El miembro sin montos y las hojas de bloques solo están cubiertos por tests.
- **Portal (según spec §15):** ver la imagen al tocarla en el editor; avisar valores
  imposibles (22,2 g/cm³ dio 986,7 %); la hoja que se desplaza sola al guardar.
  Hallazgos de 360ebfc1 pendientes de deploy.
- **FRE-PAV (según as-is 0.1.170):** un documento nuevo marca «Datos de la jornada»
  como LISTA con valores por defecto; el clima no se llenó solo en el emulador (sin GPS).
- **Galería y web:** suben sin el sello de Lilachat; sella y recomprime Portal.
- **Videos de unidad (30/11):** sin E2E; José aún aprueba `agregar_video_adicional` en Agentes. La web no
  tiene cola sin señal para los videos (tampoco la tiene su Drive). Sin E2E del envío con video al grupo
  (pendiente del deploy de lila 8bede0b1).
- **Sin verificar:** la cámara web en un celular real, la grabación de video en un
  teléfono real, cuánto tarda el sellado de un video de 3 min en la mini, fotos 3:4
  en un teléfono real (según spec §19).
- **«Ver PDF» de tarjetas:** necesita `link.mime` de agentes o Portal (pedido 14/11).
- **Agentes (según spec §7):** ocultar del ⚡ las escrituras de informes; Portal
  tenía 50 de 50 herramientas (subir `MAX_TOOLS`). No verificado si se cerró.
- Observaciones sin responsable, plazo ni autor: el contrato no los trae (según spec §13).

## 7. Pruebas

- **Shared:** `unitVideos.test.ts` (sección `videos` con la forma exacta de Portal, cola y atado), `roleCards.test.ts`, `reportExamples.test.ts`, `formSamples.test.ts`, `reportScreenPlace.test.ts`, `fieldDocument.test.ts`, `reportCreation.test.ts`, `reportSaves.test.ts`,
  `reportQueue.test.ts` (con `reportQueue.fixture.ts`), `reportScreen.test.ts`,
  `reportUnits.test.ts`, `unitAlbum.test.ts`, `unitAlbumSend.test.ts`, `reportPdf.test.ts`, `reportPhotoCaption.test.ts`,
  `fieldAutofill.test.ts`, `portalEmbed.test.ts`, `observations.test.ts`,
  `observationWrite.test.ts`, `photoStamp.test.ts`, `timemarkStamp.test.ts`.
- **Server:** `bots/clientReports.test.ts`, `bots/unitAlbumForm.test.ts`, `bots/unitVideoForm.test.ts`, `bots/observationForms.test.ts`,
  `bots/photoStamp.test.ts`, `bots/formPhotoPlaces.test.ts`, `bots/clientFiles.test.ts`,
  `videoStamp.test.ts`, `chatMediaStamp.test.ts`.
- **Web:** `CreateReportDialog.test.tsx`, `ReportDocumentWeb.test.tsx`,
  `PublishDialog.test.tsx`, `UnitVideoStripWeb.test.tsx`, `ExampleBannerWeb.test.tsx`, `appFormDialog.signers.test.tsx`, `UnitAlbumDialog.test.tsx`, `PortalEmbedWeb.test.tsx`, `ObservationsWeb.test.tsx`, `PlaceStatusWeb.test.tsx`.
- **APK:** `reports/apkReportTypes.test.ts`, `chat/camara/cameraRequests.test.ts`,
  `chat/camara/zoom.test.ts`. Sin tests de render de las pantallas de informe.
- **Maestro:** no hay flujo de informes en `app/.maestro/` (verificado).
- **E2E manuales documentados:** web en el Chrome de José y APK en el emulador, espacio
  Test, servicio «QA-CTLPIS — borrar», limpieza por el camino de la app.

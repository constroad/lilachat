# As-is · Visita técnica, Área adicional (IAA) y medición con AR

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Desde el APK 0.1.195 llama al server en `obrix.constroad.com` (lilachat.constroad.com queda de alias; `plataforma-marca.md` §3).

> Fecha de corte: **17/11/2026**. Fuentes: código de `main`, `git log` desde el 11/11,
> `specs/INFORMES-DESDE-LILACHAT.spec.md` §14 y §20, `specs/AS-IS-0.1.170.spec.md`
> (14/11), `design/stitch/INVENTARIO.md` y `design/stitch/auditorias/lv0*.md`.


- **Sin señal (26/11):** REG-OBS, LEV-OBS y las áreas del IAA (medir, editar y quitar) se guardan en el teléfono y salen por la cola de campo; el informe guardado se ve sin red. Ver `plataforma-sin-senal.md`.
## 1. Qué es

Dos flujos de campo que nacen en Portal y se llenan desde Lilachat:

- **Visita técnica** (lv01–lv03): el ingeniero visita a un prospecto. Marca puntos con
  foto y GPS, responde la entrevista, sube fotos sueltas, termina y saca el PDF. Abre
  el croquis en el editor de Portal.
- **Área adicional (IAA)**: zonas extra medidas en obra, con área (m²) y espesor
  opcional (m³). **Solo el APK mide** (José 15/11: «se mide en el APK para reducir
  margen de error»). La web y la PWA ven y quitan; la web ancha edita en el editor 2.0.

## 2. Qué hace hoy

### 2.1 Visita técnica

En el APK, la pregunta por la puerta de visita al abrir un chat espera 300 ms a que el chat termine de entrar (`useVisitDoor.tsx` con `afterChatOpening`, 14/12).

**Puerta.** La enciende el admin del espacio: ítem `shortcut:visita_tecnica` de la app
Portal, en Detalle de la app → Comandos (1:1, canales y quién). Sin tocar, apagada
(todo nace apagado desde el 28/10). `visitDoorOf` usa `itemSettingOf` + `availableTo`.

**Entradas.**
- «Visita técnica» en el ⚡ y en el «+» donde el admin la encendió
  (`isSiteVisitShortcut`, shared). Abre «Datos» de una visita nueva con el GPS.
  En el ⚡ de un chat del APK abre la pantalla de la visita (`onStartVisit`).
  En el ⚡ del espacio (sin chat), web y APK abren «Datos» de una visita nueva en
  la misma hoja (`runVisitShortcut`; en el APK desde el 20/11, `app/src/spaces/visits/visitShortcut.ts`).
  Antes el APK corría el atajo de Portal y solo mostraba «La visita técnica se abre
  en su pantalla de Lilachat.». La pantalla completa no se abre sin chat: sus fotos
  con sello pasan por `/api/stamped-forward`, que exige un chat del que la persona es miembro.
- Los botones de la **tarjeta lv01** del canal de informes (`visita_*`).
- La franja «Visitas técnicas» en el chat **está oculta**:
  `SITE_VISIT_SCREENS_READY = false` en `shared/src/siteVisit.ts` (verificado en código).

**Tarjeta lv01.** La arma agentes con bloques genéricos (tema `informes`,
`kind: visita.*`, `refs.visit_id`). Hasta 5 botones (`BOT_LIMITS.visitActions`):
Marcar punto, Entrevista, Foto suelta, Terminar, Abrir croquis. Terminada: solo
«Ver PDF» y «Abrir croquis». El bloque `map` dibuja la ruta con hasta 31 puntos.
Si Portal borra la visita, agentes baja la tarjeta (`visita.deleted`,
`DELETE /api/bots/messages?idempotency_key=`).

**Pantallas.**
- Marcar punto (lv02): la cámara primero; GPS del sello o lectura fresca; 12 tipos en
  chips; medida con unidad; nota; «Guardar punto N» (72 px). Sin GPS no se habilita.
- Entrevista (lv03): una tarjeta por pregunta, chips con check, «n de m» y barra. Cada
  toque guarda solo esa respuesta (`saveVisitAnswers`). Sin preguntas lo dice (`NO_INTERVIEW`).
- Foto suelta: con `lat`, `lng`, `precisionM` y `takenAt` (`visitPhotoFields`). Desde el
  23/11 (contrato ampliado de Portal) acepta foto o video y varios archivos uno tras
  otro: cada uno pide su propio ticket (`addVisitPhoto`, «fresh ticket each time»),
  nunca un ticket compartido entre archivos. Web: la cámara se reabre sola hasta que
  la persona la cierra (`VisitCardActions.tsx`), con su botón de galería y pestañas
  FOTO/VIDEO ya propios de `WebCamera`. APK: una hoja «Agregar evidencia» (foto, video
  o galería, `VisitEvidenceSheet.tsx`) que se queda abierta hasta «Listo». Marcar un
  punto sigue con una sola foto (sin video ni varios archivos): el punto es un solo
  dato de campo, no una evidencia abierta.
- Terminar: dice el primer faltante. El PDF abre con `status: 'ready'`.
- Abrir croquis: editor de croquis de Portal (`/embed/site-visit/<id>?vista=croquis`,
  token en el `#`, 12 h, nunca se guarda ni se manda en un mensaje).
- **Sin señal (26/11):** toda escritura de la visita va por la cola de campo y la pantalla lee la copia guardada con la cola encima; una visita nueva nace en el teléfono (`local-<clave>`) y Portal la crea sin duplicar por su `entradaId`. Detalle en `plataforma-sin-senal.md` §3-bis. El PDF y el croquis siguen necesitando red. La fila de cada punto separa «2 fotos · 1 video» (`pointMediaLabel`): Portal lista los videos entre los medios (pedido 26/11).

**Web/PWA** (`web/src/spaces/visits/`): `VisitScreenWeb.tsx`, `VisitCardBlocks.tsx`,
`VisitCardActions.tsx` (contexto `visitActionContext.ts`), `MarkPointWeb.tsx` (con mapa
y «GPS activo»), `VisitInterviewWeb.tsx`, `VisitCroquisWeb.tsx` (sobre
`PortalEmbedFrame`), `visitShortcut.ts`, `useVisit.ts`, `useVisitDoor.tsx`, `visitsApi.ts`.

**APK** (`app/src/spaces/visits/`): `VisitScreen.tsx` (dibujada dentro del chat con
`zIndex` 10, no en un `Modal`, para que la cámara no quede detrás), `VisitCardBlocks.tsx`,
`VisitCardButtons.tsx`, `VisitMap.tsx`, `MarkPointSheet.tsx`, `VisitEvidenceSheet.tsx`
(foto/video/galería de la foto suelta, 23/11), `VisitCroquis.tsx`
(Modal + WebView con el puente de Portal: `nativeEmbedEventOf`, `close-request` con 3 s
de espera), `useVisit.ts`, `useVisitDoor.tsx`, `visitsApi.ts`, `visitCardContext.ts`.

**Server** (`server/src/bots/siteVisitDoor.ts`, rutas en `workspaceRoutes.ts`):
- `GET /api/workspaces/:id/visits/door?chat_id=` → `{ open }` (hoy siempre `false` por
  `SITE_VISIT_SCREENS_READY`).
- `POST /api/workspaces/:id/visits/draft` → `{ document, visits }` (hasta 20 abiertas).
- `POST /api/workspaces/:id/visits/forms` → cada sección, punto, ticket de foto,
  Terminar, PDF o `kind=croquis` es un formulario de la app. Pone un `entradaId` UUID
  por formulario (`guardar_visita` lo exige en cada sección).
- Herramientas de Portal: `guardar_visita`, `marcar_punto_de_visita`,
  `subir_foto_de_visita`, `terminar_visita`, `pdf_de_visita`, `abrir_visita_en_editor`.

**Shared:** `siteVisit.ts` (lee el documento real; `siteVisit.fixture.ts`),
`visitFlow.ts`, `visitScreen.ts`, `visitInterview.ts`, `visitCard.ts`.

**El ticket de Portal (`VisitUpload`, `visitUploadOf` en `siteVisit.ts`), desde 23/11:**
hasta 50 MB (`maxBytes`), foto o video (`VISIT_MEDIA_TYPE`: jpeg/png/webp y
mp4/quicktime/webm/3gpp), y el MISMO ticket acepta cualquier número de POST hasta que
vence (30 min) — ya no uno por archivo. Cada POST lleva su propio `clientUploadId`:
repetirlo da el mismo `mediaId` (`200`), nunca un duplicado. `lat`, `lng`, `precisionM`
y `takenAt` van como campos del multipart (`visitPhotoFields`), no en el ticket.
Lilachat sigue pidiendo un ticket nuevo por archivo (`addVisitPhoto`), aunque el
contrato ya permitiría reusar uno: no hacía falta cambiar ese diseño para lo pedido.

**Lo que solo hace Portal** (según as-is 0.1.170): lista con filtros y Excel, RUC y
cliente, «No se concretó», Convertir en cotización, editar puntos, calles y áreas del
mapa, «Para la ejecución». En escritorio la visita se abrirá en el editor 2.0 de Portal
(`/embed/site-visit/[id]`): no verificado que esté construido.

### 2.2 Área adicional (IAA)

**Interruptor:** `AREAS_OPEN_HERE = true` (`shared/src/additionalArea.ts`).

**APK** (`app/src/spaces/clients/areas/`):

| Pantalla | Diseño | Archivo |
| --- | --- | --- |
| Lista de zonas con totales (área, volumen, zonas), «Medir área», «Ver PDF» | la-01 | `AreasScreen.tsx`, `ZoneParts.tsx`, `useAreas.ts` |
| Medir con AR | la-02 | `ArMeasureScreen.tsx`, `ArOverlay.tsx`, `ArPlanCard.tsx` |
| Lados con wincha, diagonales y espesor | la-03 | `ZoneSides.tsx`, `TapeKeypad.tsx` |
| Medir con foto + wincha (sin AR) | la-05 | `PhotoMeasureScreen.tsx`, `PhotoCorners.tsx` |
| Editar o borrar una zona | la-06 | `ZoneEditScreen.tsx` |
| Sin cámara o sin AR | la-07 | `ArUnavailable.tsx` |
| GPS por zona | — | `useZonePlace.ts` |

- **Módulo nativo** `app/modules/ar-measure` (ARCore 1.57, opcional en el manifiesto):
  `ArMeasureView.kt`, `MeasureRenderer.kt`, `TraceOverlay.kt`, `LabelOverlay.kt`,
  `FrameShot.kt`, `ArMeasureModule.kt`. Piso punteado, mira sobre el piso, metros en
  vivo por lado, cierre por imán. La foto del AR es el cuadro limpio desde 0.1.199 (un APK más
  viejo la guarda con su propio contorno y el número de cada lado, sin metros).
- **Métodos:** `ar` («AR», sin wincha, desde 0.1.187), `ar-app` («AR + wincha») y foto +
  wincha. La wincha es opcional desde 0.1.186.
- **Reglas** (`shared/src/arArea.ts`): área con la normal de Newell. Más de 3 % entre
  wincha y AR avisa («manda la wincha»); más de 15 % no guarda. Bloquean: menos de 3
  esquinas, lado < 10 cm, lados cruzados, pico < 10°, esquinas fuera del plano, pisos
  distintos, área fuera de 0,05–5 000 m². Entre ×50 y ×150 avisa «¿Escribiste centímetros?».
- **Lados con candado** (16/11, `shared/src/zoneAdjust.ts`): mínimos cuadrados con el
  error real del AR (σ 5 cm por esquina; wincha σ 2 mm + 0,05 %). Avisos `tape-bends`,
  `tape-short`; `tape-contradicts` no guarda.
- **Corregir después de guardar:** la zona manda `geometria` (`shared/src/zoneGeometry.ts`:
  `esquinas`, `lados`, `diagonales`). «Editar zona» recalcula con `zoneCorrectionOf`. La
  foto no lleva metros desde el 28/12 (ver «Foto solo con líneas y vértices»).
- Espesor: lecturas en chips, promedio entre 1 y 50 cm. Opcional: la zona es m² por defecto.

- **Medidas como capa (José 22–23/12, Aucallama; prototipo aprobado https://claude.ai/artifact/HkkUg7QPHLJdXcyu83coMF):**
  motor `shared/src/zonePhotoLayer.ts`. La zona viaja como capa (`ZonePhotoLayer`: esquinas en fracciones de
  la foto, el texto de cada lado, el resumen «Área · Perímetro · Esp. · m³», las coordenadas con 5 decimales y ±m,
  y los interruptores `mostrarMedidas` / `mostrarCoordenadas`). `layoutZoneLabels` pone cada píldora FUERA
  de la zona con línea guía, sin tapar el sello ni el logo. El campo `zone` del sello (`stampFieldsOf`) la
  lleva al server, que quema SOLO el contorno y las esquinas (ver «Foto solo con líneas y vértices»). En la
  APK `ZoneLayerPhoto` pinta además las píldoras y el panel del resumen (`zoneStampLines`, `zonePanelBox`),
  mide su caja para que ninguna píldora la tape, y la lupa de zoom es un ícono abajo a la derecha: eso queda
  en la pantalla, no en la foto. Portal: contrato propuesto
  a su sesión el 23/12 y acordado: dentro de `geometria` v1 (estricta), `foto { aspecto, esquinas, rotulos
  [{t, x, y, ax, ay}], resumen?, coordenadas? }` en fracciones de la foto FINAL, más `mostrarMedidas` y
  `mostrarCoordenadas`; tope 4 096 caracteres (si no cabe va sin capa y se queman los metros). Portal
  dibujaba píldoras, resumen y coordenadas sobre la foto `captura` de la zona (la foto del AR sube con
  `captura=true` cuando la capa entró en `geometria`); desde el 27/12 Portal no dibuja nada de la capa
  (su `AREA-ADICIONAL.as-is.md` §2.5) y la guarda como dato. `zoneBurnLabels` sigue dando el lugar de
  cada píldora para `foto.rotulos`. Prendido (`ZONE_LAYER_TO_PORTAL = true`) desde 211e564be (23/12).
- **Foto solo con líneas y vértices (José 28/12, IAA de Aucallama `6b2aff8ff41b9c15d2dfc063`: «te pedí
  que quitaras el chip con la medida en cm y sigue allí; solo deja las líneas y vértices»):** la foto que
  sube lleva el contorno y sus esquinas, y nada más: ni «1 · 1,34 m» por lado ni el recuadro «Área ·
  Perímetro». Las cifras viven en las tablas del informe y viajan como dato en `geometria` igual que antes
  (`lados`, `esquinas`, la capa). En el server `photoStamp.ts` quema la capa con `zoneOutlineSvg` (contorno
  y esquinas) sin mirar sus interruptores, y ya no tiene píldoras ni paneles; `stampAsked.ts` ignora los
  `labels` y `panel` que todavía manda un APK anterior a la capa (≤ 0.1.198). En la APK `zoneStampLayer`
  apaga medidas, coordenadas y resumen siempre, y una foto sin capa sube sin rótulos (`withShotLabels`
  borrado). Lo arregla el server para TODOS los APK desde su deploy; la OTA alinea la pantalla. Límites:
  las fotos ya subidas conservan sus cifras (la evidencia no se re-edita); un APK ≤ 0.1.198 guarda su
  cuadro con su propio contorno y el NÚMERO de cada lado (`shotLabelsOf` de `MeasureRenderer.kt`, nativo),
  que solo se quita actualizando a 0.1.199. Sello de abajo (hora, fecha, lugar) sin cambios.
- **Mover esquinas y wincha en la píldora (José 23/12, prototipo v7 aprobado):** en la zona recién medida,
  «Mover esquinas» (fila de `LayerSwitches`) congela el encuadre y la esquina sigue al dedo 1 a 1 desde donde se
  agarró, con lupa ×3 encima; el scroll se detiene mientras tanto. La esquina cae al piso por la homografía
  foto → piso que fijan las propias esquinas del AR (`shared/src/zoneCornerMove.ts`: `floorMapOf`, afín con 3
  esquinas, DLT por mínimos cuadrados con 4 o más; `movedZoneCorner` rechaza fuera de la foto o detrás del
  horizonte) y el área, los lados y la capa se recalculan (`useMovableZone` en `ArZoneScreen.tsx`). Una zona
  guardada no mueve esquinas: su foto de Drive ya lleva el contorno quemado. Cada píldora es un botón que abre
  la wincha de su lado; la píldora con wincha lleva el borde del acento. Si una píldora no tiene lugar libre, va
  donde menos tapa (el panel y los botones pesan doble), nunca encima del resumen.
- **One UI y tema Obrix (José 23/12: «que use One UI y el tema de Obrix»):** las pantallas de la zona (AR,
  editar, foto + wincha, lista) usan secciones One UI: título en minúscula y gris sobre una tarjeta redonda (26)
  sin borde (`ZoneSection`, `ZoneCardTitle`), campos rellenos (`ZONE_FIELD_CLASS`), interruptores como filas de
  `FormCard`, etiquetas en píldora sin mayúsculas. El contorno y las esquinas de la capa usan
  `primary-brand` del tema (antes un lila fijo). En la PWA, `AreasWeb.tsx` pasa a las mismas tarjetas de 26.
  El botón principal de cada pantalla es el `Cta` tinta de One UI (grafito en claro, blanco en oscuro, como en
  los chats; `ZoneBottomAction`), igual «Listo» de la wincha, «Medir área» y «Abrir ajustes»; «Foto / Plano»
  marca la elegida en tinta. El lila queda solo para acentos (iconos, interruptores, contorno). José 23/12:
  «¿el botón lila es el tema de Obrix?».
- **Marcar donde se toca (José 23/12: «doy click o toco un punto y se marca otro punto»):** antes el toque
  en la cámara marcaba bajo la mira del centro, no bajo el dedo. Ahora `ar-tocar` es un responder
  (`useTouchMarking` en `ArMeasureScreen.tsx`): un toque rápido llama `addCornerAt(x, y)` (dp → px en
  `ArMeasureView.pixelsOf`) y el nativo hace el hit test en ESE punto (`aimOf(..., at)`, `rayOf` para el
  piso extendido) y ancla la esquina ahí sin promedio. Mantener 200 ms llama `holdAt`: la mira sigue al
  dedo y `LoupeOverlay.kt` dibuja una lupa (132 dp, ×2,6, cruz en el punto) arriba del dedo; al soltar
  marca ahí. Un dedo que se desliza más de 10 dp antes no marca. El botón «+» sigue marcando en la mira.
  Un APK sin `addCornerAt` marca en la mira (JS por OTA no rompe).
- **Más rápido:** escaneo previo de 0,5 m² (antes 1, `AR_SCAN_AREA_M2` y `SCAN_AREA_M2`); ángulo recto
  (`squareOf`: ±5° y solo si mueve el punto < 6 dp, `square` en el cuadro, guía «Ángulo recto · toca para
  marcar»); cierre solo al reposar 650 ms en la esquina 1 (`useDwellClose`, anillo `ar-cierre-solo`), y
  tras cerrar la foto se toma sola a los 600 ms (`closeAndShoot`), sin «Listo».
- **Foto limpia:** `FrameShot.save` lee el cuadro ANTES del trazo cuando hay `Read`; la lectura dice
  `clean: true`. Con foto limpia `ArZoneScreen` arma la capa (`layerCornersOf` + `zoneSideTexts` +
  `zoneSummaryLine` + `zoneCoordsLine`) y la manda con `withZoneLayer`; `ArPlanCard` la muestra con
  `ZoneLayerPhoto.tsx` (caja de 320 abierta en la zona, «Acercar a la zona» / «Ver foto completa»,
  contorno siempre, píldoras fuera) y `LayerSwitches` («Mostrar medidas», «Coordenadas»; desde el 28/12
  son de la pantalla: su nota dice «La foto del informe lleva solo el contorno y sus esquinas; las medidas
  van en las tablas»).
- **Editar zona:** el espesor y el resultado (m², m³) van primero, arriba de la foto (José 23/12: «¿dónde
  edito para agregar el espesor y ver los m³?»); la foto guardada mide hasta 300 de alto.
- **Pendiente:** ninguno de la foto. Las fotos guardadas antes del 28/12 traen los metros quemados.

**Web/PWA** (`web/src/spaces/clients/areas/AreasWeb.tsx`):
- Banner la-11 «Se mide en el APK». «Abrir en el APK» es un `intent:` de Android que abre
  la app en su inicio; si no está, va a LilaStore (`measureInApkLinks`). En un iPhone dice
  «Mide desde un teléfono Android con el APK de Lilachat» y no ofrece instalar.
- Debajo: total, áreas y fotos, que se ven y se quitan. Se borró `AreaMeasureWeb`.
- Web ancha: IAA nace en el editor 2.0 de Portal (desde 15/11).

**Server:** `server/src/bots/areaForms.ts`, kinds `area_create`, `area_remove`,
`area_edit` → `registrar_area_adicional` (`crear`, `quitar`, `editar`). `ar-app` solo con
`source: 'apk'`. Las fotos van con el ticket que Portal devuelve en `data.upload` (30 min).
La foto del AR se reenvía sellada con su contorno y esquinas, sin rótulos (28/12).

**Shared:** `additionalArea.ts`, `areaMeasure.ts`, `arArea.ts`, `photoArea.ts`,
`zoneAdjust.ts`, `zoneGeometry.ts`, `formFilesWrite.ts`.

**Dependencias:** Portal (herramientas, PDF «INFORME DE AREA ADICIONAL», método `ar`
desde 6d1a71f6, geometría desde 30792e53). Agentes: `geometria` admite hasta 4 096
caracteres (7916351), la única excepción al tope de 200.

### 2.3 Versiones del APK de esta etapa

| Versión | Fecha | Qué trajo |
| --- | --- | --- |
| 0.1.184 (185) | 15/11 | AR + wincha (la-02, la-03, la-07) |
| 0.1.185–0.1.186 | 15/11 | AR v2 tras la prueba de José; wincha opcional |
| 0.1.187 (188) | 15/11 | AR como la app de referencia (ARPlan 3D); método `ar` |
| 0.1.188 (189) | 15/11 | Esquinas de la foto del AR del mismo cuadro |
| 0.1.189 (190) | 16/11 | Versión actual de `app/app.json` (cambio de push) |

## 3. Diferencias APK vs web

| Tema | Web ancha | PWA angosta | APK |
| --- | --- | --- | --- |
| Medir una zona IAA | No: editor 2.0 de Portal | No: banner la-11 | AR, AR + wincha o foto + wincha |
| Editar zona con geometría | No | No | Sí (la-06) |
| Visita: Marcar punto | Con mapa y «GPS activo» | Igual que la web | Sin mapa ni pastilla «GPS activo» (verificado: `MarkPointSheet.tsx`) |
| Visita: Entrevista | lv03 propia | lv03 propia | Formulario genérico de la sección (`openSection('entrevista')`) |
| Croquis | `iframe` | `iframe` | WebView en Modal |

## 4. Historia reciente

- **17/12** · Web en el teléfono: «Atrás» cierra el punto, la entrevista y la visita, de a uno. Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».
  - Con algo escrito o tomado sin guardar, salir (Atrás, Escape, la × o tocar fuera) pregunta «¿Descartar lo que escribiste?» al marcar un punto.

- **11/11** IAA en iPhone con Medición de Apple, guiado (opción B, apagado hasta Portal).
- **12/11** IAA abre en la web con «Quitar área».
- **14/11** Visita técnica: motor puro, puerta del server, lv01–lv03 en web y APK,
  tarjeta lv01 auditada dos veces, croquis en web y APK, `visita.deleted`. Estudio de
  IAA (§20) y diseños la-01…la-10.
- **15/11** La PWA ya no mide (la-11). APK mide con foto + wincha (la-01, la-05) y con AR
  (la-02, la-03, la-07). Cinco APK en el día tras las pruebas de José en su teléfono.
  Editar y borrar zona (la-06). «Ver PDF» del IAA publicado.
- **16/11** Geometría a Portal; lados con candado y diagonales; corregir una zona AR
  guardada con la wincha (E2E en el emulador, OTA 5a18adca).
- **20/11** El ⚡ del espacio en el APK abre «Datos» de la visita nueva, como la web.
- **28/12** La foto de la zona AR sube solo con el contorno y sus esquinas: sin metros por lado ni
  recuadro de área y perímetro, en el server para todo APK y en la APK por OTA.

## 5. Diseños de Stitch relacionados

El inventario dice «sin implementar» en todas las la-*: está desactualizado (escrito el
14/11). Estado según el código:

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| lv01 tarjeta de la visita | Implementado web y APK | `VisitCardBlocks.tsx` (los dos), auditoría `lv01-visita-chat.md` |
| lv02 marcar punto | Web implementado; APK **parcial** (sin mapa, sin «Mover») | `MarkPointWeb.tsx`, `MarkPointSheet.tsx` |
| lv03 entrevista | Web implementado; APK **parcial** (formulario genérico) | `VisitInterviewWeb.tsx`; no existe `VisitInterview.tsx` en el APK |
| lv04 | No implementado; la franja sigue oculta | `SITE_VISIT_SCREENS_READY = false` |
| la-01 lista IAA | Implementado APK | `AreasScreen.tsx` |
| la-02 medir con AR | Implementado APK | `ArMeasureScreen.tsx` |
| la-03 wincha y espesor | Implementado APK | `ZoneSides.tsx`, `TapeKeypad.tsx` |
| la-04 PWA con lienzo | Reemplazado por la-11 | `AreasWeb.tsx` |
| la-05 foto + wincha | Implementado APK | `PhotoMeasureScreen.tsx` |
| la-06 editar zona | Implementado APK | `ZoneEditScreen.tsx` |
| la-07 sin cámara o sin AR | Implementado APK | `ArUnavailable.tsx` |
| la-08 revisar y enviar | **No implementado** | sin referencia en código |
| la-09 zonas en el mapa de obra | **No implementado** | sin referencia en código |
| la-10 editor de croquis del IAA | **No implementado** en Lilachat | sin referencia en código |
| la-11 «Se mide en el APK» | Implementado web | `AreasWeb.tsx` |

## 6. Pendientes y deuda conocida

- **AR sin verificar en un teléfono** contra una wincha real, la pantalla de diagonales
  y que los rótulos caigan sobre el lado (según spec §14). El emulador ARM no corre
  ARCore (SIGILL en `libarcore_c.so`).
- **Reaprobación:** cambiar la entrada de `registrar_area_adicional` da 502 hasta que
  José reaprueba en Agentes (según spec, 16/11).
- **Portal:** quitar el espesor vacía `volumen` pero deja otro dato (según spec §14);
  si Portal corrige el área de una zona AR, la foto conserva el área vieja.
- **IAA sin hacer** (según spec §20): publicar desde Lilachat (Portal responde
  `unsupported`), `observaciones` por zona, textos, firmas, cola sin red, fotos después
  de que vence el boleto.
- **Visita:** el APK no tiene lv02 al día ni lv03 propia (verificado en código). La
  franja del chat sigue oculta. Un error de un campo que el formulario no muestra no se ve.
- **Foto suelta con video/varios archivos (23/11):** sin `VisitEvidenceSheet.tsx` en el
  canal de informes (el ⚡ y la tarjeta lv01 ya la usan); sin test de render en ninguna
  plataforma (mismo hueco que el resto de `app/src/spaces/visits/`); sin E2E en el
  Chrome real todavía.
- **Visita en escritorio** por el editor 2.0 de Portal: no verificado.
- Aviso global «Tienes un área a medio guardar» si iOS reinicia Lilachat: no hecho
  (según spec §14, opción B ya retirada).

## 7. Pruebas

- **Shared:** `siteVisit.test.ts`, `visitFlow.test.ts`, `visitScreen.test.ts`,
  `visitInterview.test.ts`, `visitCard.test.ts`, `additionalArea.test.ts`,
  `areaMeasure.test.ts`, `arArea.test.ts`, `photoArea.test.ts`, `zoneAdjust.test.ts`
  (simulación de ~20 000 zonas por caso), `zoneGeometry.test.ts`.
- **Server:** `bots/siteVisitDoor.test.ts` (11), `bots/areaForms.test.ts`.
- **Web:** `VisitScreenWeb.test.tsx`, `VisitInterviewWeb.test.tsx`,
  `clients/areas/AreasWeb.test.tsx`.
- **APK:** sin tests de render de visitas ni de áreas (verificado: no hay `*.test.*` en
  `app/src/spaces/visits/` ni en `app/src/spaces/clients/areas/`).
- **Maestro:** no hay flujo de visita ni de IAA (verificado).
- **E2E documentados:** web VIS-2026-0073, APK VIS-2026-0075/0077/0078 (14/11); IAA en
  el emulador solo por foto + wincha y por «Editar zona» (TES-IAA, 16/11).
- **Foto de la zona AR (28/12):** `scripts/e2eAreaPhoto.ts` contra el arnés (`E2E_OUT_DIR=… npx tsx
  scripts/e2e-dali.ts`): manda por el `POST /api/stamped-forward` real una foto base, una con la capa
  (APK 0.1.199) y una con `labels` y `panel` (APK viejo); el boleto IAA del arnés (`e2eArea.ts`) guarda
  cada archivo en `<E2E_OUT_DIR>/iaa/` y el script exige el contorno quemado y nada donde iban píldoras y
  panel. En verde el 28/12; la foto se miró. El AR no corre en el emulador ARM (ver §6), así que la
  captura en sí no tiene E2E en el emulador. Tests: `photoStamp.test.ts` y `stampedForward.test.ts`
  (server), `zonePhotoLayer.test.ts` (shared).

- **20/11** · lv02: el chip de la foto del punto dice la hora de la lectura y la precisión, «09:58 · GPS ±4 m»
  (`pointGpsChip`, hora de Lima), en web y APK.
- **23/11** · Portal amplió el ticket de la foto suelta (video, 50 MB, un ticket para
  varios POST, `clientUploadId`). Lilachat: `VISIT_MEDIA_TYPE` acepta los cuatro mimes
  de video; web reabre la cámara sola (con su galería y FOTO/VIDEO ya propios); APK
  suma `VisitEvidenceSheet.tsx` (foto/video/galería). Marcar un punto no cambió.
  `cifras.videos` (Portal, conteo de la visita y sus puntos, omitido en 0) se lee en
  `VisitFigures.videos` y se muestra junto a «Fotos» como «3 · 1 video»
  (`visitPhotosLabel`, web y APK).

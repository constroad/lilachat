# As-is · Chat: visor de planos CAD

## 1. Qué es

Un visor de solo lectura para los planos DWG y DXF que llegan a un chat, un canal, un hilo, el canal de un grupo de
WhatsApp (espacio de Dali) y la pestaña «WhatsApp» de un canal de cliente. Nació el 29/12/2026 de José: «Si toco un
elemento, ¿no tengo detalle de él?». Antes, tocar un plano solo abría su PDF.

Se mueve y se hace zoom sobre el plano entero, se prenden y apagan capas, se mide entre dos puntos, se cambia el fondo
y se toca un elemento para ver su detalle. El PDF sigue igual: el chip «Convertir a PDF» y el botón de la barra.
Prototipo: `visor-cad/index.html` (scratchpad de la sesión del 29/12; no está en el repo).

## 2. Qué hace hoy

### Server (`server/src/officePdf/`, `server/src/officePdfRoutes.ts`, `server/src/bots/clientWhatsappPdf.ts`)

- **Rutas.** `GET /api/chats/:chatId/files/:seq/plan` (miembro del chat, solo DWG o DXF, nunca en un chat secreto) y
  `GET /api/workspaces/:id/clients/:clientId/whatsapp/files/:messageId/plan` (la pestaña «WhatsApp»). Mismas reglas
  que el PDF: tope de tamaño, 10 conversiones por minuto por persona compartidas con el PDF, la misma cola de una a la
  vez, 202 con `Retry-After: 2` si tarda más de 8 s. Otro archivo da 404; un archivo que no es plano, 415.
- **Respuesta.** JSON en gzip tal como se guarda (`Content-Encoding: gzip`); si el cliente no acepta gzip, se
  descomprime. Copia en `<tmp>/obrix-office-pdf/` con su propia versión (`PLAN_CACHE_VERSION = 'plan-3'`, que
  subió el 30/12 con el encuadre nuevo; `.plan.json.gz`), 7 días.
- **El Python.** `cadReadScript.ts` es la lectura que comparten el PDF y el visor (reparar, `recover`, encuadre,
  medir). `cadDrawScript.ts` la usa para el SVG del PDF (salida sin cambios). `cadPlanScript.ts` + `cadPlanGeometry.ts`
  arman el modelo: el `Frontend` de dibujo de ezdxf con un backend propio que junta trazos por capa y color.
  Los bloques salen explotados; las capas apagadas se dibujan igual, marcadas `on: false`.
- **El modelo** (`shared/src/plan/planModel.ts`, versión 1):
  - Coordenadas enteras: el lado largo del encuadre mide 2^20; `y` hacia abajo; `scale` y `origin` vuelven al dibujo.
  - `layers`: nombre, color, cuántos elementos, prendida o no (tabla de capas: apagada o congelada).
  - `strokes` y `fills`: trazos `d` de SVG por capa y color, en trozos de 200 000 caracteres. Un sombreado de más de
    4000 puntos va como contorno. Opacidad: sólido 0,85, patrón 0,3.
  - `texts`: posición, tamaño, giro y texto. Hasta 30 000.
  - `hits`: un registro por elemento de primer nivel, con su caja, su capa y lo que muestra al tocarlo. Hasta 50 000
    (los más cercanos al centro del encuadre).
  - `snaps`: vértices para medir, sin repetir, en una grilla de 2^14, hasta 60 000.
  - `units`: el `$INSUNITS` del archivo. mm, cm y m se muestran en metros; sin unidad, el número solo.
- **Qué muestra al tocar** (`shared/src/plan/planDetail.ts`), siempre con «Capa X»:
  - Línea, elipse y curva: largo.
  - Polilínea: largo y vértices; cerrada, perímetro y área (los arcos de la polilínea cuentan).
  - Arco: radio, largo y ángulo. Círculo: radio, diámetro, perímetro y área.
  - Texto y texto de párrafo: el contenido y la altura.
  - Bloque: su nombre y sus atributos (o «Sin atributos»).
  - Cota: el tipo (lineal, alineada, angular, diámetro, radio, coordenada), la medida y el texto si lo cambiaron.
  - Sombreado: área y patrón; relleno sólido, el área.
  - Directriz: su texto. Punto: X e Y.
- **Medido** (Mac de desarrollo, cargada):
  - 35 560 entidades (10,5 MB de DXF, como el plano de José): 15 s, 579 MB de memoria, modelo de 7,2 MB (871 KB en
    gzip).
  - 200 000 entidades (60 MB de DXF): 79 s, 1,48 GB de memoria, modelo de 18,1 MB (2,2 MB en gzip); quedan 50 000
    registros de detalle y 30 000 textos. El tope del paso es 240 s (`CAD_ENGINE_TIMEOUT_MS`).
  - Planos sintéticos de `make_cad_fixtures.py`, medidos con `/usr/bin/time -l` el 29/12.
- **Errores.** Plano vacío: 422 «Este plano no tiene nada que dibujar.». No se pudo leer: 422 «No se pudo abrir este
  plano aquí. Ábrelo con otra app.». En el log, `[cad-plan] conversion failed: …`.

### Shared (`shared/src/plan/`)

Motores puros que usan la web y la página del APK: `planModel` (validar el modelo), `planCamera` (encuadre, zoom en
un punto, pellizco, animación), `planHits` (grilla, elemento tocado, imán a vértices), `planMeasure`,
`planUnits` (números con espacio fino, «−», m y m²), `planColors` (tinta según el fondo), `planDetail`,
`planBridge` (mensajes APK ↔ página, el modelo en trozos de 256 K caracteres) y `planLoad` (reintentos de 202,
línea «Plano CAD · 19.7 KB · hoy 08:40»). Textos en `CAD_PLAN_TEXT` (`officeDocs.ts`).

### Web/PWA (`web/src/plan/`)

- `PlanViewer.tsx`: barra (volver, nombre, «Plano CAD · tamaño · hora», «Solo lectura», «Convertir a PDF»,
  descargar), lienzo, aviso. `PlanCanvas.tsx`: herramientas flotantes (Ajustar, Capas, Medir, Fondo), tarjeta de
  detalle, tarjeta de medida (distancia, ΔX, ΔY), chip de zoom y coordenadas con el mouse.
- `stage/`: el plano es un SVG con `viewBox` como cámara. Al mover o pellizcar se mueve el SVG con `transform`
  (compositor) y se vuelve a dibujar al soltar, o si el corrimiento pasa del 35 %. Chrome limita el `font-size` a
  5000 px: cada texto va a tamaño 100 con una `matrix`. Los textos de menos de ~3 px no se dibujan.
- Capas: hoja inferior en el celular, panel al costado desde 900 px. «Mostrar todas».
- Al abrir, las capas suben escalonadas y la cámara se acomoda; con movimiento reducido, nada se mueve.
- `PlanViewerWeb.tsx`: pide el modelo, espera los 202 (24 intentos), «Atrás» y Escape cierran por pasos.
  `ChatPlanViewerWeb.tsx` en `ConversacionConAcciones`; `ClientWhatsappWeb` en la pestaña «WhatsApp».
- Tocar el archivo abre el visor; el chip «Convertir a PDF» sigue abriendo el PDF.

### APK (`app/src/chat/plan/`)

- `PlanViewerScreen.tsx`: un `Modal` de ventana entera (`fullWindow`: en la tablet no queda en el panel del chat; el
  plano necesita el espacio) con un `WebView` que corre el mismo visor de la web. La página es un solo HTML
  sellado (`generated/planViewerPage.ts`, ~208 KB), hecho con `node web/scripts/build-plan-page.mjs` (Vite,
  `web/vite.plan.config.ts`, `webview/planPage.tsx`). CSP `default-src 'none'`, `originWhitelist` solo
  `about:blank`, sin acceso a archivos ni ventanas nuevas.
- El APK baja el modelo (`usePlanModel.ts`) y lo pasa a la página en trozos por `injectJavaScript`. La página avisa
  `ready`, `shown`, `close`, `convert`, `download`, `outside` y `retry`.
- **Por qué WebView y no react-native-svg:** con react-native-svg cada cuadro del gesto vuelve a dibujar todos los
  trazos en el hilo de la UI, y un plano de José son millones de caracteres de trazo y miles de textos. En la
  WebView el gesto mueve una imagen ya dibujada (compositor) y el costo no depende del tamaño del plano. Es una sola
  implementación con la web. `react-native-webview` ya estaba en el APK: **no hay módulo nativo nuevo**, sale por OTA.
- `planPageFresh.test.ts` (web) falla si cambió el visor y no se volvió a generar la página.
- Lo abren `usePdfViewer` (chat, canal, hilo), `useFileViewer` y `ClientWhatsapp` (pestaña «WhatsApp»).

### Dónde no se publica

En el canal de un grupo de WhatsApp y en la pestaña «WhatsApp», «Convertir a PDF» solo abre el PDF: nunca lo publica
(lo que se publica ahí le llega al cliente). Es la misma regla del chip (`chat-medios-y-archivos.md`).

### La tarjeta del plano en el chat (29/12, José: «se ve feo… con imagen rota»; prototipo `cad-card`)

- **Dónde:** chat, hilo, canal del grupo de WhatsApp y pestaña «WhatsApp» (antes la pestaña mostraba una imagen rota).
  Web: `web/src/chat/cad/CadFileCardWeb.tsx` (desde `DocumentInBubbleWeb` y `WhatsappGroupWeb`). APK:
  `app/src/chat/cad/CadFileCard.tsx` (desde `TarjetaDeArchivo › FileCard` con `CadInChat`, y `WhatsappGroup`).
  En un chat secreto sigue la tarjeta de archivo de siempre (el server no ve sus archivos).
- **Vista previa 16:10** del plano real, hecha en el server (`server/src/officePdf/cadThumb.ts`): sale del mismo
  modelo del visor (misma lectura, reparación y encuadre), con las capas prendidas, trazos y rellenos, sin textos;
  una WebP de 640×400 por fondo (oscuro y claro, con los `--plan-*` de los tokens) y la versión de AutoCAD leída de
  los primeros bytes (DWG: `AC1032` = AutoCAD 2018…; DXF: `$ACADVER`). Copia `.thumb.json` de 7 días
  (`THUMB_CACHE_VERSION = 'thumb-1'`). Rutas: `GET /api/chats/:chatId/files/:seq/plan-thumb` y
  `GET …/whatsapp/files/:messageId/plan-thumb`, con la puerta de `/plan`; responden JSON con las imágenes como
  `data:image/webp` (el APK y la web no necesitan cabeceras en la imagen). La vista previa no gasta las conversiones
  por minuto de la persona (cada tarjeta en pantalla la pide), pero pasa por la misma cola. En la web se pide al
  entrar la tarjeta en pantalla.
- **Diseño A (30/12, José eligió «A · como WhatsApp» entre tres; prototipo `cad-card-v2`).** Arriba la vista previa,
  después la fila del archivo y abajo dos acciones de texto. Lo que dice cada estado vive en `shared/src/cadCard.ts`
  (`cadPreviewTextOf`, `cadPdfButtonOf`, `cadMenuItemsOf`, `cadMoreTriggersOf`, `cadCardMeta`, `cadSheetMetaOf`; con
  test).
- **Vista previa:** radio 16, 16:10, el plano sobre su «papel» y una línea de 1 px por dentro (`outline` al 15 %).
  Tocarla abre el visor. Estados: preparando (brillo que pasa y «Preparando vista previa…», hasta 24 reintentos del
  202; quieto con movimiento reducido), lista (la imagen del tema) y sin vista previa (ícono de archivo y «Vista
  previa no disponible»). Nunca una imagen rota. Ya no lleva la insignia «DWG» ni la píldora «Ver plano» encima.
- **Fila del archivo** (mín. 56): el ícono de documento con la esquina doblada y «DWG/DXF» dentro (34×40), el nombre
  en una línea (14, seminegrita, con «…»), debajo «20 KB · AutoCAD 2000» y la hora con los checks si es mío. La hora
  de la burbuja pasa a esa fila: APK `MessageRow` la da por `CadCardTimeContext` (`cad/CadInChat.tsx`) y no dibuja su
  renglón; web `BurbujaDeMensaje` la pasa como `overlay` y no la pone al pie. Con texto, la hora sigue en el texto.
  En la pestaña «WhatsApp» la fecha del grupo también va en la fila. Al final, el chevron «Más opciones» (36×44); en
  la web con mouse solo se ve al pasar o con foco.
- **Acciones:** «Ver plano» (ojo, acento) y el PDF, mitad y mitad, con una línea fina arriba y otra entre las dos,
  hasta los bordes de la burbuja. PDF: «Convertir a PDF» en un chat (publica el PDF como respuesta; «Convirtiendo…»
  con el giro mientras trabaja, sin segundo toque) y «Ver como PDF» en el canal del grupo de WhatsApp y en la
  pestaña. La nota «El PDF solo se ve aquí…» se quitó: el diseño A no la tiene.
- **Más opciones:** el chevron; en el APK también una pulsación larga donde no selecciona el mensaje (pestaña
  «WhatsApp»; en un chat la pulsación larga sigue seleccionando, para responder, borrar o destacar); en la web también
  el clic derecho (el menú sale junto al chevron). APK: hoja con el archivo arriba («Plano CAD · tamaño · AutoCAD»).
  Filas: «Descargar original (.dwg)», «Abrir con otra app» (solo APK: la web no tiene con qué abrirlo) y «Reenviar»
  (chat; nunca en la pestaña). «Ver PDF» cuando el PDF ya está hecho no existe: la app no sabe si un plano ya tiene
  su PDF publicado.
- **En el teléfono:** en la web la burbuja del plano toma la fila (`phoneWide`, como una tarjeta), para que «Convertir
  a PDF» entre entero. En la pestaña «WhatsApp» del APK la tarjeta usa el 72 % del ancho (`TAB_SHARE_OF_SCREEN`):
  con el 80 % se salía de la burbuja (84 % con 12 de margen).
- **Tinta de la burbuja:** en la mía (grafito en claro, blanca en oscuro) todo va con `on-burbuja-propia`: «Ver plano»
  también, y las líneas al 15 %; el violeta no se lee sobre grafito ni sobre blanco. En la ajena y en la pestaña
  «Ver plano» va con el acento (`primary`), las líneas con `outline` al 20 % y el ícono con `on-burbuja-ajena`. APK:
  `cad/cadCardInks.ts` (con test); web: `INKS` en `CadFileCardWeb.tsx`. Sin hex.
- Ids para E2E: `plano-tarjeta-<id>`, `-abrir-`, `-ver-`, `-pdf-`, `-mas-`, `-fila-` (web), `-acciones-` (web),
  `-extension-`, `-meta-`, la hoja `plano-tarjeta-opciones` y sus filas `plano-tarjeta-descargar|otra-app|reenviar`.

## 3. Diferencias APK vs web

- El APK dibuja dentro de una WebView; la web, en la página. El visor es el mismo código.
- En el error, el APK ofrece «Abrir con otra app» (el «Abrir» del archivo); la web, «Descargar el original».

## 4. Historia reciente

- 29/12/2026: primera versión (este archivo).
- 30/12/2026: tarjeta del plano con el diseño A (APK y web). E2E: web 1280 y 390 (táctil), claro y oscuro, mía,
  ajena y pestaña, con preparando y sin vista previa; APK `client-whatsapp-cad.yaml` (amplía el menú «Más
  opciones» del chat y de la pestaña) verde en tablet apaisada (oscuro), vertical (claro) y teléfono 1080×2340.

## 5. Pendientes y deuda conocida

- La página del APK se genera a mano (`build-plan-page.mjs`); el test de frescura lo recuerda.
- Un plano con más de 50 000 elementos solo da detalle de los 50 000 más cercanos al centro.

## 6. Pruebas

- **Server:** `officePdf/cadThumb.test.ts` (dibujo 16:10, WebP real, sin imagen si no se dibuja), `officePdf/cadPlan.test.ts` (herramientas reales; `visor-entidades.dxf` y `vacio.dxf` en
  `fixtures/`, hechos con `make_cad_fixtures.py`; escala con `CAD_SCALE_ENTITIES=35560`), `officePdfService.test.ts`,
  `officePdfRoutes.test.ts`, `bots/clientWhatsappPdf.test.ts`.
- **Shared:** `plan/planDetail`, `plan/planEngines`, `plan/planModel`, `plan/planLoad`, `cadCard` (versión, línea,
  respuesta del server, botón del PDF).
- **Web:** `plan/PlanViewer.test.tsx` (estados, barra, capas, tocar una línea), `plan/planPageFresh.test.ts`,
  `chat/cad/CadFileCardWeb.test.tsx` (vista, sin vista, «Convirtiendo…», hora en la fila, clic derecho, tintas).
- **APK unitario:** `chat/cad/cadCardInks.test.ts`.
- **APK:** `chat/plan/planSource.test.ts`.
- **E2E web (29/12, Playwright sin ventana contra el arnés):** escritorio 1280×800 y celular 390×844. Plano del
  chat: panel de capas, tocar un círculo, medir (distancia y ΔX/ΔY), una capa apagada («Capas · 3 de 4»), fondo
  claro, zoom con la rueda; «Convertir a PDF» desde la barra dejó «Planta típica.pdf» en el chat. Canal del grupo
  «OBRA QA · grupo»: el PDF solo se abre, nada se publica; Escape cierra primero el PDF y luego el visor. Pestaña
  «WhatsApp» con «Cortes.dxf» (`visor-entidades.dxf`): el detalle de texto, texto de párrafo, bloque con atributo,
  cota, sombreado, relleno sólido, elipse, arco y polilínea cerrada; el error con «Descargar el original».
- **E2E APK:** `app/.maestro/plan-viewer.yaml` en `lilarte-tablet` (debug `com.lilachat.app.e2e` con Metro propio):
  abrir, doble toque y «Ajustar», capa apagada y prendida, detalle de «PLANTA TIPICA», medida, fondo, girar a
  vertical (el visor sigue y vuelve a encuadrar; capas en hoja inferior) y «Convertir a PDF» publicado en el chat.
  Maestro no pellizca: el pellizco queda en las pruebas de `planCamera`. El aviso del visor no está en el árbol de
  accesibilidad: el flujo espera el PDF en el chat.

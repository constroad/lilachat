# Mapa de la obra: rediseño del prototipo (José 30/12)

> AS-IS. El prototipo que José aprobó el 30/12/2026 («ok implementa el prototipo en el APK y la web»):
> https://claude.ai/artifact/KToiaBzbGHLPuGR1i8CQx2 (One UI, teléfono, tablet y escritorio). Este archivo dice qué
> de ese prototipo ya está en la app y qué falta. El mapa de antes sigue en `obra-mapa.md` (lleno: no crece),
> las etapas y «Capas» en `obra-mapa-etapas-y-capas.md`, «Seguirme» y el mapa sin señal en `obra-mapa-campo.md`.

## Hecho

### Gibas, buzones y postes con su icono (30/12)

José: «por qué no se ven los iconos del toolbar, veo un chip y letra, no debería ser así». Cada elemento del
croquis de Portal se dibuja como en Portal: ficha blanca de 27 px con aro de su color y, adentro, su glifo en ese
color (antes, un punto). Los glifos son los trazos de Portal (`MAP_MARK_ELEMENT_GLYPHS`): la giba es el rombo de
advertencia MTC P-33 con el perfil del rompemuelle, el buzón un círculo con cruz, la bocacalle la T con sus
esquinas redondeadas, etc.

- `shared/src/workMapMarks.ts`: `markGlyphPath`, `markIconId` (`mark-<tipo>`; uno desconocido es `mark-otro`),
  `markGlyphSvg(tipo, px)` y `MARK_GLYPH_LAYOUT` (capa de símbolos, `icon-size` 0,36 sobre imágenes de 48 px).
  Cada punto de `mapMarkCollection` lleva `icon`. Test en `workMapMarks.test.ts`.
- APK: `scripts/mark-glyphs.mts` hace los PNG de `app/assets/map/marks/` con el SVG de `markGlyphSvg` (sharp de
  Portal, como `iconos-de-la-app.mts`); `WorkMapSurface` los registra en `<Images>` junto a los de fotos.
- Web: `web/src/spaces/clients/workMap/markGlyphsWeb.ts` decodifica el SVG una vez por página y lo agrega al mapa;
  al cambiar de tema el estilo se rehace y `styleimagemissing` los vuelve a poner.

### Tarjeta de abajo: carrusel de trabajos (30/12)

José: «no es intuitivo cambiar entre partidas o trabajos como imprimación, asfalto, fresado; tengo que dar click al
botón cambiar». Los chips de trabajo de arriba se van; la tarjeta de abajo es un carrusel con una tarjeta por
trabajo (nombre, «20 169 de 20 383 m²», % y barra en su color). En el teléfono se desliza (encaja una por vez y la
siguiente asoma), con ‹ › y puntos, y dice «Trabajo 1 de 2 · desliza para cambiar»; la que queda a la vista pinta el
mapa. En tablet y escritorio (panel al costado) es una lista: un toque elige, la elegida con borde de marca. Debajo,
las dos acciones del día: «Recorrer obra» (José 30/12: «modo campo» no decía que es el recorrido tipo Google
Earth; icono de pasos; por ahora abre el mapa a pantalla completa con «Seguirme») y «Registrar
avance» (el mismo flujo de antes; el «⋯» no lo repite). Un trabajo sin calles (Movilización) no tiene tarjeta.

- `shared/src/workCarousel.ts`: `workCarouselOf`, `carouselHeader`, `carouselNext`, `CARD_ACTIONS`. Test al lado.
- APK `WorkCarousel.tsx` (FlatList con `snapToInterval`, `CardActions`, `useWorkCards`); `LayerSheet` recibe
  `carousel` y `actions`; `WorkMapBoard` ya no pasa `LayerChips` a `MapTop` cuando hay carrusel.
- Web `WorkCarousel.tsx` (scroll-snap) con su test; mismos cambios en `LayerSheet` y `WorkMapBoard`.
- testID: `mapa-carrusel`, `mapa-carrusel-titulo`, `mapa-carrusel-tira`, `mapa-tarjeta-<id>`, `mapa-carrusel-anterior|siguiente`,
  `mapa-recorrer`; «Registrar avance» sigue siendo `capa-registrar`. «Seguirme» usa la mira de «Mi ubicación»
  (antes una flecha, que José leyó como puntero o «compartir»), en el APK y en la web.
- Probado en la web contra el arnés con el mapa real de COPSAC (Chrome, 412 px y ancho): en el teléfono la flecha
  pasa a «Trabajo 2 de 2» y la tira se desliza; en ancho, lista a la derecha. El APK falta en el emulador.

### «Recorrido»: lo que abre «Recorrer obra» (30/12)

- Pantalla completa que ya abre siguiéndola (`followFirst`): punto con ±N m y rumbo, chip «Tramo 3 · 1+254 · a 2 m
  del eje», barra de arriba con «‹ Avance» (`recorrido-volver`), «Recorrido» y «Mapa guardado» si el mapa base está
  en el teléfono; en el APK además «N por enviar» mientras la cola tiene marcas.
- «Marcar aquí» (`recorrido-marcar`) va sobre el chip, solo para quien edita el mapa, y espera al GPS («Esperando el
  GPS…»). Abre «¿Qué hay aquí?» (`marcar-hoja`): tipos de Portal en cuadros con su glifo (`marcar-tipo-<id>`; giba,
  buzón, poste y bocacalle primero, «Otro» al final y con nota obligatoria), nota de hasta 120 (`marcar-nota`) y
  «Guardar aquí» (`marcar-guardar`). Con GPS de más de ±50 m no guarda (`marcar-problema`).
- Motor puro `shared/src/fieldMarks.ts` (+ test): `fieldMarkRequest` (`work_mark`, punto con `precision_m`,
  `entry_id` = id de la marca en Portal, así el reenvío no duplica), `markMoveRequest`, `markDeleteRequest`,
  `withQueuedMarks` (lo que espera en el teléfono se dibuja ya; un mover o quitar se ve antes de que Portal conteste).
- Server `server/src/bots/siteMarkForms.ts` (+ test): `work_mark` → `crear_elemento_de_croquis {servicioId, tipo,
  punto, nota?, entradaId}`, `work_mark_move` → `mover_elemento_de_croquis`, `work_mark_delete` →
  `borrar_elemento_de_croquis`; `work_restore` con `mark_id` → `restaurar_de_obra {elementoId}`. Portal 701d820c
  (`Portal/specs/CROQUIS-CAMPO.as-is.md`).
- APK: siempre por la cola de campo (`markJobs.ts`, tipo `map_mark`, registrado en `drainInBackground`), con o sin
  señal; `useQueuedMarks` suma lo que espera y pide el mapa otra vez cuando una marca llega. `WalkMap.tsx` (barra,
  botón y hoja), `FullMap` con `walk`, `markImages.ts` (los PNG de los glifos, compartidos con el mapa).
- Web: `WalkMapWeb.tsx` (+ test, 5) con su propio lienzo a pantalla completa; envía directo por `editMap` y el mapa
  se recarga. `useFieldFollowWeb` devuelve `{ chip, fix }` y el lienzo apila `foot` sobre el chip.
- Portal 701d820c está en producción desde el 30/12 (release 20261230-154605-701d820c1).
- Falta en agentes: `crear_elemento_de_croquis`, `mover_elemento_de_croquis` y `borrar_elemento_de_croquis` en
  `WORK_MAP_WRITES` (`agentes/core/notices/work-map.ts`) y la aprobación de José en el monitor de herramientas.
- E2E web 30/12 (Chrome, 412 px, arnés con el mapa de COPSAC y GPS simulado en «Tramo 3» a 400 m): el chip dice
  «Tramo 3 · 1+244 · sobre el eje», Seguirme abre encendido, «¿Qué hay aquí?» muestra los 11 glifos y «Guardar aquí»
  llega al bot como `crear_elemento_de_croquis` con `{servicioId, tipo: giba, punto, entradaId}`. Dos arreglos salieron
  de ahí: el botón Seguirme del lienzo nacía apagado aunque siguiera (`useFieldFollowWeb` lo pinta al colocarse) y la
  hoja de la app (`Overlay`, z-30) quedaba bajo el recorrido (z-50): ahora es una hoja propia dentro del recorrido.
- Maestro: `app/.maestro/map-card.yaml` con su corredor `app/e2e/map-redesign.sh` (GPS en un tramo; ingresa con
  `_entrar.yaml` y `_cliente-servicios.yaml`, y cierra el aviso del debug con `_avisos-debug.yaml`, nunca
  tocándolo). Sin correr aún en el emulador (30/12: lo usaba otra sesión y el disco tenía 4,6 GB libres).

### «Registrar avance» en 4 pasos (30/12)

- José: «no se entiende, no sabe la ingeniera qué hacer». Ahora la hoja bajo el mapa son pasos numerados
  (`avance-paso-<n>`): **1** «¿Qué trabajo avanzó?», una fila por trabajo de la calle con «Jr. X: 38 % hecho»
  (`avance-manual-trabajo-<id>`, radio; con dos o más no viene ninguno elegido y los pasos 2 a 4 esperan:
  `avance-espera-trabajo`); **2** «¿Dónde?», la calle con «Por tu GPS: estás en esta calle · ±4 m» o «0+000 →
  0+320», y la fila entera la cambia (`avance-cambiar-calle`, «Cambiar: <calle>»); **3** «¿Hasta dónde llegó hoy?»:
  −10 m (`avance-menos`), la progresiva grande (`avance-hasta`) con «Quedó en 0+120», +10 m (`avance-mas`), «Hasta
  donde estoy» (`avance-manual-gps`), «Hasta el final» (`avance-toda-la-calle`), el % de siempre y lo que suma
  («+46 m · ≈ 276 m²», `avance-manual-metrado`; «Jr. X pasa de 38 % a 75 %», `avance-manual-cambio`); **4** «Foto y
  nota · si quieres»: la foto se toma ahí (`avance-foto`; otro toque la quita) y la nota plegada.
- UN botón (`avance-manual-enviar`) dice qué se guarda: «Elige el trabajo», «Mueve el círculo hasta donde llegó»
  (apagado) o «Registrar +46 m de Base». Se fue «Registrar sin foto» y la elección de foto al enviar.
- Al terminar: «Avance registrado» (`avance-registrado`), el trabajo, «Jr. X · 0+120 → 0+166 · +46 m · ≈ 276 m²»
  (`avance-registrado-detalle`), la respuesta de Portal (`avance-manual-respuesta`), «Deshacer» (`avance-deshacer`,
  solo cuando Portal ya dio el id: con `byApprove.undo`) y «Listo» (`avance-listo`); «Agregar foto» si fue sin.
- Motor `shared/src/recordSteps.ts` (+ test): `recordWorkRows`, `recordWhere`, `recordReach`, `recordCta`,
  `recordDoneText`, `RECORD_NUDGE_M`. APK `RecordSteps.tsx` + `RecordProgress.tsx`; web igual, con su test
  (`ManualProgress.test.tsx`, 16).

### Etapas y tramos sobre el mapa (30/12)

- «+ Etapa» (`mapa-etapa-nueva`, borde punteado) va después de los chips de etapa cuando se puede editar el mapa
  (`editMap`), aunque la obra aún no tenga dos etapas: abre «Capas» en «Etapas», donde se crean, renombran y
  borran (`etapa-<id>`).
- Con un tramo elegido en «Tramo ▾» aparece «Editar» a su lado (`mapa-tramo-editar`, lápiz): abre el editor de
  calle con ese tramo cargado («Editar <nombre>», botón «Guardar tramo»). Sin cambios dice «No cambiaste nada del
  tramo.»; al guardar manda a Portal solo lo cambiado (`work_street` con `street_id`: nombre, línea o ancho →
  `guardar_calle_de_obra` con `calleId`) y responde «Tramo actualizado. Ya se ve así en el mapa.».
- «+ Nuevo tramo» cierra la lista de tramos (`mapa-tramo-nuevo`): abre el editor vacío, el de «Una sola calle».
- «Pegar enlaces de Google Maps» (`editor-enlaces-abrir`), bajo «Busca un lugar» mientras el editor está vacío y no
  camina con GPS: «Enlace del inicio» y «Enlace del fin» (`editor-enlace-inicio|fin`, cada uno con «Pegar» del
  portapapeles) y «Ubicar en el mapa» (`editor-enlaces-ubicar`). Un enlace largo se lee en el teléfono; uno corto
  (`maps.app.goo.gl`) lo abre el server (`/places`). Avisa «Inicio: …» o «Fin: …» si un enlace no trae punto, y si
  los dos son el mismo punto o están a más de 5 km (`editor-enlaces-problema`). Con los dos, el mapa se encuadra en
  ellos y lee las calles bajo cada punto como si fueran toques (`probe`: web al quedar quieto el mapa, APK a los 2 s):
  sale la calle del mapa entre ambos, en «Tocar la calle», con su nombre y «La línea sigue la calle del mapa…»; si
  ahí no hay calle del mapa, queda en línea recta «A mano» con los dos aros y su aviso (`editor-enlaces-nota`).
  Motor `shared/src/streetLinks.ts` (+ test, 7): `linkPointOf`, `linkEndsProblem`, `linkEndsFrame`,
  `streetFromLinkEnds`, `RoadProbe`. No usa el OSRM de Portal: lo pega a la vía la calle del mapa base.
  Web E2E 30/12 (Chrome 412 px, mapa COPSAC del arnés): dos enlaces largos sobre un tramo curvo dieron «Tocar la
  calle», 342 m siguiendo las curvas, inicio y fin en el orden pegado. Falta: que «+ Nuevo tramo» con una etapa
  elegida traiga esa etapa puesta: hecho el 31/12 (`onDraw(stageId)` del tablero; el panel abre el editor con ella).
- En la web el editor ocupa la pantalla del tablero: la etapa y el tramo elegidos los guarda el panel
  (`ServiceMapWeb`) y siguen ahí al volver. En el APK el editor va encima y el tablero no se desmonta.
- Motor `shared/src/streetEdit.ts` (+ test, 6): `streetDraftOf`, `streetEditProblem`, `streetRequestOf`,
  `sendStreetEdit`, `TRAMO_TEXTS`; `StreetDraft.editing`. Prueba web en `ServiceMapWeb.test.tsx`; en el APK, los
  pasos nuevos de `map-stages.yaml` (Editar → cancelar, Nuevo tramo → cancelar, + Etapa → cerrar).

### E2E del APK en la tablet (30/12 noche)

- `map-stages.yaml` en verde a la primera (chips, «Tramo ▾», «Editar», «+ Nuevo tramo» con dos enlaces, «+ Etapa»).
- `map-card.yaml` encontró un defecto: en «Recorrido» «Guardar aquí» no hacía nada. El mapa completo, el modo avance
  y la brocha son `ui/Modal`, que dibuja el `OverlayHost` del chat, más arriba que la pantalla: no les llegaba
  `ServiceScopeContext` (la hoja de la marca salía sin enviar) ni `MapTramosContext`. Ahora `useMapContexts` los lee
  donde se abre el overlay y `MapContexts` los da otra vez adentro (`workMap/mapContexts.tsx`); la regla
  `src/test/overlayKeepsMapContexts.test.ts` lo exige a todo `ui/Modal` del mapa que dibuje el lienzo o la hoja.
- «Editar» un tramo trae su etapa (antes «Sin etapa»); el botón «Registrar +N m de …» tiene margen y centra dos
  líneas. En la tablet las acciones y los pasos quedan en el panel lateral, bajo el pliegue: el flujo desliza el
  panel antes de tocarlos.
- La hoja «¿Qué hay aquí?» sigue el GPS mientras está abierta (`onFix` de «Marcar aquí»): la primera lectura del
  teléfono puede ser la última conocida (±100 m) y el aviso «Espera unos segundos» no servía porque la hoja se quedaba
  con ella. El tipo y la nota elegidos no se borran con cada lectura (se limpian solo al abrir).
- OTA acf971bc (31/12): en el teléfono de José «Recorrer obra» dio «Algo se rompió» con «Maximum update depth
  exceeded»; la pila muestra `unmount` de un `OverlayModal` oculto, llamado desde su efecto sin dependencias en cada
  render. Desde 628aad80 el mapa completo se redibujaba con cada lectura del GPS (`onFix`), y dentro de ese overlay
  viven otros modales ocultos (la hoja de la marca, los visores). No se reprodujo en el emulador (GPS simulado).
  Arreglo: un modal oculto que no está en el host no escribe nada (`overlayStep` en `ui/overlay/layers.ts`, con
  test) y «Marcar aquí» sube el GPS solo con la hoja abierta.
- El botón «Seguirme» en modo seguir salía blanco con el ícono blanco (su base traía `bg-surface` junto a `bg-primary`):
  ahora tiene su propia base (`FOLLOW_BUTTON` en `MapControls.tsx`). Cambiar la etapa al editar un tramo no se envía
  (la etapa se cambia en «Etapas»).

### «Editar mapa» (31/12)

- «⋯ → Editar mapa» (`mapa-editar`, primero de las herramientas de campo, solo con `editMap`) abre la barra del
  prototipo: arriba «Listo» (`mapa-editar-listo`), el título y «Deshacer» (`mapa-editar-deshacer`); abajo la pista de
  la herramienta (`mapa-editar-pista`) y las ocho herramientas (`mapa-herramienta-<id>`: Tramo, Giba, Buzón, Poste,
  Bocacalle, Sardinel, Etapa, Quitar; 4 por fila en el teléfono, las 8 en una desde 700 px). Las marcas llevan el
  mismo dibujo que en el mapa. En el APK es un `ui/Modal` a pantalla completa (`MapEditScreen.tsx`, con
  `MapContexts`); en la web corre sobre el mapa del tablero y esconde sus botones (`MapEditBar.tsx`).
- Tramo abre el editor de tramo con la etapa en mano (`onDraw(stageId)`). Una marca va donde toca o, con «En mi
  ubicación» (`mapa-editar-aqui`, espera el GPS y su margen como «Marcar aquí»), donde está parada: en el APK por la
  cola de campo (con o sin señal), en la web directo a Portal. Aviso «Giba agregada · arriba puedes deshacer»
  (`mapa-editar-aviso`).
- Etapa: chips de las etapas (`mapa-editar-etapa-<id>`) y «Nueva etapa» (`mapa-editar-nueva-etapa`, crea la «Etapa N»
  siguiente y la elige cuando Portal la devuelve); tocar un tramo lo pasa a la etapa con la brocha
  (`startBrushQueue`, uno por etapa) y lo pinta. Fuera de una calle: «Toca sobre una calle de la obra.».
- Quitar: la marca de un punto más cercana dentro de un dedo (22 px según el zoom, 4 a 60 m) y si no, la calle de la
  obra bajo el dedo (30 m). Siempre pregunta antes (`mapa-editar-quitar-pregunta`: «¿Quitar la giba del proyecto?»,
  «Queda en «Borrados» para volver a ponerlo.», `mapa-editar-quitar-si|no`). La marca sale con
  `borrar_elemento_de_croquis`, la calle con el borrado de siempre.
- «Deshacer» va paso por paso en lo que se hizo con la barra abierta: borra la marca puesta (su id es la clave de
  entrada), devuelve lo quitado con `work_restore` (`mark_id` o `street_id`) y deshace el pase de etapa con su brocha.
  Lo que Portal rechazó no queda en la lista y se dice por qué (`mapa-editar-error`).
- Motor `shared/src/mapEditor.ts` (+ test, 15): `createMapEditor`, `MAP_EDIT_TOOLS`, `MAP_EDIT_TEXTS`,
  `mapEditHint`, `removeTargetAt`, `markReachM`, `editRestoreRequest`. Prueba web en `ServiceMapWeb.test.tsx`; en el
  APK `app/.maestro/map-edit.yaml` (dentro de `app/e2e/map-redesign.sh`). Las entradas viejas del «⋯» (Editar
  croquis, Marcar calles, Una sola calle, Etapas) siguen mientras tanto.

### Web del celular: el menú «Más» y el mapa sin WebGL (31/12)

- En la web angosta (celular y PWA) el ⋮ vive en la capa flotante del mapa, que deja pasar los toques al mapa
  (`pointer-events-none`). El botón tomaba el toque pero su lista no: se veía encima del mapa y el toque caía en el mapa
  (E2E sin conexión 31/12, «Bajar mapa para usar sin señal» no abría nada). La lista (`mapa-mas-menu`) ahora toma los
  toques (`pointer-events-auto`, test en `MapMoreMenu.test.tsx`). En el escritorio no fallaba.
- Un navegador sin WebGL hacía que `new maplibregl.Map` reventara y la app entera quedara en «Algo falló al mostrar
  Obrix». Ahora el lienzo dice «Este navegador no puede dibujar el mapa.» (`mapa-sin-webgl`) y el resto del servicio
  sigue (`WorkMapCanvas.noWebgl.test.tsx`).

## Falta (orden de trabajo)

1. Probar en el emulador (teléfono y tablet): `map-card.yaml` y `map-stages.yaml` con sus pasos nuevos (enlaces
   incluidos); en la web, los enlaces sobre el mapa real. Aún no hay
   flujo para «Recorrido» ni para los 4 pasos de «Registrar avance».
2. Mover una marca arrastrándola en «Editar mapa» (`mover_elemento_de_croquis` ya tiene su envío).

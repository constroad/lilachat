# As-is · Mapa de obra: etapas, tramos y «Capas» (30/12)

> Fecha de corte: **30/12/2026**. Parte de `obra-mapa.md` (ese archivo ya pasa el tope de tamaño: lo nuevo del mapa
> va aquí). Fuentes: código de `main` y los tests de `shared/src/workMapStages.test.ts`, `workMapLayerCard.test.ts`,
> `workMapKept.test.ts`, `workStreetLength.test.ts`.

## Qué hace hoy

El mapa como el del enlace del cliente de Portal (José: «filtros por etapas, tramos con selectores y
  las capas con un icono de capas»; Portal `LiveMapToolbar`, `MapStageChips`, `MapTramoSelect`, `LayersCard`). Web y APK.
  - **Barra de arriba:** chips de etapa «Todas · Etapa 1 · …» (solo con 2 etapas o más; la elegida en `bg-primary`,
    `capas-etapa-<id>`), selector de tramo «Todos los tramos ▾» (solo con 2 tramos o más en la etapa elegida, o en la
    única etapa; `mapa-tramo`, `mapa-tramo-<id>`), la pastilla «Capas» con el ícono de capas en el color de la marca y
    hasta 3 puntos de los trabajos encendidos (`mapa-capas-abrir`, `mapa-capas-puntos`; reemplaza «Ver» con el ojo) y
    «Más». Con etapas, la tira de trabajos de ma01 baja a una segunda fila; sin etapas queda en la barra. Una etapa sin
    tramos dice «Etapa N aún sin tramos en el mapa» (`mapa-etapa-vacia`).
  - **Tramo:** no se guarda, como en Portal: uno por calle entre los tramos de la etapa (`tramosOf`: desde el primer
    metro, hasta el último, largo = suma). `WorkMapFilter.tramoId` (id de la calle) corta cifras, calles y líneas
    (`workMapView`) y el % de cada capa (`layerScopeOf`). Cambiar de etapa quita el tramo (`workMapStageFilter`).
    Etapa y tramo cortan las observaciones con calle (`observationsOfShown`) y las fotos y unidades a ≤60 m de las
    calles que quedan (`pinsNearStreets`, `STAGE_PIN_REACH_M`). Motor: `shared/src/workMapStages.ts`.
  - **Panel «Capas»** (antes «Ver»): «Trabajos · Metrados» (fila entera como interruptor, muestra en el color del
    trabajo, hueca apagada, «600 m²» o «300 m» con `workMetradoOf` y el % de siempre), «Campo» (Programado = lo que
    falta ejecutar, observaciones pendientes y levantadas, «Fotos de campo» con sus sub-capas, «Descargas»), «Dibujos»
    con una fila por tipo en plural como Portal («Gibas 6», `markTypeRowLabel`) y su aro en el color del tipo, y al
    final «Corte y leyenda». Grupo nuevo `field` en `MapLayers` (`planned`, `units`). Motor: `workMapLayerCard.ts`.
    Los chips de etapa salieron del panel. Sin «Adicionales»: el mapa de Lilachat no recibe las áreas adicionales.
  - **Imprimación que no llegaba a 100 %** (José 30/12). Causa en el código: un tramo que casi llega al final de la
    calle se mide hasta `lengthM` (QA 28/11, Av. El Sol), pero el avance que llegaba al final del TRAMO no; un tramo
    0+000 → 0+260 en una calle de 276 m hecho entero daba 94 % (Portal, 100 %). Ahora el avance que llega al fin del
    tramo (±0,5 m, `STRETCH_END_TOLERANCE_M`) se lleva con él hasta `lengthM` (`streetLengthScopesOf`). Test en
    `workStreetLength.test.ts`. No se verificó con los datos reales de Pachacámac.
  - **El mapa cargaba en cada visita** (José 30/12). Causa en el código: cada vez que se abría «Mapa» el panel se
    montaba de nuevo y pedía un enlace público NUEVO a Portal (`serviceMapUrl`: abrir y enviar el formulario por
    Agentes) y luego el mapa (`/api/service-work-map`, hasta 7 s); la copia guardada del APK solo salía después de que
    la red fallara. Ahora (`shared/src/workMapKept.ts`): el enlace se hace una vez por servicio y día
    (`withKeptMapLink`, 20 h); APK: la copia (memoria o disco, `{ url, map, fetchedAt }`; lee también la copia vieja,
    el mapa suelto) sale al instante, no se vuelve a pedir en 2 min (`WORK_MAP_FRESH_MS`) y después se lee detrás con
    el mismo enlace; sin señal la copia queda y no aparece «cargando» (`openWorkMap`). Web: el mapa visto en la sesión
    se dibuja al volver mientras se lee detrás (`ServiceMapWeb › useRememberedMap`); la copia en disco y las teselas
    sin señal de la web son de otra sesión (`keptWorkMap`, `sw.js`). Al guardar una calle se recarga en silencio.
    `forgetWorkMaps` al salir de la cuenta.
  - **Cabecera «· 58 %»:** salía del registro del canal que guarda el server (`client.services[].progress`), que solo
    cambia con el próximo aviso de Portal. Ahora la cabecera toma el `progress` del detalle que Portal acaba de
    responder (`withLiveProgress`, `ServiceDetailView` y `ServiceDetailWeb`).
  - Archivos nuevos: `shared/src/workMapStages.ts`, `workMapLayerCard.ts`, `workMapKept.ts` (con tests); APK y web
    `workMap/MapStagePickers.tsx`.

- **Cabecera del servicio:** el «· N %» es el `progress` de Portal; sale del detalle recién respondido, no del
  registro del canal que guarda el server.
- **Al salir de la cuenta** (`forgetAllSpaces` en el APK, `olvidarAqui` en la web) se olvidan el mapa y el enlace
  guardados en memoria (`forgetWorkMaps`).

## Pruebas

- Unit (shared): `workMapStages.test.ts`, `workMapLayerCard.test.ts`, `workMapKept.test.ts`, `workStreetLength.test.ts`,
  `serviceShell.test.ts` (`withLiveProgress`).
- Unit (web): `ServiceShellParts.test.tsx` («Capas» y chips de etapa), `ServiceMapWeb.test.tsx`, `MapPhotoLayers.test.tsx`.
- E2E: ver el informe de la sesión del 30/12 (web con el arnés y APK en el emulador).

## Pendiente

- «Adicionales» de Portal no sale: el mapa de Lilachat no recibe las áreas adicionales.
- Exportar, compartir y el PDF siguen la etapa, no el tramo.
- La copia en disco de la web y las teselas sin señal son de la sesión «mapa de obra en campo, offline».

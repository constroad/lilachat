# As-is · Chofer del despacho (Planta) e inicio y fin de tramos (Mapa)

> Fecha de corte: **26/12/2026**. Rama `feat/dispatch-driver-and-tramo-ends`. Prototipo aprobado por José el 26/12
> («Sí, implementa el prototipo»): https://claude.ai/artifact/9zRv84drbJWUyJxUKBpRft. Pantallas de Stitch
> `pm-01` a `pm-05` (`design/stitch/registro.jsonl`, `INVENTARIO.md` «Planta: chofer del despacho…»).
> Archivo propio porque `obra-canal-cliente-y-tutoriales.md` y `obra-mapa.md` están en el tope de 80 KB.

## 1. Chofer del despacho (pestaña «Planta» del canal de cliente)

Pedido de José (26/12): al tocar un despacho, ver el número y la licencia del chofer, listo para llamar o escribir
por WhatsApp.

- **Datos.** El detalle del servicio trae por despacho `driver_phone` y `driver_license` (agentes `2a0f724`; Portal
  los manda con la misma regla que `driver`, nunca en un grupo). `serviceDetailOf` los lee como `driverPhone` y
  `driverLicense`: texto recortado; vacío o no texto, no pasa.
- **Motor puro** `shared/src/driverContact.ts`: `driverContactOf` arma la tarjeta (nombre, iniciales, placa,
  celular, licencia, `callUrl`, `whatsappUrl`); `whatsappUrlOf` deja solo dígitos y antepone `51` a un celular
  peruano de 9 dígitos que empieza en 9 (`+51`, `0051` o `51` no se duplican; un número con `+` de otro país queda
  igual); un fijo (p. ej. `01 4567890`) llama pero no tiene WhatsApp; un «celular» sin dígitos cuenta como sin
  teléfono. `phoneLabelOf` muestra «+51 987 654 321». Sin nombre pero con teléfono, la tarjeta dice «Chofer».
- **Hoja del despacho** (`detailSheet` › `dispatchSheet`): `sheet.driver` con la tarjeta; «Chofer» sale de «Datos»
  (quedan Cantidad y Pedido). Un pedido, un informe o una cotización no tienen tarjeta.
- **UI** (APK `app/src/spaces/clients/DriverCard.tsx`, web `web/src/spaces/clients/DriverCardWeb.tsx`), entre los
  tiempos y «Documentos», en la misma columna que los papeles (pm-02): iniciales, nombre y «Unidad <placa>»;
  «Celular» con botón de copiar (APK `expo-clipboard`, web `copiarTexto`; dice «Copiado» 1,5 s); «Licencia»; y dos
  botones de 56 dp, «Llamar» (`tel:`) y «WhatsApp» (`wa.me`), el segundo solo si el número es celular.
- **Sin teléfono** (pm-03, apilado como en el prototipo): «Sin teléfono del chofer · Agrégalo en el despacho para
  poder llamarlo» y, si el despacho tiene página en Portal, «Abrir en el Portal». No hay botones falsos.
- Distinto del prototipo: debajo del nombre va «Unidad <placa>» (el prototipo decía la empresa de transporte, que el
  detalle no trae).
- Test ids: `ficha-chofer`, `chofer-nombre`, `chofer-celular`, `chofer-copiar`, `chofer-licencia`, `chofer-llamar`,
  `chofer-whatsapp`, `chofer-sin-telefono`, `chofer-portal`.
- Pruebas: `shared/src/driverContact.test.ts`, `serviceDetail.test.ts`, `serviceDetailSheet.test.ts`,
  `web/src/spaces/clients/RecordSheetWeb.test.tsx`.

## 2. Mapa: dónde empieza y termina cada tramo (pestaña «Mapa»)

Pedido de José (26/12): el mapa mostraba «TRAMO 1» y «TRAMO 2» pero no dónde empieza y termina cada uno.

- **Motor puro** `shared/src/workMapTramos.ts` (con test):
  - `tramoSpansOf(streets)`: cada calle del mapa es un tramo con su progresiva de inicio y fin. El largo es el de
    Portal (`lengthM`, el mismo haversine de `@constroad/shared/obra` que dice «(702 m)» en la línea); sin él, el de
    la geometría. Si todas las calles se llaman «Tramo N», van por N; si no, en el orden de Portal.
  - **Encadenado**: un tramo que empieza a ≤ 15 m (`TRAMO_JOIN_M`) del fin del anterior sigue su progresiva
    (T2 0+702 → 1+613); uno que empieza en otro lado arranca en 0+000, como una calle aparte. Decisión propia: el
    prototipo solo dibuja tramos contiguos, y encadenar calles sueltas daría «5+320» en un jirón.
  - `tramoEndsOf`: círculo al inicio y cuadrado al fin, con un tope de 16 m cruzado a la línea en cada extremo, y la
    etiqueta «Inicio T1 · 0+000», «Fin T2 · 1+613». Donde un tramo termina y el siguiente empieza, una sola
    etiqueta «Fin T1 · Inicio T2 · 0+702» y las dos marcas separadas 8 px. Un tramo de un solo punto: solo su
    inicio, sin tope. Solo se dibujan los tramos visibles (filtro de etapa o trabajo), con la numeración de todos.
  - `tramoRowsOf`, `tramoTitleOf` («Tramo 2», o «T2 · Av. El Sol» si la calle tiene otro nombre), `tramoRowLine`
    («0+702 → 1+613 · 911 m»), `tramoFocusOf` (línea, progresivas cada 200 m sin pisar los extremos y el encuadre)
    y `boardTramosOf` (todo junto para el tablero, APK y web).
  - Las progresivas cada 100 m sobre la vía (`visibleStationMarks`, desde zoom 17) usan el mismo encadenado: en un
    tramo que sigue a otro dicen «0+702, 0+800…», no «0+000».
- **Mapa** (APK `workMap/TramoLayers.tsx` sobre `WorkMapSurface`; web `workMap/tramoLayers.ts` sobre
  `WorkMapCanvas`; el tablero los pasa por `MapTramosContext`, también al mapa completo): una fuente con topes
  (línea blanca de 24 m), círculo blanco con aro tinta al inicio (capa `circle`), cuadrado al fin (glifo «■» de la
  fuente del estilo, tinta y blanco por dentro). Una unión (≤15 m) es UNA marca: el cuadrado del fin con un punto
  tinta adentro, sin el círculo ni el tope del tramo siguiente. Cada etiqueta lleva su `text-anchor`
  (`labelAnchorOf`): en una vía este-oeste va arriba o abajo, nunca sobre la línea; en una norte-sur, al costado;
  siempre hacia el centro de la caja de los tramos, para no salirse por el borde. La etiqueta de una unión se ubica
  primero (`symbol-sort-key`). Todo encima de los nombres de calle. El tramo elegido: brillo blanco bajo la línea hecha,
  progresivas cada 200 m (ninguna a menos de 120 m de un extremo) y encuadre (web: sobre la hoja del teléfono, con lo que mide la hoja y al menos 160 px de
  mapa; APK: `useTramoFrame` con la cámara de `WorkMapSurface`, el mismo cálculo sobre el alto de la ventana, y se
  vuelve a encuadrar cuando la hoja cambia de alto). Con un tramo elegido la hoja del teléfono baja de 75 % a 55 %
  (`BoardSheet` `compact`), así el tramo llena el mapa visible. La hoja salta al encabezado del tramo elegido. El cuadrado del fin siempre se dibuja y tapa la etiqueta de abajo que
  lo pisaría (`text-ignore-placement: false`).
- **Hoja de la capa** (`LayerSheet`, APK y web, `TramoList.tsx`): «Tramos · N» reemplaza las filas con barra por
  filas «Tramo 1 · 0+000 → 0+702 · 702 m · 100 %» (ícono círculo—cuadrado, % en verde al 100 %, «›»). Tocar una abre
  el tramo (pm-05): «←», nombre y %, tarjeta «Inicio 0+702 → Fin 1+613», Largo y Avance, barra, los otros tramos y
  «Registrar avance en Tramo 2» (abre el registro manual en esa calle). Cambiar de capa suelta el tramo elegido.
- Distinto del prototipo: sin «Área» (la hoja muestra el avance de la capa, que ya dice m² o m); las marcas no
  llevan la insignia «T1» dibujada aparte, la dice la etiqueta.
- Deuda: los formularios de avance siguen en metros de cada calle (Portal guarda `fromM`/`toM` por calle); en un
  tramo encadenado el mapa dice 0+800 donde el formulario dice 0+098. Sin probar con el teléfono girado. La barra
  amarilla «!» de las capturas es el LogBox del build de desarrollo («Open debugger to view warnings»: el arnés no
  sirve el historial de avance); no existe en release.
- Test ids: `capa-tramos`, `capa-calle-<id>`, `tramo-progresivas-<n>`, `tramo-elegido`, `tramo-volver`,
  `tramo-inicio-fin`, `tramo-otro-<n>`, `tramo-registrar`.
- Pruebas: `shared/src/workMapTramos.test.ts`, `workMapStations.test.ts`,
  `web/src/spaces/clients/workMap/LayerSheet.test.tsx`.
- **E2E local** (`scripts/e2ePlanta.ts`, `E2E_PLANTA=1`): canal «CORPORACIÓN QA-PLANTA» con el servicio «Aucallama QA»,
  un pedido con dos despachos (T2T-809 con celular y licencia; C9R-753 sin celular) y su mapa: el enlace del servicio
  (`crear_enlace_de_servicio`) y el detalle público de Portal con «Tramo 1» (702 m) y «Tramo 2» (911 m) unidos;
  `e2eDispatchFetch.mjs` manda `https://constroad.com/api/public/client-portal/` al arnés. Flujo de Maestro:
  `app/.maestro/dispatch-driver.yaml` (y `map-tramos.yaml`).
- Verificado en la web (26/12, Chromium del panel a 375 px, oscuro): hoja con chofer (pm-02), sin teléfono (pm-03),
  «Tramos · 2» (pm-04) y Tramo 2 elegido con «Fin T1 · Inicio T2 · 0+702», brillo y 0+800/1+000/1+200 (pm-05). El
  Chromium sin cabeza de Playwright no crea contexto WebGL: el mapa web no se puede probar ahí.
- Verificado en el APK (26/12, build de desarrollo con Metro): `dispatch-driver.yaml` y `map-tramos.yaml` en verde
  en la tablet `lilarte-tablet` y en el teléfono `lilafotos-qa` (`-e APP_ID=com.lilachat.app` o `.e2e`).

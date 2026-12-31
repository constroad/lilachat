# As-is · Mapa de obra en campo: «Seguirme» y sin señal

> Fecha de corte: **30/12/2026**. Pedido de José (30/12): que la ingeniera camine la vía y vea en el plano dónde está,
> como en Google Earth, aunque no haya señal. Se construyó sobre el mapa de obra del canal de cliente (`obra-mapa.md`),
> no es una app aparte. Datos reales de prueba: canal COPSAC N.º 36 Aucallama (servicio de Portal
> `6b0442bd5ba3d1d8b2952043`, 5 tramos, avance aprobado y 6 gibas).

## 1. Qué hace hoy

### «Seguirme» (APK y web)

- En el mapa del servicio (la hoja y la pantalla completa) el botón de ubicación pasa a ser **«Seguirme»**
  (`mapa-seguirme`). En los demás mapas (dibujar calles, registrar avance) sigue «Mi ubicación» de una sola lectura.
- Un toque lo enciende: el punto azul sigue cada lectura del GPS, con su **anillo de ±N m** (círculo en metros,
  crece y se achica con el zoom) y un **cono de rumbo** de 14 m. El rumbo es el del GPS si ella se mueve a más de
  0,5 m/s; si no, el de su caminata entre lecturas separadas 3 m o más.
- La cámara la sigue (zoom 17,5 al empezar, después solo se centra). Si ella **arrastra el mapa**, deja de seguirla
  pero el punto sigue vivo (botón con borde); otro toque vuelve a seguirla y un toque mientras sigue lo apaga.
  Los botones de zoom no la sueltan.
- **Solo en primer plano**: APK `watchPositionAsync` con permiso «mientras se usa»; se corta al ir a segundo plano y
  vuelve al regresar. Web `geolocation.watchPosition`, se corta con la pestaña oculta. Nada rastrea en segundo plano
  (descartado con José).

### El chip «dónde estoy en el plano»

- Al pie, a la izquierda: **«Tramo 3 · 1+326 · a 2 m del eje»** y debajo «482 m desde el inicio del tramo · GPS ±6 m».
- La progresiva es la **misma que pinta el mapa** (`workMapTramos`, José 26/12): un tramo que empieza a menos de 15 m
  del fin del anterior sigue su cadena. En COPSAC, Tramo 3 nace donde termina Tramo 2, así que su inicio es 0+844; los
  demás tramos tienen su propio 0+000. Por eso el chip dice además los metros desde el inicio del tramo.
- Más de **30 m** de todo eje: «Fuera de los tramos · A 340 m de Tramo 3» (en km pasado el kilómetro), con borde rojo.
- En un **solape** (COPSAC: Tramo 3 y Tramo 4 comparten ~92 m) nombra el más cercano y el otro: «también Tramo 4 ·
  0+058». Para que no parpadee, se queda con el tramo que ya nombraba mientras el otro no esté más de 3 m más cerca.
- Un GPS peor que ±30 m dice «GPS impreciso ±85 m». Sin permiso: «Sin permiso de ubicación»; sin lectura todavía:
  «Buscando tu ubicación…».
- Sin lectura a los 15 s (`GPS_WAIT_MS`; José 31/12, bajo techo esperaba para siempre y «no hay ni un reintentar»): el
  chip dice «Sin señal de GPS · Bajo techo el GPS no llega: sal a cielo abierto y toca «Reintentar».» con el botón
  «Reintentar» (`mapa-gps-reintentar`, vuelve a empezar la lectura). A la vez pide a la red una lectura gruesa
  (`Accuracy.Balanced`): si llega, el punto sale con «Aproximada, sin GPS: ±350 m» hasta que llegue el GPS. La espera
  se reporta una vez por apertura a LilaStore como error `gps` («gps_timeout: … permiso granted · precisión
  BestForNavigation»). Motor `followWaitText`, `gpsTimeoutMessage` en `shared/src/fieldFollow.ts` (+ test); el hook,
  `useFollowMe.test.ts`; flujo `app/.maestro/map-walk-nofix.yaml` (emulador con la ubicación apagada).
- Con la ubicación del teléfono apagada, Google pide encenderla; si ella dice «No thanks», el chip dice al momento
  «Ubicación apagada · Actívala en el teléfono y toca «Reintentar».». Volver a la app no la vuelve a pedir: antes el
  diálogo volvía sin fin (al cerrarse, la app volvía al frente y pedía de nuevo; emulador 31/12). Solo «Reintentar»
  pide otra vez.
- **El permiso se pide una vez por apertura** (José 31/12 noche, APK 0.1.200 en su Samsung: «Esperando el GPS…» y
  «Buscando tu ubicación…» para siempre, y la app se cerraba). Causa: Android abre su pantalla de permisos en CADA
  pedido, aunque el permiso ya esté dado (`expo-modules-core` llama `requestPermissions` siempre). Esa pantalla manda la
  app al fondo y de vuelta; el efecto de `useFollowMe` dependía de ese estado, así que la vuelta lo corría de nuevo y
  volvía a pedir: un bucle en el que la lectura del GPS y la espera de 15 s nunca vivían (por eso nunca salió «Sin
  señal de GPS» ni llegó un `gps_timeout` a LilaStore). En el emulador se vio con logs: tras abrir «Recorrido»,
  efecto → fondo → efecto → frente → pedido otra vez, y 10 aperturas de `GrantPermissionsActivity` en 13 s (el
  emulador sale del bucle por carrera; el teléfono no). Ahora la apertura y «Reintentar» piden; la vuelta del fondo
  solo lee el permiso (`getForegroundPermissionsAsync`, sin pantalla). Test en `useFollowMe.test.ts` (el pedido que
  manda la app al fondo y de vuelta: un pedido, una lectura viva, «Sin señal de GPS» a los 15 s). Flujo
  `app/.maestro/map-walk-gps.yaml` (ubicación encendida, el guion camina `adb emu geo fix`). E2E 31/12 (tablet
  `lilarte-tablet`, debug contra el arnés con el mapa real de COPSAC): con el arreglo, UNA apertura de la pantalla de
  permisos en 8 min; caminata de 800 m por Tramo 4 a un punto por segundo con el chip al día («Tramo 4 · 0+800 · sobre
  el eje»); ir al inicio y volver no pidió el permiso y la lectura siguió; sin ANR ni cierre; montón nativo 787 → 824 MB
  en 4 min caminando (debug; a vigilar, sin crecer en la vuelta).
- **En la web/PWA, igual** (31/12): `useWatchedFix` (`fieldFollowWeb.tsx`) a los 15 s sin lectura pone «Sin señal de GPS»
  con «Reintentar» y pide una lectura gruesa (`enableHighAccuracy: false`, de hasta 5 min atrás); el error
  `POSITION_UNAVAILABLE` sin ninguna lectura es «Ubicación apagada». Sin permiso sigue «Actívalo en el navegador». La web no
  reporta la espera (no tiene diagnóstico a LilaStore). Test `fieldFollowWeb.test.tsx`.

### «Bajar mapa para usar sin señal» (APK y web)

- En «Más» (`mapa-sin-senal`), para todos los miembros. La hoja (`mapa-sin-senal-hoja`) dice el estado, la zona
  («Zona de 2,9 × 3,1 km alrededor de la obra»), la barra de avance con los MB bajados, «Listo para usar sin señal ·
  3,4 MB · bajado el 30/12 10:00» y «Borrar mapa guardado».
- **Zona**: la caja de tramos, dibujos y observaciones más **400 m** por lado; zoom 12 a 18 (las teselas de
  OpenFreeMap llegan a 14; más cerca el mapa amplía esas).
- **APK**: paquete sin señal de MapLibre (`OfflineManager.createPack`). El paquete lee las teselas y las fuentes de
  **nuestro estilo por dirección**, `GET /api/work-map-style.json` del server (público, antes del candado de versión
  mínima, el mismo `WORK_MAP_STYLE` que dibuja el mapa). La descarga sigue con la hoja cerrada; al volver a abrir el
  mapa se retoma o se reconoce el paquete por su `serviceId` en la metadata.
- **Versión semanal del mapa base**: OpenFreeMap cambia la dirección de sus teselas en cada versión (su TileJSON dura
  1 h). Por eso (a) al abrir el mapa con señal, si la versión cambió, el paquete se baja de nuevo y el viejo se borra
  solo cuando el nuevo está completo; y (b) un mapa que abre **sin señal** apunta su fuente a las teselas del último
  paquete completo (`offlineStyleWithTiles`), no al TileJSON, que pudo refrescarse después.
- **Web/PWA**: la página baja las teselas de la zona, las fuentes (Noto Sans Bold y Regular, rangos de latín,
  puntuación, flechas y «●») y el TileJSON a Cache Storage `obrix-mapa-sin-senal`; el service worker (`public/sw.js`,
  regla 7) responde primero lo guardado y el TileJSON va primero a la red y sin señal usa el guardado. El registro de
  cada servicio vive en `localStorage` (`obrix.mapa-sin-senal.<servicio>`); borrar deja las teselas que otro
  servicio todavía usa.

### Los datos del mapa sin señal

- **APK**: ya se guardaba (26/11) el último mapa de Portal en AsyncStorage; el detalle del servicio también
  (`plataforma-sin-senal.md`). Tramos, progresivas, avance y gibas abren sin red.
- **Web**: **nuevo** (30/12): el mapa se guarda en la base local de la persona (`meta`, `work-map:<cliente>:<servicio>`,
  `keptWorkMap.ts`) y se muestra si Portal no contesta. Cerrar sesión borra esa base.

## 2. Dónde está

| Pieza | Archivo |
| --- | --- |
| Motor del chip, anillo, cono, rumbo y modo seguir (puro, con test) | `shared/src/fieldFollow.ts` |
| Zona, teselas, fuentes, textos de la hoja, estilo sin señal (puro, con test) | `shared/src/offlineMapArea.ts` |
| «Bajar mapa…» en «Más» | `shared/src/workMapMenu.ts` (`offline`) |
| Estilo por dirección | `server/src/app.ts` (`/api/work-map-style.json`), test `workMapStyleRoute.test.ts` |
| APK: GPS en vivo | `app/.../workMap/useFollowMe.ts` |
| APK: seguir, chip y capas | `app/.../workMap/FieldFollow.tsx`, `MapControls.tsx` (`FollowButton`), `WorkMapSurface.tsx` (`follow`) |
| APK: paquete y estilo sin señal | `app/.../workMap/useOfflineMap.ts`, `OfflineMapSheet.tsx`, `WorkMapBoard.tsx` |
| Web: seguir y chip | `web/.../workMap/fieldFollowWeb.tsx`, `WorkMapCanvas.tsx` (`follow`), `index.css` (`.work-map-follow`); su `useWatchedFix` también da el punto de «En mi ubicación» en «Editar mapa» (`MapEditBar.tsx`, 31/12) |
| Web: descarga y panel | `web/.../workMap/offlineMapWeb.ts`, `OfflineMapPanel.tsx`, `public/sw.js` |
| Web: mapa guardado | `web/.../workMap/keptWorkMap.ts`, `useWorkMap.ts` |

## 3. Pruebas

- Unitarios: `shared/src/fieldFollow.test.ts` (18: tramo y progresiva encadenada, 0+000 propio, solape, histéresis,
  lejos, sin tramos, textos, rumbo, anillo, cono, modo seguir), `offlineMapArea.test.ts` (zona, teselas, fuentes,
  refresco, estilo sin señal, textos), `workMapMenu.test.ts`, `server/src/workMapStyleRoute.test.ts`.
- Contra el mapa real de COPSAC (fuera del repo): Tramo 3 a 482 m da «Tramo 3 · 1+326 · sobre el eje»; en el solape,
  «también Tramo 4 · 0+0xx».
- E2E del APK: `app/e2e/map-field-offline.sh` con `app/.maestro/map-field-download.yaml`, `map-field-follow.yaml` y
  `map-field-chip.yaml`. El arnés sirve un mapa real con `E2E_PLANTA=1 E2E_PLANTA_MAP=<carpeta fuera del repo>`
  (`workStreets.json`, `marks.json`, `partidas.json`, `scripts/e2ePlanta.ts`). El guion baja el mapa con señal, pone el
  emulador en **modo avión**, vuelve a abrir el servicio y su mapa, toca «Seguirme», camina el GPS con `adb emu geo
  fix` cada 15 m por Tramo 3 y afirma el chip; después se aleja 300 m y afirma «Fuera de los tramos».

- **E2E 30/12, verde** (tablet `lilarte-tablet`, debug `com.lilachat.app.e2e` contra el arnés con el mapa real de
  COPSAC): «Bajar mapa» llegó a «Listo para usar sin señal» en unos 10 s; en **modo avión** (`cmd connectivity
  airplane-mode enable`) el servicio y su «Mapa» se abrieron de nuevo con el aviso «Sin señal · datos guardados», el
  mapa base completo (calles de alrededor) desde el paquete, los 5 tramos con «Inicio/Fin» y progresivas; «Seguirme»
  dibujó el punto, su anillo y el cono, la cámara lo siguió en la caminata y el chip leyó «Tramo 3 · 1+315 · sobre el
  eje · 472 m desde el inicio del tramo · GPS ±5 m»; 300 m al costado, «Fuera de los tramos». Capturas miradas. El
  chip salía cortado al pie en la tablet: se le dio un ancho definido (`CHIP_RIGHT`), corregido después de la corrida.
- El primer paso del flujo no tocaba «Bajar mapa» mientras la hoja entraba: ahora espera el botón.

## 4. Pendiente o no verificado

- **Web/PWA**: la descarga a Cache Storage y el mapa abierto en frío sin conexión, probados en un navegador real el
  31/12 (`plataforma-sin-senal.md`, «Todo el camino sin internet»). «Seguirme» con `geolocation` real, sin probar.
- **Teléfono real**: sin probar con un GPS de verdad (solo `adb emu geo fix`), ni en el teléfono vertical (solo la
  tablet apaisada) ni en la gama baja.
- **Refresco semanal del paquete** (versión nueva de OpenFreeMap) y el estilo con las teselas del paquete al abrir sin
  señal: con test del motor, sin E2E (exige esperar una versión nueva).
- **Diseño en revisión** (José 30/12): separar «Avance» y «Campo» dentro de «Mapa» (prototipo «Mapa: Avance y
  Campo»). Hoy «Seguirme» y «Bajar mapa…» viven en el mapa de avance.
- La progresiva del chip es la encadenada del mapa (Tramo 3 empieza en 0+844), no la de 0+000 por tramo que pedía el
  primer encargo: el chip muestra las dos (la segunda como «m desde el inicio del tramo»).
- Publicar: no hay OTA ni APK con esto todavía (sin cambios nativos: va por OTA, después del deploy del server con
  `/api/work-map-style.json`).

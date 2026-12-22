# Spec · El chat se mueve como Claude Code (APK y web)

**Pedido:** José, 15/12/2026. «Que el chat se mueva como la app de Claude Code»:
entrar y salir de un chat, la cabecera que se compacta, las miniaturas al adjuntar,
el efecto de subida y los mensajes nuevos.

**Referencia:** su video de la app de Claude Code en Android (48 s, 360×780,
cuadros variables de 120 fps). Los cuadros, las tiras y la serie de diferencias
quedaron en las notas compartidas de la sesión (`chat-motion-referencia/`).

**Segundo video** (José, 15/12, 24 s): el envío de un mensaje y de un adjunto
(§2-bis).

**Regla:** se copia el comportamiento, no la marca. Colores, radios y tipografía
salen de los tokens de Lilachat y de cada espacio; nunca un hex.

## 1. Cómo se midió

1. `ffmpeg` a 1 cuadro por segundo para el mapa del video (48 cuadros en una tira).
2. Diferencia de luminancia cuadro a cuadro a 60 fps, en tres franjas (cabecera,
   centro y compositor). Así se ve cuándo empieza y termina cada movimiento y dónde
   ocurre.
3. Tiras de 16 cuadros a 33-60 fps de cada transición para ver qué se mueve.

La curva se lee de la forma de la diferencia: si el pico está al principio y
decae, el movimiento **desacelera**; si sube y cae al final, **acelera**.

## 2. Lo medido

| # | Momento (s) | Qué se mueve | Duración | Curva |
| --- | --- | --- | --- | --- |
| 1 | 2,93-3,22 | **Lista → chat.** Fundido cruzado **horizontal**: el chat entra desde la derecha mientras aparece y la lista cede un poco a la izquierda. Lo que parecía subir era el compositor, que gana la fila del modelo. | ≈ 300 ms | desacelera |
| 2 | 1,80-1,98 · 5,27-5,53 | **Chat → lista** (atrás predictivo). Mientras el dedo arrastra, la tarjeta del chat se achica a ≈ 0,97 y redondea las esquinas. Al soltar sigue hacia la **derecha** (≈ 60 dp) y se apaga; la lista entra **desde la izquierda** (≈ 70 dp) y aparece. | ≈ 160 ms después de soltar | desacelera |
| 3 | 6,93-10,35 | **Título grande de la lista.** «Code» (≈ 26 dp) pasa a la barra (≈ 18 dp) en unos 40 dp de scroll. Va pegado al dedo, sin tiempo propio. | scroll | ninguna (pegada al dedo) |
| 4 | 20,80-21,02 | **Hoja (modelo).** Sube desde abajo con velo; el teclado baja a la vez. | ≈ 200-240 ms | desacelera |
| 5 | 31,50-31,80 | **Menú «+» → hoja de fotos.** El menú se va en ≈ 60 ms (se apaga y se achica). La hoja sube y el compositor sube con ella. | 60 + 240 ms | acelera / desacelera |
| 6 | 34,08-34,55 | **Hoja de fotos → miniaturas.** La hoja baja en ≈ 120 ms. Las miniaturas crecen dentro del compositor (≈ 0,6 → 1) y el compositor gana alto **de a poco**: el texto baja suave, sin salto. | 120 + 160 ms | acelera / desacelera |
| 7 | 34,30-34,55 | **Miniatura que carga.** Gris primero; la foto aparece fundida. | ≈ 240 ms | estándar |

Lo que el video **no** muestra: un mensaje nuevo, «escribiendo…», una subida con
progreso ni la cabecera de un chat compactándose (la de Claude es fija). Para eso
se usa la misma familia de tiempos y curvas: lo que llega desacelera y lo que se va
acelera.

## 2-bis. Lo medido en el segundo video: enviar

| # | Momento (s) | Qué se mueve | Duración | Curva |
| --- | --- | --- | --- | --- |
| 8 | 7,28-7,58 | **Enviar texto.** El texto del compositor se vuelve burbuja **en el mismo lugar** (el fondo aparece alrededor del texto) y sube a su sitio. Recorrido leído cuadro a cuadro: 5 % a los 33 ms, 13 % a los 67, 33 % a los 100, 55 % a los 133, 73 % a los 167, 85 % a los 200, 100 % a los ≈ 300. La columna se alcanza antes (≈ 130 ms). El texto no cambia de tamaño. A la vez el compositor baja a una línea y la flecha cambia de ícono. | ≈ 300 ms | lenta, rápida, lenta |
| 9 | 19,0-19,5 | **Enviar con foto.** La franja de miniaturas se cierra. La foto **aparece a la derecha, sobre el compositor, sube un poco y queda a media opacidad** unos 200 ms mientras sube; después queda plena y a su tamaño. No vuela desde la miniatura (la primera lectura estaba mal). | ≈ 320 + 260 ms | desacelera |
| 10 | 6,00-6,33 | **Abrir el teclado.** La conversación sube junto con el teclado, sin salto. | ≈ 300 ms (sistema) | desacelera |

Lo que **no** se copia: Claude lleva el mensaje enviado **arriba de la pantalla**
y deja el resto en blanco para la respuesta, porque es un chat con una IA. Un chat
de trabajo sigue pegado al final, como hoy.

## 2-ter. Por qué la primera versión no se sentía (16/12)

José probó el APK 0.1.195, que ya traía los lotes, y no notó el movimiento. Tenía
razón. Las causas, todas comprobadas en el código:

1. **El vuelo del envío quedaba recortado.** La burbuja volaba dentro de la lista:
   el scroll recorta lo que sale de él y la barra de escribir se dibuja encima. Solo
   se veía el último tramo.
2. **La curva gastaba el camino antes de verse.** Con (0.05, 0.7, 0.1, 1), el 62 % del
   recorrido pasaba en los primeros 24 ms. En 8-12 dp no se ve.
3. **El teclado a menudo se cerraba y se abría al enviar** (3 de 5 grabaciones). El campo se volvía a montar para
   vaciarse (arreglo del 19/10 para un borrador restaurado): toda la pantalla bajaba y
   subía. Ahora solo se monta de nuevo si el texto lo puso la app y nadie escribió después.
4. **La lista saltaba al final** sin animar cada vez que llegaba un mensaje.
5. **Entrar y salir** era un fundido de 150 ms con el contenido subiendo. El video se
   mueve de costado.
6. **La subida** solo animaba el anillo y un velo tenue. «Reintentar» existía y la
   burbuja no lo pasaba.
7. **La cabecera** solo apagaba una línea y achicaba el nombre un 6 %.

## 3. El motor: `shared/src/chatMotion.ts`

Es puro y no tiene dependencias. Tiene test (`chatMotion.test.ts`). Cada función
que el APK usa en un estilo animado es un *worklet* de Reanimated y corre en el
hilo de UI. La web convierte los mismos números a CSS (`cssMotion`, `cssEasing`).

| Constante o función | Valor o qué decide |
| --- | --- |
| `MOTION_MS` | panel 300 · miniatura 240/180 · alto 240 · foto 240 · mensaje 320 · escribiendo 160 · envío 320 (columna 200) · foto enviada 260 · menú 60 y hoja 240/120 (medidos, sin usar: las hojas tienen los suyos) |
| `MOTION_CURVES` | `decelerate` (0.22, 0.61, 0.36, 1) · `accelerate` (0.3, 0, 0.8, 0.15) · `standard` (0.4, 0, 0.2, 1), la del envío: un test la compara con las posiciones leídas del video |
| `motionDuration(name, reduced)` | 0 si el teléfono pide reducir el movimiento |
| `headerFoldProgress` / `headerFoldLook` | lote b: 0 → 1 en 40 dp; la segunda línea se va, el nombre baja 8 dp al medio de la barra, la foto se achica a 0,8 y aparece el borde |
| `arrivedKeys` / `thumbEnterDelay` | lote c: solo entran las miniaturas nuevas, cada una 30 ms después de la anterior, con un tope de 4 |
| `uploadVisual(state, ratio)` | lote d: a media opacidad y a 0,92 mientras sube, plena y a su tamaño al llegar, «Reintentar» si falla |
| `textFlies` · `flightStart` / `flightEnd` / `flightAt` | e′: qué texto vuela (sin enlace, cita ni foto; ≤ 280 caracteres y 6 líneas) y dónde está en cada cuadro, en el marco de la barra de escribir |
| `shouldAnimateArrival` / `messageEnterFrom` / `LiveArrivals` | lote e: entra solo lo que llega en vivo; de otros, al final del chat y de a ≤ 3; lo propio, siempre. Nunca al abrir ni una página de historial |

Reglas del motor, que valen para todos los lotes:

- **Nada cambia de alto de golpe.** Un alto que crece o baja se anima en 240 ms. El campo de
  varias líneas también: al enviar vuelve a una en 240 ms (`writingBar/useFieldCollapse.ts`).
- **Nada se desmonta a mitad de una animación.** Lo que se va primero termina su
  salida.
- **Ninguna animación es infinita.** El indicador «escribiendo…» se apaga solo.
- Reducir movimiento (sistema o navegador) deja todo en 0 ms.

## 4. Lotes

Cada lote cierra con su test unitario, `quick_check` y un commit, con el as-is en
el mismo commit. Al final del último van los gates, el push, el deploy en Torre y
el OTA. Antes de tocar la pantalla de chat y antes de cada OTA se coordina con la
sesión «ui-lote-2», que rediseña esa pantalla al mismo tiempo.

### a) Lista ↔ chat

- **APK:** la transición del sistema (`animation: 'default'` del stack). En Android 13+
  el chat entra desde +10 % con fundido y la lista cede a −10 %; al volver, al revés.
  Reemplaza al `fade` de 150 ms (15/12) y a `ios_from_right` (20/10).
- El contenido ya no sube por su cuenta ni los mensajes entran en cascada (prototipo
  «ui-lote-2»): dentro de una pantalla que se desliza eran dos movimientos.
- En el panel (tablet, teléfono girado) no hay stack: el chat entra 36 dp desde la
  derecha con fundido en 300 ms (`ChatPushIn`).
- **Web:** `oneui-chat-push/back` de «ui-lote-2», que ya es horizontal.

### b) Cabecera del chat que se compacta

- La segunda línea de la cabecera (miembros, «en línea», cliente) se pliega con
  el scroll del historial, en 40 dp (`headerFoldProgress`). El nombre baja al medio
  de la barra, la foto se achica y aparece el borde inferior.
- La barra **no cambia de alto**: la línea se apaga y sube 8 dp, sin desmontarse.
  Es el patrón de la cabecera de la lista (`ChatsHeader` + `compactHeader`,
  sesión «fix-push-badge-header»): `useAnimatedScrollHandler` y estilos en el
  hilo de UI.
- Web: igual, con una variable CSS que escribe el `onScroll` en un
  `requestAnimationFrame`.

### c) Miniaturas en el compositor

- Al elegir fotos, cada miniatura nueva crece de 0,6 a 1 con fundido (240 ms,
  30 ms entre una y otra). Las que ya estaban no se mueven.
- La franja de miniaturas abre su alto en 240 ms: el texto baja suave (#6).
- Quitar una miniatura: se achica y se apaga (180 ms) y después las otras cierran
  el hueco (`LinearTransition`). En la web, `transition` sobre `width`/`opacity`.
- La foto entra fundida sobre su fondo gris (240 ms).

### d) Subida

- La foto que se envía aparece **a media opacidad y un poco más chica** y se aclara a
  medida que sube. Cuando el server la tiene, queda plena y crece a su tamaño (260 ms).
  La fila pendiente y la enviada son la misma vista y conservan el archivo local
  (`UploadedPicture.tsx`): con dos, la foto quedaba en blanco y volvía a cargar al
  confirmarse. Mientras carga, el fondo es gris, no el color de la burbuja. El anillo avanza animado, no a saltos.
- Si falla, la foto queda velada con el aviso y **«Reintentar»** visible y tocable en
  la propia burbuja. Nunca parece enviada.

### e) Enviar, mensajes nuevos y «escribiendo…»

- **Enviar texto (#8).** Al tocar enviar, la burbuja se dibuja encima del texto del
  campo y sube a su lugar en 320 ms; llega a su columna a los 200 ms
  (`SendFlightLayer.tsx`). **Sale en el toque (22/12):** la subida de la burbuja y la de la
  lista corren en el hilo de UI desde el cuadro en que se dibuja la burbuja, con el mismo tiempo
  y curva. La lista sube con el scroll sobre un espacio al final del contenido (`sendGlide`),
  porque FlashList agranda su contenido recién cuando el hilo de JS queda libre; la fila se monta
  en ese espacio sin verse y la burbuja no se cambia por la fila hasta entonces. Va en una capa **sobre la barra de escribir**, dentro del
  marco que el teclado y el panel de emojis levantan: no mide la ventana y no la
  recorta nadie. Aparece antes de que la lista dibuje la fila. La fila real espera
  invisible y toma su lugar al aterrizar (`sendFlight.ts`, puro con test). Si la fila
  no llega, la capa se va sola a los 1,5 s.
- **No vuelan**: un texto con enlace o cita, uno muy largo, un comando, ni la vista de
  lista de un espacio (no tiene burbujas). Entran como los demás.
- **Enviar foto (#9).** La fila sube 36 dp desde la barra con fundido (320 ms).
- Un mensaje de otra persona que llega en vivo sube 18 dp con fundido y entra 14 dp
  desde su lado (320 ms). La lista **se desliza** al final en vez de saltar.
- El ícono de enviar crece al reemplazar al micrófono (180 ms).
- No se anima: al abrir el chat, una página de historial, una tanda de más de 3
  (ponerse al día) ni con movimiento reducido (`shouldAnimateArrival`).
- «escribiendo…» entra y sale con fundido de 160 ms en el lugar del subtítulo de la cabecera.
- **Además, al final de la lista (18/12, José 17/12: «como lo muestra Claude Code»):** la foto de quien
  escribe (hasta 3) y tres puntos que giran (`shared/typingOrbit.ts`, medido a 76 fps: un punto a los
  200 ms, tres a los 400, vuelta de 590 ms lento-rápido-lento, 2,3-3,8 dp). Abre su alto en 160 ms;
  se va en un cuadro al llegar el mensaje. La misma órbita, con la palabra y los segundos, es la espera
  de una app o de Lila (`shared/waitLine.ts`).
- **«Ponme al día» (18/12, prototipo aprobado por José):** flota sobre la lista y nunca la mueve. Al pedirlo,
  la misma órbita con «Lila está leyendo el chat…» y los segundos. Se va plegándose desde su borde de arriba
  (escala 0,92 × 0,6 y fundido, 180 ms, curva «se va»; `MOTION_MS.catchUpFold`). Antes desaparecía en un cuadro.

## 5. Antes y después

Medido el 16/12/2026 en el emulador `lilafotos-qa` (Pixel 6, 2 núcleos, APK 0.1.195), en el
chat «QA-PC3 Cliente B» del espacio Test, cuadro por cuadro sobre la grabación. «Antes» es el
OTA `76e621a1`; «después», este código, puesto en el emulador antes de publicarlo.

| Momento | Antes | Después |
| --- | --- | --- |
| Entrar a un chat (Mac libre, 6 entradas de cada uno) | 1,0-1,1 s en dos tiempos: la pantalla y después los mensajes | 0,4-0,7 s en un solo movimiento |
| Enviar un texto | el teclado a menudo baja y sube ≈ 400 ms con toda la pantalla | el teclado no se mueve; la burbuja nace sobre el texto y sube |
| Salir | fundido sin desplazamiento | el chat sale a la derecha y la lista entra desde la izquierda |
| Enviar una foto | bloque del color de la burbuja, foto a plena opacidad | gris, foto a media opacidad y, al confirmarse, plena y a su tamaño |

- Con la Mac cargada (16-18) entrar llegó a 2,5 s: los tiempos del emulador sirven para comparar,
  no como cifra de un teléfono.
- La burbuja esperaba sobre el campo lo que tardara el hilo de JS en dibujar la fila (≈ 230 ms en el
  emulador). Corregido el 22/12 (§5-bis).
- Comprobado: borrador restaurado y enviado con y sin texto agregado (el campo queda vacío y de una
  línea), texto de varias líneas, dos envíos seguidos.
- Pendiente: un teléfono real, el AVD de gama baja y la tablet.
- Los OTA del 16/12 de madrugada (`38d7e793`, `a6f9f6af`, `07c93d00`) eran del runtime 20a385af.

## 5-bis. «Enviar se siente lento» (José, 22/12)

Video de José (APK, 360×780, cuadros variables hasta 120 fps), dos envíos medidos cuadro a cuadro:

- El campo se vacía y la burbuja aparece sobre él en el mismo cuadro (o uno después).
- **Después, quieta ≈ 190-210 ms**: esperaba a que la lista empezara a hacer sitio, y eso pasaba
  recién cuando el hilo de JS terminaba con el envío (evento de tamaño → `requestAnimationFrame` →
  `scrollToEnd` → re-render de la burbuja → `withTiming`; más 120 ms fijos en otro camino).
- Luego la lista **saltaba** en un cuadro (≈ 56 px) y la burbuja llegaba en 2-3 cuadros a ≈ 15 fps.
  En total ≈ 400 ms desde el toque, con 200 de ellos sin movimiento.

Corrección:

- **APK:** la burbuja sube y la lista se levanta en el hilo de UI desde el commit que dibuja la
  burbuja (la fila entra en ese commit: la cola se escribe sincrónica). Primero se intentó con el
  scroll y no se movía: instrumentado en el emulador, FlashList agrandó su contenido entre 0,4 y 4 s
  después del toque, según la carga. Ahora, desde el toque, el pie de la lista tiene un espacio del
  alto de la fila (`glideBy`: la burbuja más 13 dp, medido) y el scroll sube sobre él cuadro a cuadro
  (`useScrollConTeclado`); la fila se monta en ese espacio. Se mide entre dos marcas del contenido
  en las vistas ya confirmadas, no con `onContentSizeChange`. La burbuja espera en su lugar hasta
  entonces (`roomReady`, tope 5 s), así su fila nunca falta. Leyendo arriba no hay levantamiento.
- **El relevo (José 22/12: «quita el parpadeo de un cuadro»).** La primera versión subía la lista
  con una transformación y el scroll la relevaba cuando llegaba la fila: transformación y scroll se
  aplican en cuadros distintos, y la lista bajaba un cuadro (≈ 12 dp) en uno de cada tres envíos.
  Relevarla de a 4 dp por cuadro dejó un temblor de ±4 dp. Ahora solo el scroll mueve la lista. Dos
  trampas medidas en el emulador: (1) FlashList monta la fila primero con un alto estimado y la mide
  después; si el espacio se achicaba al montarse, el scroll quedaba corto un cuadro. El espacio queda
  entero hasta que termina el vuelo, y la lista se ajusta a la fila recién cuando el contenido dejó
  de cambiar 300 ms (`glideSettlesOn`). (2) El autoscroll de FlashList queda pendiente desde antes
  del toque (apagar `autoscrollToBottomThreshold` no lo borra) y su `scrollToEnd` iba al final del
  espacio, una fila de más: la lista subía un cuadro. Mientras dura el vuelo, el scroll es del vuelo
  (`glideOwnsScroll`): `scrollTo` y `scrollToEnd` desde JS no hacen nada, con un tope igual al del
  vuelo. 5 envíos seguidos: ningún cuadro hacia abajo y ninguna burbuja que desaparezca. Lo único
  que se mueve después es el ajuste suave a la fila ya medida (unos 11 dp, 150 ms).
- **Web:** la fila pendiente esperaba a IndexedDB (escribir y releer la cola): 100-160 ms en una
  computadora y 390-615 ms con la CPU a 4× (un teléfono), con el campo ya vacío y nada en pantalla.
  Ahora el texto se dibuja desde la memoria (`local/justQueued.ts`) en el mismo commit del toque, con
  su misma `clientKey`, y cede a la base cuando esta lo muestra: la burbuja sale 2-11 ms después de
  vaciarse el campo (headless, 1× y 4×).

## 6. Estado

| Lote | Estado | Dónde |
| --- | --- | --- |
| Motor | Hecho, con test | `shared/src/chatMotion.ts`, `shared/src/liveArrivals.ts` |
| a) Lista ↔ chat | APK hecho (16/12). Web: en un teléfono las dos pantallas a la vez con View Transitions (16/12); si el navegador no puede, `oneui-chat-push/back` | `NavegacionDeSesion.tsx`, `ChatOpeningMotion.tsx`; web `motion/screenMove.ts` |
| b) Cabecera del chat | APK y web hechos (16/12) | `HeaderFold.tsx`, `EncabezadoDelChat.tsx`; web `motion/headerFold.ts`, `.motion-fold-*` en `index.css` |
| c) Miniaturas | APK y web hechos | `StagedStrip.tsx`, `StagedFilesWeb.tsx` |
| d) Subida | APK y web hechos (16/12) | `UploadedPicture.tsx`, `AnilloDeSubida.tsx`, `PictureInBubble.tsx` |
| f) Escribiendo y espera | APK y web hechos (18/12): fila al final con foto y órbita; espera con palabra y segundos | `typing/TypingOrbit.tsx`, `typing/TypingRow.tsx`, `commands/WaitLine.tsx` (APK y web) |
| g) Tarjetas en vivo | APK y web hechos (18/12): barra de m³, tanque y franja sin señal, solo en vivo | `botBlocks/LiveFill.tsx`, `botBlocks/liveCard.ts`, `commands/offline/BandLine.tsx`; `shared/liveMotion.ts` |
| e) Enviar y mensajes nuevos | APK y web hechos (16/12). En la web vuela una copia de la burbuja sobre la barra y los mensajes de arriba suben con ella | `SendFlightLayer.tsx`, `sendFlight.ts`, `ArriveLive.tsx`, `writingBar/useFieldCollapse.ts`; web `useLiveRise.ts`, `motion/sendFlight.ts`, `motion/useArrivalMotion.ts` |

**Necesita APK** (para «rename-obrix»): el atrás predictivo (`predictiveBackGestureEnabled: true` en `app.json`, hoy en `false` desde la plantilla) daría la tarjeta que se achica al arrastrar (#2). Hay que probar antes que los `BackHandler` de hojas y visores siguen cerrando lo de arriba.

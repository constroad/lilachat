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
| 1 | 2,93-3,22 | **Lista → chat.** La lista se apaga en unos 50 ms. El chat aparece encima y su contenido sube unos 10-12 dp. El compositor sube con él. | ≈ 280 ms | desacelera |
| 2 | 1,80-1,98 · 5,27-5,53 | **Chat → lista** (atrás predictivo). Mientras el dedo arrastra, la tarjeta del chat se achica a ≈ 0,92, redondea las esquinas y baja un poco. Al soltar se funde con la lista. | ≈ 180 ms después de soltar | desacelera |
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
| 8 | 7,28-7,55 | **Enviar texto.** El texto del compositor se vuelve burbuja **en el mismo lugar** (el fondo aparece alrededor del texto en un cuadro) y vuela a su sitio en la conversación. A la vez, el compositor baja a una línea, el teclado se cierra, la flecha de enviar se convierte en «detener» y aparece «Sending…» en el campo. | ≈ 240 ms | desacelera |
| 9 | 19,0-19,5 | **Enviar con foto.** La franja de miniaturas se cierra primero. La miniatura sale del compositor, sube y crece hasta su lugar bajo la burbuja. Lo de abajo («Thinking…») baja suave para hacerle sitio. | ≈ 320 ms | desacelera |
| 10 | 6,00-6,33 | **Abrir el teclado.** La conversación sube junto con el teclado, sin salto. | ≈ 300 ms (sistema) | desacelera |

Lo que **no** se copia: Claude lleva el mensaje enviado **arriba de la pantalla**
y deja el resto en blanco para la respuesta, porque es un chat con una IA. Un chat
de trabajo sigue pegado al final, como hoy.

## 3. El motor: `shared/src/chatMotion.ts`

Es puro y no tiene dependencias. Tiene test (`chatMotion.test.ts`). Cada función
que el APK usa en un estilo animado es un *worklet* de Reanimated y corre en el
hilo de UI. La web convierte los mismos números a CSS (`cssMotion`, `cssEasing`).

| Constante o función | Valor o qué decide |
| --- | --- |
| `MOTION_MS` | entrar 280 · salir 180 · menú fuera 60 · hoja 240/120 · miniatura 160/140 · alto 180 · foto 240 · mensaje 220 · escribiendo 160 · vuelo del envío 240 · vuelo de la foto 320 |
| `MOTION_CURVES` | `decelerate` (0.05, 0.7, 0.1, 1) · `accelerate` (0.3, 0, 0.8, 0.15) · `standard` (0.2, 0, 0, 1) |
| `motionDuration(name, reduced)` | 0 si el teléfono pide reducir el movimiento |
| `headerFoldProgress` / `headerFoldLook` | lote b: 0 → 1 en 40 dp; la segunda línea se va antes de que aparezca el borde |
| `arrivedKeys` / `thumbEnterDelay` | lote c: solo entran las miniaturas nuevas, cada una 30 ms después de la anterior, con un tope de 4 |
| `uploadVisual(state, ratio)` | lote d: borrosa (6 dp) y con velo al empezar, nítida al llegar, «Reintentar» visible si falla |
| `flightFrom(origen, destino)` | e′: el desplazamiento y la escala con que nace la burbuja o la foto recién enviada, desde el texto o la miniatura del compositor; `null` sin medida o con una vieja (> 900 dp) |
| `shouldAnimateArrival` / `messageEnterFrom` | lote e: sube solo lo que llega en vivo, al final del chat y de a ≤ 3; nunca al abrir ni una página de historial |

Reglas del motor, que valen para todos los lotes:

- **Nada cambia de alto de golpe.** Un alto que crece o baja se anima en 180 ms.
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

- **APK:** hoy, `ios_from_right` (200 ms, la de atrás en parallax, decisión del
  20/10 «como WhatsApp»). Se pasa a lo medido (#1 y #2): `fade_from_bottom` en
  Android y el atrás predictivo del sistema. Es solo opción de JS de
  `react-native-screens`, así que sale por OTA. Si el atrás predictivo pide
  `enableOnBackInvokedCallback` en el manifiesto, eso va en el próximo APK
  (sesión «rename-obrix»).
- El contenido del chat sube 12 dp al revelarse (`RISE_DP.screen`), junto con el
  fundido que ya hace `useRevealWhenPlaced`.
- **Web:** «ui-lote-2» ya entrega `oneui-chat-push/back/rise` (300/360 ms). Se
  alinean a `MOTION_MS` cuando su lote esté en main, sin duplicar keyframes.

### b) Cabecera del chat que se compacta

- La segunda línea de la cabecera (miembros, «en línea», cliente) se pliega con
  el scroll del historial, pegada al dedo y en 40 dp (`headerFoldProgress`). El
  título se achica un 6 % y aparece el borde inferior.
- La barra **no cambia de alto**: la línea se apaga y sube 6 dp, sin desmontarse.
  Es el patrón de la cabecera de la lista (`ChatsHeader` + `compactHeader`,
  sesión «fix-push-badge-header»): `useAnimatedScrollHandler` y estilos en el
  hilo de UI.
- Web: igual, con una variable CSS que escribe el `onScroll` en un
  `requestAnimationFrame`.

### c) Miniaturas en el compositor

- Al elegir fotos, cada miniatura nueva crece de 0,6 a 1 con fundido (160 ms,
  30 ms entre una y otra). Las que ya estaban no se mueven.
- La franja de miniaturas abre su alto en 180 ms: el texto baja suave (#6).
- Quitar una miniatura: se achica y se apaga (140 ms) y después las otras cierran
  el hueco (`LinearTransition`). En la web, `transition` sobre `width`/`opacity`.
- La foto entra fundida sobre su fondo gris (240 ms).

### d) Subida

- La foto que se envía se ve **borrosa y con velo** al empezar y se vuelve nítida
  a medida que sube (`uploadVisual`). El anillo de progreso (`AnilloDeSubida`)
  avanza animado, no a saltos.
- Si falla, la foto queda velada con el aviso y **«Reintentar»** visible y
  tocable. Nunca parece enviada.
- Al terminar, el velo y el anillo se van con un fundido de 240 ms.

### e) Enviar, mensajes nuevos y «escribiendo…»

- **Enviar (segundo video, #8 y #9).** La burbuja propia nace donde estaba el
  texto del compositor y vuela a su lugar (240 ms, `flightFrom`). Cada foto o video
  enviado vuela desde su miniatura y crece hasta su lugar (320 ms). El compositor
  vuelve a una línea animando su alto (180 ms) y el botón de enviar cambia de
  ícono con un fundido. Si no hay medida (por ejemplo, el chat está lejos del
  final), la burbuja solo sube 8 dp.
- Un mensaje de otra persona que llega en vivo con el chat al final sube 8 dp
  con fundido y entra 6 dp desde su lado (220 ms, desacelera).
- No se anima: al abrir el chat, una página de historial, una tanda de más de 3
  (ponerse al día) ni con movimiento reducido (`shouldAnimateArrival`).
- «escribiendo…» entra y sale con fundido de 160 ms. No ocupa alto nuevo: aparece
  en el lugar del subtítulo de la cabecera.

## 5. Antes y después

Medido el 15-16/12/2026 en el emulador `lilafotos-qa` (Pixel 6, 2 núcleos), con la
Mac cargada (carga 16-28): los toques llegan tarde y los tiempos del emulador no
valen como cifra de un teléfono. Sirve para ver qué se mueve y cómo.

- **Antes:** el código del APK 0.1.194 (ningún OTA llegaba por el runtime cambiado).
- **Después:** OTA `a6f9f6af` (git 6b54852, runtime 20a385af), comprobado en
  Ajustes › Diagnóstico («Código en uso: Actualización a6f9f6af»).
- Video lado a lado: `design/capturas/chat-motion/antes-vs-despues.mp4` (fuera del
  repo, en la carpeta de capturas). Seis clips: abrir, historial, volver, adjuntar,
  quitar y enviar, en el chat «QA-PC3 Cliente B» del espacio Test.
- Lo que se ve: antes, el texto enviado desaparece y la burbuja aparece de golpe;
  después, la burbuja sube desde el compositor. Las miniaturas crecen al adjuntar
  y se achican al quitarlas, y el compositor cambia de alto sin salto.
- `gfxinfo` del recorrido «antes» (sin la carga del arranque): 1145 cuadros, 32 %
  lentos, p90 61 ms. El «después» no se comparó con la misma cifra: el recorrido
  cambió al repetir el envío.
- **Error encontrado y corregido:** el OTA `38d7e793` dejó la cabecera del chat sin
  nombre (el `Text` con `flex-1` dentro de `FoldingTitle` quedó con alto 0). Lo
  corrigió `a6f9f6af`.
- **Hallazgo ajeno a este spec:** al entrar a un chat, el PSS pasa de 228 MB a
  520 MB. El panel de emojis se monta oculto (`PREMOUNT_MS` en `ChatBottom`) y en
  esta cuenta abre en Stickers, que decodifica los stickers animados
  (`penfeizhou` APNG/WebP). Con la Mac cargada eso dio un ANR: el hilo principal
  quedó esperando a `FrameDecoderExecutor`. Va al dueño del panel.
- Pendiente: la corrida en el AVD de gama baja.
- Data QA en cero: cada mensaje de prueba se borró con «Eliminar para todos»
  desde la app. Quedan sus avisos «Se eliminó este mensaje».

## 6. Estado

| Lote | Estado | Dónde |
| --- | --- | --- |
| Motor | Hecho, con test (15/12) | `shared/src/chatMotion.ts` |
| Publicado | OTA `a6f9f6af` (16/12, runtime 20a385af, git 6b54852) | |
| a) Lista ↔ chat | APK hecho: stack con `fade` (150 ms) y el contenido sube 12 dp en 280 ms (`ChatOpeningMotion`). Web: queda el `oneui-chat-push` de «ui-lote-2» (300 ms) | `NavegacionDeSesion.tsx`, `chatMotion.ts` de la app |
| b) Cabecera del chat | APK hecho | `HeaderFold.tsx`, `EncabezadoDelChat.tsx` |
| c) Miniaturas | APK y web hechos | `StagedStrip.tsx`, `StagedFilesWeb.tsx` |
| d) Subida | APK y web: arco animado y velo que se aclara. **Sin desenfoque en el APK**: cambiar `blurRadius` a cada aviso vuelve a procesar la foto (25 veces por subida) y en gama baja cuesta cuadros; el velo cumple esa función. «Reintentar» queda en el aviso de fallo que ya existe | `AnilloDeSubida.tsx` |
| e) Enviar y mensajes nuevos | APK hecho: vuelo desde el compositor y subida de los mensajes en vivo; «escribiendo…» se funde | `liveArrivals.ts`, `ArriveLive.tsx`, `HeaderFold.tsx` |

**Necesita APK** (para «rename-obrix»): el atrás predictivo (`predictiveBackGestureEnabled: true` en `app.json`, hoy en `false` desde la plantilla) daría la tarjeta que se achica al arrastrar (#2). Hay que probar antes que los `BackHandler` de hojas y visores siguen cerrando lo de arriba.

**Pendiente en la web:** cabecera que se pliega (b) y vuelo del envío (e).

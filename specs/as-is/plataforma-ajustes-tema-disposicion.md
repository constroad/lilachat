# As-is · Plataforma · Ajustes, tema, disposición e instalación de la web

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`. Desde el APK 0.1.195 llama al server en `obrix.constroad.com` (lilachat.constroad.com queda de alias; `plataforma-marca.md` §3).

## 1. Qué es

La carcasa de la app: la pantalla de Ajustes, el tema claro u oscuro, el tamaño de
letra, cómo se reparte la pantalla (barra de abajo, riel, giro, tablet, dos paneles),
el almacenamiento y la web como PWA instalable (Android e iPhone).

**Fecha de corte:** 17/11/2026.
Fuentes: código, `git log`, `specs/PLANES-FLUIDEZ-IOS-PWA.spec.md` §3 y
`specs/ARCHITECTURE.spec.md` §45.27 (giro y tablet), §81 (fuente), §114 (almacenamiento).

## 2. Qué hace hoy

### APK

- **Ajustes** (`app/src/settings/SettingsScreen.tsx`). Desde el 16/12, la **opción B** que
  eligió José (prototipo `out_o9/v7`); reemplaza su «espacio primero» del 24/10. Debajo del título,
  «Cuenta, avisos y apariencia», y de arriba abajo:
  1. **Perfil** (`ProfileCard`): foto, nombre y teléfono. Al tocarla, la página «Perfil»: foto y
     nombre (`PerfilAjuste`) y estado (`PresenceSetting`).
  2. **El espacio abierto** (`spaces/SpaceCard.tsx`): «Dueño · 48 miembros» y cuatro accesos
     (Miembros, Canales, Apps, Invitar; este solo con código). Al tocar el nombre, la página del
     espacio: ajustes, miembros y roles (con las solicitudes), canales, apps, invitar con su
     código, medios y cambiar de espacio. Filas y accesos salen de `shared/src/spaceSections.ts`
     (`spaceSettingsRows`, `spaceShortcuts`, `spaceCardLine`).
  3. Notificaciones · Apariencia · Fondo del chat · Tamaño de letra, cada una con su valor a la
     derecha.
  4. Privacidad y seguridad · Dispositivos vinculados (cuántos) · Almacenamiento (cuánto ocupa) ·
     Copia de seguridad (hace cuánto; si algo falla, lo dice debajo).
  5. Chats · Mensajes destacados · Ayuda y versión (la instalada, o «Nueva 0.1.x»).
  6. Cerrar sesión y Borrar mi cuenta, en rojo. Al pie, el logo.
- **Páginas de Ajustes** (`settings/SettingsPage.tsx`, sobre `PantallaEnModal`; solo se montan
  al abrirlas): *Notificaciones* (vista previa, conexión permanente y, si Android apagó los
  avisos, «Activar los avisos», que abre sus ajustes), *Privacidad y seguridad* (bloqueo con
  huella, confirmaciones de lectura, bloqueados), *Chats* (grupos como lista, respuesta
  automática y Medios, que dentro de un espacio está en la página del espacio), *Ayuda y
  versión* (buscar actualizaciones, diagnóstico, invitar a alguien y «Solo tú»:
  `OnlyYouSection`, «Ver incógnitos» del superadmin y «Respaldo del servidor» del operador).
  - Un enlace del espacio cierra la página antes de abrir lo suyo: puede terminar en un chat y
    la página se dibuja sobre toda la ventana.
  - La respuesta automática se guarda también si se sale con Atrás sin dejar el campo.
  - El tamaño de Almacenamiento se mide 0,8 s después de ver Ajustes la primera vez y al volver
    de su pantalla (`storage/useStorageTotal.ts`). Los destacados no muestran cuántos son: habría
    que pedirlos al server cada vez.
  - La misma consulta de versión (`useActualizacionesDeLaApp`) publica el aviso para la píldora
    que sale sobre cualquier pantalla (28/11, `plataforma-versiones-ota-respaldo.md`).
- **Filas y controles:** `ui/FilaDeAjuste.tsx`, `ui/Interruptor.tsx`, `ui/Segmentado.tsx`,
  `ui/Rotulo.tsx`, `settings/OwnSwitchSetting.tsx`, `settings/preferencias.ts`,
  `ui/prefStore.ts`.
- **Tema** (`app/src/ui/tema.tsx`): le dice a NativeWind el modo y lo recuerda. Los
  colores son variables CSS de `shared/src/tema.ts`; las clases no cambian.
- **Color de personas, canales y espacios sin foto** (José 16/12, los del prototipo `out_o9/v7`; hasta
  entonces eran pasteles en claro y apagados en oscuro): seis tonos sólidos, iguales en claro y
  oscuro, con blanco encima (`avatar-1`…`avatar-6`, `on-avatar` en `shared/src/tokens.ts`). El tono
  sale del nombre (`shared/src/channelTone.ts`), el mismo en la lista, la cabecera y el detalle.
  Personas: dos iniciales (`initialsOfName`); un número sin nombre, el ícono de persona. Grupos: el
  ícono de grupo, todos en `avatar-3`. Canales: # o candado (`ui/ChannelTile.tsx`, APK y web).
  Borradores: teñido, con su ícono en el acento. Espacios y clientes: la tinta del tema. Apps sin
  logo: `badge`. Los contadores de no leídos también van en `badge` con blanco. Lo dibujan
  `ui/Avatar.tsx` y `SpaceLogo` en las dos apps.
- **Fuente del chat** (`ui/chatFont.ts`, `ui/monoFont.ts`): Pequeña, Mediana, Grande.
- **Disposición** (`app/src/ui/disposicion.ts`, puro): `apaisada`, `tablet` (lado corto
  ≥ 600 dp), `amplia` (las pestañas pasan a un riel) y `dosPaneles` (lista y chat lado a
  lado). `app.json` permite girar (`orientation: default`) y tablet (`supportsTablet`).
  - **One UI, lote 3 (15/12, prototipo `out_o9/v5` › Tablet):** con `amplia` el riel va de arriba
    abajo (84 dp: logo, pestañas con el ícono en una píldora de 56 × 34 y la palabra debajo, y al
    pie el lápiz de 54 en la lista personal y el avatar), **sin espacios** (el espacio se elige con
    el selector de arriba a la izquierda de la lista). La cabecera y **todas las pestañas** van en
    la columna izquierda y el chat abierto se queda a la derecha en cualquier pestaña
    (`chatQueSeVe` ya no mira la pestaña). `dosPaneles` también en el **teléfono girado** cuando el
    chat cabe (≥ 340 dp); la lista mide `listWidth`: 400 en tablet, 300–400 según el ancho. Un solo
    buscador: el de la lista.
  - Chat al lado de la lista: `ui/PanelDeChat.tsx` (`SideChatInsets`: el chat llega arriba, con el
    margen de la barra de estado, como el riel y la lista).
    Al lado de la lista, la cabecera del chat (y la de una app) no lleva flecha de volver, como el
    prototipo (`ui/sidePanel.ts`, contexto que pone `SideChatInsets`, con test). Un chat abierto sobre
    la pila (teléfono parado, o desde un aviso aunque sea tablet) la conserva. En la web ya era así
    (`showBack` solo con `panel === 'conversation'`).
  - **Anchos medidos** (`ui/availableWidth.tsx`): cada columna (la izquierda y la del chat) mide su
    ancho con `onLayout` y lo que dibuja adentro lo lee con `useAvailableWidth` (tarjetas de bot,
    archivos, álbumes, stickers, emojis, guiños, enlaces de notas, servicios, informes, medios); fuera
    de una columna medida, el ancho de la ventana. Con el riel y el chat al lado, la ventana miente.
  - Verificado en el emulador (15/12) con la variante `.dev` sobre Metro: teléfono parado y girado, y
    tablet parada y apaisada (`wm size 1600x2560`, densidad 320, sobre el mismo AVD con sesión).
  - Márgenes del sistema: `ui/margenes.ts`, `ui/useMargenes.ts`.
- **Navegación:** `ui/TabsShell.tsx`, `ui/BottomNav.tsx`, `ui/bottomTabs.ts`.
  Personal: Chats · Llamadas · Pendientes · Encuestas. En un espacio: Chats · Llamadas ·
  Directorio; «Menciones» es pestaña solo en un espacio de prospectos, cuya lista no tiene la
  tarjeta de Hilos y Menciones (`barPlaceOf`, `tabsFor`; José 16/12, prototipo `v5`).
  Desde el 15/12 (rediseño One UI, lote 1, prototipo `out_o9/v5`): **Ajustes salió de la
  barra** y lo abre solo el avatar de arriba a la derecha (`OwnAvatarButton` en
  `ui/ChatsHeader.tsx`); la pestaña `ajustes` sigue existiendo y sobrevive al cambiar de
  espacio. La barra es una cápsula flotante de 62 dp sobre el fondo, con la pestaña
  activa en una píldora `bg-primary/10`; vive en su propia franja (no tapa las
  pantallas). El lápiz de la lista personal es el botón redondo de 62 dp junto a la barra
  (`NewChatRoundButton`; se esconde al seleccionar o en Deudas). Girado o en tablet,
  el riel va sobre el fondo de la lista y lleva las mismas pestañas y al pie el lápiz (48 dp) y el avatar; con menos de
  480 dp de alto va sin logo, con las pestañas juntas y con scroll. Cuando el riel sí muestra
  su logo (tablet, `disposicion().railLogo`), la cabecera de la lista va sin ícono, también en un
  espacio: solo el nombre y la flecha (José 16/12). Con el teléfono girado el ícono se queda. La cabecera de la pestaña
  admite un subtítulo (`AppHeader.subtitle`: «Recientes», «48 personas en CONSTROAD»).
- **Capas en la misma ventana** (plan de fluidez F1): `ui/overlay/*`, `ui/Sheet.tsx`
  con arrastre para cerrar. `ui/Modal.tsx` usa el host más cercano. Desde el 16/12 toda
  `Sheet` flota como la del prototipo: 10 dp a los lados y abajo (o el alto de los botones de
  Android), radio 30 en las cuatro esquinas y, con `tone="background"`, el gris `sheet`. Le
  dice a su contenido cuánto mide (`KnownWidth`). Una hoja de opciones se arma con
  `ui/SheetMenu.tsx` (título de 18 dp y fila con ícono) dentro de `CardRows`.
- **Preguntas y avisos** (16/12): ninguna pantalla abre el cuadro de Android ni el del
  navegador. En la app, `ui/ask/alert.ts` tiene la firma del `Alert` de React Native y
  `ui/ask/AskHost.tsx` (montado en `App.tsx`, sobre todo lo demás) lo dibuja en una tarjeta
  flotante: dos respuestas cortas van lado a lado; más, o largas, una por línea con «Cancelar»
  al final; la acción única va rellena (roja si borra). Muestra todas las opciones (Android
  cortaba en tres) y tocar fuera o Atrás equivale a «Cancelar»; una elección sin «Cancelar»
  ni `cancelable` espera. La lógica es pura: `ui/ask/questions.ts`. En la web, `ui/ConfirmDialog.tsx`
  (`QuestionCard`) y, para código sin pantalla, `ui/showNotice.tsx`. Dos pruebas impiden volver
  a los cuadros del sistema: `noNativeAlert.test.ts` y `showNotice.test.tsx`.
- **Listas en tarjetas** (16/12): `ui/CardRows.tsx` para pocas filas; en una lista
  virtualizada, `ui/cardList.ts` + `ui/CardSlice.tsx` dibujan la tarjeta fila por fila.
  `ui/SectionLabel.tsx` es el rótulo gris y `ui/IconTile.tsx` el cuadro de color de cada tipo
  (recordatorio, checklist, evento, llamada).
- **Almacenamiento** (`settings/storage/StorageScreen.tsx`, `StorageFilesScreen.tsx`,
  `localBuckets.ts`, `useLocalStorage.ts`): lo que ocupa en el teléfono, «Liberar» por
  grupo, archivos de más de 5 MB y los chats más pesados. Lee también
  `GET /api/me/storage`.
- **Otros:** `ui/ErrorBoundary.tsx` por pantalla, `ui/permisos.ts`, `ui/rutas.ts`,
  `ui/botonAtras.ts`, `ui/screenHold.ts` (pantalla encendida mientras graba o baja).

### Web/PWA

- **Ajustes** (`web/src/settings/SettingsPanel.tsx`): la misma opción B del APK (José 16/12):
  perfil, tarjeta del espacio con sus accesos, grupos con el valor a la derecha y páginas con
  flecha. En la computadora ocupa el lugar de la lista (antes flotaba en una esquina); en el
  teléfono, toda la ventana con la barra de pestañas encima, sin ninguna encendida. Se cierra con
  la X, con un clic afuera o con Escape (en una página, Escape vuelve a la lista); un chat que se
  abre desde un aviso también lo cierra. Las filas son `ui/SettingsRow.tsx`.
  - Propio de la web: activar los avisos de este navegador, bloqueo de pantalla, «Solicitudes» en
    la página del espacio, instalar y la versión en «Ayuda y versión», «Usuarios de Obrix» en
    «Solo tú». Medios y Mensajes destacados salen solo en la computadora.
  - No tiene dispositivos vinculados, copia de seguridad, respuesta automática ni editar el
    nombre y la foto: son del APK.
- **Tema** (`web/src/ui/tema.ts`, `ThemeToggle.tsx`, `public/tema-inicial.js` para no
  parpadear al cargar). El riel violeta de la «opción A» terminó el 16/12 (José: «que
  el riel quede claro como el prototipo»). Las listas van sobre el fondo del prototipo One UI (`#f3f3f5` y
  `#000000`) con tarjetas `surface` en los dos modos; su lila terminó el 16/12 (José: «el fondo
  debe respetar el prototipo»).
- **Disposición** (`web/src/layout.ts`):
  - Desde 900 px, dos paneles. Debajo, uno solo con «entrar y volver».
  - Ancho de la lista arrastrable (280–560 px, **370 por defecto** desde el 15/12, como el
    prototipo); la conversación nunca baja de 420 px. La lista se pliega con el botón de
    arriba a la derecha de la lista (`CollapseButton`).
  - **Escritorio One UI (lote 3, 15/12, prototipo `out_o9/v5` › Escritorio):** riel de 72 px,
    lista y chat a lo ancho hasta llenar la ventana, sin tope (José 16/12: el de 1600 px
    dejaba la app al medio al bajar el zoom a 60 %).
    La lista usa la misma cabecera que el teléfono, sin logo: el único ícono es el del riel
    (José 16/12, también en un espacio) (selector del espacio
    arriba a la izquierda con el contador de otros espacios, «Chats» grande y «N sin leer»,
    filas en tarjeta), sin el relleno de la barra flotante ni el avatar (`desk` en `ChatList`
    y `SpaceChatList`). Un solo buscador: el de la lista. Sobre el chat, las **migas**
    (`rail/DeskCrumbs.tsx`, `breadcrumbOf` en `layout.ts`): «CONSTROAD › Canales ›
    obra-miraflores» (Clientes, Prospectos, Apps, Canales, Grupos, Directos o Notas; en lo
    personal empieza en «Obrix»).
- **Riel** (`web/src/rail/AppRail.tsx`, lote 3): el logo arriba (vuelve al inicio), las mismas
  pestañas que la barra flotante del teléfono (personal: Chats · Llamadas · Pendientes ·
  Encuestas; en un espacio: Chats · Llamadas · Directorio; en uno de prospectos, también Menciones) y
  el avatar al pie, que abre Ajustes. **Sin espacios en el riel**: el espacio se elige con el
  selector de arriba a la izquierda de la lista. Va sobre el fondo de la
  lista con una línea fina, los íconos en gris y la pestaña activa en una píldora del acento, en
  claro y en oscuro (16/12, como el prototipo; sin tokens propios). Medios y Mensajes destacados pasaron a Ajustes (como en el APK) y Destacados
  sigue en el ⋮ de la lista; los enlaces del espacio (invitar, miembros, ajustes del espacio)
  también están en Ajustes en el escritorio, que ocupa el lugar de la lista (16/12).
- **Páginas** (16/12, prototipo `callsList` y `directorio`; `ui/Overlay.tsx` con `look="page"` y
  `ui/pageHost.tsx`): Llamadas, Directorio, Pendientes y Menciones ocupan la columna de la
  lista en la computadora, con la conversación al lado, y toda la ventana en el teléfono. Las
  que son pestaña (`tab`) conservan la barra de abajo y no llevan ✕; Menciones e Hilos se
  cierran con la flecha. Sin columna (escritorio de Dali) salen como diálogo. `Overlay` tiene
  además `plain` (formularios) y `sheet` (hoja flotante de radio 30). Las piezas comunes son
  `ui/ListCard.tsx`, `ui/SegmentedTabs.tsx` y `ui/menuStyle.ts`.
- **Teléfono** (`rail/MobileNav.tsx`, `mobileTabs.ts`, `rail/ListColumn.tsx`): bajo 900 px
  no hay riel. Desde el 15/12 (rediseño One UI, lote 1, prototipo `out_o9/v5`) la barra
  flota sobre la lista: cápsula traslúcida con desenfoque (14 px a los lados, 18 px +
  zona segura abajo, 62 px de alto), la pestaña activa en una píldora teñida del acento.
  Pestañas: personal Chats · Llamadas · Pendientes · Encuestas; en un espacio Chats ·
  Llamadas · Directorio, y Menciones solo en el de prospectos (cuatro como máximo).
  Llamadas abre el historial (`CallsHistory`). **Ajustes salió de la barra**: lo abre el avatar de arriba a la
  derecha de la lista, y en el teléfono ocupa toda la ventana, con la barra encima (16/12). El lápiz de la lista personal es el botón redondo de 62 px junto a la barra
  (en un espacio no hay). Las listas se rellenan abajo para que la barra no tape la
  última fila; la columna de Dali reserva ese alto (`reserveBar`). El aviso del pie
  sube sobre la barra.
- **Cabecera de la lista en el teléfono** (15/12, `chat/phoneList/`): la marca y un
  «Chats» de 32 px con «N sin leer» se desplazan con la lista; la barra compacta con
  «Chats» entra con un fundido que sigue al scroll (15/12 noche, sin salto). Personal: logo de Lilachat + «Obrix» + flecha (abre el
  selector de espacios; nunca «Personal»); a la derecha solo
  el avatar: el ⋮ (`ChatListMenu.tsx`) queda en el escritorio. En el teléfono el lápiz abre «Nuevo chat» con grupo, borrador y
  deuda, y «No leídos» trae «Marcar todo como leído», como el APK (17/12). Un espacio: ver `plataforma-espacios-y-canales.md`. Sin el botón de tema
  (está en Ajustes › Apariencia) ni el lápiz (pasó a la barra).
- **Shell móvil** (solo con `pointer: coarse`, 05/11):
  - `pwa/visualViewport.ts`: `--app-height` y `data-keyboard` para el teclado; `--keyboard-now` y `--keyboard-last` para el panel de emojis (16/12).
  - `ui/tema.ts` y `vite.config.ts`: las barras del teléfono (`theme-color`) llevan el fondo de la app en el modo elegido; la app instalada toma `manifest.json` o `manifest-dark.json` según ese modo (16/12).
  - `pwa/conexion.ts`: «Sin conexión» es una franja sobre la app y su espera empieza de nuevo al volver a ella (16/12). `pwa/useBackCloses.ts`: «Atrás» cierra lo que está abierto sobre el chat (detalle en `plataforma-fluidez-y-planes.md` › Plan 3).
  - `viewport-fit=cover` y safe areas; campos a 16 px (Safari no hace zoom).
  - `pwa/driveCaches.ts` (30/12): cerrar sesión borra las cachés del Drive del service worker (`obrix-drive-previews`, `obrix-drive-pictures`); ver `obra-drive.md` §2-quater.
  - `pwa/touchHold.ts`: toque sostenido de 450 ms muestra lo que el ratón muestra con hover.
  - `pwa/pullToRefresh.tsx`: deslizar para actualizar.
  - `pwa/conexion.ts`: un corte corto no muestra cartel.
- **Instalar la PWA:**
  - `pwa/installPrompt.ts`: captura `beforeinstallprompt` desde `main.tsx`. Tras «Instalar», la franja dice «Instalando Obrix…»,
    «Obrix quedó instalada» solo cuando el teléfono la tiene (`getInstalledRelatedApps`, hasta 90 s; por eso los dos
    manifiestos llevan `related_applications`), o «No se pudo confirmar la instalación» con los pasos (17/12). El APK y la PWA
    conviven, las dos como «Obrix» y con el mismo ícono. Recargar con la instalación a medias no la ofrece de nuevo
    (`INSTALLING_KEY`, 10 min) ni si el teléfono ya la tiene: José quedó con tres.
  - **Cuál está abierta** (17/12): «Ayuda y versión» dice `PWA 0.1.x`, `Web 0.1.x` (navegador) o `APK 0.1.x`, y lo mismo al pie de Ajustes, bajo el logo.
  - `pwa/InstallStrip.tsx` dentro de la lista: iPhone «Ver cómo»; Android lleva al APK
    de LilaStore salvo que la cuenta ya lo tenga (`useHasAndroidApp.ts`,
    `GET /api/me/android-app`); en computadora no sale.
  - `pwa/installOffer.ts`: cerrarla la duerme 14 días; vuelve una vez y luego solo queda
    en Ajustes. Instalar no cuenta como cerrarla: quien la desinstala la vuelve a ver (16/12).
  - En la primera pantalla de Ajustes, bajo el perfil (antes, dentro de «Ayuda y versión»), un Android al que Chrome no le ofrece instalar ve «Instalar Obrix en este teléfono»
    con los pasos del menú ⋮ (16/12).
  - `pwa/iosInstall.ts` + `IphoneInstallGuide.tsx`: la guía sale ANTES de entrar,
    porque la sesión de Safari no pasa a la app instalada. No sale si llegó con un enlace
    de invitación, llamada o correo. En Chrome de iPhone dice «Abre esta página en Safari».
- **Almacenamiento** (`web/src/storage/StorageChoice.tsx`): cuánto usa el navegador
  (`navigator.storage.estimate`).
- **Manifest** (`web/public/manifest.json`) `standalone` con íconos.

### Fondo del chat (15/12)

José 15/12: los dibujos de obra se veían mal y rompían lo premium; cada persona elige su
fondo, «como un market».

- **Catálogo** (`shared/src/chatBackgroundCatalog.ts`, puro): 29 fondos en 6 grupos —
  Básicos (Degradado, por defecto; Puntos; Liso), Degradados (Lila, Grafito, Arena,
  Verde salvia, Azul niebla, Lila y cielo), Auroras (Atardecer, Océano, Nebulosa, Bosque,
  Desierto, Medianoche: cuatro colores que se funden sobre una base teñida, como un fondo
  de pantalla de teléfono, sin archivo de imagen; José 15/12 pidió «imágenes premium»), Texturas (Puntos finos, Líneas diagonales,
  Cuadrícula, Topográfico), Colores (Lavanda, Cielo, Menta, Pistacho, Marfil, Durazno,
  Rosa, Coral, Gris perla) y Dibujos de obra. Cada uno con receta clara y oscura: color
  base, luces suaves desde las esquinas y como mucho una textura fina. Es el ÚNICO lugar
  con hex de fondos.
- **Dibujo** (`shared/src/chatBackgrounds.ts`): `chatBackgroundCss` (web, capas CSS) y
  `chatBackgroundSvg` (APK, un solo SVG a pantalla completa). Las texturas son una baldosa
  SVG (`chatBackgroundTextures.ts`); el topográfico se calcula una vez (curvas de nivel de
  un relieve periódico, sin costura). Un id desconocido dibuja el por defecto.
- **Server:** `GET/PUT /api/me/chat-background` (`meRoutes.ts`) → `{ id }`. Se guarda en
  `User.chatBackground`; sin elegir, o con un id que salió del catálogo, responde
  `degradado`. Un id fuera del catálogo da 400. Se borra con la cuenta (`accountPurge`).
- **APK:** `ui/chatBackground.ts` recuerda la elección en el teléfono (abre el chat sin
  esperar) y la trae del server al iniciar y al volver a primer plano
  (`settings/chatBackground/ChatBackgroundHost.tsx`, montado en `NavegacionDeSesion`).
  Elegir aplica al instante y guarda; si el server lo rechaza, vuelve al anterior (salvo
  que ya haya otra elección más nueva). `chat/FondoDelChat.tsx` dibuja un solo `SvgXml`
  detrás de la lista, quieto al hacer scroll. Ajustes → «Fondo del chat» (debajo de
  Apariencia) y el ⋮ del chat («Fondo del chat», último) abren la MISMA galería
  (`ChatBackgroundGallery.tsx`): grupos, baldosas con forma de teléfono y un mini chat de
  dos burbujas cortas («¿Ya salió?» / «Va en camino», para que no se corten a 5 por fila), ✓ en la elegida; 3 por fila en el teléfono y 5 en tablet
  (`galleryLayout.ts`, con el ancho que mide la galería en `onLayout`: con el de la ventana el
  padding de la pantalla hacía saltar la tercera baldosa; cada baldosa dibuja su SVG a su
  tamaño exacto, que con «100%» dejaba una franja. E2E del 15/12).
- **Web:** `chat/background/chatBackgroundStore.ts` (recuerdo en `localStorage`, consulta
  al server como mucho una vez por minuto: al abrir un chat, al volver a la pestaña y al
  abrir Ajustes). `ListaDeMensajes` pinta `chatBackgroundCss` en el contenedor que no
  hace scroll (se fue la regla `.chat-fondo` de `index.css`). Ajustes → «Fondo del chat»
  (`ChatBackgroundChoice`) y el nuevo ⋮ de la cabecera del chat (`ChatHeaderMoreMenu`,
  hoy con una sola opción) abren la galería en un `Overlay` ancho (3 por fila en el
  teléfono, 5 desde `sm`).

### Shared

- `tema.ts` (paleta de los dos modos, `variablesDeTema`), `tokens.ts`, `chatFont.ts`,
  `flatLayout.ts`, `storage.ts` (`BIG_FILE_BYTES` 5 MB), `panelTab.ts`.

## 3. Diferencias APK vs web

| Tema | APK | Web/PWA |
| --- | --- | --- |
| Ajustes | Pantalla completa por grupos | Panel flotante, más corto |
| Ajustes que solo tiene el APK | Perfil, vinculados, conexión permanente, respaldo, respuesta automática, diagnóstico, buscar actualizaciones | — |
| Ajustes que solo tiene la web | — | Instalar, activar avisos del navegador |
| Ancho | Riel de arriba abajo, lista y chat al lado: tablet y teléfono girado (lote 3) | Riel desde 900 px, sin espacios, a todo el ancho; barra flotante en el teléfono (15/12) |
| Dos paneles | Tablet con ancho | Desde 900 px |
| Modo claro «opción A» | **No verificado** en el APK (el commit es solo web) | Sí |
| Almacenamiento | Teléfono + reporte del server | Solo la cuota del navegador |

## 4. Historia reciente

- **17/12** · **Atrás en la web del teléfono** (José: «ingreso a un hilo, doy atrás y en lugar de volver al chat se sale»). Solo el panel de emojis registraba una entrada en el historial. Ahora todo lo que se abre encima es una capa (`web/src/pwa/backLayers.ts`, gancho `useBackCloses`):
  - Con algo escrito o tomado sin guardar, salir (Atrás, Escape, la × o tocar fuera) pregunta «¿Descartar lo que escribiste?»: `Overlay` con `unsaved`, o `ui/useAskToClose.tsx` en una pantalla propia. Un formulario nuevo lo pasa.
  - Con puntero `coarse`, el historial tiene tantas entradas de la misma dirección como capas abiertas (`state.over`). «Atrás» cierra la de arriba; cerrar con la × devuelve su entrada.
  - Una pantalla con pasos dentro (carpetas, formulario) pide una entrada por paso desde que se abre: Chrome salta las que la página agrega sola después de un «Atrás».
  - Lo llevan `Overlay`, `QuestionCard`, `useDismiss`, `ui/MenuRoot.tsx` (menús de Radix) y cada pantalla propia. **Una capa nueva que no use esas piezas llama a `useBackCloses`.** No lo llevan el bloqueo de pantalla, el ingreso ni las llamadas.
  - La flecha del chat vuelve a la lista de la que se abrió (`state.above`), no agrega otra encima; un chat abierto por un aviso tiene la lista debajo.
  - En una computadora el historial queda como estaba.

- **18/10** · La app gira y tiene tablet (FL10).
- **21/10** · Web: logo, modo oscuro, fondo de puntos, lista que se arrastra y se pliega;
  el riel como WhatsApp Web con Medios.
- **22/10** · Almacenamiento en la app y en el navegador. Llamadas en el riel. Pestañas
  montadas (0.1.142).
- **24/10** · Ajustes con el espacio abierto arriba (e-34).
- **02/11–04/11** · Hojas en la misma ventana con arrastre y ripple nativo (plan 1).
- **05/11** · La web se instala y se usa en un iPhone; franja de instalar.
- **06/11** · La web del teléfono con la barra del APK y sin riel; «Instalar» en Android.
- **12/11** · Modo claro «opción A» en la web. Motivo: «muy triste, muy blanco».
- **13/11** · Las iniciales de Personal usan la tinta del riel en modo claro.
- **17/11** · La ficha de miembro web ya no se desborda a 390 px.
- **19/11** · «Borrar mi cuenta» al final de Ajustes en el APK y en la web (Google Play).
- **15/12** · APK con el rediseño One UI (lote 1): barra flotante sin Ajustes, lápiz
  redondo al lado, avatar que abre Ajustes (al pie del riel si está girado).
- **15/12** · Web del teléfono con el rediseño One UI (lote 1): barra flotante con
  Llamadas y sin Ajustes, botón redondo de nuevo chat, cabecera con el espacio arriba a
  la izquierda y el avatar que abre Ajustes. El escritorio conserva su riel.

- **15/12** · One UI, lote 3 (APK): riel de arriba abajo sin espacios, lista y chat lado a lado en
  tablet y en el teléfono girado, pestañas en la columna izquierda, anchos medidos con `onLayout`.
- **15/12** · One UI, lote 3 (web): escritorio de dos paneles con riel como el prototipo (riel
  sin espacios, cabecera de la lista del teléfono, migas sobre el chat, ancho máximo 1600).
  E2E headless con la API simulada a 1920, 1440, 1024 y 390.
- **16/12** · Paleta del prototipo One UI (`out_o9/v5`, «Grafito + lila»), en `shared/src/tokens.ts`
  y por eso en el APK y en la web a la vez. Motivo: José, «en el modo oscuro no veo que se
  parezca, en el modo claro tampoco»; la auditoría lado a lado
  (https://claude.ai/artifact/NJVruBpHqyxjKXHJrmqUod) mostró que la app seguía con Vivid Pulse.
  Oscuro: fondo `#000000`, tarjetas `#161618`, variante `#232326`, tinta `#f4f4f5`, gris
  `#a0a0a8`, chat `#0b0b0c`, burbuja ajena `#161618`, acento `#b39dff` con tinta encima; el
  riel y la lista de la web, neutros. Claro: fondo `#f3f3f5` bajo tarjetas blancas, tinta
  `#111113`, gris `#6c6c74`, chat `#eeeef1`, acento `#6a45d9`. Token nuevo `badge`/`on-badge`
  (`#6a45d9` / `#8b6cf0` con blanco): lápiz redondo, micrófono y enviar, contadores de no
  leídos y de la barra. La pestaña activa del panel de emojis y stickers va rellena de tinta,
  como sus chips. Los títulos de las pestañas del APK pasan a 30, 800, como «Chats». La web
  dibuja con Manrope (`typography.fontFamily`); el APK sigue con la fuente del sistema.
  La burbuja propia pasó a la tinta del prototipo el mismo día (negra en claro, blanca en oscuro). Se respetan el fundido del
  chat (CHAT-MOTION) y los fondos sin dibujos.
- **15/12** · One UI, lote 2 (web): en el teléfono, la lista vuelve de un chat con la animación `oneui-chat-back` (`rail/ListColumn.tsx`, decidida por `listEntersBack` en `chat/conversationMotion.ts` con la hora de `chat/lastChatClosed.ts`). No corre en la primera carga ni con `prefers-reduced-motion: reduce`.

## 5. Diseños de Stitch

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `e-34` Ajustes con el espacio y «Tu cuenta» | Reemplazado el 16/12 por la opción B de `out_o9/v7` | `SettingsScreen.tsx`, `SpaceCard.tsx`, web `settings/SettingsPanel.tsx` |
| `chats-claro`, `chats-oscuro`, `web-claro` | Reemplazado el 16/12 por la paleta del prototipo One UI | `shared/src/tokens.ts`; auditoría lado a lado del 16/12 |
| `r152-almacenamiento` | Implementado (22/10) | `StorageScreen.tsx` lo cita; PNG no está en INVENTARIO |
| `la-11-pwa-mide-en-apk` y otros `la-*` de la PWA | Fuera de este grupo (IAA) | INVENTARIO |

No hay diseño Stitch de la guía de iPhone ni de la franja de instalar: salen del banner
de Portal (PLANES §3.5).

## 6. Pendientes y deuda conocida

- La guía y la franja no se probaron en un iPhone real; tampoco el teclado de Safari ni
  instalar desde Compartir. **Según spec** (PLANES §3.5).
- Plan PWA: falta P0 completo (auditoría a 390 px de toda la app), P3 (Contact Picker,
  notas de voz, cámara propia) y P4 (página de iPhone en LilaStore). **Según spec.**
- Emojis de la web como en la app: pendiente. **Según spec** (PLANES §3.5).
- PLANES §3.5 aún lista «el riel resta 64 px en el teléfono» como pendiente; ya se
  cerró el 06/11 (bajo 900 px no hay riel). El spec quedó viejo. **Verificado en código**.
  **Verificado en código** (`Shell.tsx:482`).
- `Shell.tsx` tiene 659 líneas: por encima del tope de 600 del estándar.
  **Verificado en código** (`wc -l`).
- No hay Maestro de giro ni tablet para la app. **Verificado** (`app/.maestro/`). El lote 3 se recorrió a mano en el emulador con capturas.

## 7. Pruebas

**Unit (APK):** `app/src/ui/chatBackground.test.ts`, `app/src/settings/chatBackground/galleryLayout.test.ts`, `app/src/ui/disposicion.test.ts`, `bottomTabs.test.ts`,
`margenes.test.ts`, `pestanas.test.ts`, `overlays.test.ts`, `layers.test.ts`,
`sheetGesture.test.ts`, `sheetFrame.test.ts`, `prefStore.test.ts`, `rutas.test.ts`,
`botonAtras.test.ts`, `screenHold.test.ts`, `avatarMotor.test.ts`,
`app/src/settings/storage/localBuckets.test.ts`.

**Unit (APK, 15/12):** `app/src/ui/bottomTabs.test.ts` (sin Ajustes en la barra),
`app/src/ui/compactHeader.test.ts` (plegado continuo de «Chats» y «N sin leer»: paso máximo por dp, sin histéresis),
`shared/src/channelTone.test.ts`.

**Unit (web):** `web/src/chat/background/*.test.ts*`, `web/src/layout.test.ts`, `web/src/rail/AppRail.test.tsx`, `web/src/chat/ChatListDesk.test.tsx`,
`MobileNav.test.tsx`, `mobileTabs.test.ts`, `chat/phoneList/phoneListLayout.test.ts`,
`chat/ChatListPhone.test.tsx`, `spaces/SpaceChatListPhone.test.tsx` (15/12), `web/src/ui/tema.test.ts`, `chatFont.test.ts`,
`useDismiss.test.tsx`, `Overlay.test.tsx`, `web/src/pwa/*.test.ts*` (9: conexión,
oferta de instalar, toque sostenido, deslizar, evento de instalar, franja,
`visualViewport`, rutas del SW, iPhone), `web/src/storage/StorageChoice.test.tsx`.

**Unit (shared):** `tema.test.ts`, `chatFont.test.ts`, `flatLayout.test.ts`,
`storage.test.ts`, `panelTab.test.ts`, `chatBackgrounds.test.ts`.

**Unit (server):** `server/test/storageReport.test.ts`, `server/src/chatBackgroundRoute.test.ts`.

**Maestro:** ninguno de esta área.

**E2E registrado:** 15/12, fondo del chat: APK debug contra producción en el emulador con la
cuenta QA (galería desde Ajustes y desde el ⋮, Puntos, Liso y Nebulosa en oscuro; Degradado,
Puntos y Liso en claro; vuelto a Degradado y Sistema) y web de producción solo lectura
(Degradado oscuro, ⋮ y galería). Capturas en la carpeta de notas `fondos-del-chat/`.
05/11, stack local con Chromium a 390×664 táctil, agente de iPhone,
como admin e ingeniero (PLANES §3.5). 12/11, modo claro revisado en producción.

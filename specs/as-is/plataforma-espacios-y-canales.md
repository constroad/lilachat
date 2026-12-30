# As-is · Plataforma · Espacios de trabajo y canales

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`.

## 1. Qué es

El «modo empresa» de Lilachat, como Slack: espacios con miembros, roles, código de
ingreso, invitaciones, canales (públicos, privados, #general, de cliente y
compartidos entre espacios), miembros ocultos y borrado del espacio.

**Fecha de corte:** 17/11/2026 (APK 0.1.189).
Nació el 21/10 (E1/E2, commit `bcee0786`). Fuentes: código, `git log`,
`specs/INGRESO-POR-ESPACIO.spec.md` §8–§10 y `specs/ARCHITECTURE.spec.md` §6.1-ter.

Fuera de este archivo: las apps/bots del espacio (`bots-api-y-tarjetas.md`), el
contenido de los canales de cliente (cobranza, Drive, informes), Dali y el mapa de obra.

## 2. Qué hace hoy

### Server

- **Rutas** (`server/src/workspaceRoutes.ts`, `/api/workspaces`):
  - `GET /` mis espacios (`?incognito=<id>` trae el oculto abierto), `POST /` crear.
  - `GET /preview/:code` y `POST /join` (con límite por IP).
  - `GET /invitations`, `POST /invitations/:id/accept`.
  - `PATCH /:id`, `POST|DELETE /:id/logo`, `POST|DELETE /:id/camera-logo`, `POST /:id/delete`, `POST /:id/leave`.
  - Logo de la cámara (27/11, José: el avatar redondo en la app y el ícono cuadrado en las fotos): `cameraLogoUrl`
    opcional del espacio (`setWorkspaceLogo(…, field)`); la marca de la cámara usa `stampLogoOf` (shared: el de la
    cámara, si no el del espacio). Se cambia en «Ajustes del espacio», fila «Logo de la cámara» (web
    `CameraLogoRow.tsx`, APK `CameraLogoRow.tsx`); la cámara lo lee con `useCurrentSpaceLogo` (web) y `useStampLogo`
    (APK: cámara y Áreas). Constroad tiene desde el 27/11 el avatar redondo de la marca nueva (propuesta A).
  - `GET|POST /:id/members`, `PATCH|DELETE /:id/members/:memberId`.
  - `GET|POST /:id/channels`, `DELETE /:id/channels/:chatId`, `POST …/join`.
  - `GET|POST|DELETE /:id/channels/:chatId/shares…`, `GET …/people`,
    `GET /:id/share-invites`, `POST /:id/share-invites/:chatId`.
  - `GET|POST|DELETE /:id/emojis…` (emojis propios del espacio).
  - Rutas de clientes y visitas (`/:id/clients/*`, `/:id/visits/*`): otro as-is.
- **Invitar por correo** (`workspaceInviteRoutes.ts`, `workspaceEmailInvites.ts`):
  `POST /:id/invites` y `DELETE /:id/invites/:inviteId`. El server manda el correo por
  constroad-auth (`authClient.sendInvitation`, desde el 12/11). Responde `emailSent` y
  `emailError`. Tope de constroad-auth: 5 por hora y destino.
- **Reenviar desde «Invitados» (José 19/11, Globofast).** Cada correo invitado dice cuándo se
  invitó («Invitado por correo el 12 nov», `emailInviteLine` en shared) y tiene «Reenviar» junto a
  retirar, en web y APK. Reenviar es el mismo `POST /:id/invites` con el correo: manda otro correo
  con el cargo guardado en la invitación. La invitación de Lilachat no vence. El código de 6 dígitos
  que pide la persona al entrar sí vence (constroad-auth); al fallar dice «Toca Reenviar el código».
- **Lógica** (`server/src/workspaces.ts`): crear, código, unirse, listar, `addByPhone`,
  `updateMember`, `rejectRequest`, `leaveWorkspace`, `claimPhoneInvites`,
  `incognitoWorkspaces`.
- **Roles:** `owner`, `admin`, `member`, `guest`. Estados: `active`, `pending`,
  `invited`, `deactivated`. Política: `open` o `approval` (`shared/src/workspaces.ts`).
- **#general** (`workspaceGeneral.ts`): todo miembro activo está. «Ana se unió al
  espacio» cae ahí. Un espacio viejo recibe su #general al primer vistazo.
- **Canales** (`workspaceChannels.ts`): un grupo con `channel`. Público o privado.
  En un espacio solo se crean canales, no grupos (desde el 28/10).
- **Categorías de un canal** (30/11): en Ajustes del canal, «Categorías» ordena sus enlaces como IA Links.
  Los admins del canal la encienden, la apagan y crean, renombran o unen categorías; todo miembro ve, filtra y mueve.
  Detalle en `chat-notas.md`.
- **Canales compartidos** (`sharedChannels.ts`, `sharedChannelModel.ts`, desde el 11/11):
  como Slack Connect. Solo un admin comparte; no se comparten #general ni los canales
  de cliente. Si quien comparte también es admin del otro espacio, queda activo; si no,
  espera a un admin. El espacio que recibe puede dejar de verlo.
  En la lista del espacio que recibe, cada espacio dueño es su propio bloque, como
  «External connections» de Slack (José 19/11): una línea fina de ancho completo
  arriba de cada bloque y otra bajo el último (`border-outline/15`, sin tarjeta ni
  color), cabecera con logo, NOMBRE, 🔗 apagado, cantidad y flecha de plegar, y sus
  canales con 16 px más de sangría (`ChannelRow nested`). Las filas del bloque ya no
  llevan 🔗: lo dice la cabecera. Un canal propio compartido hacia afuera lo conserva.
  Web `SpaceChatList.tsx`; APK `SpaceChatsScreen.tsx` (la línea de abajo la pone la
  sección siguiente, que ya tiene la suya).
- **Salir o ser desactivado** (`workspaceChats.ts`, `reachedElsewhere`): la persona
  sigue en los canales que el espacio comparte con otro donde sigue activa (12/11).
- **Miembro oculto** (`hiddenMembers.ts`, 12/11): `hidden: true` en su
  `WorkspaceMember`, solo por la base. No sale en directorio, conteos, menciones,
  «Info» ni «Te agregó». En incógnito solo lee: `ensureNotIncognito` (en
  `chatService.ts`) rechaza sus mensajes. Detalle en `plataforma-admin.md`.
- **Avisos de espacios** (`workspaceNotices.ts`): «tus espacios cambiaron» por socket
  a quien toca un cambio (solicitud, aprobación, rol, desactivación). Desde el 16/12, aprobar, rechazar o
  retirar una solicitud también se lo dice a todos los dueños y admins: la fila se va en cada dispositivo.
- **Solicitudes a la vista** (José 16/12): la web lleva sobre la lista la misma fila «Solicitudes» que la app
  (`PendingRequestsRow.tsx` en cada una), solo para dueños y admins; abre «Pendientes». En un espacio con
  Dali, que no tenía ninguna, va sobre las pestañas (en la computadora, dentro de la cabecera). Las de otro
  espacio cuentan en el número junto al título (`unreadElsewhere`) y salen como «2 solicitudes» en el
  selector de espacios, en las dos. La web vuelve a pedir los espacios al volver a la vista y al reconectar
  (`useSpacesCatchUp.ts`). La notificación está en `plataforma-avisos-push.md`.
- **Borrar un espacio** (`workspaceDelete.ts`, 10/11): solo el dueño, escribiendo el
  nombre. Marca `deletedAt`, guarda miembros en `deletedWithSpace`, desinstala apps.
- **Purga** (`workspacePurge.ts`, 11/11): cada 6 h borra de verdad lo eliminado hace
  más de 30 días (`PURGE_AFTER_DAYS`). Los archivos en disco quedan.
- **Info del espacio** (`workspaceInfo.ts`) y el aviso «se unió» (`joinNotice.ts`).

### APK

Carpeta `app/src/spaces/`:

- Entrar y crear: `WelcomeScreen` (e-01), `JoinSpaceScreen` (e-02), `RequestCard`
  (e-03), `CreateSpaceScreen` (e-04), `YourSpacesScreen` (i-03).
  - **One UI (José 16/12, prototipo `out_o9/v9`):** en «Únete con un código», al validar el código el logo
    de la empresa entra junto al de Obrix (`SpacePair`, tiempos en `markMotion.ts`) y se puede pegar con un
    toque; `useJoinSpace` lleva la búsqueda, el ingreso y el retiro. La solicitud enviada muestra el logo con
    su reloj y también el error al cancelar. En «Crea el espacio», el rubro se elige en una hoja con
    `SPACE_RUBROS`. La web hace lo mismo en `JoinSpaceDialog`, `CreateSpaceDialog` y `SpacePair`.
- Lista del espacio (12/12): trae los no leídos de sus canales antes de abrirlos (`usePrefetchUnread`) y, al apoyar el dedo en un canal, lee su primera página y pide sus miembros (`warmBeforeOpen`). Detalle en `chat-mensajes.md`.
- Lista de chats con el rediseño One UI (15/12, lote 1, prototipo `out_o9/v5`, variante
  «Elegir espacio: arriba a la izquierda»):
  - Cabecera (`ui/ChatsHeader.tsx`, `ui/BottomNav.tsx › AppHeader`): arriba a la izquierda
    el selector (`SpaceSwitcherButton`): logo del espacio de 34 dp con el de Lilachat en
    su esquina, nombre (18 dp, 800) y ▾; en Personal, logo y «Obrix» (nunca
    «Personal»). Conserva el número de otros espacios; el subtítulo de miembros se fue.
    A la derecha el ⚡ (`SpaceQuickActions`, ícono liso sin fondo ni relleno), el ⋮ de
    Deudas en Personal, y el avatar (abre Ajustes).
  - Debajo, «Chats» (32 dp, 800) y «N sin leer» (`unreadChatCount`; «Todo leído» con
    cero; Dali solo el título), sobre el aviso de cumpleaños. Desde el 15/12 (noche) el
    título va DENTRO del scroll de la lista (`ChatsListTopContext`: primer elemento del
    `Animated.ScrollView` del espacio y del encabezado de la `FlashList` personal, junto al
    buscador): sigue al dedo, se atenúa y se achica, y en la barra el selector de espacio se
    desvanece mientras «Chats» aparece (`ChatsBarTitle`). Todo en el hilo de UI con
    `useAnimatedScrollHandler` y las curvas puras de `ui/compactHeader.ts`; nada cambia de
    alto ni se monta o desmonta. En Dali el título queda fijo arriba (su lista no informa
    el scroll).
  - Buscador en píldora; Hilos y Menciones en una tarjeta de dos mitades y, debajo,
    «Marcar todo como leído» como enlace chico (`ReadAllRow`).
  - Secciones (`ui/oneUi.ts`): rótulo de 13 dp en gris y las filas en una tarjeta de
    radio 26 (Clientes, Canales, compartidos, Directos, Apps), con una línea fina entre
    filas desde donde empieza el texto (`ui/CardRows.tsx`, `ROW_LINE_CLASS`, José 16/12).
    Nombres en negrita de 16 y avatares de 48. Cada canal lleva un cuadro
    de 44 dp con # o candado en el tono de su nombre (`channelToneOf` de shared, la misma
    paleta `avatar-1…5` de las personas) y su último mensaje; cada cliente, un cuadro en
    tinta (`bg-on-surface`, negro en claro y claro en oscuro). La lista personal: chips
    con borde (el activo relleno de tinta), «Archivados» en su tarjeta y las filas en una.
- Moverse: `SpaceSwitcherSheet` (e-06), `SpaceChatsScreen` (e-07, con secciones),
- Orden de la pestaña «Chats» del espacio (José 22/12, lo vio en Dali en el APK): en cada sección lo que tiene algo sin leer (o «Marcar como no leído») va primero, y luego lo más reciente (`unreadThenRecent` de `shared/src/chatOrder.ts`, igual en el APK y la web). Canales: sin leer primero, luego #general y por nombre (`spaceSections`). «Clientes»: sin leer primero, luego el último movimiento, para que «Ver más» no esconda uno sin leer (`splitClients`). El server lista los chats en el orden en que se crearon: el orden lo pone siempre la pantalla.
- Chat propio con el asistente (José 17/12; desde el 18/12 ya no va fijo arriba: confundía): es la primera fila de «Apps» (`spaceSections`, `GET /api/workspaces/:id/lila-chat`). Solo existe si un admin prendió «Chat y voz con Obrix» en Ajustes del espacio (`lilaChat` del espacio, nace apagado porque tiene costo; en producción solo Constroad) y la app de Agentes con `/lila` está instalada. Apagado, tampoco sale «Hablar con Obrix» (la píldora del chat propio ni la fila del ⚡) y el server rechaza la voz (`assistant_off`); escribir `/lila …` sigue igual. Detalle en `chat-medios-y-archivos.md`.
  `currentSpace.ts`, `seenSpaces.ts`, `spaceCache.ts`, `useSpaceChatsLive.ts`.
- Lista del espacio en vivo (03/12): mensaje nuevo, mi leído y «Eliminar para todos» se aplican con `applyLiveChatEvent` (`shared/src/listaEnVivo.ts`), igual en la app (`useSpaceChatsLive.ts`) y en la web (`useSpacesWeb.tsx`). Un borrado deja «Se eliminó este mensaje» sin recargar. Una edición todavía no actualiza la vista previa.
- Disco del navegador con límite (17/12): `useCached` y `prefetchSpace` esperan la copia guardada como mucho 1 s (`DISK_WAIT_MS`) y después piden al server igual; un IndexedDB trabado en el teléfono de José dejaba los espacios vacíos hasta deslizar. Las copias en memoria se olvidan solo al cambiar de PERSONA: cambiar la base por una en memoria (misma persona) ya no las borra.
- Salir de la cuenta (`forgetAllSpaces`) olvida también el mapa de obra y su enlace guardados en memoria (`forgetWorkMaps`, 30/12; ver `obra-mapa-etapas-y-capas.md`).
- `spaceDiskKey` (26/11): toda copia de un espacio vive bajo `lilachat:space-cache:<spaceId>:`, también el detalle guardado de un servicio (`plataforma-sin-senal.md`).
- Personas: `DirectoryScreen` (e-08), `MemberProfileScreen` (e-09), `MembersScreen`
  (e-10, pestaña Invitados), `MemberActionsSheet`, `memberUi.tsx`.
- Invitar: `InviteToSpaceScreen` (e-05): correo primero, luego WhatsApp.
- Canales: `ChannelsScreen` (e-15), `CreateChannelSheet` (e-16), `SharedChannelsApp`.
- Ajustes: `SpaceSettingsScreen` (e-12), `SpaceCard` (16/12: tarjeta con cuatro accesos y página del espacio, debajo del perfil en
  Ajustes), `IntegrationsSection`, `customEmojis.tsx`, `DeleteSpaceScreen`.
- Avisos de estado: `AddedToSpaceScreen` (e-13), `AccessRemovedScreen` (e-14).
- Entrada en espera: `heldEntry.ts` (un enlace de invitación que espera la sesión).
- Cliente HTTP de espacios y medios: `spacesApi.ts`. `mediaLibrary` lee «Medios» y, desde el 12/12,
  `chatShared` lee «Compartido en el chat» de un chat (`GET /api/media/chat/:chatId`).
  La web tiene el mismo cliente en `web/src/spaces/spacesApi.ts › chatShared`.

### Web/PWA

Carpeta `web/src/spaces/`:

- El logo del espacio se pinta junto con la lista (`SpaceLogo.tsx`, `decoding="sync"`, 16/12): antes quedaba en blanco un instante al volver del chat.
- Riel de espacios: `SpacesRail.tsx` (desde el 15/12, lote 3 de One UI, ya no va en el riel del escritorio: el espacio se elige arriba a la izquierda de la lista, como en el teléfono); `SpaceLogo.tsx`.
- Diálogos equivalentes al APK: `CreateSpaceDialog`, `JoinSpaceDialog`,
  `InviteToSpaceDialog`, `MembersDialog`, `MemberProfileDialog`, `DirectoryDialog`,
  `ChannelsDialog`, `CreateChannelDialog`, `SpaceSettingsDialog`, `DeleteSpaceDialog`,
  `AddedToSpaceDialog`, `AccessRemovedDialog`, `SharedChannelsWeb`, `WelcomePane`.
- Lista y navegación: `SpaceChatList.tsx`, `SpaceSwitcher.tsx`, `SpaceTitleMenu.tsx`,
  `SpacesLayer.tsx`, `useSpacesWeb.tsx`, `linkedChatSpace.ts` (un `/c/<chat>` de otro
  espacio abre en ese espacio), `pendingJoin.ts`, `openedChat.ts`.
- En el teléfono: `settings/SpaceCard.tsx` en Ajustes y la barra flotante
  (Chats · Llamadas · Directorio; Ajustes lo abre el avatar, 15/12).
- **Directorio** (16/12, prototipo `directorio`, APK y web): «N personas en <espacio>», una
  tarjeta por área, la más grande primero, y «Sin área» al final; si el espacio no usa áreas,
  por rol (`shared/src/directorySections.ts`). Cada fila abre la ficha y lleva escribir y
  llamar: llamar crea el 1:1 del espacio si no existía. Los filtros por área van en una fila que
  se desliza. Invitar es el botón de la cabecera.
- **Hoja «Espacios»** (16/12): «Obrix · Personal» y cada espacio en una tarjeta, el abierto con
  su visto relleno y los demás con el logo en gris, y al final «Unirme con un código» y
  «Crear un espacio» (`SpaceSwitcherSheet.tsx`, `SpaceSwitcher.tsx`). `CreateChannelSheet` usa
  el mismo estilo.
- Lista del espacio con el rediseño One UI (15/12, lote 1, prototipo `out_o9/v5`):
  - Teléfono (bajo 900 px): arriba a la izquierda el logo del espacio (34 px, esquinas de
    11 px) con el logo de Lilachat de 16 px en su esquina, anillado con el fondo, el
    nombre (18 px) y la flecha: abre el selector de espacios; conserva el punto de
    solicitudes y el número de otros espacios. Arriba a la derecha el ⚡ (`SpaceQuickActions`,
    ahora ícono liso sin fondo ni relleno, también en el escritorio) y mi avatar de 32 px
    (abre Ajustes). Debajo «Chats» (32 px) y «N sin leer» (`unreadChatCount`). La marca y
    el título se desplazan con la lista; la barra compacta con «Chats» aparece con un
    fundido que sigue al scroll px a px (`compactBarOpacity`, escrito directo en el
    elemento en cada cuadro; el umbral de `phoneListLayout.ts` solo decide si se puede
    tocar) (`chat/phoneList/PhoneListHeader.tsx`). El ⚡ y el
    avatar se dibujan una sola vez, fijos arriba a la derecha. El buscador es una píldora y
    las filas de cada sección (clientes, canales, grupos, directos, apps) van en tarjetas
    redondeadas con la línea fina entre filas (`ROW_LINES` en `phoneListLayout.ts`, 16/12).
    Sin código del espacio al pie (sigue en Ajustes).
  - En todo ancho: Hilos y Menciones son una sola tarjeta partida en dos, con su número, y
    debajo el enlace «Marcar todo como leído» mientras haya algo sin leer
    (`POST /api/chats/read-all` con el espacio; si falla, lo avisa). Cada canal lleva un
    cuadro redondeado de 44 px con # (o candado si es privado) en el tono de su nombre
    (`channelToneOf` → `bg-avatar-1…5`, tinta `text-primary`, `ui/ChannelTile.tsx`), y la
    fila muestra el último mensaje (`spaces/ChannelRow.tsx`). Un cliente lleva el mismo
    cuadro en tinta (`bg-on-surface`, edificio en el color de la superficie).
- `YourSpacesPage.tsx` (i-03) después del código.

### Shared

- `workspaces.ts`: roles, estados, `makeJoinCode`/`normalizeJoinCode`,
  `canManageMembers`, `canDeleteSpace`, `confirmsSpaceName`, `canChangeRole`,
  `canDeactivate`, `normalizeChannelName`, `withoutClosedIncognito`.
- `workspaceMembers.ts`: rótulos de rol, áreas (Obra, Planta, Flota, Admin.),
  acciones por miembro, filtros, fechas.
- `sharedChannels.ts`: reglas de compartir, pastilla del otro espacio,
  `shareInvitesStore` (una sola tienda para web y app).
- `clientChannels.ts`: canal vivo = movimiento en 60 días (`CLIENT_LIVE_DAYS`),
  grupos de Archivados.
- `welcome.ts`, `invitacion.ts`, `infoDeGrupo.ts`, `accionesDeMiembro.ts`.

- En la web (27/11), desactivar un miembro y cambiar el código del espacio preguntan con el diálogo propio
  (`ui/useConfirm`), no con `window.confirm`.

## 3. Diferencias APK vs web

| Tema | APK | Web/PWA |
| --- | --- | --- |
| Cambiar de espacio | Hoja `SpaceSwitcherSheet` | Riel a la izquierda; selector en el teléfono |
| Pantallas | Pantallas y hojas a pantalla completa | Diálogos sobre la lista |
| Ajustes del espacio | Tarjeta del espacio en Ajustes, debajo del perfil (16/12) | `SpaceSettingsDialog`, desde la misma tarjeta de Ajustes |
| Riel en el teléfono | No hay riel | Bajo 900 px no hay riel; barra flotante One UI (15/12) |

Las reglas de permisos son las mismas: vienen de `shared` y el server las aplica.

## 4. Historia reciente

- **22/12** · La pestaña «Chats» de cada espacio pone primero lo sin leer y luego lo más reciente, en cada sección y en «Clientes» (APK y web).
- **17/12** · Web en el teléfono: «Atrás» cierra el selector de espacios, los archivados y la búsqueda de la lista. Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».
  - Con algo escrito o tomado sin guardar, salir (Atrás, Escape, la × o tocar fuera) pregunta «¿Descartar lo que escribiste?» al crear un canal o un espacio.

- **21/10** · Espacios de empresa E1/E2: miembros, canales, riel, selector, código
  de ingreso. Directorio, perfil, miembros y roles, solicitudes, «Te agregaron»,
  «Sin acceso» y Medios (0.1.125).
- **22/10** · #general en cada espacio. Invitar por correo con pestaña Invitados
  (0.1.140). Listas que abren con lo ya visto (0.1.141).
- **24/10** · Ajustes del APK con el espacio abierto arriba (e-34).
- **25/10** · Ficha de persona con «Enviar mensaje»; «Agregar miembros» lista a los
  del espacio.
- **28/10** · En un espacio solo se crean canales. Emojis propios del espacio.
- **29/10** · Sección CLIENTES, Archivados y pestaña Servicios (f-01 a f-03). Bienvenida
  e-01 para cuentas nuevas.
- **01/11** · La hoja de espacios pedía la lista 4–5 veces por segundo: arreglado. Un 2xx
  sin la lista ya no tumba la app.
- **04/11** · Ingreso por espacio (i-03). La lista del espacio pinta una sola vez.
- **10/11** · El dueño puede eliminar un espacio.
- **11/11** · Purga a los 30 días. Canales compartidos entre espacios. El espacio que
  recibe puede dejar de verlo.
- **12/11** · Miembro oculto. Salir conserva los canales compartidos donde sigue activo.
  Invitación por correo enviada por el server. Un `/c/<chat>` de otro espacio abre en él.
- **13/11** · Incógnito solo lee. «Ver incógnitos» pasa a Ajustes › Superadmin.
- **17/11** · La ficha de miembro web ya no se desborda a 390 px.
- **19/11** · «Invitados» muestra la fecha de cada invitación por correo y permite «Reenviar».
- **19/11** · Los canales compartidos de otro espacio forman su bloque entre divisores, con sangría y sin 🔗 por fila (web y APK; José eligió el divisor estilo Slack sobre la tarjeta de color).
- **19/11** · El superadmin comparte un canal también con los espacios donde está incógnito (`shareTargets` + `GET /admin/incognito`, web y APK; José: «sistemas» de Inframaq con Globofast). El server ya lo aceptaba.
- **25/11** · `scripts/space-channels.ts` suma los `--join` a un canal que ya existe (antes lo saltaba); en un canal privado los agrega `--by` con `addMember`. Usado para Nikole, Leopoldo Campos, Cielo y Pachas en #oficina de Globofast. `scripts/topic-channel.ts` mueve un tema de avisos de una app a un canal, por `setTopicChannels`: el tema `informes` de agentes (las visitas técnicas) pasó de #general a #admin en Constroad y a #oficina en Globofast.
- **15/12** · APK: lista de chats con el rediseño One UI (lote 1): selector de espacio
  arriba a la izquierda, ⚡ liso y avatar, «Chats» con «N sin leer» que se pliega, tarjetas
  por sección, canales con cuadro de color y clientes en tinta.
- **15/12** · Web: lista del espacio con el rediseño One UI (lote 1): cabecera del
  teléfono con el espacio arriba a la izquierda, tarjeta de Hilos y Menciones con
  «Marcar todo como leído», canales con cuadro de color y clientes en tinta.
- **15/12 (noche)** · La cabecera saltaba al bajar la lista (video de José, 20:48). Causa,
  vista cuadro a cuadro: en el APK un booleano de JS pasaba a «compacto» al superar 48 dp
  y DESMONTABA el título grande, que estaba encima de la lista; la lista crecía ≈90 dp en
  un cuadro y brincaba bajo el dedo (en el video, el buscador pasa de medio tapado a
  entero de un cuadro al siguiente). Arreglo: el título vive dentro del scroll y la barra
  hace un fundido continuo atado al scroll en el hilo de UI; en la web, la barra compacta
  ya no aparece de golpe a los 60 px. Tests: `compactHeader.test.ts` (paso máximo por dp,
  sin histéresis) y `phoneListLayout.test.ts`.

## 5. Diseños de Stitch

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `e-01` Bienvenida | Implementado (29/10) | `WelcomeScreen.tsx`, `WelcomePane.tsx`; INVENTARIO lo marca |
| `e-02` Unirse con código | Implementado | `JoinSpaceScreen.tsx`, `JoinSpaceDialog.tsx` |
| `e-03` Solicitud enviada | Implementado | `RequestCard.tsx` (app y web) |
| `e-04` Crear un espacio | Implementado | `CreateSpaceScreen.tsx`, `CreateSpaceDialog.tsx` |
| `e-05` Invitar | Implementado | `InviteToSpaceScreen.tsx`, `InviteToSpaceDialog.tsx` |
| `e-06` Selector de espacios | Implementado | `SpaceSwitcherSheet.tsx`, `SpaceSwitcher.tsx` |
| `e-07` Lista del espacio | Implementado | `SpaceChatsScreen.tsx`, `SpaceChatList.tsx` |
| `e-08` Directorio | Implementado | `DirectoryScreen.tsx`, `DirectoryDialog.tsx` |
| `e-09` Perfil de miembro | Implementado | `MemberProfileScreen.tsx`, `MemberProfileDialog.tsx` |
| `e-10` Miembros y roles | Implementado | `MembersScreen.tsx`, `MembersDialog.tsx` |
| `e-11` Solicitudes | Implementado | commit `5d6e609b` (21/10) |
| `e-12` Ajustes del espacio | Implementado | `SpaceSettingsScreen.tsx`, `SpaceSettingsDialog.tsx` |
| `e-13` Te agregaron | Implementado | `AddedToSpaceScreen.tsx`, `AddedToSpaceDialog.tsx` |
| `e-14` Ya no tienes acceso | Implementado | `AccessRemovedScreen.tsx`, `AccessRemovedDialog.tsx` |
| `e-15` Explorar canales | Implementado | `ChannelsScreen.tsx`, `ChannelsDialog.tsx` |
| `e-16` Crear canal | Implementado | `CreateChannelSheet.tsx`, `CreateChannelDialog.tsx` |
| `e-34` Ajustes con el espacio arriba | Reemplazado el 16/12: el perfil va primero (opción B de `out_o9/v7`) | `SpaceCard.tsx`; spec §131 |
| `inc-02` Selector con «Ver incógnitos» | **No implementado, a propósito** | Sustituido el 13/11: va en Ajustes › Superadmin |
| `f-07` Canal que nace con la cotización | **Descartado** por José (29/10) | INVENTARIO |

No se abrió cada PNG en este corte: el estado sale de los archivos y del INVENTARIO.
La fidelidad visual fina no está auditada (no hay archivo en `design/stitch/auditorias/`
para las pantallas `e-*`).

## 6. Pendientes y deuda conocida

- El miembro oculto solo se pone y se quita por la base: no hay pantalla.
  **Verificado en código** (`hiddenMembers.ts`; decisión de José).
- Un canal NUEVO no suma solo a la admin puesta a mano en los canales de Globofast.
  **Según spec** (INGRESO §10).
- Recuperar un espacio eliminado es a mano (borrar `deletedAt` y devolver miembros).
  **Verificado en código** (`workspaceDelete.ts`).
- La purga deja los archivos en disco. **Verificado en código** (`workspacePurge.ts`).
- El enlace del correo sin sesión (correo escrito en «Entrar con mi correo») solo
  tiene test, sin prueba real. **Según spec** (INGRESO §9).
- Las pantallas `e-*` no tienen auditoría escrita contra el mockup. **Verificado**
  (carpeta `auditorias/` solo trae adm-01 y lv01–lv03).

## 7. Pruebas

**Unit (server):** `workspaces.test.ts`, `workspaceAdmin.test.ts`,
`workspaceGeneral.test.ts`, `workspaceDelete.test.ts`, `workspacePurge.test.ts`,
`sharedChannels.test.ts`, `hiddenMember.test.ts` (9 casos), `channelLifecycle.test.ts`,
`channelMembers.test.ts`, `chatSpaces.test.ts`, `server/test/joinNotice.test.ts`.

**Unit (shared):** `workspaces.test.ts`, `workspaceMembers.test.ts`,
`sharedChannels.test.ts`, `clientChannels.test.ts`, `welcome.test.ts`,
`accionesDeMiembro.test.ts`, `infoDeGrupo.test.ts`.

**Unit (APK):** `app/src/spaces/heldEntry.test.ts`. Las pantallas no tienen test propio.

**Unit (web):** `web/src/spaces/` trae 53 archivos de test; los de esta área:
`spaces.test.tsx`, `enterprise.test.tsx`, `currentSpace.test.tsx`, `spaceCache.test.tsx`,
`InviteToSpaceDialog.test.tsx`, `MemberProfileDialog.test.tsx`, `SharedChannelsWeb.test.tsx`,
`SpaceLogo.test.tsx`, `WelcomePane.test.tsx`, `pendingJoin.test.ts`,
`linkedChatSpace.test.tsx`, `SuperadminSettings.test.tsx`.

**Maestro:** ninguno para espacios (los flujos de `app/.maestro/` son de chat, Dali y alta).

**E2E registrado:** 12/11 en producción, invitación por correo a direcciones QA en el
espacio Test, luego retiradas (INGRESO §9).
19/11, web en producción, espacio Test: invitación a `qa-invitados-lilachat@yopmail.com` →
«Invitados» dice «Invitado por correo hoy» → «Reenviar» responde «Le reenviamos la invitación
a …» → retirada, «Invitados 0». El APK (OTA `933bc6f1`) quedó cubierto por tsc y lint, sin E2E.

- **17/12** · La lista de mis espacios (`useMySpaces`) y los chats de un espacio se vuelven a pedir solos si la primera carga falla: a los 2, 4, 8 y luego cada 15 s, con la app al frente (`sync/firstLoadRetry.ts`). Antes, con el server sin contestar, solo volvían al salir de la app y regresar.
- **22/12** · Web: la lista de un espacio conserva su sección «Clientes» sin señal. Los clientes se guardan en la base local de la persona (`useSpaceClients(jwt, spaceId, chatsKey, userId)`, `SpaceChatList.tsx`), y si la red falla quedan los guardados en vez de una lista vacía.

# As-is · Canal del cliente (servicios, cuenta, cobranza, valorización) y tutoriales

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`.

> Fecha de corte: **20/11/2026**. Fuentes: código de `main`, `git log` desde el 21/10,
> `specs/ARCHITECTURE.spec.md` (§155, §157, §160, §169–§181, «La plata… vive en Cuenta»,
> «Un servicio ocupa todo», 06/11), `specs/TUTORIALES-CANAL-CLIENTE.spec.md` y
> `design/stitch/INVENTARIO.md` (f-01…f-08).
> Informes, mapa, Drive, visita e IAA tienen su propio archivo `obra-*.md`; chofer y tramos, `obra-chofer-y-tramos.md`.

## 1. Qué es

Un canal por cliente dentro del espacio de empresa. Es el expediente de la obra: chat,
servicios, plata, plan de trabajo y pendientes. Los crea y actualiza Agentes con datos
de Portal (`PUT /api/bots/clients/:clientId`).

## 2. Qué hace hoy

### Pestañas del canal

`channelTabs` (`shared/src/clientAccess.ts`): **Chat · Cuenta · Servicios · Checklist ·
Pendientes**.

| Pestaña | Quién la ve |
| --- | --- |
| Chat | Todos |
| Cuenta | Quien ve montos (`access.money`): admins del espacio y marcados |
| Servicios | Quien tiene `services` o la marca vieja `files` |
| Checklist | Solo admins (`access.admin`) |
| Pendientes | Todos, cuando el canal tiene etapas |

**Una sola gramática (José 19/11, diseños cc-01…cc-06, `shared/src/serviceShell.ts`).** Desde 768 px
(`SHELL_WIDE_MIN_PX`, tablet y computadora) las pestañas del canal se quedan al abrir un servicio. En
el celular el servicio ocupa la pantalla con su flecha atrás (`serviceTakesScreen`). En el celular,
quien tiene Checklist y Pendientes ve una sola pestaña «Checklist» con el segmentado «Pendientes ·
Plan» (`channelTabsFor`, `checklistHoldsPending`); quien no tiene Checklist conserva su pestaña
«Pendientes». Quién ve cada pestaña no cambia (`channelTabs`).

### WhatsApp del cliente (José 23/12, fase 1)

- **Sin banner automático (José 23/12, tarde: «quita el banner… al tocar el mensaje que me salte el modal»).** Nada
  se abre solo: la oferta del server (`offer`) y la píldora de pendientes ya no se muestran. Lo único que envía es
  «Enviar al grupo de WhatsApp» en el menú de una foto o un video (solo admins), o «Enviar» en la tarjeta de la
  pestaña: abre una **ventana** (web: diálogo centrado `fondo-whatsapp` + `banner-whatsapp`, `role=dialog`) con las
  miniaturas, el mensaje opcional, el grupo, «Cancelar» (cierra sin guardar nada; reemplaza «Ahora no») y «Enviar N»
  con sus 5 s para deshacer. APK: la misma ventana es una hoja (`WhatsappSendSheet.tsx`, `ui/Sheet` keyboard="avoid")
  que abre «Enviar al grupo» de la barra de selección; ahí «Deshacer» vuelve a elegir sin llamar al server y lo que
  se deja fuera no queda pendiente. Lo que sigue sobre banner y píldora describe la versión de la mañana del 23/12.
- **Miniaturas de lo que espera y lo que salió (José 24/12, captura de COPSAC).** La pestaña y la hoja dibujaban las
  fotos solo con la página cargada del chat; las de hace horas (57 `later` del 23/12, seqs 210-364 con el chat en 424)
  salían como cuadros grises. El GET trae `thumbs` (los mensajes de `pending` y de los archivos del registro, sin
  eliminar, con las URL absolutas de `toClientMessages`) y web y APK los suman a los del chat con
  `withWhatsappThumbs` (shared; gana la copia del chat). Un envío de archivos `failed` trae «Enviar de nuevo»
  (`whatsapp-reintentar-<id>`; regla única `whatsappRetryOf`, shared). Fotos de personas: la hoja con lo que no llegó
  (`whatsappRetrySeqs`). Foto o video de un bot (25/12, seq 431 quedó `failed`: el reintento iba por el camino de
  personas y no hacía nada): reenvía su pedido (`whatsappBotFileRetry`: `seq` + `file` + el `text` de la línea + el
  mismo grupo por `groupKey` del log, o por nombre). No se ofrece si ese lugar ya salió o está saliendo (otra línea
  del log, escrita junto a su marca `whatsappFiles`). Un rechazo queda bajo la línea (`whatsapp-reintento-error-<id>`).
  - **El reintento lleva el mensaje (José 26/12, OBRA AUCALLAMA: al reintentar salió solo el video).** La hoja (APK) o
    el diálogo (web) del reintento abre con el texto de la línea ya escrito (`whatsappRetryOf` → `{kind:'sheet', seqs,
    message}`, recortado a `WHATSAPP_CAPTION_MAX`); sin texto, vacía. Una línea que falló al subir desde la caja
    guarda sus pies también cuando el server la rechaza (`whatsappUploadLanded`).
  - **Una línea fallida cuyos archivos salieron después se lee enviada** (`settledWhatsappLog`, en el GET): sin
    rechazo ni «Enviar de nuevo». Personas: todos sus seqs con marca `sent`. Bot: otra línea `sent` del mismo lugar.
  - `failed` de 08:03 del 26/12 (seq 481, video 4,8 MB, pie de 172): el archivo ya estaba en Obrix (13:03:25 UTC) y el
    envío salió en el mismo segundo, así que no fue el bloqueo del teléfono. La corrida de agentes quedó abierta
    (`responses: 0`, sin `/respond`): Obrix dio el fallo a los 14 s (3 s de webhook + 8 s de espera). El espejo no
    recibió nada a las 08:03. El reintento de 08:17 llegó al grupo a los 19 s, también sin `/respond` (marcado
    `failed`; el eco lo pasó a enviado). La causa está del lado de agentes/Portal, fuera de Obrix.
  - `failed` de COPSAC (23/12, seq 224): lapso de Portal 82a54c20a (`release-whatsapp-forwards.ts`).
- **Leer el grupo (José 24/12: «muéstralo solo para admins»).** Obrix no lee el número de la empresa: agentes copia
  cada grupo de sus líneas en un espacio de Dali (`Chat.whatsappId`, «OBRA AUCALLAMA» con 169 mensajes el 24/12 en el
  espacio «Dali», del mismo dueño que «Constroad»). El GET trae `group {messages, people}` (`clientWhatsappGroup.ts`):
  los últimos 60 mensajes de los grupos del cliente, solo de espejos en espacios del MISMO dueño (nunca la copia de
  otro), con autor (`as_contact`), texto y foto; `null` si no hay espejo. La pestaña los mezcla con lo enviado
  (`whatsappTimeline`): los del grupo a la izquierda con el nombre de quien escribió, lo de Obrix a la derecha. La
  cabecera dice «lo que escriben ahí llega aquí» y «Escriben: Ana, Luis y 3 más» (`whatsappPeopleLine`); sin espejo,
  «aquí queda lo que Obrix le envía». Un mensaje nuevo del espejo (`target {whatsapp}`) avisa `client.whatsapp` a los
  canales de cliente de ese grupo (`tellGroupReaders`). Lo que llegó con la sesión de agentes caída no se recupera.
  Una foto, video o documento del grupo abre en el visor del chat (`useFileViewer` / `usePortalFileViewer`,
  `whatsappGroupFiles`); antes el APK lo pasaba a otra app y Obrix se reiniciaba (25/12).
- **Adjuntar desde la pestaña (José 24/12: «en el tab de WhatsApp no podemos enviar adjuntos, tomar fotos ni nada»).**
  La caja de la pestaña es la barra del chat (`writingBar/`): el clip (APK: la hoja `AttachSheet` con galería y
  «Documento»; web: fotos, videos o archivos), la cámara del chat dentro de la píldora (APK: `ChatCamera`; web en un
  teléfono: `ComposerCameraButton`), las miniaturas que esperan sobre el texto y el botón verde. Un texto va al grupo
  al instante, como antes. Fotos, videos y archivos suben por la MISMA cola del chat (`useAdjuntosDelChat` con
  `whatsapp`, APK `useWhatsappAttachments.tsx`; web `colaDeArchivosWeb`): quedan también en el canal, como cualquier
  foto, y su burbuja lleva la marca «En el grupo». Lo escrito va como pie del primero; en la vista previa del APK cada
  foto tiene su pie. Varias fotos o videos son un álbum en el canal y en el grupo.
  - Cada archivo lleva `whatsapp {groupKey, serviceId?, batch, total}` (`WhatsappUpload`, shared; en el cuerpo de la
    subida como `waGroupKey`, `waServiceId`, `waBatch`, `waTotal`; un lote por cada 20, `whatsappUploadsFor`).
  - Server (`mediaPublish.ts` → `whatsappUploadLanded`): guarda `whatsappBatch` en el mensaje. Cuando llega el último
    del lote, lo envía como un «Enviar» del menú (`startSend`: el mismo reclamo, la misma línea en la pestaña, el mismo
    álbum), cada archivo con su propio pie (`whatsappBatchText` arma el texto de la línea). Solo si quien lo sube es
    admin; si no, solo queda en el canal. Un reintento de la subida no envía dos veces (409 del reclamo). Si el grupo
    ya no es del cliente o un archivo no puede ir, queda una línea «No se pudo enviar» con «Enviar de nuevo».
  - Mientras sube, la pestaña dibuja el envío como su propia burbuja («Subiendo…», `whatsapp-subiendo`, con
    `whatsappOutgoing`); si la cola rechaza un archivo, dice por qué con «Reintentar» y «Quitar». Un archivo quitado
    deja el lote incompleto: lo demás queda en el canal y se envía desde el menú de la foto.
- **«Alguien del grupo» (24/12, OBRA AUCALLAMA).** Lo escrito en el espejo desde Obrix (sin `as_contact`) lleva el
  nombre de esa persona en Obrix (`peopleNamesOf`, nunca un bot; el lector es admin del mismo dueño). «Alguien del
  grupo» queda solo si no hay ninguno.
- **PDF y otros archivos (José 23/12: «agrégalo para PDF y otros archivos»).** Un documento del canal (`kind: 'file'`)
  se envía igual que una foto. La regla de qué puede ir es una sola, `isWhatsappForwardable` (shared), y la usan
  server, web y APK: foto, video o documento de una persona, ya subido y sin eliminar. Quedan fuera los GIF, las notas
  de voz, lo que mandan los bots, las páginas (html, svg, js) y los programas (exe, apk, msi…), por tipo o por nombre.
  - A Portal va con `tipo: 'archivo'` y `nombre` siempre (es lo que lee el cliente; sin nombre, «archivo.pdf» o
    «archivo»). Nunca lleva `album`: el álbum cuenta solo fotos y videos, y existe desde 2 de esos.
  - La ventana pregunta «¿Enviamos este archivo / estos N archivos…?»; la miniatura es la primera página con su tipo
    («PDF») o, sin página, un icono con el tipo (`whatsappFileTag`). La pestaña cuenta «1 foto · 1 archivo».
  - El server no los ofrece solo (`whatsappOffer`). El tope es de Portal y lila: 10 MB por archivo, con su motivo.
- **Una foto, un envío (23/12).** `sendFiles` llama a la herramienta de Portal una vez por archivo, en orden, y el
  mensaje opcional va con el primero que sale. Cada foto guarda su propio resultado: si una falla, las demás quedan
  `sent`, la línea de la pestaña dice «Salieron N de M. <motivo>» y el reintento repite solo la que falta.
  Con 2 o más fotos o videos, cada llamada de esas lleva el mismo `album {id, fotos, videos}` (el id es la línea de la pestaña): lila
  abre un álbum y el grupo los ve juntos. Lo que se reintenta va en un envío nuevo, fuera de ese álbum.
- **Nunca dos veces (23/12):** `send` responde 409 «Ya se está enviando o ya está en el grupo» si alguna foto está
  `sent`, o `sending` desde hace menos de 10 minutos (`STALE_SENDING_MS`: un envío cortado por un reinicio se puede
  repetir). Las fotos se reclaman en una sola escritura, así dos envíos a la vez publican uno.
- **«Enviado» falso hasta el arreglo de Portal (23/12):** con Portal 82a54c20a la herramienta respondía OK y lila no
  mandaba la foto («0 sent, 1 failed»). Las fotos marcadas `sent` en ese lapso no llegaron al grupo.
  `scripts/release-whatsapp-forwards.ts` (dry-run, `--apply`) las pasa a `failed` para poder enviarlas otra vez.
- **El grupo.** Es el de `notifications.whatsAppAlerts[0]` del servicio en Portal y, si el servicio no tiene, el del
  cliente. Nunca es el grupo admin de la empresa. agentes (4f08932) manda `whatsapp_group {id, name}` en
  `PUT /api/bots/clients/:clientId`, el del cliente y el de cada servicio. Obrix lo guarda: si llega sin grupo, se
  borra el que había (`$unset`). Lo expone en `GET …/clients` como `whatsapp_group`, en el cliente y en cada servicio.
- **Opciones** (`shared/src/clientWhatsapp.ts`, `whatsappChoices`): primero el grupo propio de cada servicio abierto,
  después «Grupo del cliente»; cada grupo aparece una sola vez. Por defecto va el del servicio en curso; si no hay,
  el del cliente; si no, el primero.
- **Solo admins** (José 23/12: «el tab de whatsapp solo lo ven los admin»). La pestaña, el banner, la píldora de
  pendientes y las marcas bajo las burbujas son solo para un admin del espacio; a cualquier otro miembro el GET le
  responde 403. La pestaña «WhatsApp» (`channelTabs(…, hasWhatsapp)`) va al final, si hay algún grupo. Desde ahí se
  escribe como el número de la empresa en lila-app.
- **«Ahora no» no es definitivo** (prototipo «Obrix fotos al grupo de WhatsApp», aprobado el 23/12). Marca las fotos
  `later`: esperan 7 días (`whatsappPending`) en una píldora sobre el composer y en una tarjeta de la pestaña, y
  cualquiera puede ir después desde el menú del mensaje. El GET trae `pending` y `marks` (estado por foto de la
  semana, para la marca bajo la burbuja).
- **Banner** (`whatsappOffer`): lo arma el server desde las fotos y los videos de personas de las últimas 12 horas.
  Toma los posteriores a la última respuesta, hasta 20. Lo ve un admin y no se va hasta que alguien responde «Sí» o
  «No». La pregunta es «¿Enviamos esta foto / estas 3 fotos / estos 2 archivos al grupo de WhatsApp con el cliente
  «X»?». Mientras se envía queda en «enviando»; si Portal rechaza, vuelve con el motivo.
- **Server** (`server/src/bots/clientWhatsapp.ts`):
  - Contrato acordado con Portal el 23/12. Portal valida que cada url sea de Obrix y se la pasa a lila `/images`, sin volver a alojarla.
  - `GET /api/workspaces/:id/clients/:clientId/whatsapp` devuelve `{choices, default_key, can_write, offer, pending, marks, log}` a
    un admin; a otro miembro del canal, 403; a quien no es del canal, 404.
  - `POST …/whatsapp/forward {seqs, answer: send|later|skip, groupKey, serviceId?, message?}`: solo un admin (si no, 403). Solo
    acepta fotos, videos y documentos de personas de ese canal (si no, 400). «No» marca los mensajes
    (`message.whatsappForward`) y responde 200. «Sí» los marca «sending», responde 202 y después llama a Portal
    (`enviar_archivos_al_grupo_del_cliente`, con `archivos: [{url firmada por 15 min, tipo, nombre?}]` y un `mensaje` opcional de hasta 1000 caracteres; el texto queda en la pestaña junto a las fotos. Solo va `servicioId`, nunca `clienteId`, porque Portal acepta uno solo) y los deja «sent» o
    «failed».
  - `POST …/whatsapp/messages {text ≤ 4096, groupKey, serviceId?}`: solo un admin. Llama a
    `enviar_mensaje_al_grupo_del_cliente` y espera la respuesta. Si Portal rechaza, devuelve 502 con su mensaje y no
    guarda nada.
  - Cada envío queda en `ClientWhatsappEntry` (texto o archivos, grupo, quién, estado). La pestaña muestra los
    últimos 100. Cada cambio avisa por el socket a los miembros del canal con `client.whatsapp {chatId, clientId}`.
  - La herramienta corre bajo el servicio de la opción elegida o, para el grupo del cliente, bajo un servicio sin
    grupo propio (el que está en curso primero). Así Portal llega al mismo grupo.
- **Web** (`web/src/spaces/clients/whatsapp/`): `useClientWhatsapp` pide el GET al abrir el canal, otra vez cuando
  llega una foto o un video, y cuando el socket trae `client.whatsapp`. El banner (`WhatsappOfferBanner`) va sobre el
  composer: si hay más de un grupo, deja elegirlo; mientras envía dice «Enviando…»; si falla, muestra el motivo y
  «Reintentar». La pestaña (`ClientWhatsappTab`) lista lo enviado («1 foto · 1 video», «José · grupo · hora ·
  Enviado»). Un admin tiene una caja para escribir: Enter envía, Shift+Enter hace salto de línea. Los demás ven
  «Solo un admin del espacio escribe al grupo como la empresa.».
- **Web, diseño aprobado** (`useWhatsappAsk.ts`, `WhatsappBannerWeb.tsx`, `WhatsappPartsWeb.tsx`,
  `WhatsappMarkChipWeb.tsx`, `WhatsappIcon.tsx`):
  - Hace lo mismo que el APK. Solo se pide la vista cuando `client.access.admin`.
  - El plazo de 5 s vive en `Conversation`: cambiar de pestaña no lo corta. Primero va `send`; las fotos que se
    dejaron fuera pasan a `later` solo si el envío salió.
  - «Deshacer» deja todo pendiente («No se envió nada: quedan pendientes»).
  - El menú del mensaje trae «Enviar al grupo de WhatsApp» (`btn-enviar-al-grupo`) solo si queda algo del álbum
    sin enviar.
  - Desde un hilo también (25/12, APK y web): la raíz y las respuestas lo ofrecen y llevan su marca; detalle en
    `chat-hilos.md`. El server no cambió: la respuesta de un hilo es un `seq` más del mismo chat.
  - **Foto o video de un bot, uno a uno (25/12):** el visor del álbum de un bot trae «Enviar al grupo de WhatsApp»
    (APK: también toque largo). Hoja/diálogo de siempre con esa foto y el mensaje ya escrito (título +
    «Ubicación: …», `botFileCaption`). Server: `forward` acepta `file` (lugar en `files`) con un `seq`; marca por
    lugar en `message.whatsappFiles.<n>` (no sale dos veces). Sin marca bajo la foto del bot (deuda). Arnés:
    `E2E_WA_FAIL_ONCE=1` hace que Portal rechace el primer archivo (para probar «Enviar de nuevo»).
  - **Cerrar no cancela (25/12, «Material suelto» de COPSAC nunca llegó a «OBRA AUCALLAMA»).** La fila de 5 s muestra
    un check y «Enviando 1 a…»; cerrar la hoja (atrás, fuera, X) o salir del chat la cancelaba sin POST ni aviso.
    Ahora envía en el acto (`startUndoWindow().flush`, `useUndoSend` web); solo «Deshacer» cancela. Un rechazo
    sale en la hoja/diálogo, o en un toast si ya se cerró (APK). El server deja cada rechazo de `forward` en el log
    (`[client-whatsapp] forward refused: <status> <code> client=… seqs=… file=…`, sin mensaje ni grupo) y el APK lo
    manda a LilaStore (`phone_errors`, origen `whatsapp`, solo status y código; `reportWhatsappFailure.ts`). La web
    no tiene reportero a LilaStore (deuda). Maestro `bot-photo-whatsapp.yaml` cubre el video del hilo.
  - La animación está en `index.css`, dentro de `prefers-reduced-motion: no-preference`.
  - E2E local en verde el 23/12: envío con foto quitada y mensaje, pendiente desde la tarjeta, texto al grupo.
- **APK, diseño aprobado** (`WhatsappBanner.tsx`, `WhatsappParts.tsx`, `WhatsappMark.tsx`, `useClientWhatsapp.ts`):
  - El banner trae las miniaturas (`miniaturaDe` + `useVideoFrame`) y se toca una para dejarla fuera. Tiene un
    mensaje opcional con contador `n/1000`, el chip del grupo (hoja «¿A qué grupo?» con 2 o más grupos), «Ahora no»
    (`later` para todo el grupo de fotos) y «Enviar N».
  - «Enviar N» abre 5 s con «Enviando N a «grupo»» y «Deshacer»; recién después manda `send` con las elegidas y
    `later` con las demás. Cerrar o salir del chat en esos 5 s lo envía ya (25/12).
  - La píldora sobre el composer muestra 3 miniaturas, «N sin enviar al grupo», «Enviar» y ×.
  - La marca bajo la foto o el álbum sale de `marks`; la hora pasa a su propia línea.
  - La barra de selección suma la acción `whatsapp` (`btn-enviar-al-grupo`, después de Drive) con todo el álbum
    (`withAlbumMates`).
  - El verde de WhatsApp es el token `en-linea`.
- **APK** (`app/src/spaces/clients/whatsapp/`): hace lo mismo que la web y usa los mismos testID. El banner va en el
  hueco `note`, sobre el composer, y sube con el teclado. Con más de un grupo se elige en una fila de chips. La
  pestaña («WhatsApp», icono `MessageCircle`) cubre la pantalla como «Cuenta»; su caja de texto usa
  un relleno inferior igual a la altura del teclado (`useReanimatedKeyboardAnimation`; el `KeyboardAvoidingView`
  no subía dentro del panel superpuesto) y el ancho llega hasta 720 dp. Lee el GET otra vez cuando llega una foto, con
  `client.whatsapp` y al reconectar el socket. El flujo de Maestro `app/.maestro/client-whatsapp.yaml` pasó completo
  el 23/12 en el emulador (banner, Deshacer, marcas, pestaña con el teclado arriba, mensaje enviado, atrás); llega a
  la pestaña deslizando la fila de pestañas a la izquierda.
- **E2E local** (`E2E_DRIVE=1 npx tsx scripts/e2e-dali.ts`, `scripts/e2eDrive.ts`): «CONSORCIO QA-DRIVE» trae el grupo
  del cliente y uno propio en «Base granular». El Portal falso responde a las dos herramientas y deja lo que recibió
  en `<out>/whatsapp.json`. Web en verde el 23/12: el banner de 4 fotos y su «Sí» llegan a Portal con el servicio en
  curso. La URL firmada de cada foto responde 200 con la imagen. Un texto al grupo del servicio llega con ese
  servicio, y los dos envíos quedan en la pestaña.
- **Falta:** el historial anterior al espejo (agentes no lo trae).

### Servicios (cc-01)

- Sin cabecera (la pestaña ya dice «Servicios»; José 28/11). Un solo botón ⋮ de 44 dp en la fila de
  «Buscar servicio» (`menu-canal-cliente`; solo, a la derecha, si no hay buscador) abre una hoja chica
  (APK) o un menú (web) con «Enlace del cliente», «Accesos del canal» con «Todos ven el canal; los
  montos, solo los admins» o «N con acceso restringido» (APK; solo admins del espacio) y «Drive del
  cliente» (`clientChannelMenuOf`, `channelAccessLine` en `shared/src/clientAccess.ts`). Sin nada que
  ofrecer, no hay botón. En la web «Accesos del canal» sigue en la info del canal, «Miembros».
- Buscador y segmentado «Abiertos · Completados · Todos» con su número; «Rechazados» solo si hay uno
  (`serviceSegmentsOf`).
- Una tarjeta por servicio con borde de color por estado, estado, avance, inicio y «Enlace del servicio».
  Desde 768 px es una fila con columnas: nombre e «Inicio 12 nov · 6 etapas», estado y avance, PEDIDOS,
  INFORMES y ÚLTIMO MOVIMIENTO («Hoy 09:40 · Observación Parche 12»). En el celular, la tarjeta suma la fila
  «2 pedidos · 3 informes · Hoy 09:40» y la barra «Último movimiento: … ›» (web `ServiceCardWeb.tsx`, APK
  `ServiceCard.tsx`; motor `shared/src/serviceFacts.ts` › `serviceCardFacts`).
- Sin bloque «Pendientes» arriba (José 27/11: «no tiene sentido si tenemos un tab de checklist»): se quitó
  el bloque del diseño cc-01 móvil, `PendingBlock` y `pendingPreview`. Las tareas viven en Checklist (o en
  Pendientes para quien no tiene Checklist).
- Las cifras llegan en `SpaceClientService` (José 19/11): `ordersCount`, `reportsCount`, `stagesTotal` y
  `lastActivity` (ver `bots-api-y-tarjetas.md`). Un servicio sin datos llega 0/0/0 y muestra 0. Si un Portal
  viejo no las manda, la columna dice «—» y el celular oculta la fila: nunca se inventa una cifra.

### Un servicio

- **Cabecera única** en las 4 secciones (cc-02): en tablet y computadora «‹ Servicios», el
  kicker «SERVICIO · CLIENTE», el nombre con su estado, la línea «Avance N % · Etapa: … · 6 etapas · Inicio
  12 nov» (`serviceHeadLine`; las etapas del mapa, `stagesTotal`) y su barra; a la derecha «Enlace del servicio» y «⋯» (Abrir en el
  Portal). En el celular, en TODAS las pestañas, una sola fila (auditoría 20/11, ped-v2): flecha atrás,
  nombre y debajo «CLIENTE · 40 %» (`serviceSlimLine`), enlace y «⋯»; sin chip de estado ni barra. Sin migas (se quitó
  `ServiceCrumbs`). BACK de Android vuelve a Servicios.
- **Una sola barra subrayada** (`serviceTabs`): Pedidos N · Informes N · Mapa · Drive (el inicio y fin por GPS de cada etapa va dentro de «Mapa» › «Etapas», 23/12, ver `obra-etapas.md`; ahí un solo «volver» a la vez, lo pone la lista); el número
  va aparte (`ServiceTabItem.count`). La barra en sí nunca lleva botones de una sección (auditoría
  20/11: «Crear informe» y Pegar/cámara/Subir la empujaban a una segunda fila en computadora):
  «Crear informe» es UN botón ancho al tope de la lista de Informes (José 28/11: «se siente duplicado»;
  ni píldora en la barra ni «Generar informe de servicio» aparte), Pegar/cámara/Subir en la de Drive (ambas en
  el contenido, bajo la barra de pestañas); Capas, Editar croquis, Más, Compartir y Registrar
  flotan sobre el lienzo del Mapa. Web: `ServiceShellWeb.tsx` sigue exportando `SectionActions`
  (sin uso hoy) para una acción futura que de verdad quepa en esa fila.
- Pedidos como tarjetas (ped-v2, José 20/11, `shared/src/serviceOrderCards.ts`). Cabecera:
  producto (o «Pedido» si Portal no lo manda) · cantidad · día, la obra debajo y el estado
  (`OrderCard.heading`, `site`). Sin código de pedido: Portal no lo manda en el detalle.
- Resumen del pedido (`OrderCard.summary`): «N despachos · X / Y m³ · N medios» y una barra.
  La barra suma los m³ de los despachos en la unidad del pedido o sin unidad (`orderProgressOf`);
  sale solo si el pedido trae cantidad, con tope en 100 %. Sin despachos: «Sin despachos todavía».
- Despachos en filas finas ordenadas por hora; sin hora van al final (`byHour`). Celular: hora
  sobre m³ | camión y placa | miniaturas. Desde 640 px, tabla Hora · Unidad · Volumen · Fotos y
  videos; sin medios dice «Sin fotos». Tocar la fila abre la ficha del despacho con la grilla de
  fotos y videos (`RecordSheet`); tocar una miniatura abre el visor, no la ficha. «Cubicaje» abre
  la ficha del pedido.
- «Registrar pago» de Cobranza abre el formulario por pasos (16/12): primero el voucher, con el servicio ya puesto. Detalle en `bots-comandos-formularios-y-horarios.md`.
- Sin acción «Foto» en el despacho: Lilachat no tiene camino para subir fotos a un despacho.
- **23/12** · La sección «Pedidos» del servicio se llama **«Planta»** (José: APK y web; la clave sigue siendo
  `orders`, `TAB_NAMES` en `shared/src/serviceDetail.ts`). No cambian la etapa «Pedidos» de `ServiceStages`, la
  cifra «Pedidos» de la tarjeta del servicio ni «Pedidos asociados al servicio (N)».
- **23/12** · **Papeles de cada despacho en el detalle** (José: «cuando toco un despacho no veo el vale, la guía, el
  PDF de cubicaje»). Hasta hoy el detalle traía de cada despacho solo `guide_url` (sin mime), las fotos y el
  cubicaje como datos; el vale y el certificado no llegaban. `serviceDetailOf` ya lee `vale_url`, `guide_mime`
  (PDF o foto jpeg/png/webp) y `certificate_url` (la página firmada `/public/cubicaje/certificado/<token>` de
  Portal, no un PDF), solo https. Los mandan Portal `67b4ee07e` y agentes `407e997` (ramas
  `feat/dispatch-papers-detail`, sin push). Portal `9c5d91fbb` y agentes `5b5344f` suman `arrived_at` (cuándo llegó a obra).
- **23/12** · **Prototipo Planta** (aprobado por José, https://claude.ai/artifact/3TBKKgE3xNwaM7y9Qofk9P), APK y web:
  - La pestaña **WhatsApp** va justo después de **Chat** (`channelTabs`).
  - **Fila del despacho**: en el celular, la hora; la placa en su chip, los m³ y tres puntos (vale, guía, cubicaje:
    llenos si están, apagados si faltan); las miniaturas debajo y «›» a la derecha. Desde 640 px (web) o 768 dp
    (APK), una línea HORA · UNIDAD · VOLUMEN · FOTOS Y VIDEOS · PAPELES. `OrderCardDispatch.papers`
    (`paperPresenceOf`).
  - **Hoja del despacho** (`RecordSheet` / `RecordSheetWeb`, el mismo para pedidos, informes y cotizaciones):
    «UNIDAD N · PLANTA» (su lugar entre los despachos del pedido por hora de salida), la placa grande en monoespaciada
    y «×»; «Salió HH:MM —— Llegó HH:MM» en Lima y el estado; «Documentos · k de 3» con Vale de despacho (día y hora
    de salida · PDF), Guía de remisión (N.° · PDF o Foto según `guide_mime`) y Certificado de cubicaje (m³ · forma ·
    Web). El que falta dice «Aún no está», lleva «Falta» en ámbar y no abre. «Ver cubicaje» despliega Volumen, Tolva
    y las medidas bajo el certificado. Después «Fotos y videos · N» (la primera 2 × 2, «Ver todo») y «Datos» (Cantidad,
    Pedido). **26/12**: tarjeta del chofer tras los tiempos (`obra-chofer-y-tramos.md`).
  - El vale y la guía abren en el visor de Obrix (PDF o foto); el certificado es la página firmada de Portal: en la
    web, pestaña nueva; en el APK, `Linking.openURL`.
  - **Marco**: celular vertical, hoja desde abajo (92 %); tablet o teléfono girado (APK, `recordSheetLayout`), cuadro
    al centro de 560 u 880 dp con Documentos y Datos a la izquierda y la galería a la derecha; web desde 640 px,
    cuadro al centro (800 px con fotos); desde 1280 px, panel a la derecha de 460 px sin oscurecer la lista.
  - **24/12** · E2E en el emulador (teléfono 1080 × 2400 a 420 dpi, vertical y girado; tablet 1280 × 800): el teléfono
    girado dibuja el chat en un panel de ~500 dp junto a la lista y el cuadro salía en dos columnas, con «Vale …»,
    «Guía …» y «Certi…» cortados. Las dos columnas se deciden con el ancho del panel (`useAvailableWidth`, tercer
    argumento de `recordSheetLayout`), no con el de la ventana: desde 720 dp de panel. La placa de la hoja, la de la
    fila y el «enviado» del pedido usan `MONO_FONT`: `font-mono` de NativeWind no existe en Android y salían en Roboto.
  - **Movimiento**: la hoja entra en .42 s y cada bloque sube 10 dp en .45 s, 45 ms después del anterior; las
    primeras 15 filas, 35 ms una de otra; todo en cubic-bezier(.2, .8, .2, 1) (`RECORD_MOTION`). APK con Reanimated
    (`Sheet` acepta `slide`); web con CSS (`obrix-record-panel`, `obrix-rise` en `index.css`; no hay framer-motion en
    el repo). Con movimiento reducido, nada se mueve.
  - Verificado: tests de shared y web (`RecordSheetWeb.test.tsx`) y Chromium sin cabeza a 390, 834 y 1440 px,
    claro y oscuro, sin textos encimados ni desborde horizontal.
- El bloque «Etapas · N de 5» sigue arriba (solo admins): siempre trae las líneas de cada etapa.
- **Miniaturas del despacho** (José 20/11). Caben 3 en el celular (< 768 px) y 5 en tablet y
  computadora (`DISPATCH_THUMB_SLOTS`, `dispatchThumbSlotsFor`). Con más, el último lugar es «+K»
  (`dispatchThumbs`). Un video muestra su cuadro con el botón de play, o el ícono de video sin cuadro
  (`FileThumb`, el mismo de la ficha). Tocar cualquier miniatura o «+K» abre el visor con TODAS las
  fotos y videos del despacho (`OrderCardDispatch.media` = `dispatchMediaOf`, sin tope; el parser
  guarda hasta 20). En el APK las filas ya muestran las miniaturas (antes, `Image` de RN sin
  `mimeOf`: no salía ninguna).
- Informes por día en tarjetas con ícono, «Creado por», estado y «PDF».
- Informes agrupados por día de Lima, del más nuevo al más viejo; «Creado por …».
- «Crear informe» en el APK y la web angosta ofrece los tipos de la página pública de Portal y todos se llenan aquí (18/11, `fieldPickerReportTypes`). La aprobación de adicional (APR-ADI) sale solo a quien ve la plata. Detalle por tipo en `obra-informes.md`.
- En el control de pista, una línea sobre las unidades dice que la foto de unidad vacía cierra la unidad y le da su número de colocación (`UNITS_CLOSE_HINT`, 18/11). La tarjeta de una unidad cerrada dice «Colocación N° X» bajo la placa (`placementOf`).
- **«Terminar unidad»** (19/11). Las fotos de una unidad salen al grupo del cliente solo con este botón, que ve cualquier miembro del canal, en borrador o publicado (José 19/11 noche: «que sea para todos»; 28/11: «Debería estar para todos»). El documento del informe ya no recibe la marca `admin`: solo las etapas del servicio, que leen plata, la usan.
  - Antes de enviar, una revisión (web `UnitAlbumDialog`, APK `UnitAlbumSheet`) muestra todas las fotos marcadas. La persona desmarca las que no van, y una miniatura rota queda fuera sola.
  - Las fotos van a la herramienta de Portal `enviar_fotos_de_unidad`.
  - **Un solo mensaje, editable (28/11).** Portal 8f5f021d marcó `fotos` con `'x-input': 'photo'` (la tarjeta de agentes dice «N fotos») y agregó `mensaje` opcional de hasta 200 caracteres. Ya no se corta en envíos: todas las fotos marcadas van en UNA llamada (`reportScreen.sendUnitAlbum(tramoId, urls, message)`).
  - La revisión trae el campo «Mensaje para el grupo» sobre el botón de enviar (2–3 filas, tope 200, contador «182/200» desde 160 caracteres). Se precarga con `albumMessageOf` («Unidad 1 · BBE 942 · Colocación N° 1 · 3 fotos») y sigue al conteo de fotos marcadas hasta que la persona escribe (`albumMessageShown`). Vacío, no se manda y Portal pone su encabezado. En el APK la hoja sube con el teclado (`Sheet keyboard="avoid"`, el mismo `KeyboardAvoidingView` de RecordProgress).
  - El botón dice «Enviar fotos al grupo» en una unidad cerrada y «Reenviar fotos» una vez enviadas, con «Enviadas al grupo el DD/MM a las HH:MM · N fotos».
  - Una unidad está cerrada cuando Portal escribe «Terminó HH:MM» o manda `albumEnviadoAt` (E2E 28/11); ni las fotos ni el `state` del ítem la cierran.
  - **En la web ancha.** 30/11: el botón flotante «Unidades» se retiró; la pestaña «Unidades» vive en el panel derecho del editor de Portal (f6b63f95d).
  - Detalle en spec INFORMES-DESDE-LILACHAT §24.
  - **Videos (30/11).** La tarjeta de la unidad suma «Videos adicionales» (hasta 5, 60 s): en el APK «Grabar» o
    «Galería» por la cola de campo; en la web «Agregar video». En la revisión salen con insignia de play,
    desmarcados, y los marcados van en el mismo envío. Detalle en `obra-informes.md`.
- **Cola de descarga** del control de pista (20/11, diseños pv2-01…pv2-04, spec §25).
  - Arriba va la unidad que descarga, en su tarjeta: 4 fotos con su dato, «Tomar …» y «Terminar unidad» de 40 px.
  - Debajo va la cola que ordena la persona: «Siguiente ↑» en web y APK; en la web también se arrastra.
  - Estados: Enviada, Terminada, Descargando, En cola y En camino (con «Llegó»). La tarjeta de una cerrada dice «Terminó HH:MM».
  - Desde 1024 px (web) o 900 dp (APK), la cola va a la izquierda y la unidad a la derecha.
  - El orden lo guarda el server de Lilachat y todos los teléfonos ven el mismo.
  - Si la unidad anterior no tiene la foto de unidad vacía, la revisión se bloquea con «Ir a PLACA».
  - Temperatura y escantillón se escriben bajo la vista previa de su foto.
  - «Ver PDF» tiene ancho fijo.
- Una sección repetida sin filas dice «Sin zonas todavía» y «Toca «Agregar zona» para empezar.» (`emptyItemsHint`): nombra el botón, no la fila, porque la palabra puede ser femenina.
- Inicio del servicio como día (`started_at`, «Inicio 6 oct»), sin zona horaria.
- **Enlace del servicio** («Crear enlace», kind `service_link` → `crear_enlace_de_servicio`):
  se abre sin cuenta de Portal (07/11). Desde el 20/11 el botón de la cabecera abre su hoja sobre el
  servicio, sin ir al chat (José: «solo me lleva al chat y no hace nada»): vigencia 7, 30 o 60 días
  o «No expira», «Crear enlace», y el enlace con «Copiar» y «Compartir». Va por la puerta del mapa
  (`serviceLinkSender` → `createServiceLink`, `shared/src/serviceShareLink.ts`), con el formulario ya
  respondido (`dias`, `noExpira`). Web `ServiceLinkSheetWeb.tsx`, APK `ServiceLinkSheet.tsx`. El
  botón sigue saliendo solo con `links.can('service')`. La tarjeta del servicio en la lista todavía
  abre el atajo del chat (`links.open`).
- Un informe sin enviar no se pierde al cerrar la web aunque el navegador no abra su base local (16/12,
  `reports/reportQueueStore.ts`; detalle en `obra-informes.md`).
- **Botones de PDF de un informe** (20/11): mientras Portal lo hace dicen «Preparando…» con spinner,
  en una línea que se recorta antes de salirse (antes «Pidiendo el PDF…» y «Generando el PDF…» se
  salían). Web `PdfLabel` (`RecordSheetWeb.tsx`), APK `PdfLabel` (`RecordSheet.tsx`); en la ficha,
  el informe publicado y la vista previa del borrador.
- **Etapas del servicio** solo para admins del espacio (07/11, `ServiceStages`).
- «Reporte de servicio» del cliente: página de Portal; Lilachat abre la sección del mapa
  con `?section=map` (`serviceMapPage`, `shared/src/serviceMap.ts`).
- **Mapa: «Avances» y hoja** (28/11, detalle en `obra-mapa.md`). La lista «Avances» lee el historial de
  Portal (`historial_de_avances_de_obra`): aprobado, pendiente y deshecho de 30 días, con autor, fotos y
  «Deshacer» según `puedeDeshacer`; si no carga dice «No se pudo cargar el historial» con «Reintentar».
  La X de la hoja del mapa va en su propia barra y ya no tapa la insignia de estado. Cada registro sale
  una vez aunque Portal mande el avance del mapa sin id (QA del OTA c327bc0f); desde Portal 1563c1ea va
  primero por `_id`. Cada registro muestra su primera miniatura (`fotosUrl`) en vez del ícono y al tocarla
  abre el visor; tras «Agregar foto» el historial se recarga. «Toda la calle» y el 100 % mandan el
  `lengthM` exacto (275.94, no 276). El «· N %» de la cabecera
  del servicio es el avance de Portal por informes, no el del mapa.
- **Mapa de la obra: dibujos y observaciones** (19/11). Lee `workMapMarks` y `workObservations`
  del detalle de Portal (`shared/src/workMapMarks.ts`, `workMapObservations.ts`: lista blanca,
  solo fotos https, tope 200). Con dibujos u observaciones y sin calles igual hay mapa.
  `workMapCards.ts` arma la tarjeta de cada uno: nombre, tipo, nota, tamaño (Ø del círculo,
  lados del rectángulo, área del polígono, largo de la flecha) y los 3 dibujos más cercanos
  («a 35 m de Parche 12», «a 1,2 km de …»), sin botón de medir; y las listas del panel.
  Una observación de tramo (sin `point`) se clava a la mitad de su tramo, sobre su calle.
  Los dibujos se ven como en el croquis de Portal (`MAP_MARK_TYPES`, mismos colores en hex):
  un elemento es una ficha blanca de 32 px con aro de 2,5 px del color de su tipo y un punto de
  ese color al centro; su etiqueta (tinta oscura, halo blanco) va debajo desde el zoom 16. Las
  áreas y flechas, en el color de su tipo. Diferencias con Portal: el punto reemplaza al ícono
  del tipo (MapLibre no tiene esos íconos) y la etiqueta no lleva borde de color. Los dibujos de
  Portal no tienen fotos (`work_map_marks`: forma, tipo, nota, autor, origen); en Portal las
  fotos (antes/después) se suben a las OBSERVACIONES. Por eso la tarjeta de un dibujo suma las
  observaciones en su mismo punto (`observationsAtMark`: a ≤ `SAME_POINT_RADIUS_M` = 3 m de su
  centro, la más cercana primero): una línea «texto · estado» por cada una y sus fotos, hasta
  `MARK_CARD_PHOTOS_MAX` = 6 miniaturas que abren el visor. Sin fotos, la línea va igual y no hay
  fila de fotos. Un pin de observación justo sobre un dibujo no lo tapa: pasar el mouse o tocar
  ahí abre la tarjeta del dibujo (`mapPickOnMap`); desde la lista «Observaciones» la observación
  abre su propia tarjeta. Portal manda todas las observaciones del servicio, internas incluidas
  (José 19/11: las fotos que sube al mapa de obra en Portal se ven aquí), menos las de otro cliente.
- **Web** (`web/src/spaces/clients/workMap/MapCardPopup.tsx`, `MapCardView.tsx`,
  `WorkMapItems.tsx`): las observaciones son pines (rojo pendiente, verde levantada).
  Cada observación pendiente de la lista lleva «Levantar» (APK y web, José 27/11): abre «Levantamiento de
  observaciones» directo en ella (`ServiceDetailView` → `ObservationsScreen` con `lift`; ver `obra-mapa.md`).
  «Definir área de trabajo» (editor de calle, José 27/11): en el teléfono el mapa ocupa casi toda la pantalla
  (franja compacta, ±10 m sobre el mapa, formulario plegable; panel lateral girado o en tablet) y los extremos
  vuelven sobre la línea en cada arrastre. Detalle en `obra-mapa.md`.
  Pasar el mouse por un dibujo u observación abre su tarjeta (Popup de MapLibre); un clic la
  deja abierta con «Cerrar»; un clic en el mapa vacío la cierra. Las miniaturas abren la foto
  en el visor de Portal. El panel suma «Dibujos» (por tipo, con conteo) y «Observaciones»
  (pendientes primero, con su estado y fotos); tocar una vuela el mapa ahí y abre la tarjeta.
  Sin calles, «Avance de la obra» dice solo «Todavía no hay calles con tramos.».
- **APK** (`app/src/spaces/clients/workMap/MapCardView.tsx`, `WorkMapItems.tsx`): el mapa
  chico no toma toques; en el mapa completo tocar un dibujo u observación abre su tarjeta
  sobre el mapa (ancho máx. 440, sirve apaisado y en tablet), con «Cerrar» y miniaturas que
  abren el visor de archivos. Bajo el panel van «Dibujos» y «Observaciones»; tocar una abre
  el mapa completo centrado en ella con su tarjeta. Una observación sin lugar muestra la
  tarjeta en el panel.
- **«Editar croquis»** (19/11, web y APK, todo miembro con el mapa): abre el editor de croquis
  del servicio de Portal (`/embed/service-croquis/<id>#t=…`, lista blanca en
  `shared/src/portalEmbed.ts`) en el mismo marco que el croquis de una visita (iframe en web,
  WebView en el APK). El enlace lo da `abrir_croquis_de_servicio` de agentes por la puerta del
  mapa (`kind: 'service_croquis'`, `server/src/bots/workMapForms.ts`; `shared/src/serviceCroquis.ts`),
  12 h, nunca se guarda ni va a un mensaje. Al cerrarse el editor se vuelve a leer el mapa.
  Si agentes responde sin enlace (herramienta aún no aprobada) dice «El editor de croquis
  todavía no está habilitado.»; sin red, «No se pudo abrir el editor de croquis. Prueba de nuevo.».
  También sale en «Todavía no hay calles», bajo «Importar».

### Notas y nombres que se corrigen (APK, 17/12)

El responsable de un informe, la nota de una observación, la de su levantamiento y el mensaje del álbum escriben con
`OwnedTextInput`: se corrigen en medio sin que las letras salgan al revés. Detalle en `obra-informes.md`.

### Cuenta, cobranza y valorización (solo quien ve montos)

- «Cuenta» es el único lugar con plata (José 05/11). «Cobranza por servicio» lista
  los servicios **del más reciente al más antiguo y cada fila dice su fecha** (José 18/12:
  `collectionByService`, el `started_at` del servicio; sin fecha van al final, y a igual fecha manda la
  urgencia: lo vencido primero; `accountServiceLine` antepone «12 oct» o «12 oct 2025»). Cada servicio abre su
  Cobranza con «Registrar pago».
- Cuenta del cliente (f-08): todas las cotizaciones y pedidos a crédito, vencido primero.
- **Valorización = informe de servicio** (José 31/10). Se quitó la pestaña
  «Valorizaciones». «Informe de servicio», primer tipo de «Crear informe» para quien ve montos y si el
  espacio ofrece la acción (`withServiceReport`, `SERVICE_REPORT_PICK`; corre `informe_de_servicio` desde el
  espacio, `useSpaceActionRun`), crea la liquidación **LIQ-SRV**
  («Liquidación Final del Servicio»). VAL-SRV y LIQ-SRV entrarán al editor 2.0 después.
- Quién ve montos por cliente: `GET|PUT /api/workspaces/:id/clients/:clientId/billing-viewers`.
- **Chat de Obrix en la cobranza de un servicio (José 18/12, web, APK y tablet; prototipo aprobado «Obrix asistente» v5).** Sobre la
  página del servicio va el botón fijo **«Registrar con Obrix»** (`registrar-con-obrix`; web `ServiceCollectionWeb`, APK/tablet `ledger/LedgerChat.tsx`
  `LedgerButton`) que abre el chat como **ventana modal**: hoja en el teléfono (`ui/Sheet`, 91 % de alto, sube con el teclado) y diálogo
  centrado en tablet y web. Es para registrar **pagos del cliente (adelantos, valorizaciones)** y **gastos del servicio** (incluidos los
  «por pagar», que son los reembolsables), escribiendo, hablando o enviando la foto del voucher. **Solo tú ves la conversación** (es
  efímera: al cerrar la ventana se pierde); el equipo ve el movimiento en las listas «Pagos» y «Gastos» con quién lo registró. No refleja el WhatsApp del cliente.
  - La ventana: cabecera (marca de Obrix, «Solo tú lo ves · {servicio}», ✕), el aviso «Solo tú ves esta conversación. El equipo ve el
    movimiento en Pagos y Gastos.», el hilo (bienvenida de Obrix mientras no se dijo nada; mis burbujas a la derecha, las de Obrix a la
    izquierda con su marca; el voucher como miniatura), sugerencias («Adelanto del cliente», «Gasto reembolsable», «Compra de insumos»)
    y **la barra fija abajo** (`LedgerBar.tsx`: «+» galería, caja con la cámara dentro, grabar un audio o enviar). Lo registrado sale como **tarjeta
    del hilo** (`LedgerCard`, `shared/src/ledgerCard.ts`: «Adelanto registrado + S/ 5,000.00», cómo se pagó, y «queda en Pagos/Gastos»;
    sin señal dice «guardado» y que se registra al volver la conexión). Archivos: `ledger/LedgerChat.tsx`, `LedgerThread.tsx`, `LedgerBar.tsx` (APK) y su gemelo web.
  - Entiende lo dicho con reglas locales, sin modelo (`shared/src/ledgerTalk.ts`: monto solo con «S/» o «soles», «5 mil soles» (o un número suelto cuando se pregunta el monto),
    el día como «ayer/hoy/anteayer», «17 de diciembre (de este año / de 2026)», «17/12» o «17/12/2026» (sin año es este año, o el pasado si falta poco para que empiece
    el siguiente; un día que no existe o que no llegó no se toma), adelanto o gasto, «por devolver» = reembolsable, operación dígito a dígito). Un día **no** es un monto
    («17 de diciembre» nunca es S/ 17). El concepto no lleva lo que se le dice a Obrix («regístralo como…», «que me tienen que reembolsar a mí», «¿me escuchas?», «gracias»)
    ni el día; junta la frase más larga con las que la siguen con «en/de/para/por/con…» y se corta en palabra a 120 caracteres. Nunca escribe en Portal por su cuenta: arma el borrador,
    **lo lee y pregunta «¿Lo registro?»**; solo un «sí» o el botón lo envía. Lo que falta se pregunta, se escribe o se dicta.
  - **La foto del comprobante (José 18/12, en producción «no sabe el monto ni la fecha»):** la de un adelanto se lee con `photo.read.requested` `kind: 'voucher'` (pagos recibidos); la de un
    gasto se pide a la vez como `kind: 'expense'` (factura, boleta o ticket: total con IGV, fecha de emisión, descripción; agentes `b837fb6`, espera 13 s) y como `voucher` (por si es una
    transferencia o un Yape), y se juntan (`mergeReadings`: gana lo que leyó el comprobante, la transferencia completa método y operación). La descripción llena el concepto si nadie lo dijo.
    «Leí S/ …» se dice solo si el monto salió del comprobante; si lo dijo la persona, «Anoté S/ …». Si el comprobante no dio monto, Obrix lo dice («No pude leer el voucher. Dime el monto y la fecha.») y acepta ambos en una frase.
    Es una propuesta que la persona corrige.
  - El envío es el formulario de siempre de Portal (`registrar_pago`; el gasto, **`registrar_gasto_de_servicio`** —el gasto en las Finanzas del propio servicio, que lee el resumen, la Liquidación y «Gastos» de su página— cuando Portal lo ofrece, y `registrar_gasto` si no (José 22/12: «solamente ingresos»). Del gasto de servicio se llenan monto, día, descripción, por pagar/pagado, medio de pago, la **nota con el proveedor y el número del documento** que imprime la factura («OPERGESAC · F002-0008916») y la **partida** solo si el servicio tiene una; con varias se deja a la persona en el formulario real, `runAction` del espacio, con la cola sin señal
    de `formDesk`): lo valida Portal, y si lo rechaza o falta algo la tarjeta abre el formulario real con lo ya cargado (`LedgerDesk`,
    `shared/src/ledgerDesk.ts`; valores de `ledgerForm.ts`: solo los campos que el formulario trae, la descripción cortada en palabra).
  - **Sin señal (José 22/12, probado en el APK):** abrir «Cuenta» con señal guarda en el teléfono las acciones del espacio y
    las copias del pago y del gasto (`keptSpaceCommands` en `useLedgerChat.ts` de app y web, el mismo `actionsWithCopy` del ⚡).
    Sin señal la ventana abre esa copia del gasto o del pago del servicio: la foto queda en el teléfono y nadie la lee («Sin señal:
    la foto queda en el teléfono y se envía al volver la señal», nota de la pantalla), Obrix pide monto y fecha, y tras el «sí»
    la tarjeta dice «Gasto por devolver guardado · Sin señal: se registra al volver la conexión». Al volver la señal sale solo,
    una vez, con la foto, la partida y el servicio. Si no hay copia, la nota lo dice (no «los gastos no están activos»).
    En producción nadie contesta `forms.prefetch` aún: la copia del servicio se guarda al primer registro con señal en él.
  - **Voucher en PDF (José 22/12):** en el APK el «+» abre un menú «Foto de la galería» / «Archivo PDF» (testIDs
    `obrix-cuenta-galeria`, `obrix-cuenta-pdf`); la web ya aceptaba PDF. El PDF espera sobre la barra («PDF listo para
    enviar») y va con el mensaje; como el gasto de Portal toma solo fotos, el servidor guarda la foto de su primera página
    y esa es la que se lee y llega a Portal.
    Enviado, mi burbuja muestra el nombre del PDF (`obrix-cuenta-pdf-enviado`), como un chat muestra un documento.
  - **Lo que se escribe o se dice, de una vez (José 22/12, auditoría «lo torpe»; `shared/src/ledgerWords.ts`):** el concepto
    ya no arrastra lo que sigue (antes volvía al texto original desde la primera palabra y dejaba «350 soles del servicio de
    copsac»): se borran el monto, el servicio («del servicio de COPSAC»), quién pagó, cómo («pagado por transferencia»,
    «con mi tarjeta») y las palabras sueltas de los bordes («el peaje» → «Peaje»), conservando tildes y mayúsculas. El monto
    se entiende también en palabras («ciento veinte soles», «dos mil quinientos soles») y, con el tipo dicho, un número
    sin «soles» que no cuenta otra cosa («adelanto 5000»; «20 bolsas» o «3 viajes» no son monto; dos números sueltos no se
    adivinan). El medio de pago dicho (tarjeta, transferencia, Yape, Plin, efectivo, depósito, cheque, con su banco) llena
    `metodo` y gana al del voucher.
  - **Como un chat normal (José 18/12, tras probarlo en su teléfono: «está muy torpe», el micrófono abierto quedaba prendido y contestaba dos veces):**
    ya no hay micrófono abierto. La foto (galería «+» o cámara) **espera sobre la barra** (`PendingPhoto`, testID `obrix-cuenta-adjunto`, ✕ para quitarla);
    el botón redondo **graba un audio** cuando no hay nada que enviar (`obrix-cuenta-hablar`; mientras graba, «Grabando 0:07» con 🗑 para descartarlo) y es
    **Enviar** cuando hay texto, foto o audio. Enviar manda todo junto en **un mensaje** (`LedgerDesk.send({ text, file, thumb })`): el audio se vuelve
    palabras (`writeNote`), la foto se lee sabiendo lo dicho, y Obrix contesta **una vez**, por escrito y en voz (`useLedgerVoice`/say-line, con un botón
    para silenciarla en la cabecera, `obrix-cuenta-voz`; el audio de las líneas fijas se guarda 6 h y la confirmación hablada es más corta que la escrita). La voz solo sale si el espacio tiene `lilaChat` prendido y agentes ofrece voz (`useTalks`); sin voz,
    no hay botón de grabar y se escribe. Una foto mandada antes de decir el tipo se lee en el formulario del gasto (lee factura y transferencia) y, si
    resulta adelanto, se sube al del pago al registrar. «Un pago de servicio» de combustible «reembolsable» es gasto: un pago del cliente nunca se reembolsa.
  - Solo sale a quien puede correr `registrar_pago` o `registrar_gasto` en el espacio; si no hay ninguna, no se dibuja el botón.
  - **«Hey Obrix» (José 18/12, solo web; el APK queda fuera: pide un módulo nativo de voz = APK nuevo):** funciona **solo mientras la ventana del chat está abierta**.
    En la cabecera, junto al botón de la voz, un chip «Hey Obrix» (`obrix-cuenta-hey`, `aria-pressed`, «Activar/Apagar el comando «Hey Obrix»», título «Escucha solo con esta ventana abierta»),
    **apagado por defecto** y recordado en el aparato (`localStorage` `lilachat.heyObrix`). Se dibuja solo si la voz está prendida (misma condición que el botón de grabar) y el navegador
    tiene `SpeechRecognition`/`webkitSpeechRecognition` (Chrome, Edge; no Safari ni Firefox). Encendido, el reconocedor (`web/src/spaces/clients/ledger/useWakeWord.ts`, `es-PE`, continuo, resultados
    parciales) oye «hey/oye/ey/hola Obrix» (y las grafías que escribe un reconocedor: obrics, orbix…; también «Obrix» al empezar una frase; `shared/src/wakeWord.ts`, `heardWakeWord`) y entonces
    **detiene la voz de Obrix y empieza a grabar un audio, igual que tocar el micrófono**. **Nunca envía solo**: la persona toca Enviar. Deja de escuchar mientras se graba, mientras Obrix habla,
    al cerrar la ventana, con la pestaña oculta y al apagar el chip; si el navegador niega el micrófono, el chip se apaga. El código no guarda ni manda audio a ningún lado; **el reconocedor del navegador
    puede usar su propio servicio (Chrome envía el audio a Google)**, por eso es opcional y empieza apagado. El permiso del micrófono lo pide el navegador.
  - Tras registrar, el cuadro de éxito del formulario de Portal no se abre (taparía la conversación y la voz): un formulario normal (el gasto) deja su tarjeta de Portal en la conversación; uno por pasos (el pago) no deja tarjeta de Portal y Obrix dice «Listo, registrado»; la cobranza de la página se refresca detrás.
  - **Gastos del servicio (José 18/12):** la página del servicio lista sus gastos junto a sus pagos («Gastos · S/ total», con «Por devolver» en los
    reembolsables; `ServiceBilling.tsx` / `ServiceBillingWeb.tsx`). **Contrato con Portal y agentes (22/12):** vienen en
    `billing.expenses` de `client.service.requested` (Portal 8ee905096: los egresos activos de las Finanzas del servicio, los 100 más nuevos, la comisión y el ITF como filas propias; agentes 8b1089c ya no los quita; sin `by`): `[{ date: 'YYYY-MM-DD', amount, description, status: 'pagado'|'por_pagar', voucher_url? }]`
    (`billingOf` en `shared/src/serviceBilling.ts`). Mientras Portal no los envíe la sección no se dibuja; `[]` dice «Todavía no hay gastos registrados.»
- **15/12 (One UI, lote 3):** `ServiceCard.tsx`, `ServiceLists.tsx`, `reports/ReportUnitsView.tsx` y `reports/UnitAlbumSheet.tsx` toman el ancho medido de su columna (`useAvailableWidth`, `ui/availableWidth.tsx`) para decidir columnas, miniaturas y si el servicio ocupa la pantalla: en tablet el chat va al lado de la lista y la ventana miente.
- **15/12** · **One UI, lote 2: las pestañas del canal del cliente** (Chat · Cuenta · Servicios · Checklist · Pendientes) siguen el prototipo `out_o9/v5`, en el APK y en la web. Quién ve cada pestaña no cambia.
  - **Barra** (APK `chat/workPlan/ChannelWorkTabs.tsx`, web `spaces/clients/ChannelTabsWeb.tsx`, que sale de `Conversation.tsx`): píldoras de 34 con ícono, con desplazamiento horizontal; la abierta en `bg-primary/10 text-primary`.
  - **Cuerpo:** va sobre el fondo del chat, en tarjetas de radio 26 con filas de 66 y baldosa de 44 (`ClientTabParts.tsx` / `ClientTabPartsWeb.tsx`).
  - **Cuenta:**
    - La caja «Cuenta del cliente», con el monto vencido en `text-error`; debajo, «Cobranza por servicio», «Pedidos al crédito» y «Cotizaciones».
    - Cada cotización lleva la baldosa PDF en `bg-error` y su estado en una píldora.
    - **Una cotización con PDF se abre con un toque en el visor de la app** (`quotePdfOf`, con test); sin PDF se abre su ficha, como antes.
  - **Servicios** (teléfono): buscador en píldora, filtros en chips y una tarjeta con una fila por servicio (baldosa de tinta, «N pedidos · N informes · avance», píldora de estado y chevron). La tablet y la computadora conservan sus columnas.
  - **Detalle de un servicio** (`ServiceShell.tsx`, `ServiceShellWeb.tsx`): las secciones son chips. En el teléfono la cabecera sigue sin la píldora de estado (José 20/11), aunque el prototipo la muestra.
  - **Checklist:** un resumen `.kpi` y la caja «Checklist del cliente · Solo lo ven los admins», con las etapas hechas a 0,6. El segmentado «Pendientes · Plan» pasa a chips.
  - **Pendientes:** filas con la baldosa `bg-primary/10` como casilla, la píldora «Etapa N» (los datos no traen el origen PORTAL/CHECKLIST/INFORME del prototipo), la fecha (en rojo si venció) y la cámara redonda.
  - **Movimiento:** al abrir una pestaña, las filas suben 10 px, cada una 35 ms después de la anterior, solo las diez primeras (`clientTabMotion.ts` con test; `clientTabEntering.ts` en el APK y `oneui-tab-rise` en la web). Con movimiento reducido no hay animación.
  - **Fuera de este lote:** `ServiceLists`, `ServiceBilling` y `RecordSheet` conservan su estilo.
- **26/11** · **Sin señal** (José, obra en Aucallama): el detalle y el Drive de un servicio quedan en el teléfono y se abren sin red con «Sin señal · datos guardados el …» y «Reintentar»; abrir «Servicios» con señal precarga los servicios abiertos (hasta 8, copias de más de 6 h). Reemplaza «el Detalle no se guarda» del 30/10. El error sin copia trae «Reintentar». La pestaña «Servicios» de un chat abierto sin pasar por la lista del espacio lee las listas guardadas de todos los espacios. Detalle en `plataforma-sin-senal.md`.
- **17/12** · La cola de campo (`fieldQueueStore.ts`) lleva también los formularios del ⚡ llenados sin señal (`app_form`): su dueño puede cambiar o sacar un envío sin tocar sus archivos (`changeFieldJob`), y al volver la red no esperan su próximo intento. Detalle en `plataforma-sin-senal.md` §3-ter.
- **25/11** · La tarjeta «INFORME» del canal (agentes `service.record`, sin enlace) trae «Abrir informe»: abre el servicio en «Informes» con ese informe encima, como un toque en su fila (en la web ancha, el lienzo 2.0; si no, su hoja o el borrador). Al cerrarlo se queda en «Informes». La tarjeta no cambió: Lilachat lee `clientRef` (`serviceId`, `recordId`) del mensaje con `reportCardTargetOf` (`shared/src/spaceClients.ts`), así que vale también para las tarjetas viejas. `OpenServiceContext` (web) y `openService` (APK) aceptan `reportId`; `ServiceDetailWeb`/`ServiceDetailView` reciben `startReportId`. Una tarjeta de plata (liquidación, valorización: `isMoneyRecord` por el título) no trae el botón para quien no ve montos (José 25/11: «solo administradores»): `reportCardTargetOf(card, ref, seesMoney)`, con `SeesMoneyContext` (web) y `seesMoney` de `AccionesDeTarjeta` (APK) desde `access.money`.
- **25/11** · Verificado contra producción, por el camino real (Lilachat → agentes → Portal) con un miembro común del canal CONSORCIO EL ALMIRANTE y sus 2 liquidaciones del 24/11: no están en su lista y Portal niega su PDF, su vista previa y su editor (`reportAccessRefusal`, `moneyRefusalOf`); los admins sí las abren. Lilachat muestra ese rechazo con el texto genérico «Este informe ya no está en el Portal.». La tarjeta sí la ven todos: no se oculta por persona.
- **25/11** · E2E de «Abrir informe» en el APK: la hoja de la liquidación en borrador decía «No se pudo traer el PDF del informe». Pedía el PDF final, que un borrador no tiene. Ahora la hoja de un borrador pide la vista previa de Portal (`pdfPreview`, `isDraftStatus` en `shared/src/serviceDetail.ts`), en web y APK, igual que «Ver PDF» del documento.
  En el APK la vista previa llegaba pero no se mostraba: `ServiceLists` no pintaba `reportPdf.viewer`. Ahora la abre `ReportPreviewScreen` encima de la hoja.

- **20/11:** José, de nuevo, nombre de obra cortado a una línea en la cabecera
  del Mapa de obra («cabecera-servicio-mapa», `ServiceShell.tsx` y
  `ServiceShellWeb.tsx`, las tres variantes compacta/ancha): ahora 2 líneas.
  La fila sigue siendo UNA sola fila por diseño (mapa-v2); lo que cambia es que
  el nombre ya no se corta cuando es largo.
- **28–29/10** Checklist por etapas (expediente). Canales por cliente con Agentes,
  Archivados, sección CLIENTES (f-01…f-03). Drive del servicio a pedido.
- **30/10** Detalle del servicio a pedido; cobranza, fichas y archivos dentro de
  Lilachat; quién ve la cobranza; accesos por miembro.
- **31/10** Informes por día, cubicaje plegado, obra del pedido, inicio como día.
  Registrar pago y generar la liquidación. Valorización = informe de servicio.
- **05/11** La plata vive en Cuenta, por servicio.
- **06/11** Un servicio ocupa todo; el Drive vive en él. Checklist solo admins;
  Pendientes para todos; recordatorios por tarea. El formulario no repite lo que el
  lugar sabe. Responsable antes del informe.
- **07/11** La plata solo la ven los admins del espacio; etapas solo admins; el enlace
  de un servicio se abre sin cuenta de Portal; el Drive es de todos.
- **11/11** Observaciones desde el canal, detrás de un interruptor.
- **12/11** Un canal recargado en el teléfono conserva sus pestañas.
- **18/11** SOL-IMP y APR-ADI se crean desde el canal (antes decían «En Portal»); APR-ADI solo con plata.
- **16/11** Hojas de bloques del editor 2.0 solo para quien ve montos.
- **19/11** · «Mapa de la obra» dibuja los dibujos de Portal (gibas, buzones, bocacalles…: `workMapMarks` del detalle, `shared/src/workMapMarks.ts`), en web y APK. Con dibujos y sin calles ya no dice «Todavía no hay calles»: muestra el mapa encuadrado en ellos (José, El Almirante · parches Jr. Conchucos: 33 dibujos en Portal). Un dibujo «Otro» con nota se llama por su nota, como en Portal (`markName`).
- **19/11** · Observaciones de Portal (`workObservations`) en el mapa, y la tarjeta de cada dibujo con su tamaño y las distancias a los más cercanos, calculadas de las coordenadas (`shared/src/workMapCards.ts`). Web: tarjeta al pasar el mouse o al hacer clic, y listas «Dibujos» y «Observaciones» en el panel. APK: tarjeta al tocar en el mapa completo y las mismas listas bajo el panel. Botón «Editar croquis» (editor de croquis del servicio de Portal) en web y APK.
- **30/11** · Videos adicionales por unidad del control de pista, opcionales en el envío al grupo (web y APK, `shared/src/unitVideos.ts`, tool `agregar_video_adicional`).
- **19/11** · «Terminar unidad» en el control de pista. Las fotos de la unidad salen al grupo solo después de revisarlas; cualquier miembro las envía (web y APK, `shared/src/unitAlbum.ts`, tool `enviar_fotos_de_unidad`; spec §24).
- **19/11** · La tarjeta de un dibujo muestra las fotos de la observación en su mismo punto (≤ 3 m), con su línea «texto · estado»; un pin sobre un dibujo abre la tarjeta del dibujo (web y APK, `shared/src/workMapCards.ts` › `observationsAtMark`, `mapPickOnMap`). José, El Almirante · parches Jr. Conchucos: 30 observaciones «Bache o falla · Parche N» en los mismos puntos que los dibujos.
- **19/11** · **Una sola gramática del canal y del servicio** (diseños cc-01…cc-06): pestañas del canal fijas
  en tablet y computadora, cabecera única y una barra Pedidos · Informes · Mapa · Drive con las acciones a la
  derecha; pedidos como tarjetas con sus despachos; Servicios con segmentado y, en el celular, el bloque de
  pendientes; Checklist con «Pendientes · Plan» en el celular (`serviceShell.ts`, `serviceOrderCards.ts`).
- **19/11** · Tarjeta de servicio como cc-01 con pedidos, informes, etapas y último movimiento que manda Portal
  (`serviceFacts.ts`); Pendientes con casilla y cámara por fila (cc-06); Drive y «Medios» con la hoja inferior de
  cc-05 en el celular y «Enlace copiado» flotante.
- **20/11** · Despachos con todas sus fotos y videos en el visor, «+K» y miniaturas en el APK;
  «Preparando…» en los botones de PDF; «Enlace del servicio» crea el enlace en su hoja, sin ir al chat.
- **20/11** · Pedidos como ped-v2 (aprobado por José): resumen con barra de m³, despachos por hora en
  filas finas (tabla en escritorio) y la fila abre la ficha del despacho con sus medios.
- **20/11** · cc-01 contra Stitch: título de 28 px, segmento activo blanco con acento en escritorio,
  buscador y segmentado como dos controles en el móvil, tarjeta con sombra (escritorio) o borde de 1,5 px.
- **20/11** · cc-02: «Ver pedido ›» en cada pedido, «Pedidos asociados al servicio (N) · Total» en el móvil
  (`ordersTotalOf`, suma por unidad), tarjeta con sombra en escritorio y fila de despacho de 44 px.
- **20/11** · «Ver en Lilachat» (José, `BOTS-API.spec.md` §c-duotricies): una acción de tarjeta con
  `open: { route: 'service' }` abre el servicio en «Servicios» sin salir de la app ni avisar al bot —
  `OpenServiceContext` (web) y `openService` de `accionesDeTarjeta`/`useChannelWork` (APK), análogo a
  `OrderCardContext`/`openOrderCard` pero por `serviceId` directo (sin esperar los `records`). Pensado
  para que la tarjeta «Servicio nuevo» del canal de cliente lleve un botón interno además del externo a
  Portal; agentes (`serviceCard`) todavía no lo envía.
- **20/11** · José («sigo viendo duplicado el nombre del cliente»): la cabecera de una fila del mapa en TODAS
  las pestañas del servicio, en web ancha y tablet del APK: «‹ Servicios», nombre en una línea, estado, «Avance N %…»,
  pestañas, enlace y «⋯»; sin repetir el cliente. Reemplaza las filas de cabecera de cc-01…cc-05.
- **20/11** · cc-03/cc-05: las secciones del servicio usan todo el ancho del panel (antes, columna de 1024 px).
  Fila de informe de 76 px en escritorio, ícono de 38 px, título de 16 px, estado de 11 px, tarjeta del día de 12 px;
  sin archivo, el estado queda junto al título en el móvil.
- **20/11** · cc-04: «Avance de la obra» cierra el panel del mapa, bajo las listas (mapa-v2-escritorio);
  filas del panel de 10 px; zoom y «mi ubicación» de 44 px en el teléfono (web).
- **19/11** · Los dibujos del mapa toman los colores del croquis de Portal (antes, todos puntos naranjas): ficha blanca con aro y punto del color de su tipo, etiqueta desde el zoom 16 (`shared/src/workMapMarks.ts` › `markColor`, `MARK_CHIP_PAINT`, `MARK_GLYPH_PAINT`), en web y APK.
- **15/12** · Rediseño One UI (lote 1, APK y web): la sección CLIENTES es un rótulo «Clientes · N» con edificio y
  una tarjeta redondeada; «Buscar o crear cliente…» es su primera fila; cada cliente lleva un cuadro de 44 px en la
  tinta del tema (`bg-on-surface`: negro en claro, claro en oscuro). Ver más y Archivados no cambian.
- **16/12:** `useFileViewer` (APK) y `usePortalFileViewer` (web) suman `awaitPdf`: abren el visor de PDF antes de tener la dirección.
  Los archivos de un cliente se abren igual que antes. Lo usa «Ver PDF» de una tarjeta (`bots-api-y-tarjetas.md`).

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| f-01 clientes del espacio | Implementado | 14 referencias en código |
| f-02 archivados | Implementado | `ArchivedClients.tsx`, `ArchivedClientsScreen.tsx` |
| f-03 canal archivado | Implementado | 17 referencias |
| f-04 servicio como expediente | Implementado con otras pestañas (Pedidos · Informes · Mapa · Drive); la plata salió a Cuenta | 5 referencias |
| f-05 cobranza del servicio | Implementado dentro de Cuenta | `ServiceCollectionView.tsx`, `ServiceCollectionWeb.tsx` |
| f-06 Drive del servicio | Implementado | ver `obra-drive.md` |
| f-07 canal que nace con la cotización | **Descartado** por José (29/10) | — |
| f-08 cuenta del cliente | Implementado | `ClientAccountPanel.tsx`, `ClientAccountWeb.tsx` |
| cc-01 servicios | Implementado: fila con columnas (tablet/computadora) y tarjeta con cifras (celular) | `ServiceCardWeb.tsx`, `ServiceCard.tsx` |
| cc-02 pedidos | Reemplazado por ped-v2 (20/11) | `ServiceShellWeb.tsx`, `ServiceListsWeb.tsx`, `ServiceDetailView.tsx` |
| ped-v2-movil / ped-v2-escritorio-lista | Implementado sin código de pedido (Portal no lo manda) ni «Foto» (sin camino de subida) | `ServiceListsWeb.tsx`, `ServiceLists.tsx`, `serviceOrderCards.ts` |
| ped-v2-escritorio (visor) | Reusa el visor de 755c4767 | `PortalFileViewer.tsx` |
| cc-03 informes | Implementado sin la franja de cifras de abajo (inventada) | `ServiceListsWeb.tsx` |
| cc-04 mapa | Implementado; capas en `workMap/MapLayersPanel.tsx` | ver `obra-mapa.md` |
| cc-05 drive | Implementado sin «Mover a carpeta» (Portal no tiene la herramienta) | ver `obra-drive.md` |
| cc-06 checklist con pendientes | Implementado en el celular | `ChecklistSegmentsWeb.tsx` |

El inventario todavía dice «falta: espera … de agentes» en f-04, f-05, f-06 y f-08:
está desactualizado.

## 6. Pendientes y deuda conocida (canal)

- Portal no comprueba que la persona esté en el canal: `findAskedService` es la única
  puerta. Si esa comprobación cambia, cambia este caso (según spec, 05/11).
- No marcar con montos a un miembro sin usuario de Portal: Cuenta le da error y Cobranza
  sale vacía (según spec).
- El server todavía manda `quotes` y `billing` a quien ve montos, por los APK sin la OTA.
- VAL-SRV y LIQ-SRV en el editor 2.0: pendiente de Portal (según spec §15).
- **Chat de Obrix de la cobranza, lo probado (18/12, arnés local `E2E_LEDGER=1`, no producción):** web en el Chrome del arnés a 430 px y a 1180 px (lista con fecha y del más nuevo al más viejo aunque el servidor los mande al revés; página del servicio con «Gastos»; botón → ventana; adelanto por texto + voucher subido → tarjeta «Adelanto registrado + S/ 5,000.00 … queda en Pagos»; gasto «por devolver» → su tarjeta y su fila con «Por devolver»; al cerrar, la cobranza detrás dice 10 % cobrado) y APK en el emulador de teléfono con `app/.maestro/cuenta-obrix.yaml` de punta a punta (botón, bienvenida, texto, cámara, voucher leído, «sí», tarjeta, cerrar, 10 % cobrado), con el teclado arriba la hoja sube y la barra queda sobre él, y en tablet (1600×2560) la hoja flota dentro del panel del chat. **No probado:** «Hey Obrix» con un micrófono y un reconocedor reales (solo pruebas unitarias con un reconocedor simulado; si el grabador puede abrir el micrófono justo después de soltarlo el reconocedor), el micrófono abierto dentro de la ventana nueva (se probó en la tarjeta anterior), el «+» de galería del APK, el gasto en el APK, la cola sin señal, voz real de Voice Studio, un teléfono de verdad, y «Gastos» con datos reales de Portal (el contrato `billing.expenses` sigue pendiente).
- **Alerta a administración al crear un pedido** no existe (solo `order.created` al canal del cliente): depende de agentes/Portal.

## 7. Tutoriales del canal de cliente

### Qué hay

- **Catálogo de 11 tutoriales** (`specs/TUTORIALES-CANAL-CLIENTE.spec.md` §2): dibujar
  la calle, etapas y trabajos, tramos, CTL-PIS, confirmar avance, CTL-IMP, avance a mano,
  caminar con GPS, ver la obra, compartir y exportar, el Drive.
- **Buenas prácticas para dibujar el mapa** (§3): primero el lugar, una calle = una vía
  real, recortar, ancho siempre, etapas para el tiempo y trabajos para las capas, avance
  por capas en orden, el avance sale de la evidencia.
- **Motor** `shared/src/tutorialScript.ts` (10 tests): cartel = voz + 250 ms, 12 a 38
  palabras, voseo rechazado, tope de 5 min.
- **Grabador** `scripts/tutorials/record.ts` (+ `overlay.ts`, `steps.ts`, `media.ts`,
  `session.ts`): Playwright, voz `say` (Paulina, 195 ppm), WebM VP9 a 780 px y un `.json`
  de carteles. Levanta la app sin crons. Sesión firmada dentro del proceso, dispositivo
  `tutorial-recorder`, espacio Test. `cameraNames` cambia los nombres de QA.
  `--ensayo` corre el guion como E2E sin voz.
- **Grabados (3):** `guiones/dibujar-calle.ts` (2:18,8), `etapas-trabajos.ts` (4:27,8),
  `tramos.ts` (2:42,2). Los videos quedan en `.tutorials-out/` (ignorado por git).

### Lo que no hay (verificado en código)

- **El visor:** ni la pestaña «Ayuda» del servicio ni el botón «?» en cada pantalla, que
  José eligió el 08/11. No hay referencia en `app/src`, `web/src` ni `shared/src`.
- **El media de tutoriales** de Lilachat: los videos no están subidos a ningún lado.
- **8 guiones** de 11 (del 4 al 11).
- Falta que José vea los videos con sonido (según spec).

### Defectos de la app que encontró el ensayo

- Una calle larga dejaba sus extremos fuera de pantalla: el mapa encuadra la calle al
  tocarla (`pickedStreetFrame`).
- El editor se cerraba sin decir nada: ahora el aviso «Calle guardada» sale sobre el
  mapa (`mapa-aviso`).
- Menores, sin arreglar (según spec): la pregunta de borrar un trabajo queda medio tapada
  por el subtítulo; las pastillas del Control de pista tapan parte de la calle; el
  crédito de OpenFreeMap tapa un cuarto del mapa chico.

### Datos de Test que hacen falta

Un Control de imprimación con fotos ubicadas y dos días de avance aprobado (o-09).

## 8. Pruebas

- **Shared:** `clientAccess.test.ts`, `clientChannels.test.ts`, `clientAccount.test.ts`,
  `clientTasks.test.ts`, `serviceAsk.test.ts`, `serviceBilling.test.ts`,
  `serviceDetail.test.ts`, `serviceDetailSheet.test.ts`, `serviceStages.test.ts`,
  `spaceClients.test.ts`, `appFormKnown.test.ts`, `tutorialScript.test.ts`.
- **Server:** `bots/clientAccess.test.ts`, `bots/clientFiles.test.ts`,
  `bots/botClients.test.ts`, `bots/botClientTasks.test.ts`, `checklistRoutes.test.ts`.
- **Shared (20/11):** `serviceOrderCards.test.ts` (miniaturas y «+K»), `serviceShareLink.test.ts`.
- **Web:** `ServiceListsWeb.test.tsx` (miniaturas, «+K», visor con todo), `ServiceDetailWeb.test.tsx`
  (hoja del enlace del servicio), `reports/ReportDocumentWeb.test.tsx` («Preparando…»), `ClientAccountWeb.test.tsx`,
  `ServiceCollectionWeb.test.tsx`, `ClientAccessWeb.test.tsx`, `ClientPickerWeb.test.tsx`,
  `useSpaceClients.test.tsx`, `clients.test.tsx`.
- **APK:** sin tests de render del canal del cliente.
- **22/12 · imprimación sin señal:**
  - `devicePlace.ts` (APK y web): la foto lleva también la precisión del GPS en metros enteros (`precisionM`).
  - Web: los clientes del espacio se guardan por persona (`useSpaceClients.ts`, base local `meta`), así que sin señal el canal sigue siendo canal de cliente.
  - El hub del informe (`ReportDocumentWeb.tsx`, `ReportDocumentScreen.tsx`) arma la tarjeta de una sección repetida con `repeatCardOf`: el rango entero y el peor veredicto.
- **Web (18/12):** `ledger/LedgerChatWeb.test.tsx` (adelanto, gasto por pagar, voucher sin leer, rechazo de Portal, acción apagada, sin micrófono).
- **Maestro:** sin flujo del canal del cliente.
- **E2E:** el grabador en modo `--ensayo` y los E2E manuales en Test documentados en los specs.
- **27/11** Editor de calle del APK: banda neutra en modo oscuro y punto de «Mi ubicación» (detalle en `obra-mapa.md`).
- **27/11** Campos de metros del APK aceptan decimales (`DecimalInput`; detalle en `obra-mapa.md`).
- **27/11** «A mano» sugiere el nombre de la vía tocada (detalle en `obra-mapa.md`).
- **27/11** Largo escrito en el editor de calle, paleta de 16 colores y sección de trabajos siempre visible en «Capas» (detalle en `obra-mapa.md`).
- **27/11** Selector de color libre de trabajos y «Capas» con todos los trabajos (detalle en `obra-mapa.md`).
- **27/11** «A mano»: aros arrastrables en el inicio y el fin (detalle en `obra-mapa.md`).
- **01/12** Mapa de obra como el prototipo ma02 (web y APK): nombre de la calle con su largo dentro de la línea (el gris del mapa base se oculta en esas calles), número al inicio de cada calle marcada, fondo quieto al marcar, líneas del ancho de la calle dibujada, chip «ESC. 1:N», punto GPS del diseño y «Mi ubicación» arriba a la derecha al marcar (detalle en `obra-mapa.md`).
- **01/12** Mapa de obra, segunda ronda (web y APK): nombres del mapa base más suaves y debajo de nuestras líneas, el «%» de la capa dentro de la etiqueta de la calle, calles plegadas enderezadas, calles ya en el área apagadas y sin contar al marcar, fila de la lista sin cortes con chip «Ancho», sin botón gris con 0 calles, «ⓘ» compacta, «Registrar avance» pregunta antes de salir sin guardar y sus enlaces pasan a botones (detalle en `obra-mapa.md`).
- **01/12** Mapa de obra, tercera ronda (web y APK): cada calle de la obra y cada calle elegida lleva su nombre a la mitad de la línea, acortado si no cabe; las progresivas ceden ante los nombres; el nombre de la calle tocada sale de las teselas; tocar una calle de la obra ya no elige la que la cruza; cambiar de tema no apaga las líneas; barra de estado clara al marcar; «Registrar sin foto» sobre la barra de navegación; esqueleto «Cargando mapa…» (detalle en `obra-mapa.md`).
- **01/12** Mapa de obra, tercera ronda (tercera vuelta): Jr. Los Naranjos lleva su nombre también en el APK (los nombres se reservan el alcance de sus letras en cada punta, como la colisión de MapLibre Native), una calle sin nombre se coloca primero si nadie pierde el suyo, un solo formato de etiqueta «NOMBRE (261 m)», en «Registrar avance» todo el chip de la calle la cambia (con ícono, sin enlace «Cambiar») y todos los mapas tienen el fondo quieto de ma02 (detalle en `obra-mapa.md`).
- **01/12** Mapa de obra, tercera ronda (segunda vuelta): los nombres se reparten para que ninguno tape a otro (texto más corto o en otro pedazo de la calle), la etiqueta evita los giros fuertes, el pie de «Registrar avance» llega a 45 % del alto y el panel del mapa usa el esqueleto mientras lee Portal (detalle en `obra-mapa.md`).
- **27/11** «Modo Avance» en el mapa: elegir trabajo, tocar calle, % y «Guardar avance» (detalle en `obra-mapa.md`).
- **28/11** Mapa: lo por aprobar se dibuja punteado, no se registra dos veces, «Deshacer» lo propio y lo rechazado se ve (detalle en `obra-mapa.md`).
- **28/11** Mapa: «Registrar avance» por GPS con aro arrastrable y foto (ma04) y lista «Avances» Hoy/Semana/Todo (ma05) (detalle en `obra-mapa.md`).
- **28/11** Mapa: «Nueva capa» con catálogo de capas y color fijo, «Todas las calles de la obra» y metrado (ma03) (detalle en `obra-mapa.md`).
- **28/11** Mapa por capas (ma01): chips de capa con %, hoja de la capa con m², calles, «Último» y «Registrar avance de <capa>» (detalle en `obra-mapa.md`).
- **28/11** Mapa: una fila de chips compactos, «Capas y leyenda» cerrada hasta su botón flotante, una sola acción «Registrar avance de <capa>», mapa por capa sin punteado gris, y «Marcar a mano» desde/hasta en Modo Avance (detalle en `obra-mapa.md`).
- **28/11** Mapa, rondas 2 y 3: la vista previa de la capa se pliega a su acción, zoom sobre la hoja corta, chips con nombre recortado y desvanecido, capas casi negras con aro claro, y Modo Avance marca el % actual de la calle (detalle en `obra-mapa.md`).
- **28/11** Mapa: «Marcar calles» (ma02) toca varias calles del mapa base, las numera en una lista y «Listo · N calles» las guarda de a una; «Una sola calle» sigue (detalle en `obra-mapa.md`).
- **28/11** «Registrar avance de <capa>» mostraba el mapa vacío (la fila de chips crecía y dejaba el mapa en 0 de alto); arreglado y compactado en APK y web (detalle en `obra-mapa.md`).
- **28/11** Mapa ronda 2: chips antes de «Más», vista previa chica de la capa, controles sobre la hoja, Modo Avance por color de capa y capas oscuras con borde (detalle en `obra-mapa.md`).
- **28/11** Mapa: líneas sólidas del ancho real de la calle, bajo los nombres de las calles; brocha que nunca se pasa del largo de la calle; «Registrar avance» con % por deslizador o escrito (detalle en `obra-mapa.md`).
- **28/11** Informes: un solo «Crear informe» al tope de la lista; «Informe de servicio» es el primer tipo del selector (quien ve montos). Servicios: sin cabecera, un ⋮ junto a «Buscar servicio» con «Enlace del cliente», «Accesos del canal» y «Drive del cliente».
- **28/11** QA del OTA 6744343: en «Registrar avance» el teclado ya no tapa el % (`KeyboardAvoidingView` de keyboard-controller, el mapa cede) y el pie suma el margen del sistema (`useMargenes().pie`; web `env(safe-area-inset-bottom)`), así «Queda pendiente hasta que un admin lo apruebe.» no queda bajo la barra de Android. «Etapas · N de M» sin margen ni borde arriba (quedaba una banda vacía al tope de Informes y Pedidos).
- **28/11** QA del OTA c327bc0f: «Avances» ya no lista dos veces un registro, solo el botón tocado dice «Enviando…», y la hoja del trabajo mide hasta el final de la calle un tramo que casi llega («55 de 276 m · 20 %») (detalle y cambios pendientes de Portal en `obra-mapa.md`).
- **28/11** Mapa sin aprobación del avance de campo (cuenta al registrarlo; un admin lo deshace en «Avances»), «capa» pasa a «Trabajo» y «Capas» a «Ver», calles definidas en naranja, brocha sin esperas y las partidas del servicio como trabajos sin paso manual (detalle y cambio pendiente de Portal en `obra-mapa.md`).
- **28/11** QA del OTA d0fbdca7: lo definido y aún no ejecutado (calle o sección) se pinta naranja chillón, opaco y del ancho de la calle, con «Pendiente de ejecución» naranja en la leyenda; el nombre del trabajo usa el ancho de la fila y los miles no se parten; el % de «Registrar avance» se selecciona al enfocarlo. «Agregar foto» a un avance ya registrado, en «Avances» y tras «Registrar sin foto», vía `agregar_foto_a_avance_de_obra` (pendiente de aprobación de José en Agentes; detalle en `obra-mapa.md`).
- **22/12 · lista de informes sin señal:** `ServiceDetailView.tsx` y `ServiceDetailWeb.tsx` suman arriba los informes nacidos en el teléfono (`withUnsentReports`). Además piden el detalle otra vez cuando la cola entrega algo (`useReportQueueState().revision`).

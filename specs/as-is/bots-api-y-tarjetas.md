# As-is · API de bots, instalación y tarjetas de las apps

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`.

- **`forms.prefetch` y `done_at` (17/12):** `forms.prefetch` pide a la app varios formularios con sus listas, sin abrir ninguna corrida, para que el teléfono los tenga sin señal. `form.submitted` lleva `done_at` (ISO) cuando el envío salió de la cola del teléfono. Contrato en `specs/BOTS-API.spec.md` §c-quatertricies; detalle en `plataforma-sin-senal.md` §3-ter.

- **Foto del chat al informe (23/12):** `bots/reportPhotoSaves.ts` abre con `createServiceRun` una corrida por foto de la herramienta de la fila (`agregar_foto_de_informe`, `agregar_foto_adicional` o `agregar_foto_de_parte`) con el enlace firmado del mensaje como `foto`, y `quitar_foto_de_informe` para quitarla. Detalle en `obra-informes.md` §2.
- **Corridas que abre el server (22/12):** `createServiceRun` (`bots/clientReports.ts`) crea la corrida de la app del cliente para un servicio, la del teléfono (`openReportForm`) y la del propio server. «Guardar en el Drive» (`bots/driveSaves.ts`) la usa para `subir_al_drive` (con `carpeta`) y `mover_archivo_de_servicio`, y la envía con `submitForm` como la persona que lo pidió. Detalle en `obra-drive.md` §2-bis.

## 1. Qué es

Es la puerta por donde las apps de agentes (Lila, Dali, Portal, Inframaq, Pulso…) entran a Lilachat.
Una app se registra por manifiesto, se instala en un espacio con OAuth y escribe en los chats como bot.
Lo que hacen las personas le llega a la app como eventos firmados.

- Contrato canónico: `specs/BOTS-API.spec.md` (2080 líneas). Este as-is lo resume y apunta al código.
- Comandos, formularios y horarios van en `bots-comandos-formularios-y-horarios.md`.
- Dali y sus prospectos van en `bots-dali-prospectos.md`.
- Quién habla con quién (agentes, Portal) va en `bots-integracion-agentes-portal.md`.
- **Fecha de corte: 17/11/2026.**

## 2. Qué hace hoy

### Server (`server/src/bots/`)

Montaje en `server/src/app.ts` (líneas 160–166): `/api/oauth`, `/api/bots/apps`, `/api/bots/spaces`,
`/api/bots/files` (direcciones firmadas), `/api/bots` (token del bot) y `/api` (rutas de personas).

**Alta de apps por manifiesto** (`botApps.ts`, `botRoutes.ts`).
- Solo una app «desarrolladora» crea apps: `DEVELOPER_APP_CLIENT_IDS` en `botApps.ts` (hoy, solo Lila).
- `POST /api/bots/apps` con `Basic client_id:client_secret`. Idempotente por `key`. Hasta 20 apps.
- `POST /api/bots/apps/:clientId/secret` rota el secreto. `DELETE /api/bots/apps/:clientId` desinstala todo.
- El manifiesto trae `commands`, `shortcuts`, `notice_topics`, `scopes`, `suggested_schedules`,
  `description`, `features`, `developer`, `category` y `avatar_url`. Validación en `shared/src/botManifest.ts`.
  - `shortcuts` (las acciones del ⚡): hasta 30 por app desde el 16/12 (antes 20). Uno de más rechaza el manifiesto entero,
    así que el tope sube primero aquí y después en agentes.
- Permisos (`APP_SCOPES`): `users:read.email`, `channels:history` y `prospects:write`.
- Secretos con prefijo (`botSecrets.ts`): `lca_` id, `lcx_` secreto, `lcb_` token, `lcs_` firma.
  Se guarda solo el hash, salvo el secreto de firma.

**Dónde se puede instalar** (`botAvailability.ts`).
- `GET /api/bots/spaces?admin=<correo o celular>`: espacios donde esa cuenta es dueña o admin.
- `GET/PUT /api/bots/apps/by-key/:key/availability`: `{ everywhere: true }` o `{ spaces: [...] }`.
- Sacar un espacio de la lista no desinstala la app.

**Instalación OAuth con PKCE** (`oauthService.ts`, `botInstall.ts`, `botRoutes.ts` líneas 68–77).
- `GET /api/oauth/app` y `POST /api/oauth/authorize` (sesión), `POST /api/oauth/token` (servidor a servidor),
  `POST /api/oauth/revoke` (token del bot).
- El canje devuelve `access_token`, `installation_id`, `bot_user_id`, `signing_secret` e `installed_by`.
- Una instalación por app y espacio. Reinstalar reemplaza la anterior.

**Mensajes del bot** (`botMessages.ts`).
- `POST /api/bots/messages`: destino `channel_id`, `user`, `topic`, `client` o `prospect`.
  Contenido: `text`, `card`, `checklist` o `files`. `idempotency_key` obligatorio. 60 por minuto.
- `thread_of` responde en un hilo. Un hilo ajeno da `400 invalid_thread` (07/11).
- `PATCH /api/bots/messages/:id` reemplaza texto, tarjeta o álbum, y avisa `msg.edited`.
- `pin: { hours } | null` en el `POST` y el `PATCH` (17/12, `botPins.ts`): de 1 a 72 horas, solo en canales y grupos, sin exigir que el bot sea admin y sin la línea «X fijó un mensaje». Solo `pin` en el `PATCH` no edita el mensaje.
- `DELETE /api/bots/messages/:id` y `DELETE /api/bots/messages?idempotency_key=` (14/11). Desde el 27/11 no deja lápida: lo oculta para cada miembro (`hideForEveryone`, la lista de «Eliminar para mí»).
  Queda la lápida «Se eliminó este mensaje». Desde el 15/11 borrar libera la clave.
- `files: [{ url, mime }]` de hosts de Constroad = álbum de fotos y videos (09/11). Con `card` en el mismo mensaje se dibuja la tarjeta y debajo el álbum, en el chat, la fila plana y el hilo (`botMessageParts`, José 25/12: la observación de campo salía sin fotos). Un solo archivo llena el cuadrado (`botAlbumGrid`; antes, cuadrado negro). Cada foto o video se puede enviar al grupo de WhatsApp del cliente con su mensaje (`obra-canal-cliente-y-tutoriales.md`). Si el server rechaza ese envío, `clientWhatsapp.ts` deja en el log solo el estado y el código del rechazo (25/12: antes no quedaba rastro). Cada línea del log de WhatsApp guarda su `groupKey`, y «Enviar de nuevo» de un archivo de bot repite el mismo pedido (seq, lugar, texto y grupo) con `whatsappRetryOf`.
- `files: [{ file_id }]` = archivos subidos antes por `POST /api/bots/files` (17/11). Un audio acepta
  `duration_ms` (entero, 1 ms a 15 min) y `waveform` (16 a 64 niveles de 0 a 1) (27/11): `uploadIdsOf` los valida
  (fuera de rango, `400`) y `voiceOf` en `botMessages.ts` los guarda como `media.durationMs` y `media.onda`
  (0 a 100), lo mismo que una nota de voz de un miembro. En otro tipo de archivo se ignoran.
- `mention_user_ids` (20/11): Lilachat antepone un `@Nombre` real por cada id que sigue siendo miembro del
  destino, con su mención válida; el que ya no es miembro se descarta en silencio (`mentionedTextOf` en
  `botMessages.ts`). Agentes solo manda ids, nunca el texto de la mención.
- `location: { lat, lng, accuracy?, name?, address? }` (23/11, `shared/src/bots.ts`: `validateBotPost`):
  una ubicación de WhatsApp forwardeada. `lat`/`lng` validados por `cleanSharedLocation` (shared/src/
  sharedLocation.ts); fuera de rango da `400 invalid_request`. Llega como `kind: 'location'`, reusando la
  tarjeta `LocationCardWeb`/`LocationCard` que ya existía para ubicaciones entre personas (mapa, «Abrir en
  Maps» y, desde hoy, «Abrir en Waze» vía `locationWazeLink`). `name`/`address` (venue del forward) se
  muestran si vienen.
- `contact: { name, phone }` (23/11, mismo archivo): una vCard de WhatsApp forwardeada. Llega como
  `kind: 'contact'`. `botMessages.ts`'s `resolvedContact()` busca `UserModel.findOne({ phone:
  normalizePeruPhone(contact.phone) })` (número local de 9 dígitos, sin '51') para linkear al perfil de
  Lilachat cuando el contacto ya es un usuario; si no hay match, el contact card queda sin `userId` y
  sin acciones de perfil, solo el nombre/teléfono.

**Subidas del bot** (`botUploads.ts`, `shared/src/botUploads.ts`).
- `POST /api/bots/files`, multipart, campo `file`, hasta 16 MB.
- `client.files.requested` (Drive del servicio): a un PDF cuya miniatura es el propio PDF (Portal sin vista previa) el server le pone su enlace firmado `/media/drive-preview/…` con la página 1 (30/12, `drivePreview.ts`; ver `obra-drive.md` §2-ter).
- La foto o el PDF que una persona pone en un formulario sube por `POST …/commands/:commandId/files` (`formFileUpload.ts`),
  hasta 10 MB. Si pasa, responde 413 con el motivo: «El PDF pesa más de 10 MB. Elige uno más liviano.»
  Un PDF va tal cual solo donde el campo lo acepta (`x-accept` con «pdf», el voucher del pago). Donde el formulario
  toma solo fotos (el gasto de Portal; José 22/12: «el voucher en foto o archivo pdf»), se guarda la **foto de su primera
  página** (`pdfPagePhoto` de `pdfThumbnail.ts`, 1600 px, JPEG): la app la lee y la guarda como cualquier foto. Un PDF que
  no se abre (dañado, con clave) o que no es PDF se rechaza como antes («La foto va en JPEG…»).
- Acepta jpg, png, webp, mp4, audio (ogg/opus, mp4, mpeg — una nota de voz de WhatsApp, 23/11) y documentos
  pdf, kml, kmz, xlsx, xls, docx, doc, dwg, dxf y csv.
- Un audio llega al chat como `kind: 'audio'` (igual que una nota de voz propia): web y APK ya dibujan
  cualquier media con `mime` que empiece en `audio/` como `NotaDeVoz`/reproductor, por mime y no por kind,
  así que no hizo falta tocar `BurbujaDeMensaje.tsx` ni `MessageMedia.tsx` (app) para esto.
- El `file_id` no vence. El nombre se lee en UTF-8 («Ríos» ya no llega como «RÃos»).

**Tarjetas** (`shared/src/botBlocks.ts`, `shared/src/bots.ts`).
- Base e-21: `kicker`, `title`, `status`, `fields`, `link`, hasta 3 `actions` (5 en una tarjeta de visita).
- Bloques: `metric`, `rows`, `chips`, `text`, `people` (con `times` y `evidence`), `tank` (con `detail`),
  `chart`, `weather`, `gallery`, `map` (lugar o ruta de hasta 31 puntos), `stat`, `section` y `tiles`.
- Diseño a10 (12/11): `accent`, `subtitle`, `url` del cuerpo, `footer`, `link.style: 'button'`, `link.mime`.
- Una fila o un botón con `command` corre esa línea para quien toca (05/11). Ver el archivo de comandos.
- Una fila con `url` (https, hasta 500, sin cortar) se abre al tocarla, en la tarjeta y en su detalle (27/11):
  pestaña nueva en la web, `Linking.openURL` en el APK, con la «›» de siempre. Con `command` gana `command`.
- Una fila con `lane` abre el hilo de la tarjeta mostrando solo las respuestas de ese carril (`thread_lane` en el POST; 23/12, la tarjeta del pedido del cliente: planta y obra). Con `command` gana `command`; con `lane` se descarta `url`.
- Una tarjeta pesa hasta 16 KB con su detalle. Los textos no se cortan con «…» (`upToWord`).

**Eventos hacia la app** (`botEvents.ts`, `botTriggers.ts`, `botLoopback.ts`).
- Firma `v1=` HMAC-SHA256 por instalación, con `X-Lilachat-Delivery` estable entre reintentos.
- Asíncronos con reintentos a 10 s, 1 min, 5 min y 30 min: `message.created`, `message.edited`,
  `message.deleted`, `button.click`, `checklist.item.toggled`, `app.uninstalled`, `prospect.*`
  (entre ellos `prospect.listing.requested`, «No es cliente», 16/12: `bots-dali-prospectos.md`).
- Síncronos (se espera la respuesta): `command.invoked`, `shortcut.invoked`, `form.submitted`,
  `form.preview.requested`, `photo.read.requested` (16/12, la foto de un voucher o de una wincha: `botPhotoRead.ts`; el comprobante de `registrar_gasto` y de `registrar_gasto_de_servicio` se pide a la vez como `expense` y `voucher`, y de la factura sale también el proveedor y su documento, que Obrix pone en la nota del gasto), `link.status`, `link.revoke`, `dali.knowledge.requested`, `dali.faq.add`,
  `visit.draft.requested` y los `client.*.requested` del canal del cliente.
- `command.invoked` lleva `spoken: true` cuando la frase se dijo hablando con Lila (17/12). Una respuesta efímera puede traer `proposal: { line }`: la app armó algo que solo se publica con «Enviar al canal».
- Códigos junto a `errors` en la respuesta a `form.submitted`: `rate_limited` sale como 429; `submit_in_progress` con `retry_after_s` (agentes 5a7bfdd, 16/12) no es un error: el server reenvía el mismo evento. Cualquier otro código se ignora y los `errors` se muestran.
- `llm.task.requested` (18/11): una tarea del modelo que Lilachat le pide a agentes (`agentesModel.ts`, 10 s).
  Desde el 27/11 (José, vía Agentes; agentes 22ef01d) la firma una instalación viva de CUALQUIER app alojada en
  agentes (`agentesApps`: el host del webhook de la app de desarrollador Lila, `developerAppClientIds()`) en un
  espacio de un miembro del chat; antes solo Lila, que en producción no tenía instalaciones, así que respondía
  `not_configured` siempre. El consumo va a la empresa de esa instalación. Agentes elige el modelo; Lilachat no
  guarda claves.
- `GET /api/bots/commands/:id/context` (18/11, José: una sola Lila): el nombre del chat y sus últimos
  mensajes (`{ from, text }`, el mismo corte de 40 mensajes y 8000 caracteres del asistente) para que la
  Lila de agentes conteste `/lila <pregunta>` en un canal. Solo vale una corrida viva de `/lila` (15 min)
  de una app de agentes (la app Lila o una con `ownerAppId` de ella), en el chat donde se pidió y con la
  membresía de quien preguntó. 403 `not_a_context_command` para otro comando u otra app, 409 `no_chat`
  desde el ⚡ y `encrypted_chat` en un chat cifrado (`bots/commandContext.ts`).
- Canal privado nombrado para un comando (18/11): si el admin puso un canal privado en la lista «Canales donde
  funciona» de un comando, el primer uso del comando ahí mete a la app en el canal, para que su respuesta
  `in_channel` llegue al canal y no solo a quien preguntó. «Todos» no nombra canales privados, y una app que un
  admin sacó del canal no vuelve (`bots/commandChannelJoin.ts`, llamado desde `invokeApp`).
- En la mini, `agentes.constroad.com` se llama por `http://127.0.0.1:3012` y cae a la URL pública
  si nadie escucha (28/10). La lista vive en `botLoopback.ts`.
- Con `channels:history` la app oye todo el canal. Los archivos llegan en `message.files` con dirección
  firmada de 15 min (`botFiles.ts`).
- Un PDF trae además `thumbnail_url` (01/12, José: Lila adjunta la página 1 como foto del gasto; Portal solo
  acepta `image/*`). Misma firma, mismo vencimiento de 15 min y misma ruta `/api/bots/files/<token>`, con el
  prefijo `t-` + id del mensaje. Sirve la página 1 en JPEG (`media.thumbUrl`). Si el PDF no la tiene, la dibuja
  una vez con `pdfThumbnail` y la guarda en el mensaje (`bots/botFileThumbnails.ts`). Un PDF que no se dibuja,
  un mensaje borrado o un no-PDF: 404, nunca los bytes del PDF. `/messages/:id/files` y
  `/channels/:id/files` la renuevan igual que `url`.

**Lectura** (`botRoutes.ts` líneas 175–204).
- `GET /api/bots/me`, `/channels`, `/members`, `/messages/:id/files` y `/channels/:id/files?from=&to=`.
- El tipo de una imagen sale de sus bytes, no de la etiqueta del teléfono (14/11).

**Canal por cliente y sus tareas** (`botClients.ts`, `botClientTasks.ts`).
- `PUT /api/bots/clients/:clientId` crea el canal privado del cliente. Vivo = actividad en 60 días.
- Un admin del espacio promovido después se suma solo al canal de un cliente en el PRÓXIMO PUT de agentes
  (`addMissingAdmins`, exportada 21/11 para `scripts/promote-client-channel-admins.ts`): José la usa para
  promover a alguien a admin Y sumarlo de una vez a los canales de cliente que ya existen, sin esperar el
  próximo PUT. `npx tsx --env-file=.env scripts/promote-client-channel-admins.ts --space=<nombre>
  --promote=<nombre>[,<nombre>]` (dry-run; `--apply` escribe, `--list` ve los miembros primero).
- Cada servicio del PUT puede traer, en camelCase aunque el resto vaya en snake_case, `ordersCount`,
  `reportsCount`, `stagesTotal` y `lastActivity: { at, text }` (José 19/11, diseño cc-01). Lista blanca
  (`shared/src/serviceFacts.ts` › `serviceFactsFromWire`): enteros ≥ 0, fecha válida y texto recortado a 80;
  lo inválido se descarta sin rechazar el PUT. Se guardan y salen igual en `GET /api/workspaces/:id/clients`.
  `stagesTotal` son las etapas del MAPA de obra; `reportsCount`, solo informes públicos sin plata.
- El PUT y cada servicio pueden traer `whatsapp_group: { id, name }` (José 23/12): el jid `…@g.us` y el nombre del
  grupo de WhatsApp del cliente o del servicio (`whatsappGroupOf`). Si falta o no es un grupo, se ignora sin
  rechazar el PUT, y un PUT sin grupo borra el que había. Sale igual en `GET /api/workspaces/:id/clients` y abre la
  pestaña «WhatsApp» del canal (`obra-canal-cliente-y-tutoriales.md`). El envío de fotos, videos y
  documentos al grupo (`clientWhatsapp.ts`) llama a la herramienta una vez por archivo (`tipo`: foto, video o archivo), las fotos y los videos con el mismo `album`, y no repite: una foto `sent` o en camino responde 409.
  El GET de la pestaña trae `thumbs` (24/12): los mensajes de lo que espera y de lo que salió, sin eliminar y con URL
  absolutas, para dibujar sus fotos aunque el chat no los tenga cargados. Trae también `group {messages, people}`:
  lo que escribe el grupo, leído de su espejo `target {whatsapp}` en un espacio del mismo dueño; cada mensaje nuevo
  de un espejo avisa `client.whatsapp` a los canales de cliente que usan ese grupo (24/12).
  Lo que un admin adjunta desde la caja de la pestaña (24/12) sube por la cola del chat con `whatsapp` y, al llegar el
  último del lote, sale por el mismo envío (`whatsappUploadLanded` → `startSend`), cada archivo con su pie. En el espejo,
  lo que escribió una persona de Obrix (sin `prospect`) lleva su nombre de Obrix (`peopleNamesOf`).
  **Eco de lo enviado (26/12, COPSAC · OBRA AUCALLAMA: cada foto salía dos veces).** Obrix envía por Portal y lila-app;
  agentes ve ese mensaje salir de la propia línea (`fromMe`), no lo reconoce como suyo y lo copia al espejo como
  `as_contact {name: 'Línea de WhatsApp'}` sin teléfono. El GET marca esos mensajes `own: true` (y todos llevan
  `groupKey`) y `mergeWhatsappEchoes` (`shared/src/whatsappEchoes.ts`, puro) los funde con su línea del registro: mismo
  grupo, mismo texto (o uno de los pies del lote, o ninguno para las fotos sin pie de un álbum), un archivo del mismo
  tipo y a ±10 min (`WHATSAPP_ECHO_WINDOW_MS`: la línea guarda la hora del último archivo). Cada eco una vez, cada línea
  solo tantos ecos como archivos envió, el más cercano primero y los ecos con pie antes que los sin pie. Una línea
  cuyos archivos volvieron todos se muestra `sent` aunque Portal haya respondido tarde (fallida sin «Enviar de nuevo»).
  Lo que la línea escribe desde su teléfono no tiene línea en el registro: se ve una vez. `people` se recalcula sin
  los ecos fundidos. Portal no devuelve el id del mensaje de WhatsApp, por eso se empareja por contenido y hora.
  E2E: el arnés (`E2E_DRIVE=1 E2E_WA_OLD=1`) repite cada envío en el espejo como la línea y trae un mensaje que la
  línea escribió desde su teléfono; `app/.maestro/client-whatsapp-echo.yaml` comprueba una burbuja por mensaje (verde en
  `lilafotos-qa` el 26/12; sin la fusión falla en el eco del texto).
- **PDF de un documento del grupo (29/12, José: «si en un tab de un canal de cliente me envían un archivo cad, ¿puedo
  convertirlo en PDF?»).** Un Word, Excel o plano CAD (DWG, DXF) que mandó el grupo lleva «Convertir a PDF»
  (`whatsapp-pdf-<id>`, `isWhatsappConvertible` en shared); el chip y tocar el archivo abren el visor de PDF de la
  pestaña con `GET /api/workspaces/:id/clients/:clientId/whatsapp/files/:messageId/pdf` (`clientWhatsappPdf.ts`,
  `whatsappFilePdfPath`). La puerta es la del GET de la pestaña (`whatsappReader`: admin del espacio del canal) y el
  mensaje tiene que estar en el espejo de un grupo de ESTE canal, en un espacio del mismo dueño, sin borrar y de tipo
  `file` (`mirrorFileOf`); si no, 404. El lector no se vuelve miembro del espejo. Usa el mismo motor, tope, freno,
  copia y 202 que el chat (`sendOfficePdf` en `officePdfRoutes.ts`). **Solo se ve; no se publica en ningún lado**: ni
  en el espejo ni en el grupo, y tampoco en el canal, porque ahí lo leería el resto del equipo y la pestaña es solo
  de admins. «Descargar» y «Abrir con otra app» del visor entregan el original. APK: `whatsappGroupPdf`
  (`pdfSource.ts`) y `useFileViewer › openServedPdf`; web: `PdfViewer` con `path`. El arnés (`E2E_DRIVE=1
  E2E_WA_OLD=1`) trae «Cortes.dxf» en el espejo y «Planta típica.dwg» como el último mensaje del canal.
  `app/.maestro/client-whatsapp-cad.yaml` lo recorre (verde en `lilarte-tablet` el 29/12).
  El canal del grupo en el espacio de Dali (`target {whatsapp}`) lleva el mismo chip, que ahí solo abre el visor: un PDF
  publicado ahí se iría al grupo del cliente (`POST …/files/:seq/pdf` responde 409; `chat-medios-y-archivos.md`). El
  arnés arma «OBRA QA · grupo» por la API de bots como agentes, con «Plano del grupo.dwg»;
  `app/.maestro/whatsapp-group-cad.yaml` lo recorre.
  **Desde el 29/12 un plano se ve como plano:** tocar un DWG o DXF del grupo abre el visor de planos con
  `GET …/whatsapp/files/:messageId/plan` (`whatsappFilePlan`, misma puerta y mismas reglas); el chip sigue con el PDF.
  Su tarjeta (vista previa, «Ver como PDF») pide `GET …/whatsapp/files/:messageId/plan-thumb`. Detalle en
  `chat-visor-de-planos.md`.
- `POST/GET /api/bots/clients/:clientId/tasks`: tareas de un pedido en la etapa «Ejecución».
- El detalle del canal del cliente (informes, Drive, cobranza) es de otro as-is.
- Los informes de campo del canal (`clientReports.ts`) se abren solo para los tipos de `OPEN_REPORT_TYPES`, que desde el 18/11 suman SOL-IMP y APR-ADI. APR-ADI lleva montos: el borrador pide `need: 'money'` y un miembro sin plata recibe 404. «Terminar unidad» (`kind: 'unit_album'`, tool `enviar_fotos_de_unidad`) abre con `need: 'services'`: cualquier miembro del canal (José 19/11). `unitAlbumForm.ts` reenvía solo los args de la herramienta (es estricta): `informeId`, `tramoId`, `fotos`, `servicioId` y `mensaje` (recortado, máx. 200; vacío no se manda; otro tipo o más largo es 400). Un video adicional de la unidad (José 30/11, `kind: 'unit_video'`, tool `agregar_video_adicional`, `unitVideoForm.ts`) abre con la misma puerta y reenvía exactamente `servicioId`, `informeId`, `tramoId`, `videoId`, `at` (si es fecha) y `descripcion` (si tiene texto, máx. 280); otro valor es 400. El detalle está en `obra-informes.md`. El orden de descarga de un CTL-PIS (José 20/11) vive en `unloadOrder.ts`: `PUT …/reports/:reportId/unload-order` con la misma puerta, y el borrador sale con `unloadOrder`. Sus secciones se guardan con `guardar_seccion_de_acta`, que va con el tipo como `guardar_seccion_de_informe` (`TYPED_SAVE_TOOLS`): el primer guardado crea el informe.

**Temas de aviso** (`botTopics.ts`): `GET/PUT /api/bots/topics`, `POST /api/bots/topics/offer|withdraw`.

**Borrar la tarjeta de una app** (`server/src/chatService.ts`, 13/11).
- Un admin del canal o del espacio borra para todos la tarjeta de una app.
- Motivo: una app no podía borrar lo que publicó y quedaba una tarjeta de QA.

**Rutas de personas** (`botUserRoutes.ts`).
- `GET /api/workspaces/:id/apps`, `/available-apps` y `/app-directory` (directorio e-24).
- `POST /api/workspaces/:id/apps/:appId/chat` abre el 1:1 con la app.
- `GET /api/workspaces/:id/lila-chat` (17/12, `lilaChat.ts`): el chat propio con la Lila de agentes en ese espacio; 404 si no está o si el espacio no tiene prendido `lilaChat` (18/12, nace apagado; `PATCH /api/workspaces/:id` con `lilaChat`, solo admins). Con el interruptor apagado, un comando con `spoken: true` responde 403 `assistant_off`. Desde el 18/12 Lila es, de las instalaciones vivas del espacio, una app que responde `/lila` y es la app de desarrollador o una creada por ella (`ownerAppId`, como «Inframaq» o la de Portal). Gana la de desarrollador; entre las creadas, la instalación más antigua y luego el `_id` menor, así el chat es siempre el mismo. Nunca la Lila propia de Obrix.
- **`POST /api/voice/say-line` (18/12, `voiceRoutes.ts`)**: dice en voz una línea FIJA del chat de la cobranza, no un texto libre. Recibe `{ spaceId, line: { id, facts } }`; `ledgerLineOf` (shared) deja solo el id conocido y los datos revisados (monto, fecha, método, operación, concepto) y el texto lo arma el server (`ledgerSpeechText`; la confirmación hablada es más corta que la escrita), así el teléfono nunca manda qué decir. Una línea **sin datos** tiene siempre el mismo audio: se hace una vez por voz y se guarda 6 h en memoria (hasta 40 líneas), así contesta al instante; las que llevan datos se hacen cada vez. 403 si no es miembro activo o el espacio no tiene `lilaChat`, 400 si no es línea, 429 con el mismo freno que `say` (`say:${userId}`), 503 sin puerta de agentes (`lilaDoorInSpace` en `agentesModel.ts`) o sin Voice Studio (la tarjeta sigue en texto).
- **El asistente se llama Obrix (18/12, José).**- **El asistente se llama Obrix (18/12, José).** El comando es `/obrix`; `/lila` queda como alias mudo: la lista de «/» lo muestra solo a quien lo está escribiendo (`matchCommands`) y una app que solo declara `/lila` (la de desarrollador) recibe `/obrix` como `/lila` (`withAssistantAlias` en `botCommands.ts`). El chat propio manda `/obrix`, la puerta de contexto (`commandContext.ts`) y la voz (`voiceRoutes.ts`) aceptan los dos. Agentes registra `/obrix` y `/lila` en Inframaq y Portal (agentes 3e3175e). Los textos de la app, la web y el server dicen «Obrix»; el usuario «Lila» del asistente de menciones (`assistantReply.ts`) sigue con su nombre guardado en la base.
- **El chat propio muestra a la app que lo atiende (18/12, José).** En «Apps» y en su cabecera el chat que devuelve `lila-chat` lleva el logo y el nombre de la app (Portal, Inframaq…) con su línea normal, como cualquier app; la voz se abre con la píldora «Hablar con Obrix» sobre la barra de ese chat (`talkButtonShows`, `shared/src/talkWithLila.ts`).
- Quién lo pidió (18/12, José: «Enlace del cliente» salió en #administracion sin autor): toda respuesta a un comando o a una acción del «+» que se publica en un canal o grupo (`deliverResponse`, también la tardía por `/respond` y la de un formulario) guarda `sharedBy` con el que la pidió. Se dibuja arriba de la tarjeta, chico y apagado, en APK y web (`sharedByLine`): «Ana usó /clima» para un comando, «Pedido por Ana» para una acción (`shortcut: true`). Lo de un horario y lo que la app publica sola por la API no lo lleva.
  Ahí un `/lila` guarda antes la línea de quien pregunta como su mensaje, sin `message.created` (`keepAskerLine`), y deja la respuesta como mensaje de Lila (`keepsLilaAnswer`), que se puede leer en voz. Nunca cae a la Lila de Obrix.
**Marcas de estado en cualquier mensaje (25/12, José: «no sé qué vouchers se registraron»)** (`botMarks.ts`, `shared/src/botMarks.ts`).
En #flujo-caja Aracely sube la foto del voucher, Lila lo registra en Portal y la burbuja lo dice. Lo maneja agentes con el resultado de la herramienta de Portal y su aviso `caja.movimiento_borrado`.
- `PUT /api/bots/messages/:chatId/:seq/mark` con `{ key, status, label, url? }`:
  - `key`: letras, números, `-` o `_`, hasta 40 (`portal-record`). Cada bot tiene sus claves.
  - `status`: `ok` | `pending` | `removed` | `error`. `label`: 1 a 80 caracteres, una línea.
  - `url`: opcional, solo `https://` de `constroad.com` o un subdominio (sin usuario ni puerto).
  - Responde 200 `{ message: { id, seq, channel_id }, mark: { key, status, label, url?, at }, changed }`.
  - La misma marca otra vez no escribe nada, no avisa y responde `changed: false`.
- `DELETE /api/bots/messages/:chatId/:seq/mark?key=portal-record`: 204, haya o no marca.
- Errores `{ error, message }`: 400 `invalid_request`, 401 `invalid_token`, 403 `not_in_channel` (el bot no es miembro),
  404 `channel_not_found` (otro espacio o id malo), 404 `message_not_found` (no existe, borrado o aviso del sistema),
  409 `too_many_marks` (hasta 8 por mensaje, de todos los bots), 429 `rate_limited` (120 por minuto por bot).
- Vale en cualquier chat donde el bot es miembro, también en el mensaje de una persona. No entra solo a un canal.
- Se guarda en `Message.botMarks` (Mixed) por `<botUserId>:<key>`, un campo por vez (`$set`/`$unset` de
  `botMarks.<slot>`): dos bots no se pisan. La última que se borra se lleva el mapa vacío.
- Un cambio avisa a los miembros por socket `msg.botMarks` `{ chatId, seq, botMarks }` (todo el mapa, o `null`).
  El historial y la sincronización lo traen solo: el mensaje sale entero (`toClientMessage`).
- `GET .../apps/:appId/channels`, `.../link`, `POST .../scopes`, `DELETE /api/workspaces/:id/apps/:installationId`.
- `workspace.apps.changed` avisa a los miembros que relean la lista (`botAnnounce.ts`).
- `botRegistry.ts` guarda en memoria qué usuarios son bots, para no consultar por cada mensaje.

### Shared

- `shared/src/bots.ts`: valida lo que publica un bot (`validateBotPost`), álbum y resumen
  (`botFilesSummary`).
- `shared/src/botBlocks.ts`: el kit de bloques y sus límites (384 líneas).
- `shared/src/botManifest.ts`: manifiesto, scopes, `newScopesOf`.
- `shared/src/botUploads.ts`: tipos y tope de las subidas.
- `shared/src/botMarks.ts` (25/12): valida la marca (`validateBotMark`, `botMarkKeyOf`), la lee del cable
  (`botMarksOf`) y arma la píldora (`botMarkPills`): `ok` es éxito, `pending` aviso, `removed` neutro, `error` error.
- `shared/src/appLink.ts`: enlaces de vuelta `/s/{space}/apps/{client_id}` y `/chat`.

### Web/PWA

- Consentimiento: `web/src/apps/InstallAppScreen.tsx` en `/instalar-app` (también sin sesión).
- Integraciones: `web/src/spaces/IntegrationsSection.tsx`.
- Sección Apps (filas en una tarjeta, separadas por una línea fina, nombre en negrita de 16; 16/12), directorio, detalle con pestañas y 1:1: `web/src/spaces/apps/AppsSection.tsx`,
  `AppDirectory.tsx`, `AppDetail.tsx`, `AppConversation.tsx`, `AppChannelsSection.tsx`,
  `AppAccountSection.tsx`, `NoticeTopicsSection.tsx`, `NewPermissionsNotice.tsx`.
- Volver a Lilachat tras instalar: `web/src/spaces/apps/pendingAppReturn.ts`.
- Tarjetas: `web/src/chat/BotCardView.tsx`, `web/src/chat/botBlocks/*` (`BlockWeather`, `BlockTank`,
  `BlockGallery`, `BlockMap`, `RouteMapWeb`, `BlockChart`, `BlockDesign`), `BotCardDetail.tsx`.
- Álbum del bot: `web/src/chat/BotFilesAlbum.tsx`.
- Marcas de un bot (25/12): `web/src/chat/botMarks/BotMarkPillsWeb.tsx` bajo la burbuja de `BurbujaDeMensaje`
  (burbuja, fila plana y panel del hilo). Con `url` es un enlace a pestaña nueva. `botMarksStore.ts` recibe
  `msg.botMarks` (`useSocket`) y `useSincronizacion` lo escribe en la base local (`applyBotMarks`).
- Borrar tarjeta de app: `web/src/chat/DialogosDelMensaje.tsx` y `MenuDelMensaje.tsx`.

### APK

- Integraciones e instalar: `app/src/spaces/IntegrationsSection.tsx`, `app/src/spaces/AvailableApps.tsx`.
  «Instalar» abre el `install_url` con `Linking.openURL`.
- Apps del espacio: `app/src/spaces/apps/AppsSection.tsx` (filas en `ui/CardRows.tsx`, con línea fina entre ellas; 16/12), `AppDirectoryScreen.tsx`, `AppDetailScreen.tsx`,
  `AppChatHeader.tsx`, `AppSettingsSections.tsx` (incluye `NoticeTopicsSection`), `AppAccountSection.tsx`,
  `NewPermissionsNotice.tsx`, `AppLogo.tsx`.
  Una app sin logo lleva el robot blanco sobre `badge` (16/12, colores del prototipo).
- Tarjetas: `app/src/chat/BotCardView.tsx`, `app/src/chat/botBlocks/*` (`RouteMap` en vez de `RouteMapWeb`).
- Álbum: `app/src/chat/BotFilesAlbum.tsx`. Borrar tarjeta: `app/src/chat/SeleccionDeMensaje.tsx`.
- Marcas de un bot (25/12): `app/src/chat/botMarks/BotMarkPills.tsx` bajo la burbuja en `MessageRow` y
  `FlatMessageRow` (filas planas y `HiloScreen`). Con `url` la abre con `Linking.openURL`. `msg.botMarks` llega
  por `useCambiosDeMensajes` y se guarda con `saveEditedMessage` (`editedMessageOf`, cambio `botMarks`).

## 3. Diferencias APK vs web

- La pantalla de consentimiento existe solo en la web. El APK manda al navegador.
- El mapa de ruta se dibuja con `RouteMap` (APK) y `RouteMapWeb` (web). Mismo motor `routeTilesFor`.
- En la web el título de una tarjeta con `url` es además un enlace, para el teclado.
- En el APK las barras verticales del gráfico achican sus cifras para caber. En la web no.
- La primaria de una tarjeta mide 48 px en el APK (`cardActionLayout`).
- **Tarjeta en un teléfono** (José 16/12: «La Molina» salía una letra por línea): en la web la tarjeta toma la fila
  hasta un solo botón (antes 219 px de 384 por tres botones ocultos). En las dos, el nombre de una fila guarda su
  lugar y el valor que no entra baja debajo; las pastillas de días pasan a otra fila. Se mide con `POST /card` de
  `scripts/e2e-dali.ts`.
- Lo demás (bloques, álbum, borrar tarjeta) es igual en las dos superficies.

## 4. Historia reciente

- **25/12** · Marcas de estado de un bot en cualquier mensaje (`PUT`/`DELETE /api/bots/messages/:chatId/:seq/mark`),
  píldora bajo la burbuja en APK y web. Para los vouchers de #flujo-caja: «Registrado en Portal», «Sin registrar»,
  «Borrado en Portal».
- **17/12** · Web en el teléfono: «Atrás» en el directorio de apps va de la app a la lista y de la lista al chat. Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».

- **21/10** Nace la API: OAuth con PKCE, mensajes y tarjetas, eventos firmados con reintentos, lectura y fake.
- **23/10** Apps por manifiesto (sin una llave por app en Torre). Directorio, 1:1 con la app, consentimiento
  como Slack, disponibilidad por espacio, kit de bloques. Permisos `users:read.email` e `installed_by`.
- **23/10** Bloque `weather` (/clima por horas). Tanque con detalle al tocarlo (24/10) y con el color que le puso la empresa (`color`, 17/12).
- **25/10** La instalación guarda quién cambió qué tema de canal.
- **28/10** Escuchar el canal, ediciones, borrados y archivos (`channels:history`). Webhooks por loopback.
- **29/10** Canal por cliente: `PUT /api/bots/clients`, destino `client`, `kind` y `refs`.
- **30/10** Un 502/503 que trae el código de la app no se reintenta como reinicio.
- **04/11** Bloque `people` con hora y evidencia. La app vuelve a pedir los archivos de un mensaje.
- **05/11** La app lee lo escuchado en un canal por fechas. Botones y filas que corren un comando.
- **06/11** Tareas de un pedido en el checklist del cliente.
- **07/11** `thread_of` de otro canal responde 400 y no 500.
- **09/11** Bloques `gallery` y `map`. Mensaje del bot con álbum. La respuesta de un producto se lee hasta 600 KB.
- **12/11** Tarjeta de consumo de Inframaq (Stitch a10): barra, subtítulo, enlace, pie, `stat`, `section`, `tiles`.
- **13/11** Ruta de hasta 31 puntos en `map`. Estado en la línea del kicker (gst-01). La galería acepta
  `inframaq.constroad.com`. Un admin borra la tarjeta de una app.
- **14/11** `DELETE` del mensaje del bot, por id o por clave. Un enlace a PDF, foto o video abre el visor.
  Tipo de imagen leído de los bytes.
- **15/11** Borrar libera la clave de idempotencia (agentes mueve una tarjeta de canal con la misma clave).
- **16/11** Destino `prospect` y `as_contact` (ver as-is de Dali).
- **17/11** `POST /api/bots/files` y `files: [{ file_id }]`. Nombres en UTF-8 también en las subidas de miembros.
- **01/12** `thumbnail_url` en los archivos PDF que oye una app: la página 1 en JPEG, firmada como `url`.
- **27/11** José: el audio de «Portal» salía en 0:00 con la onda plana y sin velocidad. `duration_ms` y `waveform`
  en `files`, y `url` en una fila de `rows` (spec §c-tretricies).
- **28/12** La foto de una zona AR (sello Timemark con `zone`) lleva solo el contorno y las esquinas: `photoStamp.ts` (`zoneOutlineSvg`) no quema píldoras, resumen ni coordenadas, mire lo que mire `mostrarMedidas`, y `stampAsked.ts` ya no lee `labels` ni `panel` (un APK ≤ 0.1.198 los sigue mandando y no se queman). José: «solo deja las líneas y vértices». Detalle en `obra-visita-e-iaa.md`.
- **23/12** Una foto con sello Timemark acepta `zone` (JSON con las claves de Portal: `foto.esquinas`, `foto.rotulos`, `foto.resumen`, `foto.coordenadas`, `mostrarMedidas`, `mostrarCoordenadas`; lo lee `zoneLayerOf` en `stampAsked.ts`). Con ella `photoStamp.ts` quema el contorno y las esquinas de la zona siempre, las píldoras de cada lado FUERA de la zona con línea guía solo con `mostrarMedidas`, y bajo el lugar las coordenadas y el resumen según su interruptor; deja de quemar `labels` y `panel`. Detalle en `obra-visita-e-iaa.md`.
- **18/11** Una foto de formulario o de informe con sello Timemark acepta `place`: es la dirección del geocodificador del teléfono. El server la limpia y la quema (`placeOfShot`). Sin ella, la busca en Nominatim.
- **19/11** El mapa de la obra pide `service_croquis` (`workMapForms`): el server abre la tool de Portal `abrir_croquis_de_servicio` con `{ servicioId }` y devuelve el enlace del croquis embebido. Solo lee: no escribe nada en Lilachat.
- **20/11** Una acción de tarjeta puede traer `open: { route: 'service', service_id }`: Lilachat navega sola
  a su Servicios sin mandar nada al bot (agentes arma el payload por separado). Un `POST /api/bots/messages`
  puede traer `mention_user_ids` para etiquetar gente en `text` (ver arriba).
- **20/11** Un invitado de un canal compartido entre espacios (como Slack Connect) ya puede usar los
  comandos de ese canal: detalle completo en `bots-comandos-formularios-y-horarios.md` §4 (20/11,
  `activeMemberOf`).
- **20/11** Destino `whatsapp` (grupos de WhatsApp en Chats de Dali, fase 1 — ver as-is de Dali): séptima
  variante de `target`, con `as_contact` como objeto `{ name, phone?, sent_at? }` en vez de `true` (no hay
  identidad fija en el canal; cada mensaje trae la suya). `message.created` gana `channel.whatsapp_id`.
- **20/11** `open: { route: 'quote-embed', quote_id }`: «Editar» en la tarjeta de una cotización de Dali
  abre el editor de Portal embebido DENTRO de Lilachat, igual que un informe (web únicamente, como todo
  embed de Portal — la APK no muestra este botón). `quote_id` un ObjectId de 24 hex. Al tocarlo, Lilachat
  pide `GET /workspaces/:id/prospects/by-chat/:chatId/quote-embed/:quoteId` (resuelve el prospecto desde el
  chat, nunca pide `prospect_id` a la tarjeta), que dispara `quote.embed.requested { quote_id, prospect_id,
  user }` síncrono al webhook de Dali (mismo mecanismo que `dali.knowledge.requested`, no el de
  `client.report.embed.requested` que es de un CLIENTE). Respuesta `{ url, expires_at }`,
  `https://www.constroad.com/embed/quote/<id>[?tipo=simple|agrupada]#t=<token>` — nuevo `EmbedKind: 'quote'`
  en `portalEmbed.ts`, mismo `PortalEmbedFrame` que un informe. Errores de agentes: 400 `denied` → 403 (solo
  admins editan), 404 `not-found` → la cotización ya no existe, cualquier otro → 502. No necesita que el
  `link` normal de la tarjeta desaparezca: pueden ir juntos.

- **27/11** `workStreetForm.ts` (calle de obra → `guardar_calle_de_obra`): acepta `length_m` opcional
  (0 < x ≤ 20 000) y lo pasa a Portal como `largoM`. Fuera de rango es 400.
- **28/11** `workMapForms.ts`: dos tipos nuevos por la puerta del miembro. `work_by_approve` →
  `avances_por_aprobar_de_obra` con solo `{ servicioId }`; `work_undo` (`progress_id`) →
  `deshacer_avance_de_obra` con `{ servicioId, avanceId }` (Portal solo borra lo propio y pendiente).
  Sin `progress_id` válido es 400.
- **28/11** `workMapForms.ts`: `work_progress_photo` (`progress_id`, `photo_ids` de 1 a 6 ids de
  archivo del Drive, 24 hex; las repetidas cuentan una vez) → `agregar_foto_a_avance_de_obra` con
  `{ servicioId, avanceId, fotoIds }` («Agregar foto» a un avance ya registrado; cualquier miembro).
  Sin avance, sin fotos, más de 6 o un id que no es de archivo es 400. La herramienta espera la
  aprobación de José en Agentes.
- **28/11** `workMapForms.ts`: `work_by_approve` ahora abre `historial_de_avances_de_obra` (antes
  `avances_por_aprobar_de_obra`), con solo `{ servicioId }`: lectura de miembro con todo lo pendiente y
  lo resuelto en 30 días, incluido `puedeDeshacer`. Aprobada por José en Agentes.
- **16/12** · El ⚡ del espacio abre una acción en un toque, con las cuatro más usadas en grande; la hoja se cierra al abrir una página (`onPageOpened`). Detalle: `bots-comandos-formularios-y-horarios.md`, «El ⚡ en un toque».
- **16/12** · El ⋮ del chat con una app es la hoja `ChatMenuSheet`, como en los demás chats, y el ⚡ del espacio lleva el estilo de hoja del prototipo.
- **15/12** · Rediseño One UI de la lista (lote 1, APK y web): el ⚡ del espacio (`SpaceQuickActions`) es un
  ícono liso, sin disco ámbar ni relleno; «Apps» es un rótulo gris de 13 px con su tarjeta redondeada. Las
  acciones rápidas no cambian. Detalle en `plataforma-espacios-y-canales.md`.

- **15/12** (One UI, lote 2): **una cotización se abre en un solo toque**, en la app y en la web.
  - Antes, `mimeOf` (`shared/src/fileViewer.ts`) solo reconocía un PDF por la extensión. El enlace de la cotización (`/api/public/quote-pdf/<id>?token=…`) no la tiene, así que se abría en el navegador, que recibía el 202 de Portal mientras generaba el archivo, y había que tocar otra vez.
  - Ahora también cuentan como PDF la ruta `quote-pdf/<id>` y toda ruta cuyo último segmento es `pdf`. Una extensión distinta gana, y la palabra «PDF» en la etiqueta sola no basta.
  - `viewableLinkOf` manda el enlace al visor de Lilachat, que reintenta el 202 y dice «Abriendo el PDF…» mientras espera: `usePdfDocument.ts` en la app, `usePdfFromMemory` de `PortalFileViewer.tsx` en la web.
  - Cada tarjeta tiene un solo visor; por él se abren el enlace, el título y el toque en el cuerpo cuando `card.url` es un archivo.
  - Las tarjetas siguen el `botCard()` del prototipo:
    - Superficie de 286 de ancho, radio 20, sin borde, con barra de acento de 4 px.
    - Kicker de 11 extrabold y el estado como píldora con su tono al 13 %.
    - Título de 16 extrabold, campos en dos columnas y pie de 12 sin separador.
    - Botones como píldoras de 34 con borde: la principal en tinta (`bg-on-surface`), la de peligro en `text-error`.
  - La tarjeta de visita (lv01) conserva su diseño. En la web, encuesta, evento, recordatorio y checklist usan el mismo marco; en la app esas cuatro (`TarjetaDelChat.tsx`) quedan pendientes.

- **15/12** (One UI, lote 2): en el chat, la tarjeta va **suelta**, sin la burbuja que la envolvía, con el avatar de 28 al lado en los grupos y sin el nombre ni la hora fuera de ella, como el prototipo. El detalle está en `chat-mensajes.md`.

- **16/12** (José: «siguen los dos pasos»): **«Ver PDF» de una tarjeta del canal abre el PDF con un toque**, en la app y en la web.
  - El cambio del 15/12 cubría el enlace dentro de la tarjeta. La tarjeta de #Cotizaciones no trae enlace: su botón ejecuta `/cotizacion id:<id>` y la app responde, solo a quien tocó, otra tarjeta con «Abrir PDF». Esa respuesta salía en el panel «Solo tú ves esto» y pedía el segundo toque.
  - La regla es pura, `shared/src/tappedFile.ts`, y la usan `useTappedFile.ts` de la app y de la web dentro de `EphemeralAnswers`:
    - El toque en un botón o en una fila de tarjeta marca su respuesta con `fileTap` (`at`, y `promised` si el botón dice «PDF»). Un comando escrito no lleva marca.
    - Con `promised`, el visor se abre en el toque y dice «Abriendo el PDF…» mientras la app responde. Sin él, solo se abre si el archivo llega antes de 15 s (`FILE_TAP_FRESH_MS`).
    - Cuenta como archivo una respuesta que es solo eso: una tarjeta sin texto, campos, bloques, botones ni detalle, con un enlace que `viewableLinkOf` reconoce. Se abre en el mismo visor y sale del panel.
    - Cualquier otra respuesta (sin permiso, «se está preparando», varias para elegir, error) cierra el visor y sale en el panel, como antes. Elegir una fila de «varias» conserva la promesa del botón.
    - Si la persona cierra el visor antes de que llegue, no se vuelve a abrir: la respuesta queda en el panel. Si sale del chat, no aparece nada.
  - Quién puede ver el PDF no cambió: lo deciden la app que responde y Portal.
  - No entran en el caso: «Ver PDF» de una visita (`openVisit` ya abría el visor directo) y «Informe listo» (responde a un formulario o a una pregunta escrita, no a un botón).
  - Prueba local: `scripts/e2e-dali.ts` siembra #cotizaciones-qa con los cuatro casos.

- **16/12** (seguridad): en un canal compartido, los permisos de una app usan el rol en el espacio dueño; un admin del
  espacio invitado es ahí un miembro común. Detalle en `bots-comandos-formularios-y-horarios.md` §4.

- **16/12**: un invitado ve en un canal compartido los comandos que el espacio dueño dejó para todos, también mirando
  desde su propio espacio (`commandGroupsOf`). Detalle en `bots-comandos-formularios-y-horarios.md` §4.
- **16/12**: `registrar_pago` se abre también desde el 1:1 con la app Portal, solo para administradores. `invokeApp` responde
  403 `not_allowed_here`, sin llamar a la app, a un invitado, a un miembro en ese chat o sin un servicio ya elegido, y a
  cualquiera en un canal. Detalle en `bots-comandos-formularios-y-horarios.md`, «Registrar un pago».

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| e-21 mensaje de bot con botones | Implementado | `BotCardView.tsx` web y APK; `BotCardView.test.tsx` |
| e-22 Integraciones | Implementado | `web/src/spaces/IntegrationsSection.tsx` y `app/src/spaces/IntegrationsSection.tsx` |
| e-23 sección Apps y chat con una app | Implementado | `AppsSection.tsx`, `AppConversation.tsx`, `AppChatHeader.tsx` |
| e-24 directorio de apps | Implementado | `AppDirectory.tsx`, `AppDirectoryScreen.tsx`, `botDirectory.ts` |
| e-25 / c-04 / c-05 detalle con pestañas | Implementado | `AppDetail.tsx`, `AppDetailScreen.tsx` (ARCHITECTURE §151) |
| e-26 chat con una app | Implementado | `AppConversation.tsx`, `AppChatHeader.tsx` (APK: con categorías encendidas lleva el ícono de «Enlaces», 16/12) |
| e-33 clima por horas | Implementado | `BlockWeather.tsx` web y APK |
| a10 tarjeta de consumo (Inframaq) | Implementado | `shared/src/botCardDesign.test.ts`, `web/src/chat/BotCardDesign.test.tsx` |
| gst-01 tarjetas del gasto | Parcial | El dibujo está (`cardActionLayout`). Falta la auditoría escrita: no existe `design/stitch/auditorias/gst-01-tarjetas.md` |

## 6. Pendientes y deuda conocida

- **Auditoría gst-01 sin escribir.** `design/stitch/auditorias/` solo tiene adm-01 y lv01–lv03.
  Verificado en el repo. Espera el texto nuevo de Portal (según spec §c-gastos).
- **Etapas repetidas posibles en tareas del cliente.** Dos llamadas a la vez sobre un canal sin etapas
  podrían crear etapas dobles: no hay índice único `{chatId, stage}`. Según spec §c-novodecies.
  Crear el índice en producción pide el OK de José.
- **La spec de subidas está corta.** El código acepta además xls, doc, dxf y csv
  (`shared/src/botUploads.ts`). Verificado en código.
- **Índices a mano.** La base corre con `autoIndex: false` (`server/src/db.ts`). Toda colección nueva
  necesita `scripts/bot-indexes.ts --apply` con el OK de José. Verificado en código.
- **`shared/src/botBlocks.ts` va en 384 líneas** y crece con cada bloque. Sin riesgo inmediato.
- **APK sin la OTA.** Un APK viejo salta `stat`, `section`, `tiles`, `weather`. Agentes manda las cifras
  también en `fields` o `rows`. Según spec §c-tervicies. Depende de agentes.
- **Tarjeta «No llegó por WhatsApp»** y el reintento son de agentes. Depende de agentes.
- **Producción de Lila.** La spec dice que José carga el `client_secret` en Torre. No verificado desde el repo.

## 7. Pruebas

- Server: `server/src/bots/bots.test.ts` (29, punta a punta con webhook HTTP real),
  `botApps.test.ts` (14), `botAvailability.test.ts` (7), `botChannels.test.ts` (5),
  `botListening.test.ts` (23, 20/11: +2 de `message.reply_to`), `botLoopback.test.ts` (3), `botThreadReply.test.ts` (4), `botPins.test.ts` (9),
  `botTopics.test.ts` (9), `botMarks.test.ts` (19, 25/12), `botUploads.test.ts` (7, 20/11: +1 de la forma de una foto posteada aparte), `botClients.test.ts` (12),
  `botClientTasks.test.ts` (7), `fake.test.ts` (10), `server/src/deleteAppCard.test.ts` (4).
- Shared: `bots.test.ts` (28), `botBlocks.test.ts` (49), `botCardDesign.test.ts` (17),
  `botManifest.test.ts` (13), `botMarks.test.ts` (25, 25/12), `botUploads.test.ts` (6), `appLink.test.ts` (3).
- Web: `BotCardView.test.tsx` (26, 20/11: +3 del editor de cotización embebido), `BotCardDesign.test.tsx` (6), `botBlocks/BotBlocks.test.tsx` (18),
  `BotFilesAlbum.test.tsx` (3), `dialogoEliminar.appCard.test.tsx` (2), `apps/InstallAppScreen.test.tsx` (5),
  `spaces/apps/apps.test.tsx` (12), `appSettings.test.tsx` (8), `NewPermissionsNotice.test.tsx` (2),
  `pendingAppReturn.test.ts` (4), `chat/botMarks/botMarks.test.tsx` (4, 25/12).
- APK (25/12): `app/src/chat/editedMessage.test.ts` cubre el cambio `botMarks`.
- Maestro (25/12): `app/.maestro/bot-marks.yaml` (José escribe en #cotizaciones-qa; `POST /bot-mark` del arnés la marca ok, pendiente, borrada y la quita). Pasó en `lilarte-tablet` con `com.lilachat.app.e2e`, por `flow.sh`.
- APK: no hay tests unitarios en `app/src/spaces/apps` ni `app/src/chat/botBlocks`. Verificado.
- Fake para la CI de agentes: `tools/bots-fake/lilachat-bots-fake.mjs` (misma batería que el server).
- Maestro: `app/.maestro/chat-file.yaml` y `chat-pdf.yaml` tocan archivos del chat, no la API de bots.
  Los flujos de bots son los de Dali (ver ese as-is).

Las cifras entre paréntesis son casos `it(...)` contados el 17/11.

- **22/12 · precisión de la foto de un informe.** `clientReports.ts` toma `precisionM` (metros, ≥ 0, redondeado) junto a `lat`/`lng` y lo pasa en el contexto de la herramienta de foto. Sin punto no viaja. Un valor negativo o no numérico es un 400.
- **23/12 · etapas desde el campo.** `siteStageForms.ts`: `work_stages`, `work_stage_ends` y `work_stage_progress` por la puerta de los informes abren `etapas_de_obra`, `fijar_extremos_de_etapa` y `marcar_avance_de_etapa` (un extremo por envío, el punto como objeto `{lat, lng, precisionM}` en el contexto; `context` del modelo lo admite). Detalle en `obra-etapas.md`.
- **30/12 · marcas del plano desde el recorrido.** `siteMarkForms.ts`: `work_mark`, `work_mark_move` y `work_mark_delete` abren `crear_elemento_de_croquis`, `mover_elemento_de_croquis` y `borrar_elemento_de_croquis` de Portal (701d820c). El `entry_id` del teléfono viaja como `entradaId` (es el id de la marca: el reenvío no duplica); la precisión del GPS no viaja (el esquema de Portal es estricto). `work_restore` acepta `mark_id` → `elementoId`. Detalle en `obra-mapa-rediseno.md`.

## WhatsApp del cliente: el texto, el reintento y el teléfono bloqueado (26/12)

- **El texto va con las fotos (José 26/12, OBRA AUCALLAMA: al reintentar salió solo el video).** La hoja (APK) y
  el diálogo (web) abren con el texto ya escrito, por una sola regla (`whatsappCaptionOf`/`…OfSeqs`, shared: cada
  texto una vez, en orden, recortado a `WHATSAPP_CAPTION_MAX`): el de la línea en el reintento (`whatsappRetryOf`
  → `{kind:'sheet', seqs, message}`), el de los mensajes elegidos en el menú, el hilo y los pendientes (APK
  `sheetCaptionFor`; web `open` de `useWhatsappAsk`). Un rechazo del server a la caja guarda sus pies.
- Una línea fallida cuyos archivos salieron después se lee enviada (`settledWhatsappLog`, en el GET).
- `failed` de 08:03 del 26/12 (seq 481, video 4,8 MB): el archivo ya estaba en Obrix y el envío salió en el mismo
  segundo (no fue el bloqueo). La corrida de agentes quedó sin `/respond`; Obrix dio el fallo a los 14 s (3 s de
  webhook + 8 s de espera) y el espejo no recibió nada. El reintento llegó a los 19 s, también sin `/respond`.
  Causa del lado de agentes/Portal.
- **Bloqueado (26/12):** si la señal vuelve con el teléfono bloqueado, la cola no salía hasta desbloquear (su
  reintento es un temporizador de JS, que Android no corre atrás). Ahora la vuelta de la red reconecta también
  atrás mientras haya subidas (`reconnectsOnReturn`). Emulador: llegó al grupo 2 s después, aún bloqueado.
- Maestro: `client-whatsapp-retry-caption.yaml`, `client-whatsapp-locked-send.yaml`, `…-locked-check.yaml`.

## WhatsApp del cliente: las menciones con nombre (28/12)

- **Caso (José 28/12, CORPORACION COPSAC · OBRA AUCALLAMA, 5:40 p.m.):** una mención de WhatsApp llega al espejo
  como «@+51940288742». La pestaña la muestra como «@Nombre» cuando Obrix conoce ese teléfono.
- Regla pura `whatsappMentions.ts` (shared): `whatsappMentionNames(text, phoneToName)`. Compara solo dígitos y
  exactos. Acepta «@+51 940 288 742», «@+51940288742» y «@51940288742». Un número desconocido, local (9 dígitos),
  más largo o más corto queda como llegó: un nombre equivocado es peor que el número. Un número justo después de
  una mención con espacios no se suma a ella (la lectura más larga que es un teléfono conocido gana).
- Fuentes, en orden (`whatsappPhoneNames`): 1) la gente del grupo que ya escribió (`people`: `prospect.phone` →
  nombre); 2) los miembros activos del espacio del canal con ese teléfono (`WorkspaceMember.phone`, local o con
  51), con su nombre de Obrix. Un miembro oculto (`hidden`) o un bot no nombran a nadie.
- Solo para mostrar: el server (`withMentionNames`, `clientWhatsappGroup.ts`) la aplica en el GET DESPUÉS de
  `mergeWhatsappEchoes`, que compara el texto crudo. `people` no cambia. Las consultas a miembros corren solo si
  hay menciones. Los pies del reintento y del menú (`whatsappCaptionOf*`) no se tocan.
- La app y la web pintan el `text` que trae el GET: no necesitan OTA.
- Tests: `shared/src/whatsappMentions.test.ts`, `server/src/bots/clientWhatsappMentions.test.ts` (GET real con
  mongo en memoria, incluido el eco de un texto con mención que se sigue fundiendo).

## WhatsApp del cliente: las fotos como en el chat (29/12)

- **Caso (José 29/12, CORPORACION COPSAC · OBRA AUCALLAMA):** las líneas que Obrix envió al grupo («Unidad 2: Final»,
  «Inicio volquete 3», de «J zamora» con ✓) mostraban una miniatura de 46 dp (~110 px), el pie en 15 px se veía más
  grande que la foto, y tocarla no hacía nada. Pasaba en el APK y en la web.
- Regla pura `whatsappTabMedia.ts` (shared): `whatsappEntryMedia(entry, lookup)` da las fotos y videos de una línea
  enteros (`pictures`, con su forma; la de un bot abre su archivo y muestra la miniatura del registro) y lo que queda como
  cuadro chico (`others`: un documento o una foto sin copia). `whatsappGroupPicture` hace lo mismo con un mensaje del
  grupo. `whatsappTabGallery` junta todas las fotos y videos de la pestaña en el orden de la línea de tiempo (lo
  enviado ya fundido con sus ecos, `mergeWhatsappEchoes`) y `whatsappViewableOf` las pasa al visor.
- Dibujo, igual que la burbuja del chat: una sola foto con su forma (APK `photoStyle`, web `PictureInBubble`, 300 px),
  dos o más como el álbum del chat (`AlbumGrid` / `AlbumGridWeb`, con `testIdPrefix="whatsapp-album"`). APK
  `WhatsappTabPictures.tsx`, web `WhatsappTabPicturesWeb.tsx`. El pie va a la letra del chat (`useChatFont`; web
  `--chat-font`). Las fotos del grupo (burbuja gris) se dibujan igual.
- Tocar una foto abre el visor del chat (`useFileViewer` / `usePortalFileViewer`) en esa foto y desliza por todas las de
  la pestaña: lo enviado y lo del grupo. En el APK crece desde la burbuja (`openFromBubble` con su lugar en la galería).
  Un Word, Excel o plano del grupo sigue con su tarjeta y su PDF.
- Se mantienen el ✓ / reloj / triángulo, «Enviar de nuevo», el cuadro chico de un documento y la tarjeta del plano. El
  `testID`/`data-testid` de una foto es `whatsapp-abrir-<id>` (grupo) o `whatsapp-abrir-<línea>-<n>` (lo enviado); el
  pie, `whatsapp-texto-<línea>`.
- El arnés (`E2E_WA_OLD=1`) siembra dos líneas enviadas con pie: una foto («Unidad 2: Final») y un álbum de dos
  («Inicio volquete 3»). Es solo JS: OTA.
- Tests: `shared/src/whatsappTabMedia.test.ts`, `web/src/spaces/clients/whatsapp/ClientWhatsappPictures.test.tsx`.
  E2E 29/12: Playwright a 1440 y 390 (foto de 300 px con su pie a 14 px; el álbum abre el visor en «6 de 6»); APK:
  `app/.maestro/client-whatsapp-photos.yaml`.


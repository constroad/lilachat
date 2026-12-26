# As-is · Chat: encuestas, eventos, recordatorios, checklists y agenda

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`. Desde el APK 0.1.195 llama al server en `obrix.constroad.com` (lilachat.constroad.com queda de alias; `plataforma-marca.md` §3).


- **Sin señal (26/11):** el checklist por etapas se guarda en el teléfono; marcar una tarea (con el estado que se quiere, `done`, idempotente en el server) y subir su evidencia van por la cola de campo. Ver `plataforma-sin-senal.md`.
## 1. Qué es

Las tarjetas vivas que se publican en un chat: encuesta, evento, recordatorio y checklist.
El mensaje lleva solo la referencia (`Message.ref`); votos, respuestas y tareas se leen en vivo.
La Agenda («Pendientes») junta eventos y recordatorios de todos mis chats.
La cola de tarjetas y la línea de Pendientes están en `bots-asistente-rutinas-pendientes.md`.

**Fecha de corte:** 17/11/2026.

## 2. Qué hace hoy

### APK (`app/src/agenda/`, `app/src/chat/`)

**Crear desde el chat**
- Menú «+» del chat: `CrearDesdeElChat.tsx` (el chat ya está elegido).
- Encuesta: `agenda/CreatePollScreen.tsx` (lógica en `useNewPoll.ts`): pregunta, opciones numeradas que se agregan y se quitan (mínimo 2), «Permitir varias respuestas», «Resultados anónimos» y «Se envía a» (desde un chat, ese chat; desde la pestaña, contactos). Salir con algo escrito pregunta (16/12).
- **Formularios del prototipo v9 (16/12):** evento, recordatorio y checklist son páginas con título grande, filas en tarjetas y un botón al pie, apagado hasta que haya lo mínimo. Salir con algo escrito pregunta (`agenda/askToDiscard.ts`). Piezas: `ui/form/*`, `agenda/WhenRow.tsx` (la fila muestra la fecha; al tocarla salen los atajos, el día y la hora del selector nativo), `PlaceRow.tsx`, `NoteField.tsx`.
- Evento: `agenda/CreateEventScreen.tsx` (lógica en `useEventForm.ts`; reglas y cuerpo en `shared/src/eventForm.ts`).
  - Nombre, descripción, inicio, lugar o videollamada y «Agregar hora de fin», que aparece solo si se agrega.
  - Invitar a contactos (con un chat en común), no a conversaciones: fila con caras y hoja, `GuestsRow.tsx`.
  - Editar y cancelar («desaparece de la agenda de todos los invitados»).
- Recordatorio: `agenda/CreateReminderScreen.tsx` (lógica en `useReminderForm.ts` y `shared/src/reminderForm.ts`; también edita, con `editando`).
  - Para quién (`aQuienSuena`, bajo el título), día y hora exactos, repetición (`RepeatPicker.tsx`, reglas en `shared/src/repeatForm.ts`: con «Semanal» salen los días).
  - «Eliminar después de sonar» (17/12, `deleteAfter`): solo con «Una vez»; encendido en uno nuevo, apagado en los que ya existían. Igual en la web.
  - Avisos previos (`AdvanceField.tsx`): hasta 5, de 1 minuto a 7 días; por defecto 15 min.
  - Nota, ubicación e imagen (`ImagenDeRecordatorio.tsx`, solo desde un chat).
- Checklist: `agenda/CreateChecklistScreen.tsx` (título, tareas y ajustes). Escribir en la última tarea abre otra (`shared/src/checklistDraft.ts`).

**Tarjetas en el chat**
- **Una sola tarjeta base** para las cuatro (16/12, prototipo `echat`): `chat/cards/ChatCard.tsx`, con su carga y su error. Superficie de la tarjeta también en las propias, radio 22, 290 de ancho, ícono violeta con su rótulo, título, líneas y acciones. Se piden y se actualizan con `chat/cards/useChatCard.ts`; lo que dicen sale de `shared/src/chatCards.ts`.
- Encuesta: `EncuestaEnElChat.tsx`. Las opciones y el pie son `agenda/PollBallot.tsx`, la misma pieza que la pestaña Encuestas: se vota tocando la opción, la barra se mueve al instante, el voto propio lleva check y debajo va quién votó (en una anónima, cuántos). Votar, cerrar y borrar con `agenda/useAccionesDeEncuesta.ts`. El rótulo nombra al autor («Encuesta de Ana Torres»).
- Evento: `EventoEnElChat.tsx` con `agenda/BotonesDeRsvp.tsx` (Voy · Tal vez · No voy); la respuesta se marca al instante y vuelve si el server la rechaza (16/12). «8 van, 2 tal vez» abre el detalle `agenda/DetalleDeEvento.tsx`.
- Recordatorio: `RecordatorioEnElChat.tsx`; abre su detalle `agenda/ReminderDetailScreen.tsx` y sus enlaces se tocan.
- Enlaces en la agenda: la nota de un recordatorio o la descripción de un evento muestra la tarjeta del enlace al escribir (`chat/LinkPreviewWhileTyping.tsx` en `CreateReminderScreen` y `CreateEventScreen`, sin «Hacer sticker»: no hay chat), y el detalle y la tarjeta del recordatorio la dibujan con `chat/LinkPreviewCard.tsx`.
- Checklist: `ChecklistEnElChat.tsx` (tareas en `cards/ChecklistTask.tsx`, cambios en `cards/useChecklistCard.ts`): el progreso va en el rótulo («Checklist, 2 de 3»), quién marcó, «Agregar tarea».
  - Opciones (editar, eliminar): `ChecklistOptionsSheet.tsx`.
  - Tarea con responsable y fecha: `TaskSheet.tsx`, `TaskMeta.tsx` (diseño `k-03`).
  - La tarea ajena se ve tenue y avisa de quién es (21/10).
- Tarjetas que se actualizan solas: `useTarjetaViva.ts`, `TarjetaDelChat.tsx`, `accionesDeTarjeta.tsx`.
- Una tarjeta se desliza para responder, se elige y abre hilo (20/10).

**En la info del chat**
- Recordatorios del grupo: `RecordatoriosDelGrupo.tsx` (los ve todo el grupo; un admin los edita y borra).
- Checklists del chat: `ChecklistsCard.tsx` (diseño `k-05`: «N activos» o «Completos»).

**Agenda y alarma**
- «Pendientes» (16/12, prototipo `plista`): `agenda/AgendaScreen.tsx`, `PendientesScreen.tsx`, `FilasDePendientes.tsx`, `usePendientes.ts`. El título y el «+» los pone `ui/TabsShell.tsx`; el «+» abre la hoja «¿Qué quieres crear?», también en «Mis tareas». Cada sección (Vencidos, Hoy, Mañana, Esta semana, Más adelante, Apagados) lleva su número y sus filas en una tarjeta; la hora, la respuesta y el lugar van en una línea (`shared/src/pendingRows.ts`). Los estados vacío, cargando y sin conexión son `listStates.tsx`.
- Tocar un evento abre su hoja `agenda/DetalleDeEvento.tsx`: la respuesta arriba, el lugar con «Cómo llegar» (una videollamada abre su enlace), el chat y quién lo creó, «Van N», «Ver todas las respuestas», Invitar y Editar. Tocar un recordatorio abre su detalle `ReminderDetailScreen.tsx`, con el lápiz para editarlo y «Ver cómo suena», que muestra la alarma sin sonar. «Posponer» va directo al formulario.
- Lista de encuestas: `agenda/PollsScreen.tsx` (16/12, prototipo `elista`): una tarjeta por encuesta con «#canal · Persona», votantes, y Cerrar y Eliminar solo para quien la creó, con confirmación. El «+» va en la cabecera de la pestaña.
- Mis tareas: `agenda/MyTasksView.tsx`: Atrasadas, Hoy, Próximas y Sin fecha; lo atrasado en rojo, nada en ámbar (16/12). La cuenta va en el segmento.
- Recordatorio a pantalla completa con el teléfono bloqueado: `agenda/AlarmScreen.tsx`, `ReminderAlarmHost.tsx`, `alarmView.ts`.
  - Prototipo `palarma` (16/12; antes `a-01` y `a-02` de Stitch): siempre oscura, con el degradado de las llamadas (`calls/CallStage.tsx › CallBackdrop`). La campana se mueve tres veces y para; con movimiento reducido no se mueve. Girado, lo que suena va a la izquierda y los botones a la derecha.
  - Posponer N minutos nativo desde el APK 0.1.175.
- El recordatorio que suena deja un aviso destacado en el chat (`HighlightedNotice.tsx`) que acepta reacciones e hilos.
- Abrir el lugar del evento o recordatorio: `agenda/openPlace.ts` (Maps o Waze; un enlace que no es de Google Maps se abre tal cual).

### Web/PWA (`web/src/agenda/`, `web/src/chat/tarjetas/`)

- Los recordatorios, eventos, cumpleaños y tareas asignadas avisan también en el navegador (16/12, ver
  `plataforma-avisos-push.md`). Tocar uno personal abre `/agenda`, que lleva a esta pantalla (`agendaLink.ts`).

- Crear encuesta: `agenda/CreatePollPanel.tsx › CreatePollOverlay` (lógica en `useNewPoll.ts`; título grande dentro de la página, como evento y recordatorio): lo mismo y con el mismo cuerpo que el APK, también «Resultados anónimos»; hasta 10 opciones; salir con algo escrito pregunta (16/12).
- Encuestas: `agenda/PollsPage.tsx` (`PollsPage`, la página que abre la barra del celular; `PollList`, la lista, también en la pestaña «Encuestas» de `AgendaOverlay`, donde el «+» crea una encuesta), con `PollBallot.tsx` y `usePollActions.ts` (votar, cerrar, eliminar), que también usa la tarjeta del chat.
- Formularios (16/12, los mismos del APK y con el mismo cuerpo): página común `agenda/AgendaFormPage.tsx` con `useAskToClose.tsx` (salir con algo escrito pregunta) y `useTopEscape.ts` (Escape cierra solo lo de encima). Piezas: `WhenRowWeb.tsx`, `PlaceRowWeb.tsx`, `NoteFieldWeb.tsx`, `GuestsCard.tsx`.
- Crear, editar y cancelar un evento: `agenda/CreateEventPanel.tsx › CreateEventOverlay` (lógica en `useEventFormWeb.ts`): nombre, descripción, inicio, hora de fin, lugar, invitados, «Avisar 1 hora antes» y «Pueden invitar a otros».
- Crear y editar recordatorio: `agenda/CrearRecordatorio.tsx` (lógica en `useReminderFormWeb.ts`), `formularioDeRecordatorio.ts`, `RepeatPickerWeb.tsx`, `AdvanceFieldWeb.tsx`.
- Crear checklist: `agenda/CreateChecklistOverlay.tsx`.
- Tarjetas en el chat: base `tarjetas/ChatCard.tsx` (16/12, la misma del APK; la hora va al pie), `tarjetas/TarjetaDelMensaje.tsx`, `EncuestaEnElChat.tsx`, `EventoEnElChat.tsx`, `RecordatorioEnElChat.tsx`, `ChecklistEnElChat.tsx`, `EstadosDeTarjeta.tsx`, `useTarjeta.ts` (diseño `w3c-web-tarjetas`).
- Checklist: `tarjetas/ChecklistTask.tsx` y `useChecklistCard.ts`; opciones `tarjetas/ChecklistOptionsDialog.tsx`, tarea `tarjetas/TaskDialog.tsx`, tarjeta de la info `tarjetas/ChecklistsCard.tsx`.
- Recordatorios del chat en la info (27/11, José: el detalle del canal no los listaba en la web): `tarjetas/RemindersCard.tsx`,
  como `RecordatoriosDelGrupo` del APK. Lee `GET /reminders/del-chat/:chatId`; quien puede administrarlos los abre para editar.
  En cualquier chat no secreto (canal, grupo, 1:1). Test `RemindersCard.test.tsx` (5).
- Eliminar un recordatorio en la web (27/11) pregunta con `ui/ConfirmDialog.tsx`, no con `window.confirm`:
  el del navegador congelaba la pestaña. El texto dice a quién deja de sonarle (`deleteReminderText`).
- Agenda: `agenda/AgendaOverlay.tsx` (Agenda, Mis tareas y Encuestas; el «+» de la cabecera pregunta qué crear), `LineaDePendientes.tsx` con `usePending.ts`. El evento se abre en una hoja, `EventDetailPane.tsx › EventDetailSheet`, la misma que abre la tarjeta del chat: responder, llegar, ver las respuestas, invitar y editar (16/12).
- Mis tareas: `agenda/MisTareas.tsx` con `useMyTasks.ts`. Lugares en las tarjetas del chat: `agenda/PlaceLinksWeb.tsx`.
- El recordatorio que suena llega como línea del chat con acciones de mensaje (`LineaDeSistema.test.tsx`).

### Server (`server/src/`, montado en `/api/agenda`)

- Modelos: `eventModels.ts` (`EventModel`, `ReminderModel`, `PollModel`), `checklistModel.ts`.
- Eventos (`eventRoutes.ts`): `GET/POST /events`, `GET/PATCH/DELETE /events/:eventId`, `POST /events/:eventId/rsvp`, `POST /events/:eventId/invitar` (`invitarAlEvento.ts`: solo contactos con un chat en común).
- Recordatorios (`eventRoutes.ts`): `GET/POST /reminders`, `PATCH/DELETE /reminders/:id`, `POST /reminders/:id/toggle`.
- Recordatorios del grupo (`recordatoriosDeGrupo.ts`): `GET /reminders/del-chat/:chatId`, `POST/DELETE /reminders/:id/imagen`, `POST /reminders/:id/publicar`.
- Encuestas (`eventRoutes.ts`): `GET/POST /polls`, `GET/DELETE /polls/:pollId`, `POST /polls/:pollId/vote` (`votoDeEncuesta.ts`), `POST /polls/:pollId/close`.
- Vistas por persona: `vistaDeEncuesta.ts`, `vistaDeEvento.ts`.
- Checklists (`checklistRoutes.ts`, `checklistService.ts`):
  - `POST /checklists`, `GET /checklists`, `GET /checklists/mine`, `GET/PATCH/DELETE /checklists/:id`.
  - `POST /checklists/:id/items`, `PATCH/DELETE /checklists/:id/items/:itemId`, `POST …/items/:itemId/toggle`.
  - Borrar el checklist borra su tarjeta para todos.
- Avisos agrupados al marcar tareas (un minuto de espera): `checklistNotices.ts`.
- Recordatorios por tarea con fecha (06/11): `taskReminders.ts`.
- Cron de eventos y recordatorios (`setInterval` de un minuto, dentro del server): `reminderCron.ts`.
- «Eliminar después de sonar» (17/12): `reminderCleanup.ts`, en cada pasada del cron y hasta 50. Borra los de una vez con
  `deleteAfter` que siguen apagados una hora después de `remindedAt`, y avisa a la tarjeta, que dice «Este recordatorio ya no está».
  Reactivarlo o moverle la hora lo salva; hacer que se repita quita el campo. Si se pasó la hora sin sonar, el cron lo apaga y sella
  `remindedAt` en ese momento. Apagado a mano antes de sonar no se borra. «Posponer» en la alarma es local del teléfono.
- Tarjeta viva: `avisoDeTarjeta.ts` emite `ref.changed` a los miembros.
- Pendientes: `GET /api/agenda/pendientes` (`eventRoutes.ts`) y `GET /api/agenda/linea` (`pendientesRoutes.ts`). Cola: `GET /api/agenda/queue` (`queueRoutes.ts`).

### Shared (`shared/src/`)

- Encuestas: `polls.ts` (`tallyPoll`, `applyVote`, `validatePoll`, `isPollReady`; `allowMultiple`, `anonymous`), `encuestas.ts`. La encuesta mientras se escribe y lo que se envía: `pollDraft.ts`. Textos de las cuatro tarjetas: `chatCards.ts`.
- Eventos: `events.ts` (`Recurrence` once/daily/weekly/monthly, `summarizeRsvp`), `eventos.ts` (`cuandoDelEvento`, `eventOrigin`, `resumenDeRsvp`), `eventForm.ts` (borrador, validación y cuerpo), `pendingRows.ts` (textos de las filas y del detalle).
- Recordatorios: `recordatorios.ts`, `repeatRule.ts` (cada N, días de la semana, día del mes), `repeatForm.ts`, `reminderForm.ts`, `reminderAdvance.ts`, `guardarRecordatorio.ts`, `cuando.ts`.
- Checklists: `checklists.ts` (`CHECKLIST_LIMITS`: título 120, tarea 200, 30 tareas, 300 por etapa; `canToggleTask`, `checklistPermissions`). Al escribir uno nuevo: `checklistDraft.ts`.
- Tarjetas vivas: `tarjetasVivas.ts`. Agenda: `agenda.ts`, `agendaEdicion.ts`, `agendaLocal.ts`, `tiposDeAgenda.ts`.
- Tareas y avisos: `taskReminders.ts`, `pendientes.ts`, `chatQueue.ts`, `clientTasks.ts` (canal de cliente).

## 3. Diferencias APK vs web

| Función | APK | Web |
| --- | --- | --- |
| «Resultados anónimos» al crear encuesta | Sí | Sí (16/12) |
| Cerrar o borrar una encuesta | Sí (`useAccionesDeEncuesta.ts`) | Sí (`usePollActions.ts`, 16/12) |
| Lista de encuestas | `PollsScreen.tsx` | `PollsPage.tsx` |
| Hora de fin, descripción y opciones del evento | Sí | Sí (16/12) |
| Editar o cancelar un evento | Sí | Sí (16/12) |
| Invitar contactos a un evento | Sí (`DetalleDeEvento.tsx`) | Sí (`EventDetailPane.tsx`, 16/12) |
| Detalle de un recordatorio | Sí (`ReminderDetailScreen.tsx`) | No: la fila abre el formulario |
| Recordatorio a pantalla completa | Sí (`AlarmScreen.tsx`) | No; línea en el chat |
| Editar recordatorio | Sí | Sí |
| Checklist, tareas, «Mis tareas» | Sí | Sí |

## 4. Historia reciente

- **17/12** · Web en el teléfono: «Atrás» cierra la ficha de una tarea (`TaskDetailWeb`). Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».

- **15/12 (One UI, lote 3):** `ChannelWorkTabs.tsx` decide si un servicio ocupa la pantalla con el ancho MEDIDO de su columna (`useAvailableWidth`, `ui/availableWidth.tsx`), no con el de la ventana: en tablet el chat va al lado de la lista y la ventana miente.
- **20/11:** `useChannelWork`/`ChannelWorkTabs.tsx` (app) también devuelve
  `openService`/`focusServiceId`/`clearServiceFocus`, threaded a
  `ClientServices` desde `ChannelPanels` — la mitad de carpintería del `open`
  card-action (agentes), separada del refactor de complejidad que la motivó
  (`useServiceFocus`, `useChannelTabBack`, `channelBadges` extraídos). Contrato
  completo en `obra-canal-cliente-y-tutoriales.md`.
- **17/10:** editar y borrar avisos y eventos, con día y hora exactos (José: «no hay como editar avisos»).
- **18/10 (FL10, 0.1.89):** encuestas completas, evento con hora de fin e invitar, invitados de afuera.
- **18/10 (0.1.94):** encuestas y eventos dentro del chat. Arreglo del recordatorio doble.
- **19/10 (0.1.98–0.1.99):** recordatorios del grupo con su tarjeta publicada. Tarjetas que se actualizan solas.
- **20/10:** recordatorios en todo chat (también 1:1). Web: tarjetas en vivo, recordatorios y Pendientes. Avisos destacados al sonar.
- **21/10 (§80, 0.1.121):** checklist como Telegram, en vivo. Luego responsable y fecha por tarea, editar o borrar, «Mis tareas», checklist en hilos.
- **21/10:** la tarea asignada solo la marca su responsable o quien creó el checklist. Avisos agrupados al marcar.
- **21/10:** «Recordarme» en la llamada perdida. El recordatorio que suena se responde como mensaje (§75).
- **22/10 (0.1.135, 0.1.150):** Mis tareas y Checklists del chat como `k-04`/`k-05`. Recordatorio a pantalla completa y repeticiones.
- **23/10:** el aviso y la tarjeta del recordatorio lo abren con sus enlaces.
- **25/10:** avisos previos y ubicación en recordatorios.
- **28/10:** checklist por etapas en canales de cliente (pendiente 21).
- **29/10:** alarma con el diseño guinda y negro (`a-01`/`a-02`), luego lila oscuro. Detalle web del evento con Van, Tal vez y No van.
- **29/10:** Checklist, Archivos y Pendientes solo en canales de cliente, con evidencia por tarea.
- **30/10:** una raíz de hilo que es tarjeta se ve como su tarjeta; cada recordatorio que suena deja una línea de registro.
- **06/11:** solo admins en Checklist, Pendientes para todos y recordatorios por tarea. Una app suma tareas a la etapa Ejecución.
- **17/12:** en la web del celular esa cámara es la de Obrix, no la del sistema.
- **19/11:** cada fila de Pendientes del canal de cliente lleva casilla y cámara (diseño cc-06), con los permisos
  de `taskActionsFor`; la foto va por la puerta de evidencia de siempre (`evidenceWeb.ts`, `evidenceUpload.ts`
  con `source: 'camera'`). `toggleTaskWeb` / `toggleTask` son la única llamada a `/toggle` (fila y detalle).
- **23/12:** `useChannelWork` recibe los `messages` del chat. Con un grupo de WhatsApp del cliente suma la pestaña «WhatsApp» al final y devuelve en `sheet` la hoja de envío al grupo (`WhatsappSendSheet`, solo la abre `openSheet` desde la barra de selección o la tarjeta de la pestaña; sin banner sobre el composer desde la tarde del 23/12) y `whatsapp: {marks, sendToGroup}` para las marcas y la acción de la barra de selección. Checklist y Pendientes quedan igual (`obra-canal-cliente-y-tutoriales.md`).
- **25/12:** `useChannelWork` recibe también el hilo abierto (`thread: { root, replies }`): «Enviar al grupo de WhatsApp» desde un hilo encuentra sus fotos, su álbum y sus miniaturas (`withThreadMessages`). Checklist y Pendientes no cambian (`chat-hilos.md`).
- **26/12:** `openSheet` abre la hoja con el texto de las fotos elegidas, o el del reintento (`sheetCaptionFor`; `bots-api-y-tarjetas.md`).
- **24/12 (tarde):** la pestaña «WhatsApp» recibe también el `chatId` del canal: su caja adjunta y toma fotos por la cola de archivos de ese chat (`obra-canal-cliente-y-tutoriales.md`).
- **24/12:** la pestaña «WhatsApp» y la hoja reciben `whatsapp.messages`: los del chat más los `thumbs` del server (`withWhatsappThumbs`), así una foto vieja no sale como un cuadro gris.
- **18/12:** `ChannelWorkTabs.tsx` pasa el `chatId` del canal a «Cuenta» (`ClientAccountPanel`) para la voz del chat de Obrix de la cobranza de un servicio; la pestaña no cambia (`obra-canal-cliente-y-tutoriales.md`).
- **27/11:** «Servicios» ya no repite las tareas abiertas arriba (José: «no tiene sentido si tenemos un tab de checklist»): `ChannelWorkTabs.tsx` dejó de pasarle `pending` y el layout perdió `onPending`.
- **19/11:** en el celular (< 768 px) «Checklist» lleva el segmentado «Pendientes · Plan» y Pendientes deja de ser pestaña para quien tiene Checklist (diseño cc-06; web `chat/workPlan/ChecklistSegmentsWeb.tsx`, APK `chat/workPlan/ChannelWorkTabs.tsx`; regla en `shared/src/serviceShell.ts`).

- **15/12 (One UI, lote 2):** en el canal del cliente, la barra de pestañas (`ChannelWorkTabs.tsx`, en la web `spaces/clients/ChannelTabsWeb.tsx`) es una fila de píldoras de 34 con ícono. Checklist (`WorkPlanPanel.tsx`, `ChecklistSegments.tsx`) y Pendientes (`WorkListsPanels.tsx`, en la web `WorkPlanWeb.tsx`, `ChecklistSegmentsWeb.tsx` y `WorkListsWeb.tsx`) van en tarjetas de radio 26 con filas de 66. El segmentado «Pendientes · Plan» pasa a chips. La baldosa `bg-primary/10` de cada pendiente es su casilla, y la píldora dice «Etapa N». Las filas suben 35 ms una tras otra al abrir la pestaña. La lógica no cambia. El detalle está en `obra-canal-cliente-y-tutoriales.md`.

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `crear-encuesta` | Reemplazado el 16/12 por el prototipo v9 (`enueva`) | `web/src/agenda/CreatePollPanel.tsx`; APK `CreatePollScreen.tsx` |
| `crear-evento` | Reemplazado el 16/12 por el prototipo v9 (`pevento`) | `web/src/agenda/CreateEventPanel.tsx`; APK `CreateEventScreen.tsx` |
| `recordatorios` | Implementado | Tarjeta tintada con ícono (§48.2); `RecordatoriosDelGrupo.tsx` |
| `fl6-editar-recordatorio` | Implementado | `CreateReminderScreen.tsx` con `editando`; web `CrearRecordatorio.tsx` |
| `w3c-web-tarjetas` | Implementado | `web/src/chat/tarjetas/TarjetaDelMensaje.tsx`, `EncuestaEnElChat.tsx`, `EventoEnElChat.tsx` |
| `w3c-web-agenda` | Reemplazado el 16/12 por el prototipo v9 (`plista`, hoja `evento`) | `web/src/agenda/EventDetailPane.tsx`, `LineaDePendientes.tsx` |
| `w3c-web-recordatorio` | Reemplazado el 16/12 por el prototipo v9 (`precord`) | `web/src/agenda/CrearRecordatorio.tsx` |
| `k-01-checklist-en-el-chat` | Implementado, sin notas por tarea (inventadas) | `ChecklistEnElChat.tsx` (app y web) |
| `k-02-crear-checklist` | Reemplazado el 16/12 por el prototipo v9 (`pcheck`) | `CreateChecklistScreen.tsx`, `CreateChecklistOverlay.tsx` |
| `k-04`, `k-05` (fuera del INVENTARIO) | Implementado | `MyTasksView.tsx`, `MisTareas.tsx`, `ChecklistsCard.tsx` (§ del spec) |

## 6. Pendientes y deuda conocida

- **Editar una tarea del checklist** (`TaskSheet.tsx`, `tarjetas/TaskDialog.tsx`) sigue con el diseño `k-03`: el prototipo del 16/12 no la dibuja.
- **Web: sin alarma a pantalla completa.** Verificado en código (no hay pantalla equivalente a `AlarmScreen`).
- **Tarjetas de la info sin rótulo** (Fijados, Media), como pide `k-05`. «Queda para cuando se revisen». Según spec.
- **Índices de checklist** `{chatId, createdAt}` e `{'items.assignee'}`: se crean en producción solo con OK de José. No verificado si ya se crearon.

## 7. Pruebas

- **Shared:** `polls`, `encuestas`, `chatCards`, `pollDraft`, `events`, `eventos`, `recordatorios`, `repeatRule`, `reminderAdvance`,
  `guardarRecordatorio`, `cuando`, `checklists`, `tarjetasVivas`, `agenda`, `agendaEdicion`, `agendaLocal`,
  `taskReminders`, `pendientes`, `pendingRows`, `eventForm`, `reminderForm`, `repeatForm`, `checklistDraft`, `chatQueue`, `clientTasks`, `birthdayReminder` (`shared/src/*.test.ts`).
- **Server:** `eventRoutes`, `votoDeEncuesta`, `recordatoriosDeGrupo`, `checklistRoutes`, `taskReminders`,
  `reminderCleanup`, `avisoDeTarjeta`, `pendientes`, `highlightedNotice` (`server/src/*.test.ts`); `bots/botClientTasks.test.ts`.
- **APK:** `agenda/alarmView.test.ts`, `agenda/openPlace.test.ts`.
- **Web:** `agenda/CreatePanels`, `agenda/PollsPage`, `agenda/EventForm`, `agenda/AgendaOverlay`, `agenda/CreateChecklist`, `agenda/CrearRecordatorio`, `agenda/RepeatPickerWeb`, `agenda/LineaDePendientes`,
  `chat/tarjetas/TaskDialog`, `chat/tarjetas/TarjetaDelMensaje`, `chat/LineaDeSistema`.
- **«Nuevo chat» en la web** (`NewChatOverlay` de `CreatePanels`, 17/12): además de los contactos y «Tú», trae «Nuevo grupo», «Nuevo borrador» y «Nueva deuda», como el APK.
- **Maestro:** ninguno.

**25/11:** `useServiceFocus` (`app/src/chat/workPlan/ChannelWorkTabs.tsx`) guarda también el `reportId` de una tarjeta «INFORME» y lo pasa a «Servicios» (ver `obra-canal-cliente-y-tutoriales.md`).

# As-is · Comandos «/», acciones ⚡, formularios y horarios de las apps

> **Nombre visible: Obrix** desde el 15/12/2026 (antes Lilachat). Los textos de pantalla de este módulo dicen «Obrix»; los identificadores no cambian. Ver `plataforma-marca.md`. Desde el APK 0.1.195 llama al server en `obrix.constroad.com` (lilachat.constroad.com queda de alias; `plataforma-marca.md` §3).


- **Sin señal (26/11):** la lista de acciones de cada chat (el ⚡) se guarda en el teléfono (`lilachat:space-cache:<espacio>:commands:<chat>`) y se muestra sin red; si ofrece «Visita técnica», se guarda también la plantilla de la visita (`plataforma-sin-senal.md`).
- **Formularios sin señal (17/12, PWA):** ingreso de material, medir tanque, horómetro y consumo se abren desde su copia y se envían al volver la red, una sola vez (`commands/offline/`, `shared/formDesk.ts`, `server/src/bots/queuedForms.ts`). Detalle: `plataforma-sin-senal.md` §3-ter.
  Desde un lugar que ya sabe una respuesta (el gasto del servicio en «Cuenta», 22/12) se guarda una copia por lugar
  (`placedCopyKey`) al abrirlo con señal; la poda de copias la trata como de su formulario (`copyOwnerOf`).
- **Códigos de agentes al responder un formulario (17/12):** con `errors`, `unavailable` (no se guardó, se reenvía tras `retry_after_s`) y `unconfirmed` (nadie sabe si se guardó, no se reenvía solo) pasan al cliente junto a `rate_limited`.

## 1. Qué es

Es cómo una persona le pide algo a una app instalada.
- **Comando «/»**: se escribe en el compositor («/clima lurin»).
- **Acción (atajo)**: se toca en el ⚡ del espacio, en la franja ⚡ del chat o en el «+» de un canal.
- **Formulario**: la respuesta de una app puede ser un JSON Schema que Lilachat dibuja.
- **Horario**: un comando de consulta que corre solo a una hora, como su creador.
- **Ajuste por ítem**: el admin decide dónde y para quién funciona cada comando y acción.

Contrato: `specs/BOTS-API.spec.md` §c-bis a §c-vicies, §c-octodecies (formularios vivos),
§c-duodecies-bis (filas que corren un comando). Historia: ARCHITECTURE §121, §124, §150–152.
**Fecha de corte: 17/11/2026.**

## 2. Qué hace hoy

### Server

**Comandos** (`server/src/bots/botCommands.ts`, 360 líneas; `botRoutes.ts`; `botUserRoutes.ts`).
- La app registra su lista con `PUT /api/bots/commands` (hasta 25). `GET` la lee.
- La persona: `GET /api/workspaces/:id/commands?chat=<id>` o `?place=space` (solo lo habilitado ahí).
- Invocar: `POST /api/chats/:chatId/commands` y `POST /api/workspaces/:id/commands` (el ⚡).
  Hasta 20 por minuto por persona. Resultado: `ephemeral`, `posted`, `pending` o `failed`.
- `command.invoked` espera hasta 3 s. Un 502/503/504 se reintenta una vez a ~1,2 s.
- Respuesta tardía: `POST /api/bots/commands/:id/respond` (hasta 5 en 15 min).
  La efímera llega por socket (`command.response`).
- Un formulario enviado espera hasta 8 s la respuesta por `/respond` en la misma llamada (`lateAnswers.ts`).
- «Enviar al canal» una efímera: `POST /api/chats/:chatId/commands/:commandId/share`. 409 si `shareable: false`.
- **Hablado (17/12, sin publicar):** `POST /api/chats/:id/commands` con `spoken: true` lo pasa a la app en `command.invoked`. La app puede contestar efímero con
  `proposal: { line }`: armó algo y pregunta; se guarda con la respuesta y solo sale al canal con el mismo «Enviar al canal». Agentes lo usará al aprobar José.
- Corridas en `botcommandruns`, con `failure { at, error }` una semana.

**Acciones** (`botUserRoutes.ts`).
- `POST /api/chats/:chatId/shortcuts` y `POST /api/workspaces/:id/shortcuts` → `shortcut.invoked`.
- `channel: null` cuando viene del ⚡ del espacio.
- Desde un lugar (la tarjeta de un servicio) viaja `values`. Un campo del formulario con ese nombre
  se quita antes de mostrarlo (`shared/src/appFormKnown.ts`). Un pago abierto desde su servicio tampoco pregunta el
  proyecto: es uno u otro. Lo que el lugar ya sabía se lee en «Revisa y guarda» y en el cierre (`form.known`), sin «Cambiar».

- **Registrar un pago** (16/12) se abre en dos lugares: la Cobranza de un servicio y el ⚡ del chat con la app Portal, donde
  se elige el servicio o el proyecto. En el chat es solo de los administradores del espacio, sin encenderlo y digan lo que
  digan los interruptores; en un canal, de nadie (Portal rechaza montos en un grupo). El servidor responde 403 a un
  invitado siempre, y a quien no es administrador si el pago no dice ya su servicio (`needsAdmin`, `availableTo`).

**Filas y botones que corren un comando**.
- `POST /api/chats/:chatId/card-commands { seq, line, forms }`: la línea exacta de esa tarjeta.
- `POST .../commands/:commandId/line`: la línea de una respuesta «Solo tú ves esto» (15/11).
- Corren aunque el comando esté apagado en ese canal. «Quién puede usarlo» sigue valiendo.
- `anyone: true` en una fila la abre a todo miembro (datos sin nada sensible, como `/clima`).
- Una fila sin `command` y con `url` abre el enlace (27/11, `Rows` en `BotBlocksView.tsx` web y APK): `<a target="_blank"
  rel="noopener noreferrer">` en la web, `Linking.openURL` en el APK. Abre aunque la fila no pueda correr comandos ahí.

**Formularios** (`botForms.ts`, `botFormLive.ts`).
- Fotos: `POST .../commands/:commandId/files`. Envío: `POST .../commands/:commandId/form`.
- Lugar: `GET .../commands/:commandId/place`. Refresco: `.../refresh`. Resumen: `.../preview`.
- `form.submitted` trae `values` y, con fotos, `photos: [{ field, url, taken_at, lat?, lng? }]` (13/11).
- El mismo formulario enviado dos veces (16/12) se guarda una sola vez y no se muestra como error: lleva siempre el mismo `command_id` y los mismos `values`, en la app y la web. Los enlaces firmados de sus fotos también se repiten (`photosSignedAt`), porque agentes guarda una vez por comando y valores. Si la app ya respondió, el server devuelve esa respuesta sin llamarla otra vez (`formAnswered`). Si contesta `code: 'submit_in_progress'`, el server reenvía el mismo evento hasta 3 veces, tras `retry_after_s` (entre 1 y 5 s); si aun así no termina, queda en «Enviando…» y a los 30 s dice que revise antes de volver a enviar. Los `errors` sin código se muestran en rojo. No cubre dos casos: cerrar el formulario y abrirlo de nuevo (otro `command_id`), y una firma con selfie, que toma foto y ubicación nuevas en cada intento.
- La app responde como a un comando, con `errors` por campo o con `nothing_to_report: true`.
- Firma (foto + ubicación): la ubicación debe tener menos de 2 min. La foto llega estampada
  (`photoStamp.ts`, `spaceStampLogo.ts`).
- Un cliente sin `forms: 2` o `forms: 3` recibe «Actualiza Obrix para llenar este formulario».
- Subida al Drive de un servicio: la respuesta trae `upload` (validado por `driveUploadOf`). El archivo
  va del teléfono a Portal y la dirección no se guarda ni se loguea.

**Ítems v2: todo apagado** (`botItems.ts`, `shared/src/appItems.ts`).
- Cada comando y acción: `{ global, channels, direct, who }`.
- `GET/PUT /api/workspaces/:id/apps/:appId/items` (cambiar, solo admins). Avisa `workspace.apps.changed`.
- Una instalación nueva nace con `itemsV2: true` y todo apagado.
- «Despachos» (`cola_de_despachos`) nace apagado siempre, también en una instalación sin `itemsV2`, y encendido es solo
  para admins hasta elegir personas (`ALWAYS_BORN_OFF`, agentes 16/12). Nunca para un invitado, del espacio ni de un canal
  compartido. Como toda app, un admin lo ve en el 1:1 con la app.
- Invocar algo apagado: `404 not_enabled_here`. Sin permiso: `403 not_allowed_here`.
- `scripts/migrate-items-all-off.ts --apply` apaga las instalaciones de antes.

**Horarios** (`botSchedules.ts`, `botScheduleDelivery.ts`, `botScheduleRoutes.ts`, `scheduleModels.ts`).
- `GET/POST /api/workspaces/:id/apps/:appId/schedules`, `PATCH/DELETE .../:scheduleId`.
- Solo comandos `schedulable`. Hasta 30 por app. El canal debe tener al creador y a la app.
- Corre en el tick de `server/src/reminderCron.ts`. Un update condicional sobre `nextRunAt` evita dobles.
- Corre COMO el creador, con `trigger: 'schedule'`. `in_channel` se publica una vez por turno.
- Más de 30 min tarde no corre y se avisa. `lastRun` alimenta «No corrió el 27/10: …».
- Cada corrida deja una línea en el log (05/11).

**Temas de aviso** (`botTopics.ts`).
- `GET/PUT /api/workspaces/:id/apps/:appId/topics` y `POST .../topics/test` («Probar envío»).
- `default: null` nace «Sin canal». `offer: 'chosen'` existe solo si la app lo ofrece.

**Tu cuenta en la app** (`botLink.ts`): `GET/DELETE /api/workspaces/:id/apps/:appId/link`.
Pregunta a la app por `link.status` y `link.revoke`. Lilachat no guarda nada.

- **Fila con `lane` (23/12):** en una tarjeta, `command` gana; si no hay, una fila con `lane` abre el hilo de la tarjeta en ese carril (APK `BotBlocksView`/`BotCardDetail`, web igual; el detalle se cierra primero) y su `url` se ignora. Ver `chat-hilos.md`.

### Shared

- `botCommands.ts`: lista «/», parseo, resultados.
- `appItems.ts`: `itemIsOn`, `mayUseItem`, `sameItemSetting` y los valores de antes.
- `appSchedules.ts`: `scheduleLine`, `lastRunProblem`, `validateScheduleInput`, `repeatOfDays`.
- `appForms.ts` (607 líneas) más `appFormRows`, `appFormSplit`, `appFormOptions`, `appFormLive`,
  `appFormSections`, `appFormSteps`, `appFormSubmits`, `appFormKnown`, `appFormLists`, `appFormPicks`.
- Datos de ejemplo: un formulario con `example` (lo manda Portal en las secciones del CTL-IMP)
  muestra «Completar datos de ejemplo» (`datos-de-ejemplo`) en web y APK. `exampleValues` llena
  solo los campos vacíos: número, texto o una opción que exista. Lo medido no se toca.
- `ephemeralStack.ts`: cuál respuesta «Solo tú lo ves» está abierta y cuáles plegadas (c-01).
- `photoSizing.ts`: la regla única de compresión de fotos (la de Portal).

### Web/PWA (`web/src/chat/commands/`, `web/src/spaces/apps/`)

- Compositor «/» y panel: `useChatCommands.ts`, `CommandPanel.tsx`, `commandsApi.ts`.
- Respuestas: `EphemeralAnswers.tsx`, `useAppAnswers.ts`, `useAnsweredSince.ts`.
- ⚡ del chat: `ChatQuickActions.tsx`, dentro de la barra de escribir, al lado de la cámara: gris y sin
  **En el chat propio con la app (el 1:1 con Portal, 18/12)** el ⚡ ya no trae las filas del asistente («Hablar con Obrix», `/obrix`, `/lila`): las reemplaza el botón «Hablar con Obrix» (`TalkWithObrixButton.tsx`, testID `hablar-con-obrix`) sobre la barra, que abre el mismo panel de voz (`talkButtonShows`, `withoutAssistantRows` en `talkWithLila.ts`). En otros chats con el asistente la fila sigue.
  relleno como ella (José 16/12, opción B de `out_o9/v7`; antes ámbar). Sale solo si el chat tiene
  acciones y se esconde al escribir, igual que en el APK. «+» del canal: `AppActionList.tsx`. ⚡ del espacio:
  `web/src/spaces/apps/SpaceQuickActions.tsx`.
- Formulario: `AppFormDialog.tsx` con `AppFormFields.tsx`, `ListField.tsx`, `PhotoListField.tsx`,
  `RichChoiceFields.tsx` (incluye las tarjetas con dibujo), `SearchableChoice.tsx`, `SignerPicker.tsx`,
  `LiveSigningField.tsx`, `PlaceButton.tsx`, `FormSummary.tsx`, `FoldedSection.tsx`, `WorkPlaceFields.tsx`.
- Estado vivo: `useAppFormState.ts`, `useFormLive.ts`, `useLiveSigning.ts`, `useFieldAutofill.ts`.
- Fila o botón con comando: `web/src/chat/botBlocks/cardCommand.ts`.
- Detalle de la app: `AppCommandsPanel.tsx`, `AppItemEditor.tsx`, `AppItemsSection.tsx`,
  `AppSchedulesSection.tsx`, `ScheduleSheet.tsx`, `NoticeTopicsSection.tsx`, `AppAccountSection.tsx`.

### APK (`app/src/chat/commands/`, `app/src/spaces/apps/`)

- Al abrir un chat, las acciones de las apps (`loadActions`) se piden 300 ms después, cuando el chat terminó de entrar (`chat/chatOpening.ts`, 14/12): no compiten con la página de mensajes.
- Mismos papeles: `useChatCommands.ts`, `CommandPanel.tsx`, `EphemeralAnswers.tsx`, `ChatQuickActions.tsx`,
  `QuickActionsSheet.tsx`, `AppActionRows.tsx`, `app/src/spaces/apps/SpaceQuickActions.tsx`.
- Formulario como hoja: `AppFormSheet.tsx`, con `DateField.tsx`, `ListField.tsx`, `PhotoListField.tsx`,
  `RichChoiceFields.tsx`, `SearchableChoice.tsx`, `SignerPicker.tsx`, `SigningClock.tsx`, `galleryPick.ts`. La selfie es el `SelfieRing` de la cámara única (17/12).
  Un campo de varias fotos deja la cámara abierta hasta su tope; enviar espera a que suban. Un tanque de la lista lleva `x-color`.
- Detalle de la app: `AppCommandsPanel.tsx`, `AppItemEditor.tsx`, `AppItemsSection.tsx`,
  `AppSchedulesSection.tsx`, `ScheduleSheet.tsx`, `AppSettingsSections.tsx`.

- `tarjetas/TarjetaDelMensaje.tsx` dibuja también el movimiento de una deuda personal (`ref.tipo: 'deuda'`, 10/12): `web/src/chat/debts/DebtMovementCard.tsx`, ver `chat-notas.md`.
- `web/src/chat/tarjetas/` también guarda tarjetas de la info del chat que no son de un bot:
  `ChecklistsCard.tsx` y `RemindersCard.tsx` (27/11). Están documentadas en `chat-agenda-encuestas-checklists.md`.

### Texto y números que se escriben (17/12)

- **APK:** los campos de texto y número de un formulario (`TypedField`, las bandejas, las filas de una lista) escriben con
  `steps/OwnedTextInput.tsx`, como los pasos. Con `value`, corregir en medio de un texto ponía las letras al revés.
  `inset` deja el relleno de la caja. Lo fija `steps/editedInPlace.test.ts`.
- **Web:** un número se escribe en `web/src/ui/NumberInput.tsx`: texto con teclado decimal, coma o punto. `type="number"`
  perdía la coma («250,5» → 2505). El formulario manda lo escrito y `validateFormValues` lo lee.

### Formularios por pasos (16/12, prototipo v13 aprobado por José)

Cuatro formularios se llenan con una pregunta por pantalla: asistencia, ingreso de material, registrar un pago y medir
tanque. José: «los operarios son gente vieja y que no sabe mucho de tecnología». Los demás (informes, gasto, horómetro,
consumo, cubicaje) siguen en su hoja.

- **Cuáles:** lista corta por `form.id` en `shared/src/stepFormPresets.ts`. Ahí van solo palabras (pregunta, rótulo,
  botón); los campos, las opciones y la validación salen del esquema. `stepFormOf` devuelve `null` si el formulario pide
  algo que no cabe en una pantalla (una lista de filas): entonces sale la hoja de siempre.
- **Motor:** `stepForms.ts` (orden, volver, qué se vuelve a pedir), `stepAnswers.ts` (textos, revisión, marcas del día),
  `optionDates.ts` (fechas) y `photoReadings.ts`. Un campo obligatorio que la lista no conoce se pregunta antes de la revisión.
- **Sesión:** `stepSession.ts` guarda valores, fotos, lectura y errores fuera de la pantalla. Al girar, el chat pasa del
  stack al panel y se monta de nuevo: `useHeldAnswers` recupera el formulario y `stepView.ts` (shared) su sesión.
- **Cambiar una respuesta** conserva las demás. Otra empresa borra solo el material; el transportista y la cantera se
  quedan si la nueva lista los ofrece. Mientras llega la lista nueva, la anterior no se muestra.
- **Listas que llegan después** (`x-refresh`): el paso espera y, si fallan, ofrece «Intentar de nuevo».
- **Cierre:** la respuesta de la app se ve en la misma página («Asistencia firmada»), con «Firma otra persona» o
  «Registrar otro» (`EphemeralAnswer.finished` y `row`). Una respuesta con tarjeta u otro formulario sale como antes.
- **Pantallas:** `commands/steps/*` en el APK y en la web, con los mismos nombres. `AppForm.tsx` elige entre estas y la hoja de siempre.
- **«El último que usaste»** se guarda en el aparato (`lilachat:form-recents`): transportista, cantera y placas.

**Leer una foto** (`server/src/bots/botPhotoRead.ts`): `POST …/commands/:commandId/read { fileId }` manda a agentes
`photo.read.requested { kind: 'voucher' | 'tape' | 'expense', file, user: { id } }`, espera 8 s (13 s el comprobante de un gasto) y devuelve una propuesta limpia o
`null`. Solo la foto de ese formulario, solo si el formulario la lee, hasta 10 por minuto. `askPhotoRead` es la función
base, sin comando: la usa cualquier otra pantalla (`thermometer`).
- **Comprobante de un gasto (18/12):** `registrar_gasto` lee su foto si el formulario trae un campo de fotos (`EXPENSE_FORM` en `botPhotoRead.ts`) pidiendo a la vez `expense` (factura, boleta, ticket: `{ amount, currency, date, payee, document, description, reason }`, total con IGV y día de emisión; `expenseReadingOf`) y `voucher` (transferencia, Yape) y juntando las dos (`mergeReadings`, gana `expense`). El `voucher` solo dice «no es un pago» ante una factura, por eso solo no sirve para gastos; un formulario de fotos que no es de voucher ni de wincha sigue dando 409. Lo usa el chat de Obrix de la cobranza (`obra-canal-cliente-y-tutoriales.md`).
- Es siempre una propuesta con la foto a la vista. Lo que la persona escribe no se pisa con una lectura que llega tarde.
- «Leyendo…» sale solo si tarda más de 1,2 s. Apagada (`unavailable`), contesta enseguida y se pasa a escribir a mano,
  sin error. En el tanque, el número queda enfocado.
- Un voucher en dólares no llena el monto en soles: queda vacío y se dice.
- Cada dato del voucher se propone por separado. Lo que no vino queda vacío y marcado «no se leyó». Con todo en `null` no
  hay lectura y se escribe a mano. El arnés las prueba con `GET :hook/voucher-reply?as=whole|partial|dollars|nothing`.

**Estado del día** (`shared/src/dayStatus.ts`): con `x-status`, cada nombre dice cómo va («Entró a las 7:02») y la marca
que toca sale elegida; es la única abierta, porque Inframaq rechaza las demás. Si la app rechaza la marca, se abren las
cuatro. Sin `x-status` (canales, grupos, invitados) hay solo nombres.

**Claves nuevas que Obrix entiende** (todas opcionales; sin ellas no se muestra la opción):

| Clave | Dónde | Para qué |
| --- | --- | --- |
| `x-start`, `x-end` | opción de `oneOf` | Fechas de un servicio o proyecto. `null` = «Sin fechas». Ordena del más reciente al más antiguo. Vale en los pasos y en el selector de los demás formularios (`SearchableChoice.tsx`), también en la opción elegida; una lista con fechas nunca va como botones |
| `x-level` | opción de `oneOf` | Cuán lleno está un tanque, de 0 a 1 |
| `x-status` | campo de la persona | `{ <id>: { marcas, siguiente, firmaRefrigerio, turnosCerradosHoy, turnoAbierto } }` |
| `x-accept: ["image","pdf"]` | campo de foto | El voucher también en PDF. El server comprueba que sea un PDF. Uno de más de 10 MB se rechaza al elegirlo, sin subirlo (`pdfProblem`); el voucher anterior se queda. Si el teléfono no dice el tamaño, lo dice el server con el mismo texto (413, `formFileUpload.ts`) |

El dictado del prototipo no está: la app no tiene reconocimiento de voz propio y se usa el micrófono del teclado.

Tests: `shared/src/step*.test.ts`, `optionDates`, `photoReadings`, `heldForms`; `server/src/bots/botPhotoRead.test.ts`;
`web/src/chat/commands/steps/StepFormDialog.test.tsx`. E2E local: `E2E_FORMS=today|next npx tsx scripts/e2e-dali.ts`.

### El ⚡ en un toque, el panel «/» y «Solo tú lo ves» (José 16/12, lote 7; prototipo `out_o9/v12`, `rayo` y `comandos`)

- **Un toque.** Una acción cuya respuesta es solo una página de la app (`x-link` de agentes: «Cubicar») la abre sola y
  cierra la hoja. Regla pura: `shared/src/pageAnswer.ts` (`pageOnlyOf`, `pageToOpen`): tarjeta con enlace https y nada
  más que leer o tocar, pedida desde el ⚡ (`fileTap.page`), hasta 15 s después del toque y sin haber cambiado de lugar.
  Un PDF va al visor (`tappedFile.ts`); un enlace de cliente o de servicio trae su vigencia y queda como tarjeta.
  Si el navegador no deja abrir la pestaña (se pide después de la respuesta), queda la tarjeta con su enlace.
- **`kind: 'link'` y `open`** (acordado con agentes, 16/12; `BOTS-API.spec.md` §c): una acción declarada así llega como
  `link: true` y la web toma su pestaña en el mismo toque (`openPage.ts`, `preparePage`); se cierra si llega otra cosa,
  si falla o a los 15 s. Con `open: { url, expires_at }` en la respuesta se abre esa dirección mientras no venza, sin
  deducirlo de la tarjeta. Sin estos campos sigue la regla anterior.
- **La hoja del ⚡** (espacio y chat): título «Acciones rápidas», las cuatro más usadas en este dispositivo en grande y el
  resto con los comandos en filas (`quickActionLayout.ts`; cuenta en `lilachat:action-uses`, no sale del dispositivo).
  Cada una con su dibujo (`actionIconOf`); la app solo se nombra si dos ofrecen lo mismo.
- **Panel «/»**: una tarjeta flotante sin letras de código ni mayúsculas. Con el comando ya elegido,
  `CommandPromptCard.tsx` dice para qué es; con `/lila`, ofrece preguntas de un toque (`commandPrompt.ts`).
- **Respuesta**: una tarjeta por respuesta con quién contesta («Lila» firma las suyas) y «Solo tú lo ves». Con varias,
  la última abierta y las demás plegadas, con «Cerrar todas».
- **APK**: `useOverBarRoom.ts` mide el sitio entre la cabecera y la barra. Girado y con el teclado abierto no cabe: el
  panel y las respuestas se ocultan hasta cerrarlo, para no tapar el campo.
- Prueba: `E2E_QUICK_ACTIONS=1 npx tsx scripts/e2e-dali.ts` (`scripts/e2eQuickActions.ts`) y
  `app/.maestro/quick-actions.yaml`. Sin probar: un teléfono real y Safari en iPhone (puede negar la pestaña).

## 3. Diferencias APK vs web

- El formulario es una hoja de abajo en el APK y un diálogo en la web. En la computadora, un
  formulario con lista o selector largo abre el diálogo ancho (`isWideForm`).
- Fechas: `DateField.tsx` usa el selector nativo en el APK. La web usa su propio campo.
- La galería en un campo de fotos usa `galleryPick.ts` en el APK.
- En el APK una respuesta «Solo tú ves esto» de un hilo queda detrás del hilo. En la web sale en la barra.
- Una página del ⚡ abre el navegador del teléfono en el APK y otra pestaña en la web.
- El APK tiene `QuickActionsSheet.tsx` para el ⚡ del chat. La web lo resuelve en `ChatQuickActions.tsx`.
- Las reglas (qué se dibuja, cómo se valida, qué se envía) son las mismas: viven en `shared/`.

## 4. Historia reciente

- **18/12 (espera con texto y segundos, José 17/12 vía Lumi: «Sí, las tres primeras»):** una respuesta abierta que espera ya no son tres puntos mudos: dice quién trabaja y los segundos reales, «Lila está trabajando… 12 s», con los puntos que giran de «escribiendo» (`shared/waitLine.ts`, APK `commands/WaitLine.tsx`, web `commands/WaitLine.tsx`). Dice lo que hace solo cuando es eso: `/clima` dice «Consultando el clima…». A los 20 s agrega «Demora un poco más de lo usual»; a los 45 s se rinde como antes (`giveUpPending`). Los segundos cuentan desde el toque (`EphemeralAnswer.since`, que pasa del marcador a la respuesta pendiente en `replaceAnswer`). Plegada dice lo mismo, sin segundos.
- **18/12 (tarjetas que cambian en vivo, José 17/12: «sí, haz las tres después de la obra»):** la barra «m³ despachados» (bloque `progress`) y el líquido de un tanque (bloque `tank`, por nombre) van del valor anterior al nuevo en 600 ms (`LIVE_FILL_MS`), una vez, también si baja. Solo en vivo: el valor anterior lo guarda la celda por tarjeta (`chat:seq:bloque`, `shared/liveMotion.ts` `liveStep`); al abrir, en el historial, al hacer scroll o en una celda reciclada para otra tarjeta, se ve como está. No se mueven «Solo tú lo ves» (`/tanques`), las respuestas de un hilo (`still`) ni el detalle. El número escrito es el real desde el primer cuadro. APK `botBlocks/LiveFill.tsx` (Reanimated, SVG), web `botBlocks/LiveFill.tsx` (Web Animations). Con movimiento reducido, directo.
- **18/12 (tarjetas que aparecen, José: «dónde están las animaciones en las tarjetas»):** la primera vez que una tarjeta aparece (en «Solo tú lo ves» de `/tanques`, publicada en el canal, o al hacer scroll hasta ella), el líquido de cada tanque sube desde vacío y la barra «m³ despachados» crece desde cero, 600 ms con la curva que llega, uno tras otro cada 60 ms (`LIVE_STAGGER_MS`); el estado («Saludable», «Bajo el mínimo») aparece con un fundido al terminar el llenado. Nunca otra vez para esa tarjeta: ni al volver con el scroll ni en otro render (`shared/liveMotion.ts` `createLiveEntries`, memoria única de la app por `chat:seq` o `chat:answer:<commandId>`). Tope de 8 llenados a la vez (`LIVE_ENTRY_CAP`), para el teléfono de gama baja. APK: Reanimated en el hilo de UI (`withDelay`); web: Web Animations, y la que la lista dibuja fuera de la vista espera a verse (`IntersectionObserver`). El detalle de un tanque y el movimiento reducido la muestran como está. `botBlocks/{liveCard.ts,LiveFill.tsx,BlockTank.tsx}`. E2E: arnés `/motion/card?…&new=1` y `/tanques` con seis tanques (`scripts/e2eQuickActions.ts`), en el emulador y en Chrome.
- **18/12 (franja sin señal):** la cuenta de «N registros por enviar» sube a su lugar cada vez que baja; con todo enviado, un check que crece; con uno rechazado, nunca check (`bandMark`). APK `commands/offline/BandLine.tsx` (también en la franja de fotos de un servicio, `FieldQueueStrip`, que muestra «Todo enviado» 3 s), web `KeptForms.tsx`.

- **17/12** · Web en el teléfono: «Atrás» en un formulario por pasos vuelve al paso anterior (`StepPage`, `depth`); en el primero, sale o pregunta. Regla completa en `plataforma-ajustes-tema-disposicion.md` › «Atrás en la web del teléfono».
  - Con algo escrito o tomado sin guardar, salir (Atrás, Escape, la × o tocar fuera) pregunta «¿Descartar lo que escribiste?» (`AppFormDialog`, `touched`); lo que llenó el GPS o una foto no cuenta.

- **23/10** Comandos «/» por app con respuesta en el cuerpo o después. «Enviar al canal».
  Formularios, ⚡ del espacio, avisos por tema y habilitar por lugar. `x-visible-if`.
- **23/10** Firma con cámara en vivo y ubicación del momento. «Conecta tu cuenta» dentro de Lilachat.
- **24/10** Listas largas con buscador, PIN oculto, varias fotos, cámara trasera, fechas con selector.
- **25/10** La respuesta tardía de un formulario viaja en la misma llamada (fin de «No se pudo confirmar»).
- **28/10** Comandos y horarios: todo apagado, «Quién puede usarlo», reportes a una hora.
  Listas de ítems, dos campos por fila, `x-avatar`, «Solo tú ves esto» como chips.
- **30/10** Formularios vivos: varias opciones, miniaturas, filas fijas, refresco y resumen.
- **01/11** Botón «/» en canales y en el chat con la app.
- **04/11** El manifiesto sugiere `audience` para cada acción.
- **05/11** Un botón corre una línea. Las filas funcionan en un hilo. `nothing_to_report`.
- **06/11** Casilla `boolean`. Lo que el lugar ya sabe no se pregunta. Subir al Drive del servicio.
- **09/11** El resumen ya no tapa el formulario. Fotos del formulario en grande.
- **12/11** Lista con casillas, refresco al toque en una elección, la cámara del informe ofrece galería.
- **13/11** Reparto inteligente de montos (gst-02 v2), «Revisar gasto» con secciones plegadas,
  `x-cards` (pla-02), dónde y cuándo se tomó cada foto.
- **15/11** La fila de una respuesta que solo vi yo corre como fila de la app.
- **17/11** Campo de correo (`x-keyboard: email`), mensaje sugerido con párrafos, y el refresco deja
  pasar los `default` nuevos donde la persona no tocó.
- **19/11** Muestras numeradas (`x-sample`, `shared/src/formSamples.ts`): una completa basta y una
  empezada se valida entera; hoy solo las bandejas del CTL-IMP (ver `obra-informes.md`). La hoja y
  el diálogo del formulario reciben una línea sobre los campos (`status`): ahí va «Obteniendo
  ubicación…» de la foto de un informe.
- **19/11** Formulario compacto (`AppForm.compact`, diseños imp-*): botón de 52 px, campos de
  44 px, `x-chips` (un texto elegido con chips) y las muestras numeradas como filas con su
  estado (`CompactFields.tsx` web y APK, `shared/src/sampleRows.ts`). Hoy solo el CTL-IMP
  (ver `obra-informes.md`); los demás formularios no cambian.
- **20/11** `runAnswerLine` cierra el panel que lo originó al responder bien (José: «ya se envió la
  tarjeta, ¿por qué sigue abierto?»): tocar una fila de una respuesta «Solo tú ves esto» crea una
  respuesta nueva aparte (como siempre) Y ahora además descarta la original (`appAnswers.dismiss`),
  porque su trabajo ya terminó. Antes quedaban las dos, confundiendo a quien ya vio la tarjeta
  publicada. Sin cambios si la llamada falla: la original sigue para reintentar.
- **20/11** Un canal compartido con otro espacio (José 11/11, `plataforma-espacios-y-canales.md`)
  nunca había tocado los comandos: `commandGroupsOf` e `invokeApp` solo comprobaban
  `WorkspaceMemberModel` del espacio DUEÑO del canal, así que un invitado activo solo en el otro
  espacio nunca podía usar un comando aunque el admin lo dejara «todos» en ese canal (Nikole,
  invitada a Inframaq desde Globofast, #administracion). `activeMemberOf` (`botCommands.ts`) ahora
  comprueba la membresía activa en cualquiera de los espacios con acceso al canal
  (`spaceIdsWithAccess`, el mismo mecanismo de `miembrosDelChat.ts`), no solo en el dueño. Sin
  cambio para un canal no compartido ni para el ⚡ del espacio. Test: `botCommands.test.ts`
  («a channel shared with another space»).
- **27/11** Una fila con `url` se abre al tocarla (José: abrir cada video o canal desde la tarjeta). Con `command`
  gana `command`. Tests: `botBlocks.test.ts` («a row with a link») y `BotBlocks.test.tsx`.

- **15/12** (One UI, lote 2, web): las tarjetas de encuesta, evento, recordatorio y checklist (`web/src/chat/tarjetas/*`) usan el marco de `botCard()`: superficie de radio 20, 286 de ancho, kicker de 11 extrabold, título de 16 y pie sin separador. Las respuestas del evento (Voy / Tal vez / No voy) son píldoras `.fc`. La lógica no cambia. El detalle está en `bots-api-y-tarjetas.md`.
- **16/12** (prototipo v9, web): encuesta, evento, recordatorio y checklist dejan el marco de `botCard()` y pasan a su base común, `web/src/chat/tarjetas/ChatCard.tsx`: radio 22, 290 de ancho, ícono violeta con su rótulo y la hora al pie. Detalle en `chat-agenda-encuestas-checklists.md`.
- **16/12** La respuesta a un botón o fila de tarjeta que es solo un archivo no pasa por «Solo tú ves esto»: se abre en el visor
  (`commands/useTappedFile.ts` en la app y en la web, regla en `shared/src/tappedFile.ts`). Detalle en `bots-api-y-tarjetas.md`.
- **16/12** (seguridad) **En un canal compartido, el rol que cuenta es el del espacio dueño.** `activeMemberOf` (20/11)
  devolvía el rol de cualquiera de los espacios con acceso, así que un admin del espacio invitado pasaba por admin
  del dueño: veía y ejecutaba ahí los comandos «solo admins», escritos o desde la fila de una tarjeta. Además, quien
  está en los dos espacios recibía el rol del que se leyera primero. Ahora se lee la membresía en el espacio dueño
  (el de la instalación); quien solo está activo en un espacio invitado entra como miembro común y usa lo que está en
  «todos». Nombrar a un invitado en «Personas» no es posible hoy: Ajustes solo acepta miembros del espacio. Revisado
  y sin el problema: la puerta de la visita técnica, los horarios, los formularios ya abiertos y «Enviar al canal».
  Test: `botItemAccess.test.ts` («the role is the one in the space that owns it»).
- **16/12** **El menú de un canal compartido sale igual desde cualquiera de los espacios.** El teléfono y la web piden
  `GET /workspaces/:id/commands?chat=` con el espacio desde el que miran, y `commandGroupsOf` buscaba ahí el canal y
  las apps: al invitado le salía vacío («no hay comandos»). Ahora busca el canal por su id y la membresía
  (`chatSeenFrom`), comprueba que el espacio de la ruta tenga acceso (`spaceIdsWithAccess`) y usa el espacio dueño
  para apps y permisos. Es un cambio solo del servidor: sirve a los APK ya instalados. Sin acceso, vacío.
  - «Visita técnica» no se le ofrece a un invitado: su puerta (`visitDoorOf`) y sus pantallas solo abren en el espacio dueño.
  - Test: `botItemAccess.test.ts` («the menu asked from the guest's own space»).

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| e-20 comandos con barra | Implementado | `CommandPanel.tsx` web y APK |
| e-28 / e-32 marcar asistencia | Implementado | `SignerPicker.tsx`, `SelfieRing.tsx`, `useLiveSigning.ts` |
| e-29 «+» con acciones | Implementado | `AppActionList.tsx` (web, cita e-29), `AppActionRows.tsx` (APK) |
| e-30 ⚡ del espacio | Implementado | `SpaceQuickActions.tsx` web y APK |
| e-31 avisos por tema | Implementado | `NoticeTopicsSection.tsx` web; `AppSettingsSections.tsx` APK |
| e-35 selector con buscador | Implementado | `SearchableChoice.tsx`; `appFormFields.searchable.test.tsx` |
| c-01 efímeras como chips | Implementado | `EphemeralAnswers.tsx`, `shared/src/ephemeralStack.ts` |
| d-01 comandos y acciones | Implementado | `AppCommandsPanel.tsx`, `AppItemEditor.tsx` |
| d-02 programar | Implementado | `ScheduleSheet.tsx` web y APK |
| d-03 horarios | Implementado | `AppSchedulesSection.tsx` web y APK |
| h-01 a h-04 consumo | Implementado | INVENTARIO: «hecho (web + OTA)»; `appFormDialog.consumption.test.tsx` |
| gst-02-completar-v2 | Implementado | `appFormDialog.expense.test.tsx`, `appFormDialog.review.test.tsx` |
| gst-02-completar (v1) | No implementado | Nunca se generó: Stitch cortó por tiempo (INVENTARIO) |
| pla-02 tarjetas con dibujo | Implementado | `RichChoiceFields.tsx`; `appFormDialog.cards.test.tsx` |

## 6. Pendientes y deuda conocida

- **`shared/src/appForms.ts` pasa el tope de 600 líneas (607).** Verificado en código.
  El próximo cambio ahí obliga a partirlo.
- **Migración «todo apagado».** El script existe y no corre solo. Según la memoria de las sesiones,
  José lo corrió en producción el 28/10, con `registrar_asistencia` encendido en Constroad e Inframaq.
  No verificable desde el repo. Un «No tienes permiso para usar /x aquí» es lo esperado.
- **Visita técnica en Constroad.** Según la misma memoria, encendida solo en el ⚡ del espacio y solo
  para admins (16/11). No verificable desde el repo.
- **Clientes viejos.** Un APK sin OTA rechaza el formulario entero si trae `type: boolean`, y una APK
  anterior a la 0.1.168 no abre `x-input: pin`. Según spec. La app debe esperar la OTA en la calle.
- **El detalle de un tanque no corre filas con comando.** Decisión de diseño (spec §c-duodecies-bis).
- **Respuestas del ⚡ del espacio sin filas que corran.** No tienen un chat donde correr. Según spec.
- **APK sin tests unitarios** en `app/src/chat/commands` ni `app/src/spaces/apps`. Verificado.
  La lógica está probada en `shared/` y en la web.
- **Qué responde cada comando** (texto, montos, permisos de la persona en Portal) es de la app.
  Depende de agentes.
- **Contrato de agentes de comandos y horarios** vive en el otro repo
  (`specs/COMANDOS-Y-HORARIOS.spec.md` de agentes). Depende de agentes.

## 7. Pruebas

- Server: `botCommands.test.ts` (17), `botForms.test.ts` (36), `botItemAccess.test.ts` (23),
  `botSchedules.test.ts` (9), `botTopics.test.ts` (9), `botLink.test.ts` (4), `formPhotoPlaces.test.ts` (7),
  `photoStamp.test.ts` (12).
- Shared: `botCommands.test.ts` (39), `appItems.test.ts` (26), `appSchedules.test.ts` (13),
  `appForms.test.ts`, `appFormRows.test.ts`, `appFormSplit.test.ts`, `appFormOptions.test.ts`,
  `appFormLive.test.ts`, `appFormSections.test.ts`, `appFormSteps.test.ts`, `appFormSubmits.test.ts`,
  `appFormKnown.test.ts`, `appFormLists.test.ts`, `appFormPicks.test.ts`, `ephemeralStack.test.ts`.
- Web: `commands.test.tsx` (16), `AppFormDialog.test.tsx` (13), `appFormDialog.review.test.tsx` (19),
  `appFormDialog.expense.test.tsx` (12), `appFormDialog.lists.test.tsx` (10),
  `appFormDialog.consumption|cards|email|workPlace.test.tsx`, `appFormFields.dates|place|searchable.test.tsx`,
  `ChatQuickActions.test.tsx` (5), `useChatCommands.test.tsx` (4), `useAppAnswers.test.tsx` (5),
  `FormSummary.test.tsx` (1), `photoListField.test.tsx` (2), `usePlaceName.test.tsx` (5),
  `spaces/apps/appCommands.test.tsx` (6), `AppCommandsPanel.test.tsx` (2), `appSettings.test.tsx` (8).
- Maestro: no hay un flujo propio de comandos ni formularios en `app/.maestro/`. Verificado.
  (`multiseleccion.yaml` es la selección de chats, no de formularios.)
- Fake: `tools/bots-fake/lilachat-bots-fake.mjs` con `POST /__fake/command` y `GET /__fake/command-responses`.

Las cifras entre paréntesis son casos `it(...)` contados el 17/11.

**25/11:** `OpenServiceContext` (`web/src/chat/botBlocks/cardCommand.ts`) acepta un `reportId` opcional: la tarjeta «INFORME» abre ese informe en «Informes» (ver `obra-canal-cliente-y-tutoriales.md`).
- **17/12** · «Despachos» abre desde el ⚡ de un chat aunque la página todavía no tenga sesión (sin señal): `despachos-de-planta.md` › «Sin señal».
- **18/12 · Panel de `/obrix` (prototipo aprobado por José, «Panel de /obrix · prototipo»), APK y web:** una sola tarjeta: arriba la marca, «Obrix», «Pregunta lo que quieras · solo tú lo ves» y una × que borra el comando; abajo las preguntas como filas de 48 px con una flecha. Sin el cuadro de destellos ni las pastillas. Entra subiendo 6 px en 180 ms y nada más se mueve. `/obrix` en una app que solo declara `/lila` muestra el mismo panel y la lista de «/» lo nombra `/obrix` (`commandOf`, `matchCommands`, `commandPromptOf`).
- **18/12 · Movimiento del panel (prototipo HTML aprobado por José):** entra subiendo 8 px en 220 ms (`cubic-bezier(.2,.8,.2,1)`) y al cerrarse baja y se apaga en 180 ms; con «reducir movimiento» aparece y se va sin animar. Al escribir algo después de `/obrix` las preguntas se van y la línea dice «Envía con la flecha · solo tú lo ves» (`promptWhileAsking`).

- **Red de los formularios sin señal (José 18/12).** `online()` de `formDeskStore` usa `hasLink` (`networkReturn.ts`): solo «sin enlace» es sin señal; el «no validado» de Android (`isInternetReachable: false`) ya no apaga los formularios ni Despachos.

- **Comando renombrado, ajuste conservado (19/12):** `/lila` pasó a `/obrix`; lo que el admin guardó bajo `command:lila` (canales, «para todos») lo lee `command:obrix` hasta que tenga el suyo (`RENAMED_COMMANDS` en `shared/src/appItems.ts › itemSettingOf`). Sin esto, un miembro (p. ej. Nikole, de Globofast, en #administracion de Inframaq, canal compartido) recibía 403 «No tienes permiso para usar /obrix aquí» porque `obrix` quedaba apagado para todos menos admins del espacio dueño. Causa vista en la base de producción (lectura): Inframaq tenía `command:lila` con ese canal y `who: everyone`, y ningún `command:obrix`. En producción desde el 22/12 07:11 (deploy `28171add`); la captura de Nikole del 22/12 es anterior. Prueba de punta a punta en `server/src/bots/botCommands.test.ts` («a guest uses /obrix where the admin opened /lila before the rename»): roja sin el arreglo, verde con él.

- **22/12 · calle y clima sin señal.** `readFieldConditions` (APK y web, `commandsApi.ts`) guarda la última respuesta del server: una sola lectura, en `keptConditions.ts` (AsyncStorage en el APK, `localStorage` en la web), y se borra al cerrar sesión. Sin señal responde con ella (`withKeptConditions`): la calle si está a 150 m o menos, el clima si está a 5 km o menos y tiene menos de 3 h.
- **22/12 · respuestas de una cola.** `keepQuiet(commandId)` marca los comandos que la cola de informes manda por su cuenta. `noticeIsFor` no los entrega a ningún chat ni al ⚡: su respuesta tardía es de la cola.

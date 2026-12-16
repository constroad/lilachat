# As-is · Chat: chats de notas y enlaces por categoría (en cualquier chat de a dos o canal desde el 30/11)

## 1. Qué es

Un chat de notas (`kind: 'notas'`) es un chat con uno mismo para guardar información.
Hay dos clases:
- **«Tú»** (`propio: true`): uno por persona.
- **Con nombre**, como «IA links» o «Compras»: los que la persona crea.

José los usa para guardar enlaces de redes. Comparte un reel desde Instagram, elige Lilachat, elige el chat y lo envía.
Desde el 18/11 un chat de notas puede ordenar esos enlaces por categoría. El interruptor es por chat y viene apagado.

Desde el 30/11 (José: «quiero que se pueda para cualquier chat individual o para canales») lo mismo vale en
cualquier chat de a dos y en cualquier canal de un espacio, con el ajuste «Categorías» del detalle del chat
o del canal. No es otra función: son las mismas rutas, el mismo campo `Chat.linkSorting` y la misma vista.
- **Dónde:** chat de notas, chat de a dos y canal. Nunca en un chat secreto (el server no lee sus enlaces) ni en un grupo común.
- **Apagado** por defecto. IA Links sigue encendido: su interruptor guardado es el mismo campo, sin migración.
- **Quién:** en un chat de notas o de a dos, la persona (cualquiera de los dos). En un canal, sus admins encienden, apagan, crean, renombran y unen; todo miembro ve, filtra y mueve un enlace. Es el patrón de «Cumpleaños» y «Diversión»: admin del chat (`members.role`).

**Fecha de corte:** 16/12/2026.

## 2. Qué hace hoy

### Chats de notas (server)

- **Crear:** `POST /api/chats` con `kind: 'notas'` y un nombre (`chatRoutes.ts`).
  - Nace con un solo miembro admin y nunca va cifrado.
  - Con `kind: 'yo'` busca o crea el «Tú».
  - Pruebas: `borradores.test.ts`.
- **Lo que no tienen:**
  - mensajes temporales (`disappearingMessages.ts`);
  - zumbidos ni guiños (`zumbido.ts`);
  - cola de pendientes (la web y el APK no la muestran).
- **Pestañas del detalle:** Medios y Ajustes (`shared/src/chatDetailTabs.ts`).

### Enlaces por categoría (José 18/11)

Diseño en Stitch `nl-01` a `nl-03` (ver §5). Prototipo navegable en https://claude.ai/artifact/T2aDskZmxmFxZ3K4y4tNe1.

**Decisiones de José (18/11):**
1. Lila elige la categoría y la persona la corrige. Lila solo propone una categoría nueva cuando ninguna encaja.
2. ~~La clasificación corre en el server de Lilachat con Claude Haiku 5.5.~~ Cambió el mismo 18/11: el modelo lo pide Lilachat a **agentes**, que elige el proveedor por dentro. Ningún producto guarda claves de modelos (José).
3. Whisper va después y solo para los videos sin texto. Hoy se usa el texto del post, el autor y la miniatura.
4. El interruptor es por chat y viene apagado.

**Server** (`server/src/`)
- **Interruptor:** `Chat.linkSorting` guarda `{ enabled, categories: [{ _id, name, by: 'lila' | 'user' }] }`.
  - La lista de chats (`listaDeChats.ts`) y el detalle (`chatDetail.ts`, desde el 30/11) lo mandan como `linksSorted: true`, solo donde hay categorías.
  - `setLinkSorting`: 404 a quien no es miembro; 409 en un grupo común o un chat secreto; 403 a un miembro de un canal que no es admin.
- **Permisos** (`linkCategories.ts › categoriesChatOf`, 30/11): solo un miembro, solo donde hay categorías. En un canal, crear, renombrar y unir piden admin (403); mover no.
  `GET /links` responde también `canEdit`, para que la web y el APK escondan lo que ese miembro no puede.
- **Al llegar un mensaje con enlace** (`linkSorting.ts › queueLinkSorting`, colgado de `reparto.ts › avisarMensajeNuevo`):
  - Vale para cualquier puerta: socket, compartir, reenviar.
  - Corre en una cola de 2 a la vez, después del reparto, así que el chat no espera.
  - Un reintento del mismo mensaje no se vuelve a leer; una tarjeta `pending` sí.
- **La tarjeta** (`linkReader.ts`) se guarda en `Message.link`: plataforma, formato, autor, texto, miniatura y estado `ready` o `unreadable`. Lo que da cada red a un robot, medido el 18/11:
  - **Instagram:** el reel trae solo «Nombre (@usuario) • Reel». El texto sale del embed público `/{p|reel}/{código}/embed/captioned/`, que va en el cuerpo de la página (`fetchPublicHtml`).
  - **Facebook:** `og:title` = «estadísticas | texto | página» y `og:description` = el texto.
  - **YouTube y TikTok:** oEmbed (título y canal).
  - **Otra web:** sus etiquetas `og:`.
- **El enlace guardado va limpio:** sin `igsh`, `utm_*`, `si`, `fbclid`, `mibextid` ni `_t`/`_r` (`shared/src/linkNotes.ts › cleanLinkUrl`).
- **«Solo pide comentar»:** el post dice «Comenta NICHO…» y casi nada más (`commentBaitOf`).
- **La categoría** (`linkClassifier.ts` → `agentesModel.ts`):
  - Lilachat pide la tarea `link.classify` (o `link.propose` al encender) a agentes con el evento firmado `llm.task.requested` (lo firma cualquier app de agentes instalada en el espacio, 27/11), contestado en el cuerpo (10 s).
  - Lo firma la instalación de Lila de un espacio donde un miembro del chat está activo; el consumo va a esa empresa. Sin ese espacio, «Sin categoría».
  - Agentes elige el modelo (hoy Haiku 5.5, unos US$ 0.0002 por enlace). Lilachat no nombra proveedor ni guarda clave.
  - La respuesta se valida como la de un cliente hostil: solo un nombre de la lista o uno nuevo corto.
  - Topes: 12 categorías por chat y 300 clasificaciones por chat al día.
  - Si agentes contesta `off` (sin modelo) o falla, la tarjeta se guarda igual «Sin categoría».
  - Un enlace ilegible no se clasifica.
- **Al encender** (`linkSorting.ts › setLinkSorting` → `backfill`), hasta los 1000 enlaces más nuevos:
  - Antes de contestar, cada mensaje con un enlace en el texto recibe una tarjeta `pending` «Sin categoría» (`storePendingCards`): texto con enlace, enlace solo (vista previa), reenvío o compartir. La vista los lista al instante y ya se pueden mover.
  - Después se lee cada tarjeta y se guarda al leerla, de la más nueva a la más vieja. Si el chat ya tiene categorías, se ubica en el mismo paso.
  - Si no tiene, Lila las propone (de 5 a 9) con todas las tarjetas, o se usan las que llegan en `seed`. Después se ubica cada enlace.
  - Lo que una persona movió mientras Lila leía se respeta (se relee la tarjeta antes de guardar).
  - Sin instalación de Lila o si el modelo falla, el enlace queda «Sin categoría»; nunca desaparece.
- **Al abrir la vista** (`GET /links` → `resumeLinkSorting`, 30/11): con el interruptor encendido, un enlace sin tarjeta recibe la `pending`, y si queda alguna `pending` se retoma la lectura. La cola vive en memoria: un reinicio la cortaba y el chat quedaba vacío para siempre.
  - Bug del 30/11 (1:1 José–Aracely): la vista solo lista mensajes con `Message.link`, y el relleno no guardaba ninguna hasta haber leído todos los enlaces por la red (minutos), y los perdía en un reinicio.
- **Lo que mueve una persona** queda `categoryBy: 'user'`, y Lila no lo vuelve a tocar.
- **Rutas** (`linkSortingRoutes.ts`, bajo `/api/chats`):
  - `GET /:chatId/links`
  - `PUT /:chatId/link-sorting`
  - `POST /:chatId/link-categories`
  - `PATCH /:chatId/link-categories/:id`
  - `POST /:chatId/link-categories/:id/merge` (`into: null` = «Sin categoría»)
  - `PUT /:chatId/messages/:seq/link-category`
  - `POST /:chatId/messages/:seq/link-refresh`
- **Socket:** `msg.link` `{ chatId, seq, link }` y `chat.links.changed` `{ chatId }`.

**Shared** (`shared/src/chatCategories.ts`, 30/11)
- `categoriesAllowedIn`: chat de notas, de a dos o canal, y nunca secreto.
- `categoriesOn`: el interruptor guardado; apagado si no hay nada.
- `categoryActionAllowed`: `toggle`, `edit` (crear, renombrar, unir) y `assign` (mover). En un canal, solo `assign` es de todos.
- `CATEGORY_ACTION_DENIED`, `CATEGORIES_SETTING_TITLE` y `categoriesSettingHint`: los textos que usan el server, la web y el APK.

**Shared** (`shared/src/linkNotes.ts`)
- `buildCategoryView` arma la vista para la web y el APK:
  - un chip por categoría con su conteo, más «Sin categoría»;
  - secciones de la más nueva a la más vieja;
  - la búsqueda sin tildes ni mayúsculas;
  - el filtro `review`: los que solo piden comentar y los que no se pudieron leer, juntos en «Por revisar» (16/12).
- `platformLabel` arma «INSTAGRAM · REEL» (lo usa el clasificador del server).

**Shared** (`shared/src/linkPage.ts`, 16/12): lo que dicen y deciden la página «Enlaces» y la tarjeta, igual en las dos apps.
- `linkTitleOf` (el texto del post, «Solo pide comentar GUIA, no trae contenido» o «Instagram no deja ver este enlace»), `linkMetaOf` («Instagram · autor») y `linkRowMetaOf`.
- `savedLinksLine` («11 guardados en IA links», «3 guardados con Wilson»), `linkPageChips` y `linkGroupsOf` (en «Todos», las 3 más nuevas de cada categoría y «Ver todos»).
- El aro del ícono: `showsLinksHint`, `linksHintShown`, `linksHintOpened`. Tres veces en total y nunca más después de tocarlo; por persona en ese aparato (`linksHintKey`).
- `wordsBesideLink` (`enlaces.ts`): lo que se escribió junto al enlace, sin la dirección que la tarjeta ya muestra; las menciones se corren con el texto.

### Cómo se ve: chat limpio y página «Enlaces» (José 16/12)

Prototipo aprobado: `.stitch-work/out_o9/v8`, opción B (https://claude.ai/artifact/Mv5G8ksPrfZwSsaUtNyZRX).
José: «me quedo con el chat limpio y página de enlaces». Reemplaza el segmentado «Chat · Por categoría» y la vista
recordada por chat: un chat siempre abre en el chat. Igual en las dos apps:
- **Ícono de marcadores** en la cabecera, antes de llamar, en todo chat con categorías encendidas. Un aro lo señala al abrir un chat con enlaces (reglas arriba); con movimiento reducido no hay aro.
- **Los íconos de la cabecera van juntos**, de 40 de ancho cada uno y 48 de alto al tacto (`headerIcon.ts` en cada app). El nombre toma el resto y se corta con «…».
- **Página «Enlaces»** sobre el chat, que sigue montado debajo: «Atrás» vuelve a donde estaba. Título grande, cuántos hay, buscar, ⋮, chips como los de «Chats» y las secciones en una sola tarjeta con líneas finas.
- **Fila:** portada de 62, el texto del post en 2 líneas, red y autor debajo, y ⋮ gris.
- **En el chat, la tarjeta va sin burbuja:** portada grande, texto del post, red y autor, la categoría con su carpeta (abre «Mover a») y la hora. Si el mensaje trae palabras, van en su burbuja debajo, con la hora ahí.
- **Hojas:** «Mover a» (un toque mueve; «Nueva categoría», «Reintentar», «Copiar enlace») y «Categorías» (nueva, renombrar, unir, dejar de ordenar).

**Web/PWA** (`web/src/chat/links/`, 18/11; rehecha el 16/12)
- **Ícono** (`LinksHeaderButton.tsx`, `linksChat.ts › showsLinkSorting`): notas, de a dos o canal con `linksSorted`. El aro es `.oneui-ring` (`index.css`).
- **Página** (`LinksPage.tsx`, `LinksPageParts.tsx`, `LinkRows.tsx`): `Conversation.tsx` la monta encima de los mensajes. Escape cierra la hoja, la búsqueda o la página, en ese orden.
  - Ancha (≥ 1024 px): columna de categorías, «Más nuevos / Más viejos» y grilla.
  - Esqueleto, vacío («Comparte un reel o pega un enlace en el chat.») y error con «Reintentar».
- **Hojas** (`LinkSheet.tsx` es el marco; `MoveLinkSheet.tsx`, `CategoryMenu.tsx`): abajo en el teléfono, al centro en la computadora.
- **En el chat** (`StoredLinkInBubble.tsx`, `LinkMessage` de `BurbujaDeMensaje.tsx`): también en las filas planas de un canal y en el panel del hilo.
  - Un video soportado se abre en el reproductor del chat (`VideoEmbedOverlay`); lo demás, en otra pestaña (`linkCardParts.tsx › useLinkPlayer`).
- **Datos** (`linkNotesStore.ts`, `linkNotesApi.ts`): una sola lectura de `GET /links` por chat, compartida por el ícono, la página, las tarjetas y la hoja.
  - `msg.link` actualiza la memoria y la base local (`applyLinkCard` en `local/mensajesLocales.ts`).
  - `chat.links.changed` vuelve a leer la vista.
- **Interruptor:** fila «Categorías» en Ajustes del detalle del chat o del canal (`info/LinkSortingRow.tsx`, desde `PanelDeInfo.tsx`). En un canal, a un miembro que no es admin le sale apagada para tocar: «Solo los admins del canal pueden cambiarlo».
- **Miembro de un canal** (`canEdit: false`): la página sin ⋮ y «Mover a» sin «Nueva categoría».

**APK** (`app/src/chat/links/`, 18/11; rehecha el 16/12, sale por OTA: sin cambio nativo)
- **`useNotesLinks.tsx`** es todo lo que monta `ChatScreen`: el ícono (`LinksHeaderButton.tsx`), la página, las hojas y el reproductor. Sigue el `linksSorted` de la lista: lo que se cambia en Ajustes llega a la conversación abierta.
  - Al cerrar una hoja con el teclado arriba, el foco no salta al compositor que queda debajo (E2E 16/12).
- **Página** (`LinksPage.tsx`, `LinksParts.tsx`, `LinkRow.tsx`, `linkView.ts › pageSplitOf`): decide por el ancho que de verdad tiene. Desde 440 dp (teléfono girado, tablet), columna de categorías; con más ancho, grilla de hasta 3 columnas.
  - Mantener presionado un chip abre «Renombrar» y «Unir con…»; mantener presionada una fila abre «Mover a».
- **Hojas** (`MoveLinkSheet.tsx`, `CategoryMenuSheet.tsx`, `SheetRows.tsx`): `Sheet` con `floating` y tono `sheet`.
- **En el chat** (`NoteLinkBubble.tsx`, `LinkCardParts.tsx`): tarjeta de 272 dp. `useLinkOpener.tsx` abre el enlace dentro de la app si se puede.
- **Datos** (`useChatLinks.ts`, `useNotesLinks.tsx`, `linksApi.ts`): una lectura de `GET /links` por chat; `msg.link` y `chat.links.changed` por socket.
- **Interruptor:** tarjeta «Categorías» en Ajustes del detalle del chat o del canal (`CategoriesCard` en `GroupFunCard.tsx`, desde `ChatDetailScreen.tsx`). En un chat de notas sigue también en el menú ⋮ (`chatHeaderMenu.ts`).
- **Miembro de un canal** (`canEdit: false`): la página sin ⋮, mantener presionado un chip no abre nada y «Mover a» no trae «Nueva categoría».

### Deudas personales (José 10/12)

Spec y contrato: `specs/DEUDAS-PERSONALES.spec.md`. Una deuda es un chat de notas con `Chat.debtId`.

- **Shared:** `shared/src/debts.ts` (saldo, próxima cuota, vencida, línea de tiempo, textos y validación; céntimos enteros).
- **Server:** `debtRoutes.ts` (`/api/debts`), `debtService.ts`, `debtModel.ts`, `debtView.ts`, `debtProofs.ts` (comprobantes = archivos que responden a la tarjeta, o elegidos del chat) y `debtReminder.ts` (el recordatorio mensual sigue a los pagos).
- **APK:** `app/src/chat/debts/`. **Web:** `web/src/chat/debts/`.
- **Chip «Deudas»** en la lista personal (APK `BuscadorDeChats.tsx` + `DebtsPanel` de `DebtsScreen.tsx`; web `FiltrosDeLaLista.tsx` + `DebtsPanel.tsx`): deudas con su saldo y un «+» junto a «Debo / Me deben». No cuentan en «Borradores». Se refresca con cada pago (`suscribirTarjeta`) y al crear o borrar una (`debtChatsOf`).
- **Próxima cuota** del resumen: se toca (lápiz) y abre «Cuota y recordatorio» (APK `ReminderSheet.tsx`, web `PlanDialog.tsx`), con «Primera cuota». Sin elegirla, es el mes siguiente al préstamo (`debtFirstDue`).
- **Pantallas (16/12, prototipo `out_o9/v9`)**, con las piezas de `ui/form` en las dos puntas:
  - **Lista** (`DebtsScreen.tsx`, `DebtsPanel.tsx`): total por moneda en una tarjeta, las personas como filas de otra (saldo, «de S/ …», avance, próximo pago o «Venció el…» en rojo) y «Pagadas» plegable. La pantalla del ⋮ (APK) lleva el «+» en la cabecera.
  - **Nueva deuda** (`NewDebtScreen.tsx`, `NewDebtDialog.tsx`): el monto primero y grande; persona y fecha en filas; el plan en filas con su valor a la derecha (`PlanFields.tsx`). «Guardar deuda» espera el monto y la persona; lo demás se dice en su campo (APK: `useGoToField.ts` lleva hasta él).
  - **Pago, «Me prestó más» y corregir** (`MovementSheet.tsx`; web `MovementFields.tsx`, `PaymentDialog.tsx`, `MovementDialogs.tsx`): una hoja centrada; «Comprobante» es una fila que abre cámara, galería y archivo (`ProofField.tsx`, `ProofPicker.tsx`).
  - **Resumen del chat** (`DebtSummaryCard.tsx`): «Registrar pago» y «Me prestó más» a un toque, y «Movimientos» arriba a la derecha. Se pliega con su flecha, con el teclado o en una ventana baja.
  - **Movimientos** (`DebtMovementsScreen.tsx`, `MovementsDialog.tsx`): página aparte, porque el chat conserva sus mensajes. Listas largas del APK: `DebtListPage.tsx`.
  - **Textos** comunes en `shared/src/debts.ts`: `debtPlanLine` («10 cuotas. Termina el 15 de julio de 2027.»), `debtAfterLine`, `debtDueLine`, `debtFormSubtitle`, `debtLongDay`.
- La lista de chats y el detalle mandan `debtId`. Cada movimiento es un mensaje de texto con `ref: {tipo: 'deuda', id}`; su movimiento es el de ese `seq`.

## 3. Diferencias APK vs web

| Qué | APK | Web |
| --- | --- | --- |
| Interruptor | tarjeta «Categorías» en Ajustes del detalle; en notas, también el ⋮ | fila «Categorías» en Ajustes del detalle (la cabecera web no tiene ⋮) |
| Mover un enlace | ⋮ de la fila o mantenerla presionada; la categoría de la tarjeta en el chat | ⋮ de la fila; la categoría de la tarjeta en el chat |
| Pantalla ancha | panel ≥ 440 dp: columna de categorías | ≥ 1024 px: columna, orden y grilla |
| Renombrar / unir | ⋮ de la página o mantener presionado el chip | ⋮ de la página |
| Filas planas («lista») en un canal | el enlace con su vista previa de siempre | la tarjeta guardada |
| Chat con una app | con ícono | sin ícono |

## 4. Historia reciente

- **16/12:** deudas con el diseño One UI (José, prototipo v9), en el APK y la web. El server, los datos y las reglas no cambiaron.
- **16/12:** chat limpio y página «Enlaces» (José, opción B del prototipo v8). Salen el segmentado, la vista recordada, la etiqueta negra «INSTAGRAM · REEL», el «+» flotante y la fecha de cada fila. El server no cambió.
- **19/10:** borradores (chats `notas`) y el «Tú».
- **18/11:** José pidió ver «IA links» por categoría.
  - Análisis previo de la sesión de Meta Ads: 8 categorías, transcripción y clasificación.
  - Diseño `nl-01` a `nl-03` y decisiones con José.
  - Server y shared hechos con tests.
- **30/11:** José pidió categorías en cualquier chat de a dos y en los canales, configurables desde los ajustes.
  - Se generalizó lo de IA Links (mismas rutas, mismo campo, misma vista). Reglas en `shared/src/chatCategories.ts`.
  - En un canal, los admins configuran y los miembros usan.

- **11/12:** deudas: la primera cuota ya no vence días después del préstamo (3 dic → 5 dic) y se puede elegir; el texto de las tarjetas enviadas sigue al nombre y al monto (`refreshCardTexts`).
- **10/12:** renombrar el chat de una deuda renombra a la persona (`renameDebtOfChat`).
- **10/12:** chip «Deudas» a la vista; las deudas salen de «Borradores» y el «+» de los chips dice «+ Lista». José creó una lista creyendo que era la deuda.
- **10/12:** eliminar el chat de una deuda la borra de «Deudas» y apaga su recordatorio; antes quedaba viva y seguía sonando.
- **10/12:** deudas: el monto ya no pierde el primer dígito al escribir rápido, y lo que queda sigue el orden en que se anotó cada movimiento del día.
- **10/12:** deudas personales en un chat de notas: cuánto falta, pagos con comprobante y recordatorio.

## 5. Diseños de Stitch relacionados

| Diseño | Estado | Evidencia |
| --- | --- | --- |
| `nl-01-por-categoria` (móvil y escritorio) | Reemplazado el 16/12 por el prototipo v8 | ver `design/stitch/INVENTARIO.md` |
| `nl-02-tarjeta-en-el-chat` (móvil) | Reemplazado el 16/12 | ídem |
| `nl-03-mover-de-categoria` (móvil) | Reemplazado el 16/12 | ídem |

## 6. Pendientes y deuda conocida

- **Color por categoría:** José lo nombró el 30/11, pero IA Links no tiene color. No se inventó: las categorías siguen sin color.
- **Costo en chats de a dos y canales:** cada enlace se clasifica con la instalación de Lila de un espacio de algún miembro, como en notas. En un chat personal sin espacio con Lila, todo queda «Sin categoría».
- **En un canal, sin E2E:** encender como admin y mover como miembro se prueban solo con tests.

- **Whisper en la mini**, para los videos sin texto: lo decidió José el 18/11 y queda para después.
  - Necesita `yt-dlp` y `whisper.cpp` (modelo base, ~0.4 GB de RAM, uno a la vez).
  - Hoy ninguno de los dos está instalado.
- **Las cuentas con restricción de edad** de Instagram no muestran nada sin sesión. Quedan «No se pudo leer».
- **La cola vive en memoria:** si el server se reinicia a mitad del encendido, lo pendiente queda sin tarjeta. Apagar y encender el interruptor lo vuelve a correr.

## 7. Pruebas

- **Deudas:** `shared/src/debts.test.ts` (59) y `server/src/debtRoutes.test.ts` (24: crear, reintento, dos pagos a la vez, corregir, borrar, comprobantes, recordatorio, ajeno).
- **Shared:** `linkNotes.test.ts` (limpiar, plataforma, «comenta X», vista por categoría) y `chatCategories.test.ts` (dónde, apagado por defecto, IA Links encendido, permisos).
- **Server:**
  - `linkReader.test.ts`: embed de Instagram, título de Facebook, oEmbed e ilegible.
  - `linkClassifier.test.ts`: prompt, respuesta hostil, la tarea a agentes sin proveedor, `off` y error.
  - `agentesModel.test.ts`: la instalación de Lila que firma y la respuesta de agentes.
  - `linkSorting.test.ts`: cola, propuesta, tope e ilegible.
  - `linkSortingRoutes.test.ts`: listar, mover, crear, renombrar, unir, reintentar e interruptor.
  - `chatCategoriesRoutes.test.ts` (30/11): chat de a dos, canal (admins configuran, miembros mueven), secreto y grupo común rechazados, quien no es miembro rechazado.
  - `borradores.test.ts`.
- **Página y tarjeta (shared):** `linkPage.test.ts` (títulos, chips, secciones, aro) y `enlaces.test.ts` (palabras junto al enlace).
- **APK:** `links/linkView.test.ts`. Flujo Maestro `app/.maestro/notes-by-category.yaml`.
  - E2E 16/12 en el emulador con `scripts/e2e-dali.ts`, que siembra los chats con enlaces (`scripts/e2eLinks.ts`): abrir, volver al mismo punto, buscar, mover, crear categoría, «Por revisar», video dentro de la app, aro. En claro y oscuro, 411 y 360 dp, girado y tablet.
- **Web:** `links/LinksPage` (teléfono, computadora, menú «Categorías», miembro de canal), `links/LinksHeaderButton` (aro y en qué chats),
  `links/linkNotesStore`, `links/MoveLinkSheet`, `links/StoredLinkInBubble`, `BurbujaDeMensaje.link`, `info/LinkSortingRow` y `applyLinkCard` en `local/mensajesLocales`.
  - E2E 16/12 con los mismos datos, a 360, 390 y 1440 px, en claro y oscuro.

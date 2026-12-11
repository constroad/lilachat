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

**Fecha de corte:** 10/12/2026.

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
  - los filtros de revisión.
- `platformLabel` arma «INSTAGRAM · REEL».

**Web/PWA** (`web/src/chat/links/`, 18/11)
- **Segmentado «Chat · Por categoría»** (`NotesViewSwitch.tsx`, `notesView.ts › showsLinkSorting`): en cualquier chat con `linksSorted` donde hay categorías (notas, de a dos o canal; en un canal, también en las filas planas tipo Slack).
  - En pantalla ancha (≥ 1024 px) va en la cabecera; más angosta, a todo el ancho debajo.
  - La vista elegida se recuerda por chat en `localStorage`.
- **Vista «Por categoría»** (`LinksByCategory.tsx`, `CategoryLayouts.tsx`, `LinksStates.tsx`): reemplaza los mensajes y el compositor.
  - Ancha: columna de categorías con conteos y «Revisión»; buscador, orden y grilla de 2–3 columnas.
  - «Renombrar» y «Unir con…» solo en una categoría real (`CategoryDialogs.tsx`).
  - Angosta: chips en una fila con scroll y secciones con las 3 más nuevas y «Ver las N».
  - El «+» vuelve al chat y enfoca el compositor.
  - Esqueleto, vacío y error con «Reintentar».
- **Tarjetas** (`LinkNoteCards.tsx`, `linkCardParts.tsx`): ⋮ con «Mover de categoría», «Abrir» y «Copiar enlace». En el teléfono, mantener presionado abre «Mover».
  - Un video soportado se abre en el reproductor del chat (`VideoEmbedOverlay`); lo demás, en otra pestaña.
- **Hoja «Mover a»** (`MoveLinkSheet.tsx`): conteos, la actual marcada, «Sin categoría» y «Nueva categoría».
- **En la burbuja** (`StoredLinkInBubble.tsx`, desde `BurbujaDeMensaje.tsx`): la tarjeta guardada en vez de la vista previa genérica.
  - Abajo, la pastilla de categoría con lápiz. «Solo pide comentar» va bajo el autor, antes de la descripción; «No se pudo leer» con «Reintentar», debajo del texto.
  - Un cuerpo que es solo el enlace no se repite como texto.
- **Datos** (`linkNotesStore.ts`, `linkNotesApi.ts`): una sola lectura de `GET /links` por chat, compartida por la vista, las burbujas y la hoja.
  - `msg.link` actualiza la memoria y la base local (`applyLinkCard` en `local/mensajesLocales.ts`).
  - `chat.links.changed` vuelve a leer la vista.
- **Interruptor:** fila «Categorías» en Ajustes del detalle del chat o del canal (`info/LinkSortingRow.tsx`, desde `PanelDeInfo.tsx`). En un canal, a un miembro que no es admin le sale apagada para tocar: «Solo los admins del canal pueden cambiarlo».
- **Miembro de un canal** (`canEdit: false`): sin «Renombrar» ni «Unir con…» en la cabecera de la categoría, ni «Nueva categoría» en «Mover a».

**APK** (`app/src/chat/links/`, 18/11, sale por OTA: sin cambio nativo)
- **Segmentado «Chat · Por categoría»** debajo de la cabecera, en cualquier chat con `linksSorted` (la lista solo lo manda donde hay categorías); la vista elegida se recuerda por chat (`notesViewPref.ts`).
  - `useNotesLinks` sigue el `linksSorted` de la lista: lo que se cambia en Ajustes llega a la conversación abierta.
- **Vista «Por categoría»** (`LinksByCategory.tsx`, `LinksParts.tsx`, `linkView.ts`): buscador, chips con conteo en una fila con scroll y secciones «NOMBRE · N».
  - Apaisada o tablet: columna «CATEGORÍAS» con conteos y «REVISIÓN» al costado de las tarjetas.
  - El «+» flotante vuelve al chat; la lista deja abajo el alto del botón.
  - Mantener presionado un chip abre «Renombrar» y «Unir con…» (`CategoryActionsSheet.tsx`).
- **Tarjetas** (`LinkRowCard.tsx`, `LinkCardParts.tsx`): 107 dp de alto con 16 de padding, como Stitch. Mantener presionado abre «Mover a» (`MoveLinkSheet.tsx`). `useLinkOpener.tsx` abre el enlace.
- **En la burbuja** (`NoteLinkBubble.tsx`): la tarjeta guardada, su pastilla de categoría, «Solo pide comentar» y «No se pudo leer» con «Reintentar».
  - La burbuja de un enlace toma la fila entera (`BubbleColumn`, en vez del 80 %); la tarjeta mide el ancho de la pantalla menos los márgenes, hasta 460 dp en tablet.
  - La pastilla de plataforma nunca se corta: se acorta el título.
- **Hoja «Mover a»:** la fila elegida lleva el riel de acento de 3 dp, como Stitch.
- **Datos** (`useChatLinks.ts`, `useNotesLinks.tsx`, `linksApi.ts`): una lectura de `GET /links` por chat; `msg.link` y `chat.links.changed` por socket.
- **Interruptor:** tarjeta «Categorías» en Ajustes del detalle del chat o del canal (`CategoriesCard` en `GroupFunCard.tsx`, desde `ChatDetailScreen.tsx`). En un chat de notas sigue también en el menú ⋮ (`chatHeaderMenu.ts`).
- **Miembro de un canal** (`canEdit: false`): mantener presionado un chip no abre «Renombrar / Unir», y «Mover a» no trae «Nueva categoría».
- Radios: `rounded-card` (12) en tarjetas, chips, filas y botones; `rounded-thumb` (8) en miniaturas, como Stitch.

### Deudas personales (José 10/12)

Spec y contrato: `specs/DEUDAS-PERSONALES.spec.md`. Una deuda es un chat de notas con `Chat.debtId`.

- **Shared:** `shared/src/debts.ts` (saldo, próxima cuota, vencida, línea de tiempo, textos y validación; céntimos enteros).
- **Server:** `debtRoutes.ts` (`/api/debts`), `debtService.ts`, `debtModel.ts`, `debtView.ts`, `debtProofs.ts` (comprobantes = archivos que responden a la tarjeta, o elegidos del chat) y `debtReminder.ts` (el recordatorio mensual sigue a los pagos).
- **APK:** `app/src/chat/debts/`. **Web:** `web/src/chat/debts/`.
- **Chip «Deudas»** en la lista personal (APK `BuscadorDeChats.tsx` + `DebtsPanel` de `DebtsScreen.tsx`; web `FiltrosDeLaLista.tsx` + `DebtsPanel.tsx`): deudas con su saldo y «Nueva deuda». No cuentan en «Borradores». Se refresca con cada pago (`suscribirTarjeta`) y al crear o borrar una (`debtChatsOf`).
- **Próxima cuota** del resumen: se toca (lápiz) y abre «Cuota y recordatorio» (APK `ReminderSheet.tsx`, web `PlanDialog.tsx`), con «Primera cuota». Sin elegirla, es el mes siguiente al préstamo (`debtFirstDue`).
- La lista de chats y el detalle mandan `debtId`. Cada movimiento es un mensaje de texto con `ref: {tipo: 'deuda', id}`; su movimiento es el de ese `seq`.

## 3. Diferencias APK vs web

| Qué | APK | Web |
| --- | --- | --- |
| Interruptor | tarjeta «Categorías» en Ajustes del detalle; en notas, también el ⋮ | fila «Categorías» en Ajustes del detalle (la cabecera web no tiene ⋮) |
| Mover un enlace | mantener presionado la tarjeta | ⋮ de la tarjeta; en el teléfono también mantener presionado |
| Pantalla ancha | apaisada o tablet: columna de categorías | ≥ 1024 px: columna, orden y grilla de 2–3 columnas |
| Renombrar / unir | mantener presionado el chip | ⋮ de la categoría en la columna |

## 4. Historia reciente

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
| `nl-01-por-categoria` (móvil y escritorio) | En implementación | ver `design/stitch/INVENTARIO.md` |
| `nl-02-tarjeta-en-el-chat` (móvil) | En implementación | ídem |
| `nl-03-mover-de-categoria` (móvil) | En implementación | ídem |

## 6. Pendientes y deuda conocida

- **Color por categoría:** José lo nombró el 30/11, pero IA Links no tiene color. No se inventó: las categorías siguen sin color.
- **Costo en chats de a dos y canales:** cada enlace se clasifica con la instalación de Lila de un espacio de algún miembro, como en notas. En un chat personal sin espacio con Lila, todo queda «Sin categoría».
- **E2E 30/11 sin correr** en web ni en el APK (la tarea no permitía emulador). Probar: encender en un chat de a dos, un canal como admin y como miembro.

- **Whisper en la mini**, para los videos sin texto: lo decidió José el 18/11 y queda para después.
  - Necesita `yt-dlp` y `whisper.cpp` (modelo base, ~0.4 GB de RAM, uno a la vez).
  - Hoy ninguno de los dos está instalado.
- **Las cuentas con restricción de edad** de Instagram no muestran nada sin sesión. Quedan «No se pudo leer».
- **APK apaisado:** el «+» flotante tapa el final de la primera tarjeta con la vista quieta (E2E 18/11). Se lee al desplazar; mejora posible: un FAB más chico o en la columna de categorías.
- **La cola vive en memoria:** si el server se reinicia a mitad del encendido, lo pendiente queda sin tarjeta. Apagar y encender el interruptor lo vuelve a correr.

## 7. Pruebas

- **Deudas:** `shared/src/debts.test.ts` (56) y `server/src/debtRoutes.test.ts` (24: crear, reintento, dos pagos a la vez, corregir, borrar, comprobantes, recordatorio, ajeno).
- **Shared:** `linkNotes.test.ts` (limpiar, plataforma, «comenta X», vista por categoría) y `chatCategories.test.ts` (dónde, apagado por defecto, IA Links encendido, permisos).
- **Server:**
  - `linkReader.test.ts`: embed de Instagram, título de Facebook, oEmbed e ilegible.
  - `linkClassifier.test.ts`: prompt, respuesta hostil, la tarea a agentes sin proveedor, `off` y error.
  - `agentesModel.test.ts`: la instalación de Lila que firma y la respuesta de agentes.
  - `linkSorting.test.ts`: cola, propuesta, tope e ilegible.
  - `linkSortingRoutes.test.ts`: listar, mover, crear, renombrar, unir, reintentar e interruptor.
  - `chatCategoriesRoutes.test.ts` (30/11): chat de a dos, canal (admins configuran, miembros mueven), secreto y grupo común rechazados, quien no es miembro rechazado.
  - `borradores.test.ts`.
- **APK:** `links/linkView.test.ts`. Flujo Maestro `app/.maestro/notes-by-category.yaml`.
  - E2E 18/11 en el emulador: 7 de 7 pasos (interruptor, 4 enlaces con tarjeta, mover, buscar, apaisada).
  - Sin verificar en el APK: «Reintentar» y renombrar / unir desde el chip.
- **Web:** `links/linkNotesStore`, `links/NotesViewSwitch`, `links/LinksByCategory`, `links/MoveLinkSheet`,
  `links/StoredLinkInBubble`, `BurbujaDeMensaje.link`, `info/LinkSortingRow` y `applyLinkCard` en `local/mensajesLocales`.
  - 30/11: el segmentado en un chat de a dos y un canal; un miembro de canal sin «Renombrar», «Unir» ni «Nueva categoría»; la fila «Categorías» bloqueada para él.

# API de bots de Lilachat — contrato para agentes (Lila y Dali)

Versión 1 · 21/10/2026 · base `https://lilachat.constroad.com`

Acordado con la sesión «Agentes Lila y Dali». Agentes queda en el medio. El
Portal nunca llama a Lilachat: sus avisos salen por los «remitentes» de
agentes, y las acciones (pedidos, despachos, gastos) van por Lila → MCP →
Portal, con una tarjeta «¿Confirmas?» que confirma la misma persona.

Lilachat emite solo el token del bot. Agentes emite sus llaves `ag_` y los JWT
por llamada. El Portal no emite ninguna llave. El vínculo espacio ↔ empresa lo
guarda agentes, y se crea al instalar («Add to Slack»).

Todo el JSON va en `snake_case`. Las horas van en ISO 8601 UTC. Los teléfonos
van normalizados (`51` + 9 dígitos).

---

## 0. Alta de la app (una vez)

Un administrador de Lilachat registra la app con un script del servidor. La app
queda con:

| Campo | Ejemplo | Nota |
| --- | --- | --- |
| `client_id` | `lca_8f3k…` | público |
| `client_secret` | `lcx_…` | se muestra UNA vez; José lo carga en Torre para agentes |
| `name` | `Lila` | así aparece en los chats, con la marca «App» |
| `redirect_uris` | `https://agentes.constroad.com/lilachat/callback` | coincidencia EXACTA |
| `webhook_url` | `https://agentes.constroad.com/lilachat/events` | adonde llegan los eventos |

## 0-bis) Apps por manifiesto (0.1.157, como Slack)

José, 23/10: las apps de agentes son agnósticas, sin una llave en Torre por
cada una («como Slack con Bitbucket»). Agentes guarda UNA credencial de
Lilachat (la de Lila) y con ella crea el bot de cada producto. El secreto de
cada bot viaja en la respuesta, de servidor a servidor, y agentes lo guarda
sellado en su base: ninguna persona lo ve ni lo copia.

**Quién puede.** Las apps «desarrolladoras» son una constante del código
(`DEVELOPER_APP_CLIENT_IDS` en `server/src/bots/botApps.ts`; hoy, solo
Lila). Sumar otra es un cambio revisado, no un dato en la base. Auth:
`Authorization: Basic base64(client_id:client_secret)`. Una credencial mala
da 401 `invalid_client`; una app que no es desarrolladora, 403
`not_a_developer`. Diez credenciales malas por minuto desde una IP dan 429.

- `POST /api/bots/apps` con el manifiesto:

  ```json
  { "key": "inframaq", "name": "Inframaq", "avatar_url": "https://…",
    "redirect_uri": "https://agentes.constroad.com/canales/lilachat/vuelta",
    "webhook_url": "https://agentes.constroad.com/v1/channels/lilachat/events",
    "install_url": "https://agentes.constroad.com/canales/lilachat/instalar?app=inframaq",
    "commands": [ { "command": "clima", "description": "…", "usage_hint": "[mañana]" } ] }
  ```

  - Validaciones: `key` con `^[a-z][a-z0-9-]{1,31}$`; `name` hasta 40;
    las URL con https y hasta 500 (http solo a localhost, para desarrollo).
    `avatar_url`, `install_url` y `commands` son opcionales; sin
    `commands` no se tocan.
  - Para el directorio de apps del espacio (0.1.158, §122 de
    ARCHITECTURE): `description` (una línea, hasta 120), `features` («Qué
    hace», hasta 6 frases de hasta 140), `developer` (hasta 60, p. ej.
    «Agentes ConstRoad») y `category` (`operacion` · `personas` ·
    `finanzas` · `laboratorio` · `otra`). Todos opcionales. Lo que se pasa
    de largo se recorta y una categoría desconocida se ignora: nunca
    rechazan el manifiesto.
  - Idempotente por (desarrolladora, `key`): la primera vez, 201 `{
    client_id, client_secret }`; después, 200 `{ client_id }` con los
    campos al día y sin secreto.
  - El nombre y el logo (`avatar_url`) también llegan a los usuarios-bot ya
    instalados en cada espacio (0.1.169; Portal salía con la «P» porque
    conservaba el SVG con que se instaló, que la app no dibuja). Un
    manifiesto sin `avatar_url` no borra el logo que ya tienen. Mandar PNG.
  - Hasta 20 apps por desarrolladora (400 `too_many_apps`).
- `POST /api/bots/apps/{client_id}/secret` → `{ client_secret }`. Rota: el
  viejo deja de servir para el canje de OAuth. Las instalaciones y sus
  tokens siguen vivos.
- `GET /api/bots/apps` → `{ apps: [ { client_id, key, name, avatar_url?,
  redirect_uri, webhook_url, install_url?, commands, installations } ] }`,
  sin secretos.
- `DELETE /api/bots/apps/{client_id}` → 204. Antes avisa `app.uninstalled`
  (`by: null`) a cada instalación, como desinstalar desde Integraciones;
  después revoca todo y borra la app.
- Una app de otra desarrolladora da 404, nunca 403.
- Toda app con `install_url` sale en «Para instalar» de Integraciones de
  cualquier espacio (como en Slack), salvo que agentes la limite (§0-ter). El
  instalador de agentes corta si el espacio no corresponde a una empresa suya.

## 0-ter) En qué espacios se puede instalar cada app (0.1.159)

José, 23/10: desde la consola de agentes quiere decidir, espacio por espacio,
qué apps se pueden instalar. Por ejemplo, en INFRAMAQ, Inframaq y Pulso, y
Portal no. Las dos rutas usan la credencial de desarrolladora de §0-bis.

- `GET /api/bots/spaces?admin=<correo o celular>` → `{ spaces: [{ id, name,
  members, role: "owner" | "admin", installed: ["<key>"…] }] }`.
  - Los espacios donde esa cuenta es dueña o admin. Agentes manda la cuenta
    con la que entró a su consola, nunca otra.
  - El correo cuenta solo si la persona lo verificó en Lilachat. El celular
    acepta cualquier forma (`902049935`, `51902049935`, `+51 902 049 935`).
  - Una cuenta que no existe da `{ spaces: [] }`. Algo que no es correo ni
    celular da 400 `invalid_request`.
  - `installed` lista solo las apps de ESA desarrolladora, por `key`.
- `GET` y `PUT` en `/api/bots/apps/by-key/{key}/availability` (o
  `/api/bots/apps/{client_id}/availability`):
  - `{ "everywhere": true }` (lo que tiene toda app que nunca recibió una
    lista) o `{ "spaces": ["<id>", …] }`, hasta 500. Una lista vacía = en
    ningún espacio.
  - Un id que no existe da 400 `unknown_space`; un cuerpo sin esas formas,
    400 `invalid_request`; la app de otra desarrolladora, 404
    `app_not_found`.
  - Efecto: el directorio del espacio (§122 de ARCHITECTURE) y «Para
    instalar» de Integraciones no muestran la app donde no está disponible,
    salvo que YA esté instalada ahí: sacarla de la lista no la desinstala.
    La página de consentimiento solo ofrece los espacios disponibles, y
    `POST /api/oauth/authorize` en otro espacio responde 403
    `app_not_available`.

## a) Instalación: OAuth 2.0 con código y PKCE

1. Agentes manda al administrador del espacio a:

   ```
   https://lilachat.constroad.com/instalar-app
     ?client_id=lca_…
     &redirect_uri=https://agentes.constroad.com/lilachat/callback
     &state=<aleatorio, ≥16 caracteres>
     &code_challenge=<BASE64URL(SHA256(code_verifier))>
     &code_challenge_method=S256
   ```

2. Lilachat pide ingresar (QR o código por WhatsApp) si hace falta. Muestra la
   app, lo que podrá hacer y un selector con los espacios donde la persona es
   dueña o admin.
3. Si **aprueba**, redirige a `redirect_uri?code=<código>&state=<el mismo>`.
   El código vale 10 minutos y una sola vez. Si **rechaza**, redirige a
   `redirect_uri?error=access_denied&state=…`.
4. Agentes canjea el código **de servidor a servidor**:

   ```http
   POST /api/oauth/token
   Content-Type: application/json

   { "grant_type": "authorization_code", "code": "…", "redirect_uri": "…",
     "client_id": "lca_…", "client_secret": "lcx_…", "code_verifier": "…" }
   ```

   ```json
   200 {
     "access_token": "lcb_…",
     "token_type": "Bearer",
     "installation_id": "6ad9…",
     "space": { "id": "6ad9…", "name": "CONSTROAD" },
     "bot_user_id": "6ad9…",
     "signing_secret": "lcs_…"
   }
   ```

   Errores (RFC 6749): `400 { "error": "invalid_grant" | "invalid_client" |
   "invalid_request" | "unsupported_grant_type", "error_description": "…" }`.

- Una instalación por app y espacio. Reinstalar reemplaza la anterior y su
  token deja de valer.
- El token no vence: se revoca. Lilachat guarda solo su SHA-256.
- **Revocar desde agentes:** `POST /api/oauth/revoke` con `Authorization:
  Bearer lcb_…` → `200 { "ok": true }`. Desde ahí, todo da 401.
- **Desinstalar desde Lilachat** (Ajustes del espacio → Integraciones): llega
  el evento `app.uninstalled` y el token muere.

## b) Salida: el bot escribe

Todas las llamadas van con `Authorization: Bearer lcb_…`. El bot solo ve su
espacio.

### `POST /api/bots/messages`

```json
{
  "channel_id": "6ad9…",            // o bien "user": { "phone": "51987654321" } | { "id": "…" }
  "text": "Pedido 1024 listo para despacho",
  "card": { … },                     // opcional, ver abajo
  "checklist": { … },                // opcional, ver abajo
  "thread_of": 42,                   // opcional: responde en el hilo de ese seq
  "pin": { "hours": 24 },            // opcional: lo deja fijado arriba del chat, ver «Fijar»
  "idempotency_key": "pedido-1024-listo"
}
```

- Destino: **uno** de `channel_id` (un canal del espacio) o `user` (un 1:1 del
  bot con ese miembro del espacio; se crea la primera vez).
- Contenido: al menos uno de `text` (hasta 4000), `card` o `checklist`.
- `idempotency_key` es obligatorio (hasta 120). La misma clave en la misma
  instalación no publica dos veces: devuelve `200` con el mismo mensaje.
- `201 { "message": { "id": "…", "chat_id": "…", "seq": 57 } }`.
- `thread_of` es el `seq` de un mensaje de ESE mismo chat (con `client`, el
  canal del cliente: la tarjeta del pedido). Si no existe, está borrado o ya es
  una respuesta, contesta `400 invalid_thread` y no publica nada (07/11: antes
  era un 500).
  El mensaje de un checklist también vale como raíz, incluido el que publicó el propio bot.
- Errores: `400 invalid_request | invalid_thread`, `401 invalid_token`, `403 not_in_channel`
  (canal privado sin el bot), `404 channel_not_found | user_not_found`,
  `429 rate_limited` con `Retry-After` (60 por minuto por instalación).

**Tarjeta** (diseño `e-21`):

```json
{
  "kicker": "PORTAL · PEDIDOS",
  "title": "¿Confirmas el pedido 1024?",
  "status": { "label": "Por confirmar", "tone": "warn" },   // ok | warn | error | info | neutral
  "fields": [ { "label": "Cliente", "value": "Obra Miraflores" }, { "label": "m³", "value": "12" } ],
  "link": { "label": "Ver en Portal", "url": "https://…" },  // solo https
  "actions": [
    { "id": "confirm", "label": "Confirmar", "style": "primary", "value": "<opaco, hasta 2000>" },
    { "id": "cancel",  "label": "Cancelar",  "style": "danger",  "value": "<opaco>" }
  ]
}
```

Límites: título 120, kicker 60, hasta 12 campos (etiqueta 40, valor 120), hasta
3 acciones (`id` con `[a-z0-9_-]`, hasta 40; etiqueta 24). Lilachat no lee
`value`: se lo devuelve tal cual en `button.click`. Una tarjeta de visita
(`kind` + `refs.visit_id` válido) lleva hasta **5**: las cuatro de lv01 (Marcar
punto, Entrevista, Foto suelta, Terminar) y el croquis. Desde 4 botones la
tarjeta los pone de a dos (Stitch lv01), con el último impar a todo el ancho
(14/11: con el tope de 3, el POST de agentes daba 400 y la tarjeta no salía).
El `PATCH` de un mensaje de visita también lleva 5, y puede traer `kind` +
`refs.visit_id`: Lilachat los guarda y los manda en `msg.edited`, así una
tarjeta nacida sin refs (VIS-0070) gana sus botones en el próximo redibujo.

### `PATCH /api/bots/messages/:id`

`{ "text"?: "…", "card"?: { … }, "pin"?: { "hours": 24 } | null }` reemplaza el texto o la tarjeta de un
mensaje **de este bot**, o lo fija. Sirve para cerrar una tarjeta después del clic: sin
`actions` y con el estado «Confirmado por José». Responde `200 { "message":
{ … } }`.

**Checklist:**

```json
{ "title": "Despacho 1024", "others_can_mark": false,
  "items": [ { "text": "Cargar tolva", "assignee_phone": "51987654321", "due_at": "2026-10-22T13:00:00Z" } ] }
```

El responsable se busca por teléfono entre los miembros activos del espacio. Si
no está: `400 { "error": "assignee_not_member", "phone": "51…" }`. Una tarea
con responsable solo la marca esa persona o el bot (regla de la §86).

### Fijar: `pin` (José 17/12)

El bot deja **su** mensaje en la franja de fijados del chat. No necesita ser admin, solo estar en el canal o grupo.

- `pin: { "hours": n }`, entero o decimal de 1 a 72. Al vencer sale solo. Fuera de rango, `400 invalid_request`.
- `pin: null` desfija. En un `POST` no hace nada.
- Solo en canales y grupos. En un 1:1 o un chat secreto, `400 invalid_request`, y no se publica ni se edita nada.
- **`POST`:** con `checklist` fija su tarjeta; con varios archivos, el último (el mensaje que devuelve la respuesta).
  Un reintento con la misma `idempotency_key` no lo fija otra vez ni renueva las horas.
- **`PATCH`:** vale solo, sin `text`, `card` ni `files`. Entonces el mensaje no cambia, no dice «Editado» y nadie
  recibe `msg.edited`. Repetirlo con horas renueva el plazo desde ese momento. También vale con el `id` del
  mensaje de un checklist del bot.
- No deja la línea «X fijó un mensaje». Cambiar el texto de un mensaje fijado cambia también la franja.
- Un admin puede desfijarlo a mano. Un chat guarda hasta 50 fijados; el siguiente saca al más antiguo.

### `DELETE /api/bots/messages/:id`

El bot baja su propio mensaje como «Eliminar para todos» (Portal 14/11: al borrar una visita, su tarjeta se va).
Sale de los fijados, su hilo se recuenta y cada miembro recibe `msg.deleted`. **Sin lápida** (Agentes 27/11: nueve
«Se eliminó este mensaje» de duplicados borrados en el chat de un prospecto): queda oculto para cada miembro, con la
misma lista y el mismo `msg.hidden` de «Eliminar para mí» (`hideForEveryone`, `hiddenMessages.ts`). `204` si se borró. `404 message_not_found` si no existe, no es de este bot o ya se borró.
`409 not_deleted` si el chat no lo deja (por ejemplo, el bot ya no está en el canal).

También por la clave con que se publicó: `DELETE /api/bots/messages?idempotency_key=<clave>` (agentes 14/11: no
guarda ids; encuentra la tarjeta por su clave, p. ej. `visita:<visitId>`). Solo mensajes de este bot. Las mismas
respuestas; un segundo DELETE da `404` con `error: 'message_not_found'`. Sin la clave, `400`. Tampoco deja lápida.
Lo borrado antes del 27/11 sigue con su lápida.

**Borrar libera la clave (15/11).** Después de un DELETE, por id o por clave, un `POST` con esa misma clave crea
una tarjeta NUEVA (`201`), en el canal que diga su `topic`, y desde ahí la clave encuentra la nueva. Así agentes
mueve una tarjeta de canal sin cambiar su clave (`cotizacion:<id>`), y cada actualización de Portal la sigue
encontrando. La lápida queda con una clave propia. Un borrado anterior al 15/11 no la liberó.

## c) Entrada: eventos firmados hacia agentes

Lilachat hace `POST webhook_url` con:

| Cabecera | Valor |
| --- | --- |
| `X-Lilachat-Event` | `message.created` · `message.edited` · `message.deleted` · `button.click` · `checklist.item.toggled` · `app.uninstalled` · `command.invoked` |
| `X-Lilachat-Delivery` | uuid; **el mismo en los reintentos** (para deduplicar) |
| `X-Lilachat-Installation` | el `installation_id`: con él se busca el `signing_secret` antes de leer el cuerpo |
| `X-Lilachat-Timestamp` | milisegundos |
| `X-Lilachat-Signature` | `v1=<hex de HMAC-SHA256(signing_secret, "<timestamp>.<cuerpo crudo>")>` |

- La firma es **por instalación** (`signing_secret` del canje). Agentes debe
  rechazar firmas que no coinciden y timestamps de más de 5 minutos.
- Hay que responder 2xx en menos de 10 s. Si no, se reintenta a los 10 s, 1
  min, 5 min y 30 min, y después se descarta. Integraciones muestra la última
  falla.

Cuerpo:

```json
{ "event_id": "<= X-Lilachat-Delivery>", "type": "message.created",
  "installation_id": "…", "space_id": "…", "created_at": "…", "data": { … } }
```

- **`message.created`**: los mensajes de un 1:1 con el bot, y los de un canal o
  grupo donde está el bot que lo mencionan (`@Lila`), o todos con
  `channels:history` (§c-novendecies). Nunca los del propio bot. Con un archivo,
  `message.files`.
  `data: { channel: { id, kind: "channel" | "group" | "direct", name? },
  message: { id, seq, text, thread_of?, mentions_bot }, author: { id, name,
  phone } }`
- **`button.click`**: alguien tocó una acción de una tarjeta del bot.
  `data: { message: { id, seq }, channel: { id }, action: { id, value }, user:
  { id, name, phone } }`. Agentes valida que `user.phone` sea quien pidió la
  acción.
- **`checklist.item.toggled`**: en un checklist creado por el bot.
  `data: { checklist: { id, title, message_id }, item: { id, text, done,
  assignee_phone? }, user: { id, name, phone } }`.
- **`app.uninstalled`**: `data: { by: { id, name, phone } }`.
- **`command.invoked`**: alguien usó un comando «/» de la app (§c-bis). Va UNA
  vez, sin reintentos, y se espera la respuesta en el cuerpo.

## c-bis) Comandos «/» (0.1.157, como Slack)

Cerrado con agentes el 23/10/2026. Cada app tiene su lista; sale en los chats
de los espacios donde está instalada, agrupada por app.

**Registro, a nivel de app.** `PUT /api/bots/commands` con el Bearer de
cualquier instalación de la app. Reemplaza la lista entera (idempotente;
`[]` la borra). `GET` la misma ruta para leerla.

```json
{ "commands": [ { "command": "clima", "description": "Clima de hoy en la planta", "usage_hint": "[distrito]" } ] }
```

- Hasta 25 comandos. `command` en minúsculas, sin «/» ni espacios
  (`^[a-z][a-z0-9_-]{1,31}$`). `description` hasta 100. `usage_hint`
  opcional, hasta 60 (se muestra como «Ejemplo de uso»).
- Responde `{ commands: [...] }`; una lista mal formada, 400
  `invalid_request`.
- La respuesta puede ser un formulario (§c-ter).

**Invocación.** Al enviar «/clima lurin», Lilachat manda `command.invoked`
firmado como los demás eventos:

`data: { command_id, command: "clima", text: "lurin", channel: { id, kind,
name? }, user: { id, name, phone } }`

`text` es lo que va después del comando, crudo: los argumentos los parsea
la app.

**Respuesta en el cuerpo (≤ 3 s).** 200 con:

```json
{ "response_type": "ephemeral" | "in_channel", "text": "…", "card": { …el kit de tarjetas… } }
```

- `ephemeral` (lo que se asume si falta o no se reconoce): solo lo ve quien lo
  pidió, con «Solo tú ves esto». **No se guarda**: se va al cerrar el chat. Las
  acciones de una tarjeta efímera no se pueden tocar (no hay mensaje).
- `in_channel`: se publica en el chat como mensaje de la app (en un canal
  público entra sola, como siempre). En un canal privado sin la app o en un
  1:1 entre personas, cae a efímera.
- 200 con cuerpo vacío, o pasar de 3 s: queda «pendiente» y la persona ve
  «<App> está trabajando…».
- 4xx/5xx o un cuerpo que no se puede mostrar: la persona ve «<App> no pudo
  responder». Integraciones registra la falla (un timeout no cuenta como
  falla).

**Respuesta diferida.** `POST /api/bots/commands/{command_id}/respond`, mismo
cuerpo, con el Bearer de la misma instalación:

- Hasta 5 respuestas en los 15 minutos siguientes al comando.
- Después: 410 `command_expired`. La sexta: 409 `too_many_responses`. Un
  comando de otra app: 404 `command_not_found`.
- Responde `{ response_type }`. La efímera llega por socket
  (`command.response`) solo a los equipos de quien lo pidió.

**Del lado de Lilachat.**
- `GET /api/workspaces/:id/commands` → `{ groups: [ { appId, appName,
  commands } ] }`. Lo pide el compositor una vez por espacio, al escribir «/».
- `POST /api/chats/:chatId/commands { app_id, command, text }` → `{ commandId,
  appId, appName, outcome: "ephemeral" | "posted" | "pending" | "failed",
  response?, message? }`. Hasta 20 comandos por minuto por persona.
- Los usos viven en `botcommandruns` (se leen por `_id`; los vencidos se
  borran en cada uso nuevo, sin índice propio).

## c-ter) Formularios, acciones del «+» y el ⚡ (0.1.160)

Cerrado con agentes el 23/10/2026. Diseños e-28 (formulario), e-29 (el «+»
de un canal) y e-30 (el ⚡ del espacio).

**Formulario.** Cualquier respuesta (a un comando, a una acción o a
`/respond`) puede ser `{ "response_type": "form", "form": { "id", "title",
"submit_label"?, "schema" } }`. `schema` es un JSON Schema de objeto: `enum`
(con `x-labels`) es una opción, hasta 4 lado a lado; `x-input: photo` una
foto; `x-input: location` la ubicación `{ lat, lng, precision }`; `x-unit` la
unidad de un número; `maxLength > 200`, `x-input: textarea` o un nombre de
escritura libre (observaciones, comentario) varias líneas, y su `default`
conserva los saltos de línea (17/11: el mensaje sugerido de un correo llegaba
en un solo párrafo); `x-keyboard: email` una o varias direcciones separadas
por comas: una línea con el teclado de correo, sin mayúscula ni corrector,
aunque su `maxLength` pase de 200 (Portal 17/11, «Para» y «CC»). Ningún
validador de JSON Schema lee `x-keyboard`, y un Lilachat viejo lo ignora y
muestra texto. `format: email` se dibuja igual, pero es UNA dirección: un
validador con formatos rechaza una lista. Lilachat no revisa el formato de la
dirección. `format: date | time | date-time` un selector (nunca un campo de
texto): el día, la hora o ambos. Hasta 20 campos.
- La foto sube a Lilachat al elegirla. La app recibe una URL firmada
  `https://lilachat.constroad.com/api/bots/files/<payload>.<firma>`, válida 15
  minutos (después 410).
- **Dónde y cuándo se tomó cada foto** (13/11, José: los informes de campo ubican
  cada foto en su croquis). `form.submitted` trae, aparte de `values`, la lista
  `photos: [{ field, url, taken_at, lat?, lng?, precision_m? }]`, una por foto que
  sigue entre las respuestas. `url` es la misma de `values` (así se cruzan), `field`
  es el campo (`fotos`, `tramos[0].foto`). El punto sale de la lectura de la cámara;
  una foto de la galería solo lleva su fecha (José 07/11). Sin fotos no llega la
  clave, y `values` no cambia: una app que no la lee sigue igual.
- Enviar es la confirmación de la persona. Llega `form.submitted { form_id,
  command_id, values, channel, user }`. La app responde como a un comando, o
  con `{ "errors": { "campo": "…", "_": "…" } }` y el formulario queda abierto
  con esos errores.
- **`nothing_to_report: true` cierra el formulario sin aviso** (05/11/2026, agentes:
  el resultado ya se ve en la tarjeta que lo abrió). Va en la respuesta a
  `form.submitted`, y gana a cualquier otro campo del cuerpo: un `text` al lado solo
  sirve para un server anterior a este cambio. Lilachat no publica nada.
- **Responder «después» también llega en la misma llamada** (25/10/2026,
  agentes: «No se pudo confirmar» de una firma que sí se registró). Si la app
  solo confirma la recepción (200 vacío o `{}`) y contesta por
  `POST /api/bots/commands/{id}/respond`, Lilachat espera esa respuesta hasta 8
  segundos con la llamada de la persona abierta y se la devuelve en ella: un
  `/respond` que llega ANTES de que vuelva el acuse del webhook también cuenta.
  Pasados los 8 segundos la persona ve «Enviando…» y la respuesta le llega por
  el socket, como antes. Nada cambia para la app: sigue respondiendo por
  `/respond` (15 minutos, hasta 5 veces).
- `shareable: false` en cualquier respuesta: nadie la manda al canal (409 si
  se intenta).
- `x-visible-if: { "campo": ["valor", …] }` en una propiedad (0.1.161): el
  campo solo aparece, y solo se valida, cuando ese otro campo vale uno de esos
  valores. Ejemplo: `actividades` con `{ "accion": ["salida"] }`. Lo oculto no
  viaja en `values`.
- Un `enum` sin `x-labels` se muestra con la primera letra en mayúscula
  («Ingreso»); el valor que viaja es el del `enum`.
- **Fechas y horas** (0.1.169; José, 24/10: «la fecha por defecto en la fecha
  actual y un selector, no un input»). Llegan siempre como `AAAA-MM-DD`
  (`date`), `HH:MM` en 24 h con cero adelante (`time`, «07:30», nunca
  «7:30» ni «07:30 a. m.») y `AAAA-MM-DDTHH:MM` con el reloj del teléfono y sin
  zona (`date-time`). Una fecha arranca en **hoy** y un `date-time` en
  **ahora**, aunque el campo sea opcional; una hora arranca vacía (es una
  decisión). Un `default` válido del mismo tipo manda sobre «hoy»; uno que no
  lo es se ignora. Lo que no es una fecha que existe («2026-02-30») o una
  hora de 24 h da «La fecha no es válida» / «La hora no es válida» en el
  campo. Lilachat de antes de la 0.1.169 mandaba `AAAA-MM-DD HH:MM` con un
  espacio: se acepta y se vuelve `T`.
- **Cómo se dibuja un `enum`** (0.1.169): lado a lado mientras quepa (hasta 4
  y el nombre más largo × la cantidad ≤ 40 letras; «Refrigerio» × 4 cabe),
  lista de filas de 5 a 8 opciones cortas, y **desplegable** para una lista de
  registros (valores que son ids de base de datos: transportistas, canteras,
  plantas), para nombres largos (diseños de mezcla) y para más de 8, que
  además lleva buscador. Un desplegable de 8 o menos abre sin buscador.
- Una respuesta de rechazo («no se responde en un grupo», «esa acción ya se
  decidió») va con `shareable: false`: Lilachat no puede saber qué respuesta
  es un rechazo, y sin eso ofrece «Enviar al canal» sobre un error.

**Acciones.** El manifiesto declara `shortcuts: [{ key, name, description?, audience?, kind? }]`
(hasta 30 desde el 16/12; nombre ≤ 40, descripción ≤ 80). Un manifiesto sin ellas las borra.
Al tocar una llega `shortcut.invoked { shortcut, command_id, channel, user }`
y se responde igual que a un comando (casi siempre con su formulario).
- Desde el «+» de un canal: `channel` es ese canal.
- Desde el ⚡ de la cabecera del espacio: `channel: null`, como los atajos
  globales de Slack. Una respuesta `in_channel` sin canal se muestra solo a
  quien la pidió.

`audience` (`everyone` o `admins`, 04/11) sugiere quién la usa: llena «Quién puede
usarlo» hasta que el admin del espacio elija. Sin el campo vale `admins`. Nunca la
enciende: toda acción nace apagada, y el server sigue validando cada uso.

`kind: 'link'` (agentes, 16/12): la acción contesta una página. En la web la pestaña se
toma en el toque, porque el navegador bloquea la que se abre después. Otro valor se ignora
(es un formulario). Al teléfono llega como `link: true`: las apps instaladas ya usan `kind`.
La respuesta agrega `open: { url, expires_at | null }` junto a su `card`, que dibujan las
apps anteriores. `url` va en `https`; si no, la respuesta se rechaza. Con `open` vigente la
página se abre sola, sin tarjeta. No se guarda. Sin permiso llega `text` o `form`, sin `open`.

**Del lado de Lilachat.** `POST /api/chats/:chatId/shortcuts` y `POST
/api/workspaces/:id/shortcuts` (`{ app_id, shortcut }`); un comando global
desde el ⚡ va por `POST /api/workspaces/:id/commands`. La foto y el envío:
`…/commands/:commandId/files` y `…/commands/:commandId/form`, con el mismo
prefijo. La respuesta tardía de un uso del ⚡ llega por socket con
`workspaceId` en vez de `chatId`.

## c-quater) Temas de aviso: el admin elige el canal (0.1.160)

- El manifiesto declara `notice_topics: [{ key, name, description?, icon? }]`
  (hasta 10). `icon`: `attendance | tank | material | truck | weather | cash |
  document | alert`; otro valor se ignora y se dibuja una campana.
- El admin elige un canal por tema en el detalle de la app, «¿Dónde llega cada
  aviso?» (e-31). Un tema sin tocar va a #general (o al canal público más
  viejo). «Sin canal» = no se publica. Un canal privado elegido suma la app
  como miembro.
- `"default": null` en un tema (agentes, 24/10: la planilla lleva montos) lo
  hace nacer en «Sin canal»: nunca se publica hasta que un admin elige uno, y
  si el canal elegido se borra vuelve a «Sin canal», no a #general. La
  pantalla dice «Datos sensibles: elige un canal privado» mientras no tiene, y
  «Es un canal abierto: mejor uno privado» si eligen uno público. El 409 dice
  «espera a que un admin elija un canal privado».
- La app publica con `"topic": "asistencia"` en vez de `channel_id`. Si el
  tema está sin canal: 409 `topic_without_channel` (no es una falla, no se
  reintenta). Un tema que el manifiesto no declara: 404 `topic_not_found`.
  Los hilos y los PATCH siguen con el `channel_id` y el mensaje que devolvió
  la publicación.
- `GET /api/bots/topics` → `{ topics: [{ key, name, channel: { id, name } |
  null }] }`. `PUT /api/bots/topics { "asistencia": "<id>" | null, … }` es
  parcial: lo que no se manda queda como estaba.
- Personas: `GET/PUT /api/workspaces/:id/apps/:appId/topics` (cambiar, solo
  admins) y `POST …/topics/test` («Probar envío»: una línea por canal).

## c-quinquies) Qué comando o acción funciona dónde (0.1.160)

José, 23/10: «solo algunos van a ser globales». Por cada comando y acción de
una app instalada, el admin decide `{ global, channels }`: si sale en el ⚡ y
en qué canales funciona (`"all"`, `"none"` o una lista). Sin tocar, una acción
es global y un comando no; los dos funcionan en todos los canales.
- `GET /api/workspaces/:id/commands?chat=<id>` y `?place=space` devuelven
  solo lo habilitado en ese lugar (sin parámetro, todo: clientes viejos).
- Invocar algo apagado en ese lugar: 404 `not_enabled_here`. El 1:1 con la
  app ofrece todo.
- `GET/PUT /api/workspaces/:id/apps/:appId/items { items: { "command:clima":
  { global, channels } } }`, parcial; cambiar es de admins. Al guardar se
  avisa `workspace.apps.changed` y las listas se releen.

## c-sexies) Lo que cambió en 0.1.161

- **Sacar la app de un canal.** Un admin la quita desde los miembros, o desde
  Ajustes del detalle de la app (28/10, §151: `GET /api/workspaces/:id/apps/:appId/channels`
  lista dónde está y el interruptor usa las mismas rutas de miembros). Desde
  ahí la API responde 403 en ese canal (publicar, hilos), y la app no vuelve
  sola si el canal pasa a público. Vuelve cuando un admin la agrega, o la elige
  como canal de un tema de aviso.
- **Enlaces de vuelta:** `/s/{space}/apps/{client_id}` abre el detalle de la
  app; con `/chat` al final, su 1:1 (para «Pregúntalo en privado»).
  Instalada, el directorio trae `installUrl` para «Reinstalar».
- **Por qué falló un comando:** cada corrida guarda `failure { at, error }`
  («HTTP 500», «timeout» no cuenta, o el campo inválido del cuerpo) y se
  guarda una semana. Si la app contesta por `/respond` antes de que vuelva su
  webhook, la persona ve esa respuesta: el resultado tardío del webhook no la
  tapa.

- **Una app que se está desplegando** (502, 503, 504 o la conexión
  rechazada): `command.invoked`, `shortcut.invoked` y `form.submitted` se
  reintentan UNA vez a los ~1,2 s con el MISMO `X-Lilachat-Delivery`, dentro
  de la misma espera de 3 s. La app deduplica por entrega. Si sigue caída, la
  persona lee «<App> se está actualizando: vuelve a intentarlo en unos
  segundos.». Un 500 sigue siendo «no pudo responder».

## c-septies) Firmar (0.1.163)

- Un formulario con un campo `x-input: location` y uno `x-input: photo` es una
  firma: la foto es una selfie en vivo, tomada al tocar el botón. No cambia el
  schema.
- La ubicación de una firma llega con `age` (ms). Lilachat ya rechazó la que
  tenía más de 2 min o no traía `age`, así que la app la puede usar como
  ubicación del momento.
- La foto llega con la marca de agua ya estampada: hora del servidor de
  Lilachat (Lima) y «dirección · ± m». La dirección sale de Nominatim con un
  plazo de 3,2 s; si no llega, el sello lleva «lat, lng · ± m» (José 06/11).
- Una firma con una lista de registros (`registrar_asistencia`: `empleadoId`)
  abre en dos pasos, como la página de asistencia de Portal: primero una tarjeta
  por persona; al elegir un nombre se prende la cámara. El resto de opciones
  fijas de la firma va en chips de una línea. Una etiqueta de más de 12 letras
  cede a la palabra del valor: «Salida a refrigerio» se ve «Refrigerio». El
  schema no cambia, así que la herramienta no pide reaprobación.
- `/respond` con `{ "errors": { … } }` mientras el formulario espera respuesta
  lo vuelve a abrir con esos errores. Si ya se cerró: 409 `form_closed`.
- Tanque: `status` (hasta 24 caracteres, en palabras) además de `tone`; el %
  lo calcula Lilachat de `level`.
- Tanque: `color` (`#rrggbb`, opcional, 17/12), el que la empresa le puso: pinta el líquido, también en el
  detalle. `tone` sigue en el estado escrito. Sin `color`, o si no es un hex, el líquido va por `tone`.

## c-octies) Permisos (scopes) y quién instaló (0.1.165)

- El manifiesto puede pedir `scopes: ["users:read.email"]`. La instalación
  guarda lo que el admin aceptó (`grantedScopes`). Si un manifiesto nuevo pide
  más, la app sigue funcionando con lo aceptado, y el detalle le muestra al
  admin «Esta app pide permisos nuevos» con «Reinstalar», que lleva a tu
  `install_url` sin desinstalar.
- Con `users:read.email` aceptado, `user` de `command.invoked`,
  `shortcut.invoked` y `form.submitted` trae `email`: el correo verificado, o
  `null` si la persona no lo verificó. Sin el scope, el campo no viene.
- El canje del código (`POST /api/oauth/token`) devuelve además
  `installed_by: { id, name, phone, email? }`: quien aceptó la instalación, con
  la sesión de Lilachat que vio la pantalla de consentimiento.

## c-novies) «Tu cuenta en <app>»: Conectado como / Desconectar (0.1.165)

La cuenta que una persona conecta es por app, como en Slack (agentes f02cb99).
El detalle de cada app instalada (y la pestaña «Información» de su 1:1)
muestra «Tu cuenta en <app>». Lilachat no guarda nada: cada vez le pregunta a
la app de ESA instalación, por su webhook y con la firma de `command.invoked`.
- `link.status { user: { id } }` → `{ linked: true, label: "j•••@…" }` o
  `{ linked: false }`. Cualquier otra respuesta, un error o más de 5 s
  esconden la fila.
- `link.revoke { user: { id } }` → `{ ok: true }`. Sin eso, la persona ve «La
  app no confirmó la desconexión» y sigue conectada.
- Personas: `GET` y `DELETE /api/workspaces/:id/apps/:appId/link` (cualquier
  miembro, solo su propia cuenta).
- Sin conectar dice «<app> te lo pide la primera vez que la usas»: conectar
  sigue siendo el formulario «Conecta tu cuenta» que trae el rechazo de la app.

## c-vicies) Comandos y horarios (28/10/2026, servidor + OTA + web)

Contrato de agentes: `specs/COMANDOS-Y-HORARIOS.spec.md` (7fb04a5), diseños d-01, d-02 y d-03.

**Ajuste v2 de cada comando y acción** (`shared/src/appItems.ts`): `{ global, channels, direct, who }`.
`direct` = el 1:1 de la persona con la app (ya no lo abre todo: se quitó el atajo `isOwnChat`).
`who` = `{ kind: 'admins' }` · `{ kind: 'everyone' }` · `{ kind: 'people', userIds }` (solo miembros
activos del espacio; los admins siempre pueden). `PUT …/apps/:appId/items` sigue siendo un mapa parcial.

**Todo apagado, con migración.** Una instalación nueva nace con `itemsV2: true` y todo apagado. Las de
antes siguen con los valores de antes (acciones en el ⚡, todos los canales, el 1:1 abierto, cualquiera)
hasta correr `scripts/migrate-items-all-off.ts --apply`, que escribe todo apagado y marca `itemsV2`.
Ese paso escribe producción: **solo con el OK de José**. Así el deploy no apaga nada por sí solo.

**Control al invocar.** `POST …/commands` y `…/shortcuts` revisan lugar y persona en el servidor (un
cliente viejo o una llamada directa se saltan el menú): `403 { error: 'not_allowed_here' }` con «No
tienes permiso para usar /x aquí. Pídeselo a un admin del espacio.».

**Manifiesto.**
- `commands[].schedulable: true`: es una consulta y se puede programar. `shareable: false`: tiene montos
  y solo se programa en el 1:1 del que lo crea.
- `suggested_schedules: [{ command, text, time: 'HH:mm', repeat: { weekdays: [1..6] } | { every: 1 }, only_if_something }]`
  (hasta 10, solo de comandos `schedulable`; lo que no encaja se descarta sin rechazar el manifiesto).
  Lilachat los ofrece al admin con «Crear»; nada corre hasta que un admin lo acepta y elige dónde.
- `notice_topics[].offer: 'chosen'`: el tema no existe para una instalación hasta que la app se lo ofrece.

**Horarios** (rutas de persona, colección propia `AppSchedule`):
- `GET /api/workspaces/:id/apps/:appId/schedules` → `{ schedules, suggested, canEdit }` (cualquier miembro).
- `POST` mismo path `{ command, text, time, repeat, chat_id: '<canal>' | 'direct', only_if_something }` → `201 { schedule }`.
  `PATCH …/:scheduleId { active }` y `DELETE …/:scheduleId`. Solo dueño o admin (403).
- Hasta 30 por app. El canal debe tener al creador y a la app (409 «X no está en #canal: agrégala en Ajustes.»).
- **Por qué no es un recordatorio**: un recordatorio suena en el teléfono de todos y sale en la agenda;
  un horario solo publica lo que la app responde. Usa la misma repetición (`nextRepeat`) y el mismo tick
  de `reminderCron`. El cron toma el turno moviendo `nextRunAt` con un update condicional: dos ticks no
  corren el mismo turno.

**Al correr**: corre COMO el creador (su cuenta en la app, su permiso en Lilachat, revisados otra vez).
`command.invoked` lleva `trigger: 'schedule'`, `schedule_id` y `scheduled_for` (ISO); el reintento del mismo
envío conserva el `event_id`.
- `in_channel` se publica en el canal (o en el 1:1), una vez por turno (`idempotency_key schedule:<id>:<iso>`).
- `ephemeral` (un error, «conecta tu cuenta») va solo al creador, en su 1:1 con la app.
- `nothing_to_report: true` con «Solo si hay algo» → no se publica nada.
- Un formulario no se programa: falla y se avisa al creador.
- Más de 30 minutos tarde (Lilachat caído) → no corre y se le dice al creador por qué.
- Lo que no corrió queda en `lastRun` y la lista dice «No corrió el 27/10: la app no respondió».

**Temas ofrecidos por instalación** (token del bot):
- `POST /api/bots/topics/offer { topic }` y `POST /api/bots/topics/withdraw { topic }` → `{ topics }`.
  Guarda `offeredTopics` en la instalación; repetirlo no hace daño. 404 `topic_not_found` si el manifiesto no
  lo declara; 400 si el tema no es `offer: 'chosen'`.
- Publicar con `topic` a uno no ofrecido → **409 `topic_not_offered`**. `GET /api/bots/topics`, los avisos
  del admin y «Probar envío» solo muestran los ofrecidos.

## c-novendecies) Escuchar el canal, ediciones, borrados y archivos (28/10/2026, solo servidor)

Para el pedido conversacional (pendiente 87) y los vouchers (pendiente 90).

- **`scopes: ["channels:history"]`** en el manifiesto. Al instalar, el admin lee «Leer los
  mensajes de los canales y grupos donde está, aunque no la mencionen». Con el permiso
  aceptado, `message.created` llega por TODO mensaje de los canales y grupos donde la app es
  miembro, con `mentions_bot: false` cuando no la nombran. Una instalación vieja sigue sin él
  hasta que un admin toque «Reinstalar» (§c-octies).
- **`message.edited`**: `data: { channel, message: { id, seq, text, thread_of?, mentions_bot,
  previous_text? }, author }`. Llega si la app escucha el texto nuevo o escuchó el original.
  `previous_text` viene solo si escuchó el original.
- **`message.deleted`**: `data: { channel, message: { id, seq, thread_of? }, by: { id, name,
  phone } }`. Solo si la app lo escuchó. No trae el texto: ya no existe.
- **Archivos en `message.created`**: `message.files: [{ url, mime, name, size? }]` para fotos,
  documentos y notas de voz (no stickers ni videos). `text` puede venir vacío: una foto sin
  texto también llega. La `url` es `https://lilachat.constroad.com/api/bots/files/<token>`,
  vale 15 minutos y responde 410 al vencer y 404 si el mensaje se borró. Bajarlo al llegar.
  Para pedirla de nuevo: `GET /api/bots/messages/:id/files` (§d).
  Un PDF trae también `thumbnail_url` (01/12): su página 1 en `image/jpeg`, con la misma ruta, firma
  y vencimiento. Responde 404 si el PDF no se puede dibujar.
- Responder en el hilo del mensaje sigue igual: `thread_of` en `POST /api/bots/messages`.

## c-octodecies) Fotos: una sola regla, la de Portal (28/10/2026, servidor + OTA + web)

José, 28/10: «debe ser integral para todos los lados donde se suben las fotos sin
comprometer la calidad». La regla es la de Portal (`optimizeBrowserImageFile`, 7727ee59)
y vive una sola vez en `shared/src/photoSizing.ts`:
- **Menos de 1 MB: no se toca.** Tampoco un GIF, un SVG, un ícono ni un video. «HD» en
  el chat manda la original.
- **1 MB o más:** lado largo hasta 1600 px y JPEG 0,78; si pasa de 1 MB, la calidad baja
  de 0,08 en 0,08 hasta 0,50; si aún no entra, el lado ×0,82 hasta 1000 px (5 pasadas
  como máximo).
- Un PNG con transparencia real queda PNG y solo cambia de tamaño. Lo que pasa a JPEG
  desde una fuente transparente lleva fondo blanco, nunca negro.
- Si el resultado no pesa menos, o algo falla, sube la original.
- La foto se toma a resolución nativa (`quality: 1`) y se comprime una sola vez.

Qué recibe la app: las fotos de un formulario (cámara, galería y selfie) y la selfie
sellada siguen esta regla. El servidor la aplica también como red de seguridad a lo que
llega con 1 MB o más (APK viejas, web sin canvas). La selfie sellada siempre se vuelve a
codificar con la misma escalera. Antes era 1280 px y JPEG 80: ahora una foto de
formulario no queda peor que una del chat.

## c-octodecies) Formularios vivos: varias opciones, miniaturas, filas fijas, refresco y resumen (30/10/2026, servidor + OTA + web)

Contrato cerrado con agentes (2483da7 y 44b0a77) para el consumo de combustible de
Wilson. Agentes resuelve `x-options` del producto a lo que Lilachat dibuja. Diseños
`h-01`…`h-04` en `design/stitch/INVENTARIO.md`. Un formulario que usa algo de esto pide
`forms: 3`; un Lilachat anterior recibe «Actualiza Lilachat para llenar este formulario.».

**Opciones enriquecidas** (`oneOf[]`, en un `choice` o en `items.oneOf` de un multi-select):

```json
{ "const": "<id>", "title": "23 oct · 82 cm", "description": "Usada en el consumo del 22/10",
  "x-thumb": "https://…", "x-photos": ["https://…"], "x-match": { "tanque": "<idTanque>" }, "x-disabled": true }
```

- `x-thumb`: miniatura cuadrada junto a la opción. Solo https; lo demás se descarta.
- `x-photos`: hasta 6, https. Tocar la miniatura abre el visor con «Elegir esta opción».
- `x-match`: en una fila de lista, la opción solo se ofrece si los valores de la fila
  coinciden. El servidor lo vuelve a revisar al enviar: «Esa opción no va en esta fila.».
- `x-disabled`: se ve tachada, con su `description` en ámbar, y no se elige. El servidor
  la rechaza: «Esa opción ya no se puede elegir.».
- Sin extras, un `choice` sigue saliendo como antes (`enum` + `x-labels`).

**Tarjetas con dibujo** (13/11, cubicar en el ⚡, diseño `pla-02`): `"x-cards": true` en la
propiedad de un `choice` con 2 a 6 opciones, todas con `x-thumb` https, dibuja tarjetas de
dos por fila con el dibujo arriba y el título abajo; se eligen con un toque. Debajo sale en
grande `x-photos[0]` de la elegida (la figura con las cotas A1…A5); al tocarla se abre en el
visor. Sin `x-cards`, o si una opción no trae `x-thumb`, o con 1 o más de 6 opciones, se
dibuja la lista con miniaturas de siempre (el consumo de combustible no cambia). No sube
`forms`: un Lilachat anterior ignora la clave y dibuja la lista. Lo decide `fieldOf` en
`shared/src/appForms.ts` (`cards: true`), con test en `appFormOptions.test.ts`; web y APK
lo dibujan con `PictureChoiceField`.

**Fechas, nivel, marcas y PDF** (16/12, formularios por pasos; todas opcionales y sin subir
`forms`: un Obrix anterior las ignora):
- `x-start`, `x-end` en una opción (`AAAA-MM-DD`): se ven bajo el título. `x-end: null` es
  «Desde…» y las dos en `null`, «Sin fechas». Sin las claves no se dice nada. La lista sale de la más
  reciente a la más antigua.
- `x-level` en una opción (0 a 1): cuán lleno está un tanque. `x-color` (`#rrggbb`, 17/12): el color que le puso la empresa.
- `x-status` en el campo de la persona que firma: `{ <id>: { marcas: { ingreso: "07:02" }, siguiente,
  firmaRefrigerio, turnosCerradosHoy, turnoAbierto?: { desde, fecha, deAyer } } }`. Nunca en canales, grupos ni
  para invitados.
- `x-accept: ["image","pdf"]` en un campo `x-input: photo`: también recibe un PDF. Sin la clave,
  el servidor rechaza un PDF; con ella, comprueba que el archivo lo sea.

**Leer una foto** (16/12): el evento `photo.read.requested` lleva
`{ kind: "voucher" | "tape" | "thermometer" | "expense", file: { url, mime }, user: { id } }`. `voucher` responde
`{ amount, currency, date, method, operation, reason }`, `tape` `{ level_cm, reason }` y `expense` (18/12, el comprobante de un gasto: factura, boleta o ticket)
`{ amount, currency, date, payee, document, description, reason }`; cada dato o `null`.
Obrix espera 8 s (13 s para `expense`); sin respuesta, la persona escribe el dato. Detalle en `as-is/bots-comandos-formularios-y-horarios.md`.

**Varias opciones**: `type: array` con `items.oneOf` (o `items.enum`) es un multi-select
de filas con casilla. `minItems` es el mínimo («Elige al menos una.»); el máximo, todas.

**Lista con casillas** (12/11, «Completar gasto» de agentes): una lista de objetos cuyas
filas tienen UNA sola elección requerida (≥ 2 opciones) y, al lado, hasta dos campos cortos
(número o texto ≤ 60) se dibuja como casillas: una línea por opción, y la marcada muestra su
campo corto en la misma línea (el monto «A mano»). Arranca sin nada marcado; el máximo es el
número de opciones; las filas viajan en el orden de las opciones, igual que antes
(`[{partidaId, monto}]`). José no podía elegir una segunda partida: cada fila era un
desplegable y había que encontrar «Agregar fila». Motor: `pickBy` en `appForms.ts` y
`togglePick` en `appFormRows.ts`.

**Reparto inteligente** (José 13/11: «debe permitir seleccionar varias partidas y ofrecer repartir
el monto, debe ser inteligente»; Stitch `gst-02-completar-v2`). Una lista con casillas cuyo campo
corto es un número con el MISMO nombre que un número del formulario (`partidas[].monto` y `monto`)
reparte ese total. Lilachat lo hace solo, sin marca nueva de agentes (`splitOf`, `splitFor` en
`appFormSplit.ts`):
- Marcar o desmarcar reparte en partes iguales, al céntimo (100 entre 3 = 33,34 + 33,33 + 33,33).
- Escribir un monto a mano lo fija, y las demás se ajustan con lo que falta, con la etiqueta
  «ajustado». Nunca quedan negativas.
- Si cambia el total, las no tocadas lo siguen.
- Debajo: «Asignado S/ 500.00 de S/ 500.00», «Faltan S/ 40.00» o «Sobran…», y «Partes iguales»,
  que vuelve a empezar.
- Se envía lo mismo de siempre (`[{partidaId, monto}]`). El server de la app sigue validando.

**El paso del formulario** (José 13/11): un campo del que dependen otros (`x-visible-if`) es un
paso y va solo en su fila aunque venga `x-width: half`. «¿De qué es?» compartía la fila con
«Estado» y no se leía como la primera pregunta (`step` en `formFields`).

**Dos columnas** (12/11): una elección de 3 o 4 opciones que no entran lado a lado pero miden
≤ 18 caracteres («Partes iguales», «Según partida») va en una grilla de 2×2, no en una lista
que se abre (`columns: 2`).

**Filas fijas**: una lista con `x-fixed-rows: true` toma sus filas de `default` (una por
tanque), sin agregar ni quitar. `x-row-title: "<campo>"` titula cada fila con la etiqueta
de esa opción, y ese campo no se edita.

**Sin nada que elegir** (31/10): un `oneOf: []` es una elección sin opciones todavía, y
un `default: []` en filas fijas es una lista sin filas. El formulario se abre y dice «No
hay opciones para elegir» o «No hay filas para completar». Antes, Test sin pedidos en el
periodo rechazaba el formulario entero y la persona veía «Portal no pudo responder.».

**Refresco** (`x-refresh: true` en un campo, p. ej. `desde` y `hasta`): Lilachat reenvía el
MISMO evento que abrió el formulario. Una elección (segmentado, lista, casilla, fecha) sale al
toque; lo que se tipea (texto o número) espera 600 ms quieto (`refreshDelayMs`, Andrea 12/11:
«Completar gasto» tardaba en traer los clientes y luego las partidas, y agentes medía 72–87 ms
de su lado). «Actualizando las opciones…» va junto al botón, a la vista. Un formulario con una
lista o un selector largo abre el diálogo ancho en la computadora (`isWideForm`), y el panel
del selector se abre dentro del formulario, no flotando: el scroll del diálogo lo recortaba.
El evento:

- `shortcut.invoked` o `command.invoked`, con el mismo `command_id`;
- más `values` (el borrador, sin fotos ni ubicación) y `refresh: true`.

La respuesta trae el formulario resuelto y quizá un `text`, que se muestra como nota. Si
tarda, llega por `/respond` con el mismo `command_id`. En los dos casos reemplaza al
formulario abierto y conserva lo elegido que siga existiendo. Las filas fijas siguen a las
nuevas filas, cada una con lo elegido en la fila del mismo título.

**Los `default` nuevos del refresco** (17/11, correos de Portal: al elegir la cotización, su
`x-prefill` trae `para`, `asunto` y `mensaje`). Lo que la persona escribió o eligió se queda
si sigue existiendo. Un campo vacío, o que sigue como el formulario lo ofreció, toma el
`default` nuevo. Antes lo anterior pisaba al `default` nuevo: al pasar de la cotización A a
la B quedaban el asunto y el mensaje de A. Sin `default` nuevo, el valor se queda como antes;
las listas no cambian de regla. `keptAfterRefresh(fields, values, offered)` en shared;
`useAppFormState` de web y app guarda lo que ofreció el formulario anterior. Agentes vuelve a
resolver `x-options` y `x-prefill` con los `values` del refresco.

**Resumen** (`"x-preview": { "tool": "revisar_consumo" }` en la raíz del esquema): 600 ms
después de cada cambio, Lilachat manda `form.preview.requested` firmado con
`{command_id, form_id, values, channel, user}` y espera 3 s.

- La respuesta `{blocks, errors?}` lleva bloques del kit (`metric`, `rows`, `chips`,
  `text`, hasta 8). Se dibujan arriba de «Enviar». `errors` va bajo cada campo.
- **Plegado** (Wilson 02/11: «el resumen tapa casi todo»). Arranca en una
  línea: «Resumen · 11,48 gl/m³ · 3 avisos» (`summaryHeadline`), en color de
  aviso si hay avisos. Un toque lo abre, y abierto ocupa a lo sumo el 35 % de
  la pantalla con su propio scroll. `FormSummary` en app y web.
- Si falla o tarda, no hay resumen y se envía igual.
- Rutas de Lilachat: `POST …/commands/:commandId/refresh` y `…/preview` con `{values}`.
  Responden 409 si el formulario no tiene `x-refresh` o `x-preview`.

## c-septendecies) Iniciales solo para personas: `x-avatar` (28/10/2026, OTA + web)

agentes, 28/10: los diseños de mezcla llegan con su **id** como valor (los nombres se
repiten y Portal guarda el id). Lilachat ponía iniciales junto a todo id, y salía «MM»
al lado de MAC-2. Desde ahora las iniciales se piden:

```json
"clienteId": { "type": "string", "title": "Cliente", "oneOf": [ { "const": "<id>", "title": "Minera Santa Rita SAC" } ], "x-avatar": "initials" }
```

- `"x-avatar": "initials"`: cada opción lleva las iniciales de su nombre, en el campo y
  en la hoja. Es para personas: un cliente, un empleado.
- Sin `x-avatar`, u otro valor: ninguna opción lleva avatar, sea id o no. Así quedan
  diseños, sedes, productos y unidades.
- Un Lilachat anterior a este OTA sigue poniendo iniciales junto a cualquier id.

## c-sexdecies) Webhooks por loopback en la misma máquina (28/10/2026, solo servidor)

agentes midió el 28/10: desde la mini, un salto por la URL pública cuesta 0,6–0,96 s
y por loopback 0,002–0,003 s. Cada toque de un comando pagaba ese salto.

**Desde Lilachat:** en producción (Torre arranca Lilachat con `NODE_ENV=production` en
la mini), un `webhook_url` de `agentes.constroad.com` se llama en
`http://127.0.0.1:3012` (el puerto que Torre le da a agentes), con la misma ruta y la
misma consulta. Cuerpo, encabezados y firma `X-Lilachat-Signature` (HMAC-SHA256 con el
secreto de la instalación) no cambian. Para la app solo cambia que el pedido llega
desde `127.0.0.1`.

**Si nadie escucha en local** (un deploy, la app se mudó), el mismo envío, con el mismo
`X-Lilachat-Delivery`, sale por la URL pública dentro de la misma espera. Una respuesta
lenta NO se reintenta por la pública: la app ya la tiene.

**Sin configuración:** la lista vive en el código (`server/src/bots/botLoopback.ts`), no
en el manifiesto ni en una variable. Si Torre cambia el puerto de agentes, se cambia ahí;
mientras tanto todo sigue por la URL pública.

**De la app hacia Lilachat** (responder, `/respond`, mensajes): eso es del lado de la
app. Desde la mini, `http://127.0.0.1:3004` es Lilachat, con los mismos tokens.

## c-sexdecies) Casilla: `type: boolean` (06/11/2026, OTA + web)

Un campo `type: boolean` se dibuja como una casilla, a fila entera. Nació para que una
foto de informe vaya al grupo de WhatsApp solo si se pide.

```json
{ "enviar_al_grupo": { "type": "boolean", "title": "Enviar al grupo", "default": false } }
```

- `default: true` nace marcada. Cualquier otro valor nace sin marcar.
- Marcada viaja `true`. Desmarcada a mano viaja `false`. Sin tocar no viaja.
- Un valor que no sea booleano se rechaza.
- **Un cliente viejo rechaza el formulario entero** con «es de un tipo que Lilachat no
  sabe dibujar». El campo se publica recién con el OTA en la calle.

## c-quindecies) Dos campos por fila: `x-width` (28/10/2026, OTA + web)

José, 28/10: «cada input ocupa una fila entera y se generan sábanas». Desde
ahora Lilachat pone **dos campos cortos en la misma fila**, en el orden del
schema. La regla es pura y compartida (`shared/src/appFormRows.ts`,
`formRows`): la usan la hoja de la app, el diálogo de la web y las tarjetas
de una lista.

**Cortos sin marcar nada:** `number`/`integer`, `format: date`,
`format: time` y un texto de una línea con `maxLength` ≤ 60. Dos cortos
seguidos comparten la fila; un tercero empieza la siguiente.

**La app decide con `x-width`:**
- `"x-width": "half"`: un campo que Lilachat no emparejaría solo (una lista
  de opciones con nombres cortos, un texto de 60 que en la práctica es una
  placa) va al lado de otro corto.
- `"x-width": "full"`: un número o una fecha que debe ir solo.
- Otro valor se ignora.

**Siempre a lo ancho, diga lo que diga la app:** una lista, una ubicación,
una foto (también la selfie de una firma), un texto largo, un código o PIN y
un `date-time` (ya son dos casillas, día y hora).

**Se emparejan los campos que SE VEN:** uno oculto por `x-visible-if` entre
dos cortos no los separa.

**Un desplegable en media fila va en una línea** (José, 28/10: «Elige de la lista» y
«Planta Lurín» se partían en dos): «Elige…» sin lupa, y el nombre se achica un poco
antes de cortarse con «…». La hoja que abre muestra el nombre entero.

El orden manda: para que «Fecha» y «Hora» compartan fila, van seguidas en
`properties`. Un cliente viejo ignora `x-width` y dibuja un campo por fila;
por eso no sube el nivel de `forms`.

## c-quindecies) Canales por cliente (29/10/2026, servidor; ARCHITECTURE §157)

- `PUT /api/bots/clients/:clientId` crea el canal del cliente la primera vez
  (201) y actualiza su estado (200). Cuerpo: `{ name, ruc?, last_activity_at,
  last_order_at, orders_total, services: [{ id, name, status, stage,
  stage_label, progress?, url?, closed_at? }], drive_url? }`. `status` puede ser pending, in_progress, completed o
  rejected. `drive_url` (https, opcional) es la carpeta del cliente en el Portal: la app la muestra
  como «Drive del cliente» arriba de «Servicios». Los enlaces se guardan hasta 1000 caracteres.
  Responde `{ client: { id, channel: { id, name }, live, archived_since } }`.
  El canal nace PRIVADO, solo con el bot y los admins del espacio. Un admin
  nombrado después entra con el siguiente PUT.
- `POST /api/bots/messages` acepta `client: "<clientId>"` como destino, junto
  con `kind` («order.created»), `refs: { service_id?, record_id? }` y
  `thread_of`.
  - Un cliente sin PUT previo da 404 `client_not_found`.
  - El cliente de otra app también da 404.
- Vivo = `last_activity_at` dentro de los últimos 60 días (José, 29/10). Se
  calcula al leer, no hay ningún cron que lo mueva. Un PUT solo, sin mensaje,
  ya saca el canal de Archivados.
- Los registros de cada servicio salen de los mensajes con `refs.service_id`:
  `GET /api/workspaces/:id/clients/:clientId/records` (solo para miembros del canal; los demás
  reciben 404; sin la marca de montos no trae pagos ni cotizaciones) devuelve `{ records: [{ seq, at, kind, service_id, record_id?, title, kicker? }] }`,
  los 200 más nuevos primero. «Servicios» los lista dentro de cada servicio y al tocar uno
  salta a su mensaje.
- Los despachos no publican mensajes en el canal del cliente (José, 29/10): solo redibujan la
  tarjeta del pedido. Cada unidad va en el espacio de la planta.
- El fake tiene las mismas rutas y `GET /__fake/clients`.

## c-quaterdecies) Listas de ítems, fotos de la galería y límites exclusivos (28/10/2026, OTA + web + servidor)

José, 28/10: el pedido se carga con **filas**: «N.º de carros» y al lado «m³
por carro», con un botón para agregar otra fila. agentes, 28/10: la cotización
lleva «los productos que sean necesarios». Es el mismo campo:

```json
"despachos": {
  "type": "array", "title": "Carros", "minItems": 1, "maxItems": 6,
  "default": [{ "carros": 1, "m3": 25 }],
  "x-add-label": "Agregar fila",
  "items": { "type": "object", "required": ["carros", "m3"], "properties": {
    "carros": { "type": "integer", "title": "Carros", "minimum": 1, "maximum": 60 },
    "m3": { "type": "number", "title": "m³ por carro", "x-unit": "m³", "exclusiveMinimum": 0, "maximum": 40 }
  } }
}
```

- **Cómo se dibuja.** Hasta 3 campos cortos (número o texto de una línea, sin
  `x-visible-if`) van **en una fila**, con los títulos una vez arriba y un
  tacho por fila. Si no, cada ítem es una **tarjeta** («Productos · 2») con sus
  campos y «Quitar». Abajo, el botón `x-add-label` (sin él, «Agregar fila»)
  hasta `maxItems` (sin él, 10; tope 20). No se quita por debajo de `minItems`.
- **Arranca** con el `default` (solo las claves del ítem, hasta `maxItems`) o,
  sin él, con `minItems` ítems nuevos, cada uno con sus propios `default` (hoy
  para una fecha).
- **Dentro de un ítem** valen texto, número, enum (con `x-labels`, `oneOf` o
  lo que agentes resuelve de `x-options`), fecha, hora y fotos. No van otra
  lista ni una ubicación (el formulario se rechaza diciendo por qué). Hasta 8
  campos por ítem. `x-visible-if` mira los campos **del mismo ítem**, y un
  `required` oculto no se exige.
- **Llega** como array de objetos, limpio (números leídos, claves ajenas
  fuera). Las fotos dentro de un ítem llegan como enlaces firmados, igual que
  arriba.
- **Errores con ruta**: Lilachat y la app escriben `despachos[1].m3`, y se
  pintan debajo de ESE campo de ESE ítem (en la fila: «m³ por carro: Mayor que
  0.»). El error de la lista entera va con su nombre (`despachos: "Agrega al
  menos uno."`).
- **Lilachat viejo.** Cada comando y acción manda `forms: 2` (este Lilachat
  dibuja listas). A uno que no lo manda, el servidor no le entrega un
  formulario con lista: le dice «Actualiza Lilachat para llenar este
  formulario.» en vez de abrir una hoja que no sabe dibujar.

**Límites exclusivos.** `exclusiveMinimum` / `exclusiveMaximum` (lo que sale de
zod `.positive()`) se respetan en el teléfono: «Mayor que 0.», «Menor que 100.»,
«Mayor que 0 y hasta 40.». Antes se ignoraban y un gasto de 0 llegaba a la app
(E2E 28/10). Igual, los 422 de la app van por campo y en español:
`errors: { monto: "El monto debe ser mayor que 0." }`.

**Fotos de la galería.** `"x-gallery": true` en una lista de fotos suma
«Galería» junto a «Tomar» (un comprobante de transferencia es una captura). Sin
él, solo la cámara. La selfie de la firma sigue siendo solo cámara.

**Otros cambios del 28/10.** Tras un rechazo (de Lilachat o de la app), el
formulario se desplaza hasta el primer campo con error. Las iniciales al lado de
una opción las pide la app con `x-avatar` (c-septendecies); ya no salen por ser
un id. Una lista de fotos dice «Se registra con las fotos», no «con tu foto».

## c-terdecies) Varias fotos y fotos más livianas (0.1.169)

- José, 24/10: en la medida de tanque y el ingreso de material se pueden
  subir **varias fotos, quitarlas y volver a tomarlas**. Esquema:
  `{ "type": "array", "x-input": "photo", "minItems": 1, "maxItems": 6 }`
  (hasta 10). A la app le llega `values.<campo>` como **lista** de enlaces
  firmados, en el orden en que se tomaron. Una lista de fotos nunca es la
  selfie de la firma: usa la cámara trasera.
- Una foto suelta que no es firma también usa la cámara trasera, con
  «Tomar foto» (en el E2E del 24/10 la wincha abría la cámara frontal).
- **Fotos más livianas** (agentes, 24/10: Portal sube la foto al Drive antes
  de confirmar). Desde el 28/10 vale el estándar de Portal (§c-octodecies):
  una foto de 1 MB o más llega con el lado largo en 1600 px como máximo y por
  debajo de 1 MB; una más liviana llega como se tomó. Un HEIC siempre llega en
  JPEG. Si sharp no puede leerla, se guarda tal como llegó.
- **Vista grande** (Wilson vía José, 09/11). Tocar una miniatura abre el
  visor de los adjuntos en esa foto, y se desliza entre todas las del campo.
  La X sigue quitándola. APK y web, en `PhotoListField`; nombres con
  `formShotFiles` (`shared/src/fileViewer.ts`). Una foto suelta (`PhotoField`)
  no cambia.

## c-duodecies) Listas largas con buscador y el PIN (0.1.168)

Para marcar asistencia eligiendo el nombre (agentes, 24/10; diseño e-35):
- Un `enum` (o `oneOf: [{ const, title, description? }]`) con **más de 8**
  opciones se dibuja como un campo que abre una hoja con buscador: filtra por
  el nombre y por `description` (05/11: un servicio se busca por su cliente), sin
  tildes ni mayúsculas, dice «3 de 31», resalta lo que coincide en el nombre y
  muestra `description` como línea de abajo (el cargo). Hasta 300 opciones.
- `x-input: "pin"`: dígitos ocultos mientras se escriben, teclado numérico,
  sin autocompletar. Nunca toma `default`, nunca se guarda en el teléfono ni
  en el servidor; Lilachat solo exige que sean dígitos (hasta 8). La app lo
  pide o no según la persona y rechaza con `errors: { pin: "…" }`.
- Una APK anterior a la 0.1.168 no conoce `x-input: "pin"` y no abre ese
  formulario: si el campo es opcional, la app puede mandarlo solo cuando lo
  pide.

## c-undecies) Tocar un tanque abre su detalle (0.1.166)

José, 24/10: al tocar un tanque de la tarjeta quiere ver su detalle. Cada item
del bloque `tank` acepta `detail: { title, blocks }`, igual que el `detail` de
la tarjeta (hasta 12 bloques). agentes manda el `tank` con ese único item y un
`rows` con Nivel, Llenado, Disponible, Mínimo, Estado y Última medida. Dentro
del detalle, un tanque no abre otro: su `detail` se descarta, así nunca hay
bucle. Un tanque sin `detail` no es tocable. Un servidor anterior descarta el
campo y la tarjeta queda igual.

## c-duodecies-bis) Tocar una fila de `rows` corre un comando (05/11)

José: «si toco un distrito no muestra el detalle». Cada fila acepta `command`:

```json
{ "type": "rows", "rows": [ { "label": "Ate", "value": "24°", "command": "/clima hoy en Ate" } ] }
```

- Es la línea que escribiría una persona, hasta 200 caracteres. Debe empezar con `/` y una letra.
  Otro valor se descarta, y la fila queda igual.
- Una fila puede traer en cambio `url` (https) y se abre al tocarla (27/11, §c-tretricies). Con los dos gana `command`.
- En una tarjeta guardada corre por `POST /api/chats/:chatId/card-commands` con `{ seq, line, forms }`, con respuesta
  «Solo tú ves esto». Corre aunque el comando esté apagado en ese canal: la tarjeta cae ahí por su tema, y la app ya eligió ese
  lugar al publicarla. El menú no cambia. **Quién** sigue valiendo: sin permiso sale «No tienes permiso para usar /clima aquí».
- Solo corre la línea exacta que está en esa tarjeta, y solo si la app que la publicó sigue instalada y tiene ese comando.
  Otra línea da 404 `row_not_found`.
- En una respuesta «Solo tú ves esto» corre por `POST /api/chats/:chatId/commands/:commandId/line` con `{ line, forms }`
  (15/11). El server la compara con la respuesta que guardó de ESA corrida y de esa persona, y corre como fila de la app:
  aunque el comando esté apagado en ese canal. **Quién** sigue valiendo. Otra línea, otra persona o una corrida sin respuesta
  dan 404 `row_not_found`. Antes corría como escribirla: en #admin, «Ver PDF» respondió «Hay 2 cotizaciones…» y tocar una
  dijo «/cotizacion no es un comando de este chat».
- Dentro de «Ver detalle», la hoja se cierra antes de correr: la respuesta sale sobre la barra.
- La fila no responde donde la respuesta no se vería: chat secreto o canal donde esa persona no escribe.
  Tampoco en las respuestas del ⚡ del espacio, que no tienen un chat donde correr.
- **Sin romper nada:** un server anterior descarta el campo, porque arma cada fila campo por campo.
  Una app anterior dibuja la fila quieta. Se puede mandar apenas el server esté en vivo.
- Vale en la tarjeta y en su detalle, no en el detalle de un tanque, que se queda abierto.
- Vale también dentro de un hilo, en la web y en la app. Una respuesta «Solo tú ves esto» sale en la barra del chat, y en la app
  queda detrás del hilo. Un formulario sí se abre encima.

**`anyone: true` en una fila (05/11).** José: «si pueden tocar un distrito no hay data sensible alli». La app abre esa fila a
todo miembro del canal, aunque «Quién puede usarlo» no lo incluya. Va por fila, no toca el ajuste del comando y el menú no cambia.
Solo vale junto a `command`, y solo con `true`. Un botón no lo acepta. Se usa en datos sin nada sensible, como los distritos de `/clima`.

**`command` en un botón (05/11).** José, con un gasto en «Falta un dato»: «no das opcion a editar o asignar». Una acción de la
tarjeta acepta `command`, y al tocarla corre esa línea para quien toca, en vez de llegar como `button.click`:

```json
{ "id": "completar", "label": "Completar", "style": "primary", "command": "/gastos completar 6aec8c76" }
```

- La respuesta puede ser `response_type: "form"`, y el formulario se abre encima del chat o del hilo.
- Corre por `card-commands`, con las mismas reglas de arriba. **Quién** sigue valiendo.
- La tarjeta no se bloquea: quien cierra el formulario puede tocar otra vez.
- Donde la respuesta no se vería, ese botón no se dibuja. Los demás botones siguen.
- **Sin romper nada:** una app anterior manda el toque como `button.click`, con su `id` y `value`. La app que publicó la tarjeta
  tiene que responder sin romper nada.

## c-duodecies) La hora de cada persona en `people` (04/11)

José, 04/11: en las asistencias se ven los nombres sin la hora. El bloque `people`
acepta `times`, opcional y paralelo a `names`:
```
{ "type": "people", "names": ["Carlos Dario Paredes", "Jensen Stewen"], "times": ["07:12", "07:40"] }
```
- `times[i]` es la hora de `names[i]`, como texto y ya en la hora que ve la persona.
  Lilachat no la convierte. `""` si esa persona no tiene hora, y si el arreglo es más
  corto, los que faltan van sin hora. Hasta 24 caracteres.
- Un nombre en blanco se descarta con su hora: cada hora sigue con su persona.
- En la tarjeta va junto al nombre corto, y en el detalle a la derecha de la fila.
- Cada bloque lleva la suya: «Vinieron» la de ingreso, «Marcaron salida» la de salida.
- `names` no cambia. Un server o una APK que no conocen `times` lo ignoran y dibujan
  los nombres como siempre.

### Dónde firmó y la foto (`evidence`)

José, 04/11: en `/asistencia` no se ve dónde firmaron ni las fotos. `evidence`, opcional
y paralelo a `names`, lleva lo que respalda cada marca:
```
{ "type": "people", "names": ["Carlos Dario Paredes"], "times": ["07:12"],
  "evidence": [ { "photo": "https://…", "place": "Planta Huachipa", "map": "https://maps.google.com/?q=-12.02,-77.02" } ] }
```
- Solo se dibuja en el `detail`: la foto como miniatura, que abre el visor, y el lugar
  debajo del nombre, que abre `map`. En la tarjeta quedan la cara y el nombre.
- `photo` y `map` tienen que ser `https://`, hasta 500 caracteres; otra cosa se descarta.
  `place` hasta 40. Sin `place`, el enlace dice «Ver en el mapa».
- La foto la pide el teléfono de quien mira, sin sesión de la app: `photo` tiene que abrir
  sola, con un enlace firmado. Si ya no abre, vuelven las iniciales.
- Es dato personal: va solo en la respuesta del comando, con `shareable: false`, nunca en
  un aviso al canal, y solo para quien tiene permiso de ver asistencia. Lilachat no puede
  decidir esto: lo garantiza la app que arma la tarjeta.
- Una tarjeta pesa hasta 16 KB contando su detalle.
- Un server o una APK que no conocen `evidence` lo ignoran.

El `delta` de un tanque va destacado desde el mismo día: acento, tamaño propio y una
flecha si empieza con `−`, `-` o `+`. El texto lo escribe la app, hasta 24 caracteres.

El delta tiene que ser texto: un número o un campo vacío se descartan sin error y la
tarjeta sale sin delta. En cero se manda igual, `"0,00 gl"`, y se dibuja sin flecha. Sin
medida anterior no va delta, porque eso no es un cero (José, 05/11: WhatsApp decía
«Delta: 0.00 gl» y la tarjeta no lo mostraba; Agentes lo manda desde `84f1846`).

## c-decies) Bloque `weather`: el clima por horas (0.1.166)

Pedido de José (23/10): /clima «como lo entrega Google, con horas». Diseño
e-33. Contrato cerrado con agentes el 24/10:
```
{ "type": "weather", "place": "Ate",
  "days": [ { "label": "Hoy", "icon": "partly", "max": 22, "min": 16, "temp": 19,
              "summary": "Parcialmente nublado", "rain": 10, "mm": 0, "humidity": 78, "wind": 12,
              "risk": { "label": "Riesgo medio para asfaltar", "tone": "warn" }, "note": "Tendencia",
              "hours": [ { "at": "06:00", "temp": 16, "rain": 0, "mm": 0, "wind": 8 } ] } ] }
```
- Hasta 8 días y 12 horas por día. `at` es `HH:MM`; una hora mal escrita se
  descarta. `icon`: `sun | partly | cloud | rain | storm | fog`; otro valor se
  dibuja como nube.
- Números, no texto: °C, `rain` en % (0–100), `humidity` en %, `wind` en
  km/h y `mm` de lluvia. Un número que falta no se dibuja; nunca se vuelve 0.
- `temp` (la de ahora) solo cuenta en el primer día. Arriba va la del día
  elegido: `temp`, o `max` si no viene.
- `risk.tone`: `ok | warn | error` (otro, `warn`). Se dibuja como pastilla
  bajo el resumen y como punto en el chip del día.
- Pestañas Temperatura · Precipitaciones · Viento. Lluvia y viento arrancan
  en 0; la temperatura usa su propio rango. En Precipitaciones el punto dice
  los mm cuando llueve («3,2 mm») y si no, el %.
- Un día sin `hours` (lejano, «Tendencia») no lleva curva.
- Un servidor o una APK que no conocen el bloque lo saltan y dibujan el resto:
  por eso van después las filas de distritos como respaldo.

## d) Lectura

- `GET /api/bots/me` → `{ installation_id, space: { id, name }, bot_user_id }`.
- `GET /api/bots/channels` → `{ channels: [ { id, name, visibility: "public" |
  "private", is_member } ] }`.
- `GET /api/bots/members` → `{ members: [ { id, name, phone, role: "owner" |
  "admin" | "member" | "guest", title?, area? } ] }`. Solo los activos.
- **El tipo de una imagen sale de sus bytes** (14/11). Tres vouchers de CONSTROAD #flujo-caja eran
  capturas PNG que el teléfono declaró `image/jpeg`. La API de Claude respondió 400 y agentes
  contestó «No pude leer el voucher». Ahora el server guarda el tipo real al subir (`mediaRoutes`)
  y sirve la dirección firmada con el tipo real (`readSignedFile`), con `trueImageMime` de
  `@lilachat/shared`. El `mime` de la lista de archivos de un mensaje viejo puede seguir con la
  etiqueta mal puesta. Agentes, por su lado, también lee el tipo desde los bytes (020e347).
- `GET /api/bots/messages/:id/files` → `{ files: [ { url, mime, name, size? } ] }` (04/11). Las
  direcciones de un mensaje, recién firmadas: valen otros 15 minutos, en el orden de
  `message.files`. Sirve para una aprobación que llega después de que venció la de
  `message.created`. Regla: la misma de escuchar ese mensaje en vivo (la app es miembro desde
  antes, y es su 1:1, la nombraron o tiene `channels:history`). Si no, o si el mensaje se borró,
  es secreto, es de la propia app o es de otro espacio: **404 `message_not_found`**. Un mensaje
  escuchado sin archivo da `{ files: [] }`.
- `GET /api/bots/channels/:id/files?from=&to=` → `{ messages: [ { id, seq, text, thread_of?, at,
  author: { id, name, phone }, files: [ { url, mime, name, size? } ] } ], has_more }` (05/11). Lo
  que la app escuchó en un canal entre dos fechas (`from` incluida, `to` no; ISO o `AAAA-MM-DD`,
  que se lee como 00:00 UTC). Sirve para los vouchers enviados antes de que existiera el preview,
  o mientras la app no pudo leerlos. Solo foto, documento y nota de voz, del más nuevo al más viejo,
  con direcciones recién firmadas de 15 minutos. Regla: la misma de `/messages/:id/files`, mensaje
  por mensaje. Página de 100 candidatos: `has_more: true` pide acortar las fechas. Fechas que no se
  leen o `from` después de `to`: **400 `invalid_request`**. Canal de otro espacio o sin la app:
  **404 `channel_not_found`**.

El bot entra solo a todos los canales públicos al instalarse, y a cada canal
público nuevo. A uno privado entra si lo agregan.

## Estado (21/10/2026)

- Servidor: a–e (`server/src/bots/`). Hay 19 tests de punta a punta con un
  webhook HTTP real, y el fake tiene 4 de paridad.
- Interfaz (0.1.131):
  - la pantalla de consentimiento `/instalar-app` en la web (también para
    quien entra sin sesión);
  - la tarjeta con botones en la app y la web;
  - el cierre de la tarjeta en vivo (`msg.edited` trae la tarjeta);
  - la marca «App» junto al nombre del bot, y sin llamadas en su 1:1;
  - Integraciones en Ajustes del espacio, con la última falla de entrega y
    «Desinstalar».
- Producción: «Lila» registrada (`lca_lnkjg6KXzr_GBiF-YG3V`) y sus índices
  creados. Falta que José cargue el `client_secret` en Torre.

## e) Fake para la CI de agentes

`tools/bots-fake/lilachat-bots-fake.mjs`: un archivo, Node ≥ 18, sin
dependencias. Implementa el mismo contrato en memoria:

- `/instalar-app` aprueba solo y redirige con el código.
- `oauth/token`, `oauth/revoke`, `bots/me`, `bots/channels`, `bots/members` y
  `bots/messages` (POST y PATCH) se comportan igual.
- Control para las pruebas:
  - `POST /__fake/emit { type, data }` firma y manda un evento al
    `WEBHOOK_URL`, con los mismos reintentos.
  - `/api/bots/apps` (POST, GET, `/secret`, DELETE) con Basic del cliente
    del fake, que hace de desarrolladora; las apps creadas se instalan con
    `/instalar-app` y su propio secreto.
  - `POST /__fake/command { command, text, user?, channel? }` hace de
    persona: manda `command.invoked`, espera 3 s y devuelve `{ command_id,
    outcome }`. `GET /__fake/command-responses` lista lo que la app respondió
    (en el cuerpo o por `/respond`). `PUT`/`GET /api/bots/commands` y
    `/respond` siguen las mismas reglas que el server.
  - `GET /__fake/messages` devuelve lo que publicó el bot.
  - `POST /__fake/reset` vuelve a empezar.

Se configura por entorno: `PORT`, `CLIENT_ID`, `CLIENT_SECRET`, `REDIRECT_URI`,
`WEBHOOK_URL`, y opcionalmente `SPACE_NAME`, `CHANNELS` y `MEMBERS` (JSON). La
misma batería de pruebas de contrato corre contra el fake y contra el server
real, así no se separan.

## c-septendecies. Subir al Drive de un servicio (José 06/11)

Lilachat abre `POST …/reports/forms { kind: 'drive_upload' }`: un formulario sin campos
de `subir_al_drive`, con `client_id` y `service_id` al lado de `values` y
`values.servicioId` igual a `service_id`.

La respuesta a `form.submitted`, por el cuerpo o por `/respond`, lleva `upload`:

```json
{ "response_type": "ephemeral", "text": "…", "shareable": false,
  "upload": { "url": "https://constroad.com/…", "method": "POST", "fields": {},
    "fileField": "file", "expiresAt": "…", "maxBytes": 52428800, "maxSeconds": 60,
    "mimeTypes": ["image/jpeg", "video/mp4"] } }
```

- `driveUploadOf` valida con llaves cerradas: https, host `constroad.com` o un
  subdominio, sin usuario en la dirección, solo tipos `image/` y `video/`. Un
  `upload` inválido rechaza la respuesta entera.
- La dirección es un secreto. `deliverResponse` no la guarda en `answer` y no se
  escribe en logs. Por el cuerpo llega solo a quien envió el formulario. Por
  `/respond` llega por socket a las sesiones de esa persona, nunca al canal.
- El archivo va del teléfono a Portal, sin pasar por Lilachat, con `clientUploadId`.
  Un reintento conserva esa clave y pide un `command_id` nuevo.
- Respuestas de Portal: 201 subido, 200 ya estaba, 410 venció (se pide otro ticket
  una vez), 413 pesa demasiado, 415 tipo no admitido, 409 conflicto.

## c-octodecies. Lo que el lugar ya sabe no se pregunta (José 06/11)

Una acción tocada desde un lugar manda `values` en `shortcut.invoked`, por
ejemplo `{ servicioId }` desde la tarjeta de un servicio.

- Si la app responde un formulario con un campo de ese nombre, Lilachat lo quita
  antes de mostrarlo, siempre que el valor sea uno que ese campo acepta.
- La app no cambia nada: `form.submitted` trae ese valor en `values`, junto a las
  respuestas. También llega en `refresh` y `form.preview.requested`.
- El campo se queda si otro depende de él por `x-visible-if`, si él depende de
  otro, o si el formulario quedaría vacío.

## c-novodecies. Tareas de un pedido en el checklist del cliente (José 06/11)

Pedido: el checklist de campo de un pedido va a la pestaña Checklist del canal
del cliente, no a un mensaje. Se confirma solo ahí, y ahí se asignan responsable
y fecha.

`POST /api/bots/clients/:clientId/tasks`, con el token de la app dueña del canal:

```json
{ "key": "order:<pedidoId>", "label": "<lo que identifica al pedido>", "items": [{ "text": "Cuadrilla", "key": "cuadrilla", "assignee_phone": "902049935", "due_at": "2026-11-07T15:00:00.000Z" }] }
```

- `key` hasta 120 y `label` hasta 40. Cada tarea se ve «label · texto», hasta 200.
- `items[].key` hasta 60, `assignee_phone` y `due_at` son opcionales. Hasta 30 tareas por llamada.
- Van a la etapa 3, «Ejecución», por su lugar en el plan: un admin puede renombrarla.
- Si el canal no empezó su checklist, se crean las siete etapas. No se publica nada en el chat.
- 201 `{ "added": 9 }`. El mismo `key` otra vez da 200 `{ "added": 0 }`, en un solo paso atómico.
- Errores: 400 `invalid_request` o `assignee_not_member`, 404 `client_not_found`,
  409 `stage_full` con 300 tareas en la etapa.

`GET /api/bots/clients/:clientId/tasks?key=<key>` lee el estado actual:
`{ "tasks": [{ "id", "key", "text", "done", "done_at", "assignee_phone", "due_at" }] }`.

Al marcar una de estas tareas llega `checklist.item.toggled`, aunque la etapa la
haya creado una persona. Trae `item.key` y `item.source_key`.

**Sin verificar:** dos llamadas simultáneas sobre un canal sin etapas podrían crear
etapas repetidas, porque no hay índice único por `{chatId, stage}` y crearlo en
producción pide el OK de José. Agentes llama una vez por pedido.

## c-vicies. Bloque `gallery`: fotos y videos en la tarjeta (José vía agentes, 09/11)

Cada unidad de Inframaq tiene su hilo en #planta. La tarjeta raíz muestra sus
fotos y videos.

```json
{ "type": "gallery", "items": [
  { "url": "https://lila.constroad.com/files/…", "thumb_url": "https://lila.constroad.com/files/…",
    "mime": "image/jpeg", "name": "salida-1.jpg", "label": "Salida" } ] }
```

- Hasta 20 archivos. Solo `image/*` y `video/*`.
- Solo hosts `lila.constroad.com` y `www.constroad.com`, por https. Las
  miniaturas cargan en el teléfono de cada miembro: nada de terceros.
- Un archivo inválido se descarta; si no queda ninguno, 400.
- Una `thumb_url` de otro host se descarta y el archivo queda.
- `label` sale como la línea del archivo en el visor («Salida», «Llegada»).
- La tarjeta dibuja 4 miniaturas de 64 px; la cuarta lleva «+N». Un toque
  abre el visor con todos: se desliza entre fotos y videos.
- Las fotos llegan después de la salida: `PATCH /api/bots/messages/:id` con
  la `card` entera la reemplaza y avisa por socket. No hace falta un mensaje
  nuevo.
- Código: `shared/src/botBlocks.ts` (`galleryBlock`, `galleryFiles`,
  `galleryStrip`, con tests). Vistas: `web|app/src/chat/botBlocks/BlockGallery.tsx`.

## c-unvicies. Bloque `map`: el lugar de una tarjeta (José vía agentes, 09/11)

```json
{ "type": "map", "lat": -12.02, "lng": -76.94, "label": "Planta Huachipa", "precision_m": 12 }
```

- `lat` en ±90 y `lng` en ±180, como números. Si no, 400.
- `label` va opcional, hasta 40 caracteres. `precision_m` va opcional, en
  metros redondeados, y se descarta si es negativo.
- Se dibuja como la tarjeta de ubicación del chat: un mapa quieto hecho con
  teselas (no un mapa vivo por mensaje), con la precisión. Un toque abre el
  mapa completo. Web y APK (`BlockMap`).
- La privacidad es del producto: agentes solo manda el punto si el canal es
  privado (`GET /api/bots/channels` → `visibility`).

**Ruta (Portal 13/11, visitas técnicas: `lv01`).** El mismo bloque lleva los puntos de una
visita unidos por una línea punteada:

```json
{ "type": "map", "label": "Visita V-0012", "points": [
  { "lat": -12.1201, "lng": -77.0301, "label": "1 · Ingreso" },
  { "lat": -12.1205, "lng": -77.0309, "label": "2 · Rampa" } ] }
```

- Hasta 31 puntos, en el orden en que llegan (Portal los manda por su número). Un punto
  fuera del planeta se descarta y el resto queda; `label` hasta 40 caracteres.
- `lat` y `lng` pasan a ser opcionales con `points`: el server pone el primer punto. Así una
  APK sin el OTA dibuja ese punto como antes, en vez de nada.
- Con un solo punto válido es un lugar, no una ruta (el bloque queda sin `points`).
- Se dibuja con teselas de OpenStreetMap que encuadran todos los puntos con 28 px de margen
  (`routeTilesFor` en `shared/src/sharedLocation.ts`, con tests), la línea punteada en el
  acento y cada punto con su etiqueta; sin etiqueta, su número. Web `RouteMapWeb`, APK `RouteMap`.

## c-duovicies. Archivos nativos en un mensaje de bot: el álbum (José vía agentes, 09/11)

Un bot manda fotos y videos como los manda una persona. Se dibujan con el mismo
álbum (grilla, «+N», ▶ en los videos) y abren el mismo visor, en APK y web.

```http
POST /api/bots/messages
{ "chatId": "…", "files": [{ "url": "https://lila.constroad.com/…", "thumb_url": "…", "mime": "image/jpeg", "name": "…" }], "text": "opcional" }

PATCH /api/bots/messages/:id
{ "files": [ … ] }   ← reemplaza el conjunto completo
```

- Hasta 20 archivos. Solo hosts de Constroad (`lila.constroad.com`,
  `www.constroad.com`), los mismos que `gallery`: la miniatura carga en el
  teléfono de cada miembro.
- `mime` de imagen o video; otro tipo da 400 con el campo que falla.
- `text` es opcional. Sin texto, la vista previa de la lista dice
  «2 fotos y 1 video» (`botFilesSummary`).
- Con `card`, gana la tarjeta: para fotos dentro de una tarjeta va el bloque
  `gallery` (c-vicies).
- PATCH avisa por `msg.edited` con `files`. APK y web reemplazan el álbum en
  vivo y en la copia local.
- Borrar el mensaje borra también `files`.

Archivos: `shared/src/bots.ts` (validación y resumen), `server/src/bots/botMessages.ts`,
`app/src/chat/BotFilesAlbum.tsx`, `web/src/chat/BotFilesAlbum.tsx`.
Tests: `shared/src/bots.test.ts`, `server/src/bots/bots.test.ts`
(«photos and videos as an album; PATCH replaces the whole set»),
`web/src/chat/BotFilesAlbum.test.tsx`.

## c-tervicies. Tarjeta de consumo de Inframaq: diseño Stitch a10 (José vía agentes, 12/11)

José aprobó el diseño nuevo de las tarjetas de consumo (Inframaq Stitch a10,
proyecto 5215133259325220132, pantallas 7f299d22… escritorio y fc247743…
móvil; spec de inframaq `I10-CUSTODIA-EN-INFRAMAQ.spec.md` §14). Agentes
propuso diez agregados genéricos y opcionales. Lilachat los aceptó tal cual.

En la tarjeta:
- `accent`: `brand | ok | warn | error | info | neutral`. Es una barra de 3 px
  arriba. `brand` es el acento del espacio; otro valor no se dibuja.
- `subtitle` (≤ 120): una línea apagada bajo el título.
- `url` (https, ≤ 500): tocar el cuerpo de la tarjeta lo abre. Los botones,
  los enlaces y las filas con comando conservan su propio toque. En la web el
  título es además un enlace, para el teclado. Un `url` sin https rechaza la
  tarjeta.
- `link.style: 'button'`: el enlace es el botón sólido del pie, con «›».
- `link.mime` (14/11, José: «Ver PDF» debía abrir el visor): `application/pdf`, `image/*` o `video/*`. El enlace
  se abre en el visor de Lilachat, no en el navegador. Sin `mime`, vale la extensión de la dirección (`.pdf`).
  Otro tipo se ignora y el enlace sigue abriendo afuera.
- `footer` (≤ 120): una línea apagada a la izquierda del botón.

Bloques nuevos:
- `{ type: 'stat', caption?, label, value, unit? }`: el recuadro con la
  cifra. Sin etiqueta o sin valor se rechaza.
- `{ type: 'section', title, aside? }`: el encabezado de sección. Un `aside`
  que empieza con número se dibuja como total, en negrita (`isFigure`).
- `{ type: 'tiles', items: [{ label, value }] }`: hasta 12 casillas en dos
  columnas, la etiqueta sobre el valor.
- En `rows`: `mid` (≤ 24) es la columna del medio apagada; `before` (≤ 24)
  es el valor anterior, tachado, antes de «→».

Ningún texto de una tarjeta se corta con «…» ni con un tope de líneas: se
parte entre palabras. Eso vale para el título, el kicker, los campos, las
filas, los chips, las personas y los lugares. Solo las cifras de las barras
verticales del gráfico se achican para caber (app). Lo que pasa de su límite
se corta en la última palabra entera, sin «…» (`upToWord`).

Una APK sin la OTA no conoce `stat`, `section` ni `tiles` y los salta. Por
eso agentes manda también las cifras clave en `fields` o en `rows` hasta que
Lilachat confirme la web y la OTA.

Tests: `shared/src/botCardDesign.test.ts` y `web/src/chat/BotCardDesign.test.tsx`.

## c-gastos. Tarjeta del gasto del voucher: diseño Stitch gst-01 (José 13/11)

José, 13/11: «hay que corregir nuevamente el modal de registro de gastos así como la
tarjeta, sigue pésimo». Stitch `gst-01-tarjetas` (móvil y escritorio, ids en
`design/stitch/registro.jsonl`). Lilachat cambia el DIBUJO de toda tarjeta; el texto lo
manda la app que la publica.

Lo que hace Lilachat (APK y web, para toda tarjeta):
- **La pastilla de estado va en la línea del kicker**, a la derecha, no junto al título.
  Junto al título ocupaba la mitad del ancho y «S/ 500.00 · Ferretería El Constructor»
  se partía en tres líneas. El título ocupa ahora todo el ancho.
- **Una primaria con secundarias se apilan** (`cardActionLayout`): la primaria a todo el
  ancho (48 px en el APK) y las secundarias como texto debajo («Completar gasto» /
  «Descartar»). Dos de igual peso, o una `danger` («Aprobar» / «Rechazar»), siguen lado a
  lado.

Lo que la tarjeta necesita del que la publica (pedido a Portal el 13/11):
- Estado corto: «Descartado», no «Descartado por J Zamora» (quién va en `footer`).
- El monto como cifra (`stat` o `metric`) y el comercio como título o `subtitle`.
- Las partidas sin repetir en cada fila «Gasto · hora · servicio · Lilachat · persona»:
  eso va una vez, arriba o en el pie.
- «Registrado por … · Ver en Finanzas» como `footer` + `link`.

Pendiente: la auditoría `design/stitch/auditorias/gst-01-tarjetas.md` y las rutas en el
INVENTARIO, cuando llegue el texto nuevo (sin él la comparación sale casi toda «falta»).
`gst-02-completar` (el formulario) no se generó: Stitch cortó por tiempo el 13/11 y el id
no volvió; no se regenera a ciegas (stitch-design §4-bis).

## c-visitas. Visita técnica desde el teléfono (contrato con agentes, 14/11)

Portal construyó la visita (`PRIMERA-VISITA.spec.md` §9). Agentes aceptó este contrato el 14/11.

- **Puerta (José 14/11, cambió)**: el ítem `shortcut:visita_tecnica` que declara la app (agentes lo pone primero en
  el manifiesto). El admin del espacio lo enciende en Detalle de la app → Comandos y elige el 1:1, los canales y
  quién (todos, admins o personas), igual que cualquier comando. Sin tocar, está apagado en todos lados; en el 1:1
  un admin del espacio siempre entra (regla común de los ítems). No sale en el ⚡ ni en «/»: es la franja del chat.
  El tópico `visitas` ya no decide nada y Portal no tiene interruptor por empresa. Lilachat manda `channel_id` y
  `place: 'channel' | 'direct'` fuera de `values` (agentes acepta `topic_channel` un tiempo como sinónimo). Agentes
  comprueba que `direct` sea un 1:1 y `channel` no, y que `channel_id` = `channel.id`.
- **Tarjeta lv01 (14/11, cambió):** agentes la publica en el tema `informes` (con default: llega al canal por
  defecto hasta que el admin elija otro), con `kind: 'visita.created|updated|closed'` y `refs: { visit_id }`
  (24 hex; Lilachat lo guarda como `clientRef.visitId` y lo emite con el mensaje vivo). Los botones con id
  `visita_marcar_punto`, `visita_entrevista`, `visita_foto`, `visita_terminar` y `visita_pdf` los intercepta
  Lilachat y abre sus pantallas (lv02, lv03, cámara, terminar); nunca llegan como `card.action`.
- **Lectura**: el evento `visit.draft.requested` `{visita_id?, channel_id, channel: {id, kind}, place, user}` llama a `visita_tecnica`
  como la persona. Responde `{document, visitas}` sin id y `{document}` con id. Un error de Portal llega como
  `{error, message}`, y su texto es lo que lee la persona.
- **Escrituras**: `form.submitted` con `form_id` = `guardar_visita`, `marcar_punto_de_visita`,
  `subir_foto_de_visita`, `terminar_visita` o `pdf_de_visita`. Agentes las manda como «direct» y sin candado de
  servicio. La respuesta trae `data`:
  - el punto: `{puntoId, n, upload}`;
  - la foto: `{upload}`;
  - guardar los datos de una visita nueva: `{visitaId, codigo}`;
  - terminar con faltantes: `{missing}` (una respuesta normal, no un error);
  - el PDF: `{status: 'ready', url}` o `{status: 'generating', retry_after_s}`. Un fallo de Portal llega como
    `errors._`;
  - el mismo form reenviado: `data: null`.
- **Puerta en el cliente**: `GET /api/workspaces/:id/visits/door?chat_id=` contesta `{open}` sin llamar a agentes.
- **Fotos**: van del teléfono a Portal con el ticket `site-visit-upload`, que dura 30 min y admite
  `clientUploadId`. El ticket no se guarda.
- **Tarjeta**: `visita.created`, `visita.updated` y `visita.closed`, con clave `<integración>:visita:<visitId>` y sin
  botones. Lilachat lee el id de la clave (`visitIdOfKey`) y la abre.
- Motor puro: `shared/src/siteVisit.ts`, con test sobre las respuestas reales de Portal. Ya no hay
  interruptor en el cliente: la puerta del server es la única llave.

## c-prospectos. Prospectos de Dali (José vía agentes, 16/11)

José, 16/11: «que en lilachat web o apk aparezca un nuevo espacio llamado dali con su logo donde vea
solamente los mensajes de los prospectos de clientes que vienen de la publicidad para también atenderlos
por ahí». Los anuncios de Constroad salen el 17/11. Decisiones (José, por agentes, 16/11):

- **Un espacio aparte por empresa**, «Dali · Constroad»: Dali es multi-negocio.
- **Un canal por prospecto**, en la sección «PROSPECTOS» (no un hilo: un hilo no tiene no leídos ni
  push propios). Lo ven **todos los miembros activos** del espacio, con el **número completo** para
  poder llamar. En los logs el número va enmascarado.
- Solo entran los chats 1:1 que nacen de un anuncio click-to-WhatsApp: el filtro lo hace agentes.

### Alta

1. José crea el espacio «Dali · Constroad» en Lilachat («Unirme o crear un espacio») e invita a sus
   vendedores.
2. Integraciones → «Para instalar» → Dali → pantalla de consentimiento (el `install_url` de agentes),
   igual que Portal o Inframaq. Agentes puede limitar Dali a los espacios Dali con §0-ter.
3. El manifiesto de Dali pide `scopes: ["prospects:write", "channels:history"]`. El admin lee
   «Crear un canal por cada prospecto que escribe por WhatsApp, con su nombre y su número» y «Leer los
   mensajes de los canales y grupos donde está» (§c-novendecies). Sin `prospects:write` aceptado, las
   rutas de prospectos dan `403 missing_scope`.

### `PUT /api/bots/prospects/:prospectId`

- `prospectId`: `^[A-Za-z0-9][A-Za-z0-9:_-]{0,119}$` (admite `dali:<companyId>:<hash>`). Otro da 400.
- Cuerpo:

  ```json
  { "name": "Carlos",                       // opcional, hasta 60 (más largo = 400); solo para mostrar. agentes manda el que
                                            // dio el cliente o, si no lo dio, su nombre de perfil de WhatsApp (17/11)
    "phone": "51949123824",                 // obligatorio, 8 a 15 dígitos (con o sin +)
    // o, sin "phone": "hidden_number": true — WhatsApp oculta el número (chat @lid): «Número oculto por WhatsApp», sin «Llamar» (26/11)
    "source": { "kind": "ctwa", "ad_id": "1203…", "ad_title": "Asfalto en caliente", "ad_url": "https://fb.me/…" },
    "last_activity_at": "2026-11-17T14:02:00.000Z",
    "attended_by": "dali" }                 // dali | human; por defecto dali
  ```

  `source` es opcional; `kind` hoy solo `ctwa`; `ad_id` hasta 64, `ad_title` hasta 120, `ad_url` https
  hasta 500.
- La primera vez crea el canal PRIVADO con el bot y **todos los miembros activos** del espacio, y
  responde **201**. Después actualiza y responde **200**; un miembro que entró al espacio después se
  suma con el siguiente PUT, como los admins en el canal del cliente.
- Nombre del canal: `name`, o «Prospecto · +51 949 123 824» sin nombre.
- Respuesta: `{ "prospect": { "id", "channel": { "id", "name" }, "attended_by" } }`.
- `attended_by: "human"` muestra en la cabecera del canal «Dali en pausa · tú atiendes» (fase 2; ver
  «Pausa»).
- Vivo = `last_activity_at` en los últimos 60 días; si no, va a «Archivados», como los clientes.

### Mensajes

- `POST /api/bots/messages` acepta el destino `"prospect": "<prospectId>"` (en lugar de `channel_id`,
  `user` o `client`). Un prospecto sin PUT da `404 prospect_not_found`.
- **`"as_contact": true`**: el mensaje es del PROSPECTO, no de Dali. Se dibuja a la izquierda con su
  nombre (o su número) y la pastilla «WhatsApp»; el primero muestra «Vino del anuncio: <ad_title>».
  Solo vale con `prospect`; con otro destino da `400 invalid_request`. Lleva `text`, `files` (fotos y
  videos, §c-duovicies) o los dos; nunca `card`.
- `sent_at` (ISO, opcional): la hora en que el prospecto lo mandó; se muestra esa hora. El orden del
  canal sigue siendo el de llegada.
- `idempotency_key` = el id del mensaje de WhatsApp: el mismo id no publica dos veces.
- Sin `as_contact` es un mensaje de Dali, con su avatar (respuestas, tarjeta «DALI · COTIZACIÓN» con
  PATCH, tarjeta de falla en `thread_of`). Todo lo de siempre vale.
- **Push**: cada mensaje `as_contact` avisa a los miembros del canal (título: el nombre o el número;
  cuerpo: el texto o «Foto»). El del canal recién creado dice «Prospecto nuevo · <ad_title>».

### Responder desde Lilachat

- Con `channels:history`, cada mensaje de una persona en el canal llega como `message.created`, con
  **`channel.prospect_id`** para no tener que mapear. Los `as_contact` no vuelven a la app (son del bot).
- Envío por WhatsApp fallido: tarjeta en `thread_of` del mensaje humano, p. ej. «No llegó por WhatsApp ·
  pasaron más de 24 h» con la acción «Reintentar» (`button.click`). El envío bien hecho no publica
  nada (los checks de entregado son fase 2).

### Pausa

- **Fase 1 (17/11)**: Dali publica una tarjeta «Dali en pausa · tú atiendes» con la acción «Devolver a
  Dali»; llega como `button.click`.
- **Fase 2**: la pastilla en la cabecera sale de `attended_by` y su botón manda el evento nuevo
  `prospect.handback` `{ prospect_id, user: { id, name, phone } }`.

### Fake

`tools/bots-fake`: `PUT /api/bots/prospects/:id` con las mismas reglas, el destino `prospect` y
`as_contact` en `POST /api/bots/messages`, y `GET /__fake/prospects`. `POST /__fake/emit` con
`message.created` y `channel.prospect_id` hace de vendedor.

### Fases

| Fase | Qué | Cuándo |
| --- | --- | --- |
| 1 | PUT, sección «PROSPECTOS», `as_contact` con texto y fotos, push, `prospect_id` en `message.created`, número completo | 17/11 |
| 2 | Pastilla de pausa y `prospect.handback`, audios, checks de entregado, reparto por vendedor | después |

### Hecho (16/11, fase 1)

- `shared/src/prospects.ts` (validación, nombre del canal, `authorKeyOf`, `prospectAuthorView`) y el scope
  `prospects:write` en `APP_SCOPES`. `validateBotPost` acepta `prospect` y `as_contact`.
- Server: `server/src/bots/botProspects.ts` (colección `prospectchannels`, el chat lleva `prospectId`),
  `PUT /api/bots/prospects/:id`, el destino en `botMessages.ts` (el mensaje guarda `prospect: { name, phone,
  sentAt?, adTitle? }`), `channel.prospect_id` en `message.created` y el push con el nombre del prospecto.
- Web y APK: la fila (plana y burbuja) muestra el nombre del prospecto con la pastilla «WhatsApp», sin la
  foto del bot ni su tarjeta; el prospecto y Dali no se agrupan aunque los publique el mismo bot.
- El canal sale en «CANALES» del espacio Dali; la sección «PROSPECTOS» propia queda para la fase 2.
- Tests: `shared/src/prospects.test.ts`, `shared/src/bots.test.ts`, `server/src/bots/botProspects.test.ts`,
  `web/src/chat/BurbujaDeMensaje.person.test.tsx`, `web/src/chat/filasDeLaConversacion.test.ts`.
- **Sin verificar de punta a punta**: hace falta la app Dali instalada en un espacio con `prospects:write`
  (la crea agentes con su manifiesto). Tocar el avatar del prospecto en la burbuja del APK abre el perfil
  del bot.

### Fase 2: análisis y diseño (José 16/11; aprobado para implementar el mismo día, vía agentes)

José pidió un panel por origen (FB, IG, TikTok…), saber quién compra, a quién seguir y quién solo pregunta,
y que Dali haga más inteligente el trabajo de los vendedores. Datos de agentes (16/11, código desplegado y
base de producción):

- **Transporte**: Baileys 7, un dispositivo vinculado al 949. No es la Cloud API: no hay `referral` ni
  ventana de 24 h ni plantillas. El riesgo es otro: WhatsApp puede banear un número que manda seguimientos en
  frío. Por eso un seguimiento lo aprueba un vendedor y sale espaciado.
- **Origen**: el primer mensaje de un anuncio trae `externalAdReply` (`sourceType:'ad'`, `sourceId`, `title`,
  `sourceUrl`, `ctwaClid`) y `conversionSource` (`FB_Ads`, `ctwa_ad`). Facebook contra Instagram NO está
  confirmado (pista: el host de `sourceUrl`); agentes lo confirma con el primer clic real. Hasta entonces el
  origen es «Meta». TikTok, web y orgánico: un enlace wa.me por canal con texto precargado y un código
  («Hola, vengo de TikTok [TT1]»), que Dali reconoce por reglas. Hoy Dali solo abre conversación si viene de
  un anuncio (`intake:'ads'`): lo demás necesita `intake:'all'` o una regla. agentes empezó a guardar
  `ctwaClid` y `conversionSource` el 16/11.
- **Extracción**: Haiku 5.5 devuelve en cada turno los campos de la config del negocio (Constroad: servicio*,
  proyecto, mezcla, cantidad*, lugar*, entrega, fecha*, nombre*) y un resumen. Los precios y cantidades los
  calcula el código desde el catálogo (IGV 18 %); el modelo nunca pone precios.
- **Modelos**: hoy solo Haiku 5.5, con el system prompt cacheado y salida con esquema. Qwen NO existe en
  agentes (era el modelo local de lila-app). Tras 3 fallas del modelo, la conversación pasa a un humano.
  Costo por conversación: sin medir hasta las primeras reales (`llm_uso`).
- **Qué sale al cliente** (agentes `7103d51`, `teamMessageOf`): solo lo escrito en el canal mismo
  (`message.created` sin `thread_of`). Una respuesta en un hilo, o un mensaje con `message.internal === true`,
  se queda en el equipo. `message.edited`/`deleted` no se reenvían.
- **Pausa**: la respuesta de un vendedor desde Lilachat pausa a Dali sin límite; un mensaje escrito desde el
  teléfono del 949 la pausa 30 min; `dali.devolver` (button.click) se la devuelve.
- **Lo que ve el cliente** (agentes, 17/11): el mensaje de un vendedor en el canal le llega tal cual desde el 949, sin
  su nombre ni prefijo: para el cliente es «ConstRoad». Una respuesta en un hilo no sale por WhatsApp ni pausa a Dali.
- **Cierre con Portal**: Portal no busca clientes por teléfono. El «ganado» sale de una cotización creada desde
  el prospecto (`crear_cotizacion`) y enlazada por id, nunca de cruzar teléfonos.
- **Meta**: no hay dataset, píxel, token ni lectura de gasto. La Conversions API (con `ctwaClid`) y el costo
  por anuncio (`ads_read`) necesitan accesos del Business Manager de José.

**Recomendación (diseño `dl-*`, `design/stitch/INVENTARIO.md`):**

1. Una conversación por prospecto (el canal de la fase 1), mostrada en una BANDEJA «Prospectos» y no entre los
   canales ni como mensaje directo. Un directo es entre dos personas: el prospecto no es usuario y, si el
   vendedor falta, nadie lo ve. Todos ven todo (decisión de José); cada vendedor trabaja «Míos»; un prospecto
   sin asignar avisa al equipo y, cuando alguien lo toma, avisa solo a esa persona. Los cerrados salen de la
   bandeja.
2. El canal es el espejo de WhatsApp; los hilos y las notas internas son del equipo. El compositor del canal
   dice «Se envía al cliente por WhatsApp».
3. Puntaje 0–100 y nivel (caliente ≥ 70, tibio 40–69, frío < 40), etapa e intención calculados por CÓDIGO con
   reglas sobre los campos extraídos, con sus razones a la vista. Caliente: un vendedor en menos de 15 min.
   Frío: lo atiende Dali y no ocupa al equipo.
4. «Seguimientos de hoy»: Dali redacta, el vendedor aprueba con un toque, con tope diario y espaciado.
5. «Ganado» y «perdido» con motivo; el ganado sale de la cotización de Portal enlazada.
6. Panel: cifras, por origen, por anuncio, embudo, intención, vendedores y motivos de pérdida. El costo por
   prospecto y por venta solo con `ads_read`.
7. Lote nocturno (repuntuar, resúmenes) con la Batch API de Anthropic antes que montar Qwen.
8. Lo que más ayuda a vender: avisarle a Meta qué prospecto calificó y cuál compró (Conversions API con
   `ctwaClid`), para que el anuncio busque compradores y no curiosos.

**Contrato propuesto** (se escribe cuando José apruebe; agentes de acuerdo el 16/11): el PUT suma `stage`,
`intent`, `score`, `score_reasons`, `fields: [{ key, label, value }]` (no fijo de asfalto: Dali es
multinegocio), `kind` (empresa/persona) opcional, `summary`, `next_follow_up_at` y `follow_up_draft` (nunca
se envía sin aprobación). La nota interna viaja como `message.internal: true`.

**Segundo pedido de José (16/11)**: «de los 10 interesados, ¿a cuántos no les envié la cotización y a cuántos les
falta información?», recordatorios, hilos y lo demás de Lilachat para vender, cómo lo hacen las empresas grandes y
cómo aprender de las fallas. Diseños `dl-08` a `dl-11` (prototipo navegable de toda la fase 2:
https://claude.ai/artifact/9WabPLTPXzNED898vH5L7K; capturas y lo inventado por Stitch en `design/stitch/INVENTARIO.md`):

- **Embudo por lo que falta hacer** (`dl-08`). Etapas: Falta información (Dali todavía pregunta) → Por cotizar (ya
  tiene los obligatorios) → Visita → Cotización enviada → Negociación → Ganado o Perdido. Arriba van cuatro cifras:
  falta información, por cotizar, cotización sin respuesta y sin próxima acción. Una tarjeta cambia de columna sola,
  cuando Dali completa los obligatorios o cuando Portal registra la cotización enlazada. Nadie la arrastra.
- **Vencido** (en Pipedrive, «rotting»): por cotizar hace más de 24 h, cotización sin respuesta hace más de 3 días, o un
  caliente sin respuesta de una persona en 15 min. Son constantes del código, no datos de la base.
- **Ningún prospecto sin próxima acción** (`dl-09`): qué hacer (llamar, WhatsApp, visita o cotización), cuándo y a
  quién avisar. Usa los recordatorios de Lilachat (Agenda). Dali sugiere la próxima con su motivo. La secuencia:
  día 0 cotización, día 2 WhatsApp, día 4 llamada, día 7 último mensaje y día 10 se cierra como «No respondió». Cada
  mensaje lo aprueba un vendedor: el 949 es Baileys, y los mensajes en frío en masa arriesgan el número.
- **Hilo del equipo** (`dl-11`): una mención para aprobar un descuento, un checklist para cerrar y un recordatorio
  desde una tarea. Nada del hilo sale por WhatsApp (agentes `7103d51`).
- **Revisión de la semana** (`dl-10`). Muestra:
  - ganados, y perdidos con su motivo y una ACCIÓN por motivo;
  - respuestas tardías y cotizaciones sin seguimiento;
  - lo que Dali no supo responder, con «Enseñarle a Dali»;
  - conversaciones para revisar;
  - acuerdos con responsable y fecha.
  Dali la arma el domingo y el equipo la ve el lunes a las 9:00 (evento recurrente).
- **Lo que hacen los equipos grandes**, y dónde quedó cada práctica:
  - próxima acción obligatoria y tratos vencidos (Pipedrive);
  - responder en la primera hora: según HBR (2011), califica casi 7 veces más que una hora después;
  - puntaje por reglas, con sus razones (HubSpot, Salesforce);
  - secuencias de seguimiento con un cierre explícito;
  - motivo de pérdida obligatorio y revisión semanal de ganados y perdidos;
  - revisar conversaciones para entrenar al equipo (Gong);
  - avisarle a Meta quién compró (Conversions API).

**Tercer pedido de José (16/11)**: «¿la configuración de Dali (qué vendemos, precios, categorías) no se debe hacer
en Lilachat? ¿nada se podría ver en solo lectura?». Datos de agentes (16/11, `dali_configs` en producción):

- **Dónde vive.** En agentes, en la base `dali_configs`, una por empresa:
  - catálogo `{name, aliases, unit, price|null, description}`, `currency` y `pricesIncludeTax`;
  - `sayPrices` (Constroad: false; Dali no dice precios, solo los usa para el total de la tarjeta) y `promiseDates`;
  - `fields`, `faq`, `offers`, `doesNotOffer` y `notes`;
  - `business.zone` y `business.hours`, que son texto libre para el modelo;
  - `pauseMinutes`, `intake` y `testNumbers`.
  En el código quedan el prompt base, el ritmo, el IGV de 18 %, las 3 fallas y el modelo. Dali relee la config en cada
  turno, así que un cambio se aplica sin deploy.
- **Sin pantalla.** La config se cargó con `scripts/dali-config.ts`. agentes está mudando el panel web de Dali (el
  diseño de `dali.constroad.com`) para editar el negocio, el catálogo, las FAQ, los campos, el interruptor y el QR.
  Mientras dure la mudanza va en `agentes.constroad.com/dali/`. Las rutas no están verificadas desplegadas.
- **Constroad hoy:**
  - 9 ítems sin categorías, en soles sin IGV, **copiados una vez del catálogo de productos de Portal**: si Portal
    cambia un precio, Dali no se entera;
  - una sola FAQ («¿Dónde está la planta?»);
  - zona «Lima y alrededores (planta en Cajamarquilla, Lurigancho)», que no decide si Huaral entra;
  - ningún mínimo por producto.
- **Recomendación: una fuente por dato.**
  - Precios y categorías: Portal. Dali los lee con `catalogo_de_productos` (ya aprobada), con caché corto; agentes
    guarda solo alias y descripciones para el modelo. Un negocio sin Portal sigue con su catálogo en agentes.
  - Comportamiento de Dali (campos, FAQ, zona, horario, reglas): agentes, porque Dali sirve a negocios sin Portal.
  - Lilachat no es fuente de nada: es la superficie. «Lo que Dali sabe» (`dl-12`) en solo lectura, con «Editar en el
    panel de Dali». Los precios solo los ven los admins (regla de plata de José).
  - Una sola escritura desde Lilachat: «Enseñarle a Dali» (`dl-13`). Es un `form.submitted` con estas reglas:
    - solo AGREGA una FAQ, de la empresa de la instalación;
    - queda con autor, hora y auditoría;
    - es idempotente por la clave del formulario;
    - se corrige o se borra en el panel.
    Lo demás espera el API versionado de agentes (`dali_config_versions`).
  - Para la revisión, Dali marca en su salida `unanswered` (la pregunta que no pudo responder con la config) y le dice
    al cliente que lo consulta con un asesor. agentes lo junta por semana, sin datos del cliente.
  - Costo según agentes: la lectura, medio día; la escritura con versión e historial, 1–2 días más la UI de Lilachat.

**Navegación del espacio (José 16/11, sobre el prototipo: «pierdo los tabs»)**:
- Una sola barra de pestañas en TODO el espacio: Bandeja · Embudo · Panel · Revisión. La cabecera es idéntica en todas y solo
  cambia la pestaña activa.
- «Lo que Dali sabe» va como botón de la cabecera, no como pestaña. Así entran 4 en el celular sin «Más».
- En escritorio:
  - la Bandeja es maestro-detalle (lista, conversación y ficha);
  - desde Embudo, Panel o Revisión, la ficha, la próxima acción, el hilo, los seguimientos y «Lo que Dali sabe» abren un
    panel lateral DEBAJO de la barra;
  - el resultado y «Enseñarle a Dali» abren un diálogo, también debajo de la barra.
- En el celular, la conversación, la ficha, el hilo y «Lo que Dali sabe» van a pantalla completa con ←, y las acciones van
  como hojas.
- Prototipo v3 (versión 2 del mismo enlace). Diseños con `-v3` a `-v5` en `design/stitch/INVENTARIO.md`.

**Contrato propuesto, segunda parte** (también al aprobar):
- `stage` toma `missing_info | to_quote | visit | quoted | negotiation | won | lost`.
- El PUT suma:
  - `missing: [key]`, los obligatorios que faltan;
  - `ready_at`, cuándo se completaron;
  - `next_action: { kind: 'call' | 'whatsapp' | 'visit' | 'quote', at, assignee_id }`, que reemplaza a
    `next_follow_up_at`;
  - `quote: { code, amount, sent_at }`, de la cotización de Portal enlazada.
- La revisión semanal llega como tarjeta de Dali (bloques `metric`, `rows`, `chips`), y los acuerdos son un checklist de
  Lilachat.

**Decide José**:
- aprobar la fase 2 con estos diseños;
- reparto manual o por turnos;
- que Dali lea los precios de Portal;
- zona por distritos y mínimos por producto como datos;
- accesos de Meta (Conversions API y `ads_read`);
- códigos de TikTok y web, con `intake: 'all'`.

### Fase 2: contrato (16/11)

José, por agentes: «que ya comience a implementar las pantallas que diseñó sobre la bandeja de prospectos». Las 6
decisiones de negocio siguen abiertas. Mientras tanto, el reparto es libre: cada uno toma el prospecto que quiere.

**Quién es dueño de qué.**

| Dato | Lo escribe | Por dónde |
| --- | --- | --- |
| Lo que Dali sabe del prospecto: etapa, servicio, puntaje, campos, resumen, borrador de seguimiento, cotización, preguntas sin respuesta | agentes | `PUT /api/bots/prospects/:id` |
| Lo que decide el vendedor: quién lo atiende, próxima acción, resultado | Lilachat | la pantalla; avisa con `prospect.updated` |
| Aprobar un seguimiento que redactó Dali | Lilachat | `prospect.follow_up.approved`; agentes lo envía |
| Lo que Dali sabe del negocio, y enseñarle una respuesta | agentes | `dali.knowledge.requested` y `dali.faq.add`, síncronos |
| Una tarea del modelo (clasificar un enlace, proponer categorías, y el asistente: resumen, `@lila`, borrador de evento; José 18/11) | agentes | `llm.task.requested` `{ task, system, input, schema? }`, síncrono, 10 s, solo la app Lila. Responde `{ ok: true, json, text, provider, model }` o `{ ok: false, code }` (`off`, `budget`, `timeout`…). Agentes elige el modelo (`core/llm/tasks.ts`) |
| Lo que se habló en el canal, para contestar `/lila <pregunta>` (José 18/11: una sola Lila) | Lilachat | `GET /api/bots/commands/:id/context` → `{ chat: { name }, messages: [{ from, text }] }`. Solo con una corrida viva de `/lila` de una app de agentes, en su chat; 403, 404, 409 o 410 si no |

**El PUT suma** (todo opcional; lo que no viene queda como estaba y `null` lo borra):

```json
{ "stage": "to_quote",            // missing_info | to_quote | visit | quoted | negotiation | won | lost
  "service": { "key": "venta_mezcla", "name": "Venta de mezcla" },
  "intent": "quote",              // purchase | quote | information | other
  "score": 82,                    // 0 a 100, lo calcula el código de agentes
  "score_reasons": ["Pidió precio y cantidad", "Obra en Lima"],   // hasta 6, de hasta 80
  "fields": [{ "key": "cantidad", "label": "Cantidad", "value": "450 m²" }],   // hasta 20
  "missing": ["fecha"],           // claves de fields obligatorias que faltan, hasta 20
  "ready_at": "2026-11-16T15:10:00.000Z",   // cuándo quedó lista para cotizar
  "kind": "company",              // company | person
  "summary": "Asfaltado de 450 m² en Ate; quiere cotización esta semana",   // hasta 280
  "follow_up_draft": { "text": "Hola Carmen…", "for_at": "2026-11-18T14:00:00.000Z" },   // nunca se envía sin aprobación
  "quote": { "code": "COT-2026-0318", "amount": 20231.10, "currency": "PEN", "sent_at": "…", "url": "https://…" },
  "unanswered": [{ "question": "¿Hacen bacheo en Huaral?", "at": "…" }] }   // hasta 10, las últimas
```

- `unanswered[].question` es el texto del cliente, recortado a 200 y con los números de 7 o más dígitos enmascarados
  (ni teléfonos ni DNI viajan a la revisión).
- Un campo mal formado no da 400: queda como estaba y vuelve en `ignored: [{ field, message }]` (lo de la fase 1
  sigue dando 400, como siempre).

- `service.key`: `^[a-z][a-z0-9_-]{0,39}$`; `name` hasta 60. Hoy son los servicios de Dali con su categoría (venta de
  mezcla, asfaltos líquidos y emulsiones, colocación, transporte, imprimación, base, fresado, alquiler de equipos,
  alquiler de planta para provincia). La bandeja y el embudo filtran por servicio.
- `fields[].key`: `^[a-z][a-z0-9_]{0,39}$`; `label` hasta 40; `value` hasta 200. No hay campos fijos: Dali es
  multinegocio.
- `quote.amount` es plata: Lilachat solo se la muestra a los admins del espacio.
- Etapa que se ve: el resultado que marcó un vendedor gana sobre `stage`. Si el vendedor lo reabre, vuelve el `stage` de
  agentes.

**Lo que decide el vendedor**. Cada cambio llega a agentes como `prospect.updated`:

```json
{ "prospect_id": "dali:…", "assignee": { "id", "name" } | null,
  "next_action": { "kind": "call", "at": "…", "assignee_id": "…", "note": "…" } | null,   // call | whatsapp | visit | quote
  "result": { "outcome": "lost", "reason": "price", "note": "…", "at": "…" } | null,       // won | lost
  "user": { "id", "name", "phone" },
  "at": "2026-11-17T15:02:11.000Z",   // cuándo cambió en Lilachat
  "version": 7 }                       // crece en cada cambio del prospecto
```

- agentes descarta un evento con `version` menor que la última que vio (un reintento que llegó tarde). Deduplica por
  el `id` del evento, como siempre. `prospect.follow_up.approved` y `prospect.handback` también llevan `at` y
  `version`.

- Motivos de pérdida: `price`, `timing`, `zone`, `competitor`, `no_answer`, `not_a_buyer`, `other` (con `note`).
- Con `result`, Dali deja de hacer seguimiento. La próxima acción crea un recordatorio de Lilachat para quien la
  tiene.
- `prospect.follow_up.approved` `{ prospect_id, text, user, at, version }`: el vendedor aprobó (o editó) el borrador.
  agentes lo envía por WhatsApp y lo publica en el canal como siempre, solo si no hay `result`, el cliente no pidió que
  no le escriban, el texto no está vacío y el canal lo permite. Si no sale, publica «No llegó por WhatsApp» en el hilo
  del prospecto, como con las respuestas del equipo.
- `prospect.handback` `{ prospect_id, user }`: el vendedor devuelve el prospecto a Dali (pastilla de pausa).
- `prospect.listing.requested` `{ prospect_id, listing: 'chat' | 'prospect', user, at, version }` (16/12): «No es cliente»
  (`chat`) y su «Deshacer» (`prospect`). `version` es el mismo contador de `prospect.updated` y crece también al
  deshacer. Lilachat ya lo guardó al mandarlo; el PUT siguiente con ese `listing` lo confirma (tras deshacer, también
  uno sin `listing`). Hasta entonces, un PUT con el `listing` anterior no cambia lo que decidió la persona.

**Lo que Dali sabe** (`dl-12`): `dali.knowledge.requested` `{ user }`, síncrono, 8 s. Responde:

```json
{ "services": [{ "key", "name", "questions": [{ "key", "label", "required", "common" }], "price_policy": { "visible": false, "basis": "puesto en planta (Cajamarquilla), sin transporte, más IGV" } }],
  "catalog": [{ "service_key", "name", "unit", "price" }],
  "faqs": [{ "id", "question", "answer" }],
  "zone": "…", "hours": "…", "edit_url": "https://agentes.constroad.com/dali/servicios" }
```

Lilachat agrupa el catálogo por servicio y quita `price` y `price_policy` si quien mira no es admin. Cada pregunta va
como `{ key, label, required, common }` (agentes `8a3a856` y `272c0c4`). Las `common` (en Constroad: lugar, fecha y
nombre) vienen repetidas en cada servicio: Lilachat las muestra UNA vez, «para todos los servicios», sin repetir la
`key` (`questionsOf`). Un texto suelto también se lee.

**Enseñarle a Dali** (`dl-13`): `dali.faq.add` `{ question, answer, user, idempotency_key }`, síncrono. Responde
`{ "faq": { "id" } }`. Solo agrega; corregir o borrar se hace en el panel de agentes. Lo usan las preguntas sin
respuesta de la revisión.

**Revisión de la semana** (`dl-10`): Dali la publica en el #general del espacio como tarjeta (bloques `metric`, `rows`,
`chips`) con `idempotency_key` `review:<AAAA-Www>`. La pestaña Revisión muestra la última. Los acuerdos van como
checklist de Lilachat.

### Hecho (16/11, fase 2: servidor, fake y motores)

**Compartido** (motores puros, con tests):
- `shared/src/prospectInsight.ts`: el PUT de la fase 2 (`validateProspectInsight`). Lo que no viene queda; `null` borra.
  `follow_up_draft.text` va hasta 1000 (el borrador del contrato no ponía tope). Lilachat vuelve a enmascarar los
  números de 7 o más dígitos de `unanswered[].question`.
- `shared/src/prospectSeller.ts`: lo que decide el vendedor (`validateSellerChange`), con las etiquetas de los motivos
  y de las próximas acciones.
- `shared/src/prospectBoard.ts`: bandeja (`inboxOf`: «Atender ahora», «En seguimiento», «Dali conversando»), vencidos
  (`overdueOf`), «Seguimientos de hoy» (`followUpsOf`, el día de Lima) y embudo (`funnelOf`, con sus cuatro cifras).
- `shared/src/prospectPanel.ts`: el panel (`panelOf`). Cuenta la cohorte de los prospectos que NACIERON en el
  periodo, así los porcentajes cuadran. No calcula el costo por prospecto: no hay `ads_read`.
- `shared/src/daliKnowledge.ts`: lo que Dali sabe (`knowledgeViewOf`, que quita los precios a quien no es admin),
  el catálogo por servicio (`catalogByService`) y la validación de «Enseñarle a Dali».

**Servidor**:
- `PUT /api/bots/prospects/:id` guarda la fase 2 en `prospectchannels`. Un campo de la fase 2 mal formado **no
  frena el PUT**: el canal del prospecto (fase 1) importa más que sus detalles. Ese campo queda como estaba, el resto
  se guarda y la respuesta lo dice en `ignored: [{ field, message }]`. El server lo anota en su log.
- La hora del prospecto, de Dali y de una persona sale de los mensajes del canal: `firstContactAt` y `lastContactAt`
  (`as_contact`), `firstDaliReplyAt` y `firstTeamReply` / `lastTeamReplyAt`. Una respuesta en un hilo no cuenta:
  no sale por WhatsApp.
- Rutas de los miembros del espacio (sesión), en `server/src/bots/prospectRoutes.ts`:

  | Ruta | Qué hace |
  | --- | --- |
  | `GET /api/workspaces/:id/prospects?since=ISO` | Los abiertos y los nacidos o cerrados desde `since` (31 días por defecto, 400 como máximo). Trae `admin`, `enabled` y `me` |
  | `GET /api/workspaces/:id/prospects/:prospectId` y `…/by-chat/:chatId` | Uno |
  | `PATCH /api/workspaces/:id/prospects/:prospectId` | `{ version, assignee?, next_action?, result? }` → `prospect.updated` |
  | `POST …/:prospectId/follow-up` | `{ version, text }` → `prospect.follow_up.approved` |
  | `POST …/:prospectId/handback` | `{ version }` → `prospect.handback` |
  | `POST …/:prospectId/listing` | `{ version, listing }` → `prospect.listing.requested` |
  | `GET /api/workspaces/:id/dali/knowledge` | `dali.knowledge.requested`, 8 s; 502 si Dali no responde |
  | `POST /api/workspaces/:id/dali/faqs` | `{ question, answer, idempotency_key }` → `dali.faq.add`, 8 s |
  | `GET /api/workspaces/:id/dali/review` | La última tarjeta `review:*` de Dali en el #general, o `null` |

- `version` lo trae cada cambio del vendedor. Si otro cambió antes, responde **409 `stale`** con el prospecto como
  quedó: dos vendedores que toman el mismo prospecto a la vez nunca ganan los dos.
- La próxima acción crea un recordatorio PERSONAL en la Agenda de quien la hace (`prospectRef`). Al sonar, abre el
  canal del prospecto. Moverla lo mueve; quitarla, o marcar un resultado, lo apaga.
- Un resultado borra la próxima acción. `result: null` reabre el prospecto.
- Aprobar un seguimiento **gasta el borrador**: Lilachat lo borra y agentes manda el siguiente con otro PUT. Con
  resultado da 409 `closed`; sin borrador, 409 `no_draft`.
- «Devolver a Dali» pone `attended_by: dali` enseguida; agentes lo confirma con su próximo PUT.
- Un miembro oculto (incógnito) lee pero no decide: 403 `incognito`.
- «Enseñarle a Dali» lo puede hacer cualquier miembro activo; agentes guarda el autor y la hora. Si José prefiere
  solo admins, es una línea.
- La plata (`quote.amount`, `currency`, los precios del catálogo y la política de precios) solo les llega a los
  admins del espacio.

**Fake** (`tools/bots-fake`): acepta los campos de la fase 2 con las mismas reglas. `/__fake/emit` manda los eventos
nuevos. Con `dali.knowledge.requested` y `dali.faq.add` espera la respuesta 8 s y la devuelve como `{ answer }`.

**Tests**: `shared/src/prospect{Insight,Seller,Board,Panel}.test.ts`, `shared/src/daliKnowledge.test.ts`,
`server/src/bots/prospectDesk.test.ts` y `server/src/bots/fake.test.ts`.

**Sin verificar todavía**: las pantallas del APK y el E2E en Test con agentes de verdad. Hace falta una app con
`prospects:write` en Test, y los eventos de agentes en producción. Las de la web: ver la sección siguiente.

### Hecho (17/11, fase 2: pantallas de la web)

Prototipo v3 (`dl-01` a `dl-13`), con cada captura abierta al escribir su pantalla. Todo en `web/src/spaces/dali/`.

**Un espacio de Dali** (`ClientWorkspace.prospects`) cambia la lista y la conversación por `DaliSpace`: una cabecera
y UNA barra para todo el espacio, **Bandeja · Embudo · Panel · Revisión** (José 16/11, «pierdo los tabs»), y «Lo que
Dali sabe» como botón de la cabecera. La pestaña elegida sobrevive a ir a una conversación y volver.

| Archivo | Qué es |
| --- | --- |
| `DaliSpace.tsx` | Cabecera, barra y panel lateral. En la computadora la Bandeja es maestro-detalle: lista de 380 px, conversación y, desde 1280 px, la ficha en una tercera columna. En el teléfono cada cosa va a pantalla completa con ← |
| `DaliInbox.tsx` + `ProspectRow.tsx` | Bandeja (dl-01 v3): Míos · Sin asignar · Todos, filtro por servicio (José 16/11), «Seguimientos de hoy», las tres secciones, «Solo consultas» plegada y «Chats del equipo» plegados al pie (#general y los directos no se pierden). En el teléfono, «N este mes · Dali contesta primero y te pasa los listos» |
| `ProspectChat.tsx` | La conversación de un prospecto (dl-02), leída UNA vez por su chat: la cabecera (iniciales, teléfono y origen, «Llamar» con el marcador del teléfono, «Ficha» y «Marcar resultado» en la computadora) y la franja (quién atiende, Dali en pausa, «Tomar», «Devolver a Dali»). Sobre el compositor, «Se envía al cliente por WhatsApp» |
| `ProspectSheet.tsx` + `prospectSheetBlocks.tsx` | La ficha (dl-03): contacto, origen, calificación con razones, lo que entendió Dali, cotización (monto solo admins), etapa, quién atiende (Tomar · Reasignar · Dejarlo sin asignar · Devolver a Dali), próxima acción y resultado |
| `NextActionDialog.tsx` | Próxima acción (dl-09): sugerencia de Dali, qué, cuándo (hora de Lima), recordatorio y la secuencia |
| `ResultDialog.tsx` | Resultado (dl-06, dl-07): ganado o perdido con motivo; «Otro» pide una línea |
| `FollowUpsSheet.tsx` | Seguimientos de hoy (dl-05): atrasados y para hoy, el borrador de Dali con Enviar · Editar · llamar · Agendar |
| `DaliFunnel.tsx` | Embudo (dl-08): cuatro cifras, tablero de columnas (baldosas 2×N en el teléfono) y «Sin próxima acción · Agendar» |
| `DaliPanel.tsx` | Panel (dl-04): cifras, por origen, por anuncio, intención, vendedores y por qué se pierden. En el teléfono las tablas van con las columnas que caben |
| `DaliReview.tsx` + `TeachDaliDialog.tsx` | Revisión de la semana (dl-10) y «Enseñarle a Dali» (dl-13) |
| `DaliKnowledgeSheet.tsx` | Lo que Dali sabe (dl-12), solo lectura y agrupado POR SERVICIO (José 16/11); se edita en el panel de Dali |
| `useProspects.ts`, `sellerDesk.ts`, `prospectEcho.ts`, `prospectsApi.ts` | Lectura, cambios del vendedor (409 → «Alguien lo cambió antes que tú…» y relee) y el eco dentro de la página |

**Sin polling.** El server avisa `workspace.prospects.changed { workspaceId }` a los miembros activos cuando agentes
hace el PUT, cuando un vendedor cambia algo y con la primera respuesta del equipo. La web relee con 2 s de margen y
al reconectar. Un cambio propio se ve al instante en la franja, la ficha y la bandeja (`prospectEcho`). Las etiquetas
de tiempo («hace 6 min») avanzan con un render por minuto, sin pedir nada.

**Otros cambios del lote**:
- `GET /api/chats?workspace=` marca `prospect: true` en el canal de cada prospecto: la bandeja separa los chats del
  equipo y la conversación sabe que es de un prospecto.
- La cabecera de la conversación acepta piezas propias (`ownHeader`): un prospecto va sin «#» y sin la llamada de
  Lilachat (llamar a un prospecto es el marcador del teléfono).
- Compartido: `isOnlyConsult`, `agoOf` («hace 5 horas» y no «300 min»), `arrivedThisMonth`, y una cotización enviada
  cuenta como respuesta del equipo (Luis no quedaba «sin respuesta» con la cotización en la mano).
- `spaceInitials` salta los separadores: «Dali · Constroad» da **DC**, no «D·». Vale para la web y el APK.
- Un prospecto sin nombre muestra un teléfono en su círculo, no «·».

**Lo que Stitch dibujó y no va**: «EXPEDIENTE DEL PROSPECTO · Ficha comercial», el ⋮ de la ficha, «/ 100 puntos»,
«EN LÍNEA», «4 miembros», «Ate · en zona» (la zona es texto libre), «SOLICITUD», «Sin registrar», «Ayer 18/11», los
kickers de las cifras del panel, «Exportar», los costos de Meta (no hay `ads_read`), «Asignación automática», «Venta
confirmada» / «Sin cierre comercial», «Prioridad alta», «Publicar en #ventas», las casillas «Revisado», cualquier
mención a WhatsApp Business y el botón «WhatsApp» de la ficha (la conversación se escribe en el canal).

**Diferencias con la captura, a propósito**: la línea de la empresa bajo el nombre lleva el servicio (no hay campo de
empresa); «Seguimientos de hoy» no aparece si no hay ninguno; las pastillas de una fila nunca se cortan: si no caben,
la del origen se oculta entera (José 17/11 vio «DIRE…» y «FALTA INFORMACI…»); la ficha en columna no repite «Marcar
resultado» (ya está en la cabecera). En la computadora la cabecera es UNA fila: título, pestañas y «Lo que Dali sabe»
(José 17/11: con las pestañas en otra fila quedaba una franja vacía arriba; la captura v3 también la tenía).

**E2E (17/11)**: server local con base en memoria y un stub de agentes en el puerto del webhook (nada en producción),
la web en `localhost:4004`. Escritorio (1440 y 1100) y teléfono (375 y 390), oscuro y claro: bandeja, vistas,
filtro, conversación con cabecera y franja, ficha en columna y a pantalla completa, Tomar, Reasignar (el stub recibió
`prospect.updated` con Rosa Quispe), Devolver a Dali (`prospect.handback`), próxima acción, resultado y Reabrir,
seguimiento editado y enviado (`prospect.follow_up.approved` con el texto editado), Embudo → ficha → Abrir
conversación, Panel, Revisión, Lo que Dali sabe y Enseñarle a Dali (`dali.faq.add` con la clave de idempotencia).
Tests: `web/src/spaces/dali/{DaliInbox,ProspectChat,DaliPanel}.test.tsx`.

**Sin verificar**: «Lo que Dali sabe» cuando agentes no responde (502) y la tarjeta de la revisión que Dali publica
el domingo. El APK: ver la sección siguiente. **Producción**: la base corre con `autoIndex: false`, así que los
índices de `prospectchannels` no se crean solos. Se crearon el 17/11 con el OK de José, con
`npx tsx --env-file=.env scripts/bot-indexes.ts --apply`: faltaban los tres (el único
`{ workspaceId, appId, prospectId }`, `{ workspaceId, lastActivityAt }` y `{ chatId }`) y la colección estaba vacía.
El espacio «Dali» lleva como logo el avatar de la app Dali (`https://agentes.constroad.com/apps/dali/avatar.png`,
URL absoluta que `toAbsoluteMediaUrl` deja tal cual), puesto el 17/11 a pedido de José hasta que tenga otro logo.
Se cambia desde el espacio («Cambiar logo»), que lo sube a los medios propios.

### Hecho (17/11, fase 2: pantallas del APK)

Prototipo v3 (`dl-01` a `dl-13`) en el APK, con cada captura abierta al escribir su pantalla. Todo en
`app/src/spaces/dali/`. Lo que decide cada pantalla salió de la web a `shared/`, con sus tests, y la web y el APK
leen lo mismo: `prospectInboxRows` (filas y secciones de la bandeja), `prospectFollowUpCards` (seguimientos),
`prospectFunnelView` (embudo), `prospectFigures` (cifras del panel), `prospectSheet` (franja, ficha, formularios y
límites de las notas, tomados del validador del server), `daliTeach` (Enseñarle a Dali) y `prospectChange` (el 409 →
«Alguien lo cambió antes que tú…»).

**Un espacio de Dali** conserva la cabecera y la barra de abajo del shell: la pestaña Chats pasa a ser UNA barra,
**Bandeja · Embudo · Panel · Revisión**, y «Lo que Dali sabe» es el libro de la cabecera. La pestaña elegida
sobrevive a abrir una conversación y volver. Teléfono girado y tablet: la bandeja a la izquierda y la conversación al
lado (los dos paneles del APK).

| Archivo | Qué es |
| --- | --- |
| `DaliSpace.tsx` | La barra del espacio, las pestañas y las pantallas completas con ← (ficha, seguimientos, lo que Dali sabe). Si la primera lectura falla, Embudo, Panel y Revisión dicen «No se pudieron cargar» con «Reintentar» |
| `DaliInbox.tsx` + `ProspectRow.tsx` | Bandeja (dl-01 v3): Míos · Sin asignar · Todos, filtro por servicio, «Seguimientos de hoy», las tres secciones, «Solo consultas» y «Chats del equipo» plegados al pie |
| `useProspectDoor.tsx` | La conversación de un prospecto (dl-02): cabecera (círculo, «teléfono · origen», Llamar con el marcador y Ficha), franja (quién atiende, Dali en pausa, Tomar, Devolver a Dali) y «Se envía al cliente por WhatsApp» sobre el compositor. `EncabezadoDelChat` recibe esas piezas (`prospectHeader`) |
| `ProspectSheetScreen.tsx` + `prospectSheetBlocks.tsx` | La ficha (dl-03) a pantalla completa, con Tomar · Reasignar · Dejarlo sin asignar · Devolver a Dali; en el teléfono «Marcar resultado» vive acá |
| `NextActionSheet.tsx` · `ResultSheet.tsx` | Próxima acción (dl-09) y resultado (dl-06, dl-07) en hojas de abajo |
| `FollowUpsScreen.tsx` | Seguimientos de hoy (dl-05): atrasados en rojo y para hoy, el borrador de Dali con Enviar · Editar · llamar · Agendar |
| `DaliFunnel.tsx` · `DaliPanel.tsx` | Embudo (dl-08) y Panel (dl-04) |
| `DaliReview.tsx` + `TeachDaliSheet.tsx` | Revisión de la semana (dl-10) y «Enseñarle a Dali» (dl-13) |
| `DaliKnowledgeScreen.tsx` | Lo que Dali sabe (dl-12), solo lectura y por servicio; «Editar ↗» abre el panel de Dali |
| `useProspects.ts`, `sellerDesk.ts`, `prospectEcho.ts`, `prospectsApi.ts`, `daliParts.tsx` | Lectura, cambios del vendedor, el eco dentro de la app y las piezas comunes (pastillas, esqueleto, vacío, botones) |

**Sin polling**, como la web: el APK escucha `workspace.prospects.changed` en el socket de la sesión y relee. Los
chats del espacio usan el mismo caché y los mismos eventos que la lista de un espacio común (`useSpaceChatsLive`,
compartido con `SpaceChatsScreen`). Las etiquetas «hace 6 min» avanzan con un render por minuto, solo con el espacio
en pantalla.

**Diferencias con la captura y con la web, a propósito**: el segmentado es el de la app (tonal); los círculos son el
`Avatar` de la app; el contador de «Enseñarle a Dali» va contra 1000, el límite del server (la captura dice 500). En un renglón angosto
(la conversación al lado de la lista en una tablet, menos de 150 dp) la pastilla del origen se va y queda el número
entero: «+51 …» no dice nada.

**Pendiente de diseño, igual en web y APK**: el embudo en el teléfono repite lo mismo dos veces (las cuatro cifras
y las baldosas por etapa dicen «3 Falta información» y «2 Por cotizar»). Las baldosas de dl-08 v5 lo resuelven; va en
un lote aparte para las dos plataformas.

**E2E (17/11)**: `scripts/e2e-dali.ts` levanta el server con base en memoria y un stub de agentes y de
constroad-auth en el puerto del webhook (nada en producción); el APK entra por su pantalla real de código. El flujo
`app/.maestro/dali.yaml` (103 pasos, en verde) recorre: ingreso, bandeja (Míos, Todos, Solo consultas, chats del
equipo), conversación con cabecera y franja, ficha, resultado perdido por precio y Reabrir, próxima acción, Embudo,
Panel, Revisión, Lo que Dali sabe, Enseñarle a Dali, enviar un borrador de seguimiento, Tomar y Reasignar a Rosa. El
stub recibió cada escritura: `prospect.updated` (resultado, reabrir, próxima acción, tomar, reasignar),
`dali.knowledge.requested`, `dali.faq.add` y `prospect.follow_up.approved`. Además, a mano: teléfono girado y tablet
(1600×2560 a 320 dpi) en dos paneles, con las capturas miradas una por una.

**Sin verificar en el APK**: el teléfono real de José y agentes de verdad en Test (hace falta la app Dali con
`prospects:write` en un espacio de Test).

### Hecho (17/11, fase 2b: documentos del cliente)

José 17/11: «¿qué pasa si un prospecto me manda un KML, una imagen o un PDF con metrados?». Contrato aceptado por
agentes el mismo día.

**`POST /api/bots/files`** (token del bot, multipart, campo `file`) guarda el archivo en nuestro media y responde
`201 { file_id, url, mime, name, size }`. Tope 16 MB (`413 file_too_large`). Tipos: pdf, kml, kmz, xlsx, docx, dwg,
jpg, png, webp y mp4; un `application/octet-stream` se acepta por la extensión. Lo demás es `415 unsupported_type`.
Sin archivo, `400`. El `file_id` no vence: un reintento lo reusa. El nombre se lee en UTF-8 (`defParamCharset`):
con el default de busboy «Ríos» llegaba como «RÃos».

**`POST /api/bots/messages`** acepta `files: [{ file_id }]` (hasta 10). Cada archivo es su propio mensaje, como el de
un miembro: foto y video normales, documento como tarjeta de archivo; el `text` va de pie del primero. Con
`as_contact` el autor es el prospecto. Un `file_id` de otra app es `404 file_not_found` y no se publica nada. El
mismo `idempotency_key` no duplica (cada archivo lleva `:<índice>` en su clave). Un audio puede traer `duration_ms` y
`waveform` (27/11, ver §c-tretricies).

**Campos leídos del documento**: un ítem de `fields` puede llevar `source: "document"`, `file_id` y `confirmed`
(default `false`). La ficha muestra la pastilla «Leído del documento · por confirmar» hasta que agentes mande
`confirmed: true`. Un ítem con otro `source` o un `file_id` mal formado va a `ignored`.

**`GET /api/workspaces/:id/prospects/:prospectId/documents`** (miembros del espacio): los archivos que mandó el
prospecto en su canal (solo los `as_contact`, no los del equipo), del más nuevo al más viejo, hasta 20:
`{ documents: [{ seq, kind, name, mime, url, at }] }`. `at` es la hora en que el cliente lo mandó (`sent_at`), no la
de la subida. Usa el índice `{ chatId, kind, at }`. Es ruta aparte porque la ficha de escritorio sale de la lista y
perdería los documentos tras cada cambio del vendedor.

**Ficha (web y APK)**: «Documentos del cliente» debajo de «Lo que entendió Dali» (`ClientDocumentsCard.tsx` en
cada plataforma). Web: el enlace descarga con su nombre (`?download=`). APK: Abrir · Descargar, igual que en el chat.
Se relee cuando el prospecto vuelve a escribir (`lastActivityAt`), nunca con un temporizador. Sin documentos, la
tarjeta no aparece.

**Arreglo de paso**: las subidas de miembros (`/api/media`, reenvío sellado) tenían el mismo defecto de tildes en el
nombre del archivo. Ahora leen UTF-8 también.

**E2E (17/11)**: el arnés sube «Metrado Paola Ríos.kml» por `POST /api/bots/files` a un disco de QA propio
(`CHAT_STORAGE_ROOT` con su marca: nada cae en lila), lo publica como de Paola y manda «Cantidad 1 240 m²» leída del
documento. `app/.maestro/dali-documents.yaml` en verde: el archivo en el chat con el texto de pie, la pastilla «por
confirmar», la tarjeta «Documentos del cliente» y Abrir · Descargar.

### Hecho (17/11, fase 3: lo leído del documento lo confirma una persona)

José 17/11: «sigue con la fase 3». La lectura (tablas de fotos y PDF con IA, KML a área y puntos, filas de Excel)
es de agentes. Lilachat pone lo que la persona necesita para decidir. Contrato acordado con agentes el mismo día.

**Confirmar o corregir.** En la ficha, cada dato con `source: "document"` y sin confirmar trae la pastilla «Leído del
documento · por confirmar» y dos acciones: **Confirmar** (tal cual) y **Corregir** (escribe el valor correcto, hasta
200 caracteres). Ruta: `POST /api/workspaces/:id/prospects/:prospectId/fields/confirm` con
`{ version, key, value? }` (miembros que deciden; un oculto da 403). 409 si alguien cambió el prospecto antes; 404
`field_not_found` si el dato ya no está. El dato queda con `confirmed: true` y `confirmedBy: { id, name, at }`; la
ficha dice «Confirmado por <nombre>».

**Evento a agentes**: `prospect.field.confirmed` con `{ prospect_id, key, value, corrected, file_id, user, at,
version }`. agentes lo guarda como dato firme: Dali no vuelve a preguntarlo ni a repetírselo al cliente, y su próximo
PUT lo manda con `confirmed: true`. Un documento nuevo con el mismo dato llega con otra clave (`<key>_doc2`), nunca
encima del confirmado.

**El PUT no deshace a una persona** (`keepConfirmedFields`): si un dato llega con `confirmed: false` y una persona ya lo
confirmó, Lilachat conserva el confirmado. Si agentes lo manda `confirmed: true`, gana lo que manda.

**Dónde está (`geo`)**: un field puede llevar `geo: { points?: [{ lat, lng, label? }], polygon?: [{ lat, lng }] }`
en WGS84; el polígono va de 3 a 500 vértices (agentes lo simplifica). El `value` sigue siendo el texto («3 200 m²
según el KML»). Un `geo` mal formado cae solo él: el dato se guarda y `ignored` dice `fields.<key>.geo`. La ficha lo
dibuja debajo del valor (`FieldGeoMap`: teselas de OpenStreetMap, el lote relleno con el acento y solo los puntos con
nombre; motor puro `fieldGeoMapOf` en shared, con test).

**E2E (17/11)**: el arnés manda «Cantidad 1 240 m²» y «Área del lote» con su polígono y el punto «Ingreso».
`app/.maestro/dali-documents.yaml` en verde: Confirmar → «Confirmado por José QA»; el mapa del lote; Corregir a
«1 280 m²». El stub recibió los dos `prospect.field.confirmed` (`corrected: false` y `true`, con `file_id` y la
versión nueva).

### Hecho (20/11, fase 1: grupos de WhatsApp en la pestaña Chats)

Pedido grande vía agentes, aparte del de prospectos: mostrar grupos reales de WhatsApp (obra, cliente) en la
pestaña Chats de Dali. Contrapropuesta de Lilachat, aceptada por agentes el mismo día.

**Por qué un canal nuevo y no reusar `prospect`/`client`**: ambos guardan una identidad FIJA en el canal (un
prospecto, un cliente) porque quien escribe es siempre la misma persona o el mismo número. Un grupo de
WhatsApp tiene muchos remitentes posibles por mensaje, así que el canal en sí no guarda ningún autor: cada
POST lleva el suyo.

**`PUT /api/bots/whatsapp/:waId`** (token del bot). `waId` es el jid completo de WhatsApp (`…@g.us` para un
grupo; fase 1 es solo grupos — `…@s.whatsapp.net` y `…@lid`, el 1:1, quedan validados pero sin uso todavía,
porque un 1:1 real ya vive como prospecto `listing:'chat'` y agentes no quiere duplicarlo). Body
`{ title, is_group? }`. La primera vez crea un canal PRIVADO con el bot y **todos los miembros activos del
espacio** (decisión de José 20/11: visible a todo el espacio, igual que un prospecto, no solo a quien
participa de ese grupo en WhatsApp). Responde `201 { whatsapp_id, channel: { id, name } }`; después solo
renombra y agrega a quien se sumó al espacio desde entonces (`200`).

**`POST /api/bots/messages`** con `whatsapp: "<waId>"` como destino (séptima variante de `target`, junto a
`channel_id`/`topic`/`user`/`client`/`prospect`). `as_contact` aquí es un OBJETO, no `true` como en un
prospecto: `{ name, phone?, sent_at? }`. `name` es obligatorio (sin él, `400`); `phone` es opcional porque un
remitente con privacidad de número (`@lid`) puede no traerlo. Sin `as_contact`, el mensaje queda sin autor
(lo escribe el bot/Dali). Un `whatsapp` sin canal (sin `PUT` previo) es `404 whatsapp_not_found`; de otra app,
también `404`.

**Dónde queda guardado el autor**: en el MISMO campo `Message.prospect` que ya usa un mensaje `as_contact` de
un prospecto (`{ name, phone?, sentAt? }` — `phone` pasó a opcional por esto). El renderizado (la pastilla
«WhatsApp», el nombre, el agrupado de mensajes seguidos por `authorKeyOf`) no distingue el origen y no
necesitó ningún cambio; `authorKeyOf` cae al `name` cuando no hay `phone`, para no juntar a dos remitentes
distintos bajo la misma clave.

**`message.created` hacia agentes** lleva `channel.whatsapp_id` cuando el chat es de este tipo (mismo patrón
que `channel.prospect_id`).

**Dónde aparece**: pestaña Chats de Dali, sección «Grupos de WhatsApp» aparte de «Mensajes directos»
(`daliChatSections` en `shared/src/prospectBoard.ts`, única fuente para web y APK). Un espacio sin ningún
grupo de WhatsApp no ve ningún encabezado nuevo: la sección solo aparece cuando hay al menos uno. Nunca
cuenta en Bandeja/Embudo/Panel/Revisión (no es una fila de `ProspectChannel`, así que ya queda afuera sin
código adicional, igual que un chat directo).

**Fuera de fase 1, confirmado con agentes para más adelante**: adjuntos (foto/documento/audio ya tienen
mecanismo, vía `/api/bots/files` → `file_id`; falta un `kind: 'sticker'` para distinguir su render — el
formato `.webp` ya se acepta) y fotos/videos del chat web respetando su proporción (pendiente aparte, José
vía agentes 20/11).

**`message.reply_to` (José vía agentes, 20/11)**: cuando el mensaje que el bot escucha responde a otro
(`Message.replyToSeq`, el campo del reply propio de Lilachat, ahora expuesto), `message.created` lleva
`reply_to: { id, seq, idempotency_key? }` — `id`/`seq` del mensaje original, e `idempotency_key` solo si ese
original lo publicó un bot (`Message.botIdempotencyKey`, nuevo campo que `extraOf` en `botMessages.ts`
guarda sin condición en cada mensaje publicado por `publishText`). agentes lo usa para citar en WhatsApp: el
valor es el `idempotency_key` que ellos mismos mandaron al publicar (p.ej. `wa-in:<línea>:<id de WhatsApp>`
para un grupo, `dali:<id>` para un prospecto) — Lilachat lo guarda y lo devuelve tal cual, sin parsearlo.
Calculado en `replyToOf()` (`botTriggers.ts`), cubierto en `botListening.test.ts`.

**Riesgo de la sesión única de Baileys** (agentes lo marcó, José lo aceptó para fase 1 pero pidió
mitigación): si la sesión de WhatsApp de agentes se cae, TODOS los grupos de Dali dejan de recibir y mandar a
la vez, no uno por uno. agentes respondió que ya existe mitigación de su lado: cola en Mongo con reintentos y
24 h de vigencia, reconexión sola con backoff, y alertas (con dedupe) por Telegram y WhatsApp. Lo único que
NO se recupera: los mensajes que llegaron a un grupo mientras la sesión estaba caída (Baileys no trae
historial). No verificado desde este lado — vive en el repo de agentes.

**Publicado** (20/11): `22428f71` en `main`. `message.reply_to` (arriba) se agregó después, pendiente de push.

## c-duotricies. Abrir un servicio sin salir de Lilachat, y que el bot etiquete a alguien (José vía agentes, 20/11)

**`open` en una acción de tarjeta.** Hasta ahora una acción manda una línea (`command`) o un `button.click` con su
`value`. Ahora puede en cambio llevar `"open": { "route": "service", "service_id": "<24 hex>" }`: Lilachat no manda
nada al bot, navega sola a su propio tab Servicios del canal de cliente con ese servicio abierto. El cliente es el
canal de la tarjeta: no se repite en el payload. Un `route` que no sea `service` o un `service_id` que no sea un id
real se descarta en silencio (la acción queda sin `open`, no se rechaza la tarjeta ni el resto de sus campos) — así
una Lilachat vieja, o un payload con un error, nunca tumba el POST. Ejemplo (la tarjeta «Servicio nuevo»):

```json
{
  "actions": [
    { "id": "open_service", "label": "Ver en Lilachat", "value": "", "style": "secondary",
      "open": { "route": "service", "service_id": "651f1c2b9a0e1234567890ab" } },
    { "id": "open_portal", "label": "Abrir Portal", "value": "", "style": "secondary" }
  ]
}
```

(El segundo botón sigue usando `link`/`url` o `value` como hoy, para salir a Portal.)

**`mention_user_ids` en `POST /api/bots/messages`.** Un bot puede pedir que se etiquete a gente en su `text`:
`"mention_user_ids": ["<userId>", …]` (hasta 10). Lilachat antepone un `@Nombre` real por cada id que SIGUE siendo
miembro del destino, con su mención válida (offset + largo) — igual que una mención escrita a mano. Un id que ya no
es miembro se descarta en silencio: el mensaje se publica igual, sin esa mención, nunca un `400`. Agentes no arma el
texto de la mención ni calcula offsets: solo manda los ids; Lilachat resuelve el nombre y el texto final. Pensado
para el aviso «Falta crear el pedido» de Inframaq, etiquetando a quien reportó la producción (su `author.id` del
webhook `message.created`).

## c-tretricies. La nota de voz de un bot y las filas con enlace (José 27/11)

José, en su 1:1 con «Portal» (agentes) en la web: el audio del bot salía en **0:00** con la onda plana, no podía ponerlo
a 1,5×/2×, quería **3×**, y las filas de la tarjeta no se podían tocar para abrir cada video o canal.

**Duración y onda de un audio.** Cada ítem de `files: [{ file_id }]` acepta dos campos opcionales:

```json
{ "files": [ { "file_id": "6ade7935c6013f4b0dbc8f86", "duration_ms": 12400, "waveform": [0.1, 0.4, 0.8, 0.5, 0.2, 0.6, 0.9, 0.3, 0.1, 0.4, 0.7, 0.5, 0.2, 0.6, 0.3, 0.1] } ] }
```

- `duration_ms`: entero, mayor que 0 y hasta 900 000 (15 min).
- `waveform`: de 16 a 64 números entre 0 y 1 (un nivel por barra, en orden).
- Un valor fuera de eso (otro tipo, decimal en `duration_ms`, una barra fuera de 0..1, menos de 16 o más de 64) es
  `400 invalid_request` y no se publica nada.
- Se guardan como los de una nota de voz de un miembro: `media.durationMs` y `media.onda` (barras de 0 a 100,
  `round(nivel × 100)`). Web y APK la dibujan igual que la de una persona.
- Solo valen en un archivo de audio (`kind: 'audio'`); en una foto, video o documento se ignoran.
- Sin ellos, la web lee la duración del archivo (`loadedmetadata`/`durationchange`) y dibuja una onda neutra; el APK
  muestra la duración cuando el reproductor la lee. No se mide con ffprobe en el server: con los dos campos alcanza.
- **Sin romper nada:** un server anterior acepta el `file_id` y descarta los campos nuevos.

**Velocidad.** La web va 1× → 1,5× → 2× → 3× → 1×. El APK se queda en 1× → 1,5× → 2×: expo-audio no pasa de 2×
(`coerceIn(0.1f, 2.0f)` en Android), y un «3×» que suena a 2× mentiría.

**Una fila con enlace.** Una fila de `rows` (en la tarjeta y en su `detail`) acepta `url`:

```json
{ "type": "rows", "rows": [ { "label": "Bacheo en Ate", "value": "2:10", "url": "https://www.youtube.com/watch?v=abc" } ] }
```

- Solo `https://`, hasta 500 caracteres (`BLOCK_LIMITS.url`), sin espacios. Otro valor o uno más largo se descarta
  (no se corta) y la fila queda igual, quieta.
- Al tocarla, la web la abre en otra pestaña (`target="_blank"`, `rel="noopener noreferrer"`) y el APK con
  `Linking.openURL`, como un adjunto. Lleva la misma «›» de una fila que corre un comando.
- **Una fila con `command` y `url` se queda con `command`**: el `url` se descarta al validar.
- Una Lilachat anterior dibuja la fila quieta.

## c-quatertricies. Formularios sin señal: `forms.prefetch`, `done_at` y códigos de respuesta (José 17/12)

El teléfono llena la acción rápida sin red y la envía al volver. La app ve el mismo `command_id` en cada intento.

**`forms.prefetch`** (evento firmado, 20 s, hasta 4 MB de respuesta). Obrix pide formularios por adelantado; no abre
nada ni crea un `command_id`:

```json
{ "user": { "id": "…" }, "channel": { "id": "…" }, "shortcuts": ["registrar_recepcion_material"] }
```

```json
{ "forms": [{ "shortcut": "registrar_recepcion_material", "text": "…", "form": {},
  "variants": [{ "values": { "empresa": "…" }, "form": {} }] }] }
```

- `form` es la misma respuesta que da `shortcut.invoked`, con sus listas. `variants` (hasta 20) son las recargas de
  `x-refresh`: `values` es el campo tecleado que la produce.
- La app devuelve solo lo que esa persona puede usar; lo que falte, el teléfono lo dice («no hay copia»).
- Obrix solo pide las claves de `OFFLINE_FORMS` que esa persona ve en ese lugar. `channel` es null en el espacio.

**`form.submitted` con `done_at`** (ISO, solo si se llenó sin señal): la hora en que se registró en el teléfono. Es
distinta de la hora en que llega. Va de 30 días atrás a 5 minutos adelante; el servidor la calcula con la diferencia
entre dos horas del mismo teléfono, así que un reloj mal puesto no la mueve.

**Respuesta con `errors` y `code`:**

| `code` | Qué pasó | Qué hace Obrix |
|---|---|---|
| `unavailable` (+ `retry_after_s`) | No se registró: el sistema no responde | Reintenta solo |
| `submit_in_progress` | El intento anterior sigue | Reintenta solo |
| `rate_limited` | Muchos seguidos | Reintenta solo |
| `unconfirmed` | Pudo registrarse o no | No reintenta: «Por confirmar» |
| sin `code` | Rechazado | Muestra el motivo; la persona corrige o descarta |

**Rutas del cliente:** `POST …/queued-forms` abre el envío guardado con `send_key` (uuid del teléfono) y
`POST …/form-copies` trae las copias (6 por minuto). El `command_id` sale de persona y clave: repetir la clave no
abre otro envío. Vive 30 días.

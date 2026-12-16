# Despachos de planta — as-is

Contrato: Portal `specs/DISPATCH-OBRIX.spec.md` §3 (15 herramientas) y agentes `dispatch.requested`. Diseño aprobado por
José el 16/12: `.stitch-work/out_o9/v13`, pestaña Despachar. Portal guarda los datos, agentes firma por la persona y
Obrix dibuja: aquí no se guarda nada de un despacho.

## 1. Motores (`shared/src`, con tests)

- `plantDispatch.ts` lee las respuestas de Portal. Una fila sin empresa o con un estado desconocido no se dibuja; una
  respuesta que no es una cola da `null`, nunca un día vacío.
- `plantQueueView.ts`: orden de la cola, filtro por empresa, avance por m³ y los viajes del pedido. La empresa se dibuja
  solo si la planta trabaja para más de una (`showsCompany`).
- `plantUnit.ts`: los tres pasos, lo que falta, la hoja de salida, la temperatura, la placa de emergencia, el chofer nuevo
  y el cierre. Decide si puede salir lo que dice Portal (`falta`), no el teléfono.
- `plantExtras.ts`: laboratorio, tanques y la hora de Lima.
- `dispatchTools.ts`: las herramientas permitidas y qué hacer con cada respuesta (`next`): `same` repite el mismo
  `request_id`, `new` corrige y usa uno nuevo, `read` relee la cola, `stop` no repite. Un envío sin respuesta dice
  «Todavía no sabemos si se guardó». `repeated` llega sin la fila: se relee.

- `dispatchCalls.ts`: las llamadas, iguales en la app y la web. Reintenta con el mismo `request_id`, relee la unidad cuando
  no se sabe si se guardó y pide otro permiso de subida si el primero llega repetido.

## 2. Servidor

- `GET /api/workspaces/:id/dispatch/door?chat_id=` → `{ open }`, sin llamar a agentes.
- `POST /api/workspaces/:id/dispatch/tools` `{ tool, args, request_id, chat_id? }` → `{ data }`, `{ data: null, repeated }`
  o `{ error, code, message, campo?, falta?, retry_after_s? }` (`bots/dispatchDoor.ts`). `tool` sale de una lista cerrada.
- El permiso es el atajo `cola_de_despachos` (`bots/itemDoor.ts`, el mismo camino que las visitas técnicas) y se revisa en
  cada lectura y escritura. Obrix firma un `access` de 2 minutos que nunca llega al teléfono. Nunca para un invitado: ni
  el rol `guest` del espacio ni quien llega por un canal compartido. En incógnito solo se lee.
- Nace apagado en toda instalación, también en las no migradas (`appItems.ts`, `ALWAYS_BORN_OFF`); encendido, es solo
  para admins hasta elegir personas. Como toda app, un admin lo ve en el 1:1 con la app aunque esté apagado (José 02/11).

## 3. Pendiente

- Pantallas de la app y de la web.
- Las herramientas no responden en producción hasta que José las apruebe en agentes. Sin el atajo publicado no se ve nada.

# Deudas personales en Lilachat

> José, 10/12/2026: «tengo una deuda con mi hermano, un primo… cuánto me prestó y mes a mes ir descontando… un recordatorio…
> cuánto me falta… copiar, pegar, adjuntar un archivo, un PDF, un videíto». Pidió diseño en Stitch y publicarlo.

## 1. Dónde vive

Cada deuda es **un chat de notas propio** (`kind: 'notas'`, un solo miembro) con `Chat.debtId`. Por qué:

- Ya se puede pegar, adjuntar PDF, fotos y videos, y compartir un Yape desde otra app («Compartir en»).
- Solo lo ve su dueño. La otra persona no se entera ni necesita Lilachat.
- El recordatorio es un recordatorio normal del chat: suena igual que los demás.

No vive en el chat de a dos con esa persona: allí ella vería los montos. Para pasarle la cuenta está «Copiar resumen» y «Compartir».
El chat se llama «Deuda con Luis» o «Me debe Luis», nunca «Luis» a secas, para no confundirlo con su chat.

## 2. Reglas (motor puro `shared/src/debts.ts`)

- Dinero en céntimos enteros. Días «AAAA-MM-DD», nunca `Date`. «Hoy» es el día de Lima (`limaDayKey`).
- Movimientos: `loan` (me prestó, o me prestó más) y `payment`. Falta = préstamos − pagos. Un pago no puede pasar de lo que falta.
- **Primera cuota** (`debtFirstDue`): el mes siguiente al préstamo, o el que la persona elija (`plan.firstMonth`, «2027-01»). José, 11/12:
  un préstamo del 3 dic con cuota los días 5 salía «Venció el 5 dic» y no había dónde cambiarlo. Elegir la fecha cambia también el día de
  cada mes. Un mes elegido que queda antes del préstamo no cuenta. Una app anterior manda el plan sin `firstMonth`: se conserva el guardado.
- Plan opcional: cuota y día del mes (31 cae en el último día). Lo pagado cubre primero las cuotas más viejas: pagar antes
  mueve la próxima cuota, y pagar la mitad deja la otra mitad. «Venció» = la próxima cuota es de un día que ya pasó.
- Dos sentidos: `owe` («Debo») y `owed` («Me deben»). Soles y dólares nunca se suman entre sí.
- Dentro de un mismo día los movimientos van como se escribieron. Solo un pago mayor que lo que se debía en ese momento espera al préstamo de ese día.
- Al enfocar un monto se selecciona todo UNA vez (`useOverwrite`). Con `selectTextOnFocus`, Android vuelve a seleccionar tras la primera tecla y el segundo dígito borra al primero (10/12, emulador: 1000.50 quedó en 0.50).
- «Eliminar chat» borra la deuda (`server/src/debtClosing.ts`): sale de «Deudas», su recordatorio se apaga y el chat queda como notas comunes. El registro conserva `deletedAt`. El aviso lo dice antes en la APK (`deleteChatsPrompt.ts`) y en la web (`MenuDeChat.tsx`).
- El único préstamo no se borra: se corrige. Los montos que se escriben se leen con `parseDebtMoney` («1,200», «1200.5», «1.200,50»).

## 3. Server (`/api/debts`)

| Ruta | Qué hace |
| --- | --- |
| `GET /` | Mis deudas, sin archivos. Solo las que conservan su chat. |
| `GET /:id` | Una, con los comprobantes de cada movimiento. |
| `POST /` `{clientKey, person, direction, currency, cents, day, note?, plan?: {monthlyCents, dueDay, firstMonth?}, remind}` | Crea el chat, la deuda, la tarjeta del préstamo y el recordatorio. |
| `PATCH /:id` `{person?, plan? (null lo quita), remind?}` | Cambia el nombre (y el del chat), el plan o el recordatorio. |
| `POST /:id/movements` `{clientKey, kind, cents, day, note?, proofSeqs?}` | Escribe un movimiento y publica su tarjeta. |
| `PATCH` y `DELETE /:id/movements/:movementId` | Corrige `{cents, day, note}` o borra. |

- Toda respuesta trae `{debt}` completa (tipo `Debt`); un error trae `{message}` listo para mostrar. 404 si no es mía.
- Un reintento con el mismo `clientKey` no repite nada. Dos pagos a la vez no pueden pasar de lo que falta.
- La lista de chats y el detalle traen `debtId` en el chat de una deuda.
- **Tarjeta en el chat:** un mensaje `kind: 'text'` con `ref: {tipo: 'deuda', id: debtId}`; su movimiento es el que tiene
  `seq` igual al del mensaje. Si no hay ninguno, el movimiento se borró.
- El texto de las tarjetas ya enviadas se reescribe al renombrar o corregir un monto (`refreshCardTexts`): lo muestran las citas, la lista y la búsqueda.
- **Comprobantes:** los archivos que RESPONDEN a la tarjeta (`replyToSeq`), más los elegidos del chat (`proofSeqs`). La foto
  sale por la cola de archivos de siempre, así que aguanta sin señal.
- **En vivo:** `ref.changed {tipo: 'deuda', id}` con cada cambio y con cada comprobante nuevo.
- **Recordatorio** (`debtReminder.ts`): mensual, 9:00 a. m. de Lima, «Pagar S/ 600.00 a Luis». Cada pago lo mueve a la próxima
  cuota; con la deuda pagada se apaga.

## 4. Pantallas (Stitch `du-01` a `du-05`, ver `design/stitch/INVENTARIO.md`)

Desde el 16/12 la forma la manda el prototipo aprobado por José (`out_o9/v9`); los `du-` quedan como registro. Cómo se ven hoy: `specs/as-is/chat-notas.md`.

1. **du-01 Deudas:** «Debo / Me deben», total por moneda, una tarjeta por deuda con su avance y próxima cuota o «Venció», y «Pagadas».
2. **du-02 Nueva deuda:** me prestaron / yo presté, quién, cuánto, cuándo, cuota, día y primera cuota, recordatorio, comprobante. Nota «Solo tú ves esta deuda».
3. **du-03 Chat de la deuda:** tarjeta fija con lo que falta, avance, próxima cuota, «Registrar pago», «Me prestó más» y «Movimientos». Tocar la próxima cuota (lápiz)
   abre «Cuota y recordatorio», con «Primera cuota». Se pliega a una
   fila con el teclado abierto o con su flecha. Debajo, el chat de siempre con una tarjeta por movimiento.
4. **du-04 Registrar pago:** monto grande (parte con lo que falta de la cuota), «Cuota» / «Todo», fecha, comprobante, nota y «Después de este pago te faltarán…».
5. **du-05 Movimientos:** tres cifras, lista con saldo, corregir o borrar, «Me prestó más», «Copiar resumen», compartir y el recordatorio.

**Entradas:**
- El chip **«Deudas»** de la lista personal, antes de «Borradores»: en vez de filas muestra du-01 (`DebtsPanel`) con lo que falta en cada
  una y «Nueva deuda». José, 10/12: «no fue nada intuitivo». Solo estaba en el ⋮, y el «+» de los chips crea otra cosa (una lista).
- Un chat de deuda no sale en «Borradores» (`chatKindFlags`, `shared/src/filtrosDeChats.ts`). El «+» dice «+ Lista».
- «Deudas» y «Nueva deuda» en el ⋮ de la web; en la APK, «Deudas» en el ⋮ y «Nueva deuda» junto a «Nuevo borrador».
- En un archivo del chat de una deuda, «Registrar como pago» (lo manda como `proofSeqs`).
- El lápiz del detalle del chat cambia a la persona de la deuda (`renameDebtOfChat`): el chat, las tarjetas y el recordatorio dicen lo mismo.
- El nombre se limpia al guardar (`debtPersonName`): «Deuda Carin» queda «Carin», y el chat, «Deuda con Carin».

## 5. Límites conocidos

- Registrar un pago pide señal (la foto no). Sin señal, la hoja conserva lo escrito y lo dice.
- Sin intereses: un interés se anota como «Me prestó más» con su nota.
- Los índices de `debts` se crean a mano en la base con el OK de José; con pocas deudas no hacen falta.

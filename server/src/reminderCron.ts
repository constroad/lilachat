import { advanceDue, advanceNote, taskAdvanceNote, decidirRecordatorio, MAX_ADVANCE_MINUTES, nextOccurrence, REMINDER_NATIVE_CAPABILITY, shouldRemind } from '@lilachat/shared';
import { EventModel, ReminderModel } from './eventModels.js';
import { DeviceModel } from './models.js';
import { ChatModel } from './chatModels.js';
import { buildPushSender, type PushSender } from './pushSender.js';
import { runScheduledTick } from './scheduledMessages.js';
import { runDueSchedules } from './bots/botSchedules.js';
import { avisarEnElChat } from './chatRoutes.js';
import { deleteRungReminders } from './reminderCleanup.js';
import { splitPushTargets, type WebSubscription } from './pushTargets.js';
import { sendWebPush } from './webPushSender.js';

/**
 * El cron que dispara eventos y recordatorios (F5).
 *
 * Corre DENTRO del server, no como proceso aparte: es un `setInterval` de un
 * minuto sobre dos consultas indexadas, y montar un segundo servicio con su
 * plist y su health para eso sería más infraestructura que trabajo.
 *
 * Dos reglas heredadas de los crons que ya dolieron:
 *
 * 1. **La ventana se solapa** (mira una hora atrás) para no perder avisos si el
 *    proceso estuvo caído — y el sello `remindedAt` es lo que impide que el
 *    solape los duplique.
 * 2. **Un aviso viejo NO se manda.** Avisar a las once de la noche de una cena
 *    de las siete no le sirve a nadie y hace desconfiar de las notificaciones.
 */
const TICK_MS = 60_000;
/** Tope por corrida: un pico de avisos no puede quedarse con el proceso. */
const MAX_PER_TICK = 50;
/** The advance pass looks at what has advances and starts within the longest one allowed. */
const ADVANCE_LOOKAHEAD_MS = MAX_ADVANCE_MINUTES * 60_000;
const MAX_ADVANCE_PER_TICK = 200;

let timer: ReturnType<typeof setInterval> | null = null;
let sender: PushSender = buildPushSender();

export function setReminderPushSender(next: PushSender): void {
  sender = next;
}

/**
 * An agenda notice goes to ALL the phones and browsers of the person, online or not (audit 17/10/2026).
 * It used to skip who was online, like a chat message; but nothing brings a reminder by the socket, so
 * with the app or the web open, or «Conexión permanente» on, it never came. `tipo` makes the app show its banner.
 */
export async function pushTo(userIds: string[], title: string, body: string, data: AgendaData, webTtlSeconds?: number) {
  if (userIds.length === 0) return;
  const devices = await DeviceModel.find({
    userId: { $in: userIds },
    pushToken: { $exists: true, $ne: '' },
  })
    .select('pushToken platform')
    .lean();
  await sendAgendaNotice(devices, { title, body, data }, webTtlSeconds);
}

type AgendaData = { chatId: string; seq: number };

/**
 * Each device by its own way: the phone by FCM, the browser by Web Push. Until 16/12 the
 * browser's subscription went to FCM as if it were a token, and no agenda notice reached the web.
 * One token, one sending (José, 18/10: the reminder came twice): a phone reinstalled has two rows.
 */
async function sendAgendaNotice(devices: Parameters<typeof splitPushTargets>[0], notice: { title: string; body: string; data: AgendaData }, webTtlSeconds?: number): Promise<void> {
  const targets = splitPushTargets(devices);
  const tokens = [...new Set(targets.fcm)];
  const browsers = [...new Map(targets.web.map((one): [string, WebSubscription] => [one.endpoint, one])).values()];
  const data = { ...notice.data, tipo: 'agenda' as const };
  await Promise.all([tokens.length > 0 ? sender.send({ tokens, title: notice.title, body: notice.body, data }) : undefined, sendWebPush(browsers, { title: notice.title, body: notice.body, data }, webTtlSeconds)]);
}

/** A reminder's data push lives this long: one that rings ten minutes late is already no use (pending 63). */
const REMINDER_PUSH_TTL_S = 600;

/**
 * A reminder rings on every phone and browser of the person, like `pushTo`, but a phone
 * that draws it full screen (pending 63, `REMINDER_NATIVE_CAPABILITY`) gets it
 * as data with what its big screen shows; the rest get the usual notice.
 */
async function ringReminder(params: { userIds: string[]; title: string; note?: string; chat?: string; reminderId: string; data: { chatId: string; seq: number } }) {
  if (params.userIds.length === 0) return;
  const devices = await DeviceModel.find({ userId: { $in: params.userIds }, pushToken: { $exists: true, $ne: '' } })
    .select('pushToken platform capacidades')
    .lean();
  // A reminder that rang leaves a trace (agentes 30/10: «no sonó» could not be told from «sonó y el teléfono no lo mostró»).
  console.log(`[recordatorios] suena ${params.reminderId}${params.chat ? ` en ${params.chat}` : ''}: ${params.userIds.length} personas, ${devices.length} dispositivos con aviso`);
  if (devices.length === 0) return;
  const native = sender.sendDatos ? new Set(devices.filter((device) => device.capacidades?.includes(REMINDER_NATIVE_CAPABILITY)).map((device) => device.pushToken!)) : new Set<string>();
  const plain = devices.filter((device) => !native.has(device.pushToken!));
  if (native.size) {
    await sender.sendDatos!({
      tokens: [...native],
      ttlSegundos: REMINDER_PUSH_TTL_S,
      data: { tipo: 'recordatorio', recordatorioId: params.reminderId, titulo: params.title, nota: params.note ?? '', chat: params.chat ?? '', chatId: params.data.chatId },
    });
  }
  if (plain.length) {
    const title = params.chat ? `${params.chat} · ${params.title}` : params.title;
    await sendAgendaNotice(plain, { title, body: params.note || 'Recordatorio', data: params.data }, REMINDER_PUSH_TTL_S);
  }
}

export async function runReminderTick(now: Date = new Date()): Promise<{ events: number; reminders: number; advances: number }> {
  let events = 0;
  let reminders = 0;

  // ─── Eventos que empiezan pronto ────────────────────────────────────────
  const soon = await EventModel.find({
    remindedAt: null,
    // Los eventos viejos no tienen el campo: cuentan como encendido.
    remindGuests: { $ne: false },
    startsAt: { $gte: new Date(now.getTime() - 3_600_000), $lte: new Date(now.getTime() + 24 * 3_600_000) },
  })
    .limit(MAX_PER_TICK)
    .lean();

  for (const event of soon) {
    if (
      !shouldRemind({
        startsAt: event.startsAt,
        remindMinutesBefore: event.remindMinutesBefore,
        now,
        alreadyRemindedAt: event.remindedAt,
      })
    ) {
      continue;
    }
    // El sello se pone ANTES de avisar y de forma condicional: si se pusiera
    // después, dos corridas solapadas mandarían el aviso dos veces.
    const claimed = await EventModel.updateOne(
      { _id: event._id, remindedAt: null },
      { $set: { remindedAt: now } }
    );
    if (claimed.modifiedCount === 0) continue;

    await pushTo(
      event.attendees.map((attendee) => String(attendee.userId)),
      event.title,
      `Empieza en ${event.remindMinutesBefore} minutos`,
      { chatId: String(event.chatId), seq: 0 },
      REMINDER_PUSH_TTL_S
    );
    // También en el chat del evento (José, 20/10), no solo en la barra del teléfono.
    await avisarSinTumbar({ chatId: String(event.chatId), quien: event.createdBy, evento: 'evento-pronto', valor: `${event.title} · empieza en ${event.remindMinutesBefore} minutos`, ref: { tipo: 'evento', id: String(event._id) } });
    events += 1;
  }

  // ─── Recordatorios ──────────────────────────────────────────────────────
  // Ordenados: los más viejos primero. Sin orden, 50 vencidos sin resolver
  // tapaban para siempre a los que tocaba avisar.
  const dueBy = new Date(now.getTime() + 60_000);
  // A task only rings before it is due (José 06/11: «x tiempo antes»): at its hour the reminder just ends.
  await ReminderModel.updateMany({ active: true, startsAt: { $lte: dueBy }, taskRef: { $exists: true } }, { $set: { active: false } });
  const due = await ReminderModel.find({
    active: true,
    startsAt: { $lte: dueBy },
  })
    .sort({ startsAt: 1 })
    .limit(MAX_PER_TICK)
    .lean();

  for (const reminder of due) {
    const decision = decidirRecordatorio({
      startsAt: reminder.startsAt,
      recurrence: reminder.recurrence,
      rule: reminder.repeat,
      remindedAt: reminder.remindedAt,
      now,
    });
    if (decision.accion === 'esperar') continue;
    if (decision.accion === 'reprogramar') {
      // Se pasó la hora sin avisar (cron caído, reactivado tarde): a la
      // próxima vez sin avisar tarde, o se apaga si era «una vez». With «Eliminar después
      // de sonar» the stamp starts its hour: it goes away like one that rang.
      await ReminderModel.updateOne(
        { _id: reminder._id },
        decision.proxima ? { $set: { startsAt: decision.proxima, remindedAt: null, advanceSent: [] } } : { $set: { active: false, ...(reminder.deleteAfter ? { remindedAt: now } : {}) } }
      );
      continue;
    }
    const claimed = await ReminderModel.updateOne(
      { _id: reminder._id, remindedAt: reminder.remindedAt ?? null },
      { $set: { remindedAt: now } }
    );
    if (claimed.modifiedCount === 0) continue;

    // El de un CHAT le suena a todos sus miembros (grupo 19/10; 1:1 y borrador
    // 20/10); el del grupo lleva su nombre.
    const chat = reminder.chatId ? await ChatModel.findById(reminder.chatId).select('kind name members.userId').lean() : null;
    await ringReminder({
      userIds: chat ? chat.members.map((m) => String(m.userId)) : [String(reminder.userId)],
      title: reminder.title,
      note: reminder.note,
      chat: chat?.kind === 'group' ? (chat.name ?? 'Grupo') : undefined,
      reminderId: String(reminder._id),
      // A call-back reminder is personal and opens the chat of that call (backlog 23).
      data: { chatId: String(reminder.chatId ?? reminder.callBack?.chatId ?? reminder.prospectRef?.chatId ?? ''), seq: 0 },
    });
    // El de un chat también queda escrito en el chat (José, 20/10).
    if (chat) await avisarSinTumbar({ chatId: String(chat._id), quien: reminder.userId, evento: 'recordatorio-suena', valor: reminder.title, ref: { tipo: 'recordatorio', id: String(reminder._id) } });
    reminders += 1;

    // Recurrente: se REPROGRAMA y se limpia el sello. Sin esto, un «cada día»
    // sonaría una sola vez en su vida.
    const next = nextOccurrence({ startsAt: reminder.startsAt, recurrence: reminder.recurrence, rule: reminder.repeat, from: now });
    await ReminderModel.updateOne(
      { _id: reminder._id },
      next
        ? { $set: { startsAt: next, remindedAt: null, advanceSent: [] } }
        : { $set: { active: false } } // «una vez» ya cumplió: se apaga sola.
    );
  }

  const advances = await runAdvancePass(now);
  await deleteRungReminders(now);
  return { events, reminders, advances };
}

/**
 * The advance alerts (José 25/10: «avisar 15 minutos antes», several). Same rules as the reminder
 * itself: the stamp (`advanceSent`) is claimed BEFORE ringing and conditionally, so two overlapping
 * ticks never ring twice, and a late one is stamped without ringing. It does not write in the chat:
 * the notice of the reminder itself will.
 */
async function runAdvancePass(now: Date): Promise<number> {
  const upcoming = await ReminderModel.find({
    active: true,
    'advance.0': { $exists: true },
    startsAt: { $gt: now, $lte: new Date(now.getTime() + ADVANCE_LOOKAHEAD_MS) },
  })
    .sort({ startsAt: 1 })
    .limit(MAX_ADVANCE_PER_TICK)
    .lean();
  let rung = 0;
  for (const reminder of upcoming) {
    const { ring, stamp } = advanceDue({ startsAt: reminder.startsAt, advance: reminder.advance ?? [], sent: reminder.advanceSent ?? [], now });
    if (stamp.length === 0) continue;
    const claimed = await ReminderModel.updateOne({ _id: reminder._id, advanceSent: { $nin: stamp } }, { $addToSet: { advanceSent: { $each: stamp } } });
    if (claimed.modifiedCount === 0 || ring === null) continue;
    const chat = reminder.chatId ? await ChatModel.findById(reminder.chatId).select('kind name members.userId').lean() : null;
    await ringReminder({
      userIds: chat ? chat.members.map((m) => String(m.userId)) : [String(reminder.userId)],
      title: reminder.title,
      note: [reminder.taskRef ? taskAdvanceNote(ring) : advanceNote(ring), reminder.note].filter(Boolean).join(' · '),
      chat: chat?.kind === 'group' ? (chat.name ?? 'Grupo') : undefined,
      reminderId: String(reminder._id),
      data: { chatId: String(reminder.chatId ?? reminder.callBack?.chatId ?? reminder.taskRef?.chatId ?? reminder.prospectRef?.chatId ?? ''), seq: 0 },
    });
    rung += 1;
  }
  return rung;
}

export function startReminderCron(): void {
  if (timer) return;
  timer = setInterval(() => {
    void runReminderTick().catch((error) => {
      // Un tick que falla no puede matar el proceso: el siguiente reintenta, y
      // lo que no se avisó sigue sin sello.
      console.error('[cron] tick de recordatorios falló:', error instanceof Error ? error.message : error);
    });
    // Mismo reloj para los mensajes programados (F11): cada minuto manda los que
    // vencieron. Independiente del de recordatorios: si uno falla, el otro sigue.
    void runScheduledTick().catch((error) => {
      console.error('[cron] tick de programados falló:', error instanceof Error ? error.message : error);
    });
    // Same clock for the apps' schedules (28/10): a command that runs at a time and posts its report.
    void runDueSchedules().catch((error) => {
      console.error('[cron] tick de horarios de apps falló:', error instanceof Error ? error.message : error);
    });
  }, TICK_MS);
  // `unref`: el cron no sostiene el proceso vivo por su cuenta.
  timer.unref?.();
}

export function stopReminderCron(): void {
  if (timer) clearInterval(timer);
  timer = null;
}

/** Un aviso en el chat que falla no frena el resto de la corrida: el push ya salió. */
async function avisarSinTumbar(params: Parameters<typeof avisarEnElChat>[0]): Promise<void> {
  try {
    await avisarEnElChat(params);
  } catch (error) {
    console.error('[cron] no se pudo escribir el aviso en el chat:', error instanceof Error ? error.message : error);
  }
}

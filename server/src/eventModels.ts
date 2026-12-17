import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { Recurrence, RepeatRule, Rsvp } from '@lilachat/shared';

/**
 * Eventos, recordatorios y encuestas (F5).
 *
 * Los tres cuelgan de un CHAT, no de un usuario suelto: en el diseño se crean
 * desde una conversación e invitan a sus miembros, y colgarlos del usuario
 * obligaría a re-implementar los permisos que el chat ya resuelve.
 */

export interface EventAttendee {
  userId: Types.ObjectId;
  rsvp?: Rsvp;
  /** Lo sumó alguien de afuera del chat (FL10, «Pueden invitar a otros»). */
  invitedBy?: Types.ObjectId;
}

export interface ChatEvent {
  _id: Types.ObjectId;
  chatId: Types.ObjectId;
  title: string;
  description?: string;
  startsAt: Date;
  endsAt?: Date;
  location?: string;
  createdBy: Types.ObjectId;
  attendees: EventAttendee[];
  remindMinutesBefore: number;
  remindGuests: boolean;
  /** Sello del aviso ya emitido: sin él, el cron solapado repite el aviso. */
  remindedAt?: Date | null;
  guestsCanInvite: boolean;
  /** A scheduled call (pending 42): only in a 1:1 chat. */
  call?: { video: boolean };
}

export interface Reminder {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  /** Un recordatorio COMPARTIDO cuelga de un chat; el personal, de nadie más. */
  chatId?: Types.ObjectId;
  title: string;
  note?: string;
  imageUrl?: string;
  imageMediaId?: string;
  /** Cuándo salió la tarjeta en el chat del grupo; sin esto, todavía no salió. */
  publicadoEn?: Date | null;
  startsAt: Date;
  recurrence: Recurrence;
  /** Weekdays, the month's last day or its day, every N (pending 65). */
  repeat?: RepeatRule;
  active: boolean;
  remindedAt?: Date | null;
  /** «Eliminar después de sonar» (José 17/12): `reminderCleanup.ts` deletes it an hour after `remindedAt`. Only with `once`. */
  deleteAfter?: boolean;
  /** Where it happens (José 25/10): an address, coordinates or a map link; the alert opens it in Maps or Waze. */
  location?: string;
  /** Minutes before `startsAt` that it also rings (José 25/10), the longest first (`parseAdvance`). */
  advance?: number[];
  /** The advances that already rang for the current `startsAt`; re-armed when it moves or the reminder repeats. */
  advanceSent?: number[];
  /**
   * «Recordarme devolverla» on a missed call (backlog 23, José 21/10): a PERSONAL
   * reminder (no `chatId`, the other person does not see it) that, when it
   * rings, opens the chat of that call.
   */
  callBack?: { chatId: Types.ObjectId; video: boolean };
  /** A task's reminder (José 06/11): personal, and ringing opens the task's chat. */
  taskRef?: { chatId: Types.ObjectId; checklistId: Types.ObjectId; itemId: string };
  /** A Dali prospect's next action (BOTS-API «Fase 2»): personal, and ringing opens the prospect's channel. */
  prospectRef?: { chatId: Types.ObjectId; prospectId: string };
}

export interface Poll {
  _id: Types.ObjectId;
  chatId: Types.ObjectId;
  question: string;
  options: { text: string; votes: Types.ObjectId[] }[];
  allowMultiple: boolean;
  anonymous: boolean;
  createdBy: Types.ObjectId;
  closedAt?: Date | null;
}

const eventSchema = new Schema<ChatEvent>(
  {
    chatId: { type: Schema.Types.ObjectId, ref: 'Chat', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date },
    location: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    attendees: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        rsvp: { type: String, enum: ['yes', 'no', 'maybe'] },
        invitedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    remindMinutesBefore: { type: Number, default: 60 },
    /** «Avisar 1 hora antes» del formulario. Apagado, el cron no lo toca. */
    remindGuests: { type: Boolean, default: true },
    remindedAt: { type: Date, default: null },
    guestsCanInvite: { type: Boolean, default: false },
    call: { type: new Schema({ video: { type: Boolean, default: false } }, { _id: false }), default: undefined },
  },
  { timestamps: true }
);
// El cron busca «los que empiezan pronto y no avisé»: sin este índice recorre
// la colección entera cada minuto.
eventSchema.index({ startsAt: 1, remindedAt: 1 });
eventSchema.index({ chatId: 1, startsAt: 1 });

const reminderSchema = new Schema<Reminder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    chatId: { type: Schema.Types.ObjectId, ref: 'Chat' },
    title: { type: String, required: true, trim: true },
    // La segunda línea de la tarjeta del diseño («Cada 2 horas», «Llamada
    // semanal»). Es lo que distingue dos recordatorios de título parecido.
    note: { type: String, trim: true },
    // La imagen de un recordatorio del grupo (19/10).
    imageUrl: { type: String },
    imageMediaId: { type: String },
    publicadoEn: { type: Date, default: null },
    startsAt: { type: Date, required: true },
    recurrence: { type: String, enum: ['once', 'daily', 'weekly', 'monthly'], default: 'once' },
    repeat: { type: { every: Number, weekdays: { type: [Number], default: undefined }, monthDay: { type: String, enum: ['same', 'last'] }, day: Number }, _id: false, default: undefined },
    active: { type: Boolean, default: true },
    remindedAt: { type: Date, default: null },
    deleteAfter: { type: Boolean, default: undefined },
    location: { type: String, trim: true },
    advance: { type: [Number], default: undefined },
    advanceSent: { type: [Number], default: undefined },
    taskRef: { type: { chatId: { type: Schema.Types.ObjectId, ref: 'Chat', required: true }, checklistId: { type: Schema.Types.ObjectId, required: true }, itemId: { type: String, required: true } }, _id: false, default: undefined },
    callBack: { type: { chatId: { type: Schema.Types.ObjectId, ref: 'Chat', required: true }, video: { type: Boolean, default: false } }, _id: false, default: undefined },
    prospectRef: { type: { chatId: { type: Schema.Types.ObjectId, ref: 'Chat', required: true }, prospectId: { type: String, required: true } }, _id: false, default: undefined },
  },
  { timestamps: true }
);
reminderSchema.index({ userId: 1, active: 1 });
reminderSchema.index({ active: 1, startsAt: 1 });
// The cleanup of the ones that rang (`reminderCleanup.ts`) runs every minute: only they are in it.
reminderSchema.index({ remindedAt: 1 }, { partialFilterExpression: { deleteAfter: true } });

const pollSchema = new Schema<Poll>(
  {
    chatId: { type: Schema.Types.ObjectId, ref: 'Chat', required: true },
    question: { type: String, required: true, trim: true },
    options: [
      {
        text: { type: String, required: true, trim: true },
        votes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      },
    ],
    allowMultiple: { type: Boolean, default: false },
    anonymous: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
pollSchema.index({ chatId: 1, createdAt: -1 });

export const EventModel: Model<ChatEvent> =
  (mongoose.models.ChatEvent as Model<ChatEvent>) ??
  mongoose.model<ChatEvent>('ChatEvent', eventSchema);
export const ReminderModel: Model<Reminder> =
  (mongoose.models.Reminder as Model<Reminder>) ?? mongoose.model<Reminder>('Reminder', reminderSchema);
export const PollModel: Model<Poll> =
  (mongoose.models.Poll as Model<Poll>) ?? mongoose.model<Poll>('Poll', pollSchema);

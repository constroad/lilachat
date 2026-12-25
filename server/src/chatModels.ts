import mongoose, { Schema, type Model, type QueryFilter, type Types } from 'mongoose';
import type { BotCard, BotMarks, DriveCopy, GalleryItem, LinkCard, MessageRef, ReportCopy, WhatsappForward, WhatsappUpload } from '@lilachat/shared';
import { HIGHLIGHTED_NOTICE_EVENTS } from '@lilachat/shared';

/**
 * Chats, mensajes y acuses (spec §7).
 *
 * Dos decisiones que ordenan el archivo:
 *
 * 1. **`seq` monotónico POR CHAT**, no un timestamp: el orden de una
 *    conversación no puede depender del reloj de un teléfono, y el cursor de
 *    sincronización necesita un número comparable.
 * 2. **Los acuses son un CURSOR, no una fila por mensaje**: «leí hasta el 42».
 *    Un documento por mensaje y por persona multiplica las escrituras por nada
 *    — lo que se pregunta siempre es «cuántos me faltan», que es una resta.
 */

export interface ChatMember {
  userId: Types.ObjectId;
  role: 'admin' | 'member';
  joinedAt?: Date;
  /** Silenciado por ESTE miembro: no recibe push de este chat. */
  muted?: boolean;
  /** E3b: with `muted`, «nada» means not even mentions ring (`notificationLevel`). */
  avisos?: 'nada';
  /** R31/10: when an «8 horas» or «1 semana» silence ends; none = siempre. */
  mutedUntil?: Date;
  /** Fijado por ESTE miembro: va arriba de su lista. */
  pinned?: boolean;
  /** Archivado por ESTE miembro (FL9): vive en su «Archivados». */
  archived?: boolean;
  /** Marcado a mano como no leído (FL9); se va solo al leer. */
  markedUnread?: boolean;
  /**
   * «Eliminar chat» para este miembro (FL9d): no ve nada hasta este `seq`, y el
   * chat sale de su lista hasta que llegue uno nuevo.
   */
  borradoHasta?: number;
  /** Pending 17: this member's own quiet schedule for the chat (no push while it runs). */
  quietHours?: { days: number[]; from: string; to: string; tz: string };
  /** Pending 17: in a 1:1, a note for the next time this member talks to the other one. */
  contactNote?: { text: string };
}

export interface Chat {
  _id: Types.ObjectId;
  /** `notas`: un borrador, un chat solo contigo y con nombre (19/10). */
  kind: 'direct' | 'group' | 'notas';
  name?: string;
  /** El nombre del archivo en el storage, para poder borrarlo algún día. */
  avatarMediaId?: string;
  /** La foto del grupo, RELATIVA (`/files/…`); el host lo pone el server. */
  avatarUrl?: string;
  /** La descripción del grupo (20/10): larga, con párrafos (`normalizarDescripcion`). */
  descripcion?: string;
  /** El chat contigo («Tú · Envíate un mensaje», 20/10): un borrador único por persona. */
  propio?: boolean;
  /** E1: the company space it belongs to; without it, it is personal. */
  workspaceId?: Types.ObjectId;
  /** E2: a group of a space that is a CHANNEL (`name` is its slug); public ones are found and joined without an invitation. */
  channel?: { visibility: 'public' | 'private'; /** Shared with other spaces and accepted (José 11/11, `sharedChannels.ts`). */ shared?: boolean };
  members: ChatMember[];
  /** E1: people deactivated in the space, out of `members` until reactivated (`workspaceChats`). */
  suspendedMembers?: Pick<ChatMember, 'userId' | 'role' | 'joinedAt'>[];
  /** A deleted channel (José 30/10): it stops being a channel and has no members; what it was stays here. */
  deletedChannel?: { name: string; visibility: 'public' | 'private'; deletedAt: Date; deletedBy: Types.ObjectId; members: Pick<ChatMember, 'userId' | 'role'>[] };
  /** Último `seq` asignado. Es el contador que `$inc` mueve. */
  lastSeq: number;
  /**
   * The newest `seq` the main chat shows: a thread reply takes a `seq` but is
   * hidden there, and must not make a chat already read count as unread
   * (pending 108). Missing in chats older than 28/10/2026: `lastSeq` stands in.
   */
  lastMainSeq?: number;
  /**
   * Chat secreto (F9): el server solo ve sobres.
   *
   * Es una propiedad del CHAT y no del mensaje porque tiene que decidirse una
   * vez, al crearlo: un chat que a veces cifra y a veces no le daría al usuario
   * una promesa que no puede sostener.
   */
  encrypted?: boolean;
  /** Nudges and winks in a group, switched on by an admin (José, 21/10). In a 1:1 they always go. */
  funAllowed?: boolean;
  /** What the members of a group may do, set by its admins (pending 8); unset = `DEFAULT_MEMBER_PERMISSIONS`. */
  memberPermissions?: { editInfo?: boolean; sendMessages?: boolean; addMembers?: boolean; pinMessages?: boolean };
  /** In a 1:1, who of the two blocked the other (pending 9); while it has anyone, nobody writes. */
  blockedBy?: Types.ObjectId[];
  /** Disappearing messages (R31/10-B6): the seconds each NEW message lives; unset = off. */
  disappearSeconds?: number;
  /** The soonest `disappearsAt` still in the base: the sweep visits only chats that have one due. */
  nextDisappearAt?: Date;
  /** Apps an admin took out of this channel (pending 91): they do not rejoin on their own. */
  appsRemoved?: Types.ObjectId[];
  /** A Dali prospect's channel (BOTS-API §c-prospectos): agentes' id, sent back in `message.created`. */
  prospectId?: string;
  /** «No es cliente» (José 16/12): up to this message it counts as read for everybody (`bots/prospectListing.ts`). */
  quietSeq?: number;
  /** …and it stays so, without ringing, until the person writes again. */
  quietAsleep?: boolean;
  /** A WhatsApp group mirrored into Dali (fase 1, agentes 20/11): its jid, sent back as `whatsapp_id`. */
  whatsappId?: string;
  /** Birthdays on in this chat (pending 17), and the day each member's was announced. */
  birthdaysOn?: boolean;
  birthdayNotices?: Record<string, string>;
  /** The day each member's birthday was told to the admins the day before (pending 72). */
  birthdayHeadsUps?: Record<string, string>;
  /** Mensajes fijados arriba del chat (19/10): hasta 3, cada uno con su vencimiento. */
  fijados?: { seq: number; por: Types.ObjectId; en: Date; hasta: Date }[];
  /** A notes chat's saved links sorted by category (José 18/11, `linkSorting.ts`); off unless switched on. */
  /** José 10/12: this notes chat is a personal debt (`debtModel.ts`): the chat shows what is left and its payments. */
  debtId?: Types.ObjectId;
  linkSorting?: { enabled: boolean; categories: { _id: Types.ObjectId; name: string; by: 'lila' | 'user' }[] };
}

/** El resumen de un hilo, guardado en su raíz (E3). */
export type ResumenDeHilo = { respuestas: number; ultimaEn?: Date; ultimaSeq?: number; autores?: string[] };

export interface Message {
  _id: Types.ObjectId;
  chatId: Types.ObjectId;
  seq: number;
  senderId: Types.ObjectId;
  clientKey: string;
  kind: 'text' | 'image' | 'video' | 'audio' | 'file' | 'event' | 'poll' | 'reminder' | 'checklist' | 'system' | 'sticker' | 'zumbido' | 'guino' | 'contact' | 'location';
  /** A shared contact (pending 9): `userId` when that number is on Lilachat. */
  contact?: { name: string; phone: string; userId?: Types.ObjectId };
  /** A shared location (pending 11): the point and how sure the phone was of it (m). `name`/`address`: a forwarded WhatsApp location's venue (agentes 23/11); a live GPS fix never has them. */
  location?: { lat: number; lng: number; accuracy?: number; name?: string; address?: string; liveUntil?: Date; endedAt?: Date; updatedAt?: Date };
  body?: string;
  /** A wink's id from the shared catalog (`WINKS`), with kind `guino`. */
  wink?: string;
  /**
   * La encuesta o el evento que este mensaje publica en el chat (José, 18/10).
   * El mensaje lleva solo la referencia: los votos y las confirmaciones cambian
   * y se leen de la encuesta o del evento, no se copian acá.
   */
  ref?: MessageRef;
  /** A bot's card (`specs/BOTS-API.spec.md` §b): `body` carries its summary for the list, notices and search. */
  card?: BotCard;
  /** A bot's photos and videos, drawn as a person's album (José via agentes 09/11); `body` says how many. */
  files?: GalleryItem[];
  /** An app's answer to a command, sent to the channel by who asked (José, 23/10): drawn as «José usó /clima» on top. */
  /** Who asked for an app's answer posted in a channel: «Ana usó /clima», or «Pedido por Ana» for an action of the «+» (`shortcut`). */
  sharedBy?: { userId: Types.ObjectId; name: string; command: string; shortcut?: true };
  /** José 13/11: a copy of another chat's message, shown «Reenviado» like WhatsApp. */
  forwarded?: boolean;
  /** A message an app posted to a client's channel (pending 21, §157): what it is about. */
  clientRef?: { kind: string; serviceId?: string; recordId?: string; visitId?: string };
  /** The prospect wrote it on WhatsApp and the bot carried it (Dali, §c-prospectos). */
  prospect?: { name: string; phone?: string; sentAt?: string; adTitle?: string };
  /** A bot's own `idempotency_key` on the message it posted (agentes 20/11): echoed back in `message.reply_to` when someone replies to it. */
  botIdempotencyKey?: string;
  /**
   * El sobre cifrado, en los chats secretos. Cuando está, `body` NO está: son
   * excluyentes, y guardar los dos anularía el cifrado en la práctica.
   */
  envelope?: { v: number; nonce: string; ciphertext: string };
  media?: {
    mediaId: string;
    thumbUrl?: string;
    url?: string;
    width?: number;
    height?: number;
    /** La onda de una nota de voz (FL9): barras de 0 a 100. */
    onda?: number[];
    mime?: string;
    /** An animated sticker of my own (pending 37): it plays a while and stops, like the pack's. */
    animated?: boolean;
    /** A sticker with sound (José 26/11): it arrives muted; a tap plays this three times. */
    audioUrl?: string;
    /** Burned with the camera's stamp at the bottom: the bubble crops from there (José 13/11). */
    stamped?: boolean;
    /** Sent together with other photos or videos (pending 12): the chat draws one card. */
    album?: string;
    /** A PDF's pages (José 17/11): the card says «3 páginas · 255 KB · PDF» under its first page. */
    pages?: number;
    /**
     * El nombre ORIGINAL del archivo y su tamaño.
     *
     * Sin esto un PDF llegaba al chat como un rectángulo sin nombre: el
     * `mediaId` es el nombre en el storage (`file-2026-08-30T…pdf`), que no le
     * dice nada a nadie. Para fotos y videos no hace falta —se ven— pero un
     * documento ES su nombre.
     */
    fileName?: string;
    sizeBytes?: number;
    /** Duración de una nota de voz en ms. */
    durationMs?: number;
  };
  /**
   * El aviso de un cambio del grupo, en `kind: 'system'`.
   *
   * Se guarda el EVENTO y los ids, no la frase: el server solo conoce el nombre
   * que cada uno se puso, y el que quien mira reconoce es el de su agenda. La
   * frase la arma el teléfono (`textoDeAviso`). `body` lleva una versión con los
   * nombres del server, que es lo que se ve en la notificación y en la web.
   */
  system?: {
    evento: string;
    targetId?: string;
    valor?: string;
    /**
     * Quién y a quién, con lo que hace falta para que el TELÉFONO resuelva el
     * nombre contra su agenda. Se guardan al escribir el aviso, no se resuelven
     * al leerlo: es un hecho pasado —«el 30/08 Wilson agregó a Ana»— y una
     * consulta por mensaje al servir sería cara para algo que no cambia.
     */
    quien?: { phone?: string; name?: string };
    aQuien?: { phone?: string; name?: string };
  };
  replyToSeq?: number;
  /** Las @menciones del texto (José, 18/10), ya validadas (`validarMenciones`). */
  menciones?: { userId: string; desde: number; largo: number }[];
  /** E3 (20/10): es una respuesta en el hilo de este `seq` (la raíz). */
  hiloDe?: number;
  /** La respuesta del hilo se ve también en el chat («También enviar al chat»). */
  enElChat?: boolean;
  /** The lane of an app's reply inside its thread (José 23/12: the order's plant and site threads, `threadLanes.ts`). */
  hiloCarril?: string;
  /** En la RAÍZ: cuántas respuestas, la última y los 3 últimos que respondieron. */
  hilo?: ResumenDeHilo;
  /** Reacciones (20/10): una por persona, en el orden en que llegaron. */
  reacciones?: { userId: string; emoji: string; en: Date }[];
  editedAt?: Date;
  /**
   * Cuándo se borró, si se borró (27/08/2026).
   *
   * El campo ya estaba declarado pero sin schema ni uso: era una intención, no
   * una función. Al implementarlo se decidió que el contenido **se va de
   * verdad** —`body`, `envelope` y `media` quedan vacíos—: una bandera que
   * conserva el texto es una mentira, porque el server guarda las
   * conversaciones en claro (§32 del as-is).
   *
   * El `seq`, el autor y la fecha SÍ se conservan: sostienen el orden y la
   * sincronización por cursor. Borrarlos dejaría huecos en la numeración que los
   * clientes leen como mensajes por descargar.
   */
  deletedAt?: Date;
  /** When it disappears (R31/10-B6): stamped at sending from the chat's timer; devices hide it from then on. */
  disappearsAt?: Date;
  /** Es una auto-respuesta de ausente (F11): NO dispara otra (corta los loops). */
  autoReply?: boolean;
  /** The card of the link of a notes chat sorted by category (José 18/11, `linkSorting.ts`). */
  link?: LinkCard;
  /** Where its photo, video or document was kept in a client's service Drive (José 22/12, `driveSaves.ts`). */
  driveCopy?: DriveCopy;
  /** Whether its photo or video went to the client's WhatsApp group, or was left out (José 23/12, `clientWhatsapp.ts`). */
  whatsappForward?: WhatsappForward;
  /** A bot message's photos and videos sent to the client's group, by their place in `files` (José 25/12). */
  whatsappFiles?: Record<string, WhatsappForward>;
  /** Sent from the client's «WhatsApp» tab: the batch it goes to the group with, once all of it is up (José 24/12). */
  whatsappBatch?: WhatsappUpload;
  /** The draft reports its photo went to, one per report and tramo (José 23/12, `reportPhotoSaves.ts`). */
  reportCopies?: ReportCopy[];
  /** Status marks bots put on it, by `<botId>:<key>` (José 25/12, `bots/botMarks.ts`): «Registrado en Portal». */
  botMarks?: BotMarks;
  at: Date;
}

export interface Receipt {
  chatId: Types.ObjectId;
  userId: Types.ObjectId;
  deliveredSeq: number;
  readSeq: number;
  /** José 13/11: WHEN each cursor advanced (the last few), so «Info» says the time, like WhatsApp. */
  readLog?: ReceiptMark[];
  deliveredLog?: ReceiptMark[];
  /** José 16/11: how far this person read each thread, root seq → reply seq (`threadReads.ts`). */
  threadSeq?: Map<string, number> | Record<string, number>;
}

export type ReceiptMark = { seq: number; at: Date };

const chatSchema = new Schema<Chat>(
  {
    kind: { type: String, enum: ['direct', 'group', 'notas'], required: true },
    name: { type: String },
    avatarMediaId: { type: String },
    avatarUrl: { type: String },
    descripcion: { type: String },
    propio: { type: Boolean },
    funAllowed: { type: Boolean },
    memberPermissions: { type: { editInfo: Boolean, sendMessages: Boolean, addMembers: Boolean, pinMessages: Boolean, _id: false }, default: undefined },
    appsRemoved: { type: [Schema.Types.ObjectId], default: undefined },
    prospectId: { type: String },
    quietSeq: { type: Number },
    quietAsleep: { type: Boolean },
    whatsappId: { type: String },
    birthdaysOn: { type: Boolean },
    birthdayNotices: { type: Map, of: String, default: undefined },
    birthdayHeadsUps: { type: Map, of: String, default: undefined },
    workspaceId: { type: Schema.Types.ObjectId },
    channel: { visibility: { type: String, enum: ['public', 'private'] }, shared: { type: Boolean } },
    suspendedMembers: {
      type: [{ userId: { type: Schema.Types.ObjectId, required: true }, role: { type: String, enum: ['admin', 'member'] }, joinedAt: { type: Date }, _id: false }],
      default: undefined,
    },
    deletedChannel: {
      type: { name: String, visibility: { type: String, enum: ['public', 'private'] }, deletedAt: Date, deletedBy: Schema.Types.ObjectId, members: [{ userId: Schema.Types.ObjectId, role: { type: String, enum: ['admin', 'member'] }, _id: false }], _id: false },
      default: undefined,
    },
    members: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        role: { type: String, enum: ['admin', 'member'], default: 'member' },
        joinedAt: { type: Date, default: Date.now },
        muted: { type: Boolean },
        avisos: { type: String, enum: ['nada'] },
        mutedUntil: { type: Date },
        quietHours: { type: { days: [Number], from: String, to: String, tz: String, _id: false }, default: undefined },
        contactNote: { type: { text: String, _id: false }, default: undefined },
        pinned: { type: Boolean },
        archived: { type: Boolean },
        markedUnread: { type: Boolean },
        borradoHasta: { type: Number },
      },
    ],
    lastSeq: { type: Number, default: 0 },
    lastMainSeq: { type: Number },
    encrypted: { type: Boolean, default: false },
    blockedBy: { type: [Schema.Types.ObjectId], default: undefined },
    disappearSeconds: { type: Number },
    nextDisappearAt: { type: Date },
    fijados: {
      type: [{ seq: { type: Number, required: true }, por: { type: Schema.Types.ObjectId, required: true }, en: { type: Date, required: true }, hasta: { type: Date, required: true }, _id: false }],
      default: undefined,
    },
    debtId: { type: Schema.Types.ObjectId, default: undefined },
    linkSorting: {
      type: { enabled: { type: Boolean, default: false }, categories: [{ name: { type: String, required: true }, by: { type: String, enum: ['lila', 'user'] } }], _id: false },
      default: undefined,
    },
  },
  { timestamps: true }
);
// «Mis chats» es LA consulta de la app: se hace una vez por arranque y por
// reconexión, así que va indexada por miembro.
chatSchema.index({ 'members.userId': 1 });
chatSchema.index({ workspaceId: 1 }, { sparse: true });
// The sweep of disappearing messages (R31/10-B6): only chats with something due. Created with José's OK.
chatSchema.index({ nextDisappearAt: 1 }, { sparse: true });

const messageSchema = new Schema<Message>(
  {
    chatId: { type: Schema.Types.ObjectId, ref: 'Chat', required: true },
    seq: { type: Number, required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    clientKey: { type: String, required: true },
    kind: {
      type: String,
      enum: ['text', 'image', 'video', 'audio', 'file', 'event', 'poll', 'reminder', 'checklist', 'system', 'sticker', 'zumbido', 'guino', 'contact', 'location'],
      default: 'text',
    },
    body: { type: String },
    contact: { type: new Schema({ name: { type: String, required: true }, phone: { type: String, required: true }, userId: { type: Schema.Types.ObjectId } }, { _id: false }) },
    // Live location (pending 11): until when it follows the phone, when it was stopped and the last fix.
    location: { type: new Schema({ lat: { type: Number, required: true }, lng: { type: Number, required: true }, accuracy: { type: Number }, name: { type: String }, address: { type: String }, liveUntil: { type: Date }, endedAt: { type: Date }, updatedAt: { type: Date } }, { _id: false }) },
    wink: { type: String },
    ref: {
      type: new Schema({ tipo: { type: String, enum: ['encuesta', 'evento', 'recordatorio', 'checklist', 'deuda'], required: true }, id: { type: String, required: true } }, { _id: false }),
    },
    // Validated by `validateBotCard` (shared) before it gets here.
    card: { type: Schema.Types.Mixed },
    // Validated by `validateBotFiles` (shared): Constroad hosts, images and videos, up to 20.
    files: { type: Schema.Types.Mixed, default: undefined },
    sharedBy: { userId: Schema.Types.ObjectId, name: String, command: String, shortcut: Boolean },
    forwarded: { type: Boolean },
    clientRef: { type: new Schema({ kind: String, serviceId: String, recordId: String, visitId: String }, { _id: false }), default: undefined },
    prospect: { type: new Schema({ name: String, phone: String, sentAt: String, adTitle: String }, { _id: false }), default: undefined },
    botIdempotencyKey: { type: String },
    link: {
      type: new Schema(
        { url: String, platform: String, format: String, status: String, author: String, text: String, imageUrl: String, commentBait: String, categoryId: String, categoryBy: { type: String, enum: ['lila', 'user'] } },
        { _id: false }
      ),
      default: undefined,
    },
    driveCopy: {
      type: new Schema(
        { serviceId: String, folder: [String], name: String, status: { type: String, enum: ['queued', 'saving', 'done', 'failed'] }, by: String, at: String, mediaId: String, message: String },
        { _id: false }
      ),
      default: undefined,
    },
    whatsappForward: {
      type: new Schema({ status: { type: String, enum: ['sending', 'sent', 'later', 'skipped', 'failed'] }, by: String, at: String, group: String, message: String }, { _id: false }),
      default: undefined,
    },
    // A bot message's photos and videos sent to the client's group, each by its place in `files` (José 25/12).
    whatsappFiles: { type: Schema.Types.Mixed, default: undefined },
    whatsappBatch: {
      type: new Schema({ groupKey: String, serviceId: String, batch: String, total: Number }, { _id: false }),
      default: undefined,
    },
    // Bots' status marks by `<botId>:<key>` (José 25/12): written per slot, `botMarks.<slot>`.
    botMarks: { type: Schema.Types.Mixed, default: undefined },
    reportCopies: {
      type: [new Schema({ serviceId: String, reportId: String, tramoId: String, label: String, status: { type: String, enum: ['queued', 'saving', 'done', 'failed'] }, by: String, at: String, photoId: String, message: String }, { _id: false })],
      default: undefined,
    },
    envelope: {
      v: { type: Number },
      nonce: { type: String },
      ciphertext: { type: String },
    },
    system: {
      type: new Schema(
        {
          evento: { type: String, required: true },
          targetId: String,
          valor: String,
          quien: { type: new Schema({ phone: String, name: String }, { _id: false }) },
          aQuien: { type: new Schema({ phone: String, name: String }, { _id: false }) },
        },
        { _id: false }
      ),
    },
    media: {
      mediaId: String,
      thumbUrl: String,
      url: String,
      width: Number,
      height: Number,
      onda: { type: [Number], default: undefined },
      mime: String,
      animated: Boolean,
      audioUrl: String,
      stamped: Boolean,
      album: String,
      pages: Number,
          fileName: String,
      sizeBytes: Number,
      durationMs: Number,
    },
    replyToSeq: { type: Number },
    menciones: {
      type: [new Schema({ userId: { type: String, required: true }, desde: { type: Number, required: true }, largo: { type: Number, required: true } }, { _id: false })],
      default: undefined,
    },
    hiloDe: { type: Number },
    enElChat: { type: Boolean },
    hiloCarril: { type: String },
    hilo: { type: new Schema({ respuestas: { type: Number, default: 0 }, ultimaEn: Date, ultimaSeq: Number, autores: { type: [String], default: undefined } }, { _id: false }) },
    reacciones: {
      type: [new Schema({ userId: { type: String, required: true }, emoji: { type: String, required: true }, en: { type: Date, required: true } }, { _id: false })],
      default: undefined,
    },
    editedAt: { type: Date },
    deletedAt: { type: Date },
    disappearsAt: { type: Date },
    autoReply: { type: Boolean, default: false },
    at: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
// El orden de la conversación, y la garantía de que no haya dos con el mismo
// número aunque dos escrituras corran a la vez.
messageSchema.index({ chatId: 1, seq: 1 }, { unique: true });
/** «Medios» (`mediaLibraryRoutes.ts`): a chat's photos, videos, documents or links, newest first. Created in the vault on 21/10 with José's OK. */
messageSchema.index({ chatId: 1, kind: 1, at: -1 });
/** A card's message by what it shows (`ref.id`): the chat queue and the checklists find their card without walking the chat. Created in the vault on 22/10 with José's OK. */
messageSchema.index({ chatId: 1, 'ref.id': 1 });
// The files of one send from the client's WhatsApp tab, counted as each lands (José 24/12).
messageSchema.index({ chatId: 1, 'whatsappBatch.batch': 1 }, { partialFilterExpression: { whatsappBatch: { $exists: true } } });
/** «Menciones y actividad» (`activityRoutes.ts`): partial, so they only hold messages with a mention, a thread or a reaction. Created in the vault on 22/10 with José's OK. */
messageSchema.index({ chatId: 1, 'menciones.userId': 1, at: -1 }, { partialFilterExpression: { menciones: { $exists: true } } });
messageSchema.index({ chatId: 1, 'hilo.ultimaEn': -1 }, { partialFilterExpression: { 'hilo.respuestas': { $gt: 0 } } });
messageSchema.index({ chatId: 1, senderId: 1, at: -1 }, { partialFilterExpression: { reacciones: { $exists: true } } });
// La idempotencia, en la BASE y no solo en el código: es la última línea de
// defensa contra el reintento de la cola offline. Lleva `senderId` porque dos
// personas pueden generar la misma clave sin saberlo.
messageSchema.index({ chatId: 1, senderId: 1, clientKey: 1 }, { unique: true });

const receiptSchema = new Schema<Receipt>(
  {
    chatId: { type: Schema.Types.ObjectId, ref: 'Chat', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deliveredSeq: { type: Number, default: 0 },
    readSeq: { type: Number, default: 0 },
    readLog: { type: [{ seq: Number, at: Date, _id: false }], default: undefined },
    deliveredLog: { type: [{ seq: Number, at: Date, _id: false }], default: undefined },
    threadSeq: { type: Map, of: Number, default: undefined },
  },
  { timestamps: true }
);
receiptSchema.index({ chatId: 1, userId: 1 }, { unique: true });

export const ChatModel: Model<Chat> =
  (mongoose.models.Chat as Model<Chat>) ?? mongoose.model<Chat>('Chat', chatSchema);
export const MessageModel: Model<Message> =
  (mongoose.models.Message as Model<Message>) ?? mongoose.model<Message>('Message', messageSchema);
export const ReceiptModel: Model<Receipt> =
  (mongoose.models.Receipt as Model<Receipt>) ?? mongoose.model<Receipt>('Receipt', receiptSchema);

/**
 * What people can react to, reply, thread, pin or star (José, 21/10): any
 * message and the highlighted notices (a reminder that rang, an event coming
 * up), never the grey notices. Same rule as `actsAsMessage` in shared.
 */
export const ACTS_AS_MESSAGE_FILTER: QueryFilter<Message> = { $or: [{ kind: { $ne: 'system' } }, { 'system.evento': { $in: [...HIGHLIGHTED_NOTICE_EVENTS] } }] };

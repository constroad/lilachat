import type { BotMarks, DriveCopy, LinkCard, LiveLocation, ReportCopy } from '@lilachat/shared';
import type { BotCard, GalleryItem } from '@lilachat/shared';
import type { MencionEnMensaje, NotificationLevel, OutboxItem, Reaccion, ResumenDeHiloEnCliente, VistaDelFijado } from '@lilachat/shared';

/**
 * Las formas que devuelve el server, copiadas de `server/src/listaDeChats.ts`
 * y `server/src/messageView.ts` — no recordadas.
 *
 * Hasta W1 (19/10/2026) la web leía `createdAt`, un campo que el server nunca
 * mandó (es `at`): la hora y el chip del día salían vacíos. Los tipos describían
 * un contrato inventado y TypeScript no puede saber eso.
 *
 * `online` y `typingName` NO vienen del endpoint: los pinta el socket sobre la
 * lista ya cargada.
 */
export type ChatSummary = {
  id: string;
  kind: 'direct' | 'group' | 'notas';
  /** A chat of a company space, and a channel there (E1/E2): always in the Slack format. */
  workspaceId?: string;
  /** A 1:1 with an app's bot (design e-23): it goes to «Apps», not to the direct messages. */
  appId?: string;
  channel?: { visibility: string; /** José 11/11: shared with other spaces. */ shared?: boolean };
  /** José 11/11: a channel of another space shared into this one; it lists under that space's name. */
  sharedFrom?: { workspaceId: string; name: string; logoUrl?: string };
  /** El chat contigo («Tú · Envíate un mensaje», 20/10). */
  propio?: boolean;
  name?: string;
  /** El teléfono de la otra persona, solo en chats 1:1. */
  phone?: string;
  memberIds: string[];
  /** Los otros miembros cuyo acuse cuenta para mis checks. */
  acuseDe?: string[];
  lastSeq: number;
  unread: number;
  lastMessage: {
    seq: number;
    body?: string;
    kind?: string;
    senderId: string;
    at: string;
    /** Un aviso: la lista arma la frase como la conversación (W3b). */
    system?: ChatMessage['system'];
    /** Borrado para todos (19/10): la vista previa lo dice. */
    deletedAt?: string;
    /** E3: fue una respuesta en un hilo. */
    /** A wink's id: the list plays its sound (José, 21/10). */
    wink?: string;
    hiloDe?: number;
    /** The file's type: a GIF says «GIF», not «Foto» (pending 53). */
    mime?: string;
    /** The small image beside the preview: sticker, photo, GIF or video frame (pending 57). */
    thumb?: string;
  } | null;
  othersReadSeq: number;
  othersDeliveredSeq: number;
  encrypted?: boolean;
  avatarUrl?: string;
  /** Nudges and winks switched on by an admin of the group (José, 21/10). */
  funAllowed?: boolean;
  /** A Dali prospect's channel: the space lists it in its inbox (BOTS-API fase 2). */
  prospect?: true;
  /** A WhatsApp group mirrored into Dali's Chats tab (fase 1, agentes 20/11): its own section there. */
  whatsapp?: true;
  /** Birthdays on in this chat (pending 17). */
  birthdaysOn?: boolean;
  muted?: boolean;
  /** R31/10: when my «8 horas» or «1 semana» silence ends. */
  mutedUntil?: string;
  /** E3b: todo / menciones / nada (from the server; older data only has `muted`). */
  avisos?: NotificationLevel;
  pinned?: boolean;
  archived?: boolean;
  markedUnread?: boolean;
  /** Mensajes fijados arriba del chat (19/10), el más reciente primero. */
  fijados?: FijadoEnLista[];
  online?: boolean;
  typingName?: string | null;
  /** A notes chat with «Ordenar enlaces por categoría» on (José 18/11): its header opens the page «Enlaces» (16/12). */
  linksSorted?: true;
  /** José 10/12: this notes chat is a personal debt; its summary and its payments (`debts/`). */
  debtId?: string;
};

/** Un fijado como lo manda la lista (`server/src/mensajesFijados.ts`). */
export type FijadoEnLista = { seq: number; por: string; en: string; hasta: string; vista: VistaDelFijado };

export type MessageRef = { tipo: 'encuesta' | 'evento' | 'recordatorio' | 'checklist' | 'deuda'; id: string };

export type ChatMessage = {
  _id?: string;
  chatId: string;
  seq: number;
  senderId: string;
  clientKey: string;
  kind: string;
  body?: string;
  /** A wink's id (kind `guino`, José 21/10). */
  wink?: string;
  /** A shared contact (kind `contact`, pending 9): `userId` when that number is on Lilachat. */
  contact?: { name: string; phone: string; userId?: string };
  /** A shared location (kind `location`, pending 11). */
  location?: LiveLocation;
  /** A bot's card (`specs/BOTS-API.spec.md` §b): `body` carries its summary. */
  card?: BotCard;
  /** What an app's message points to: a technical visit's card carries its id (lv01, agentes 14/11). */
  clientRef?: { kind?: string; serviceId?: string; recordId?: string; visitId?: string };
  /** A bot's photos and videos, drawn as an album (José via agentes 09/11). */
  files?: GalleryItem[];
  /** A Dali prospect wrote it on WhatsApp (§c-prospectos, 16/11): their name, not the bot's that delivered it. */
  prospect?: { name: string; phone: string; sentAt?: string; adTitle?: string };
  /** An app's answer sent to the channel by who asked: «José usó /clima» on top. */
  sharedBy?: { name: string; command: string; shortcut?: boolean };
  /** José 13/11: a copy forwarded from another chat. */
  forwarded?: boolean;
  /** The stored card of a link in a notes chat with links sorted (José 18/11): category, author, text. */
  link?: LinkCard;
  /** Where its photo, video or document was kept in a client's service Drive (José 22/12). */
  driveCopy?: DriveCopy;
  /** The draft reports its photo went to, one per report and tramo (José 23/12). */
  reportCopies?: ReportCopy[];
  /** Status marks bots put on it, by `<botId>:<key>` (José 25/12): «Registrado en Portal». */
  botMarks?: BotMarks;
  /** El sobre de un chat secreto: llega EN VEZ de `body`. La web no lo abre. */
  envelope?: { v: number; nonce: string; ciphertext: string };
  ref?: MessageRef;
  menciones?: MencionEnMensaje[];
  /** E3: respuesta en el hilo de este `seq`; `enElChat` = también en el chat. */
  hiloDe?: number;
  enElChat?: boolean;
  /** An app's reply in a lane of its card's thread («planta», «obra»; José 23/12). */
  hiloCarril?: string;
  /** En la raíz: el resumen de su hilo. */
  hilo?: ResumenDeHiloEnCliente;
  /** Reacciones (20/10): una por persona. */
  reacciones?: Reaccion[];
  media?: {
    mediaId?: string;
    url?: string;
    thumbUrl?: string;
    mime?: string;
    fileName?: string;
    sizeBytes?: number;
    /** A PDF's pages (José 17/11). */
    pages?: number;
    durationMs?: number;
    width?: number;
    height?: number;
    onda?: number[];
    /** An animated sticker of my own (pending 37). */
    animated?: boolean;
    /** A sticker with sound (José 26/11): it arrives muted and plays on a tap. */
    audioUrl?: string;
    /** Burned with the camera's stamp at the bottom: the bubble crops from there (José 13/11). */
    stamped?: boolean;
    /** Sent together with other photos (pending 12): drawn as one card. */
    album?: string;
  };
  /** Un aviso del server (W3/19-10): la frase se arma acá, con los nombres de quien mira. */
  system?: { evento: string; valor?: string; targetId?: string; quien?: { phone?: string; name?: string }; aQuien?: { phone?: string; name?: string } };
  deletedAt?: string;
  /** R31/10-B6: when it disappears; past it nothing is drawn. */
  disappearsAt?: string;
  replyToSeq?: number;
  editedAt?: string;
  at: string;
};

/**
 * Lo que se dibuja: un mensaje del server o uno de la cola que todavía no
 * confirmó (`estado`). Viven en tablas distintas de la base local y se juntan
 * recién al pintar.
 */
export type MensajeEnPantalla = ChatMessage & {
  estado?: 'enviando' | 'fallido';
  motivoDelFallo?: string;
  /** 0→1 de un archivo que sube (19/10): el anillo sobre la foto. */
  progreso?: number;
};

/** Un ítem de la cola, con la hora local para ordenar lo pendiente. */
export type EnvioPendiente = OutboxItem;

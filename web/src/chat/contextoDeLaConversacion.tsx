import { createContext, useContext } from 'react';
import type { AgendaReminder, WinkId } from '@lilachat/shared';
import type { DetalleDelChat } from './useDetalleDelChat';
import type { MessageSelectionController } from './seleccion/useMessageSelection';
import type { ChatSummary, MensajeEnPantalla } from './types';
import type { ThreadLane } from './hilos/threadLane';

/** Lo que se puede pedir sobre un mensaje desde su menú (W2). */
export type AccionSobreMensaje = 'responder' | 'hilo' | 'copiar' | 'reenviar' | 'seleccionar' | 'editar' | 'info' | 'eliminar' | 'fijar' | 'desfijar' | 'destacar' | 'quitarDestacado';
/** What the menu of a sticker offers (20/10): keep it in «Mis stickers» or as a favorite. */
/** `gif`: a GIF of the chat becomes my animated sticker (pending 37, José 22/10). */
export type StickerAction = 'keep' | 'favorite' | 'gif';

/**
 * Lo que las burbujas necesitan del chat abierto, sin pasarlo por cada nivel
 * (Conversación → lista virtualizada → fila → burbuja → menú).
 */
export type ContextoDeLaConversacion = {
  yo: string;
  jwt: string;
  chat: ChatSummary;
  detalle: DetalleDelChat | null;
  /** id → nombre que ve esta persona, para autores y menciones. */
  nombres: ReadonlyMap<string, string>;
  /** Inside the thread panel: replies there do not show «Respondió en un hilo». */
  inThread?: boolean;
  /** The Slack format (design `s-01`): flat rows with name, role and time instead of bubbles. */
  flat?: boolean;
  /** The pill next to a name in that format: «Admin», «Tú»… */
  badgeOf?: (senderId: string) => string | null;
  /** The author is an installed app (Lila): robot avatar (§118.2, point 8). */
  isAppOf?: (senderId: string) => boolean;
  /** Member photos for the thread chip and root (backlog 18: only initials showed). */
  photos?: ReadonlyMap<string, string>;
  /** The name or the photo of an author opens their card (José, 25/10). Without it (a thread panel, a secret chat), they are plain. */
  onViewPerson?: (userId: string) => void;
  /** El mensaje citado por `replyToSeq`, si está cargado. */
  citado: (seq: number) => MensajeEnPantalla | undefined;
  onAccion: (mensaje: MensajeEnPantalla, accion: AccionSobreMensaje) => void;
  /** Abrir una foto en el visor del chat. */
  onVerFoto: (mensaje: MensajeEnPantalla) => void;
  /** Calls off a file going up (17/12): the × over its ring. */
  onCancelUpload?: (clientKey: string) => void;
  /** A PDF opens in the web's own viewer (José, 21/10); a DWG or DXF in the plan viewer, or as its PDF with `asPdf` (José 29/12). */
  onVerPdf?: (mensaje: MensajeEnPantalla, options?: { asPdf?: boolean }) => void;
  /** «Saludar 👋» on «X se unió a Lilachat» (José, 21/10), until I write something after it. */
  onGreet?: () => void;
  canGreet?: (noticeSeq: number) => boolean;
  /** Fijar mensajes (19/10): en un grupo, solo los admins. */
  puedeFijar: boolean;
  fijados: ReadonlySet<number>;
  /** E3: abrir el hilo de una raíz, y si tiene respuestas que no vi. Sin esto (en el panel del hilo), no hay chip. */
  /** `lane`: only that lane of a card's thread, without the composer (José 23/12). */
  onAbrirHilo?: (seq: number, lane?: ThreadLane) => void;
  hiloConNuevas?: (seq: number) => boolean;
  /** Reaccionar (20/10). Sin esto (chat secreto), no hay botón. */
  onReaccionar?: (seq: number, emoji: string | null) => void;
  /** Los que destaqué (20/10): estrella en el pie y «Destacar / Quitar» en el menú. */
  destacados?: ReadonlySet<number>;
  /** Keep a sticker from the chat (20/10). Without it (secret chat), the menu does not offer it. */
  onStickerAction?: (mensaje: MensajeEnPantalla, action: StickerAction) => void;
  /** Editar un recordatorio del chat (W3c). Sin esto (sin permiso), la tarjeta no ofrece editar. */
  onEditarRecordatorio?: (recordatorio: AgendaReminder) => void;
  /** «Devolver» on an attack wink (José, 02/11): send it straight back. Without it (winks off here), the card does not offer it. */
  onReturnWink?: (wink: WinkId) => void;
  /** «Registrar como pago» on a file of a debt's chat (José 10/12). Without it (another chat, a debt already paid), the menu does not offer it. */
  onRegisterPayment?: (mensaje: MensajeEnPantalla) => void;
  /** «Guardar en el Drive» (José 22/12): the action for these messages, when all can go to the channel's Drive. */
  onSaveToDrive?: (chosen: readonly MensajeEnPantalla[]) => (() => void) | undefined;
  /** «Agregar al informe» (José 23/12): the menu offers it on a photo of a client's channel, for who sees its reports. */
  onAddToReport?: (chosen: readonly MensajeEnPantalla[]) => { onAdd?: () => void; addable: boolean };
  /** Choosing several messages to forward (José 14/12). Without it (a thread panel), rows are never checkable. */
  selection?: MessageSelectionController;
};

export const ConversacionContext = createContext<ContextoDeLaConversacion | null>(null);

export function useConversacion(): ContextoDeLaConversacion {
  const contexto = useContext(ConversacionContext);
  if (!contexto) throw new Error('useConversacion fuera de una conversación');
  return contexto;
}

import { createContext, useContext } from 'react';
import { Check, Clock } from 'lucide-react';
import { whatsappPendingLine, whatsappSentChip, whatsappWaitingChip, type WhatsappMark } from '@lilachat/shared';
import type { MensajeEnPantalla } from '../../../chat/types';
import type { BotFilePick } from './clientWhatsappStore';
import { WhatsappIcon } from './WhatsappIcon';

/**
 * Under a photo, video or album of a client's channel: whether it went to the client's WhatsApp group or waits
 * (José 23/12, prototype `.wachip`), and the photo menu's «Enviar al grupo de WhatsApp». Only provided for a space's
 * admin when the client has a group (`Conversation.tsx`); without it, nothing.
 */
export type WhatsappMarksValue = {
  marks: ReadonlyMap<number, WhatsappMark>;
  /** The group a mark without its own name went to. */
  groupName: string;
  /** The menu's action for these messages (the whole album), when some can still go. */
  offerFor: (chosen: readonly MensajeEnPantalla[]) => (() => void) | undefined;
  /** «Enviar al grupo de WhatsApp» of one bot photo or video, with a message to edit (José 25/12). */
  sendBotFile?: (pick: BotFilePick) => void;
};
export const WhatsappMarksContext = createContext<WhatsappMarksValue | null>(null);
export const useWhatsappMarks = () => useContext(WhatsappMarksContext);

const CHIP = 'flex min-h-[32px] w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12.5px] font-bold motion-safe:animate-[prompt-rise_340ms_cubic-bezier(0.2,0.8,0.2,1)]';

/** «En el grupo · X» or «3 en el grupo · X». */
function sentLine(count: number, single: boolean, group: string): string {
  return single ? whatsappSentChip(group) : `${count} en el grupo · ${group}`;
}

export function WhatsappMarkChip({ mensaje, album, mio, edge }: { mensaje: MensajeEnPantalla; album?: readonly MensajeEnPantalla[]; mio: boolean; edge: boolean }) {
  const context = useWhatsappMarks();
  if (!context || mensaje.estado) return null;
  const items = album?.length ? album : [mensaje];
  const marks = items.map((one) => context.marks.get(one.seq)).filter((one): one is WhatsappMark => Boolean(one));
  const sent = marks.filter((one) => one.status === 'sent');
  const waiting = marks.filter((one) => one.status === 'later');
  if (!sent.length && !waiting.length) return null;
  const single = items.length === 1;
  const tint = mio ? 'bg-on-burbuja-propia/10' : 'bg-on-burbuja-ajena/10';
  return (
    <div data-testid={`whatsapp-marca-${mensaje.seq}`} className={`flex flex-col gap-1 ${edge ? 'px-1.5 pt-1.5' : 'pt-1.5'}`}>
      {sent.length ? (
        <p className={`${CHIP} ${tint}`}>
          <WhatsappIcon size={15} />
          <span className="min-w-0 flex-1 truncate">{sentLine(sent.length, single, sent[0]?.group ?? context.groupName)}</span>
          <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-en-linea text-on-avatar dark:text-background">
            <Check size={11} strokeWidth={3.2} aria-hidden />
          </span>
        </p>
      ) : null}
      {waiting.length ? (
        <p className={`${CHIP} ${tint} opacity-75`}>
          <WhatsappIcon size={15} />
          <span className="min-w-0 flex-1 truncate">{single ? whatsappWaitingChip : whatsappPendingLine(waiting.length)}</span>
          <Clock size={15} aria-hidden className="shrink-0" />
        </p>
      ) : null}
    </div>
  );
}

import { MapPin } from 'lucide-react';
import { isWhatsappConvertible, WHATSAPP_SOMEONE, type WhatsappGroupMessage } from '@lilachat/shared';
import { PdfChipButtonWeb } from '../../../chat/officePdf/OfficePdfChipWeb';
import type { MensajeEnPantalla } from '../../../chat/types';
import { WhatsappThumb } from './WhatsappPartsWeb';
import { whatsappTimeOf } from './clientWhatsappStore';

/**
 * A message the client's WhatsApp group wrote, in the tab (José 24/12): on the left, with who wrote it, its photo or
 * file and its text, as WhatsApp draws what others say. Only an admin's view carries these. Its photo, video or
 * document opens in the chat's viewer (`onOpen`), as in the chat (José 25/12). A Word, Excel or CAD plan carries
 * «Convertir a PDF» (José 29/12), which opens it in the viewer as its PDF.
 */
/** The thumbnail parts read a chat message: the group's message is drawn as one. */
const asThumb = (message: WhatsappGroupMessage) => ({ seq: -1, kind: message.kind, media: message.media, clientKey: message.id }) as unknown as MensajeEnPantalla;

const OPEN_LABEL: Record<string, string> = { image: 'Abrir la foto', video: 'Abrir el video' };

/** `onOpenPdf`: the chip shows the PDF (a plan's own tap opens the plan viewer, José 29/12). */
export function GroupMessageWeb({ message, showGroup, onOpen, onOpenPdf }: { message: WhatsappGroupMessage; showGroup: boolean; onOpen: (id: string) => void; onOpenPdf?: (id: string) => void }) {
  const pictured = Boolean(message.media) && message.kind !== 'audio';
  return (
    <li data-testid={`whatsapp-grupo-${message.id}`} className="wa-entry-in mr-auto flex max-w-[84%] flex-col gap-1 rounded-[20px] rounded-bl-md bg-surface px-3 pb-1.5 pt-2">
      <b className="truncate text-[12.5px] text-en-linea">{message.author ?? WHATSAPP_SOMEONE}{showGroup ? <span className="font-normal text-on-surface-variant">{` · ${message.group}`}</span> : null}</b>
      {pictured ? (
        message.media?.url ? (
          <button type="button" data-testid={`whatsapp-abrir-${message.id}`} aria-label={OPEN_LABEL[message.kind] ?? 'Abrir el archivo'} onClick={() => onOpen(message.id)} className="block w-fit">
            <WhatsappThumb message={asThumb(message)} kind={message.kind} className="h-[120px] w-[120px] rounded-xl" />
          </button>
        ) : (
          <WhatsappThumb message={asThumb(message)} kind={message.kind} className="h-[120px] w-[120px] rounded-xl" />
        )
      ) : null}
      {isWhatsappConvertible(message) ? <PdfChipButtonWeb testId={`whatsapp-pdf-${message.id}`} working={false} onPress={() => (onOpenPdf ?? onOpen)(message.id)} /> : null}
      {message.kind === 'location' ? <span className="flex items-center gap-1 text-[14px] text-on-surface"><MapPin size={15} aria-hidden /> Ubicación</span> : null}
      {message.kind === 'audio' ? <span className="text-[14px] text-on-surface-variant">Nota de voz</span> : null}
      {message.text ? <p className="whitespace-pre-wrap break-words text-[15px] text-on-surface">{message.text}</p> : null}
      <p className="self-end text-[11.5px] text-on-surface-variant">{whatsappTimeOf(message.at)}</p>
    </li>
  );
}

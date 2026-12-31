import { Download, MapPin } from 'lucide-react';
import { CAD_CARD_TEXT, cadPdfButtonOf, isCadDocument, isWhatsappConvertible, officeExtensionOf, readableFileName, whatsappGroupPicture, WHATSAPP_SOMEONE, type WhatsappGroupMessage, type WhatsappMediaSource } from '@lilachat/shared';
import { CadFileCardWeb } from '../../../chat/cad/CadFileCardWeb';
import { downloadFile } from '../../../media/downloadFile';
import { PdfChipButtonWeb } from '../../../chat/officePdf/OfficePdfChipWeb';
import type { MensajeEnPantalla } from '../../../chat/types';
import { WhatsappThumb } from './WhatsappPartsWeb';
import { WhatsappTabPicturesWeb } from './WhatsappTabPicturesWeb';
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

/** How the tab asks a plan's card for its picture (José 29/12, prototype `cad-card`). */
export type GroupCadCard = { jwt: string; thumbPathOf: (messageId: string) => string };

/** A plan the group sent: its card, whose PDF is only seen here (it never goes to the group). */
function GroupCadWeb({ message, cad, onOpen, onOpenPdf }: { message: WhatsappGroupMessage; cad: GroupCadCard; onOpen: (id: string) => void; onOpenPdf: (id: string) => void }) {
  const media = message.media!;
  const extension = officeExtensionOf(media) ?? 'dwg';
  const name = readableFileName(media.fileName);
  const download = { id: 'descargar', label: CAD_CARD_TEXT.download(extension), icon: <Download size={17} />, onSelect: () => void downloadFile(media.url!, name) };
  const pdf = { ...cadPdfButtonOf(true, false), onPress: () => onOpenPdf(message.id) };
  // Only «Descargar original»: the tab cannot forward, and the web has no other app to open a DWG with.
  const time = message.text ? undefined : <span className="text-[11px]">{whatsappTimeOf(message.at)}</span>;
  return <CadFileCardWeb testId={message.id} name={name} extension={extension} sizeBytes={media.sizeBytes} thumbPath={cad.thumbPathOf(message.id)} jwt={cad.jwt} pdf={pdf} actions={[download]} onView={() => onOpen(message.id)} time={time} />;
}

/** Whether the group's message draws as a plan's card, which carries its own time (design A). */
const drawsCadCard = (message: WhatsappGroupMessage, cad: GroupCadCard | undefined): boolean => Boolean(cad && message.media?.url && isCadDocument(message.media));

type GroupOpeners = { onOpen: (id: string) => void; onOpenPdf?: (id: string) => void };

/** The tab's gallery (José 29/12): what the chat's messages say of each line, each picture's place, and the viewer. */
export type TabPictureOpeners = { lookup: ReadonlyMap<number, WhatsappMediaSource>; seqOf: (key: string) => number; onOpen: (seq: number) => void };

/** The caption at the chat's own size (José 29/12: it read bigger than the picture). */
export const CHAT_TEXT = 'text-[length:var(--chat-font,14px)] leading-[var(--chat-line,20px)]';

/** The message's photo, video or file: a plan's card, or its thumbnail with «Convertir a PDF» under an office file. */
function GroupFileWeb({ message, cad, onOpen, onOpenPdf, pictures }: GroupOpeners & { message: WhatsappGroupMessage; cad?: GroupCadCard; pictures?: TabPictureOpeners }) {
  const showPdf = onOpenPdf ?? onOpen;
  if (cad && drawsCadCard(message, cad)) return <GroupCadWeb message={message} cad={cad} onOpen={onOpen} onOpenPdf={showPdf} />;
  // A photo or video: whole, as the chat draws it, opening the viewer across the tab's pictures (José 29/12).
  const picture = pictures ? whatsappGroupPicture(message) : null;
  if (picture && pictures) return <WhatsappTabPicturesWeb pictures={[picture]} seqOf={pictures.seqOf} onOpen={pictures.onOpen} />;
  const thumb = <WhatsappThumb message={asThumb(message)} kind={message.kind} className="h-[120px] w-[120px] rounded-xl" />;
  return (
    <>
      {message.media && message.kind !== 'audio' ? (
        message.media.url ? (
          <button type="button" data-testid={`whatsapp-abrir-${message.id}`} aria-label={OPEN_LABEL[message.kind] ?? 'Abrir el archivo'} onClick={() => onOpen(message.id)} className="block w-fit">
            {thumb}
          </button>
        ) : (
          thumb
        )
      ) : null}
      {isWhatsappConvertible(message) ? <PdfChipButtonWeb testId={`whatsapp-pdf-${message.id}`} working={false} onPress={() => showPdf(message.id)} /> : null}
    </>
  );
}

/** `onOpenPdf`: the chip shows the PDF (a plan's own tap opens the plan viewer, José 29/12). `cad`: plans get their card. */
export function GroupMessageWeb({ message, showGroup, onOpen, onOpenPdf, cad, pictures }: GroupOpeners & { message: WhatsappGroupMessage; showGroup: boolean; cad?: GroupCadCard; pictures?: TabPictureOpeners }) {
  return (
    <li data-testid={`whatsapp-grupo-${message.id}`} className="wa-entry-in mr-auto flex max-w-[84%] flex-col gap-1 rounded-[20px] rounded-bl-md bg-surface px-3 pb-1.5 pt-2">
      <b className="truncate text-[12.5px] text-en-linea">{message.author ?? WHATSAPP_SOMEONE}{showGroup ? <span className="font-normal text-on-surface-variant">{` · ${message.group}`}</span> : null}</b>
      <GroupFileWeb message={message} cad={cad} onOpen={onOpen} onOpenPdf={onOpenPdf} pictures={pictures} />
      {message.kind === 'location' ? <span className="flex items-center gap-1 text-[14px] text-on-surface"><MapPin size={15} aria-hidden /> Ubicación</span> : null}
      {message.kind === 'audio' ? <span className="text-[14px] text-on-surface-variant">Nota de voz</span> : null}
      {message.text ? <p className={`whitespace-pre-wrap break-words text-on-surface ${CHAT_TEXT}`}>{message.text}</p> : null}
      {drawsCadCard(message, cad) && !message.text ? null : <p className="self-end text-[11.5px] text-on-surface-variant">{whatsappTimeOf(message.at)}</p>}
    </li>
  );
}

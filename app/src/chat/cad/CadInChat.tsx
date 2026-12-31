import { createContext, useContext, useState, type ReactNode } from 'react';
import { Download, ExternalLink, Forward } from 'lucide-react-native';
import { CAD_CARD_TEXT, cadMenuItemsOf, cadPdfButtonOf, cadThumbPath, isCadDocument, officeExtensionOf, viewerForwardSteps } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { useColores } from '../../ui/tema';
import { nombreLimpio } from '../archivoDescargado';
import { downloadToPhone } from '../fileActions';
import { abrirConOtraApp } from '../guardarYCompartir';
import { useOfficePdf } from '../officePdf/OfficePdfChip';
import { ForwardScreen } from '../reenviar/ForwardScreen';
import type { ChatMessage } from '../useChat';
import { CadFileCard, type CadCardAction, type CadCardPdf } from './CadFileCard';

/**
 * A chat's DWG or DXF (José 29/12, prototype `cad-card`): the card with the plan's picture. «Convertir a PDF» posts
 * the PDF as a reply; in a WhatsApp group's channel it is «Ver como PDF», only seen. «Más opciones»: the original,
 * another app, «Reenviar». Null outside a chat that offers documents (a secret chat): the plain file card stays.
 */
type Media = NonNullable<ChatMessage['media']>;

/** The message's time and ticks, which a plan's card carries in its row (design A); `MessageRow` gives them. */
export const CadCardTimeContext = createContext<ReactNode>(undefined);

/** Whether a chat's file draws as the plan's card (its row then carries the message's time, design A). */
export function useDrawsCadCard(media: Media | undefined): boolean {
  const office = useOfficePdf();
  return Boolean(office && media?.url && isCadDocument(media));
}

export function CadInChat(props: { seq: number; at: string; media: Media; mine: boolean; onPress: () => void; onLongPress?: () => void }) {
  const office = useOfficePdf();
  const time = useContext(CadCardTimeContext);
  const colors = useColores();
  const [forwarding, setForwarding] = useState(false);
  if (!office) return null;
  const { media, seq } = props;
  const extension = officeExtensionOf(media) ?? 'dwg';
  const name = media.fileName ? nombreLimpio(media.fileName) : `Plano.${extension}`;
  const file = { url: media.url ?? '', cuando: new Date(props.at), mime: media.mime, seq, nombre: name };
  const showPdf = () => (office.viewPdf?.(seq) ? undefined : props.onPress());
  const pdf: CadCardPdf = { ...cadPdfButtonOf(office.viewOnly, office.busy.has(seq)), onPress: office.viewOnly ? showPdf : () => office.convert(seq) };
  const steps = viewerForwardSteps({ chatId: office.chatId, seq, secret: false });
  const rows: Record<string, CadCardAction> = {
    descargar: { id: 'descargar', label: CAD_CARD_TEXT.download(extension), icon: <Download size={20} color={colors['on-surface-variant']} />, onPress: () => void downloadToPhone(file, office.notice) },
    'otra-app': { id: 'otra-app', label: CAD_CARD_TEXT.openWith, icon: <ExternalLink size={20} color={colors['on-surface-variant']} />, onPress: () => void abrirConOtraApp(file).then((opened) => !opened.ok && office.notice(opened.motivo)) },
    reenviar: { id: 'reenviar', label: CAD_CARD_TEXT.forward, icon: <Forward size={20} color={colors['on-surface-variant']} />, onPress: () => setForwarding(true) },
  };
  const actions = cadMenuItemsOf({ openWith: true, forward: Boolean(steps) }).map((id) => rows[id]);
  return (
    <>
      <CadFileCard testId={String(seq)} name={name} extension={extension} sizeBytes={media.sizeBytes} thumbUrl={`${BASE_URL}${cadThumbPath(office.chatId, seq)}`} jwt={office.jwt} pdf={pdf} actions={actions} onView={props.onPress} onLongPress={props.onLongPress} mine={props.mine} time={time} />
      {forwarding && steps ? <ForwardScreen fullWindow visible steps={steps} token={office.jwt} onError={office.notice} onClose={() => setForwarding(false)} onSent={() => setForwarding(false)} /> : null}
    </>
  );
}

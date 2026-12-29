import { useState } from 'react';
import { Download, ExternalLink, Forward } from 'lucide-react-native';
import { CAD_CARD_TEXT, cadPdfButtonOf, cadThumbPath, officeExtensionOf, viewerForwardSteps } from '@lilachat/shared';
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
 * the PDF as a reply; in a WhatsApp group's channel it is «Ver como PDF», only seen. «⋯»: the original, another app,
 * «Reenviar». Null outside a chat that offers documents (a secret chat): the plain file card stays.
 */
type Media = NonNullable<ChatMessage['media']>;

export function CadInChat(props: { seq: number; at: string; media: Media; mine: boolean; onPress: () => void; onLongPress?: () => void }) {
  const office = useOfficePdf();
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
  const actions: CadCardAction[] = [
    { id: 'descargar', label: CAD_CARD_TEXT.download(extension), icon: <Download size={20} color={colors['on-surface']} />, onPress: () => void downloadToPhone(file, office.notice) },
    { id: 'otra-app', label: CAD_CARD_TEXT.openWith, icon: <ExternalLink size={20} color={colors['on-surface']} />, onPress: () => void abrirConOtraApp(file).then((opened) => !opened.ok && office.notice(opened.motivo)) },
    ...(steps ? [{ id: 'reenviar', label: CAD_CARD_TEXT.forward, icon: <Forward size={20} color={colors['on-surface']} />, onPress: () => setForwarding(true) }] : []),
  ];
  return (
    <>
      <CadFileCard testId={String(seq)} name={name} extension={extension} sizeBytes={media.sizeBytes} thumbUrl={`${BASE_URL}${cadThumbPath(office.chatId, seq)}`} jwt={office.jwt} pdf={pdf} actions={actions} onView={props.onPress} onLongPress={props.onLongPress} mine={props.mine} />
      {forwarding && steps ? <ForwardScreen fullWindow visible steps={steps} token={office.jwt} onError={office.notice} onClose={() => setForwarding(false)} onSent={() => setForwarding(false)} /> : null}
    </>
  );
}

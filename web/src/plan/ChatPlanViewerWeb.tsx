import { cadPlanPath, planHeaderMeta, readableFileName } from '@lilachat/shared';
import { useOfficePdfWeb } from '../chat/officePdf/OfficePdfChipWeb';
import type { MensajeEnPantalla } from '../chat/types';
import { PlanViewerWeb } from './PlanViewerWeb';

/**
 * A chat's DWG or DXF in the plan viewer (José 29/12): «Convertir a PDF» posts its PDF in the chat as the chip does,
 * except in a WhatsApp group's channel, where it only shows it (`onViewPdf`). Threads open it the same way.
 */
export function ChatPlanViewerWeb(props: { jwt: string; chatId: string; mensaje: MensajeEnPantalla; covered: boolean; onViewPdf: () => void; onClose: () => void }) {
  const office = useOfficePdfWeb();
  const { mensaje } = props;
  const media = mensaje.media!;
  const viewOnly = !office || office.viewOnly;
  const header = { name: readableFileName(media.fileName), meta: planHeaderMeta(media.sizeBytes, mensaje.at), viewOnly };
  const convert = viewOnly ? null : () => office.convertNow(mensaje.seq);
  return <PlanViewerWeb jwt={props.jwt} planPath={cadPlanPath(props.chatId, mensaje.seq)} header={header} downloadUrl={media.url ?? ''} fileName={header.name} convert={convert} viewPdf={props.onViewPdf} covered={props.covered} onClose={props.onClose} />;
}

import { useOfficePdf } from '../officePdf/OfficePdfChip';
import type { ChatPlan } from './planSource';
import { PlanViewerScreen } from './PlanViewerScreen';

/**
 * A chat's plan in the plan viewer (José 29/12): «Convertir a PDF» posts its PDF in the chat as the chip does,
 * except in a WhatsApp group's channel (or without the chat's chip), where it only shows it.
 */
export function ChatPlanViewer(props: { plan: ChatPlan | null; onViewPdf: () => void; onClose: () => void }) {
  const office = useOfficePdf();
  const seq = props.plan?.seq;
  const convert = office && !office.viewOnly && seq !== undefined ? () => office.convertNow(seq) : null;
  return <PlanViewerScreen plan={props.plan} convert={convert} onViewPdf={props.onViewPdf} onClose={props.onClose} />;
}

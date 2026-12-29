import { useCallback, useMemo, useRef, useState } from 'react';
import { pdfPages } from '../../../modules/pdf-pages/src';
import { BASE_URL } from '../../api/client';
import { ChatPlanViewer } from '../plan/ChatPlanViewer';
import { chatPlans } from '../plan/planSource';
import { chatOfficeDocs, chatPdfs } from './pdfSource';
import { PdfViewerScreen } from './PdfViewerScreen';

type MessageLike = Parameters<typeof chatPdfs>[0][number] & { media?: { sizeBytes?: number } | null };

/**
 * The chat's PDF viewer (pending 7): `open(seq)` shows it when that message is
 * a PDF and this build has the renderer, and answers `false` otherwise so the
 * caller keeps opening it as before (another app). `open` is stable: the
 * bubbles are `memo`. With `office` (not in a secret chat), a Word or Excel opens
 * there too, as the PDF the server makes of it (José 25/12), and a DWG or DXF opens
 * in the plan viewer (José 29/12); `openAsPdf` shows a plan's PDF instead.
 */
export function usePdfViewer(messages: readonly MessageLike[], office?: { chatId: string; jwt: string }) {
  const chatId = office?.chatId;
  const jwt = office?.jwt;
  const pdfs = useMemo(() => {
    const own = chatPdfs(messages);
    if (!chatId || !jwt) return own;
    return [...own, ...chatOfficeDocs(messages, { chatId, jwt, baseUrl: BASE_URL })].sort((a, b) => b.seq - a.seq);
  }, [messages, chatId, jwt]);
  const plans = useMemo(() => (chatId && jwt ? chatPlans(messages, { chatId, jwt, baseUrl: BASE_URL }) : []), [messages, chatId, jwt]);
  const pdfsRef = useRef(pdfs);
  pdfsRef.current = pdfs;
  const plansRef = useRef(plans);
  plansRef.current = plans;
  const [openSeq, setOpenSeq] = useState<number | null>(null);
  const [planSeq, setPlanSeq] = useState<number | null>(null);
  const openAsPdf = useCallback((seq: number) => {
    if (!pdfPages || !pdfsRef.current.some((pdf) => pdf.seq === seq)) return false;
    setOpenSeq(seq);
    return true;
  }, []);
  const open = useCallback((seq: number) => {
    if (!plansRef.current.some((plan) => plan.seq === seq)) return openAsPdf(seq);
    setPlanSeq(seq);
    return true;
  }, [openAsPdf]);
  const plan = plans.find((one) => one.seq === planSeq) ?? null;
  // The plan first: its PDF opens over it, and closing the PDF goes back to the plan.
  const viewer = (
    <>
      <ChatPlanViewer plan={plan} onViewPdf={() => plan && openAsPdf(plan.seq)} onClose={() => setPlanSeq(null)} />
      <PdfViewerScreen pdf={pdfs.find((pdf) => pdf.seq === openSeq) ?? null} others={pdfs} onPick={setOpenSeq} onClose={() => setOpenSeq(null)} />
    </>
  );
  return { open, openAsPdf, viewer };
}

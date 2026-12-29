import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CAD_PLAN_TEXT, OFFICE_PDF_TEXT, PLAN_GENERATING_TRIES, planOutcomeOf, pdfNameOf, untilPdfReady, type PlanHeader } from '@lilachat/shared';
import { downloadFile } from '../media/downloadFile';
import { useBackCloses } from '../pwa/useBackCloses';
import { PlanViewer, type PlanViewerHandle, type PlanViewerLoad, type PlanViewerToast } from './PlanViewer';

/**
 * The plan viewer in the web (José 29/12): asks the server for the plan model (it answers 202 while preparing it, for
 * up to a few minutes) and does what the bar offers. «Convertir a PDF» posts the PDF in the chat (`convert`), or,
 * where nothing may be posted (a WhatsApp group's channel, the client channel's «WhatsApp» tab), only shows it
 * (`viewPdf`). The download hands the original DWG or DXF.
 */
export type PlanConvert = (() => Promise<{ ok: true } | { ok: false; message: string }>) | null;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const NETWORK_FAILED = 0;

async function fetchPlan(path: string, jwt: string): Promise<PlanViewerLoad> {
  let last: Response | null = null;
  const readiness = await untilPdfReady(async () => {
    last = await fetch(path, { headers: { Authorization: `Bearer ${jwt}` } }).catch(() => null);
    return { status: last?.status ?? NETWORK_FAILED, retryAfter: last?.headers.get('Retry-After') };
  }, pause, PLAN_GENERATING_TRIES);
  const response = last as Response | null;
  const body: unknown = response ? await response.json().catch(() => null) : null;
  return planOutcomeOf({ readiness, status: response?.status ?? NETWORK_FAILED, body });
}

function usePlanLoad(path: string, jwt: string): { load: PlanViewerLoad; retry: () => void } {
  const [load, setLoad] = useState<PlanViewerLoad>({ state: 'loading', message: CAD_PLAN_TEXT.preparing });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoad({ state: 'loading', message: CAD_PLAN_TEXT.preparing });
    void fetchPlan(path, jwt).then((outcome) => alive && setLoad(outcome));
    return () => {
      alive = false;
    };
  }, [path, jwt, attempt]);
  return { load, retry: () => setAttempt((count) => count + 1) };
}

/** `covered`: its PDF is open over it, which closes first with Escape and «Atrás». */
export function PlanViewerWeb(props: { jwt: string; planPath: string; header: PlanHeader; downloadUrl: string; fileName: string; convert: PlanConvert; viewPdf: () => void; covered?: boolean; onClose: () => void }) {
  const { onClose, convert, viewPdf } = props;
  const { load, retry } = usePlanLoad(props.planPath, props.jwt);
  const [toast, setToast] = useState<PlanViewerToast>(null);
  const [converting, setConverting] = useState(false);
  const viewer = useRef<PlanViewerHandle>(null);
  const covered = props.covered === true;
  useBackCloses(true, onClose);
  useEffect(() => {
    if (covered) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, covered]);
  const download = useCallback(() => void downloadFile(props.downloadUrl, props.fileName), [props.downloadUrl, props.fileName]);
  const onConvert = useCallback(() => {
    if (!convert || props.header.viewOnly) return viewPdf();
    setConverting(true);
    setToast({ text: OFFICE_PDF_TEXT.converting, busy: true });
    void convert().then((outcome) => {
      setConverting(false);
      setToast({ text: outcome.ok ? `Listo: «${pdfNameOf(props.fileName)}» quedó en el chat` : outcome.message, busy: false });
    });
  }, [convert, viewPdf, props.header.viewOnly, props.fileName]);
  return createPortal(
    <div className="oneui-viewer-in fixed inset-0 z-50">
      <PlanViewer header={props.header} load={load} toast={toast} converting={converting} outsideLabel="Descargar el original" handle={viewer} actions={{ close: onClose, convert: onConvert, download, outside: download, retry }} />
    </div>,
    document.body,
  );
}

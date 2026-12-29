import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Loader2 } from 'lucide-react';
import { PLAN_SLOW_AFTER_MS, type PlanHeader, type PlanModel } from '@lilachat/shared';
import { PlanCanvas, type PlanCanvasHandle } from './PlanCanvas';
import { PlanTopBar } from './PlanChrome';
import { PlanStatus, type PlanStatusView } from './PlanPanels';
import './planViewer.css';

/**
 * Obrix's plan viewer (José 29/12: «si toco un elemento, ¿no tengo detalle de él?»; prototype `visor-cad`): a DWG or
 * DXF drawn read-only, with pan and zoom, layers, measure, paper and the tapped element's detail. The same component
 * runs in the web (`PlanViewerWeb`) and inside the APK's WebView page (`webview/planPage.tsx`): the host brings the
 * model and does the actions (convert, download, open outside, close).
 */
export type PlanViewerLoad = { state: 'loading'; message: string } | { state: 'ready'; model: PlanModel } | { state: 'empty'; message: string } | { state: 'failed'; message: string; canRetry: boolean };
export type PlanViewerActions = { close: () => void; convert: () => void; download: () => void; outside: () => void; retry: () => void };
export type PlanViewerToast = { text: string; busy: boolean } | null;
export type PlanViewerHandle = { back: () => boolean };

const TOAST_MS = 2400;
/** Under the bar and the canvas's hint. */
const TOAST_TOP = 124;

/** Since when it is loading: past a few seconds it says why it takes long. */
function useSlowLoading(loading: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), PLAN_SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [loading]);
  return slow;
}

/** A toast the host sends stays until replaced when busy, and fades after a moment when not. */
function useToast(toast: PlanViewerToast): PlanViewerToast {
  const [shown, setShown] = useState<PlanViewerToast>(toast);
  useEffect(() => {
    setShown(toast);
    if (!toast || toast.busy) return;
    const timer = setTimeout(() => setShown(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  return shown;
}

function statusOf(load: PlanViewerLoad, slow: boolean): PlanStatusView | null {
  if (load.state === 'ready') return null;
  return load.state === 'loading' ? { state: 'loading', message: load.message, slow } : load;
}

export function PlanViewer(props: {
  header: PlanHeader;
  load: PlanViewerLoad;
  actions: PlanViewerActions;
  toast: PlanViewerToast;
  converting: boolean;
  outsideLabel: string;
  insets?: { top: number; bottom: number };
  handle?: Ref<PlanViewerHandle>;
}) {
  const { load, actions } = props;
  const canvas = useRef<PlanCanvasHandle>(null);
  const slow = useSlowLoading(load.state === 'loading');
  const toast = useToast(props.toast);
  const [paperToast, setPaperToast] = useState<PlanViewerToast>(null);
  const shownToast = useToast(paperToast) ?? toast;
  const insets = props.insets ?? { top: 0, bottom: 0 };
  const status = statusOf(load, slow);
  useImperativeHandle(props.handle, () => ({ back: () => canvas.current?.back() ?? false }), []);
  return (
    <div data-testid="visor-plano" role="dialog" aria-label={props.header.name} className="plan-viewer flex h-full flex-col overflow-hidden bg-background text-on-surface">
      <PlanTopBar header={props.header} converting={props.converting} top={insets.top} onClose={actions.close} onConvert={actions.convert} onDownload={actions.download} />
      {load.state === 'ready' ? (
        <PlanCanvas model={load.model} bottom={insets.bottom} onPaperToast={(text) => setPaperToast({ text, busy: false })} handle={canvas} />
      ) : (
        <div className="plan-canvas plan-paper-dark relative min-h-0 flex-1">{status ? <PlanStatus status={status} outsideLabel={props.outsideLabel} onRetry={actions.retry} onOutside={actions.outside} /> : null}</div>
      )}
      <div role="status" aria-live="polite" data-testid="plano-aviso" className={`pointer-events-none fixed left-1/2 z-[9] flex max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-2.5 rounded-xl bg-on-surface px-4 py-2.5 text-[14px] font-medium text-background transition-[opacity,transform] duration-300 ${shownToast ? 'opacity-100' : '-translate-y-3 opacity-0'}`} style={{ top: insets.top + TOAST_TOP }}>
        {shownToast?.busy ? <Loader2 size={16} className="shrink-0 animate-spin" aria-hidden /> : null}
        <span>{shownToast?.text ?? ''}</span>
      </div>
    </div>
  );
}

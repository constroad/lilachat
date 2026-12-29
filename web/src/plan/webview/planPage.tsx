import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CAD_PLAN_TEXT, isEmptyPlan, planHostMessageOf, planModelOf, type PlanHeader, type PlanHostMessage, type PlanPageMessage, type PlanTheme } from '@lilachat/shared';
import { PlanViewer, type PlanViewerHandle, type PlanViewerLoad, type PlanViewerToast } from '../PlanViewer';
import './planPage.css';

/**
 * The plan viewer inside the APK's WebView (José 29/12): the same `PlanViewer` as the web, driven by the APK through
 * `window.obrixPlan.receive` (`shared/src/plan/planBridge.ts`). It never reaches the network: the model arrives in
 * pieces from the APK, and every action goes back to it with `ReactNativeWebView.postMessage`.
 */
type NativeBridge = { postMessage: (text: string) => void };
declare global {
  interface Window {
    ReactNativeWebView?: NativeBridge;
    obrixPlan?: { receive: (raw: string) => void };
  }
}

const say = (message: PlanPageMessage) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));
const UNREADABLE: PlanViewerLoad = { state: 'failed', message: CAD_PLAN_TEXT.unopenable, canRetry: false };

function modelFrom(pieces: readonly string[]): PlanViewerLoad {
  try {
    const model = planModelOf(JSON.parse(pieces.join('')));
    if (!model) return UNREADABLE;
    return isEmptyPlan(model) ? { state: 'empty', message: CAD_PLAN_TEXT.empty } : { state: 'ready', model };
  } catch {
    return UNREADABLE;
  }
}

function applyTheme(theme: PlanTheme): void {
  document.documentElement.classList.toggle('dark', theme.dark);
}

function PlanPage() {
  const [header, setHeader] = useState<PlanHeader>({ name: '', meta: '', viewOnly: true });
  const [load, setLoad] = useState<PlanViewerLoad>({ state: 'loading', message: CAD_PLAN_TEXT.preparing });
  const [theme, setTheme] = useState<PlanTheme>({ dark: false, top: 0, bottom: 0 });
  const [toast, setToast] = useState<PlanViewerToast>(null);
  const viewer = useRef<PlanViewerHandle>(null);
  const pieces = useRef<string[]>([]);

  useEffect(() => {
    const handle = (message: PlanHostMessage) => {
      switch (message.type) {
        case 'header':
          return setHeader(message.header);
        case 'theme':
          applyTheme(message.theme);
          return setTheme(message.theme);
        case 'load':
          pieces.current = [];
          return setLoad(message.load);
        case 'chunk':
          return void pieces.current.push(message.text);
        case 'model':
          setLoad(modelFrom(pieces.current));
          pieces.current = [];
          return;
        case 'toast':
          return setToast({ text: message.text, busy: message.busy });
        case 'back':
          if (!viewer.current?.back()) say({ type: 'close' });
      }
    };
    window.obrixPlan = { receive: (raw) => {
      const message = planHostMessageOf(raw);
      if (message) handle(message);
    } };
    say({ type: 'ready' });
    return () => {
      delete window.obrixPlan;
    };
  }, []);
  useEffect(() => {
    if (load.state === 'ready') say({ type: 'shown' });
  }, [load]);

  const actions = { close: () => say({ type: 'close' }), convert: () => say({ type: 'convert' }), download: () => say({ type: 'download' }), outside: () => say({ type: 'outside' }), retry: () => say({ type: 'retry' }) };
  return <PlanViewer header={header} load={load} actions={actions} toast={toast} converting={toast?.busy === true} outsideLabel="Abrir con otra app" insets={{ top: theme.top, bottom: theme.bottom }} handle={viewer} />;
}

createRoot(document.getElementById('plano')!).render(<PlanPage />);

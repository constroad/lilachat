import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { OFFICE_PDF_TEXT, pdfNameOf, planChunksOf, planInjection, planPageMessageOf, type PlanHostMessage, type PlanPageMessage } from '@lilachat/shared';
import { Modal } from '../../ui/Modal';
import { useTema } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { downloadToPhone } from '../fileActions';
import { abrirConOtraApp } from '../guardarYCompartir';
import type { ConvertOutcome } from '../officePdf/officePdfApi';
import { PLAN_VIEWER_HTML } from './generated/planViewerPage';
import type { ChatPlan } from './planSource';
import { usePlanModel, type PlanModelState } from './usePlanModel';

/**
 * The plan viewer in the APK (José 29/12: «si toco un elemento, ¿no tengo detalle de él?»): the web's viewer, built
 * into one sealed page (`generated/planViewerPage.ts`) and drawn by the WebView, which moves a big plan as a bitmap
 * while the fingers move. The APK brings the model (with the session, waiting while the server prepares it), the
 * theme and the margins; it does «Atrás», download, «Abrir con otra app» and «Convertir a PDF»: posted in the chat
 * with `convert`, or only shown (`onViewPdf`) where nothing may be posted.
 */
type Props = { plan: ChatPlan | null; convert: (() => Promise<ConvertOutcome>) | null; onViewPdf: () => void; onClose: () => void };

function loadMessages(model: PlanModelState): PlanHostMessage[] {
  if (model.state !== 'ready') return [{ type: 'load', load: model }];
  return [...planChunksOf(model.json).map((text): PlanHostMessage => ({ type: 'chunk', text })), { type: 'model' }];
}

/** What the page asked for, done with the phone. */
function usePageActions(plan: ChatPlan | null, props: Props, send: (message: PlanHostMessage) => void, retry: () => void) {
  const { convert, onViewPdf, onClose } = props;
  const say = useCallback((text: string) => send({ type: 'toast', text, busy: false }), [send]);
  return useCallback((message: PlanPageMessage) => {
    if (!plan) return;
    const file = { url: plan.original.url, cuando: new Date(plan.at), mime: plan.original.mime, seq: plan.seq, nombre: plan.original.name };
    if (message.type === 'close') return onClose();
    if (message.type === 'retry') return retry();
    if (message.type === 'download') return void downloadToPhone(file, say);
    if (message.type === 'outside') return void abrirConOtraApp(file).then((opened) => !opened.ok && say(opened.motivo));
    if (message.type !== 'convert') return;
    if (!convert) return onViewPdf();
    send({ type: 'toast', text: OFFICE_PDF_TEXT.converting, busy: true });
    void convert().then((outcome) => say(outcome.ok ? `Listo: «${pdfNameOf(plan.name)}» quedó en el chat` : outcome.message));
  }, [plan, convert, onViewPdf, onClose, retry, send, say]);
}

export function PlanViewerScreen(props: Props) {
  const { plan } = props;
  const { oscuro, colores } = useTema();
  const margins = useMargenes();
  const web = useRef<WebView>(null);
  const [attempt, setAttempt] = useState(0);
  const [pageReady, setPageReady] = useState(false);
  const model = usePlanModel(plan, attempt);
  const send = useCallback((message: PlanHostMessage) => web.current?.injectJavaScript(planInjection(message)), []);
  const act = usePageActions(plan, props, send, () => setAttempt((count) => count + 1));

  useEffect(() => {
    if (!plan) setPageReady(false);
  }, [plan]);
  useEffect(() => {
    if (!pageReady || !plan) return;
    send({ type: 'theme', theme: { dark: oscuro, top: margins.cabecera, bottom: margins.pie } });
    send({ type: 'header', header: { name: plan.name, meta: plan.meta, viewOnly: !props.convert } });
  }, [pageReady, plan, oscuro, margins.cabecera, margins.pie, props.convert, send]);
  // The model goes once per answer; each piece is a separate injection so no single script is megabytes.
  useEffect(() => {
    if (pageReady) loadMessages(model).forEach(send);
  }, [pageReady, model, send]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = planPageMessageOf(event.nativeEvent.data);
    if (message?.type === 'ready') return setPageReady(true);
    if (message) act(message);
  };
  return (
    // The whole window, also on a tablet whose chat is a pane: a plan needs the room (prototype `visor-cad`).
    <Modal visible={Boolean(plan)} animationType="fade" fullWindow onRequestClose={() => send({ type: 'back' })}>
      <View testID="visor-plano-apk" style={{ flex: 1, backgroundColor: colores.background }}>
        {plan ? (
          <WebView
            ref={web}
            testID="plano-webview"
            originWhitelist={['about:blank']}
            source={{ html: PLAN_VIEWER_HTML }}
            javaScriptEnabled
            allowFileAccess={false}
            setSupportMultipleWindows={false}
            setBuiltInZoomControls={false}
            overScrollMode="never"
            style={{ flex: 1, backgroundColor: colores.background }}
            onMessage={onMessage}
          />
        ) : null}
      </View>
    </Modal>
  );
}

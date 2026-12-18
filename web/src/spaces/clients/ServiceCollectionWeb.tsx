import { useCallback, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { invoicesOf, PAYMENT_ACTION, serviceValuesOf, type CollectionRow } from '@lilachat/shared';
import { TAB_CARD } from './ClientTabPartsWeb';
import { usePortalFileViewer } from './PortalFileViewer';
import { RegisterWithObrixWeb } from './ledger/RegisterWithObrixWeb';
import { ServiceBillingWeb } from './ServiceBillingWeb';
import { SpaceActionButtonWeb } from './SpaceActionButtonWeb';
import { useServiceAsk, type ServiceAskTarget } from './useServiceAsk';
import { useBackCloses } from '../../pwa/useBackCloses';

/**
 * A service's «Cobranza», opened from «Cuenta» (José 05/11: the money in one
 * place, by service). A payment asks it again and refreshes the account.
 */
export function ServiceCollectionWeb(props: { target: ServiceAskTarget; service: CollectionRow; onBack: () => void; onPaid: () => void; /** The client's channel: it lets Obrix hear a voice note (the transcription goes by a chat the person belongs to). */ chatId?: string }) {
  useBackCloses(true, props.onBack);
  const { target, service, onPaid } = props;
  const [round, setRound] = useState(0);
  const paid = useCallback(() => {
    setRound((count) => count + 1);
    onPaid();
  }, [onPaid]);
  const answer = useServiceAsk('billing', target, service.id, round);
  const viewer = usePortalFileViewer();
  const detail = answer?.ok ? answer.value : null;
  return (
    <div data-testid="cobranza-servicio" className="flex flex-col gap-3">
      {/* One UI (prototype: the back row of a service): one card row with the arrow and the name. */}
      <button type="button" data-testid="volver-a-cuenta" aria-label="Volver a Cuenta" onClick={props.onBack} className={`${TAB_CARD} flex min-h-[46px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-on-surface/5`}>
        <ArrowLeft size={20} className="shrink-0" />
        <h2 className="min-w-0 flex-1 text-[16px] font-bold">{service.name}</h2>
      </button>
      <SpaceActionButtonWeb jwt={target.jwt} spaceId={target.spaceId} values={serviceValuesOf(service.id)} onAnswered={paid} actionKey={PAYMENT_ACTION} label="Registrar pago" testId="registrar-pago" Icon={Plus} />
      {answer === null ? <div data-testid="cobranza-cargando" className={`h-48 animate-pulse ${TAB_CARD}`} /> : null}
      {detail?.billing ? <ServiceBillingWeb billing={detail.billing} invoices={invoicesOf(detail)} onOpenFile={viewer.open} /> : null}
      {detail && !detail.billing ? <p className={`${TAB_CARD} p-4 text-sm text-on-surface-variant`}>Este servicio todavía no tiene cobranza.</p> : null}
      {answer && !answer.ok ? <p data-testid="cobranza-fallo" className={`${TAB_CARD} p-4 text-sm font-semibold`}>{answer.message}</p> : null}
      <RegisterWithObrixWeb target={target} chatId={props.chatId} service={service} onSaved={paid} />
      {viewer.viewer}
    </div>
  );
}

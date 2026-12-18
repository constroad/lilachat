import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import { ArrowLeft, Plus } from 'lucide-react-native';
import { invoicesOf, PAYMENT_ACTION, serviceValuesOf, type CollectionRow } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { TAB_BODY, TAB_CARD } from './ClientTabParts';
import { ServiceBilling } from './ServiceBilling';
import { canUseObrixLedger, LedgerChat } from './ledger/LedgerChat';
import { useLedgerRows } from './ledger/useLedgerChat';
import { SpaceActionButton } from './SpaceActionButton';
import { useFileViewer } from './useFileViewer';
import { useServiceAsk, type ServiceAskTarget } from './useServiceAsk';

/** Room under the page for Obrix's button, so it never hides the last card. */
const OBRIX_BUTTON_ROOM = 76;

/**
 * A service's «Cobranza», opened from «Cuenta» (José 05/11: the money in one
 * place, by service). A payment asks it again and refreshes the account.
 */
export function ServiceCollectionView(props: { target: ServiceAskTarget; /** The channel's chat: Obrix's voice hears through it. */ chatId?: string; service: CollectionRow; onBack: () => void; onPaid: () => void }) {
  const { target, chatId, service, onBack, onPaid } = props;
  const colors = useColores();
  const [round, setRound] = useState(0);
  const paid = useCallback(() => {
    setRound((count) => count + 1);
    onPaid();
  }, [onPaid]);
  const answer = useServiceAsk('billing', target, service.id, round);
  const files = useFileViewer();
  // Obrix's button is drawn over the bottom of the page only where this person may register a payment or an expense.
  const rows = useLedgerRows(target.jwt, target.spaceId);
  const obrix = canUseObrixLedger(rows);
  const detail = answer?.ok ? answer.value : null;
  // Android's BACK goes back to the account; the last listener added runs first.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" testID="cobranza-servicio" contentContainerStyle={{ paddingTop: TAB_BODY.paddingTop, paddingHorizontal: TAB_BODY.paddingHorizontal, paddingBottom: TAB_BODY.paddingBottom + (obrix ? OBRIX_BUTTON_ROOM : 0) }}>
        <View style={{ gap: TAB_BODY.gap }}>
          {/* One UI (prototype: the back row of a service): one card row with the arrow and the name. */}
          <Pressable testID="volver-a-cuenta" accessibilityLabel="Volver a Cuenta" onPress={onBack} className={`${TAB_CARD} min-h-[46px] flex-row items-center gap-3 px-4 py-2`}>
            <ArrowLeft size={20} color={colors['on-surface']} />
            <Text className="min-w-0 flex-1 text-[16px] font-bold text-on-surface" numberOfLines={2}>{service.name}</Text>
          </Pressable>
          <SpaceActionButton jwt={target.jwt} spaceId={target.spaceId} values={serviceValuesOf(service.id)} onAnswered={paid} actionKey={PAYMENT_ACTION} label="Registrar pago" testID="registrar-pago" Icon={Plus} />
          {answer === null ? <View testID="cobranza-cargando" className="h-48 rounded-[26px] bg-surface" /> : null}
          {detail?.billing ? <ServiceBilling billing={detail.billing} invoices={invoicesOf(detail)} onOpenFile={files.open} /> : null}
          {detail && !detail.billing ? <Text className="rounded-[26px] bg-surface p-4 text-[14px] text-on-surface-variant">Este servicio todavía no tiene cobranza.</Text> : null}
          {answer && !answer.ok ? <Text testID="cobranza-fallo" className="rounded-[26px] bg-surface p-4 text-[15px] font-semibold text-on-surface">{answer.message}</Text> : null}
          {files.notice ? <Text className="text-center text-[13px] text-error">{files.notice}</Text> : null}
          {files.viewer}
        </View>
      </ScrollView>
      <LedgerChat target={target} service={service} rows={rows} onSaved={paid} {...(chatId ? { chatId } : {})} />
    </View>
  );
}

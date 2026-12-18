import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { ArrowLeft, Plus } from 'lucide-react-native';
import { invoicesOf, PAYMENT_ACTION, serviceValuesOf, type CollectionRow } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { TAB_BODY, TAB_CARD } from './ClientTabParts';
import { FocusedFieldProvider, useFocusedField } from '../../ui/form/useFocusedField';
import { ServiceBilling } from './ServiceBilling';
import { LedgerChat } from './ledger/LedgerChat';
import { SpaceActionButton } from './SpaceActionButton';
import { useFileViewer } from './useFileViewer';
import { useServiceAsk, type ServiceAskTarget } from './useServiceAsk';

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
  // Obrix's box is written with the keyboard up: the page shrinks above it and shows the field that has the focus.
  const { content, scrollProps, tellFocus } = useFocusedField();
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
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <FocusedFieldProvider value={tellFocus}>
        <ScrollView {...scrollProps} keyboardShouldPersistTaps="handled" testID="cobranza-servicio" contentContainerStyle={{ paddingTop: TAB_BODY.paddingTop, paddingHorizontal: TAB_BODY.paddingHorizontal, paddingBottom: TAB_BODY.paddingBottom }}>
          <View ref={content} collapsable={false} style={{ gap: TAB_BODY.gap }}>
            {/* One UI (prototype: the back row of a service): one card row with the arrow and the name. */}
            <Pressable testID="volver-a-cuenta" accessibilityLabel="Volver a Cuenta" onPress={onBack} className={`${TAB_CARD} min-h-[46px] flex-row items-center gap-3 px-4 py-2`}>
              <ArrowLeft size={20} color={colors['on-surface']} />
              <Text className="min-w-0 flex-1 text-[16px] font-bold text-on-surface" numberOfLines={2}>{service.name}</Text>
            </Pressable>
            <SpaceActionButton jwt={target.jwt} spaceId={target.spaceId} values={serviceValuesOf(service.id)} onAnswered={paid} actionKey={PAYMENT_ACTION} label="Registrar pago" testID="registrar-pago" Icon={Plus} />
            <LedgerChat target={target} service={service} onSaved={paid} {...(chatId ? { chatId } : {})} />
            {answer === null ? <View testID="cobranza-cargando" className="h-48 rounded-[26px] bg-surface" /> : null}
            {detail?.billing ? <ServiceBilling billing={detail.billing} invoices={invoicesOf(detail)} onOpenFile={files.open} /> : null}
            {detail && !detail.billing ? <Text className="rounded-[26px] bg-surface p-4 text-[14px] text-on-surface-variant">Este servicio todavía no tiene cobranza.</Text> : null}
            {answer && !answer.ok ? <Text testID="cobranza-fallo" className="rounded-[26px] bg-surface p-4 text-[15px] font-semibold text-on-surface">{answer.message}</Text> : null}
            {files.notice ? <Text className="text-center text-[13px] text-error">{files.notice}</Text> : null}
            {files.viewer}
          </View>
        </ScrollView>
      </FocusedFieldProvider>
    </KeyboardAvoidingView>
  );
}

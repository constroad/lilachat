import { useState } from 'react';
import { FlatList, Share, Text, ToastAndroid, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { ArrowDownLeft, ArrowUpRight, Bell, BellOff, Paperclip, Share2 } from 'lucide-react-native';
import { debtLongDay, debtMoney, debtStatement, debtSummary, debtTimeline, limaDayKey, type Debt, type DebtTimelineRow } from '@lilachat/shared';
import { CardSlice } from '../../ui/CardSlice';
import { Cta } from '../../ui/form/FormActions';
import { FormCard, FormRow } from '../../ui/form/FormCard';
import { HeaderAction, PageHeading } from '../../ui/form/FormPage';
import { useColores } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { TABULAR } from './DebtFields';
import { debtFigures, lendMoreLabel, reminderLine } from './debtLabels';
import { DebtListPage, LIST_SIDE } from './DebtListPage';
import { MovementSheet } from './MovementSheet';
import { ReminderSheet } from './ReminderSheet';
import type { MovementRequest } from './useMovementForm';

/** Where the sheet of a new loan or a correction opens over this screen. */
type Opened = { movement: MovementRequest } | 'reminder' | null;

/** From where the text of a row with its circle starts. */
const LINE = 'ml-16 h-px bg-outline/15';

/**
 * «Movimientos» (prototype `dchat`, a page of its own because the chat keeps its messages): the three
 * figures, every movement with what was left, the summary to paste or share, and the reminder.
 */
export function DebtMovementsScreen(props: { debt: Debt; jwt: string; onClose: () => void }) {
  const { debt, jwt, onClose } = props;
  const margins = useMargenes();
  const [opened, setOpened] = useState<Opened>(null);
  const today = limaDayKey(new Date());
  const rows = debtTimeline(debt.movements);
  const statement = () => debtStatement(debt, today);
  const copy = () => void Clipboard.setStringAsync(statement()).then(() => ToastAndroid.show('Copiado', ToastAndroid.SHORT));
  const share = () => void Share.share({ message: statement() }).catch(() => ToastAndroid.show('No se pudo compartir.', ToastAndroid.SHORT));
  const close = () => setOpened(null);
  const foot = (
    <View className="mx-3 gap-3">
      <View className="flex-row gap-2.5">
        <Cta tone="card" className="flex-1" testID="deuda-mas-prestamo" label={lendMoreLabel(debt.direction)} onPress={() => setOpened({ movement: { kind: 'loan' } })} />
        <Cta tone="card" className="flex-1" testID="deuda-copiar-resumen" label="Copiar resumen" onPress={copy} />
      </View>
      <FormCard><FormRow testID="deuda-recordatorio" Icon={debt.plan && debt.remind ? Bell : BellOff} title={reminderLine(debt)} value="Cambiar" onPress={() => setOpened('reminder')} /></FormCard>
    </View>
  );
  return (
    <DebtListPage testID="pantalla-movimientos-deuda" onBack={onClose} actions={<HeaderAction testID="deuda-compartir" label="Compartir el resumen" Icon={Share2} onPress={share} />}>
      <FlatList
        testID="lista-movimientos-deuda"
        data={rows}
        keyExtractor={(row) => row.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: LIST_SIDE, paddingTop: 4, paddingBottom: margins.pie + 24 }}
        ListHeaderComponent={<View className="mx-3 mb-3"><PageHeading title="Movimientos" subtitle={debt.person} /><Figures debt={debt} today={today} /></View>}
        renderItem={({ item, index }) => (
          <CardSlice first={index === 0} last={index === rows.length - 1} lineClass={LINE}>
            <MovementRow row={item} debt={debt} today={today} onPress={() => setOpened({ movement: { kind: item.kind, editing: item } })} />
          </CardSlice>
        )}
        ListFooterComponent={foot}
      />
      {opened === 'reminder' ? <ReminderSheet debt={debt} jwt={jwt} onClose={close} /> : opened ? <MovementSheet debt={debt} jwt={jwt} request={opened.movement} onClose={close} /> : null}
    </DebtListPage>
  );
}

function Figures({ debt, today }: { debt: Debt; today: string }) {
  const { lentCents, paidCents, leftCents } = debtSummary(debt, today);
  const labels = debtFigures(debt.direction);
  const figures = [
    { label: labels.lent, cents: lentCents },
    { label: labels.paid, cents: paidCents },
    { label: labels.left, cents: leftCents, accent: true },
  ];
  return (
    <View testID="deuda-cifras" className="flex-row rounded-[26px] bg-surface px-2">
      {figures.map((figure) => (
        <View key={figure.label} className="min-w-0 flex-1 gap-0.5 px-2.5 py-4">
          <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{figure.label}</Text>
          <Text style={TABULAR} className={`text-[16px] font-extrabold ${figure.accent ? 'text-primary' : 'text-on-surface'}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{debtMoney(figure.cents, debt.currency)}</Text>
        </View>
      ))}
    </View>
  );
}

function MovementRow({ row, debt, today, onPress }: { row: DebtTimelineRow; debt: Debt; today: string; onPress: () => void }) {
  const colors = useColores();
  const payment = row.kind === 'payment';
  const title = payment ? 'Pago' : 'Préstamo';
  const amount = debtMoney(row.cents, debt.currency);
  // The loan that opens the debt: nothing was left before it.
  const opening = !payment && row.leftAfterCents === row.cents;
  const detail = [debtLongDay(row.day, today), opening ? '' : `queda ${debtMoney(row.leftAfterCents, debt.currency)}`, row.note ?? ''].filter(Boolean).join(' · ');
  return (
    <FormRow
      testID={`deuda-fila-${row.id}`}
      Icon={payment ? ArrowDownLeft : ArrowUpRight}
      title={title}
      detail={detail}
      detailLines={2}
      value={amount}
      valueTone="muted"
      right={row.proofs?.length ? <Paperclip size={16} color={colors['on-surface-variant']} /> : undefined}
      accessibilityLabel={`${title} de ${amount}. ${detail}. Toca para corregir o borrar`}
      onPress={onPress}
    />
  );
}

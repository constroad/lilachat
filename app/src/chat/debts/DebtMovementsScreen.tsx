import { useState } from 'react';
import { FlatList, Pressable, Share, Text, ToastAndroid, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Bell, Paperclip, Share2 } from 'lucide-react-native';
import { debtDayLabel, debtMoney, debtStatement, debtSummary, debtTimeline, limaDayKey, type Debt, type DebtTimelineRow } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { DebtButton, TABULAR } from './DebtFields';
import { debtFigures, reminderLine } from './debtLabels';
import { DebtScreen } from './DebtScreen';
import { MovementSheet } from './MovementSheet';
import { ReminderSheet } from './ReminderSheet';
import type { MovementRequest } from './useMovementForm';

/** Where the sheet of a new loan or a correction opens over this screen. */
type Opened = { movement: MovementRequest } | 'reminder' | null;

/**
 * «Movimientos» (design du-05): the three figures, every movement with what was
 * left, «Me prestó más», the summary to paste or share, and the reminder.
 */
export function DebtMovementsScreen(props: { debt: Debt; jwt: string; onClose: () => void }) {
  const { debt, jwt, onClose } = props;
  const colors = useColores();
  const margins = useMargenes();
  const [opened, setOpened] = useState<Opened>(null);
  const today = limaDayKey(new Date());
  const rows = debtTimeline(debt.movements);
  const statement = () => debtStatement(debt, today);
  const copy = () => void Clipboard.setStringAsync(statement()).then(() => ToastAndroid.show('Copiado', ToastAndroid.SHORT));
  const share = () => void Share.share({ message: statement() }).catch(() => ToastAndroid.show('No se pudo compartir.', ToastAndroid.SHORT));
  const close = () => setOpened(null);
  return (
    <DebtScreen
      testID="pantalla-movimientos-deuda"
      title="Movimientos"
      subtitle={debt.person}
      onBack={onClose}
      right={<Pressable testID="deuda-compartir" accessibilityRole="button" accessibilityLabel="Compartir el resumen" onPress={share} className="h-12 w-12 items-center justify-center rounded-full"><Share2 size={20} color={colors['on-surface']} /></Pressable>}
    >
      <FlatList
        testID="lista-movimientos-deuda"
        data={rows}
        keyExtractor={(row) => row.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: margins.pie + 24 }}
        ListHeaderComponent={<Figures debt={debt} today={today} />}
        renderItem={({ item, index }) => <MovementRow row={item} debt={debt} today={today} first={index === 0} last={index === rows.length - 1} onPress={() => setOpened({ movement: { kind: item.kind, editing: item } })} />}
        ListFooterComponent={
          <View className="gap-4 pt-4">
            <View className="flex-row gap-3">
              <View className="flex-1"><DebtButton tone="outline" testID="deuda-mas-prestamo" label={debt.direction === 'owe' ? 'Me prestó más' : 'Le presté más'} onPress={() => setOpened({ movement: { kind: 'loan' } })} /></View>
              <View className="flex-1"><DebtButton tone="outline" testID="deuda-copiar-resumen" label="Copiar resumen" onPress={copy} /></View>
            </View>
            <Pressable testID="deuda-recordatorio" accessibilityRole="button" onPress={() => setOpened('reminder')} className="min-h-[60px] flex-row items-center gap-3 rounded-card border border-outline/20 bg-surface px-4 py-2">
              <Bell size={20} color={colors['on-surface-variant']} />
              <Text className="min-w-0 flex-1 text-[15px] text-on-surface">{reminderLine(debt)}</Text>
              <Text className="text-[15px] font-semibold text-primary">Cambiar</Text>
            </Pressable>
          </View>
        }
      />
      {opened === 'reminder' ? <ReminderSheet debt={debt} jwt={jwt} onClose={close} /> : opened ? <MovementSheet debt={debt} jwt={jwt} request={opened.movement} onClose={close} /> : null}
    </DebtScreen>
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
    <View testID="deuda-cifras" className="mb-4 mt-2 flex-row rounded-card border border-outline/20 bg-surface">
      {figures.map((figure, index) => (
        <View key={figure.label} className={`min-w-0 flex-1 gap-1 px-2.5 py-4 ${index ? 'border-l border-outline/20' : ''}`}>
          <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{figure.label}</Text>
          <Text style={TABULAR} className={`text-[15px] font-bold ${figure.accent ? 'text-primary' : 'text-on-surface'}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{debtMoney(figure.cents, debt.currency)}</Text>
        </View>
      ))}
    </View>
  );
}

function MovementRow(props: { row: DebtTimelineRow; debt: Debt; today: string; first: boolean; last: boolean; onPress: () => void }) {
  const { row, debt, last } = props;
  const colors = useColores();
  const payment = row.kind === 'payment';
  // The loan that opens the debt: nothing was left before it.
  const opening = !payment && row.leftAfterCents === row.cents;
  const detail = `Queda ${debtMoney(row.leftAfterCents, debt.currency)}${row.note ? ` · ${row.note}` : ''}`;
  return (
    <Pressable
      testID={`deuda-fila-${row.id}`}
      accessibilityRole="button"
      accessibilityHint="Toca para corregir o borrar"
      onPress={props.onPress}
      android_ripple={{ color: colors.outline }}
      className={`min-h-[64px] flex-row items-center gap-3 border-x border-t border-outline/20 bg-surface px-4 py-2.5 ${props.first ? 'rounded-t-card' : ''} ${last ? 'rounded-b-card border-b' : ''}`}
    >
      <Text className="w-[52px] text-[14px] text-on-surface-variant">{debtDayLabel(row.day, props.today)}</Text>
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text className="text-[16px] font-semibold text-on-surface">{payment ? 'Pago' : 'Préstamo'}</Text>
          {row.proofs?.length ? <Paperclip size={14} color={colors['on-surface-variant']} /> : null}
        </View>
        {opening ? (row.note ? <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{row.note}</Text> : null) : <Text style={TABULAR} className="text-[13px] text-on-surface-variant" numberOfLines={1}>{detail}</Text>}
      </View>
      <Text style={TABULAR} className={`text-[15px] font-bold ${payment ? 'text-en-linea' : 'text-on-surface'}`}>{`${payment ? '−' : '+'} ${debtMoney(row.cents, debt.currency)}`}</Text>
    </Pressable>
  );
}

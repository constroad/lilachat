import { useEffect, useState } from 'react';
import { Keyboard, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Bell, ChevronDown, ChevronUp, Pencil } from 'lucide-react-native';
import { debtLeftLabel, debtMoney, debtSummary, limaDayKey, type Debt, type DebtSummary } from '@lilachat/shared';
import { useOverlayLevel } from '../../ui/Modal';
import { coveredAbove } from '../../ui/overlays';
import { useColores } from '../../ui/tema';
import { DebtButton, KICKER, TABULAR } from './DebtFields';
import { dueLine } from './debtLabels';
import { ProgressBar } from './ProgressBar';

/** A window lower than this (a turned phone) starts with the card folded: open, it left no room for the chat (dp). */
const LOW_WINDOW = 480;
export const SETTLED_LABEL = 'Deuda pagada';

/** The chat's own keyboard is up; one of a sheet over the chat does not count. */
function useChatKeyboardUp(): boolean {
  const level = useOverlayLevel();
  const [up, setUp] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => !coveredAbove(level) && setUp(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setUp(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [level]);
  return up;
}

type CardProps = {
  debt: Debt;
  /** Files of the chat are selected: the main button registers them as a payment. */
  asPayment: boolean;
  onPay: () => void;
  onMovements: () => void;
  /** The next payment was touched: its amount and its dates are changed there. */
  onPlan: () => void;
};
type ViewProps = CardProps & { summary: DebtSummary; due: string | null; onToggle: () => void };

/**
 * The account always in sight over its chat (design du-03): what is left, how
 * much is paid, the next payment and «Registrar pago». With the keyboard open,
 * or by its arrow, it folds into one row.
 */
export function DebtSummaryCard(props: CardProps) {
  const today = limaDayKey(new Date());
  const summary = debtSummary(props.debt, today);
  const keyboardUp = useChatKeyboardUp();
  const low = useWindowDimensions().height < LOW_WINDOW;
  const [byHand, setByHand] = useState<boolean | null>(null);
  const folded = keyboardUp || (byHand ?? low);
  const toggle = () => {
    if (keyboardUp) Keyboard.dismiss();
    setByHand(!folded);
  };
  const due = summary.nextDue ? dueLine(summary.nextDue, props.debt.currency, today) : null;
  const view: ViewProps = { ...props, summary, due, onToggle: toggle };
  return (
    <View className="bg-fondo-chat px-3 py-2">
      <View testID="deuda-resumen" className="rounded-card border border-outline/20 bg-surface">{folded ? <FoldedCard {...view} /> : <OpenCard {...view} />}</View>
    </View>
  );
}

const payButton = (props: ViewProps) =>
  props.asPayment ? <DebtButton testID="btn-registrar-como-pago" label="Registrar como pago" onPress={props.onPay} /> : <DebtButton testID="btn-registrar-pago" label="Registrar pago" onPress={props.onPay} />;

function FoldButton({ folded, onPress }: { folded: boolean; onPress: () => void }) {
  const colors = useColores();
  const Icon = folded ? ChevronDown : ChevronUp;
  return (
    <Pressable testID="btn-plegar-deuda" accessibilityRole="button" accessibilityLabel={folded ? 'Mostrar el resumen' : 'Plegar el resumen'} onPress={onPress} className="h-12 w-12 items-center justify-center">
      <Icon size={20} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

function FoldedCard(props: ViewProps) {
  const { debt, summary, due } = props;
  return (
    <View testID="deuda-resumen-plegado" className="min-h-[56px] flex-row items-center gap-2 py-1 pl-3">
      {props.asPayment && !summary.settled ? null : (
        <Pressable testID="deuda-resumen-movimientos" accessibilityRole="button" accessibilityLabel="Ver movimientos" onPress={props.onMovements} className="min-h-[48px] min-w-0 flex-1 justify-center">
          <Text style={TABULAR} className="text-[16px] font-extrabold text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{summary.settled ? SETTLED_LABEL : debtMoney(summary.leftCents, debt.currency)}</Text>
          {due ? <Text style={TABULAR} className={`text-[12px] ${summary.nextDue?.overdue ? 'font-semibold text-warning' : 'text-on-surface-variant'}`} numberOfLines={2}>{due}</Text> : null}
        </Pressable>
      )}
      {summary.settled ? null : <View className={props.asPayment ? 'flex-1' : ''}>{payButton(props)}</View>}
      <FoldButton folded onPress={props.onToggle} />
    </View>
  );
}

function OpenCard(props: ViewProps) {
  const colors = useColores();
  const { debt, summary, due } = props;
  const overdue = Boolean(summary.nextDue?.overdue);
  return (
    <View className="px-4 pb-4">
      <View className="-mr-3 flex-row items-center">
        <Text className={`flex-1 ${KICKER}`}>{summary.settled ? SETTLED_LABEL : debtLeftLabel(debt.direction)}</Text>
        <FoldButton folded={false} onPress={props.onToggle} />
      </View>
      <View className="-mt-1.5 flex-row items-end gap-3">
        <Text testID="deuda-falta" style={TABULAR} className="min-w-0 flex-1 text-[32px] font-extrabold text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{debtMoney(summary.leftCents, debt.currency)}</Text>
        <Text style={TABULAR} className="mb-1.5 text-[14px] text-on-surface-variant" numberOfLines={1}>{`de ${debtMoney(summary.lentCents, debt.currency)}`}</Text>
      </View>
      <View className="mt-2"><ProgressBar percent={summary.percent} /></View>
      <Text className="mt-1 text-[13px] font-semibold text-primary">{`${summary.percent} % pagado`}</Text>
      {due ? (
        <Pressable testID="deuda-cambiar-cuota" accessibilityRole="button" accessibilityLabel={`${due}. Cambiar la cuota y sus fechas`} onPress={props.onPlan} className="-mb-2 mt-2 min-h-[48px] flex-row items-center gap-2 border-t border-outline/20">
          <Bell size={18} color={overdue ? colors.warning : colors['on-surface-variant']} />
          <Text testID="deuda-proximo" style={TABULAR} className={`min-w-0 flex-1 text-[15px] ${overdue ? 'font-semibold text-warning' : 'text-on-surface'}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{due}</Text>
          <Pencil size={18} color={colors.primary} />
        </Pressable>
      ) : null}
      <View className="mt-3 flex-row gap-2">
        {summary.settled ? null : <View className="flex-1">{payButton(props)}</View>}
        {props.asPayment && !summary.settled ? null : <View className="flex-1"><DebtButton tone="outline" testID="btn-ver-movimientos" label="Ver movimientos" onPress={props.onMovements} /></View>}
      </View>
    </View>
  );
}

import { useEffect, useState } from 'react';
import { Keyboard, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Bell, ChevronDown, ChevronUp, Pencil } from 'lucide-react-native';
import { debtLeftLabel, debtLongDay, debtMoney, debtSummary, limaDayKey, type Debt, type DebtSummary } from '@lilachat/shared';
import { Cta, TextLink } from '../../ui/form/FormActions';
import { FormRow } from '../../ui/form/FormCard';
import { useOverlayLevel } from '../../ui/Modal';
import { coveredAbove } from '../../ui/overlays';
import { useColores } from '../../ui/tema';
import { TABULAR } from './DebtFields';
import { dueLine, lendMoreLabel, SETTLED_LABEL } from './debtLabels';
import { ProgressBar } from './ProgressBar';

/** A window lower than this (a turned phone) starts with the card folded: open, it left no room for the chat (dp). */
const LOW_WINDOW = 480;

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
  /** «Me prestó más». */
  onLoan: () => void;
  onMovements: () => void;
  /** The next payment was touched: its amount and its dates are changed there. */
  onPlan: () => void;
};
type ViewProps = CardProps & { summary: DebtSummary; today: string; onToggle: () => void };

/**
 * The account always in sight over its chat (prototype `dchat`): what is left,
 * how much is paid, the next payment, «Registrar pago» and «Me prestó más».
 * With the keyboard open, or by its arrow, it folds into one row.
 */
export function DebtSummaryCard(props: CardProps) {
  const today = limaDayKey(new Date());
  const keyboardUp = useChatKeyboardUp();
  const low = useWindowDimensions().height < LOW_WINDOW;
  const [byHand, setByHand] = useState<boolean | null>(null);
  const folded = keyboardUp || (byHand ?? low);
  const toggle = () => {
    if (keyboardUp) Keyboard.dismiss();
    setByHand(!folded);
  };
  const view: ViewProps = { ...props, summary: debtSummary(props.debt, today), today, onToggle: toggle };
  return (
    <View testID="deuda-resumen" className="gap-2.5 bg-fondo-chat px-3 py-2">
      {folded ? <FoldedCard {...view} /> : <OpenCard {...view} />}
    </View>
  );
}

const payButton = (props: ViewProps, className?: string) =>
  props.asPayment ? <Cta className={className} testID="btn-registrar-como-pago" label="Registrar como pago" onPress={props.onPay} /> : <Cta className={className} testID="btn-registrar-pago" label="Registrar pago" onPress={props.onPay} />;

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
  const { debt, summary, today } = props;
  const due = summary.nextDue ? dueLine(summary.nextDue, debt.currency, today) : null;
  return (
    <View testID="deuda-resumen-plegado" className="min-h-[64px] flex-row items-center gap-1 rounded-[26px] bg-surface py-1 pl-4">
      {props.asPayment && !summary.settled ? null : (
        <Pressable testID="deuda-resumen-movimientos" accessibilityRole="button" accessibilityLabel="Ver movimientos" onPress={props.onMovements} className="min-h-[48px] min-w-0 flex-1 justify-center">
          <Text style={TABULAR} className="text-[16px] font-extrabold text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{summary.settled ? SETTLED_LABEL : debtMoney(summary.leftCents, debt.currency)}</Text>
          {due ? <Text style={TABULAR} className={`text-[12px] ${summary.nextDue?.overdue ? 'font-bold text-error' : 'text-on-surface-variant'}`} numberOfLines={2}>{due}</Text> : null}
        </Pressable>
      )}
      {summary.settled ? null : <View className={props.asPayment ? 'flex-1' : 'shrink-0'}>{payButton(props)}</View>}
      <FoldButton folded onPress={props.onToggle} />
    </View>
  );
}

function OpenCard(props: ViewProps) {
  const { debt, summary } = props;
  const { settled } = summary;
  return (
    <>
      <View className="overflow-hidden rounded-[26px] bg-surface">
        <View className="px-5 pb-4 pt-1.5">
          <View className="-mr-4 flex-row items-center">
            <Text className="min-w-0 flex-1 text-[16px] text-on-surface-variant" numberOfLines={1}>{settled ? SETTLED_LABEL : debtLeftLabel(debt.direction)}</Text>
            <TextLink testID="btn-ver-movimientos" label="Movimientos" tone="accent" onPress={props.onMovements} />
            <FoldButton folded={false} onPress={props.onToggle} />
          </View>
          <Text testID="deuda-falta" style={TABULAR} className="text-[36px] font-extrabold leading-[40px] tracking-tight text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{debtMoney(summary.leftCents, debt.currency)}</Text>
          <Text style={TABULAR} className="text-[14px] text-on-surface-variant" numberOfLines={1}>{`de ${debtMoney(summary.lentCents, debt.currency)} · ${summary.percent} % pagado`}</Text>
          <View className="mt-3"><ProgressBar percent={summary.percent} /></View>
        </View>
        {summary.nextDue ? <NextPayment {...props} due={summary.nextDue} /> : null}
      </View>
      {settled ? null : (
        <View className="flex-row gap-2.5">
          {payButton(props, 'flex-1')}
          {props.asPayment ? null : <Cta tone="card" className="flex-1" testID="deuda-resumen-mas-prestamo" label={lendMoreLabel(debt.direction)} onPress={props.onLoan} />}
        </View>
      )}
    </>
  );
}

function NextPayment({ debt, due, today, onPlan }: ViewProps & { due: NonNullable<DebtSummary['nextDue']> }) {
  const colors = useColores();
  const detail = due.overdue ? `Venció el ${debtLongDay(due.day, today)}` : debtLongDay(due.day, today);
  const amount = debtMoney(due.cents, debt.currency);
  return (
    <FormRow
      testID="deuda-cambiar-cuota"
      Icon={Bell}
      title="Próximo pago"
      detail={detail}
      detailTone={due.overdue ? 'error' : 'muted'}
      value={amount}
      valueTone="muted"
      valueTestID="deuda-proximo"
      right={<Pencil size={18} color={colors['on-surface-variant']} />}
      accessibilityLabel={`Próximo pago: ${detail}, ${amount}. Cambiar la cuota y sus fechas`}
      onPress={onPlan}
    />
  );
}

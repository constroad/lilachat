import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { ChevronDown, ChevronUp, HandCoins, Plus } from 'lucide-react-native';
import { debtDueLine, debtMoney, debtTotals, limaDayKey, type Debt, type DebtDirection } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { CardRows } from '../../ui/CardRows';
import { Cta, FillSegments, type Choice } from '../../ui/form/FormActions';
import { FormCard, FormHint, FormRow } from '../../ui/form/FormCard';
import { FormPage, HeaderAction } from '../../ui/form/FormPage';
import { Modal } from '../../ui/Modal';
import { useColores } from '../../ui/tema';
import { TABULAR } from './DebtFields';
import { countLabel, openDebtsFirstDue, SETTLED_LABEL, settledDebtsOf, type DebtRow } from './debtLabels';
import { COLUMN } from './DebtListPage';
import { NewDebtScreen } from './NewDebtScreen';
import { ProgressBar } from './ProgressBar';
import { useDebts } from './useDebt';

const AVATAR = 48;
const SIDES: readonly Choice<DebtDirection>[] = [
  { key: 'owe', label: 'Debo', testID: 'deudas-debo' },
  { key: 'owed', label: 'Me deben', testID: 'deudas-me-deben' },
];

type Mine = ReturnType<typeof useDebts>;
type DebtsBodyProps = { mine: Mine; /** Beside «Debo / Me deben», where no header holds it. */ add?: ReactNode; onNew: () => void; onOpenDebt: (debt: Debt) => void };

const refreshOf = ({ debts, refreshing, reload }: Mine) => <RefreshControl refreshing={refreshing && debts !== null} onRefresh={() => void reload()} />;

/** What I owe and what I am owed, by currency, and each debt with its progress. A tap opens its chat. */
function DebtsBody({ mine, add, onNew, onOpenDebt }: DebtsBodyProps) {
  const { debts, failed, reload } = mine;
  const [side, setSide] = useState<DebtDirection>('owe');
  if (debts === null) return failed ? <LoadFailed onRetry={() => void reload()} /> : <Loading />;
  if (debts.length === 0) return <NoDebts onNew={onNew} />;
  return (
    <>
      <View className="flex-row items-center gap-2">
        <View className="flex-1"><FillSegments choices={SIDES} value={side} onChange={setSide} /></View>
        {add}
      </View>
      {failed ? <FormHint testID="deudas-sin-conexion" text="Sin conexión: es lo último que se cargó." /> : null}
      <DebtsOfSide debts={debts} side={side} onOpenDebt={onOpenDebt} />
    </>
  );
}

/** «Deudas» (prototype `dlista`) as a screen, from the ⋮ of the chat list. */
export function DebtsScreen(props: { jwt: string; onOpenDebt: (debt: Debt) => void; onClose: () => void }) {
  const mine = useDebts(props.jwt);
  const [creating, setCreating] = useState(false);
  const create = () => setCreating(true);
  return (
    <Modal visible animationType="slide" onRequestClose={props.onClose}>
      <FormPage testID="pantalla-deudas" title="Deudas" subtitle="Solo tú las ves" onBack={props.onClose} refreshControl={refreshOf(mine)} actions={<HeaderAction testID="deudas-nueva" label="Nueva deuda" Icon={Plus} onPress={create} />}>
        <DebtsBody mine={mine} onNew={create} onOpenDebt={props.onOpenDebt} />
      </FormPage>
      {creating ? <NewDebtScreen jwt={props.jwt} onCreated={props.onOpenDebt} onClose={() => setCreating(false)} /> : null}
    </Modal>
  );
}

/**
 * The same debts in the chat list, under the chip «Deudas» (José 10/12: the
 * menu that hid them «no fue nada intuitivo»). `version` changes when a debt
 * appears or goes away; payments arrive live.
 */
export function DebtsPanel(props: { jwt: string; version: string; onOpenDebt: (debt: Debt) => void }) {
  const mine = useDebts(props.jwt, props.version);
  const colors = useColores();
  const [creating, setCreating] = useState(false);
  const create = () => setCreating(true);
  const add = (
    <Pressable testID="deudas-nueva-panel" accessibilityRole="button" accessibilityLabel="Nueva deuda" onPress={create} className="h-[52px] w-[52px] items-center justify-center rounded-full bg-on-surface">
      <Plus size={24} color={colors.surface} />
    </Pressable>
  );
  return (
    <View testID="panel-deudas" className="flex-1">
      <ScrollView contentContainerStyle={[COLUMN, { flexGrow: 1, gap: 12, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 24 }]} refreshControl={refreshOf(mine)}>
        <DebtsBody mine={mine} add={add} onNew={create} onOpenDebt={props.onOpenDebt} />
      </ScrollView>
      {creating ? <NewDebtScreen jwt={props.jwt} onCreated={(debt) => { setCreating(false); props.onOpenDebt(debt); }} onClose={() => setCreating(false)} /> : null}
    </View>
  );
}

function DebtsOfSide({ debts, side, onOpenDebt }: { debts: readonly Debt[]; side: DebtDirection; onOpenDebt: (debt: Debt) => void }) {
  const today = limaDayKey(new Date());
  const open = openDebtsFirstDue(debts, side, today);
  const settled = settledDebtsOf(debts, side, today);
  return (
    <>
      <Totals debts={debts} side={side} today={today} />
      {open.length ? <CardRows>{open.map((row) => <PersonRow key={row.debt.id} row={row} today={today} onPress={() => onOpenDebt(row.debt)} />)}</CardRows> : null}
      {settled.length ? <SettledCard rows={settled} onOpenDebt={onOpenDebt} /> : null}
    </>
  );
}

/** A figure by currency: soles and dollars are never added up. */
function Totals({ debts, side, today }: { debts: readonly Debt[]; side: DebtDirection; today: string }) {
  const totals = debtTotals(debts, side, today);
  if (totals.length === 0) return <View className="rounded-[26px] bg-surface px-5 py-6"><Text testID="deudas-sin-pendientes" className="text-[16px] text-on-surface-variant">{side === 'owe' ? 'No debes nada.' : 'Nadie te debe.'}</Text></View>;
  return (
    <View className="gap-3 rounded-[26px] bg-surface px-5 py-[18px]">
      {totals.map((total, index) => (
        <View key={total.currency} testID={`deudas-total-${total.currency}`}>
          {index === 0 ? <Text className="text-[16px] text-on-surface-variant">{side === 'owe' ? 'Debo en total' : 'Me deben en total'}</Text> : null}
          <Text style={TABULAR} className="text-[36px] font-extrabold leading-[42px] tracking-tight text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{debtMoney(total.leftCents, total.currency)}</Text>
          <Text className="text-[14px] text-on-surface-variant">{countLabel(total.count)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Someone's debt: what is left of it, how much is paid and what comes next. */
function PersonRow({ row, today, onPress }: { row: DebtRow; today: string; onPress: () => void }) {
  const colors = useColores();
  const { debt, summary } = row;
  const { nextDue } = summary;
  return (
    <Pressable testID={`deuda-${debt.id}`} accessibilityRole="button" accessibilityLabel={`Abrir la deuda con ${debt.person}`} onPress={onPress} android_ripple={{ color: colors.outline }} className="flex-row gap-3 px-4 py-3.5">
      <Avatar nombre={debt.person} tamano={AVATAR} />
      <View className="min-w-0 flex-1">
        <View className="min-h-[48px] flex-row items-center gap-3">
          <Text className="min-w-0 flex-1 text-[16px] font-semibold text-on-surface" numberOfLines={2}>{debt.person}</Text>
          <View className="max-w-[58%] items-end">
            <Text style={TABULAR} className="text-[16px] font-extrabold text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{debtMoney(summary.leftCents, debt.currency)}</Text>
            <Text style={TABULAR} className="text-[13px] text-on-surface-variant" numberOfLines={1}>{`de ${debtMoney(summary.lentCents, debt.currency)}`}</Text>
          </View>
        </View>
        <View className="mt-2"><ProgressBar size="row" percent={summary.percent} /></View>
        {nextDue ? <Text testID={nextDue.overdue ? `deuda-vencida-${debt.id}` : undefined} style={TABULAR} className={`mt-1.5 text-[13px] leading-[18px] ${nextDue.overdue ? 'font-bold text-error' : 'text-on-surface-variant'}`}>{debtDueLine(nextDue, debt.currency, today)}</Text> : null}
      </View>
    </Pressable>
  );
}

function SettledCard({ rows, onOpenDebt }: { rows: readonly DebtRow[]; onOpenDebt: (debt: Debt) => void }) {
  const colors = useColores();
  const [shown, setShown] = useState(false);
  const Arrow = shown ? ChevronUp : ChevronDown;
  return (
    <FormCard>
      <FormRow flush testID="deudas-pagadas" title="Pagadas" value={String(rows.length)} valueTone="muted" expanded={shown} right={<Arrow size={20} color={colors['on-surface-variant']} />} onPress={() => setShown((before) => !before)} />
      {shown ? rows.map(({ debt, summary }) => <FormRow key={debt.id} flush testID={`deuda-${debt.id}`} title={debt.person} detail={SETTLED_LABEL} value={debtMoney(summary.lentCents, debt.currency)} valueTone="muted" onPress={() => onOpenDebt(debt)} />) : null}
    </FormCard>
  );
}

function Loading() {
  return (
    <View testID="deudas-cargando" className="gap-3">
      <View className="h-[52px] rounded-3xl bg-surface-variant" />
      <View className="h-[120px] rounded-[26px] bg-surface-variant" />
      <View className="h-[232px] rounded-[26px] bg-surface-variant" />
    </View>
  );
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View testID="deudas-error" className="flex-1 items-center justify-center gap-5 px-6 py-10">
      <Text className="text-center text-[16px] leading-6 text-on-surface">No se pudieron cargar tus deudas. Revisa tu conexión.</Text>
      <View className="w-52"><Cta testID="deudas-reintentar" label="Reintentar" onPress={onRetry} /></View>
    </View>
  );
}

function NoDebts({ onNew }: { onNew: () => void }) {
  const colors = useColores();
  return (
    <View testID="deudas-vacio" className="flex-1 items-center justify-center gap-5 px-6 py-10">
      <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10"><HandCoins size={28} color={colors.primary} /></View>
      <Text className="text-center text-[18px] font-bold text-on-surface">Sin deudas</Text>
      <View className="w-52"><Cta testID="deudas-nueva-vacio" label="Nueva deuda" Icon={Plus} onPress={onNew} /></View>
    </View>
  );
}

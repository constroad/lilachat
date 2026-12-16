import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { ArrowRight, Check, Factory, Play, Truck } from 'lucide-react-native';
import { companyChips, currentStep, leftToSendLine, limaDay, limaTime, loadOf, orderProgress, queueDays, queueCounts, queueScreenOf, showsCompany, type DeskState, type DispatchDesk, type PlantDispatch, type PlantQueue, type QueueCompany, type QueueSegment } from '@lilachat/shared';
import { Segmentado } from '../../ui/Segmentado';
import { Sheet } from '../../ui/Sheet';
import { SheetTitle } from '../../ui/SheetMenu';
import { useColores } from '../../ui/tema';
import { CARD, CompanyMark, DIVIDER, MainButton, MUTED } from './dispatchPieces';

const DAYS_OFFERED = 7;
const PRODUCTION = { idle: 'Producción sin iniciar', running: 'Producción en marcha', ended: 'Producción terminada' } as const;
const PLATE_PENDING = 'Placa por asignar';
const TABULAR = { fontVariant: ['tabular-nums' as const] };

function Strip({ queue, dayLabel, onDay }: { queue: PlantQueue; dayLabel: string; onDay: () => void }) {
  const counts = queueCounts(queue);
  const cell = (label: string, value: string, accent = false) => <><Text className={`text-[13px] ${accent ? 'text-primary' : MUTED}`}>{label}</Text><Text style={TABULAR} className={`text-[18px] font-bold ${accent ? 'text-primary' : 'text-on-surface'}`}>{value}</Text></>;
  const box = 'flex-1 items-center justify-center py-3.5';
  return (
    <View className={`${CARD} flex-row`}>
      <Pressable testID="despachos-dia" accessibilityLabel={`Día, ${dayLabel}`} onPress={onDay} className={box}>{cell('Día', dayLabel)}</Pressable>
      <View className={`${box} border-l border-outline/15`}>{cell('Viajes', String(counts.trips))}</View>
      <View testID="despachos-en-cola" className={`${box} border-l border-outline/15`}>{cell('En cola', String(counts.waiting), true)}</View>
    </View>
  );
}

/** How each company's production stands today. Starting and ending it come with Portal's second batch of tools. */
function Production({ company, named, first }: { company: QueueCompany; named: boolean; first: boolean }) {
  const colors = useColores();
  const { state, since, by } = company.production;
  const detail = [since ? `Desde las ${limaTime(since)}` : '', by ?? ''].filter(Boolean).join(' · ');
  const Icon = state === 'running' ? Play : Factory;
  return (
    <View className={`flex-row items-center gap-3 px-4 py-3 ${first ? '' : DIVIDER}`}>
      <View className={`h-11 w-11 items-center justify-center rounded-full ${state === 'running' ? 'bg-primary/10' : 'bg-surface-variant'}`}><Icon size={20} color={state === 'running' ? colors.primary : colors['on-surface']} /></View>
      <View className="min-w-0 flex-1"><Text className="text-[16px] font-bold text-on-surface">{PRODUCTION[state]}</Text>{detail ? <Text numberOfLines={1} className={`text-[13px] ${MUTED}`}>{detail}</Text> : null}</View>
      {named ? <CompanyMark company={company} /> : null}
    </View>
  );
}

function Progress({ queue, companyId }: { queue: PlantQueue; companyId: string | null }) {
  const orders = orderProgress(queue, companyId);
  if (!orders.length) return null;
  return (
    <View testID="avance-por-pedido" className={`${CARD} pb-2`}>
      <Text className="px-[18px] pt-3.5 text-[15px] font-bold text-on-surface">Avance por pedido</Text>
      {orders.map((order) => (
        <View key={order.id} className="gap-1 px-[18px] py-2.5">
          {showsCompany(queue) && order.company ? <CompanyMark company={order.company} /> : null}
          <View className="flex-row items-end gap-3">
            <Text numberOfLines={1} className="min-w-0 flex-1 text-[14px] font-semibold text-on-surface">{order.site || order.client}</Text>
            <Text style={TABULAR} className={`text-[14px] ${MUTED}`}><Text className="text-[16px] font-bold text-on-surface">{order.dispatchedM3}</Text>{order.plannedM3 === null ? '' : ` / ${order.plannedM3}`} m³</Text>
          </View>
          {order.percent === null ? null : <View className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-outline/15"><View className="h-full rounded-full bg-primary" style={{ width: `${order.percent}%` }} /></View>}
        </View>
      ))}
    </View>
  );
}

function InProgress({ dispatch, company, onOpen }: { dispatch: PlantDispatch; company: ReactNode; onOpen: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="despacho-en-curso" onPress={onOpen} className={`${CARD} p-[18px]`}>
      <View className="flex-row items-center justify-between"><Text className="text-[13px] font-bold text-primary">En curso, paso {currentStep(dispatch)} de 3</Text>{company}</View>
      <Text className="mt-2 text-[30px] font-bold text-on-surface">{dispatch.truck?.plate ?? PLATE_PENDING}</Text>
      <Text className="text-[15px] font-bold text-primary">{loadOf(dispatch)}</Text>
      <Text numberOfLines={1} className={`mb-3.5 mt-1 text-[14px] ${MUTED}`}>{[dispatch.client, dispatch.site].filter(Boolean).join(' · ')}</Text>
      <View className="flex-row"><MainButton testID={`despacho-${dispatch.id}`} label="Continuar despacho" icon={<ArrowRight size={20} color={colors['on-primary']} />} onPress={onOpen} /></View>
    </Pressable>
  );
}

function Row({ dispatch, company, first, onOpen }: { dispatch: PlantDispatch; company: ReactNode; first: boolean; onOpen: () => void }) {
  const colors = useColores();
  const out = dispatch.state === 'dispatched';
  const Icon = out ? Check : Truck;
  return (
    <Pressable testID={`despacho-${dispatch.id}`} onPress={onOpen} android_ripple={{ color: colors.outline }} className={`min-h-[78px] flex-row items-center gap-3 px-4 py-3 ${first ? '' : DIVIDER}`}>
      <View className={`h-11 w-11 items-center justify-center rounded-full ${out ? 'bg-primary/10' : 'bg-surface-variant'}`}><Icon size={20} color={out ? colors.primary : colors['on-surface']} /></View>
      <View className="min-w-0 flex-1">
        <Text className="text-[16px] font-bold text-on-surface">{dispatch.truck?.plate ?? PLATE_PENDING}{out && dispatch.departedAt ? ` · ${limaTime(dispatch.departedAt)}` : ''}</Text>
        <Text numberOfLines={1} className={`text-[14px] ${MUTED}`}>{[loadOf(dispatch), dispatch.client].filter(Boolean).join(' · ')}</Text>
        {dispatch.siteless ? <Text className="text-[13px] font-semibold text-warning">El pedido todavía no tiene planta</Text> : null}
      </View>
      {company}
    </Pressable>
  );
}

function Days({ desk, now, visible, onClose }: { desk: DispatchDesk; now: number; visible: boolean; onClose: () => void }) {
  const [calendar, setCalendar] = useState(false);
  const colors = useColores();
  const go = (day: string) => (onClose(), void desk.load(day));
  const row = `min-h-[56px] flex-row items-center px-[18px]`;
  return (
    <>
      <Sheet visible={visible} onClose={onClose} testID="hoja-dias" tone="background" className="px-3">
        <SheetTitle onClose={onClose}>¿De qué día?</SheetTitle>
        <View className={CARD}>
          {queueDays(now, DAYS_OFFERED).map(({ day, label }, index) => <Pressable key={day} testID={`dia-${day}`} onPress={() => go(day)} className={`${row} ${index ? DIVIDER : ''}`}><Text className="flex-1 text-[16px] font-bold text-on-surface">{label}</Text>{desk.state.day === day ? <Check size={22} color={colors.primary} /> : null}</Pressable>)}
          <Pressable testID="otra-fecha" onPress={() => setCalendar(true)} className={`${row} ${DIVIDER}`}><Text className="text-[16px] font-bold text-on-surface">Otra fecha</Text></Pressable>
        </View>
      </Sheet>
      {calendar ? <DateTimePicker mode="date" value={new Date(`${desk.state.day}T12:00:00Z`)} maximumDate={new Date(now)} onChange={(event, date) => { setCalendar(false); if (event.type === 'set' && date) go(limaDay(date.getTime())); }} /> : null}
    </>
  );
}

/** The day's queue (prototype `cola`). */
export function QueueView({ desk, state, bottom }: { desk: DispatchDesk; state: DeskState; bottom: number }) {
  const [segment, setSegment] = useState<QueueSegment>('queue');
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [days, setDays] = useState(false);
  const { queue } = state;
  if (!queue) {
    if (!state.failed) return <View testID="despachos-cargando" className="gap-3 px-4">{[0, 1, 2].map((index) => <View key={index} className={`${CARD} h-24 opacity-60`} />)}</View>;
    return <Pressable testID="despachos-reintentar" onPress={() => void desk.load()} className="mx-4 min-h-[56px] justify-center rounded-[26px] bg-error/10 px-4 py-4"><Text className="text-[14px] text-error">{state.failed} Toca para reintentar.</Text></Pressable>;
  }
  const now = Date.now();
  const left = leftToSendLine(state.uploads);
  const { several, counts, going, rest, emptyLine, dayLabel } = queueScreenOf(queue, { segment, companyId, day: state.day, now, daysOffered: DAYS_OFFERED });
  const markOf = (dispatch: PlantDispatch) => (several ? <CompanyMark company={dispatch.company} /> : null);
  return (
    <ScrollView testID="cola-de-despachos" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24, gap: 12 }}>
      <Strip queue={queue} dayLabel={dayLabel} onDay={() => setDays(true)} />
      {left ? <Pressable testID="fotos-por-subir" onPress={() => void desk.retryUploads()} className="min-h-[56px] flex-row items-center justify-between rounded-[26px] bg-error/10 px-[18px]"><Text className="text-[15px] font-bold text-error">{left}</Text><Text className="text-[15px] font-bold text-error underline">Reintentar</Text></Pressable> : null}
      {queue.companies.length ? <View className={CARD}>{queue.companies.map((company, index) => <Production key={company.id} company={company} named={several} first={index === 0} />)}</View> : null}
      <Progress queue={queue} companyId={companyId} />
      <Segmentado valor={segment} onCambiar={setSegment} opciones={[{ key: 'queue', etiqueta: 'En cola', cuenta: counts.waiting, testID: 'ver-en-cola' }, { key: 'dispatched', etiqueta: 'Despachados', cuenta: counts.dispatched, testID: 'ver-despachados' }]} />
      {several ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="filtro-empresa" contentContainerStyle={{ gap: 8 }}>
          {companyChips(queue).map((chip) => <Pressable key={chip.id ?? 'all'} accessibilityState={{ selected: companyId === chip.id }} onPress={() => setCompanyId(chip.id)} className={`min-h-[48px] justify-center rounded-full px-4 ${companyId === chip.id ? 'bg-primary' : 'bg-surface'}`}><Text className={`text-[14px] font-bold ${companyId === chip.id ? 'text-on-primary' : 'text-on-surface'}`}>{chip.label}</Text></Pressable>)}
        </ScrollView>
      ) : null}
      {going.map((dispatch) => <InProgress key={dispatch.id} dispatch={dispatch} company={markOf(dispatch)} onOpen={() => void desk.open(dispatch.id)} />)}
      {rest.length ? <View className={CARD}>{rest.map((dispatch, index) => <Row key={dispatch.id} dispatch={dispatch} company={markOf(dispatch)} first={index === 0} onOpen={() => void desk.open(dispatch.id)} />)}</View> : null}
      {emptyLine ? <Text testID="despachos-vacio" className={`py-8 text-center text-[14px] ${MUTED}`}>{emptyLine}</Text> : null}
      <Days desk={desk} now={now} visible={days} onClose={() => setDays(false)} />
    </ScrollView>
  );
}

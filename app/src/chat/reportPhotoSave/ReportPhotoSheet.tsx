import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Check, ClipboardPlus, CloudOff, ExternalLink, Trash2, X } from 'lucide-react-native';
import {
  REPORT_PHOTO_ACTION,
  REPORT_PHOTO_HERE,
  REPORT_PHOTO_REMOVE,
  REPORT_PHOTO_VIEW,
  reportCopyPlaces,
  reportPhotoPickReport,
  reportPhotoServiceOf,
  reportPhotoSheetOf,
  reportPhotoStart,
  watchReportTargets,
  type ReportCopy,
  type ReportPhotoPick,
  type ReportPhotoMemory,
  type ReportPhotoTarget,
  type SpaceClient,
} from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { Cta } from '../../ui/form/FormActions';
import { useColores } from '../../ui/tema';
import type { ServiceAskTarget } from '../../spaces/clients/useServiceAsk';
import type { ChatMessage } from '../useChat';
import { ServiceChips, ThumbStack } from '../driveSave/DriveSaveParts';
import { SheetCard, SheetRow } from '../links/SheetRows';
import { ChoiceChips, DescriptionBox, Facts, Label, TargetList } from './ReportPhotoParts';
import { readReportTargets, type TargetsAnswer } from './reportPhotoStore';

/**
 * «Agregar al informe» / «En el informe» (José 23/12, prototype «foto del chat al informe»): the service's drafts as
 * radio rows, the tramo (and FRE-PAV's moment) in chips, an optional description, what happens, and the ink Cta.
 * Without signal it works from the kept list and the request waits in the queue.
 */
/** `seqs`: only the photos not yet in that report and tramo. */
export type ReportPhotoChoice = { serviceId: string; target: ReportPhotoTarget; tramoId: string; photoKind: string | null; description: string; seqs: number[] };
export type ReportSheetOpen = { kind: 'add' | 'manage'; items: ChatMessage[] };
const EMPTY_PICK: ReportPhotoPick = { reportId: null, tramoId: null, photoKind: null };
type Props = { open: ReportSheetOpen | null; client: SpaceClient; target: ServiceAskTarget; memory: ReportPhotoMemory | null; canView: boolean; onClose: () => void; onAdd: (choice: ReportPhotoChoice) => void; onView: (copy: ReportCopy) => void; onRemove: (copy: ReportCopy) => void };

export function ReportPhotoSheet(props: Props) {
  const items = props.open?.items;
  return (
    <Sheet visible={Boolean(items?.length)} onClose={props.onClose} dragArea="handle" keyboard="avoid" maxHeight="92%" tone="background" testID="hoja-agregar-informe">
      {items?.length && props.open?.kind === 'add' ? <AddBody key={items.map((one) => one.seq).join('-')} {...props} items={items} /> : null}
      {items?.length && props.open?.kind === 'manage' ? <ManageBody {...props} items={items} /> : null}
    </Sheet>
  );
}

function useTargets(target: ServiceAskTarget, serviceId: string | null): TargetsAnswer | null {
  const [answer, setAnswer] = useState<TargetsAnswer | null>(null);
  const { jwt, spaceId, clientId } = target;
  useEffect(() => {
    if (!serviceId) return undefined;
    const stop = watchReportTargets(() => readReportTargets({ jwt, spaceId, clientId }, serviceId), setAnswer);
    return stop;
  }, [jwt, spaceId, clientId, serviceId]);
  return answer;
}

/** The sheet's state on the phone: the service, its rows, the pick and the description; the rest is `reportPhotoSheetOf`. */
function useAddForm(items: readonly ChatMessage[], services: SpaceClient['services'], memory: ReportPhotoMemory | null, target: ServiceAskTarget) {
  const [serviceId, chooseService] = useState(() => reportPhotoServiceOf(services, memory));
  const answer = useTargets(target, serviceId);
  const targets = useMemo(() => (answer?.ok ? answer.targets : []), [answer]);
  const [pick, setPick] = useState<ReportPhotoPick>(EMPTY_PICK);
  const [description, setDescription] = useState('');
  const remembered = serviceId ? (memory?.places[serviceId] ?? null) : null;
  useEffect(() => {
    setPick(reportPhotoStart(targets, remembered));
  }, [targets, remembered]);
  return {
    ...reportPhotoSheetOf(targets, pick, items, Date.now()),
    serviceId, answer, targets, remembered, description, setDescription, chooseService,
    tramoId: pick.tramoId,
    photoKind: pick.photoKind,
    setTramoId: (tramoId: string) => setPick((now) => ({ ...now, tramoId })),
    setPhotoKind: (photoKind: string) => setPick((now) => ({ ...now, photoKind })),
    chooseReport: (id: string) => setPick(reportPhotoPickReport(targets, remembered, id)),
  };
}

type Form = ReturnType<typeof useAddForm>;

function Header({ items, title, line, onClose }: { items: readonly ChatMessage[]; title: string; line: string; onClose: () => void }) {
  const colors = useColores();
  return (
    <View className="flex-row items-center gap-3.5 px-2 pb-1">
      <ThumbStack items={items} />
      <View className="min-w-0 flex-1">
        <Text className="text-[17px] font-bold text-on-surface">{title}</Text>
        <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{line}</Text>
      </View>
      <Pressable testID="informe-cerrar" accessibilityLabel="Cerrar" onPress={onClose} className="h-11 w-11 items-center justify-center rounded-full">
        <X size={22} color={colors['on-surface']} />
      </Pressable>
    </View>
  );
}

const photosLine = (count: number) => `${count} ${count === 1 ? 'foto' : 'fotos'}`;
const CLOCK = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const keptHour = (iso: string) => CLOCK.format(new Date(iso));

function OfflineNote({ keptAt }: { keptAt: string }) {
  const colors = useColores();
  return (
    <View testID="informe-sin-senal" className="flex-row gap-2.5 rounded-[20px] bg-surface p-3">
      <CloudOff size={18} color={colors.warning} />
      <Text className="min-w-0 flex-1 text-[13.5px] text-on-surface">{`Sin señal. Los informes son los guardados a las ${keptHour(keptAt)}; las fotos se agregan solas al volver la señal.`}</Text>
    </View>
  );
}

function Targets({ form }: { form: Form }) {
  const colors = useColores();
  if (!form.answer) return <View className="items-center py-6"><ActivityIndicator color={colors.primary} /></View>;
  if (!form.answer.ok) return <Text testID="informe-error" className="rounded-[26px] bg-surface px-4 py-4 text-[14px] text-on-surface-variant">{form.answer.message}</Text>;
  if (!form.targets.length) return <Text testID="informe-vacio" className="rounded-[26px] bg-surface px-4 py-4 text-[14px] text-on-surface-variant">Este servicio no tiene informes en borrador. Crea uno en «Servicios».</Text>;
  return <TargetList targets={form.targets} chosen={form.chosen?.id ?? null} onChoose={form.chooseReport} />;
}

function Rows({ form }: { form: Form }) {
  const chosen = form.chosen;
  if (!chosen?.tramos) return null;
  return (
    <>
      <Label text="Tramo" aside={form.plan?.needsTramo ? 'Elige uno' : undefined} alert />
      <ChoiceChips prefix="informe-tramo" listKey={chosen.id} chips={chosen.tramos} chosen={form.tramoId} onChoose={form.setTramoId} />
      {chosen.kinds && chosen.kinds.length > 1 ? (
        <>
          <Label text="Momento" aside={form.plan?.needsKind ? 'Elige uno' : undefined} alert />
          <ChoiceChips prefix="informe-momento" listKey={`${chosen.id}-kinds`} chips={chosen.kinds} chosen={form.photoKind} onChoose={form.setPhotoKind} />
        </>
      ) : null}
    </>
  );
}

function AddBody({ items, client, target, memory, onClose, onAdd }: Props & { items: readonly ChatMessage[] }) {
  const services = useMemo(() => client.services.filter((one) => one.status !== 'rejected'), [client.services]);
  const form = useAddForm(items, services, memory, target);
  const serviceName = services.find((one) => one.id === form.serviceId)?.name;
  const keptAt = form.answer?.ok ? form.answer.keptAt : undefined;
  const add = () => form.chosen && form.serviceId && form.tramoId && form.plan && onAdd({ serviceId: form.serviceId, target: form.chosen, tramoId: form.tramoId, photoKind: form.photoKind, description: form.description.trim(), seqs: form.plan.fresh });
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 18, gap: 8 }} keyboardShouldPersistTaps="handled">
      <Header items={items} title={REPORT_PHOTO_ACTION} line={[photosLine(items.length), serviceName].filter(Boolean).join(' · ')} onClose={onClose} />
      {keptAt ? <OfflineNote keptAt={keptAt} /> : null}
      {services.length > 1 && form.serviceId ? (
        <>
          <Label text="Servicio" />
          <ServiceChips services={services} chosen={form.serviceId} onChoose={form.chooseService} />
        </>
      ) : null}
      <Label text="Informe" aside={form.chosen && form.remembered?.reportId === form.chosen.id ? 'Último que usaste' : undefined} />
      <Targets form={form} />
      <Rows form={form} />
      <Label text="Descripción" aside="Opcional" />
      <DescriptionBox value={form.description} onChange={form.setDescription} />
      <Facts facts={form.facts} />
      {form.button?.why ? <Text testID="informe-por-que" className="pt-1 text-center text-[13px] text-on-surface-variant">{form.button.why}</Text> : null}
      <Cta testID="btn-agregar-informe" label={form.button?.label ?? REPORT_PHOTO_ACTION} Icon={ClipboardPlus} disabled={!form.button || form.button.disabled} onPress={add} className="mt-1" />
    </ScrollView>
  );
}

const STATE_LINE: Record<string, string> = { queued: 'En cola: se agrega al volver la señal.', saving: 'Agregando…', done: 'Sale en la hoja de Portal y en su Drive.' };

function Place({ copy, canView, onView, onRemove }: { copy: ReportCopy; canView: boolean; onView: () => void; onRemove: () => void }) {
  const colors = useColores();
  const tone = copy.status === 'failed' ? colors.error : colors['en-linea'];
  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-3 rounded-[26px] bg-surface px-4 py-3">
        <View className={`h-10 w-10 items-center justify-center rounded-[13px] ${copy.status === 'failed' ? 'bg-error/10' : 'bg-en-linea/15'}`}>
          <Check size={20} color={tone} />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-[15.5px] font-bold text-on-surface">{copy.label}</Text>
          <Text className="text-[13px] text-on-surface-variant">{copy.status === 'failed' ? (copy.message ?? 'No se agregó.') : STATE_LINE[copy.status]}</Text>
        </View>
      </View>
      <SheetCard>
        {canView ? <SheetRow testID={`informe-ver-${copy.reportId}`} label={REPORT_PHOTO_VIEW} Icon={ExternalLink} onPress={onView} /> : null}
        <SheetRow testID={`informe-quitar-${copy.reportId}`} label={REPORT_PHOTO_REMOVE} Icon={Trash2} onPress={onRemove} trailing={<Text className="text-[12.5px] text-on-surface-variant">El mensaje sigue en el chat</Text>} />
      </SheetCard>
    </View>
  );
}

function ManageBody({ items, canView, onClose, onView, onRemove }: Props & { items: readonly ChatMessage[] }) {
  const places = reportCopyPlaces(items.flatMap((one) => one.reportCopies ?? []));
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 18, gap: 8 }}>
      <Header items={items} title={REPORT_PHOTO_HERE} line={photosLine(items.length)} onClose={onClose} />
      {places.map((copy) => (
        <Place key={`${copy.reportId}/${copy.tramoId}`} copy={copy} canView={canView} onView={() => onView(copy)} onRemove={() => onRemove(copy)} />
      ))}
    </ScrollView>
  );
}

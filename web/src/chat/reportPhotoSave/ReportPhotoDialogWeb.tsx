import { useEffect, useMemo, useState } from 'react';
import { Check, ClipboardPlus, Clock, CloudOff, ExternalLink, FileText, Image as ImageIcon, Info, Trash2, X } from 'lucide-react';
import {
  REPORT_PHOTO_ACTION,
  REPORT_PHOTO_DESCRIPTION_MAX,
  REPORT_PHOTO_HERE,
  REPORT_PHOTO_REMOVE,
  REPORT_PHOTO_VIEW,
  reportCopyPlaces,
  reportPhotoPickReport,
  reportPhotoRowLine,
  reportPhotoServiceOf,
  reportPhotoSheetOf,
  reportPhotoStart,
  watchReportTargets,
  type ReportCopy,
  type ReportPhotoFact,
  type ReportPhotoPick,
  type ReportPhotoMemory,
  type ReportPhotoTarget,
  type SpaceClient,
} from '@lilachat/shared';
import { LinkSheet, SheetCard, SheetRow } from '../links/LinkSheet';
import { Thumbs } from '../driveSave/DriveSaveSheetWeb';
import type { ServiceAskTarget } from '../../spaces/clients/useServiceAsk';
import type { MensajeEnPantalla } from '../types';
import { readReportTargets, type TargetsAnswer } from './reportPhotoStore';

/**
 * «Agregar al informe» / «En el informe» on the web (José 23/12, prototype «foto del chat al informe»): a sheet at the
 * foot on a phone and a dialog on a computer, as «Guardar en el Drive».
 */
export type ReportPhotoChoiceWeb = { serviceId: string; target: ReportPhotoTarget; tramoId: string; photoKind: string | null; description: string; seqs: number[] };
type Common = { items: readonly MensajeEnPantalla[]; onClose: () => void };
type AddProps = Common & { client: SpaceClient; target: ServiceAskTarget; memory: ReportPhotoMemory | null; onAdd: (choice: ReportPhotoChoiceWeb) => void };
type ManageProps = Common & { canView: boolean; onView: (copy: ReportCopy) => void; onRemove: (copy: ReportCopy) => void };

const photosLine = (count: number) => `${count} ${count === 1 ? 'foto' : 'fotos'}`;
const label = (text: string, aside?: string, alert = false) => (
  <p className="flex justify-between px-2 pt-1 text-[13px] font-bold text-on-surface-variant">
    {text}
    {aside ? <span className={alert ? 'text-error' : 'font-semibold'}>{aside}</span> : null}
  </p>
);

function Header({ items, title, line, onClose }: Common & { title: string; line: string }) {
  return (
    <header className="flex items-center gap-3.5 px-2">
      <Thumbs items={items} />
      <div className="min-w-0 flex-1">
        <h2 className="text-[17px] font-bold">{title}</h2>
        <p className="truncate text-[13px] text-on-surface-variant">{line}</p>
      </div>
      <button type="button" data-testid="informe-cerrar" aria-label="Cerrar" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-on-surface/5"><X size={22} aria-hidden /></button>
    </header>
  );
}

/** The rows of one service for the dialog, read again when the service changes. */
function useServiceRows(target: ServiceAskTarget, serviceId: string | null): TargetsAnswer | null {
  const [rows, setRows] = useState<TargetsAnswer | null>(null);
  // The target is a fresh object each render: its parts say when it changed.
  const { jwt, spaceId, clientId } = target;
  useEffect(() => {
    if (!serviceId) return undefined;
    return watchReportTargets(() => readReportTargets({ jwt, spaceId, clientId }, serviceId), setRows);
  }, [jwt, spaceId, clientId, serviceId]);
  return rows;
}

/** The dialog's state on the web; what it draws comes from `reportPhotoSheetOf`. */
function useAddForm(items: readonly MensajeEnPantalla[], services: SpaceClient['services'], memory: ReportPhotoMemory | null, target: ServiceAskTarget) {
  const [serviceId, setServiceId] = useState(() => reportPhotoServiceOf(services, memory));
  const answer = useServiceRows(target, serviceId);
  const targets = useMemo(() => (answer?.ok ? answer.targets : []), [answer]);
  const [pick, setPick] = useState<ReportPhotoPick>({ reportId: null, tramoId: null, photoKind: null });
  const [description, setDescription] = useState('');
  const remembered = serviceId ? (memory?.places[serviceId] ?? null) : null;
  useEffect(() => {
    setPick(reportPhotoStart(targets, remembered));
  }, [targets, remembered]);
  const drawn = reportPhotoSheetOf(targets, pick, items, Date.now());
  const pickWith = (part: Partial<ReportPhotoPick>) => setPick((before) => ({ ...before, ...part }));
  return {
    ...drawn, ...pick, serviceId, answer, targets, remembered, description, setServiceId, setDescription,
    setTramoId: (tramoId: string) => pickWith({ tramoId }),
    setPhotoKind: (photoKind: string) => pickWith({ photoKind }),
    chooseReport: (id: string) => setPick(reportPhotoPickReport(targets, remembered, id)),
  };
}

type Form = ReturnType<typeof useAddForm>;

function TargetRow({ target, chosen, onChoose }: { target: ReportPhotoTarget; chosen: boolean; onChoose: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={chosen} data-testid={`informe-fila-${target.id}`} disabled={Boolean(target.blocked)} onClick={onChoose} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-on-surface/5 disabled:cursor-default disabled:opacity-50">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[13px] ${chosen ? 'bg-primary/15 text-primary' : 'bg-surface-variant'}`}><FileText size={20} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <b className="block text-[15.5px] leading-tight">{target.title}{target.type ? <span className="ml-1.5 rounded-lg bg-surface-variant px-1.5 py-0.5 align-[1px] text-[11.5px] font-extrabold text-on-surface-variant">{target.type}</span> : null}</b>
        <small className="block text-[13px] text-on-surface-variant">{reportPhotoRowLine(target)}</small>
      </span>
      <span className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 ${chosen ? 'border-primary' : 'border-on-surface-variant'}`}>{chosen ? <i className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}</span>
    </button>
  );
}

function Targets({ form }: { form: Form }) {
  if (!form.answer) return <p className="rounded-[26px] bg-surface px-4 py-4 text-[14px] text-on-surface-variant">Cargando informes…</p>;
  if (!form.answer.ok) return <p data-testid="informe-error" className="rounded-[26px] bg-surface px-4 py-4 text-[14px] text-on-surface-variant">{form.answer.message}</p>;
  if (!form.targets.length) return <p data-testid="informe-vacio" className="rounded-[26px] bg-surface px-4 py-4 text-[14px] text-on-surface-variant">Este servicio no tiene informes en borrador. Crea uno en «Servicios».</p>;
  return (
    <div role="radiogroup" aria-label="Informe" className="divide-y divide-outline/10 overflow-hidden rounded-[26px] bg-surface">
      {form.targets.map((target) => <TargetRow key={target.id} target={target} chosen={target.id === form.chosen?.id} onChoose={() => form.chooseReport(target.id)} />)}
    </div>
  );
}

function Chips({ prefix, chips, chosen, onChoose, listKey }: { prefix: string; chips: readonly { id: string; title: string; summary?: string }[]; chosen: string | null; onChoose: (id: string) => void; listKey: string }) {
  return (
    <div key={listKey} className="flex flex-wrap gap-2 px-0.5">
      {chips.map((chip, index) => (
        <button key={chip.id} type="button" data-testid={`${prefix}-${chip.id}`} aria-pressed={chip.id === chosen} onClick={() => onChoose(chip.id)} style={{ animationDelay: `${index * 40}ms` }} className={`min-h-[48px] rounded-3xl border-2 px-3.5 py-1.5 text-left transition-colors motion-safe:animate-[obrix-drive-in_.26s_cubic-bezier(.2,.8,.2,1)_backwards] ${chip.id === chosen ? 'border-primary bg-primary/10' : 'border-transparent bg-surface'}`}>
          <b className="block text-[14.5px] leading-tight">{chip.title}</b>
          {chip.summary ? <small className="block text-[12.5px] text-on-surface-variant">{chip.summary}</small> : null}
        </button>
      ))}
    </div>
  );
}

function Rows({ form }: { form: Form }) {
  const chosen = form.chosen;
  if (!chosen?.tramos) return null;
  return (
    <>
      {label('Tramo', form.plan?.needsTramo ? 'Elige uno' : undefined, true)}
      <Chips prefix="informe-tramo" listKey={chosen.id} chips={chosen.tramos} chosen={form.tramoId} onChoose={form.setTramoId} />
      {chosen.kinds && chosen.kinds.length > 1 ? (
        <>
          {label('Momento', form.plan?.needsKind ? 'Elige uno' : undefined, true)}
          <Chips prefix="informe-momento" listKey={`${chosen.id}-kinds`} chips={chosen.kinds} chosen={form.photoKind} onChoose={form.setPhotoKind} />
        </>
      ) : null}
    </>
  );
}

const FACT_ICON = { hour: Clock, stamp: ImageIcon, info: Info } as const;

function Facts({ facts }: { facts: readonly ReportPhotoFact[] }) {
  return (
    <div data-testid="informe-datos" className="space-y-1.5 px-2.5 text-[13px]">
      {facts.map((fact) => {
        const Icon = FACT_ICON[fact.kind];
        return <p key={fact.text} className={`flex gap-2.5 ${fact.tone === 'warn' ? 'text-warning' : 'text-on-surface-variant'}`}><Icon size={17} aria-hidden className="mt-px shrink-0" />{fact.text}</p>;
      })}
    </div>
  );
}

function ServiceChoice({ services, form }: { services: SpaceClient['services']; form: Form }) {
  if (services.length < 2) return null;
  return (
    <>
      {label('Servicio')}
      <Chips prefix="informe-servicio" listKey="services" chips={services.map((one) => ({ id: one.id, title: one.name }))} chosen={form.serviceId} onChoose={form.setServiceId} />
    </>
  );
}

export function ReportPhotoDialogWeb({ items, client, target, memory, onClose, onAdd }: AddProps) {
  const services = useMemo(() => client.services.filter((one) => one.status !== 'rejected'), [client.services]);
  const form = useAddForm(items, services, memory, target);
  const keptAt = form.answer?.ok ? form.answer.keptAt : undefined;
  const serviceName = services.find((one) => one.id === form.serviceId)?.name;
  const add = () => form.chosen && form.serviceId && form.tramoId && form.plan && onAdd({ serviceId: form.serviceId, target: form.chosen, tramoId: form.tramoId, photoKind: form.photoKind, description: form.description.trim(), seqs: form.plan.fresh });
  return (
    <LinkSheet title={REPORT_PHOTO_ACTION} onClose={onClose} testId="hoja-agregar-informe">
      <Header items={items} title={REPORT_PHOTO_ACTION} line={[photosLine(items.length), serviceName].filter(Boolean).join(' · ')} onClose={onClose} />
      {keptAt ? <p data-testid="informe-sin-senal" className="flex gap-2.5 rounded-[20px] bg-surface p-3 text-[13.5px]"><CloudOff size={18} aria-hidden className="shrink-0 text-warning" />Sin señal. Los informes son los guardados antes; las fotos se agregan solas al volver la señal.</p> : null}
      <ServiceChoice services={services} form={form} />
      {label('Informe', form.chosen && form.remembered?.reportId === form.chosen.id ? 'Último que usaste' : undefined)}
      <Targets form={form} />
      <Rows form={form} />
      {label('Descripción', 'Opcional')}
      <label className="flex min-h-[52px] items-start rounded-[18px] border-2 border-transparent bg-surface px-3.5 py-3 focus-within:border-primary">
        <textarea data-testid="informe-descripcion" rows={1} value={form.description} maxLength={REPORT_PHOTO_DESCRIPTION_MAX} onChange={(event) => form.setDescription(event.target.value)} placeholder="Bandeja 2 en el eje, km 0+030" aria-label="Descripción de la foto" className="min-h-6 flex-1 resize-none bg-transparent text-[16px] outline-none placeholder:text-on-surface-variant" />
      </label>
      <Facts facts={form.facts} />
      {form.button?.why ? <p data-testid="informe-por-que" className="text-center text-[13px] text-on-surface-variant">{form.button.why}</p> : null}
      <button type="button" data-testid="btn-agregar-informe" disabled={!form.button || form.button.disabled} onClick={add} className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-on-surface px-4 text-[16px] font-extrabold text-surface transition-transform active:scale-[.98] disabled:opacity-40">
        <ClipboardPlus size={20} aria-hidden />
        <span className="truncate">{form.button?.label ?? REPORT_PHOTO_ACTION}</span>
      </button>
    </LinkSheet>
  );
}

const STATE_LINE: Record<string, string> = { queued: 'En cola: se agrega al volver la señal.', saving: 'Agregando…', done: 'Sale en la hoja de Portal y en su Drive.' };

export function ReportPlacesWeb({ items, canView, onClose, onView, onRemove }: ManageProps) {
  const places = reportCopyPlaces(items.flatMap((one) => one.reportCopies ?? []));
  return (
    <LinkSheet title={REPORT_PHOTO_HERE} onClose={onClose} testId="hoja-en-el-informe">
      <Header items={items} title={REPORT_PHOTO_HERE} line={photosLine(items.length)} onClose={onClose} />
      {places.map((copy) => (
        <div key={`${copy.reportId}/${copy.tramoId}`} className="space-y-2">
          <div className="flex items-center gap-3 rounded-[26px] bg-surface px-4 py-3">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[13px] ${copy.status === 'failed' ? 'bg-error/10 text-error' : 'bg-en-linea/15 text-en-linea'}`}><Check size={20} aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <b className="block text-[15.5px]">{copy.label}</b>
              <small className="block text-[13px] text-on-surface-variant">{copy.status === 'failed' ? (copy.message ?? 'No se agregó.') : STATE_LINE[copy.status]}</small>
            </span>
          </div>
          <SheetCard>
            {canView ? <SheetRow testId={`informe-ver-${copy.reportId}`} label={REPORT_PHOTO_VIEW} icon={ExternalLink} onClick={() => onView(copy)} /> : null}
            <SheetRow testId={`informe-quitar-${copy.reportId}`} label={REPORT_PHOTO_REMOVE} icon={Trash2} onClick={() => onRemove(copy)} trailing={<span className="text-[12.5px] font-normal text-on-surface-variant">El mensaje sigue en el chat</span>} />
          </SheetCard>
        </div>
      ))}
    </LinkSheet>
  );
}

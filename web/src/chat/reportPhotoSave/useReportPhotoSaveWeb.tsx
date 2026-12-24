import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  canSeeTab,
  REPORT_PHOTO_QUEUED,
  REPORT_PHOTO_UNDO_MS,
  reportCopyLabel,
  reportPhotoDoneText,
  reportPhotoGoingText,
  reportPhotoOffer,
  reportPhotoRemovedText,
  withAlbumMates,
  type ReportCopy,
  type ReportPhotoMemory,
} from '@lilachat/shared';
import { useClientOfChat } from '../../spaces/clients/useSpaceClients';
import { useOnline } from '../driveSave/useDriveSaveWeb';
import type { MensajeEnPantalla } from '../types';
import type { ReportChipWebValue } from './ReportChipWeb';
import { ReportPhotoDialogWeb, ReportPlacesWeb, type ReportPhotoChoiceWeb } from './ReportPhotoDialogWeb';
import { drainReportPhotos, queueReportPhotos, queueReportRemoval, readReportPhotoMemory, rememberReportPhoto, subscribeReportRefusal } from './reportPhotoStore';

/**
 * «Agregar al informe» of a client's channel on the web (José 23/12): the menu's and the selection's action (which
 * pulses while it can add), the bubble's chip, the dialog and the toast with «Deshacer». Nothing for a chat that is not
 * a client's, nor for who does not see its services' reports.
 */
type Params = { chatId: string; spaceId: string | undefined; jwt: string; me: string; messages: readonly MensajeEnPantalla[] | null; encrypted: boolean; onNotice: (text: string) => void };
type OpenReport = ((serviceId: string, reportId?: string) => void) | null;
type Open = { kind: 'add' | 'manage'; seqs: number[]; memory: ReportPhotoMemory | null; openReport?: OpenReport };
type Watch = { serviceId: string; reportId: string; tramoId: string; label: string; seqs: number[]; key: string };
type Toast = { text: string; ok?: boolean; undo?: () => void };
/** The selection's action: whether to show it, whether it adds (and pulses), and why not. */
export type ReportOffer = { onAdd?: () => void; addable: boolean; reason?: string };

const SHORT_MS = 2200;
const listsOf = (items: readonly MensajeEnPantalla[]): Record<string, ReportCopy[]> => Object.fromEntries(items.map((one) => [String(one.seq), one.reportCopies ?? []]));
const withAlbums = (seqs: readonly number[], messages: readonly MensajeEnPantalla[]) => {
  const all = withAlbumMates(seqs, messages);
  return messages.filter((one) => all.includes(one.seq) && !one.estado).sort((a, b) => a.seq - b.seq);
};

function ToastWeb({ toast }: { toast: Toast | null }) {
  if (!toast) return null;
  return (
    <div role="status" data-testid="informe-aviso" className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-[440px] items-center gap-2.5 rounded-[18px] bg-on-surface py-2 pl-4 pr-2 text-[14px] font-bold text-surface shadow-2xl motion-safe:animate-[obrix-report-chip_.28s_cubic-bezier(.2,.8,.2,1)]">
      {toast.ok ? <Check size={18} aria-hidden /> : null}
      <span className="min-w-0 flex-1">{toast.text}</span>
      {toast.undo ? <button type="button" data-testid="informe-deshacer" onClick={toast.undo} className="min-h-9 rounded-xl px-3 font-extrabold text-check-leido-propio hover:bg-surface/10">Deshacer</button> : null}
    </div>
  );
}

function useToast() {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const show = useCallback((next: Toast) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(next);
    timer.current = setTimeout(() => setToast(null), next.undo ? REPORT_PHOTO_UNDO_MS : SHORT_MS);
  }, []);
  return { toast, show };
}

/** «Fotos agregadas a …» once every photo of the add is in; a failure leaves it to the chip. */
function useDoneToast(watch: Watch | null, messages: readonly MensajeEnPantalla[] | null, settle: (done: Watch | null, ok: boolean) => void) {
  useEffect(() => {
    if (!watch || !messages) return;
    const copies = watch.seqs.map((seq) => messages.find((one) => one.seq === seq)?.reportCopies?.find((one) => one.reportId === watch.reportId && one.tramoId === watch.tramoId));
    if (copies.some((one) => !one || one.status === 'failed')) settle(null, false);
    else if (copies.every((one) => one?.status === 'done')) settle(watch, true);
  }, [watch, messages, settle]);
}

export function useReportPhotoSaveWeb({ chatId, spaceId, jwt, me, messages, encrypted, onNotice }: Params) {
  const client = useClientOfChat(chatId);
  const online = useOnline();
  const [open, setOpen] = useState<Open | null>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const { toast, show } = useToast();
  const current = useRef(messages);
  current.current = messages;
  const allowed = Boolean(!encrypted && spaceId && client && client.services.length && canSeeTab(client.access, 'services'));
  useEffect(() => subscribeReportRefusal(onNotice), [onNotice]);
  useEffect(() => {
    if (online && jwt) void drainReportPhotos(jwt);
  }, [online, jwt]);
  const where = useMemo(() => ({ spaceId: spaceId ?? '', clientId: client?.id ?? '', chatId }), [spaceId, client?.id, chatId]);
  const openWith = useCallback((kind: Open['kind'], seqs: number[], openReport?: OpenReport) => client && setOpen({ kind, seqs, memory: readReportPhotoMemory(client.id), openReport }), [client]);
  const undo = useCallback(
    (done: Watch) => {
      const lists = listsOf((current.current ?? []).filter((one) => done.seqs.includes(one.seq)));
      queueReportRemoval({ ...where, removal: { serviceId: done.serviceId, reportId: done.reportId, tramoId: done.tramoId, seqs: done.seqs }, lists, addKey: done.key, jwt });
      setWatch(null);
      show({ text: reportPhotoRemovedText(done.seqs.length) });
    },
    [where, jwt, show]
  );
  const settle = useCallback((done: Watch | null, ok: boolean) => {
    setWatch(null);
    if (ok && done) show({ text: reportPhotoDoneText(done.seqs.length, done.label), ok: true, undo: () => undo(done) });
  }, [show, undo]);
  useDoneToast(watch, messages, settle);
  const items = useMemo(() => {
    if (!open || !messages) return [];
    return withAlbums(open.seqs, messages).filter((one) => open.kind === 'add' || one.reportCopies?.length);
  }, [open, messages]);
  /** The selection's action: on only when every chosen one is a photo. */
  const offerFor = useCallback(
    (chosen: readonly MensajeEnPantalla[]): ReportOffer => {
      const all = withAlbums(chosen.map((one) => one.seq), messages ?? []);
      const offer = reportPhotoOffer(all);
      if (!allowed || !offer.offered) return { addable: false };
      return { addable: offer.addable, ...(offer.reason ? { reason: offer.reason } : {}), onAdd: offer.addable ? () => openWith('add', all.map((one) => one.seq)) : () => onNotice(offer.reason ?? '') };
    },
    [allowed, messages, openWith, onNotice]
  );
  const add = (choice: ReportPhotoChoiceWeb) => {
    if (!client || !choice.seqs.length) return setOpen(null);
    const { serviceId, target, tramoId, photoKind, description, seqs } = choice;
    const key = `rp-${chatId.slice(-8)}-${seqs[0]}-${Date.now()}`;
    const label = reportCopyLabel(target, tramoId, photoKind ?? undefined);
    queueReportPhotos({ ...where, request: { serviceId, reportId: target.id, type: target.type ?? '', tramoId, seqs, key, ...(photoKind ? { photoKind } : {}), ...(description ? { description } : {}) }, label, previous: listsOf(items), jwt, me });
    rememberReportPhoto(client.id, serviceId, target.id, tramoId);
    const watching: Watch = { serviceId, reportId: target.id, tramoId, label, seqs, key };
    setWatch(online ? watching : null);
    show({ text: online ? reportPhotoGoingText(seqs.length) : REPORT_PHOTO_QUEUED, undo: () => undo(watching) });
    setOpen(null);
  };
  const remove = (copy: ReportCopy) => {
    const holding = items.filter((one) => one.reportCopies?.some((each) => each.reportId === copy.reportId && each.tramoId === copy.tramoId));
    queueReportRemoval({ ...where, removal: { serviceId: copy.serviceId, reportId: copy.reportId, tramoId: copy.tramoId, seqs: holding.map((one) => one.seq) }, lists: listsOf(holding), jwt });
    show({ text: reportPhotoRemovedText(holding.length) });
    setOpen(null);
  };
  const chip = useMemo<ReportChipWebValue | null>(() => (allowed ? { open: (seqs, openReport) => openWith('manage', seqs, openReport) } : null), [allowed, openWith]);
  const close = () => setOpen(null);
  const dialog = !allowed || !client || !spaceId || !open || !items.length ? null : open.kind === 'add'
    ? <ReportPhotoDialogWeb key={items.map((one) => one.seq).join('-')} items={items} client={client} target={{ jwt, spaceId, clientId: client.id }} memory={open.memory} onClose={close} onAdd={add} />
    : <ReportPlacesWeb items={items} canView={Boolean(open.openReport)} onClose={close} onRemove={remove} onView={(copy) => { close(); open.openReport?.(copy.serviceId, copy.reportId); }} />;
  return { chip, offerFor, sheet: <>{dialog}<ToastWeb toast={toast} /></> };
}

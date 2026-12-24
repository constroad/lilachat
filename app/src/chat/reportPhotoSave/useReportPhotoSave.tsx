import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  canSeeTab,
  REPORT_PHOTO_QUEUED,
  REPORT_PHOTO_UNDO_MS,
  reportCopyLabel,
  reportPhotoDoneText,
  reportPhotoGoingText,
  reportPhotoRemovedText,
  withAlbumMates,
  type ReportCopy,
  type ReportPhotoMemory,
  type SpaceClient,
} from '@lilachat/shared';
import { useIsOffline } from '../useOpeningHold';
import type { ChatMessage } from '../useChat';
import type { ReportChipContextValue } from './ReportChip';
import { ReportToast, type ReportToastState } from './ReportPhotoParts';
import { ReportPhotoSheet, type ReportPhotoChoice, type ReportSheetOpen } from './ReportPhotoSheet';
import { queueReportPhotos, queueReportRemoval, readReportPhotoMemory, rememberReportPhoto } from './reportPhotoStore';

/**
 * «Agregar al informe» in a client's channel (José 23/12): the selection bar's action, the bubble's chip, the sheet and
 * the toast with «Deshacer». Nothing for a chat that is not a client's, nor for who does not see its services' reports.
 */
type Params = { client: SpaceClient | null; spaceId: string | undefined; jwt: string; chatId: string; me: string; messages: readonly ChatMessage[]; /** «Ver en el informe»: the service with that report open. */ openReport?: (serviceId: string, reportId: string) => void };
/** An add whose end the toast waits for, to say it and offer «Deshacer». */
type Watch = { serviceId: string; reportId: string; tramoId: string; label: string; seqs: number[]; key: string };

const SHORT_MS = 2200;
const listsOf = (items: readonly ChatMessage[]): Record<string, ReportCopy[]> => Object.fromEntries(items.map((one) => [String(one.seq), one.reportCopies ?? []]));
const copyAt = (message: ChatMessage | undefined, watch: Watch) => message?.reportCopies?.find((one) => one.reportId === watch.reportId && one.tramoId === watch.tramoId);

function useToast() {
  const [toast, setToast] = useState<ReportToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const show = useCallback((next: ReportToastState) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(next);
    timer.current = setTimeout(() => setToast(null), next.undo ? REPORT_PHOTO_UNDO_MS : SHORT_MS);
  }, []);
  return { toast, show };
}

export function useReportPhotoSave({ client, spaceId, jwt, chatId, me, messages, openReport }: Params) {
  const offline = useIsOffline();
  const [open, setOpen] = useState<{ kind: ReportSheetOpen['kind']; seqs: number[] } | null>(null);
  const [memory, setMemory] = useState<ReportPhotoMemory | null>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const { toast, show } = useToast();
  const current = useRef(messages);
  current.current = messages;
  const allowed = Boolean(spaceId && client && client.services.length && canSeeTab(client.access, 'services'));
  const clientId = client?.id;
  const scopeOf = useCallback((serviceId: string) => ({ spaceId: spaceId ?? '', clientId: clientId ?? '', serviceId, chatId }), [spaceId, clientId, chatId]);
  // The sheet opens where the last add went: the memory is read first, so its first render already has it.
  const openWith = useCallback(
    (kind: ReportSheetOpen['kind'], seqs: number[]) => {
      if (!clientId) return;
      void readReportPhotoMemory(clientId).then((remembered) => {
        setMemory(remembered);
        setOpen({ kind, seqs });
      });
    },
    [clientId]
  );
  // An album is one card: choosing it by its first photo takes all of them (Drive E2E 22/12).
  const items = useMemo(() => {
    if (!open) return null;
    const seqs = withAlbumMates(open.seqs, messages);
    return messages.filter((one) => seqs.includes(one.seq) && (open.kind === 'add' || one.reportCopies?.length)).sort((a, b) => a.seq - b.seq);
  }, [open, messages]);
  const undo = useCallback(
    (done: Watch) => {
      const lists = listsOf(current.current.filter((one) => done.seqs.includes(one.seq)));
      void queueReportRemoval({ scope: scopeOf(done.serviceId), removal: { serviceId: done.serviceId, reportId: done.reportId, tramoId: done.tramoId, seqs: done.seqs }, lists, addKey: done.key });
      setWatch(null);
      show({ text: reportPhotoRemovedText(done.seqs.length) });
    },
    [scopeOf, show]
  );
  // «Fotos agregadas a …» once every photo of the add is in, with «Deshacer» for 5 s.
  useEffect(() => {
    if (!watch) return;
    const copies = watch.seqs.map((seq) => copyAt(messages.find((one) => one.seq === seq), watch));
    if (copies.some((one) => !one || one.status === 'failed')) return setWatch(null);
    if (copies.every((one) => one?.status === 'done')) {
      setWatch(null);
      show({ text: reportPhotoDoneText(watch.seqs.length, watch.label), ok: true, undo: () => undo(watch) });
    }
  }, [messages, watch, show, undo]);
  const add = (choice: ReportPhotoChoice) => {
    if (!clientId || !items?.length || !choice.seqs.length) return setOpen(null);
    const { serviceId, target, tramoId, photoKind, description, seqs } = choice;
    const key = `rp-${chatId.slice(-8)}-${seqs[0]}-${Date.now()}`;
    const request = { serviceId, reportId: target.id, type: target.type ?? '', tramoId, seqs, key, ...(photoKind ? { photoKind } : {}), ...(description ? { description } : {}) };
    const label = reportCopyLabel(target, tramoId, photoKind ?? undefined);
    void queueReportPhotos({ scope: scopeOf(serviceId), request, label, previous: listsOf(items), me, online: !offline });
    void rememberReportPhoto(clientId, serviceId, target.id, tramoId).then(setMemory);
    const watching: Watch = { serviceId, reportId: target.id, tramoId, label, seqs, key };
    setWatch(offline ? null : watching);
    show({ text: offline ? REPORT_PHOTO_QUEUED : reportPhotoGoingText(seqs.length), undo: () => undo(watching) });
    setOpen(null);
  };
  const remove = (copy: ReportCopy) => {
    const holding = (items ?? []).filter((one) => one.reportCopies?.some((each) => each.reportId === copy.reportId && each.tramoId === copy.tramoId));
    void queueReportRemoval({ scope: scopeOf(copy.serviceId), removal: { serviceId: copy.serviceId, reportId: copy.reportId, tramoId: copy.tramoId, seqs: holding.map((one) => one.seq) }, lists: listsOf(holding) });
    show({ text: reportPhotoRemovedText(holding.length) });
    setOpen(null);
  };
  const view = (copy: ReportCopy) => {
    setOpen(null);
    openReport?.(copy.serviceId, copy.reportId);
  };
  const chipContext = useMemo<ReportChipContextValue | null>(() => (allowed ? { open: (seqs) => openWith('manage', seqs) } : null), [allowed, openWith]);
  const sheet = allowed && client ? <ReportPhotoSheet open={items?.length && open ? { kind: open.kind, items } : null} client={client} target={{ jwt, spaceId: spaceId ?? '', clientId: client.id }} memory={memory} canView={Boolean(openReport)} onClose={() => setOpen(null)} onAdd={add} onView={view} onRemove={remove} /> : null;
  return { onAdd: allowed ? (seqs: number[]) => openWith('add', seqs) : undefined, chipContext, sheet, toast: allowed ? <ReportToast toast={toast} /> : null };
}

import type { FormSubmitReply } from './appActions.js';
import type { FormValues } from './appForms.js';
import { keepQuiet, WRITE_GIVE_UP_MS, type CommandNotice, type CommandOutcome } from './botCommands.js';
import type { FieldDocument } from './fieldDocument.js';
import { retryDelayMs } from './outbox.js';
import { DRAFT_FAILED, readReportDraft, removePhotoRequest, sectionFormRequest, unitAlbumRequest, type DevicePlace, type RemovePhotoRequest, type ReportDraftBody, type SectionFormRequest, type UnitAlbumRequest } from './reportCreation.js';
import { ALBUM_SEND_FAILED, ALBUM_SENT } from './unitAlbum.js';
import { blankDocumentOf, isUnreachable, judgeFailure, judgeNotice, judgeReply, landedBefore, newItemOf, nextSave, queueSave, reportKeyOf, reportTypeKeyOf, resolveItem, sentMarkOf, withoutSave, type QueuedPhoto, type ReportRef, type ReportSave, type SaveVerdict, type SentMark } from './reportSaves.js';

/**
 * The queue of a field report's saves (spec INFORMES-DESDE-LILACHAT §4.4): the
 * only way a section or a photo reaches Portal, with or without signal. Each
 * save opens its own run and sends through the form routes when it can, in
 * order, so a report born with no signal goes whole when the signal is back.
 * The phone and the web lend their disk and their calls; the rules are here.
 */
export type WireResult<T> = { ok: true; data: T } | { ok: false; message?: string; status?: number };
/** `status` is missing with no network: a refusal is told from no signal. */
export type FormPhotoUpload = { ok: true; fileId: string } | { ok: false; message: string; status?: number };
export type ReportVault = {
  load(): Promise<ReportSave[]>;
  store(saves: ReportSave[]): Promise<void>;
  loadDocument(key: string): Promise<FieldDocument | null>;
  storeDocument(key: string, document: FieldDocument): Promise<void>;
  dropPhoto(ref: string): Promise<void>;
};
export type ReportWire = {
  read(ref: ReportRef, reportId: string | null): Promise<WireResult<ReportDraftBody>>;
  open(ref: ReportRef, request: SectionFormRequest | RemovePhotoRequest | UnitAlbumRequest): Promise<WireResult<CommandOutcome>>;
  upload(ref: ReportRef, commandId: string, photo: QueuedPhoto): Promise<FormPhotoUpload>;
  submit(ref: ReportRef, commandId: string, values: FormValues): Promise<FormSubmitReply>;
  /** The late answer of a write, or null past the wait. */
  notice(commandId: string): Promise<CommandNotice | null>;
};
export type QueueState = { saves: ReportSave[]; /** Moves when something reached Portal: the screen asks the document again. */ revision: number; sending: boolean; /** The last pass stopped for lack of signal. */ stalled: boolean };
/** Never queued: the person waits for Portal's word, and a queue would show the photo gone before it said so. */
export type PhotoRemoval = { ok: true } | { ok: false; message: string };
/** «Terminar unidad»: never queued either; the text is Portal's, for the notice (José 19/11). */
export type AlbumSend = { ok: true; message: string } | { ok: false; message: string };
export const PHOTO_REMOVAL_FAILED = 'No se pudo quitar la foto. Revisa tu señal y vuelve a intentarlo.';
export type OpenedReport = { ok: true; document: FieldDocument; offline: boolean } | { ok: false; message: string };
export type ReportQueue = ReturnType<typeof createReportQueue>;
/** Two tabs of the web share the disk: only the one holding the lock sends. Without one, this is the only sender. */
type Exclusive = (task: () => Promise<void>) => Promise<unknown>;

const NEVER_OPENED = 'Sin señal. Abre este informe una vez con señal para poder llenarlo sin ella.';
const FIRST_ATTEMPT = 1;
/** Portal and agentes (06/11): one write every four seconds keeps a report of 50 units under the per-person limit. */
export const REPORT_SEND_GAP_MS = 4000;

type NoticeSource = { on(event: 'command.response', listener: (notice: CommandNotice) => void): unknown; off(event: 'command.response', listener: (notice: CommandNotice) => void): unknown };

/** One write every `gapMs` (Portal and agentes, 06/11): the first goes at once, each next one waits its turn. */
function createPacer(gapMs: number) {
  let lastSentAt = Number.NEGATIVE_INFINITY;
  return {
    async pace(): Promise<void> {
      const wait = lastSentAt + gapMs - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      lastSentAt = Date.now();
    },
    /** Emptied (a revoked credential, or a test's clean slate): nothing left to pace. */
    reset(): void {
      lastSentAt = Number.NEGATIVE_INFINITY;
    },
  };
}

/** Waits on the socket for the answer of one write. */
export function noticeOf(source: NoticeSource | null, commandId: string, waitMs: number = WRITE_GIVE_UP_MS): Promise<CommandNotice | null> {
  if (!source) return Promise.resolve(null);
  return new Promise((resolve) => {
    const finish = (notice: CommandNotice | null) => {
      clearTimeout(timer);
      source.off('command.response', onNotice);
      resolve(notice);
    };
    const onNotice = (notice: CommandNotice) => {
      if (notice.commandId === commandId) finish(notice);
    };
    const timer = setTimeout(() => finish(null), waitMs);
    source.on('command.response', onNotice);
  });
}

/** The list in memory, always a copy of the disk. Every change goes through the disk, one at a time: another tab of the web may have written there. */
function createQueueStore(vault: ReportVault) {
  let state: QueueState = { saves: [], revision: 0, sending: false, stalled: false };
  const listeners = new Set<() => void>();
  let tail: Promise<unknown> = Promise.resolve();
  const tell = (next: Partial<QueueState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };
  const change = (edit: (saves: ReportSave[]) => ReportSave[], reached = false): Promise<void> => {
    const done = tail.then(async () => {
      const next = edit(await vault.load());
      await vault.store(next);
      tell({ saves: next, ...(reached ? { revision: state.revision + 1, stalled: false } : {}) });
    });
    tail = done.catch(() => undefined);
    return done;
  };
  return {
    tell,
    change,
    editSave: (clientKey: string, edit: (save: ReportSave) => ReportSave) => change((saves) => saves.map((one) => (one.clientKey === clientKey ? edit(one) : one))),
    snapshot: (): QueueState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    settled: (): Promise<unknown> => tail,
  };
}

/** What a pass of the queue works with. */
type QueueCore = { vault: ReportVault; wire: ReportWire; store: ReturnType<typeof createQueueStore>; /** Waits its turn: `gapMs` since the last write went out. */ pace(): Promise<void>; /** `afterMs`: what agentes asked to wait; otherwise the backoff of a lost signal. */ tryLater(save: ReportSave, afterMs?: number): Promise<void>; forget(): Promise<void> };

const dropPhotos = async (vault: ReportVault, saves: readonly ReportSave[]) => {
  await Promise.all(saves.flatMap((one) => (one.photo ? [vault.dropPhoto(one.photo.ref)] : [])));
};

async function emptyQueue(vault: ReportVault, store: ReturnType<typeof createQueueStore>): Promise<void> {
  const gone = store.snapshot().saves;
  await store.change(() => []);
  await dropPhotos(vault, gone);
}

const keepDocument = ({ vault }: QueueCore, ref: ReportRef, document: FieldDocument) => Promise.all([vault.storeDocument(reportKeyOf(ref), document), vault.storeDocument(reportTypeKeyOf(ref), document)]);

/** What Portal has now; the server keeps it too, for the forms that follow. */
async function readDocument(core: QueueCore, ref: ReportRef, reportId: string | null): Promise<{ document: FieldDocument } | { verdict: SaveVerdict }> {
  const response = await core.wire.read(ref, reportId);
  if (!response.ok) return { verdict: judgeFailure(response) };
  const read = readReportDraft(response.data);
  if (!read.ok) return { verdict: { kind: 'retry' } };
  await keepDocument(core, ref, read.document);
  return { document: read.document };
}

/** One attempt: its own run, the photo up, the form sent. */
async function send({ wire, store, pace }: QueueCore, save: ReportSave, document: FieldDocument, sent: SentMark): Promise<SaveVerdict> {
  await pace();
  await store.editSave(save.clientKey, (one) => ({ ...one, sent }));
  const path = save.createsItem ? { ...save.path, itemId: sent.seed ?? null } : save.path;
  // Only a photo carries its key: Portal tells a photo sent twice from a second one; a section written twice changes nothing.
  const opened = await wire.open(save.ref, sectionFormRequest(document, path, save.place, save.photo ? save.clientKey : undefined, Boolean(save.photo?.stamp)));
  if (!opened.ok) return judgeFailure(opened);
  const { commandId } = opened.data;
  // Its late answer is this queue's: the open chat does not draw it as a bubble.
  keepQuiet(commandId);
  const uploaded = save.photo ? await wire.upload(save.ref, commandId, save.photo) : null;
  if (uploaded && !uploaded.ok) return judgeFailure(uploaded);
  const values = save.photo && uploaded?.ok ? { ...save.values, [save.photo.field]: uploaded.fileId } : save.values;
  const verdict = judgeReply(await wire.submit(save.ref, commandId, values));
  return verdict.kind === 'wait' ? judgeNotice(await wire.notice(commandId)) : verdict;
}

/** One attempt to take a photo out: its run, and the form sent with nothing to fill. */
async function askRemoval({ wire, pace }: QueueCore, ref: ReportRef, reportId: string, photoId: string): Promise<SaveVerdict> {
  await pace();
  const opened = await wire.open(ref, removePhotoRequest(reportId, photoId));
  if (!opened.ok) return judgeFailure(opened);
  const { commandId } = opened.data;
  keepQuiet(commandId);
  const verdict = judgeReply(await wire.submit(ref, commandId, {}));
  return verdict.kind === 'wait' ? judgeNotice(await wire.notice(commandId)) : verdict;
}

const albumRefused = (verdict: SaveVerdict): AlbumSend => ({ ok: false, message: verdict.kind === 'refuse' ? verdict.refusal.message : ALBUM_SEND_FAILED });
const albumSent = (text: string | undefined): AlbumSend => ({ ok: true, message: text?.trim() || ALBUM_SENT });

/** One attempt to send a unit's album: its run, the form sent with nothing to fill, and Portal's words back. */
async function askAlbum({ wire, pace }: QueueCore, ref: ReportRef, request: UnitAlbumRequest): Promise<AlbumSend> {
  await pace();
  const opened = await wire.open(ref, request);
  if (!opened.ok) return albumRefused(judgeFailure(opened));
  const { commandId } = opened.data;
  keepQuiet(commandId);
  const reply = await wire.submit(ref, commandId, {});
  const verdict = judgeReply(reply);
  if (verdict.kind === 'confirm') return albumSent(reply.ok ? reply.outcome.response?.text : undefined);
  if (verdict.kind !== 'wait') return albumRefused(verdict);
  const notice = await wire.notice(commandId);
  const late = judgeNotice(notice);
  return late.kind === 'confirm' ? albumSent(notice?.response.text) : albumRefused(late);
}

const removalOf = (verdict: SaveVerdict): PhotoRemoval => {
  if (verdict.kind === 'confirm') return { ok: true };
  return { ok: false, message: verdict.kind === 'refuse' ? verdict.refusal.message : PHOTO_REMOVAL_FAILED };
};

/** A plain section needs nothing of the answer; what makes a report, a tramo or a photo changes what the next save reads. */
const needsFreshDocument = (save: ReportSave, document: FieldDocument): boolean => Boolean(save.createsItem || save.photo || document.id === null);

/** Portal has it: out of the queue, with the id of the tramo it made. Null when the report could not be read to learn it. */
async function settle(core: QueueCore, save: ReportSave, document: FieldDocument, sent: SentMark): Promise<FieldDocument | null> {
  const fresh = needsFreshDocument(save, document) ? await readDocument(core, save.ref, document.id ?? save.reportId) : { document };
  if (!('document' in fresh)) return null;
  const itemId = save.createsItem ? newItemOf(save, fresh.document, sent) : null;
  await core.store.change((saves) => {
    const rest = saves.filter((one) => one.clientKey !== save.clientKey);
    return itemId && save.path.itemId ? resolveItem(rest, save.path.itemId, itemId) : rest;
  }, true);
  await dropPhotos(core.vault, [save]);
  return fresh.document;
}

/** What follows a verdict that is not a confirmation. `true`: go on with the next save. */
async function afterFailure(core: QueueCore, save: ReportSave, verdict: SaveVerdict): Promise<boolean> {
  if (verdict.kind === 'refuse') {
    await core.store.editSave(save.clientKey, (one) => ({ ...one, refusal: verdict.refusal }));
    return true;
  }
  if (verdict.kind === 'flush') await core.forget();
  else await core.tryLater(save, verdict.kind === 'retry' ? verdict.afterMs : undefined);
  return false;
}

/** Sends one save. The document it leaves for the next, or null to stop the pass. */
async function sendNext(core: QueueCore, save: ReportSave, document: FieldDocument): Promise<FieldDocument | null> {
  const sent = sentMarkOf(save, document);
  const verdict = landedBefore({ ...save, sent }, document) ? ({ kind: 'confirm' } as const) : await send(core, save, document, sent);
  if (verdict.kind !== 'confirm') return (await afterFailure(core, save, verdict)) ? document : null;
  const settled = await settle(core, save, document, sent);
  if (!settled) await core.tryLater(save);
  return settled;
}

/** The saves of one report in order. `false` stops the pass: no signal, or the queue was emptied. */
async function drainReport(core: QueueCore, key: string): Promise<boolean> {
  let document: FieldDocument | null = null;
  for (;;) {
    const mine = core.store.snapshot().saves.filter((one) => reportKeyOf(one.ref) === key);
    const head = nextSave(mine, document);
    if (!head) return true;
    if (document) {
      document = await sendNext(core, head, document);
      if (!document) return false;
      continue;
    }
    const read = await readDocument(core, head.ref, mine.find((one) => one.reportId)?.reportId ?? null);
    if ('document' in read) document = read.document;
    else if (!(await afterFailure(core, head, read.verdict))) return false;
  }
}

/** A refused save the person gives up on, with what hangs from it. */
async function discardSave({ vault, store }: QueueCore, clientKey: string): Promise<void> {
  const before = await vault.load();
  const kept = withoutSave(before, clientKey);
  await store.change(() => kept);
  await dropPhotos(vault, before.filter((one) => !kept.includes(one)));
}

/** The document on screen: Portal's, or with no signal the last one kept; a new report starts from the forms of its type. */
async function documentOf(core: QueueCore, ref: ReportRef, reportId: string | null): Promise<OpenedReport> {
  const response = await core.wire.read(ref, reportId);
  if (response.ok) {
    const read = readReportDraft(response.data);
    if (!read.ok) return read;
    await keepDocument(core, ref, read.document);
    return { ok: true, document: read.document, offline: false };
  }
  if (!isUnreachable(response)) return { ok: false, message: response.message ?? DRAFT_FAILED };
  const kept = await core.vault.loadDocument(reportKeyOf(ref));
  if (kept?.status === 'draft') return { ok: true, document: kept, offline: true };
  const known = kept ?? (await core.vault.loadDocument(reportTypeKeyOf(ref)));
  return known ? { ok: true, document: blankDocumentOf(known), offline: true } : { ok: false, message: NEVER_OPENED };
}

export function createReportQueue({ vault, wire, exclusive = (task) => task(), gapMs = REPORT_SEND_GAP_MS }: { vault: ReportVault; wire: ReportWire; exclusive?: Exclusive; gapMs?: number }) {
  const store = createQueueStore(vault);
  let pass: Promise<void> | null = null;
  let rerun = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const pacer = createPacer(gapMs);

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  /** A wait agentes asked for is not a lost signal: the screen does not say «sin señal». */
  const stalled = (attempts: number, afterMs?: number) => {
    store.tell({ stalled: afterMs === undefined });
    clearTimer();
    timer = setTimeout(() => void run(), afterMs ?? retryDelayMs(attempts));
  };
  const forget = (): Promise<void> => {
    clearTimer();
    pacer.reset();
    return emptyQueue(vault, store);
  };
  async function tryLater(save: ReportSave, afterMs?: number): Promise<void> {
    const attempts = save.attempts + 1;
    await store.editSave(save.clientKey, (one) => ({ ...one, attempts }));
    stalled(attempts, afterMs);
  }
  const core: QueueCore = { vault, wire, store, pace: pacer.pace, tryLater, forget };

  async function drainKeys(): Promise<void> {
    do {
      rerun = false;
      const keys = [...new Set(store.snapshot().saves.filter((one) => !one.refusal).map((one) => reportKeyOf(one.ref)))];
      for (const key of keys) if (!(await drainReport(core, key))) break;
    } while (rerun);
  }

  /** A disk that fails in the middle of a pass is one more reason to try later: nothing is lost, and nothing is left unhandled. */
  async function drainAll(): Promise<void> {
    store.tell({ sending: true });
    try {
      await store.change((saves) => saves);
      await exclusive(drainKeys);
    } catch {
      stalled(FIRST_ATTEMPT);
    } finally {
      pass = null;
      store.tell({ sending: false });
    }
  }

  function run(): Promise<void> {
    clearTimer();
    if (pass) {
      rerun = true;
      return pass;
    }
    pass = drainAll();
    return pass;
  }

  let hydrated: Promise<void> | null = null;

  return {
    snapshot: store.snapshot,
    subscribe: store.subscribe,
    /**
     * What is on the disk, read once without sending (Portal APK E2E 22/12): a report born without signal and reopened
     * after the app closed showed blank, because only a pass (when the socket connects) ever read the disk.
     */
    hydrate(): Promise<void> {
      hydrated ??= store.change((saves) => saves).catch(() => undefined);
      return hydrated;
    },
    async add(save: ReportSave): Promise<void> {
      await store.change((saves) => queueSave(saves, save));
      void run();
    },
    discard: (clientKey: string) => discardSave(core, clientKey),
    /** A photo's point that arrived after it was queued (lilachat 22/12): it rides along if the photo has not left yet. */
    async placeLate(clientKey: string, place: DevicePlace): Promise<void> {
      const located = place.lat !== undefined && place.lng !== undefined;
      if (!located) return;
      await store.editSave(clientKey, (one) => (one.place && one.place.lat === undefined ? { ...one, place: { ...place, at: one.place.at } } : one));
    },
    /** What is on the disk, on its way: at start, after a restart, when the signal comes back. */
    kick: run,
    /** Resolves when no pass is running. */
    async idle(): Promise<void> {
      await store.settled();
      while (pass) await pass;
    },
    forget,
    documentOf: (ref: ReportRef, reportId: string | null) => documentOf(core, ref, reportId),
    async removePhoto(ref: ReportRef, reportId: string, photoId: string): Promise<PhotoRemoval> {
      let verdict: SaveVerdict = { kind: 'retry' };
      await exclusive(async () => {
        verdict = await askRemoval(core, ref, reportId, photoId);
      });
      return removalOf(verdict);
    },
    async sendUnitAlbum(ref: ReportRef, reportId: string, tramoId: string, urls: readonly string[], message?: string): Promise<AlbumSend> {
      let sent: AlbumSend = { ok: false, message: ALBUM_SEND_FAILED };
      await exclusive(async () => {
        sent = await askAlbum(core, ref, unitAlbumRequest(reportId, tramoId, urls, message));
      });
      return sent;
    },
  };
}

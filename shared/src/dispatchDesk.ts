import type { BurstReceipt } from './cameraBurst.js';
import { askUpload, callDispatch, readDispatch, readQueue, writeDispatch, type DispatchPort, type DispatchWriteAnswer } from './dispatchCalls.js';
import { changedFileOf, isDispatchWrite, type DispatchAnswer, type DispatchFailure, type DispatchTool } from './dispatchTools.js';
import type { DriveUpload } from './driveUpload.js';
import { DISPATCH_KEPT_LINE, KEPT_ON_PHONE, type KeptPlant } from './dispatchOffline.js';
import { createSerialRunner } from './photoSizing.js';
import { dispatchOptionsOf, type DispatchFile, type DispatchOptions, type PlantDispatch, type PlantQueue } from './plantDispatch.js';
import { labDayOf, labOrdersOf, tanksOf, type LabDay, type Tank } from './plantExtras.js';
import { withDispatch } from './plantQueueView.js';
import type { NewDriver } from './plantUnit.js';
import { renamedInMoment, type ShotMoment } from './unitMoments.js';

/**
 * What the dispatches' screen holds and does, the same in the app and the web, which only draw it. One write at a
 * time, so a double tap acts once; what Portal answers is the only truth, never what the phone supposes. PURE: the
 * network and the files come from outside.
 */
export type DeskBusy = 'start' | 'save' | 'finish' | 'cancel' | 'file' | 'plant';
export type DeskNotice = { message: string; failed?: true; /** The file just removed, which «Deshacer» brings back. */ undo?: string };
const NOTHING_KEPT: KeptPlant = { savedAt: null, edits: [] };
const NOTICE_MS = 4_000;
/** A refusal is read and a removed photo may come back: those stay longer than a plain «listo». */
const LONG_NOTICE_MS = 8_000;
export const noticeMs = ({ failed, undo }: DeskNotice): number => (failed || undo ? LONG_NOTICE_MS : NOTICE_MS);
export type PendingUpload = { id: string; dispatchId: string; kind: DispatchFile['kind']; thermometer: boolean; moment?: ShotMoment; /** The phone's own copy, drawn while it goes. */ preview: string; ratio: number; failed?: string };
export type DeskState = {
  day: string;
  queue: PlantQueue | null;
  loading: boolean;
  /** Why the queue is not there. */
  failed: string | null;
  /** No longer allowed here: nothing else is offered. */
  closed: string | null;
  unitId: string | null;
  /** The fleet, the drivers and the plants, by company. */
  options: Record<string, DispatchOptions>;
  busy: DeskBusy | null;
  notice: DeskNotice | null;
  uploads: PendingUpload[];
  lab: LabDay | null;
  /** By company; asked each time the screen opens. */
  tanks: Record<string, Tank[]>;
  /** What waits on this device without signal. */
  kept: KeptPlant;
};

/** `unanswered`: the connection fell before any answer, so it may or may not have landed. */
export type UploadSent = { ok: boolean; message?: string; unanswered?: true; /** The file's id in Portal (`mediaId` of its answer), to take it back. */ fileId?: string };
export type UploadAsked = { kind: DispatchFile['kind']; thermometer: boolean; moment?: ShotMoment; preview: string; /** Straight to Portal with its permission. */ send(upload: DriveUpload, clientUploadId: string, onProgress: (ratio: number) => void): Promise<UploadSent>; /** On the device until it lands or is discarded: closing the screen or the app loses no photo. */ keep?(id: string, dispatchId: string): Promise<void>; forget?(id: string): Promise<void> };
export type KeptUpload = { id: string; dispatchId: string; asked: UploadAsked };

const NO_ACCESS = new Set(['dispatch_access_required', 'not_found']);
const KEEP_WAIT_MS = 2_000;
const RESEND_WAIT_MS = 2_000;
const UPLOAD_WAITS = 'Sin conexión con Portal. Queda guardada aquí para subirla después.';
/** Kept here for lack of signal: not a failure, it goes by itself when the signal is back. */
export const waitsForSignal = (upload: PendingUpload): boolean => upload.failed === UPLOAD_WAITS;
const UPLOAD_FAILED = 'No se pudo subir. Toca para intentarlo de nuevo.';
/** Nobody can say which file of the unit it became: the person, who sees them, does. */
const REMOVE_BY_HAND = 'Quítala desde la lista';

export class DispatchDesk {
  state: DeskState;
  private listeners = new Set<() => void>();
  private asked = new Map<string, UploadAsked>();
  /** By upload: the unit's files when it was taken, and the file it became (null: it cannot be known). */
  private filesBefore = new Map<string, ReadonlySet<string> | null>();
  private landed = new Map<string, string | null>();
  private sending = new Set<string>();
  /** Taken back while it was going up: it leaves Portal as soon as it lands. */
  private unwanted = new Set<string>();
  private readonly sendInTurn = createSerialRunner();
  private readonly removeInTurn = createSerialRunner();

  constructor(private readonly port: DispatchPort, day: string) {
    this.state = { day, queue: null, loading: false, failed: null, closed: null, unitId: null, options: {}, busy: null, notice: null, uploads: [], lab: null, tanks: {}, kept: NOTHING_KEPT };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly snapshot = (): DeskState => this.state;
  private set(change: Partial<DeskState>): void {
    this.state = { ...this.state, ...change, kept: this.port.kept?.() ?? NOTHING_KEPT };
    this.listeners.forEach((listener) => listener());
  }

  get unit(): PlantDispatch | null {
    return this.state.queue?.dispatches.find((row) => row.id === this.state.unitId) ?? null;
  }
  say(notice: DeskNotice | null): void {
    this.set({ notice });
  }

  /** Reads the day. What was on screen stays while it comes, unless the day changed. */
  async load(day = this.state.day): Promise<void> {
    this.set({ day, loading: true, failed: null, ...(day === this.state.day ? {} : { queue: null, unitId: null, lab: null }) });
    const answer = await readQueue(this.port, day);
    if (this.state.day !== day) return; // another day was asked meanwhile
    if (answer.ok) return this.set({ loading: false, queue: keepFiles(answer.queue, this.state.queue) });
    this.set({ loading: false, ...(this.state.queue ? { notice: { message: answer.message, failed: true } } : { failed: answer.message }) });
    this.closeIfRefused(answer);
  }

  private closeIfRefused(answer: DispatchFailure): void {
    if (NO_ACCESS.has(answer.code)) this.set({ closed: answer.message, queue: null, unitId: null });
  }

  /** A change Portal did not take, once read. */
  async discardEdit(id: string): Promise<void> {
    await this.port.discard?.(id);
    await this.load();
  }

  /** Opens a unit: its photos come only when one is asked for, and its company's options with them. */
  async open(id: string): Promise<void> {
    this.set({ unitId: id, notice: null });
    await Promise.all([this.refreshUnit(id), this.loadOptions(id)]);
  }
  close(): void {
    this.set({ unitId: null, notice: null });
  }

  private put(dispatch: PlantDispatch): void {
    if (this.state.queue) this.set({ queue: withDispatch(this.state.queue, dispatch) });
  }
  private async refreshUnit(id: string): Promise<PlantDispatch | null> {
    const answer = await readDispatch(this.port, id);
    if (answer.ok) {
      this.put(answer.dispatch);
      return answer.dispatch;
    }
    this.set({ notice: { message: answer.message, failed: true } });
    this.closeIfRefused(answer);
    return null;
  }

  async loadOptions(id: string): Promise<void> {
    const company = this.state.queue?.dispatches.find((row) => row.id === id)?.company.id;
    if (!company || this.state.options[company]) return;
    const answer = await callDispatch(this.port, 'opciones_de_despacho', { despachoId: id }, dispatchOptionsOf);
    if (answer.ok && 'value' in answer) this.set({ options: { ...this.state.options, [company]: answer.value } });
    else if (!answer.ok) this.set({ notice: { message: answer.message, failed: true } });
  }

  /** Every company's fleet, to look a plate up without opening a unit. */
  async loadEveryOptions(): Promise<void> {
    const { queue } = this.state;
    await Promise.all((queue?.companies ?? []).flatMap((company) => queue?.dispatches.find((row) => row.company.id === company.id) ?? []).map((row) => this.loadOptions(row.id)));
  }

  /** A call that is not about the open unit: the laboratory, the production, the tanks, the closing. */
  async ask<T>(tool: DispatchTool, args: Record<string, unknown>, read: (data: unknown) => T | null): Promise<DispatchAnswer<T> | null> {
    const writes = isDispatchWrite(tool);
    if (writes && this.state.busy) return null;
    this.set({ notice: null, ...(writes ? { busy: 'plant' as const } : {}) });
    const answer = await callDispatch(this.port, tool, args, read);
    this.set({ ...(writes ? { busy: null } : {}), ...(answer.ok ? {} : { notice: { message: answer.message, failed: true as const } }) });
    if (!answer.ok) this.closeIfRefused(answer);
    return answer;
  }
  async loadLab(): Promise<void> {
    const { day } = this.state;
    const answer = await this.ask('fotos_de_laboratorio', { fecha: day }, labDayOf);
    if (answer?.ok && 'value' in answer && this.state.day === day) this.set({ lab: answer.value });
  }
  async loadTanks(companyId: string): Promise<void> {
    const answer = await this.ask('aditivo_de_tanque', { empresaId: companyId }, tanksOf);
    if (answer?.ok && 'value' in answer) this.set({ tanks: { ...this.state.tanks, [companyId]: answer.value } });
  }

  private async write(busy: DeskBusy, tool: DispatchTool, args: Record<string, unknown> = {}): Promise<DispatchWriteAnswer | null> {
    const id = this.state.unitId;
    if (!id || this.state.busy) return null;
    this.set({ busy, notice: null });
    const answer = await writeDispatch(this.port, tool, id, args);
    this.set({ busy: null });
    if (answer.dispatch) this.put(answer.dispatch);
    if (answer.ok && answer.code === KEPT_ON_PHONE) this.say({ message: DISPATCH_KEPT_LINE });
    if (!answer.ok) {
      this.set({ notice: { message: answer.message, failed: true } });
      this.closeIfRefused(answer);
    }
    return answer;
  }
  private async did(busy: DeskBusy, tool: DispatchTool, args?: Record<string, unknown>): Promise<boolean> {
    return (await this.write(busy, tool, args))?.ok === true;
  }

  start = (): Promise<boolean> => this.did('start', 'iniciar_despacho');
  truck = (truckId: string): Promise<boolean> => this.did('save', 'preparar_despacho', { unidadId: truckId });
  plant = (plantId: string): Promise<boolean> => this.did('save', 'preparar_despacho', { plantaId: plantId });
  driver = (driverId: string): Promise<boolean> => this.did('save', 'preparar_despacho', { choferId: driverId });
  temperature = (value: number, source: 'photo' | 'manual'): Promise<boolean> => this.did('save', 'preparar_despacho', { temperatura: value, temperaturaOrigen: source === 'photo' ? 'foto' : 'manual' });
  /** The company's fleet and drivers grew: they are asked again the next time. */
  emergencyTruck = (plate: string): Promise<boolean> => this.grew(this.did('save', 'registrar_unidad_de_emergencia', { placa: plate }));
  newDriver = (driver: NewDriver): Promise<boolean> => this.grew(this.did('save', 'preparar_despacho', { chofer: { nombre: driver.name.trim(), licencia: driver.license.trim(), telefono: driver.phone.trim() } }));
  private async grew(written: Promise<boolean>): Promise<boolean> {
    const company = this.unit?.company.id;
    const done = await written;
    if (done && company) {
      const { [company]: _old, ...options } = this.state.options;
      this.set({ options });
      if (this.state.unitId) void this.loadOptions(this.state.unitId);
    }
    return done;
  }

  /** `last`: the order has no more units, so the plant's closing comes next. */
  async finish(): Promise<{ last: boolean } | null> {
    const last = this.unit?.lastUnit === true;
    if (!(await this.did('finish', 'terminar_despacho'))) return null;
    if (!last) this.leaveFinished();
    return { last };
  }
  /** Back to the queue, where the next truck waits (José 17/12); with the order's last unit, once its closing is done. */
  leaveFinished(): void {
    const plate = this.unit?.truck?.plate;
    this.set({ unitId: null, notice: this.state.notice ?? { message: plate ? `${plate} salió. Vale generado.` : 'La unidad salió. Vale generado.' } });
  }
  async cancel(): Promise<boolean> {
    if (!(await this.did('cancel', 'cancelar_despacho'))) return false;
    this.set({ unitId: null, notice: { message: 'El viaje volvió a la cola.' } });
    return true;
  }

  private async changeFile(fileId: string, action: 'quitar' | 'restaurar' | 'renombrar', name?: string): Promise<boolean> {
    const id = this.state.unitId;
    if (this.state.busy) return false;
    this.set({ busy: 'file', notice: null });
    const answer = await callDispatch(this.port, 'cambiar_archivo_de_despacho', { archivoId: fileId, accion: action, ...(name ? { nombre: name } : {}) }, (data) => changedFileOf(data) ?? (data && typeof data === 'object' ? true : null));
    // Its count and what is missing to leave change with it: the unit is read as it stands.
    await Promise.all([id ? this.refreshUnit(id) : undefined, this.state.lab ? this.loadLab() : undefined]);
    this.set({ busy: null, ...(answer.ok ? {} : { notice: { message: answer.message, failed: true as const } }) });
    if (!answer.ok) this.closeIfRefused(answer);
    return answer.ok;
  }
  async removeFile(file: Pick<DispatchFile, 'id' | 'kind'>): Promise<boolean> {
    if (!(await this.changeFile(file.id, 'quitar'))) return false;
    this.say({ message: file.kind === 'video' ? 'Video eliminado' : 'Foto eliminada', undo: file.id });
    return true;
  }
  undoRemove = (fileId: string): Promise<boolean> => this.changeFile(fileId, 'restaurar');
  renameFile(fileId: string, name: string): Promise<boolean> {
    const file = this.unit?.files?.find((one) => one.id === fileId);
    return this.changeFile(fileId, 'renombrar', file ? renamedInMoment(file, name.trim()) : name.trim());
  }

  /** A photo or a video of the open unit, or of the laboratory's orders (`labTarget`). It is drawn at once; Portal's own takes its place when it lands. */
  async upload(asked: UploadAsked, target: string | null = this.state.unitId): Promise<boolean> {
    if (!target) return false;
    const { id, kept } = this.take(asked, target);
    await kept;
    return this.sendUpload(id);
  }
  /** A shot of the camera that stays open (José 17/12): drawn and kept at once, sent one after another. */
  uploadForBurst(asked: UploadAsked): BurstReceipt {
    const target = this.state.unitId;
    if (!target) return { sent: Promise.resolve(false) };
    const { id, kept } = this.take(asked, target);
    const send = async (): Promise<boolean | 'kept'> => {
      await kept;
      const landed = await this.sendUpload(id);
      const left = this.state.uploads.find((one) => one.id === id);
      return !landed && left && waitsForSignal(left) ? 'kept' : landed;
    };
    const failed = () => (this.change(id, { failed: UPLOAD_FAILED }), false);
    return { sent: this.sendInTurn(send).catch(failed), remove: () => this.takeBack(id, asked.kind) };
  }
  private take(asked: UploadAsked, dispatchId: string): { id: string; kept: Promise<unknown> } {
    const id = this.port.newId();
    const files = this.state.queue?.dispatches.find((row) => row.id === dispatchId)?.files;
    this.filesBefore.set(id, files ? new Set(files.map((file) => file.id)) : null);
    this.draw({ id, dispatchId, asked });
    // Not kept (a full disk, a browser's base that never answers) is no reason not to send it.
    return { id, kept: Promise.race([asked.keep?.(id, dispatchId).catch(() => undefined), this.port.wait(KEEP_WAIT_MS)]) };
  }
  private takeBack(id: string, kind: DispatchFile['kind']): void {
    if (this.sending.has(id)) return void this.unwanted.add(id);
    if (this.asked.has(id)) return this.discardUpload(id);
    if (this.landed.has(id)) void this.removeInTurn(() => this.removeLanded(id, kind));
  }
  private async removeLanded(id: string, kind: DispatchFile['kind']): Promise<void> {
    const fileId = this.landed.get(id);
    if (!fileId || this.state.busy) return this.say({ message: REMOVE_BY_HAND, failed: true });
    await this.removeFile({ id: fileId, kind });
  }
  /** Without its id in the answer: the only file that was not there when it was taken nor is another shot's. Never a guess. */
  private newFileOf(id: string, unit: PlantDispatch | null): string | null {
    const before = this.filesBefore.get(id);
    if (!before || !unit?.files) return null;
    const others = new Set(this.landed.values());
    const fresh = unit.files.filter((file) => !before.has(file.id) && !others.has(file.id));
    return fresh.length === 1 ? fresh[0]!.id : null;
  }
  private draw({ id, dispatchId, asked }: KeptUpload): void {
    this.asked.set(id, asked);
    this.set({ uploads: [...this.state.uploads, { id, dispatchId, kind: asked.kind, thermometer: asked.thermometer, ...(asked.moment ? { moment: asked.moment } : {}), preview: asked.preview, ratio: 0 }] });
  }
  /** What another day, or a closed app, left without sending: one by one, each with its same key. */
  async resume(kept: readonly KeptUpload[]): Promise<void> {
    // One that landed is read again while its copy is still being let go: it is let go again, never sent twice (E2E 17/12).
    kept.filter((one) => this.landed.has(one.id)).forEach((one) => void one.asked.forget?.(one.id).catch(() => undefined));
    const waiting = kept.filter((one) => !this.asked.has(one.id) && !this.landed.has(one.id));
    waiting.forEach((one) => this.draw(one));
    for (const one of waiting) await this.sendUpload(one.id);
  }
  /** Every one that failed, again. */
  async retryUploads(): Promise<void> {
    for (const one of this.state.uploads.filter((upload) => upload.failed)) await this.retryUpload(one.id);
  }
  private change(id: string, change: Partial<PendingUpload>): void {
    this.set({ uploads: this.state.uploads.map((one) => (one.id === id ? { ...one, ...change } : one)) });
  }
  /** Again with its same key: Portal keeps one file even if the first did land. */
  retryUpload(id: string): Promise<boolean> {
    this.change(id, { ratio: 0, failed: undefined });
    return this.sendUpload(id);
  }
  discardUpload(id: string): void {
    void this.asked.get(id)?.forget?.(id).catch(() => undefined);
    this.asked.delete(id);
    this.filesBefore.delete(id);
    this.set({ uploads: this.state.uploads.filter((one) => one.id !== id) });
  }
  /** A fallen connection is tried once more by itself: its same key keeps one file in Portal even if the first did land (E2E 16/12). */
  private async sendTwice(asked: UploadAsked, upload: DriveUpload, id: string): Promise<UploadSent> {
    const send = () => asked.send(upload, id, (ratio) => this.change(id, { ratio }));
    const first = await send();
    if (first.ok || !first.unanswered) return first;
    await this.port.wait(RESEND_WAIT_MS);
    return send();
  }
  private async sendUpload(id: string): Promise<boolean> {
    const asked = this.asked.get(id);
    const pending = this.state.uploads.find((one) => one.id === id);
    if (!asked || !pending) return false;
    this.sending.add(id);
    const landed = await this.sendPending(id, asked, pending).finally(() => this.sending.delete(id));
    if (!this.unwanted.delete(id)) return landed;
    if (landed) await this.removeInTurn(() => this.removeLanded(id, asked.kind));
    else this.discardUpload(id);
    return landed;
  }
  private async sendPending(id: string, asked: UploadAsked, pending: PendingUpload): Promise<boolean> {
    const ticket = await askUpload(this.port, pending.dispatchId, pending.thermometer);
    const sent: UploadSent = ticket.ok ? await this.sendTwice(asked, ticket.upload, id) : { ok: false, message: ticket.next === 'same' ? UPLOAD_WAITS : ticket.message };
    if (!sent.ok) {
      this.change(id, { failed: sent.message ?? UPLOAD_FAILED });
      return false;
    }
    const unit = labOrdersOf(pending.dispatchId) ? await this.loadLab().then(() => null) : await this.refreshUnit(pending.dispatchId);
    this.landed.set(id, sent.fileId ?? this.newFileOf(id, unit));
    this.discardUpload(id);
    return true;
  }
}

/** The day's answer comes without photos: the ones already read of a unit stay. */
function keepFiles(next: PlantQueue, before: PlantQueue | null): PlantQueue {
  const known = new Map(before?.dispatches.map((row) => [row.id, row.files]));
  return { ...next, dispatches: next.dispatches.map((row) => ({ ...row, files: row.files ?? known.get(row.id) ?? null })) };
}

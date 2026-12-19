import type { DispatchPort } from './dispatchCalls.js';
import type { DispatchTool } from './dispatchTools.js';

/**
 * «Despachos» without signal (José 17/12). Between the desk and the network: it remembers the day and each company's
 * fleet, and what is chosen for a unit waits here, in order and each with its own request id, until Portal answers.
 * What makes the voucher or tells somebody (finishing, cancelling, closing) needs signal, and says so. PURE: the disk
 * and the network come from outside.
 */
type Raw = Record<string, unknown>;
export type PlantMemory = { read: <T>(key: 'queue' | 'options' | 'edits') => Promise<T | null>; write: (key: 'queue' | 'options' | 'edits', value: unknown) => Promise<void> };
export type KeptEdit = { id: string; tool: DispatchTool; dispatchId: string; args: Raw; at: number; /** The unit as Portal had it when this was chosen. */ seen: Raw; /** Why Portal did not take it. */ refused?: string };
/** `savedAt`: the day on screen is the one this phone remembered, from then. */
export type KeptPlant = { savedAt: number | null; edits: readonly KeptEdit[] };
type SavedQueue = { at: number; raw: Raw };

export const KEPT_ON_PHONE = 'kept_on_phone';
export const DISPATCH_KEPT_LINE = 'Guardado en el teléfono. Se envía al volver la señal.';
export const FINISH_NEEDS_SIGNAL = 'Para terminar hace falta señal: se genera el vale y se avisa al grupo.';
const NEEDS_SIGNAL = 'Esta acción necesita señal. Inténtalo cuando vuelva.';
const PHOTO_WAITS = 'Sin conexión con Portal. Queda guardada aquí para subirla después.';
const WAITS: ReadonlySet<DispatchTool> = new Set(['iniciar_despacho', 'preparar_despacho']);
const READS: ReadonlySet<DispatchTool> = new Set(['cola_de_despachos', 'opciones_de_despacho', 'fotos_de_laboratorio', 'aditivo_de_tanque']);
const UPLOADS: ReadonlySet<DispatchTool> = new Set(['subir_evidencia_de_despacho', 'subir_foto_de_laboratorio']);
/** Portal's and agentes' way of saying «ask again, with the same id». */
const PASSING: ReadonlySet<string> = new Set(['submit_in_progress', 'product_failed', 'no_answer', 'rate_limited', 'unavailable']);
const NO_ACCESS: ReadonlySet<string> = new Set(['dispatch_access_required', 'not_found']);

/** The unit is not what the person saw any more: nothing else of that visit goes either. */
const ENDS_THE_UNIT: ReadonlySet<string> = new Set(['ya_despachado', 'sin_iniciar', 'no_existe']);
const ALREADY_STARTED = 'ya_iniciado';
const CHANGED = 'Otra persona cambió esta unidad mientras no tenías señal. Revisa cómo quedó y elige de nuevo si hace falta.';

const record = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {});
const rows = (value: unknown): Raw[] => (Array.isArray(value) ? value.map(record) : []);
const codeOf = (answer: unknown): string | null => {
  const { error, code } = record(answer);
  return error ? String(code ?? error) : null;
};
/** Said only without a network; with one, nobody answering is the server's, never «signal». */
const NO_REPLY = 'Despachos no respondió. Inténtalo de nuevo.';
const needsSignal = (message: string) => ({ error: 'needs_signal', code: 'needs_signal', message });
const LICENSE_END = 4;

/** The unit with one choice on it, as Portal will draw it; what only Portal works out stays empty. */
function chosen(row: Raw, { tool, args }: KeptEdit, options: Raw): Raw {
  if (tool === 'iniciar_despacho') return { ...row, estado: 'progreso' };
  const pick = (list: unknown, id: unknown) => rows(list).find((one) => one.id === id);
  const typed = record(args.chofer);
  const truck = args.unidadId ? pick(options.volquetes, args.unidadId) : undefined;
  const driver = args.choferId ? pick(options.choferes, args.choferId) : typed.nombre ? { nombre: typed.nombre, licenciaFinal: String(typed.licencia ?? '').slice(-LICENSE_END), completo: true } : undefined;
  const plant = args.plantaId ? pick(options.plantas, args.plantaId) : undefined;
  const solved = new Set([...(truck ? ['unidadId'] : []), ...(driver?.completo === true ? ['choferId'] : []), ...(args.temperatura === undefined ? [] : ['temperatura'])]);
  return {
    ...row,
    ...(truck ? { volquete: truck, instruccion: '' } : {}),
    ...(driver ? { chofer: driver } : {}),
    ...(plant ? { planta: plant } : {}),
    ...(args.temperatura === undefined ? {} : { temperatura: args.temperatura, temperaturaOrigen: args.temperaturaOrigen }),
    falta: rows(row.falta).filter((one) => !solved.has(String(one.campo))),
  };
}

const shownOf = (row: Raw): string => JSON.stringify([row.estado, record(row.volquete).id ?? null, String(record(row.chofer).nombre ?? '').trim().toUpperCase(), record(row.planta).id ?? null, row.temperatura ?? null]);

export type OfflinePlantDeps = { port: DispatchPort; memory: PlantMemory; online: () => boolean; /** Today in Lima: the only day worth remembering. */ today: () => string; now?: () => number };

export class OfflinePlant implements DispatchPort {
  private edits: KeptEdit[] | null = null;
  private savedAt: number | null = null;
  private options: Raw = {};
  private flushing: Promise<void> | null = null;

  constructor(private readonly deps: OfflinePlantDeps) {}
  private now = (): number => (this.deps.now ?? Date.now)();
  newId = (): string => this.deps.port.newId();
  wait = (ms: number): Promise<void> => this.deps.port.wait(ms);
  kept = (): KeptPlant => ({ savedAt: this.savedAt, edits: this.edits ?? [] });

  private async loaded(): Promise<KeptEdit[]> {
    if (this.edits) return this.edits;
    const [edits, options] = await Promise.all([this.deps.memory.read<KeptEdit[]>('edits').catch(() => null), this.deps.memory.read<Raw>('options').catch(() => null)]);
    this.options = { ...record(options), ...this.options };
    return (this.edits ??= Array.isArray(edits) ? edits : []);
  }
  private async change(next: KeptEdit[]): Promise<void> {
    this.edits = next;
    await this.deps.memory.write('edits', next).catch(() => undefined);
  }
  private waiting = async (): Promise<KeptEdit[]> => (await this.loaded()).filter((one) => !one.refused);

  /** What waits goes first, one after the other: a plate chosen before is never written over one chosen after. */
  flush(): Promise<void> {
    this.flushing ??= this.sendWaiting().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }
  private async sendWaiting(): Promise<void> {
    for (const dispatchId of new Set((await this.waiting()).map((one) => one.dispatchId))) {
      if (!(await this.sendUnit(dispatchId))) return;
    }
  }
  /** Everything chosen for one unit, if it still is the one the person saw. False: nobody answers, so nothing else goes now. */
  private async sendUnit(dispatchId: string): Promise<boolean> {
    const mine = async () => (await this.waiting()).filter((one) => one.dispatchId === dispatchId);
    const stands = await this.standsAs(await mine());
    if (stands === 'nobody') return false;
    if (stands === 'changed') return this.refuse(await mine(), CHANGED);
    for (let [edit] = await mine(); edit; [edit] = await mine()) {
      const answer = await this.ask(edit.tool, edit.args, edit.id, new Date(edit.at).toISOString());
      const code = codeOf(answer);
      if (answer === null || (code && PASSING.has(code))) return false;
      if (code && code !== ALREADY_STARTED) await this.refuse(ENDS_THE_UNIT.has(code) ? await mine() : [edit], String(record(answer).message || NEEDS_SIGNAL));
      else await this.landed(edit, record(record(record(answer).data).despacho));
    }
    return true;
  }
  private ask = async (tool: DispatchTool, args: Raw, id: string, doneAt?: string): Promise<unknown> => (this.deps.online() ? ((await this.deps.port.send(tool, args, id, doneAt)) ?? null) : null);
  /** The last one to write wins in Portal, so it is read before: a late choice never covers somebody else's newer one. One of ours that did land, its answer lost, is not somebody else's. */
  private async standsAs([first, ...rest]: KeptEdit[]): Promise<'same' | 'changed' | 'nobody'> {
    if (!first) return 'same';
    const answer = await this.ask('cola_de_despachos', { despachoId: first.dispatchId }, this.newId());
    const now = rows(record(record(answer).data).despachos).find((row) => row.id === first.dispatchId);
    if (answer === null || PASSING.has(codeOf(answer) ?? '')) return 'nobody';
    if (!now) return codeOf(answer) ? 'same' : 'changed';
    const options = this.optionsOf(now);
    const ours = [first, ...rest].reduce<Raw[]>((steps, edit) => [...steps, chosen(steps.at(-1)!, edit, options)], [first.seen]);
    return ours.some((row) => shownOf(row) === shownOf(now)) ? 'same' : 'changed';
  }
  private async refuse(edits: readonly KeptEdit[], message: string): Promise<true> {
    const gone = new Set(edits.map((one) => one.id));
    await this.change((await this.loaded()).map((one) => (gone.has(one.id) ? { ...one, refused: message } : one)));
    return true;
  }
  private async landed(edit: KeptEdit, row: Raw): Promise<void> {
    const rest = (await this.loaded()).filter((one) => one.id !== edit.id);
    await this.change(row.id ? rest.map((one) => (one.dispatchId === edit.dispatchId ? { ...one, seen: row } : one)) : rest);
  }
  /** The person read why it was not taken. */
  discard = async (id: string): Promise<void> => this.change((await this.loaded()).filter((one) => one.id !== id));

  async send(tool: DispatchTool, args: Raw, requestId: string): Promise<unknown> {
    if (READS.has(tool)) return this.read(tool, args, requestId);
    // The tap, not the end of a wait for a network that never answered.
    const at = this.now();
    if (this.deps.online()) await this.flush();
    const ahead = (await this.waiting()).some((one) => one.dispatchId === args.despachoId);
    const answer = this.deps.online() && !ahead ? await this.deps.port.send(tool, args, requestId) : null;
    if (answer !== null && answer !== undefined) return answer;
    if (WAITS.has(tool)) return this.keep(tool, args, requestId, at);
    // Asked with network and nobody answered: the desk asks again with the same id, as always.
    if (this.deps.online() && !ahead) return null;
    return needsSignal(UPLOADS.has(tool) ? PHOTO_WAITS : tool === 'terminar_despacho' ? FINISH_NEEDS_SIGNAL : NEEDS_SIGNAL);
  }

  private async keep(tool: DispatchTool, args: Raw, id: string, at: number): Promise<unknown> {
    const dispatchId = String(args.despachoId ?? '');
    const saved = await this.deps.memory.read<SavedQueue>('queue').catch(() => null);
    const row = rows(saved?.raw.despachos).find((one) => one.id === dispatchId);
    // A unit this phone never saw whole: nothing to draw it with, so it is not taken as done.
    if (!row) return null;
    const edits = await this.loaded();
    if (!edits.some((one) => one.id === id)) await this.change([...edits, { id, tool, dispatchId, args, seen: row, at }]);
    return { data: { despacho: this.drawn(row) }, code: KEPT_ON_PHONE };
  }
  private optionsOf = (row: Raw): Raw => record(this.options[String(record(row.empresa).id)]);
  private drawn(row: Raw): Raw {
    const options = this.optionsOf(row);
    return (this.edits ?? []).filter((one) => !one.refused && one.dispatchId === row.id).reduce((drawn, edit) => chosen(drawn, edit, options), row);
  }

  private async read(tool: DispatchTool, args: Raw, requestId: string): Promise<unknown> {
    await this.loaded();
    if (this.deps.online()) await this.flush();
    const answer = this.deps.online() ? await this.deps.port.send(tool, args, requestId) : null;
    if (answer === null || answer === undefined) return this.remembered(tool, args);
    if (NO_ACCESS.has(codeOf(answer) ?? '')) await this.forget();
    const data = record(record(answer).data);
    if (tool === 'opciones_de_despacho' && Array.isArray(data.volquetes)) await this.keepOptions(args, data);
    if (tool !== 'cola_de_despachos' || !Array.isArray(data.despachos)) return answer;
    this.savedAt = null;
    if (data.fecha === this.deps.today()) await this.keepQueue(args, data);
    return { ...record(answer), data: this.drawnQueue(data) };
  }
  private drawnQueue = (data: Raw): Raw => ({ ...data, despachos: rows(data.despachos).map((row) => this.drawn(row)) });
  /** One unit read alone takes its place in the day already kept. */
  private async keepQueue(args: Raw, data: Raw): Promise<void> {
    const { memory, now = Date.now } = this.deps;
    const before = args.despachoId ? await memory.read<SavedQueue>('queue').catch(() => null) : null;
    const read = new Map(rows(data.despachos).map((row) => [row.id, row]));
    if (args.despachoId && !before) return;
    const raw = before ? { ...before.raw, despachos: rows(before.raw.despachos).map((row) => read.get(row.id) ?? row) } : data;
    await memory.write('queue', { at: before?.at ?? now(), raw }).catch(() => undefined);
  }
  private async keepOptions(args: Raw, data: Raw): Promise<void> {
    const company = await this.companyOf(args.despachoId);
    if (!company) return;
    this.options = { ...this.options, [company]: data };
    await this.deps.memory.write('options', this.options).catch(() => undefined);
  }
  private async companyOf(dispatchId: unknown): Promise<string | null> {
    const saved = await this.deps.memory.read<SavedQueue>('queue').catch(() => null);
    const row = rows(saved?.raw.despachos).find((one) => one.id === dispatchId);
    return row ? String(record(row.empresa).id) : null;
  }

  /** Nobody answered: what this phone remembers of today, with what was chosen on it since. */
  private async remembered(tool: DispatchTool, args: Raw): Promise<unknown> {
    if (tool === 'opciones_de_despacho') {
      const data = this.options[(await this.companyOf(args.despachoId)) ?? ''];
      return data ? { data } : needsSignal(!this.deps.online() ? 'Sin señal. Las placas y los conductores de esta empresa todavía no están en el teléfono.' : NO_REPLY);
    }
    if (tool !== 'cola_de_despachos') return needsSignal(this.deps.online() ? NO_REPLY : NEEDS_SIGNAL);
    const saved = await this.deps.memory.read<SavedQueue>('queue').catch(() => null);
    if (!saved || (args.fecha !== undefined && args.fecha !== saved.raw.fecha)) return null;
    this.savedAt = saved.at;
    const data = this.drawnQueue(saved.raw);
    return { data: args.despachoId ? { ...data, despachos: rows(data.despachos).filter((row) => row.id === args.despachoId) } : data };
  }
  private async forget(): Promise<void> {
    this.options = {};
    await this.change([]);
    await Promise.all([this.deps.memory.write('queue', null), this.deps.memory.write('options', null)]).catch(() => undefined);
  }
}

const hourWords = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hour12: false });
const WHAT: Partial<Record<DispatchTool, string>> = { iniciar_despacho: 'Comenzar despacho' };
export const editTitle = (edit: KeptEdit): string => WHAT[edit.tool] ?? (edit.args.unidadId ? 'Placa' : edit.args.choferId || edit.args.chofer ? 'Conductor' : edit.args.plantaId ? 'Planta' : 'Temperatura');
/** Over the day and over a unit; `null` with signal and nothing waiting. */
export function keptPlantLine({ savedAt, edits }: KeptPlant): string | null {
  const waiting = edits.filter((one) => !one.refused).length;
  const waits = waiting ? `${waiting} ${waiting === 1 ? 'cambio' : 'cambios'} por enviar` : '';
  if (savedAt === null) return waits || null;
  return [`Sin señal · datos de las ${hourWords.format(new Date(savedAt))}`, ...(waits ? [waits] : []), 'para terminar hace falta señal'].join(' · ');
}

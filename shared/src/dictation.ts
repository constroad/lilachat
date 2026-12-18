/**
 * What somebody says, written in the field (José 17/12): they read it and send it themselves. PURE: the same rules and
 * words in the app, the web and the server. The audio is never lost: what could not be written can go as a voice note.
 */
export const TRANSCRIBE_PATH = '/api/voice/transcribe';
/** What a recording may become right now: `{ kinds }`. */
export const VOICE_KINDS_PATH = '/api/voice/kinds';
/** What agentes listens to at once. */
export const DICTATION_MAX_MS = 3 * 60_000;
export const DICTATION_MAX_BYTES = 6 * 1024 * 1024;
/** Agentes hears one note at a time and gives each up to 90 s; Cloudflare cuts at 100. Past it the audio is offered. */
export const DICTATION_WAIT_MS = 95_000;

export type RecordingKind = 'audio' | 'text';
const KIND_LABEL: Record<RecordingKind, string> = { audio: 'Audio', text: 'Texto' };
export const isRecordingKind = (value: unknown): value is RecordingKind => typeof value === 'string' && Object.hasOwn(KIND_LABEL, value);
/** The choices while recording, in their order; with only audio there is nothing to choose. */
export const recordingChoices = (kinds: readonly RecordingKind[]): { value: RecordingKind; label: string }[] => (kinds.length > 1 ? kinds.map((value) => ({ value, label: KIND_LABEL[value] })) : []);

const ONLY_AUDIO: readonly RecordingKind[] = ['audio'];
const KINDS_LAST_MS = 10 * 60_000;
/**
 * What the server says a recording may become, so that a choice which always fails is never offered and a new one shows
 * up without another release. Until it answers, only audio; without signal, the last it said.
 */
export class RecordingKinds {
  private kinds = ONLY_AUDIO;
  private talking = false;
  private askedAt = -Infinity;
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => (this.listeners.add(listener), () => void this.listeners.delete(listener));
  now = (): readonly RecordingKind[] => this.kinds;
  /** «Hablar con Lila» is offered: agentes takes what is said without posting it. */
  talks = (): boolean => this.talking;
  async refresh(ask: () => Promise<unknown>, nowMs = Date.now()): Promise<void> {
    if (nowMs - this.askedAt < KINDS_LAST_MS) return;
    this.askedAt = nowMs;
    const said = await ask().catch(() => null);
    const kinds = said && typeof said === 'object' ? (said as { kinds?: unknown }).kinds : null;
    if (!Array.isArray(kinds)) return void (this.askedAt = -Infinity);
    this.kinds = [...ONLY_AUDIO, ...kinds.filter(isRecordingKind).filter((kind) => kind !== 'audio')];
    this.talking = (said as { talk?: unknown }).talk === true;
    this.listeners.forEach((listener) => listener());
  }
  /** Signed out: the next person asks again. */
  forget(): void {
    [this.kinds, this.askedAt, this.talking] = [ONLY_AUDIO, -Infinity, false];
  }
}

export type Dictated = { ok: true; text: string } | { ok: false; message: string };

export const DICTATION_TEXT = {
  hint: 'Obrix lo escribe y tú lo revisas.',
  writing: 'Escribiendo lo que dijiste…',
  asAudio: 'Enviar como audio',
  noWords: 'No se escuchó ninguna palabra.',
  tooLong: 'Se escriben notas de hasta 3 minutos.',
  noSignal: 'Sin señal no se puede escribir.',
  failed: 'No se pudo escribir lo que dijiste.',
  secret: 'En un chat secreto la voz no sale del cifrado.',
} as const;

/** Why this note cannot even be asked, or null. */
export const dictationRefusal = (note: { ms: number; bytes: number }): string | null => (note.ms > DICTATION_MAX_MS || note.bytes > DICTATION_MAX_BYTES ? DICTATION_TEXT.tooLong : null);

/** The server's answer as the screen uses it; `status` 0: nothing came back. */
export function dictatedOf(status: number, body: unknown): Dictated {
  const { text, message } = (body && typeof body === 'object' ? body : {}) as { text?: unknown; message?: unknown };
  if (status === 0) return { ok: false, message: DICTATION_TEXT.noSignal };
  if (status !== 200 || typeof text !== 'string') return { ok: false, message: typeof message === 'string' && message ? message : DICTATION_TEXT.failed };
  return text.trim() ? { ok: true, text: text.trim() } : { ok: false, message: DICTATION_TEXT.noWords };
}

/** After what was already written, never over it. */
export const withDictated = (written: string, said: string): string => (written.trim() ? `${written.trimEnd()} ${said}` : said);

export type DictationNote = { ms: number; bytes: number };
export type DictationState<N> = { phase: 'writing' | 'failed'; note: N; message?: string } | { phase: 'said'; text: string };

/**
 * The notes being written, one per chat. It lives apart from the bar: somebody who goes to another chat meanwhile finds
 * their words, or their audio, when they come back.
 */
export class DictationDesk<N extends DictationNote> {
  private readonly states = new Map<string, DictationState<N>>();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => (this.listeners.add(listener), () => void this.listeners.delete(listener));
  of = (chatId: string): DictationState<N> | null => this.states.get(chatId) ?? null;
  private set(chatId: string, state: DictationState<N> | null): void {
    if (state) this.states.set(chatId, state);
    else this.states.delete(chatId);
    this.listeners.forEach((listener) => listener());
  }

  async write(chatId: string, note: N, ask: (note: N) => Promise<Dictated>): Promise<void> {
    const writing: DictationState<N> = { phase: 'writing', note };
    this.set(chatId, writing);
    const refusal = dictationRefusal(note);
    const said: Dictated = refusal ? { ok: false, message: refusal } : await ask(note).catch(() => ({ ok: false as const, message: DICTATION_TEXT.failed }));
    // Discarded meanwhile, or another note took its place.
    if (this.of(chatId) !== writing) return;
    this.set(chatId, said.ok ? { phase: 'said', text: said.text } : { phase: 'failed', note, message: said.message });
  }
  /** The words, once: the field has them from now on. */
  takeWords(chatId: string): string | null {
    const state = this.of(chatId);
    if (state?.phase !== 'said') return null;
    this.set(chatId, null);
    return state.text;
  }
  /** Hands the words of this chat to its field, those that were waiting and the next ones. */
  deliver(chatId: string, give: (text: string) => void): () => void {
    const look = () => {
      const words = this.takeWords(chatId);
      if (words) give(words);
    };
    const stop = this.subscribe(look);
    look();
    return stop;
  }
  /** What the bar shows: a note being written, or one that could not be. */
  pending = (chatId: string): Extract<DictationState<N>, { note: N }> | null => {
    const state = this.of(chatId);
    return state && state.phase !== 'said' ? state : null;
  };
  /** «Enviar como audio». */
  takeNote(chatId: string): N | null {
    const state = this.of(chatId);
    if (!state || state.phase === 'said') return null;
    this.set(chatId, null);
    return state.note;
  }
  discard = (chatId: string): void => this.set(chatId, null);
  /** Signed out: the next person finds nothing. */
  forget(): void {
    this.states.clear();
    this.listeners.forEach((listener) => listener());
  }
}

/** The few React hooks these need, handed by the app or the web: shared does not depend on React. */
type Hooks = {
  useEffect: (effect: () => void | (() => void), deps: readonly unknown[]) => void;
  useRef: <T>(value: T) => { current: T };
  useSyncExternalStore: <T>(subscribe: (listener: () => void) => () => void, snapshot: () => T) => T;
};
/** The same two hooks in the app and the web: this chat's note on its way to words, and what a recording may become. */
export function dictationHooks<N extends DictationNote>(react: Hooks, dictations: DictationDesk<N>, kinds: RecordingKinds, askKinds: (jwt: string) => Promise<unknown>) {
  return {
    useDictation(chatId: string, onWords: (text: string) => void) {
      const give = react.useRef(onWords);
      give.current = onWords;
      react.useEffect(() => dictations.deliver(chatId, (words) => give.current(words)), [chatId]);
      return react.useSyncExternalStore(dictations.subscribe, () => dictations.pending(chatId));
    },
    useRecordingKinds(jwt: string | undefined): readonly RecordingKind[] {
      const offered = react.useSyncExternalStore(kinds.subscribe, kinds.now);
      react.useEffect(() => {
        if (jwt) void kinds.refresh(() => askKinds(jwt));
      }, [jwt]);
      return jwt ? offered : [];
    },
    /** Whether «Hablar con Lila» shows: asked with the kinds. */
    useTalks(jwt: string | undefined): boolean {
      const talks = react.useSyncExternalStore(kinds.subscribe, kinds.talks);
      react.useEffect(() => {
        if (jwt) void kinds.refresh(() => askKinds(jwt));
      }, [jwt]);
      return Boolean(jwt) && talks;
    },
  };
}

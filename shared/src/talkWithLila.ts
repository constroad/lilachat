import type { ShortcutRow } from './appActions.js';
import type { CommandOutcome, CommandResponse } from './botCommands.js';
import type { LedgerLine } from './ledgerTalk.js';

/**
 * «Hablar con Lila» (José 17/12, prototype approved): what is said goes to Lila as the `/lila` of today, only the
 * asker sees it, and her answer is read aloud. Then it listens again. Words come whole at the end of a phrase: the
 * phone has no speech engine of its own and no audio goes to anybody outside ConstRoad. PURE: the recorder, the
 * network and the speaker come from outside.
 */
/** A reading above this is voice, below it room noise. */
const VOICE_LEVEL = 0.22;
export const TALK_TIMES = {
  /** After this much quiet, what was said is a phrase. */
  phraseEndsAfterMs: 1_200,
  /** Shorter is a cough or a door. */
  shortestPhraseMs: 350,
  /** A phrase never runs longer: whisper hears it faster in pieces. */
  longestPhraseMs: 30_000,
  /** Nothing said: the recording starts again, empty, so it never grows in the pocket. */
  quietRestartMs: 15_000,
} as const;

export type PhraseClock = { voicedMs: number; quietMs: number; totalMs: number };
export const NEW_PHRASE: PhraseClock = { voicedMs: 0, quietMs: 0, totalMs: 0 };
export type PhraseVerdict = 'go-on' | 'phrase' | 'restart';

/** One reading of the recorder (0 silence, 1 loud: `voiceLevelOf`), `elapsedMs` after the last one. */
export function phraseStep(clock: PhraseClock, level: number, elapsedMs: number): { clock: PhraseClock; verdict: PhraseVerdict } {
  const voiced = level >= VOICE_LEVEL;
  const next = { voicedMs: clock.voicedMs + (voiced ? elapsedMs : 0), quietMs: voiced ? 0 : clock.quietMs + elapsedMs, totalMs: clock.totalMs + elapsedMs };
  const said = next.voicedMs >= TALK_TIMES.shortestPhraseMs;
  if (said && (next.quietMs >= TALK_TIMES.phraseEndsAfterMs || next.totalMs >= TALK_TIMES.longestPhraseMs)) return { clock: next, verdict: 'phrase' };
  if (!said && next.totalMs >= TALK_TIMES.quietRestartMs) return { clock: next, verdict: 'restart' };
  return { clock: next, verdict: 'go-on' };
}

const plain = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const YES = /^(si|sip|dale|ok|okay|claro|de acuerdo|hazlo|confirmo|correcto|perfecto|listo|adelante|envia(lo|los|la|las)?|publica(lo|los|la|las)?|mandalo|mandalos)( |$)/;
const NO = /(^| )(no|nada|cancela|espera|todavia no|aun no)( |$)/;
/** «Sí, envíalos» publishes; anything with a «no», or another question, does not. */
export const saidYes = (heard: string): boolean => {
  const words = plain(heard);
  return YES.test(words) && !NO.test(words);
};
export const saidNo = (heard: string): boolean => NO.test(plain(heard));

/** Lila's voice reads up to this; agentes takes no more. */
export const SPOKEN_MAX_CHARS = 600;
/** What is read aloud: no addresses, no marks, and it ends at the end of a sentence. */
export function speakable(text: string): string {
  const clean = text
    .replace(/https?:\/\/\S+/g, 'el enlace')
    .replace(/[*_`#>|~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= SPOKEN_MAX_CHARS) return clean;
  const cut = clean.slice(0, SPOKEN_MAX_CHARS);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return end > SPOKEN_MAX_CHARS / 3 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

type SpokenCard = { title?: unknown; fields?: unknown };
/** What Lila says aloud of an answer: its text, or a card read as title and fields, and the question of a proposal. */
export function answerSpeech(answer: { text?: unknown; card?: unknown; proposal?: { line?: unknown } }): string {
  const card = (answer.card && typeof answer.card === 'object' ? answer.card : {}) as SpokenCard;
  const fields = Array.isArray(card.fields) ? card.fields.flatMap((field: { label?: unknown; value?: unknown }) => (typeof field?.label === 'string' && typeof field.value === 'string' ? [`${field.label}: ${field.value}`] : [])) : [];
  const said = typeof answer.text === 'string' && answer.text.trim() ? answer.text : [typeof card.title === 'string' ? card.title : '', ...fields].filter(Boolean).join('. ');
  const question = typeof answer.proposal?.line === 'string' ? answer.proposal.line : '';
  return speakable(question && !said.includes(question) ? `${said.trim().replace(/[.:]?$/, '.')} ${question}` : said);
}

/** «Conversación de voz · 1 min 12 s», as the chat keeps it after closing. */
export function talkLengthLine(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return `Conversación de voz · ${minutes ? `${minutes} min ${seconds % 60} s` : `${seconds} s`}`;
}

export const TALK_TEXT = {
  listening: 'Escuchando…',
  thinking: 'Obrix está pensando…',
  onlyYou: 'Solo tú lo ves',
  noVoice: 'Obrix responde por escrito: su voz no está disponible ahora.',
  askPost: '¿Lo envío al canal?',
  posted: 'Enviado al canal.',
  notPosted: 'No lo envié al canal.',
  postFailed: 'No se pudo enviar al canal.',
  heardNothing: 'No se escuchó. Habla de nuevo.',
  failed: 'Obrix no pudo responder. Habla de nuevo.',
} as const;

export type TalkPhase = 'listening' | 'hearing' | 'thinking' | 'speaking' | 'closed';
/** One answer of Lila; `proposal`: she built something that only goes to the channel with a yes. */
export type LilaAnswer = { commandId: string; text: string; proposal?: boolean; /** «Cuenta»: the line Obrix says, for the server to build her voice from its facts. */ line?: LedgerLine };
export type TalkPorts<N> = {
  /** What was said, written (whisper by agentes). */
  hear: (note: N) => Promise<{ ok: true; text: string } | { ok: false; message: string }>;
  /** The same as writing `/lila <text>`: only the asker sees it. */
  ask: (text: string) => Promise<LilaAnswer | { error: string }>;
  /** Plays Lila's voice for that answer; false when there is none (Voice Studio off): it stays written. */
  speak: (answer: LilaAnswer) => Promise<boolean>;
  /** «Enviar al canal» of an answer. */
  share: (commandId: string) => Promise<boolean>;
};
export type TalkLine = { who: 'me' | 'lila' | 'note'; text: string };
export type TalkView = { phase: TalkPhase; lines: readonly TalkLine[]; proposal: LilaAnswer | null; voiceOff: boolean };

/**
 * One conversation: listen, hear, ask, speak, and listen again. Whoever draws it starts and stops the recorder by
 * `phase` and hands each phrase to `phrase`. A proposal goes to the channel only with a spoken yes or a tap.
 */
export class LilaTalk<N> {
  private view: TalkView = { phase: 'listening', lines: [], proposal: null, voiceOff: false };
  private readonly listeners = new Set<() => void>();
  readonly startedAt: number;

  constructor(private readonly ports: TalkPorts<N>, now = Date.now()) {
    this.startedAt = now;
  }
  subscribe = (listener: () => void): (() => void) => (this.listeners.add(listener), () => void this.listeners.delete(listener));
  now = (): TalkView => this.view;
  private set(change: Partial<TalkView>): void {
    if (this.view.phase === 'closed') return;
    this.view = { ...this.view, ...change };
    this.listeners.forEach((listener) => listener());
  }
  private say(line: TalkLine): void {
    this.set({ lines: [...this.view.lines, line] });
  }

  /** A whole phrase, recorded. */
  async phrase(note: N): Promise<void> {
    if (this.view.phase !== 'listening') return;
    this.set({ phase: 'hearing' });
    const heard = await this.ports.hear(note);
    if (!heard.ok) {
      this.say({ who: 'note', text: heard.message });
      return this.set({ phase: 'listening' });
    }
    this.say({ who: 'me', text: heard.text });
    const pending = this.view.proposal;
    if (pending) return this.decide(pending, heard.text);
    await this.ask(heard.text);
  }

  private async decide(proposal: LilaAnswer, heard: string): Promise<void> {
    if (saidYes(heard)) return this.post();
    this.set({ proposal: null });
    if (saidNo(heard)) {
      this.say({ who: 'note', text: TALK_TEXT.notPosted });
      return this.set({ phase: 'listening' });
    }
    // Another question: the proposal stays unsent and still offered on screen by its card.
    void proposal;
    await this.ask(heard);
  }

  private async ask(text: string): Promise<void> {
    this.set({ phase: 'thinking' });
    const answer = await this.ports.ask(text).catch(() => ({ error: TALK_TEXT.failed }));
    if ('error' in answer) {
      this.say({ who: 'note', text: answer.error || TALK_TEXT.failed });
      return this.set({ phase: 'listening' });
    }
    this.say({ who: 'lila', text: answer.text });
    this.set({ phase: 'speaking', proposal: answer.proposal ? answer : null });
    const spoke = this.view.voiceOff ? false : await this.ports.speak(answer).catch(() => false);
    if (!spoke && !this.view.voiceOff) this.set({ voiceOff: true });
    if (answer.proposal && !spoke) this.say({ who: 'note', text: TALK_TEXT.askPost });
    this.set({ phase: 'listening' });
  }

  /** A line that comes by itself (the voucher was read): spoken in her turn, only while nothing else is going on. */
  async announce(answer: LilaAnswer): Promise<void> {
    if (this.view.phase !== 'listening') return;
    this.set({ phase: 'speaking' });
    const spoke = this.view.voiceOff ? false : await this.ports.speak(answer).catch(() => false);
    if (!spoke && !this.view.voiceOff) this.set({ voiceOff: true });
    this.set({ phase: 'listening' });
  }

  /** The yes, spoken or tapped. */
  async post(): Promise<void> {
    const proposal = this.view.proposal;
    if (!proposal) return;
    this.set({ proposal: null, phase: 'thinking' });
    const posted = await this.ports.share(proposal.commandId).catch(() => false);
    this.say({ who: 'note', text: posted ? TALK_TEXT.posted : TALK_TEXT.postFailed });
    this.set({ phase: 'listening' });
  }

  /** Lila's voice off by hand, or back. */
  mute(off: boolean): void {
    this.set({ voiceOff: off });
  }

  close(now = Date.now()): string {
    const line = talkLengthLine(now - this.startedAt);
    this.set({ phase: 'closed' });
    this.view = { ...this.view, phase: 'closed' };
    this.listeners.forEach((listener) => listener());
    return line;
  }
}

/**
 * The assistant's command: what is said goes as if written after it. In Obrix it is `/obrix` (José 18/12); `/lila`
 * stays as its silent alias, and the server sends `obrix` as `lila` to an app that only declares the old name.
 */
export const LILA_TALK_COMMAND = 'obrix';
export const ASSISTANT_ALIAS = 'lila';
export const isAssistantCommand = (command: string | undefined | null): boolean => command === LILA_TALK_COMMAND || command === ASSISTANT_ALIAS;
/** The name of the way in: the pill of the own chat and the ⚡ row of the others. */
export const TALK_ROW_NAME = 'Hablar con Obrix';
export type TalkRow = ShortcutRow & { talk: true };
export const isTalkRow = (row: ShortcutRow): row is TalkRow => (row as Partial<TalkRow>).talk === true;

/** The ⚡ with Lila (José 17/12): one entry of hers, first, and it opens the conversation. Writing `/lila` stays as it is. */
export function withTalkRow(rows: readonly ShortcutRow[]): ShortcutRow[] {
  const mine = rows.filter((row) => row.kind === 'command' && isAssistantCommand(row.key));
  const lila = mine.find((row) => row.key === LILA_TALK_COMMAND) ?? mine[0];
  if (!lila) return [...rows];
  const talk: TalkRow = { kind: 'command', appId: lila.appId, appName: lila.appName, ...(lila.avatarUrl ? { avatarUrl: lila.avatarUrl } : {}), key: LILA_TALK_COMMAND, name: TALK_ROW_NAME, description: 'Le hablas y te responde con su voz. Solo tú lo ves.', talk: true };
  return [talk, ...rows.filter((row) => !mine.includes(row))];
}

/** The ⚡ of the own assistant chat (the pill «Hablar con Obrix» is its way in): her rows are not listed, the other commands are. */
export const withoutAssistantRows = (rows: readonly ShortcutRow[]): ShortcutRow[] => rows.filter((row) => !(row.kind === 'command' && isAssistantCommand(row.key)));

/**
 * The pill «Hablar con Obrix» (José 18/12): in the person's own chat with the assistant, where the talk is available
 * (the space has it on, not a secret chat, the chat has its commands), while the field is empty and nothing else holds
 * the bar (a recording, a dictation or the talk itself).
 */
export const talkButtonShows = (now: { ownChat: boolean; talks: boolean; hasCommands: boolean; empty: boolean; busy: boolean }): boolean =>
  now.ownChat && now.talks && now.hasCommands && now.empty && !now.busy;

/** What came back for one phrase (in the own chat with Lila it is `posted`, with her words): her answer, or what to say instead. `pending` waits for the late answer on the socket. */
export function lilaAnswerOf(commandId: string, response: CommandResponse | undefined): LilaAnswer | { error: string } {
  if (!response) return { error: TALK_TEXT.failed };
  const text = answerSpeechText(response);
  return text ? { commandId, text, ...(response.proposal ? { proposal: true } : {}) } : { error: TALK_TEXT.failed };
}
export const lilaOutcomeOf = (outcome: CommandOutcome): LilaAnswer | { error: string } | 'pending' | 'posted' =>
  outcome.outcome === 'pending' ? 'pending' : outcome.outcome === 'posted' ? (outcome.response ? lilaAnswerOf(outcome.commandId, outcome.response) : 'posted') : outcome.outcome === 'failed' ? { error: outcome.message || TALK_TEXT.failed } : lilaAnswerOf(outcome.commandId, outcome.response);
/** What is written in the conversation of what she answered. */
const answerSpeechText = (response: CommandResponse): string => (response.text?.trim() || response.card?.title || '').trim();

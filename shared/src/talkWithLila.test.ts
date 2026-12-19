import { describe, expect, it, vi } from 'vitest';
import { answerSpeech, lilaOutcomeOf, LilaTalk, talkButtonShows, withoutAssistantRows, withTalkRow, NEW_PHRASE, phraseStep, saidNo, saidYes, speakable, talkLengthLine, TALK_TEXT, TALK_TIMES, type PhraseClock, type TalkPorts } from './talkWithLila.js';

const run = (readings: readonly number[], step = 100) => {
  let clock: PhraseClock = NEW_PHRASE;
  for (const [index, db] of readings.entries()) {
    const next = phraseStep(clock, db, step);
    clock = next.clock;
    if (next.verdict !== 'go-on') return { at: (index + 1) * step, verdict: next.verdict };
  }
  return { at: readings.length * step, verdict: 'go-on' };
};
const loud = (ms: number) => Array.from({ length: ms / 100 }, () => 0.8);
const quiet = (ms: number) => Array.from({ length: ms / 100 }, () => 0.05);

describe('a phrase ends when one stops talking', () => {
  it('a second and a bit of quiet after the voice', () => {
    expect(run([...quiet(500), ...loud(2000), ...quiet(3000)])).toEqual({ at: 500 + 2000 + TALK_TIMES.phraseEndsAfterMs, verdict: 'phrase' });
  });
  it('a short pause in the middle is not the end', () => {
    expect(run([...loud(1000), ...quiet(800), ...loud(1000), ...quiet(100)]).verdict).toBe('go-on');
  });
  it('a cough is no phrase; long silence starts the recording again; a long speech is cut in pieces', () => {
    expect(run([...loud(200), ...quiet(2000)]).verdict).toBe('go-on');
    expect(run(quiet(TALK_TIMES.quietRestartMs))).toEqual({ at: TALK_TIMES.quietRestartMs, verdict: 'restart' });
    expect(run(loud(TALK_TIMES.longestPhraseMs))).toEqual({ at: TALK_TIMES.longestPhraseMs, verdict: 'phrase' });
  });
});

describe('what is said and read', () => {
  it('a yes publishes; a yes with a no, a no or another question does not', () => {
    expect(['Sí, envíalos', 'si', 'Dale', 'Envíalos al canal', 'ok perfecto'].map(saidYes)).toEqual([true, true, true, true, true]);
    expect(['Sí, pero todavía no', 'No', '¿Y cuántos son?', 'Silvia dijo que sí'].map(saidYes)).toEqual([false, false, false, false]);
    expect([saidNo('no, espera'), saidNo('nosotros también')]).toEqual([true, false]);
  });
  it('Lila reads no addresses nor marks, and stops at a sentence', () => {
    expect(speakable('**Listo**: https://x.pe/a ver')).toBe('Listo: el enlace ver');
    const long = `${'Primera frase larga. '.repeat(40)}`;
    expect(speakable(long).length).toBeLessThanOrEqual(600);
    expect(speakable(long).endsWith('.')).toBe(true);
  });
  it('a card is read by its title and fields, and a proposal adds its question once', () => {
    expect(answerSpeech({ card: { title: 'Pedido 1234', fields: [{ label: 'Cliente', value: 'Ana' }, { label: 'Cubos', value: 30 }] } })).toBe('Pedido 1234. Cliente: Ana');
    expect(answerSpeech({ text: 'Armé los enlaces', proposal: { line: '¿Lo envío al canal?' } })).toBe('Armé los enlaces. ¿Lo envío al canal?');
    expect(answerSpeech({ text: 'Listo. ¿Lo envío al canal?', proposal: { line: '¿Lo envío al canal?' } })).toBe('Listo. ¿Lo envío al canal?');
  });

  it('the line that stays in the chat', () => {
    expect([talkLengthLine(400), talkLengthLine(14_200), talkLengthLine(72_000)]).toEqual(['Conversación de voz · 1 s', 'Conversación de voz · 14 s', 'Conversación de voz · 1 min 12 s']);
  });
});

type Note = string;
function ports(over: Partial<TalkPorts<Note>> = {}) {
  const asked: string[] = [];
  const shared: string[] = [];
  const base: TalkPorts<Note> = {
    hear: async (note) => ({ ok: true, text: note }),
    ask: async (text) => (asked.push(text), text.includes('enlaces') ? { commandId: 'c1', text: 'Listo, armé los enlaces del pedido. ¿Lo envío al canal?', proposal: true } : { commandId: 'c2', text: 'Hoy salieron 84 m³.' }),
    speak: async () => true,
    share: async (id) => (shared.push(id), true),
  };
  return { ports: { ...base, ...over }, asked, shared };
}

describe('a conversation with Lila', () => {
  it('asks, reads the answer and listens again', async () => {
    const wire = ports();
    const talk = new LilaTalk(wire.ports, 0);
    await talk.phrase('¿Cuántos cubos salieron?');
    expect(talk.now()).toMatchObject({ phase: 'listening', lines: [{ who: 'me', text: '¿Cuántos cubos salieron?' }, { who: 'lila', text: 'Hoy salieron 84 m³.' }] });
    expect(talk.close(14_000)).toBe('Conversación de voz · 14 s');
    await talk.phrase('otra');
    expect(wire.asked).toHaveLength(1);
  });

  it('what she built goes to the channel only after a yes (José 17/12: places are heard wrong)', async () => {
    const wire = ports();
    const talk = new LilaTalk(wire.ports);
    await talk.phrase('Crea los enlaces del pedido de mañana');
    expect([talk.now().proposal?.commandId, wire.shared]).toEqual(['c1', []]);
    await talk.phrase('Sí, envíalos');
    expect([wire.shared, wire.asked.length, talk.now().lines.at(-1)?.text]).toEqual([['c1'], 1, TALK_TEXT.posted]);
  });

  it('a no or another question leaves it unsent', async () => {
    const wire = ports();
    const talk = new LilaTalk(wire.ports);
    await talk.phrase('crea los enlaces');
    await talk.phrase('no, espera');
    await talk.phrase('crea los enlaces');
    await talk.phrase('¿Cuántos son?');
    expect([wire.shared, wire.asked]).toEqual([[], ['crea los enlaces', 'crea los enlaces', '¿Cuántos son?']]);
  });

  it('without her voice she answers written, asks the yes in writing, and keeps listening', async () => {
    const speak = vi.fn(async () => false);
    const wire = ports({ speak });
    const talk = new LilaTalk(wire.ports);
    await talk.phrase('crea los enlaces');
    await talk.phrase('¿y cuántos?');
    expect([talk.now().phase, talk.now().voiceOff, speak.mock.calls.length, talk.now().lines.map((line) => line.who)]).toEqual(['listening', true, 1, ['me', 'lila', 'note', 'me', 'lila']]);
  });

  it('a phrase not heard, or Lila failing, is said and it listens again', async () => {
    const wire = ports({ hear: async () => ({ ok: false, message: TALK_TEXT.heardNothing }), ask: async () => ({ error: '' }) });
    const talk = new LilaTalk(wire.ports);
    await talk.phrase('x');
    expect(talk.now()).toMatchObject({ phase: 'listening', lines: [{ who: 'note', text: TALK_TEXT.heardNothing }] });
    const failing = new LilaTalk(ports({ ask: async () => ({ error: '' }) }).ports);
    await failing.phrase('hola');
    expect(failing.now().lines.at(-1)).toEqual({ who: 'note', text: TALK_TEXT.failed });
  });
});

describe('something said without a phrase', () => {
  it('a line that comes by itself (a voucher read) is spoken in her turn, and it listens again', async () => {
    const speak = vi.fn(async () => true);
    const talk = new LilaTalk(ports({ speak }).ports);
    await talk.announce({ commandId: '', text: 'Leí S/ 180.00.' });
    expect(speak).toHaveBeenCalledWith({ commandId: '', text: 'Leí S/ 180.00.' });
    expect(talk.now()).toMatchObject({ phase: 'listening', lines: [] });
  });
  it('not while one is speaking or hearing a phrase: it waits for nothing and changes nothing', async () => {
    const speak = vi.fn(async () => true);
    let release = () => undefined;
    const talk = new LilaTalk(ports({ hear: () => new Promise((resolve) => (release = () => resolve({ ok: true, text: 'hola' }))), speak }).ports);
    const hearing = talk.phrase('nota');
    await talk.announce({ commandId: '', text: 'x' });
    expect(speak).not.toHaveBeenCalled();
    release();
    await hearing;
  });
  it('without her voice it stays written and the voice stays off', async () => {
    const talk = new LilaTalk(ports({ speak: async () => false }).ports);
    await talk.announce({ commandId: '', text: 'x' });
    expect(talk.now().voiceOff).toBe(true);
  });
});

describe('Lila in the ⚡ and her answers', () => {
  const row = (key: string, kind: 'command' | 'shortcut' = 'command') => ({ kind, appId: 'a1', appName: 'Lila', key, name: `/${key}` });
  it('one entry of hers, first, that opens the conversation; without Lila nothing changes', () => {
    const rows = withTalkRow([row('cubicar', 'shortcut'), row('lila'), row('clima')]);
    expect(rows.map((one) => [one.key, one.name, 'talk' in one])).toEqual([['obrix', 'Hablar con Obrix', true], ['cubicar', '/cubicar', false], ['clima', '/clima', false]]);
    // José 18/12: `/obrix` and its alias `/lila` make one entry, the new name.
    const both = withTalkRow([row('obrix'), row('lila'), row('clima')]);
    expect(both.map((one) => [one.key, one.name])).toEqual([['obrix', 'Hablar con Obrix'], ['clima', '/clima']]);
    expect(withTalkRow([row('clima')])).toEqual([row('clima')]);
  });
  it('the own chat lists no assistant row (the pill is its way in); the other commands stay', () => {
    expect(withoutAssistantRows([row('obrix'), row('lila'), row('clima'), row('cubicar', 'shortcut')]).map((one) => one.key)).toEqual(['clima', 'cubicar']);
    expect(withoutAssistantRows([row('clima')])).toEqual([row('clima')]);
  });
  it('the pill «Hablar con Obrix» shows only in the own chat, with the talk on, the field empty and the bar free', () => {
    const base = { ownChat: true, talks: true, hasCommands: true, empty: true, busy: false };
    expect(talkButtonShows(base)).toBe(true);
    for (const off of ['ownChat', 'talks', 'hasCommands', 'empty'] as const) expect(talkButtonShows({ ...base, [off]: false })).toBe(false);
    expect(talkButtonShows({ ...base, busy: true })).toBe(false);
  });
  it('an answer, a proposal, a late one and a failure', () => {
    const base = { commandId: 'c1', appId: 'a1', appName: 'Lila' };
    expect(lilaOutcomeOf({ ...base, outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Hola' } })).toEqual({ commandId: 'c1', text: 'Hola' });
    expect(lilaOutcomeOf({ ...base, outcome: 'ephemeral', response: { responseType: 'ephemeral', card: { title: 'Enlaces', fields: [] }, proposal: { line: '¿Los envío?' } } })).toEqual({ commandId: 'c1', text: 'Enlaces', proposal: true });
    expect([lilaOutcomeOf({ ...base, outcome: 'pending' }), lilaOutcomeOf({ ...base, outcome: 'failed', message: 'No.' })]).toEqual(['pending', { error: 'No.' }]);
  });
});

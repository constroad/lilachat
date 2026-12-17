import { describe, expect, it } from 'vitest';
import { DICTATION_MAX_MS, DICTATION_TEXT, DictationDesk, dictatedOf, dictationRefusal, recordingChoices, RecordingKinds, withDictated } from './dictation.js';

describe('what is said, written in the field (José 17/12)', () => {
  it('only words are a yes: nothing said, a failure or no signal say so', () => {
    expect(dictatedOf(200, { text: ' Ya terminamos la base. ' })).toEqual({ ok: true, text: 'Ya terminamos la base.' });
    expect(dictatedOf(200, { text: '  ' })).toEqual({ ok: false, message: DICTATION_TEXT.noWords });
    expect(dictatedOf(503, { message: 'Ahora no.' })).toEqual({ ok: false, message: 'Ahora no.' });
    expect(dictatedOf(502, '<html>')).toEqual({ ok: false, message: DICTATION_TEXT.failed });
    expect(dictatedOf(0, null)).toEqual({ ok: false, message: DICTATION_TEXT.noSignal });
  });

  it('a note too long is not asked', () => {
    expect([dictationRefusal({ ms: DICTATION_MAX_MS, bytes: 10 }), dictationRefusal({ ms: DICTATION_MAX_MS + 1, bytes: 10 })]).toEqual([null, DICTATION_TEXT.tooLong]);
  });

  it('goes after what was written, never over it', () => {
    expect([withDictated('', 'Hola'), withDictated('Equipo: ', 'ya salimos')]).toEqual(['Hola', 'Equipo: ya salimos']);
  });
});

describe('the notes being written', () => {
  const note = { ms: 4000, bytes: 10, uri: 'a' };
  const later = () => {
    let answer = (_said: Parameters<typeof dictatedOf>[1]) => undefined as void;
    const ask = () => new Promise<ReturnType<typeof dictatedOf>>((resolve) => (answer = (body) => resolve(dictatedOf(body ? 200 : 503, body))));
    return { ask, answer: (body: unknown) => answer(body) };
  };

  it('the words wait for their chat and are taken once', async () => {
    const desk = new DictationDesk<typeof note>();
    const wire = later();
    const writing = desk.write('planta', note, wire.ask);
    expect([desk.of('planta')?.phase, desk.of('general')]).toEqual(['writing', null]);
    wire.answer({ text: 'Hola' });
    await writing;
    expect([desk.takeNote('planta'), desk.pending('planta')]).toEqual([null, null]);
    const given: string[] = [];
    desk.deliver('planta', (words) => given.push(words))();
    desk.deliver('planta', (words) => given.push(words));
    expect([given, desk.of('planta')]).toEqual([['Hola'], null]);
  });

  it('what could not be written keeps its audio, and so does a note too long, which is not asked', async () => {
    const desk = new DictationDesk<typeof note>();
    const wire = later();
    const writing = desk.write('planta', note, wire.ask);
    wire.answer(null);
    await writing;
    expect(desk.of('planta')).toEqual({ phase: 'failed', note, message: DICTATION_TEXT.failed });
    expect([desk.takeNote('planta'), desk.of('planta')]).toEqual([note, null]);
    await desk.write('planta', { ...note, ms: DICTATION_MAX_MS + 1 }, () => Promise.reject(new Error('asked')));
    expect(desk.of('planta')).toMatchObject({ phase: 'failed', message: DICTATION_TEXT.tooLong });
  });

  it('discarded while it was being written, a late answer brings nothing', async () => {
    const desk = new DictationDesk<typeof note>();
    const wire = later();
    const writing = desk.write('planta', note, wire.ask);
    desk.discard('planta');
    wire.answer({ text: 'tarde' });
    await writing;
    expect(desk.of('planta')).toBeNull();
  });
});

describe('what a recording may become', () => {
  it('only audio until the server offers more; what this version does not know is left out, and it is not asked all the time', async () => {
    const kinds = new RecordingKinds();
    expect(recordingChoices(kinds.now())).toEqual([]);
    await kinds.refresh(() => Promise.reject(new Error('offline')), 0);
    await kinds.refresh(async () => ({ kinds: ['audio', 'text', 'telepathy'] }), 1);
    expect(kinds.talks()).toBe(false);
    expect(recordingChoices(kinds.now())).toEqual([{ value: 'audio', label: 'Audio' }, { value: 'text', label: 'Texto' }]);
    await kinds.refresh(async () => ({ kinds: ['audio'] }), 2);
    expect(kinds.now()).toEqual(['audio', 'text']);
    await kinds.refresh(async () => ({ kinds: ['audio', 'text'], talk: true }), 11 * 60_000);
    expect([kinds.now(), kinds.talks()]).toEqual([['audio', 'text'], true]);
  });
});

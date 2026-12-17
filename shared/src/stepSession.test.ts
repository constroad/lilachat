import { describe, expect, it, vi } from 'vitest';
import type { AppForm, FormSchemaProperty, FormValues } from './appForms.js';
import { StepSession } from './stepSession.js';
import { voucherReadingOf } from './photoReadings.js';

const ID = (n: number) => String(n).padStart(24, '0');
const photos = { type: 'array', 'x-input': 'photo', minItems: 1, maxItems: 2 } as FormSchemaProperty;
const tank: AppForm = { id: 'registrar_medida_tanque', title: 'x', schema: { type: 'object', properties: { tanqueId: { type: 'string', oneOf: [{ const: ID(1), title: 'Tanque 1' }] }, evento: { type: 'string', enum: ['medida'] }, nivelCm: { type: 'number', minimum: 0, maximum: 200 }, fotos: photos, nota: { type: 'string' } }, required: ['tanqueId', 'evento', 'nivelCm', 'fotos', 'nota'] } };
const payment: AppForm = { id: 'registrar_pago', title: 'x', schema: { type: 'object', properties: { voucherUrl: { type: 'string', 'x-input': 'photo', 'x-gallery': true }, monto: { type: 'number', exclusiveMinimum: 0 }, fecha: { type: 'string', format: 'date' }, metodo: { type: 'string', maxLength: 60 }, referencia: { type: 'string', maxLength: 60 }, servicioId: { type: 'string', oneOf: [{ const: ID(1), title: 'Obra' }] } }, required: ['voucherUrl', 'monto', 'fecha', 'servicioId'] } };
const owners = [{ const: ID(1), title: 'A' }, { const: ID(2), title: 'B' }];
const material = (owner?: string, materials: string[] = []): AppForm => ({ id: 'registrar_recepcion_material', title: 'x', schema: { type: 'object', properties: { duenoId: { type: 'string', oneOf: owners, 'x-refresh': true, ...(owner ? { default: owner } : {}) }, ...(materials.length ? { materialId: { type: 'string', oneOf: materials.map((title, index) => ({ const: ID(index + 10), title })) } } : {}), m3: { type: 'number' } }, required: ['duenoId', 'm3'] } });

const shot = (uri = 'file://a.jpg') => ({ uri, mime: 'image/jpeg' });
const uploaded = (fileId = 'f1') => async () => ({ ok: true as const, fileId });
const step = (session: StepSession) => session.current()?.key ?? 'review';
const answer = (session: StepSession, values: FormValues) => session.answer(session.current()!, values);
/** A promise opened by hand, to look at what happens meanwhile. */
function gate<T>() {
  let open!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (open = resolve));
  return { promise, open };
}

describe('the photo of the tape', () => {
  const atPhoto = () => {
    const session = new StepSession(tank);
    answer(session, { tanqueId: ID(1) });
    answer(session, { evento: 'medida' });
    return session;
  };
  it('is read and proposes the centimeters; the person confirms them', async () => {
    const session = atPhoto();
    await session.addShot('fotos', shot(), uploaded(), async () => ({ kind: 'tape', levelCm: 112 }));
    expect(session.state).toMatchObject({ reading: 'read', values: { fotos: ['f1'], nivelCm: '112' } });
    expect(step(session)).toBe('fotos');
    session.confirm(session.current()!);
    expect(step(session)).toBe('nota');
  });
  it('not read: the number is typed, none is made up', async () => {
    const session = atPhoto();
    await session.addShot('fotos', shot(), uploaded(), async () => null);
    expect(session.state.reading).toBeNull();
    expect(session.state.values.nivelCm).toBeUndefined();
    session.confirm(session.current()!);
    expect(session.state.errors).toEqual({ nivelCm: 'Escribe un número.' });
  });
  it('whoever is in a hurry writes it, and the late reading does not touch it', async () => {
    const session = atPhoto();
    const reading = gate<{ kind: 'tape'; levelCm: number }>();
    const adding = session.addShot('fotos', shot(), uploaded(), () => reading.promise);
    await vi.waitFor(() => expect(session.state.values.fotos).toEqual(['f1']));
    expect(session.state.reading).toBe('waiting');
    session.type({ nivelCm: '90' });
    expect(session.state.reading).toBeNull();
    reading.open({ kind: 'tape', levelCm: 112 });
    await adding;
    expect(session.state.values.nivelCm).toBe('90');
  });
  it('a second photo is evidence: it does not change the number', async () => {
    const session = atPhoto();
    await session.addShot('fotos', shot(), uploaded(), async () => ({ kind: 'tape', levelCm: 112 }));
    session.type({ nivelCm: '113' });
    const read = vi.fn(async () => ({ kind: 'tape' as const, levelCm: 5 }));
    await session.addShot('fotos', shot('file://b.jpg'), uploaded('f2'), read);
    expect(read).not.toHaveBeenCalled();
    expect(session.state.values).toMatchObject({ fotos: ['f1', 'f2'], nivelCm: '113' });
  });
  it('without the photo its number goes too', async () => {
    const session = atPhoto();
    await session.addShot('fotos', shot(), uploaded(), async () => ({ kind: 'tape', levelCm: 112 }));
    session.removeShot('fotos', session.state.shots.fotos![0]!.key);
    expect(session.state.values.fotos).toBeUndefined();
    expect(session.state.values.nivelCm).toBeUndefined();
    expect(step(session)).toBe('fotos');
  });
  it('an upload that fails says why and leaves no photo', async () => {
    const session = atPhoto();
    await session.addShot('fotos', shot(), async () => ({ ok: false, message: 'Sin conexión.' }), async () => null);
    expect(session.state).toMatchObject({ shots: { fotos: [] }, errors: { fotos: 'Sin conexión.' }, reading: null });
  });
  it('a photo removed while it went up does not come back', async () => {
    const session = atPhoto();
    const upload = gate<{ ok: true; fileId: string }>();
    const adding = session.addShot('fotos', shot(), () => upload.promise, async () => null);
    session.removeShot('fotos', session.state.shots.fotos![0]!.key);
    upload.open({ ok: true, fileId: 'f1' });
    await adding;
    expect(session.state.values.fotos).toBeUndefined();
  });
});

describe('the voucher', () => {
  it('fills the card, marks what was not read and moves on', async () => {
    const session = new StepSession(payment, () => new Date(2026, 11, 16, 8));
    await session.addShot('voucherUrl', shot(), uploaded(), async () => ({ kind: 'voucher', voucher: { amount: 4500, date: '2026-12-15' } }));
    expect(step(session)).toBe('monto');
    expect(session.state).toMatchObject({ reading: 'read', missed: ['metodo', 'referencia'], values: { voucherUrl: 'f1', monto: '4500', fecha: '2026-12-15' } });
    session.type({ metodo: 'Yape' });
    expect(session.state.missed).toEqual(['referencia']);
  });
  it.each([
    ['whole', { amount: 4500, currency: 'PEN', date: '2026-12-15', method: 'Yape', operation: '0738346', reason: null }, { monto: '4500', fecha: '2026-12-15', metodo: 'Yape', referencia: '0738346' }, []],
    ['partial', { amount: 1, currency: 'PEN', date: '2026-12-16', method: null, operation: null, reason: null }, { monto: '1', fecha: '2026-12-16' }, ['metodo', 'referencia']],
    ['dollars', { amount: 1200, currency: 'USD', date: '2026-12-16', method: 'Plin', operation: null, reason: null }, { monto: '', fecha: '2026-12-16', metodo: 'Plin' }, ['monto', 'referencia']],
  ])('as agentes answers it, %s: each field on its own', async (_case, answer, values, missed) => {
    const session = new StepSession(payment, () => new Date(2026, 11, 16, 8));
    await session.addShot('voucherUrl', shot(), uploaded(), async () => ({ kind: 'voucher', voucher: voucherReadingOf(answer)! }));
    expect(session.state).toMatchObject({ reading: 'read', values, missed, dollars: answer.currency === 'USD' });
  });
  it('not read: the card opens to be written, with today', async () => {
    const session = new StepSession(payment, () => new Date(2026, 11, 16, 8));
    await session.addShot('voucherUrl', shot(), uploaded(), async () => null);
    expect(step(session)).toBe('monto');
    expect(session.state).toMatchObject({ reading: null, missed: [], values: { fecha: '2026-12-16' } });
  });
  it('an amount with commas is the number the app reads', async () => {
    const session = new StepSession(payment);
    await session.addShot('voucherUrl', shot(), uploaded(), async () => null);
    session.type({ monto: '4,500.00' });
    session.confirm(session.current()!);
    expect(session.state.values.monto).toBe('4500.00');
    expect(step(session)).toBe('servicioId');
  });
  it('whoever does not wait for the reading writes the data, and it does not come over them', async () => {
    const session = new StepSession(payment);
    const reading = gate<{ kind: 'voucher'; voucher: { amount: number } }>();
    const adding = session.addShot('voucherUrl', shot(), uploaded(), () => reading.promise);
    await vi.waitFor(() => expect(session.state.values.voucherUrl).toBe('f1'));
    session.skipReading();
    expect(step(session)).toBe('monto');
    session.type({ monto: '20' });
    reading.open({ kind: 'voucher', voucher: { amount: 4500 } });
    await adding;
    expect(session.state).toMatchObject({ reading: null, values: { monto: '20' } });
  });
  it('a PDF over 10 MB is refused on the spot: nothing goes up and what was there stays (Portal, 16/12)', async () => {
    const session = new StepSession(payment);
    const upload = vi.fn(uploaded('f9'));
    const heavy = { uri: 'file://c.pdf', mime: 'application/pdf', name: 'c.pdf', size: 10 * 1024 * 1024 + 1 };
    await session.addShot('voucherUrl', heavy, upload, async () => null);
    expect(upload).not.toHaveBeenCalled();
    expect(session.state).toMatchObject({ reading: null, errors: { voucherUrl: 'El PDF pesa más de 10 MB. Elige uno más liviano.' } });
    expect(session.state.shots.voucherUrl ?? []).toEqual([]);
    await session.addShot('voucherUrl', { ...heavy, size: 10 * 1024 * 1024 }, upload, async () => null);
    expect(session.state.values.voucherUrl).toBe('f9');
    expect(session.state.errors).toEqual({});
    await session.addShot('voucherUrl', heavy, upload, async () => null);
    expect(session.state.values.voucherUrl).toBe('f9');
  });
  it('another voucher takes the place of the first one', async () => {
    const session = new StepSession(payment);
    await session.addShot('voucherUrl', shot(), uploaded(), async () => null);
    await session.addShot('voucherUrl', { uri: 'file://b.pdf', mime: 'application/pdf', name: 'b.pdf' }, uploaded('f2'), async () => null);
    expect(session.state.values.voucherUrl).toBe('f2');
    expect(session.files()).toEqual({ f2: { name: 'b.pdf', mime: 'application/pdf' } });
  });
});

describe('the lists of the owner', () => {
  it('load when the owner is picked, and the form that comes back keeps what was written', async () => {
    const session = new StepSession(material());
    session.type({ m3: '18' });
    answer(session, { duenoId: ID(1) });
    const refresh = vi.fn(async () => {
      await Promise.resolve();
      session.setForm(material(ID(1), ['Arena']));
    });
    const going = session.refreshIfStale(refresh);
    expect(session.state.lists).toBe('loading');
    await going;
    expect(refresh).toHaveBeenCalledWith({ duenoId: ID(1), m3: 18 });
    expect(session.state.lists).toBe('ready');
    expect(session.current()).toMatchObject({ key: 'materialId' });
    expect(session.state.values.m3).toBe('18');
  });
  it('that do not arrive can be asked again', async () => {
    const session = new StepSession(material());
    answer(session, { duenoId: ID(1) });
    await session.refreshIfStale(async () => undefined);
    expect(session.state.lists).toBe('failed');
    await session.refreshIfStale(async () => session.setForm(material(ID(1), ['Arena'])));
    expect(session.state.lists).toBe('ready');
  });
  it('of the first owner never show for the second', async () => {
    const session = new StepSession(material(ID(1), ['Arena']));
    answer(session, { duenoId: ID(2) });
    expect(session.state.lists).toBe('loading');
  });
  it('nothing to load when nothing depends on the answer', async () => {
    const session = new StepSession(tank);
    const refresh = vi.fn(async () => undefined);
    answer(session, { tanqueId: ID(1) });
    await session.refreshIfStale(refresh);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('sending', () => {
  const full = () => new StepSession(tank, undefined, { tanqueId: ID(1), evento: 'medida', nivelCm: '112', fotos: ['f1'], nota: 'ok' });
  it('the values as the schema reads them, once', async () => {
    const session = full();
    const sent = gate<{ done: true; answer: null }>();
    const submit = vi.fn(() => sent.promise);
    const first = session.send({ submit });
    void session.send({ submit });
    expect(session.state.sending).toBe(true);
    sent.open({ done: true, answer: null });
    await first;
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ nivelCm: '112', fotos: ['f1'] }));
    expect(session.state.sending).toBe(false);
  });
  it('a refusal opens its question; one of the whole form is said by the button', async () => {
    const session = full();
    await session.send({ submit: async () => ({ done: false, errors: { nivelCm: 'Pasa del alto.' } }) });
    expect(session.state.errors).toEqual({ nivelCm: 'Pasa del alto.' });
    expect(step(session)).toBe('fotos');
    await session.send({ submit: async () => ({ done: false, errors: {}, message: 'Sin conexión.' }) });
    expect(session.state.message).toBe('Sin conexión.');
  });
  it('a call that breaks does not leave the button dead', async () => {
    const session = full();
    await session.send({ submit: async () => Promise.reject(new Error('net')) });
    expect(session.state).toMatchObject({ sending: false, message: 'No se pudo enviar. Inténtalo de nuevo.' });
  });
  it('a signing takes its photo and place at the tap', async () => {
    const session = full();
    const submit = vi.fn(async () => ({ done: true as const, answer: null }));
    await session.send({ submit, prepare: async (values) => ({ values: { ...values, nota: 'con foto' } }) });
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ nota: 'con foto' }));
    await session.send({ submit, prepare: async () => ({ errors: { fotos: 'La cámara tiene que estar prendida.' } }) });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(session.state.errors.fotos).toBe('La cámara tiene que estar prendida.');
  });
});

describe('leaving', () => {
  it('only what the person wrote is worth a question', () => {
    const session = new StepSession(payment);
    expect(session.isTouched()).toBe(false);
    session.type({ monto: '5' });
    expect(session.isTouched()).toBe(true);
  });
  it('back from the first question leaves', () => {
    const session = new StepSession(tank);
    expect(session.back()).toBe(false);
    answer(session, { tanqueId: ID(1) });
    expect(session.back()).toBe(true);
    expect(step(session)).toBe('tanqueId');
  });
  it('whoever draws it hears each change', () => {
    const session = new StepSession(tank);
    const heard = vi.fn();
    const stop = session.subscribe(heard);
    session.type({ nota: 'a' });
    stop();
    session.type({ nota: 'b' });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

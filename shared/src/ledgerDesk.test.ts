import { describe, expect, it, vi } from 'vitest';
import { formFields, type AppForm } from './appForms.js';
import { LedgerDesk, type LedgerPorts, type LedgerRun } from './ledgerDesk.js';
import type { LedgerKind } from './ledgerTalk.js';
import { ledgerCardOf } from './ledgerCard.js';
import type { VoucherReading } from './photoReadings.js';

const NOW = new Date('2026-12-18T17:00:00Z');
const SERVICE = [{ const: 's1', title: 'Asfaltado Av. Los Álamos' }];
const payment = { id: 'registrar_pago', title: 'Pago', schema: { type: 'object', required: ['servicioId', 'fecha', 'monto', 'voucherUrl'], properties: { servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICE }, fecha: { type: 'string', format: 'date', title: 'Fecha' }, monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 }, metodo: { type: 'string', title: 'Método' }, referencia: { type: 'string', title: 'Operación' }, nota: { type: 'string', title: 'Nota' }, voucherUrl: { type: 'array', title: 'Voucher', 'x-input': 'photo', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 1 } } } } as AppForm;
const expense = { id: 'registrar_gasto', title: 'Gasto', schema: { type: 'object', required: ['deQue', 'servicioId', 'monto', 'descripcion', 'fotos'], properties: { deQue: { type: 'string', enum: ['proyecto', 'servicio'], title: 'De qué' }, estado: { type: 'string', enum: ['pagado', 'por_pagar'], title: 'Estado' }, servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICE }, monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 }, fecha: { type: 'string', format: 'date', title: 'Fecha' }, descripcion: { type: 'string', title: 'Descripción', maxLength: 120 }, fotos: { type: 'array', title: 'Comprobante', 'x-input': 'photo', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 6 } } } } as AppForm;

type Setup = { reading?: VoucherReading | null; off?: LedgerKind[]; submit?: LedgerRun<string>['submit']; upload?: LedgerRun<string>['upload'] };
function setup({ reading = { amount: 5000, date: '2026-12-18', method: 'Transferencia', reference: '004512' }, off = [], submit, upload }: Setup = {}) {
  const runs: Record<string, ReturnType<typeof run>> = {};
  const run = (form: AppForm) => ({
    fields: formFields(form),
    upload: vi.fn(upload ?? (async (file: string) => ({ ok: true as const, fileId: `id-${file}` }))),
    read: vi.fn(async () => reading),
    submit: vi.fn(submit ?? (async () => ({ done: true as const }))),
    showForm: vi.fn(),
    close: vi.fn(),
  });
  const saved = vi.fn();
  const open = vi.fn(async (kind: LedgerKind) => {
    if (off.includes(kind)) return null;
    runs[kind] = run(kind === 'payment' ? payment : expense);
    return runs[kind] as unknown as LedgerRun<string>;
  });
  const ports: LedgerPorts<string> = { now: () => NOW, serviceId: 's1', open, saved };
  return { desk: new LedgerDesk<string>(ports), runs, open, saved };
}
const texts = (desk: LedgerDesk<string>) => desk.now().lines.filter((line) => line.who === 'obrix').map((line) => line.text);

describe('an advance, said and with its voucher', () => {
  it('says the kind, sends the voucher, confirms by voice and registers with the form the voucher was read in', async () => {
    const { desk, runs, open, saved } = setup();
    await desk.hear('Adelanto del cliente, segunda armada');
    const read = await desk.attach('voucher.jpg', 'blob:1');
    expect(read.said.map((line) => line.line?.id)).toEqual(['confirm']);
    expect(runs.payment!.upload).toHaveBeenCalledWith('voucher.jpg');
    const yes = await desk.hear('Sí, regístralo');
    expect(runs.payment!.submit).toHaveBeenCalledWith(expect.objectContaining({ servicioId: 's1', monto: 5000, fecha: '2026-12-18', metodo: 'Transferencia', referencia: '004512', nota: 'Segunda armada', voucherUrl: ['id-voucher.jpg'] }));
    expect(yes.said.map((line) => line.line?.id)).toEqual(['saved']);
    expect(saved).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(1);
    expect(desk.now().phase).toBe('saved');
  });

  it('the screen keeps what was said, the voucher and what Obrix answered, in order', async () => {
    const { desk } = setup();
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:1');
    const lines = desk.now().lines;
    expect(lines.map((line) => line.who)).toEqual(['me', 'obrix', 'me', 'obrix']);
    expect(lines[2]).toMatchObject({ thumb: 'blob:1' });
    expect(new Set(lines.map((line) => line.key)).size).toBe(4);
    expect(lines.every((line) => line.at === NOW.getTime())).toBe(true);
  });
});

describe('an expense to be returned', () => {
  it('reads the voucher in the form of the expense, asks what is missing, and registers it «por pagar»', async () => {
    const { desk, runs } = setup({ reading: { amount: 180, date: '2026-12-18' } });
    await desk.hear('Gasto reembolsable, combustible de la camioneta, lo pagué yo');
    const read = await desk.attach('boleta.jpg', 'blob:2');
    expect(read.said.map((line) => line.line?.id)).toEqual(['confirm']);
    expect(runs.expense!.upload).toHaveBeenCalled();
    await desk.hear('Sí');
    expect(runs.expense!.submit).toHaveBeenCalledWith(expect.objectContaining({ deQue: 'servicio', estado: 'por_pagar', monto: 180, descripcion: 'Combustible de la camioneta', fotos: ['id-boleta.jpg'] }));
  });

  it('a voucher sent before the kind is read in the expense (which reads an invoice and a transfer alike), and goes up to the payment when it turns out to be one', async () => {
    const { desk, runs } = setup({ reading: { amount: 180, date: '2026-12-18' } });
    const first = await desk.attach('boleta.jpg', 'blob:2');
    expect(first.said.map((line) => line.line?.id)).toEqual(['askKind']);
    expect(runs.expense!.read).toHaveBeenCalled();
    await desk.hear('Adelanto del cliente');
    await desk.hear('Sí');
    expect(runs.payment!.upload).toHaveBeenCalledWith('boleta.jpg');
    expect(runs.payment!.submit).toHaveBeenCalledWith(expect.objectContaining({ monto: 180, voucherUrl: ['id-boleta.jpg'] }));
  });
  it('where expenses are off, a voucher before the kind is read in the payment', async () => {
    const { desk, runs } = setup({ off: ['expense'] });
    await desk.attach('v.jpg', 'blob:2');
    expect(runs.payment!.read).toHaveBeenCalled();
  });
});

describe('what can go wrong', () => {
  it('an action that is off in the space: says so and the voucher stays for the other kind', async () => {
    const { desk } = setup({ off: ['expense'] });
    await desk.hear('Gasto de peaje');
    const off = await desk.attach('boleta.jpg', 'blob:3');
    expect(off.said.map((line) => line.line?.id)).toEqual(['noAction']);
    expect(desk.now().draft.kind).toBeUndefined();
  });

  it('a photo that does not go up says so, and it is still to be sent', async () => {
    const { desk } = setup({ upload: async () => ({ ok: false, message: 'La foto pesa mucho.' }) });
    await desk.hear('Adelanto del cliente');
    const turn = await desk.attach('big.jpg', 'blob:4');
    expect(turn.said).toEqual([]);
    expect(desk.now().lines.at(-1)).toMatchObject({ who: 'note', text: 'La foto pesa mucho.' });
    expect(desk.now().draft.hasVoucher).toBe(false);
  });

  it('a voucher that is not read goes on: it says so and asks the amount and the day', async () => {
    const { desk } = setup({ reading: null });
    await desk.hear('Adelanto del cliente');
    const turn = await desk.attach('v.jpg', 'blob:5');
    expect(turn.said.map((line) => line.line?.id)).toEqual(['askAmountUnread']);
    const again = await desk.hear('mmm');
    expect(again.said.map((line) => line.line?.id)).toEqual(['askAmount']);
  });

  it('a refused form keeps the draft, says why, and the next «sí» opens a new form', async () => {
    const submit = vi.fn<LedgerRun<string>['submit']>().mockResolvedValueOnce({ done: false, errors: { monto: 'Más de lo permitido.' }, message: 'Portal no lo aceptó.' }).mockResolvedValue({ done: true });
    const { desk, open, saved } = setup({ submit });
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:6');
    const failed = await desk.hear('Sí');
    expect(failed.said[0]?.line).toMatchObject({ id: 'failed', facts: { message: 'Portal no lo aceptó.' } });
    expect(desk.now().phase).toBe('confirming');
    expect(saved).not.toHaveBeenCalled();
    const again = await desk.hear('Sí');
    expect(again.said.map((line) => line.line?.id)).toEqual(['saved']);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('without signal the form is kept on the phone: it does not say it is registered', async () => {
    const { desk, saved } = setup({ submit: async () => ({ done: true, kept: true }) });
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:12');
    const turn = await desk.hear('Sí');
    expect(turn.said.map((line) => line.line?.id)).toEqual(['queued']);
    expect(saved).toHaveBeenCalled();
  });

  it('a form that would refuse what was understood opens the real form, and nothing is sent', async () => {
    const { desk, runs } = setup({ reading: { amount: 5000, date: '2026-12-18' } });
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:7');
    // The form lists another service: the one of this screen is not in it.
    runs.payment!.fields = formFields({ ...payment, schema: { ...payment.schema, properties: { ...(payment.schema.properties as object), servicioId: { type: 'string', title: 'Servicio', oneOf: [{ const: 'otro', title: 'Otro' }] } } } } as AppForm) as never;
    const turn = await desk.hear('Sí');
    expect(runs.payment!.showForm).toHaveBeenCalled();
    expect(runs.payment!.submit).not.toHaveBeenCalled();
    expect(turn.said[0]?.line?.id).toBe('failed');
  });

  it('no connection while saving keeps the draft', async () => {
    const { desk } = setup({ submit: async () => { throw new Error('offline'); } });
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:8');
    const turn = await desk.hear('Sí');
    expect(turn.said[0]?.line?.id).toBe('failed');
    expect(desk.now().phase).toBe('confirming');
  });
});

describe('closing', () => {
  it('«eso es todo» after saving closes the conversation; Portal\'s card of the payment stays on screen', async () => {
    const { desk, runs } = setup();
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:9');
    await desk.hear('Sí');
    const bye = await desk.hear('No, eso es todo');
    expect(bye.close).toBe(true);
    expect(texts(desk).at(-1)).toBe('Perfecto. Cierro el micrófono.');
    expect(runs.payment!.close).not.toHaveBeenCalled();
  });

  it('leaving the screen dismisses a form that was never written', async () => {
    const { desk, runs } = setup();
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:11');
    desk.close();
    expect(runs.payment!.close).toHaveBeenCalled();
  });

  it('«cancela» forgets the voucher too', async () => {
    const { desk, runs } = setup();
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:10');
    await desk.hear('Cancela');
    expect(runs.payment!.close).toHaveBeenCalled();
    expect(desk.now().draft.hasVoucher).toBe(false);
  });

  it('two things at once are done one after the other', async () => {
    const { desk, open } = setup();
    const order: string[] = [];
    await Promise.all([desk.attach('a.jpg', 'blob:a').then(() => order.push('a')), desk.hear('Adelanto del cliente').then(() => order.push('b'))]);
    expect(order).toEqual(['a', 'b']);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

/** The thread shows what was written as a card of its own, like a movement in the prototype (José 18/12). */
describe('the card of what was written', () => {
  const cards = (desk: LedgerDesk<string>) => desk.now().lines.flatMap((line) => (line.card ? [line.card] : []));

  it('an advance leaves its card before Obrix says it is registered, and the card is not read aloud', async () => {
    const { desk } = setup();
    await desk.hear('Adelanto del cliente, segunda armada');
    await desk.attach('v.jpg', 'blob:1');
    const yes = await desk.hear('Sí');
    expect(cards(desk)).toEqual([{ kind: 'payment', title: 'Adelanto registrado', amount: '+ S/ 5,000.00', detail: 'Transferencia · op. 004512 · 18 dic · Segunda armada', tone: 'ok' }]);
    const order = desk.now().lines.map((line) => (line.card ? 'card' : line.who));
    expect(order.slice(-2)).toEqual(['card', 'obrix']);
    expect(yes.said.every((line) => !line.card)).toBe(true);
  });

  it('an expense to be returned says so beside the amount', async () => {
    const { desk } = setup({ reading: null });
    await desk.hear('Gasto reembolsable, cemento');
    await desk.attach('v.jpg', 'blob:3');
    await desk.hear('S/ 350');
    await desk.hear('Sí');
    expect(cards(desk)).toEqual([{ kind: 'expense', title: 'Gasto por devolver registrado', amount: 'S/ 350.00', detail: '18 dic · Cemento', note: 'por devolver', tone: 'warn' }]);
  });

  it('a refused form leaves no card; the one that goes through leaves one', async () => {
    const submit = vi.fn<LedgerRun<string>['submit']>().mockResolvedValueOnce({ done: false, errors: {}, message: 'No.' }).mockResolvedValue({ done: true });
    const { desk } = setup({ submit });
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:6');
    await desk.hear('Sí');
    expect(cards(desk)).toHaveLength(0);
    await desk.hear('Sí');
    expect(cards(desk)).toHaveLength(1);
  });

  it('without signal the card says it was kept on the phone', async () => {
    const { desk } = setup({ submit: async () => ({ done: true, kept: true }) });
    await desk.hear('Adelanto del cliente');
    await desk.attach('v.jpg', 'blob:12');
    await desk.hear('Sí');
    expect(cards(desk)[0]).toMatchObject({ title: 'Adelanto guardado', detail: expect.stringContaining('Sin señal') });
  });
});

describe('ledgerCardOf', () => {
  const now = new Date('2026-12-18T17:00:00Z');
  it('has no card without an amount or a kind', () => {
    expect(ledgerCardOf({ hasVoucher: false, dollars: false }, now)).toBeNull();
    expect(ledgerCardOf({ kind: 'payment', hasVoucher: false, dollars: false }, now)).toBeNull();
  });
  it('a day of another year says the year', () => {
    expect(ledgerCardOf({ kind: 'payment', amount: 10, date: '2025-11-02', hasVoucher: true, dollars: false }, now)?.detail).toBe('2 nov 2025');
  });
  it('an expense paid by the company is not marked to return', () => {
    expect(ledgerCardOf({ kind: 'expense', amount: 80.5, concept: 'Peaje', reimbursable: false, hasVoucher: true, dollars: false }, now)).toEqual({ kind: 'expense', title: 'Gasto registrado', amount: 'S/ 80.50', detail: 'Peaje', tone: 'plain' });
  });
});

describe('one message with the photo and the words together (José 18/12: «como un chat normal»)', () => {
  const JOSE = 'Es un pago de servicio, ya te lo había dicho, ya es un comprobante por concepto de consumo de combustible para las visitas al resane, reembolsable a José Zamora. ¿Lo tienes?';
  it('reads the photo knowing what was said, and Obrix answers once', async () => {
    const { desk, runs } = setup({ reading: { amount: 371.69, date: '2026-12-17' } });
    const turn = await desk.send({ text: JOSE, file: 'factura.jpg', thumb: 'blob:f' });
    expect(turn.said.map((line) => line.line?.id)).toEqual(['confirm']);
    expect(runs.expense!.upload).toHaveBeenCalledWith('factura.jpg');
    expect(desk.now().draft).toMatchObject({ kind: 'expense', reimbursable: true, amount: 371.69, date: '2026-12-17', concept: 'Consumo de combustible para las visitas al resane' });
    const lines = desk.now().lines;
    expect(lines.map((line) => line.who)).toEqual(['me', 'obrix']);
    expect(lines[0]).toMatchObject({ text: JOSE, thumb: 'blob:f' });
  });
  it('only words, or only the photo, are a message too', async () => {
    const { desk } = setup();
    expect((await desk.send({ text: 'Adelanto del cliente' })).said.map((line) => line.line?.id)).toEqual(['askVoucher']);
    expect((await desk.send({ file: 'v.jpg', thumb: 'blob:v' })).said.map((line) => line.line?.id)).toEqual(['confirm']);
    expect(await desk.send({ text: '  ' })).toEqual({ said: [], close: false });
  });
  it('a PDF goes with its name in my bubble: it has no picture (José 22/12)', async () => {
    const { desk } = setup();
    await desk.send({ text: 'Gasto de peaje', file: 'factura.pdf', doc: 'factura-opergesac.pdf' });
    expect(desk.now().lines[0]).toMatchObject({ who: 'me', text: 'Gasto de peaje', doc: 'factura-opergesac.pdf' });
    expect(desk.now().lines[0]).not.toHaveProperty('thumb');
  });
  it('a «sí» with a photo still saves, and the photo goes after', async () => {
    const { desk, runs } = setup();
    await desk.send({ text: 'Adelanto del cliente', file: 'v.jpg' });
    await desk.send({ text: 'Sí' });
    expect(runs.payment!.submit).toHaveBeenCalledTimes(1);
  });
});

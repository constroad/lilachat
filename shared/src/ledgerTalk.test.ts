import { describe, expect, it } from 'vitest';
import { ledgerHeardOf, ledgerLineOf, ledgerLineText, ledgerSpeechText, ledgerNext, NEW_LEDGER, saidLedgerClose, withVoucher, type LedgerEvent, type LedgerLine, type LedgerState } from './ledgerTalk.js';

const NOW = new Date('2026-12-18T17:00:00Z');
type Effects = ReturnType<typeof ledgerNext>['effects'];
const run = (state: LedgerState, ...events: LedgerEvent[]) => {
  let current = state;
  const effects: Effects = [];
  for (const event of events) {
    const step = ledgerNext(current, event, NOW);
    current = step.state;
    effects.push(...step.effects);
  }
  return { state: current, effects };
};
const lines = (effects: Effects): LedgerLine[] => effects.flatMap((effect) => (effect.t === 'say' ? [effect.line] : []));
const said = (effects: Effects) => lines(effects).map((line) => line.id);
const ready = (...heard: string[]) => run(NEW_LEDGER, ...heard.map((text) => ({ t: 'heard' as const, text })), { t: 'voucher', reading: { amount: 5000, date: '2026-12-18', method: 'Transferencia', reference: '004512' } });

describe('what one says about a payment or an expense', () => {
  it('an advance of the client', () => {
    expect(ledgerHeardOf('Adelanto del cliente, segunda armada', NOW)).toEqual({ kind: 'payment', concept: 'Segunda armada' });
  });
  it('an expense paid by the person and to be returned', () => {
    expect(ledgerHeardOf('Gasto reembolsable, combustible de la camioneta, lo pagué yo', NOW)).toEqual({ kind: 'expense', reimbursable: true, concept: 'Combustible de la camioneta' });
  });
  it('supplies bought and paid by the company', () => {
    expect(ledgerHeardOf('Compra de insumos: 40 bolsas de cemento, la pagó la empresa', NOW)).toEqual({ kind: 'expense', reimbursable: false, concept: '40 bolsas de cemento' });
  });
  it('the fuel or the toll is an expense even without the word', () => {
    expect(ledgerHeardOf('Peaje de hoy', NOW)).toMatchObject({ kind: 'expense', concept: 'Peaje' });
  });
  it('an amount only when it is said as money', () => {
    expect(ledgerHeardOf('Gasto de 180 soles en combustible', NOW).amount).toBe(180);
    expect(ledgerHeardOf('Adelanto de S/ 5,000.50', NOW).amount).toBe(5000.5);
    expect(ledgerHeardOf('Adelanto de 5 mil soles', NOW).amount).toBe(5000);
    expect(ledgerHeardOf('Compra de 40 bolsas de cemento', NOW).amount).toBeUndefined();
  });
  it('the day: today and yesterday', () => {
    expect(ledgerHeardOf('Gasto de ayer, peaje', NOW).date).toBe('2026-12-17');
    expect(ledgerHeardOf('Gasto de hoy, peaje', NOW).date).toBe('2026-12-18');
  });
  it('«no reembolsable» is not a reimbursement', () => {
    expect(ledgerHeardOf('Gasto no reembolsable, peaje', NOW).reimbursable).toBe(false);
  });
  it('nothing understood is nothing, never a guess', () => {
    expect(ledgerHeardOf('hola buenas tardes', NOW)).toEqual({});
    expect(ledgerHeardOf('', NOW)).toEqual({});
  });
});

describe('the voucher fills what was not said', () => {
  it('its numbers go in; what one said wins', () => {
    const draft = withVoucher({ ...NEW_LEDGER.draft, kind: 'payment', amount: 4000 }, { amount: 5000, date: '2026-12-18', method: 'Transferencia', reference: '004512' });
    expect(draft).toMatchObject({ hasVoucher: true, amount: 4000, date: '2026-12-18', method: 'Transferencia', reference: '004512', dollars: false });
  });
  it('a voucher in dollars leaves the amount empty and says why', () => {
    const draft = withVoucher(NEW_LEDGER.draft, { dollars: true });
    expect(draft).toMatchObject({ hasVoucher: true, dollars: true });
    expect(draft.amount).toBeUndefined();
  });
  it('a voucher that could not be read is still a voucher', () => {
    const draft = withVoucher(NEW_LEDGER.draft, null);
    expect(draft.hasVoucher).toBe(true);
    expect(draft.amount).toBeUndefined();
  });
});

describe('the conversation', () => {
  it('asks for the voucher first when only the kind is known', () => {
    expect(said(run(NEW_LEDGER, { t: 'heard', text: 'Adelanto del cliente, segunda armada' }).effects)).toEqual(['askVoucher']);
  });
  it('an advance with its voucher read asks to confirm, with what it read', () => {
    const { state, effects } = ready('Adelanto del cliente, segunda armada');
    expect(state.phase).toBe('confirming');
    expect(said(effects)).toEqual(['askVoucher', 'confirm']);
    expect(ledgerLineText(lines(effects).at(-1)!)).toBe('Leí S/ 5,000.00 del 18 de diciembre, transferencia, operación 0 0 4 5 1 2. Lo registro como adelanto: segunda armada. ¿Lo registro?');
  });
  it('an expense still asks what kind, in what it was spent and who paid it', () => {
    const first = run(NEW_LEDGER, { t: 'voucher', reading: { amount: 180, date: '2026-12-18' } });
    expect(said(first.effects)).toEqual(['askKind']);
    const kind = run(first.state, { t: 'heard', text: 'Es un gasto' });
    expect(said(kind.effects)).toEqual(['askConcept']);
    const concept = run(kind.state, { t: 'heard', text: 'Combustible de la camioneta' });
    expect(said(concept.effects)).toEqual(['askReimbursable']);
    const paid = run(concept.state, { t: 'heard', text: 'Lo pagué yo' });
    expect(paid.state.phase).toBe('confirming');
    expect(paid.state.draft).toMatchObject({ kind: 'expense', reimbursable: true, concept: 'Combustible de la camioneta', amount: 180 });
  });
  it('a voucher in dollars asks for the amount in soles and takes it by voice', () => {
    const first = run(NEW_LEDGER, { t: 'heard', text: 'Adelanto del cliente' }, { t: 'voucher', reading: { dollars: true, date: '2026-12-18' } });
    expect(said(first.effects).at(-1)).toBe('askAmountSoles');
    const amount = run(first.state, { t: 'heard', text: 'Son 5,062.50 soles' });
    expect(amount.state.draft.amount).toBe(5062.5);
    expect(amount.state.phase).toBe('confirming');
  });
  it('a voice «sí» saves; the app says it is saved', () => {
    const yes = run(ready('Adelanto del cliente').state, { t: 'heard', text: 'Sí, regístralo' });
    expect(yes.state.phase).toBe('saving');
    expect(yes.effects.some((effect) => effect.t === 'submit')).toBe(true);
    const saved = run(yes.state, { t: 'saved' });
    expect(saved.state.phase).toBe('saved');
    expect(said(saved.effects)).toEqual(['saved']);
  });
  it('«no» at the confirmation asks what to fix and keeps the draft', () => {
    const no = run(ready('Adelanto del cliente').state, { t: 'heard', text: 'No, el monto está mal' });
    expect(no.state.phase).toBe('collecting');
    expect(said(no.effects)).toEqual(['askFix']);
    expect(no.state.draft.amount).toBe(5000);
  });
  it('a correction at the confirmation changes the draft and asks again', () => {
    const fixed = run(ready('Adelanto del cliente').state, { t: 'heard', text: 'Son 4,500 soles' });
    expect(fixed.state.draft.amount).toBe(4500);
    expect(fixed.state.phase).toBe('confirming');
    expect(said(fixed.effects)).toEqual(['confirm']);
  });
  it('a failed save keeps the draft and says so, so one can say «sí» again', () => {
    const failed = run(ready('Adelanto del cliente').state, { t: 'heard', text: 'Sí' }, { t: 'failed', message: 'Portal no respondió.' });
    expect(failed.state.phase).toBe('confirming');
    expect(said(failed.effects)).toEqual(['failed']);
    expect(lines(failed.effects)[0]).toMatchObject({ facts: { message: 'Portal no respondió.' } });
    expect(failed.state.draft.amount).toBe(5000);
  });
  it('an event that does not belong to the phase changes nothing', () => {
    expect(run(NEW_LEDGER, { t: 'saved' })).toEqual({ state: NEW_LEDGER, effects: [] });
    const saving = run(ready('Adelanto del cliente').state, { t: 'heard', text: 'Sí' }).state;
    expect(run(saving, { t: 'heard', text: 'Sí' })).toEqual({ state: saving, effects: [] });
  });
  it('after saving: «eso es todo» closes the microphone; anything else starts the next one', () => {
    const saved = { phase: 'saved' as const, draft: NEW_LEDGER.draft };
    const close = run(saved, { t: 'heard', text: 'No, eso es todo, gracias' });
    expect(close.effects.some((effect) => effect.t === 'close')).toBe(true);
    expect(said(close.effects)).toEqual(['bye']);
    const next = run(saved, { t: 'heard', text: 'Un gasto de peaje, 12 soles' });
    expect(next.state.phase).toBe('collecting');
    expect(next.state.draft).toMatchObject({ kind: 'expense', amount: 12, hasVoucher: false });
  });
  it('«cancela» drops the draft', () => {
    const { state, effects } = run(NEW_LEDGER, { t: 'heard', text: 'Adelanto del cliente' }, { t: 'heard', text: 'Cancela' });
    expect(state).toEqual(NEW_LEDGER);
    expect(said(effects)).toEqual(['askVoucher', 'dropped']);
  });
  it('something not understood asks again instead of guessing', () => {
    expect(said(run(NEW_LEDGER, { t: 'heard', text: 'hola buenas' }).effects)).toEqual(['askWhat']);
  });
  it('the close words are the ones a worker says', () => {
    expect(saidLedgerClose('listo, nada más')).toBe(true);
    expect(saidLedgerClose('un gasto más')).toBe(false);
  });
});

describe('what Obrix says', () => {
  it('the money is written with its cents, and the saved line is short', () => {
    expect(ledgerLineText({ id: 'confirm', facts: { kind: 'payment', amount: 1236, date: '2026-12-18' } })).toContain('S/ 1,236.00');
    expect(ledgerLineText({ id: 'saved' })).toBe('Listo, registrado. ¿Algo más?');
  });
  it('an expense to be returned says so', () => {
    expect(ledgerLineText({ id: 'confirm', facts: { kind: 'expense', amount: 180, date: '2026-12-18', concept: 'Combustible de la camioneta', reimbursable: true } })).toBe('Leí S/ 180.00 del 18 de diciembre. Lo registro como gasto reembolsable a tu nombre: combustible de la camioneta. ¿Lo registro?');
  });
});

describe('a line that comes from outside', () => {
  it('keeps the id and the facts that fit, and nothing else', () => {
    expect(ledgerLineOf({ id: 'confirm', facts: { kind: 'expense', amount: 180, date: '2026-12-18', concept: 'Peaje', reimbursable: true, secret: 'x' } })).toEqual({ id: 'confirm', facts: { kind: 'expense', amount: 180, date: '2026-12-18', concept: 'Peaje', reimbursable: true } });
  });
  it('is no line when its id is unknown', () => {
    expect(ledgerLineOf({ id: 'drop table' })).toBeNull();
    expect(ledgerLineOf(null)).toBeNull();
    expect(ledgerLineOf('saved')).toBeNull();
  });
  it('a fact that does not fit is dropped: marks, a negative amount, an operation with letters', () => {
    expect(ledgerLineOf({ id: 'confirm', facts: { amount: -5, reference: '12ab', concept: '<script>', method: 'x'.repeat(41), date: 'mañana' } })).toEqual({ id: 'confirm' });
  });
  it('what a message said is never read aloud', () => {
    expect(ledgerSpeechText({ id: 'failed', facts: { message: 'Portal dijo: contraseña 1234' } })).toBe('No se pudo registrar. Dime «sí» para intentarlo de nuevo.');
    expect(ledgerLineText({ id: 'failed', facts: { message: 'Portal no respondió.' } })).toContain('Portal no respondió.');
  });
});

describe('an action that is off in the space', () => {
  it('the expense is not offered: it says so and forgets the kind, keeping the voucher', () => {
    const first = run(NEW_LEDGER, { t: 'heard', text: 'Gasto de peaje' }, { t: 'voucher', reading: { amount: 12 } });
    const off = run(first.state, { t: 'unavailable', kind: 'expense' });
    expect(said(off.effects)).toEqual(['noAction']);
    expect(ledgerLineText(lines(off.effects)[0]!)).toBe('Los gastos no están activos en este espacio. Puedo registrar el adelanto del cliente.');
    expect(off.state.draft.kind).toBeUndefined();
    expect(off.state.draft.hasVoucher).toBe(true);
    expect(said(run(off.state, { t: 'heard', text: 'Entonces es un adelanto del cliente' }).effects)).toEqual(['confirm']);
  });
});

/* José's real phone (18/12): what he said and what the engine made of it. */
const JOSE_FIRST = 'Es un gasto de servicio que me tienen que reembolsar a mí. Registralo como gasto de servicio por visitas a subsanaciones de parches en la hora de Pachacamac, en la última fase. ¿Me escuchas?';
const JOSE_DATE = 'Está en la foto, la fecha. Es del 17 de diciembre de este año.';

describe('what José really said', () => {
  it('the kind, who paid and what it was: the command words and the question to Obrix are not the concept', () => {
    expect(ledgerHeardOf(JOSE_FIRST, NOW)).toEqual({ kind: 'expense', reimbursable: true, concept: 'Visitas a subsanaciones de parches en la hora de Pachacamac, en la última fase' });
  });
  it('a day in the figures is not an amount: «17 de diciembre» is the 17th, never S/ 17', () => {
    expect(ledgerHeardOf(JOSE_DATE, NOW, 'amount')).toEqual({ date: '2026-12-17' });
  });
  it('the amount and the day in one answer', () => {
    expect(ledgerHeardOf('Son 371.69, del 17/12', NOW, 'amount')).toEqual({ amount: 371.69, date: '2026-12-17' });
  });
  it('the concept never carries the day', () => {
    expect(ledgerHeardOf('Gasto de combustible del 17 de diciembre', NOW).concept).toBe('Combustible');
  });
  it('thanks and courtesy are no concept', () => {
    expect(ledgerHeardOf('Gasto de peaje, gracias, ¿me escuchas?', NOW).concept).toBe('Peaje');
  });
  it('a long concept is cut at a word, within what the form takes', () => {
    const long = `Gasto de ${'reparación de la camioneta de la planta '.repeat(6)}`;
    const concept = ledgerHeardOf(long, NOW).concept!;
    expect(concept.length).toBeLessThanOrEqual(120);
    expect(long.toLowerCase()).toContain(concept.toLowerCase().slice(0, 30));
  });
});

describe('the day, said in the ways one says it', () => {
  const dayOf = (text: string) => ledgerHeardOf(`Gasto ${text}`, NOW, 'amount').date;
  it('day and month, written or with slashes; the year is this one unless it is said', () => {
    expect(dayOf('del 17 de diciembre')).toBe('2026-12-17');
    expect(dayOf('el 3 de enero')).toBe('2026-01-03');
    expect(dayOf('17/12')).toBe('2026-12-17');
    expect(dayOf('17/12/2026')).toBe('2026-12-17');
    expect(dayOf('17-12-26')).toBe('2026-12-17');
    expect(dayOf('del 20 de diciembre de 2025')).toBe('2025-12-20');
    expect(dayOf('del 17 de diciembre de este año')).toBe('2026-12-17');
  });
  it('a day that does not exist, or has not come, is no day', () => {
    expect(dayOf('del 31 de febrero')).toBeUndefined();
    expect(dayOf('del 20 de diciembre')).toBeUndefined();
    expect(dayOf('del 20 de diciembre de 2026')).toBeUndefined();
    expect(dayOf('del 13/13')).toBeUndefined();
  });
  it('the end of the year said at the start of the next one is last year', () => {
    const january = ledgerHeardOf('Gasto del 28 de diciembre', new Date('2027-01-03T17:00:00Z'));
    expect(january.date).toBe('2026-12-28');
  });
});

describe('a voucher that could not be read', () => {
  const expense = [{ t: 'heard' as const, text: JOSE_FIRST }, { t: 'voucher' as const, reading: null }];
  it('says it could not read it, instead of asking as if nothing happened', () => {
    const first = run(NEW_LEDGER, ...expense);
    expect(first.state.asked).toBe('amount');
    expect(said(first.effects).at(-1)).toBe('askAmountUnread');
    expect(ledgerLineText({ id: 'askAmountUnread' })).toBe('No pude leer el voucher. Dime el monto y la fecha.');
  });
  it('the amount and the day said in one answer go to the confirmation, which says it was not read', () => {
    const { state, effects } = run(NEW_LEDGER, ...expense, { t: 'heard', text: 'Son 371.69 soles, del 17 de diciembre' });
    expect(state.phase).toBe('confirming');
    expect(state.draft).toMatchObject({ amount: 371.69, date: '2026-12-17', kind: 'expense', reimbursable: true });
    const line = ledgerLineText(lines(effects).at(-1)!);
    expect(line.startsWith('Anoté S/ 371.69 del 17 de diciembre.')).toBe(true);
    expect(line).not.toContain('Leí');
  });
  it('only the day: asks the amount again, plainly', () => {
    const { state, effects } = run(NEW_LEDGER, ...expense, { t: 'heard', text: JOSE_DATE });
    expect(state.draft.date).toBe('2026-12-17');
    expect(said(effects).at(-1)).toBe('askAmount');
  });
  it('a part that was read is not lost, and a read amount is «Leí»', () => {
    const { state, effects } = run(NEW_LEDGER, ...expense, { t: 'voucher', reading: { amount: 371.69, date: '2026-12-17' } });
    expect(state.phase).toBe('confirming');
    expect(ledgerLineText(lines(effects).at(-1)!).startsWith('Leí S/ 371.69 del 17 de diciembre.')).toBe(true);
  });
  it('an amount that was said and changed after reading is «Anoté»', () => {
    const read = run(NEW_LEDGER, { t: 'heard', text: 'Adelanto del cliente' }, { t: 'voucher', reading: { amount: 5000, date: '2026-12-18' } });
    const fixed = run(read.state, { t: 'heard', text: 'Son 4,500 soles' });
    expect(ledgerLineText(lines(fixed.effects).at(-1)!).startsWith('Anoté S/ 4,500.00')).toBe(true);
  });
});

describe('what the receipt of an expense says', () => {
  it('its description is the concept when nobody said one; what was said wins', () => {
    const base = { ...NEW_LEDGER.draft, kind: 'expense' as const };
    expect(withVoucher(base, { amount: 371.69, description: 'Diesel B5 S50 17.393 GLL' }).concept).toBe('Diesel B5 S50 17.393 GLL');
    expect(withVoucher({ ...base, concept: 'Combustible' }, { amount: 371.69, description: 'Diesel B5 S50 17.393 GLL' }).concept).toBe('Combustible');
  });
  it('an advance takes no concept from a receipt', () => {
    expect(withVoucher({ ...NEW_LEDGER.draft, kind: 'payment' }, { amount: 100, description: 'Diesel' }).concept).toBeUndefined();
  });
  it('the whole expense: receipt read, the person says who paid, and it asks to confirm', () => {
    const first = run(NEW_LEDGER, { t: 'heard', text: 'Es un gasto' }, { t: 'voucher', reading: { amount: 371.69, date: '2026-12-17', description: 'Diesel B5 S50 17.393 GLL' } });
    expect(said(first.effects).at(-1)).toBe('askReimbursable');
    const paid = run(first.state, { t: 'heard', text: 'Lo pagué yo' });
    expect(ledgerLineText(lines(paid.effects).at(-1)!)).toBe('Leí S/ 371.69 del 17 de diciembre. Lo registro como gasto reembolsable a tu nombre: diesel B5 S50 17.393 GLL. ¿Lo registro?');
  });
});

describe('what Obrix says aloud is shorter than what the screen writes', () => {
  const facts = { kind: 'expense' as const, amount: 371.69, date: '2026-12-17', method: 'Transferencia', reference: '004512', concept: 'Visitas a subsanaciones de parches en la hora de Pachacamac, en la última fase', reimbursable: true, read: true };
  it('the screen has the operation and the whole concept', () => {
    expect(ledgerLineText({ id: 'confirm', facts })).toBe('Leí S/ 371.69 del 17 de diciembre, transferencia, operación 0 0 4 5 1 2. Lo registro como gasto reembolsable a tu nombre: visitas a subsanaciones de parches en la hora de Pachacamac, en la última fase. ¿Lo registro?');
  });
  it('the voice leaves out the digits and a long concept: it is on the screen, and each second of voice is a second of waiting', () => {
    expect(ledgerSpeechText({ id: 'confirm', facts })).toBe('Leí S/ 371.69 del 17 de diciembre, transferencia. Lo registro como gasto reembolsable a tu nombre. ¿Lo registro?');
  });
  it('a short concept is said', () => {
    expect(ledgerSpeechText({ id: 'confirm', facts: { ...facts, concept: 'Peaje', reference: undefined } })).toBe('Leí S/ 371.69 del 17 de diciembre, transferencia. Lo registro como gasto reembolsable a tu nombre: peaje. ¿Lo registro?');
  });
});

describe('José, second try (18/12)', () => {
  it('«un pago de servicio» of fuel, to be returned, is an expense: a payment of the client is never returned', () => {
    expect(ledgerHeardOf('Es un pago de servicio, ya te lo había dicho, ya es un comprobante por concepto de consumo de combustible para las visitas al resane, reembolsable a José Zamora. ¿Lo tienes?', NOW)).toEqual({ kind: 'expense', reimbursable: true, concept: 'Consumo de combustible para las visitas al resane' });
  });
  it('the advance of the client stays an advance', () => {
    expect(ledgerHeardOf('Pago del cliente, segunda armada', NOW).kind).toBe('payment');
    expect(ledgerHeardOf('Un pago', NOW).kind).toBe('payment');
  });
});

describe('how one asks to be paid back (José 22/12, COPSAC)', () => {
  it.each([
    'me lo tienen que reembolsar',
    'que me tienen que reembolsar a mí',
    'me lo deben devolver',
    'hay que reembolsármelo',
    'me lo tienen que devolver a mí',
  ])('«%s» is who pays, not the concept', (phrase) => {
    const heard = ledgerHeardOf(`Gasto del servicio de COPSAC, combustible de la volqueta, lo pagué yo, ${phrase}`, NOW);
    expect(heard).toMatchObject({ kind: 'expense', reimbursable: true });
    expect(heard.concept).toBe('Combustible de la volqueta');
  });
});

describe('what one writes or says in one go (José 22/12: «audita lo torpe»)', () => {
  it.each([
    ['gasto de combustible 350 soles del servicio de copsac, lo pagué con mi tarjeta, me lo reembolsan', { kind: 'expense', amount: 350, reimbursable: true, method: 'Tarjeta', concept: 'Combustible' }],
    ['pagué el peaje 45 soles ayer', { kind: 'expense', amount: 45, date: '2026-12-17', concept: 'Peaje' }],
    ['compra de cemento 20 bolsas 650 soles', { kind: 'expense', amount: 650, concept: 'Cemento 20 bolsas' }],
    ['adelanto del cliente 5000 por transferencia BCP', { kind: 'payment', amount: 5000, method: 'Transferencia BCP' }],
    ['el cliente nos depositó 3 mil soles', { kind: 'payment', amount: 3000 }],
    ['gasté ciento veinte soles en almuerzo para la cuadrilla', { kind: 'expense', amount: 120, concept: 'Almuerzo para la cuadrilla' }],
    ['son 1,250.50 soles de gasolina para la volqueta', { kind: 'expense', amount: 1250.5, concept: 'Gasolina para la volqueta' }],
    ['gasto de 80 soles en ferretería, lo pagó la empresa', { kind: 'expense', amount: 80, reimbursable: false, concept: 'Ferretería' }],
    ['Gasto del servicio de Aucallama: alquiler de rodillo, 1200 soles, pagado por transferencia', { kind: 'expense', amount: 1200, method: 'Transferencia', concept: 'Alquiler de rodillo' }],
    ['quinientos soles de viáticos', { kind: 'expense', amount: 500, concept: 'Viáticos' }],
    ['dos mil quinientos soles de flete, con yape', { kind: 'expense', amount: 2500, method: 'Yape', concept: 'Flete' }],
    ['Gasto del servicio de Aucallama: peaje', { kind: 'expense', concept: 'Peaje' }],
  ])('«%s»', (text, expected) => {
    expect(ledgerHeardOf(text, NOW)).toEqual(expected);
  });
  it('an invoice number or a plate is no amount, and stays in the concept', () => {
    expect(ledgerHeardOf('Gasto de repuestos para la volqueta ABC-123', NOW)).toEqual({ kind: 'expense', concept: 'Repuestos para la volqueta ABC-123' });
  });
  it('two bare numbers are not guessed', () => {
    expect(ledgerHeardOf('Gasto de flete 450 y 300', NOW).amount).toBeUndefined();
  });
});

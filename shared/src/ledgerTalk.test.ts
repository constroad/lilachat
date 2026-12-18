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
    expect(ledgerLineText(lines(effects).at(-1)!, NOW)).toBe('Leí S/ 5,000.00 del 18 de diciembre, transferencia, operación 0 0 4 5 1 2. Lo registro como adelanto: segunda armada. ¿Lo registro?');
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
    expect(ledgerLineText({ id: 'confirm', facts: { kind: 'payment', amount: 1236, date: '2026-12-18' } }, NOW)).toContain('S/ 1,236.00');
    expect(ledgerLineText({ id: 'saved' }, NOW)).toBe('Listo, registrado. ¿Algo más?');
  });
  it('an expense to be returned says so', () => {
    expect(ledgerLineText({ id: 'confirm', facts: { kind: 'expense', amount: 180, date: '2026-12-18', concept: 'Combustible de la camioneta', reimbursable: true } }, NOW)).toBe('Leí S/ 180.00 del 18 de diciembre. Lo registro como gasto reembolsable a tu nombre: combustible de la camioneta. ¿Lo registro?');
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
    expect(ledgerSpeechText({ id: 'failed', facts: { message: 'Portal dijo: contraseña 1234' } }, NOW)).toBe('No se pudo registrar. Dime «sí» para intentarlo de nuevo.');
    expect(ledgerLineText({ id: 'failed', facts: { message: 'Portal no respondió.' } }, NOW)).toContain('Portal no respondió.');
  });
});

describe('an action that is off in the space', () => {
  it('the expense is not offered: it says so and forgets the kind, keeping the voucher', () => {
    const first = run(NEW_LEDGER, { t: 'heard', text: 'Gasto de peaje' }, { t: 'voucher', reading: { amount: 12 } });
    const off = run(first.state, { t: 'unavailable', kind: 'expense' });
    expect(said(off.effects)).toEqual(['noAction']);
    expect(ledgerLineText(lines(off.effects)[0]!, NOW)).toBe('Los gastos no están activos en este espacio. Puedo registrar el adelanto del cliente.');
    expect(off.state.draft.kind).toBeUndefined();
    expect(off.state.draft.hasVoucher).toBe(true);
    expect(said(run(off.state, { t: 'heard', text: 'Entonces es un adelanto del cliente' }).effects)).toEqual(['confirm']);
  });
});

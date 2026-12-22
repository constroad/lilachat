import { describe, expect, it, vi } from 'vitest';
import type { AppForm } from './appForms.js';
import type { EphemeralAnswer } from './botCommands.js';
import type { ShortcutRow } from './appActions.js';
import { ledgerDeskOf, ledgerRowsOf, type LedgerAnswers, type LedgerLive } from './ledgerAnswers.js';

const row = (key: string): ShortcutRow => ({ kind: 'shortcut', appId: 'portal', appName: 'Portal', key, name: key });
const payment = { id: 'registrar_pago', title: 'Pago', schema: { type: 'object', required: ['monto'], properties: { servicioId: { type: 'string', title: 'Servicio', oneOf: [{ const: 's1', title: 'Asfaltado' }] }, monto: { type: 'number', title: 'Monto' } } } } as AppForm;
const formAnswer = (commandId: string): EphemeralAnswer => ({ commandId, appName: 'Portal', command: 'registrar_pago', state: 'form', response: { text: '', form: payment } as EphemeralAnswer['response'] });

/** The answers of a place: running the action leaves the form in the list, at once or `after` ms later, as the socket does. */
function place(options: { answer?: EphemeralAnswer | { state: 'failed'; message?: string }; ran?: boolean; rows?: LedgerLive<string>['rows'] } = {}) {
  const list: EphemeralAnswer[] = [{ commandId: 'old', appName: 'Portal', command: 'x', state: 'answered' }];
  const answers: LedgerAnswers<string> = {
    get answers() { return list; },
    runAction: vi.fn(async () => {
      if (options.answer) list.push(options.answer.state === 'failed' ? { commandId: 'bad', appName: 'Portal', command: 'registrar_pago', state: 'failed', ...(options.answer.message ? { message: options.answer.message } : {}) } : options.answer);
      return options.ran ?? true;
    }),
    uploadPhoto: vi.fn(async (_id, file) => ({ ok: true as const, fileId: `up-${file}` })),
    readPhoto: vi.fn(async () => ({ kind: 'voucher' as const, voucher: { amount: 100 } })),
    submitForm: vi.fn(async () => ({ done: true as const, answer: null })),
    showForm: vi.fn(),
    dismiss: vi.fn(),
  };
  const onSaved = vi.fn();
  const live = { current: { rows: options.rows === undefined ? { payment: row('registrar_pago') } : options.rows, answers, onSaved } };
  return { desk: ledgerDeskOf(live, 's1'), answers, live, onSaved };
}

describe('the desk over the answers of a place', () => {
  it('runs the action with the service filled in and uses the form Portal answered without opening its dialog', async () => {
    const { desk, answers } = place({ answer: formAnswer('cmd-1') });
    const turn = await desk.attach('voucher.jpg');
    expect(answers.runAction).toHaveBeenCalledWith(expect.objectContaining({ key: 'registrar_pago' }), { servicioId: 's1' });
    expect(answers.showForm).toHaveBeenCalledWith(null);
    expect(turn.said.length).toBeGreaterThan(0);
  });

  it('keeps Portal\'s confirmation as a card: the dialog that submitting opens is closed', async () => {
    const { desk, answers } = place({ answer: formAnswer('cmd-1') });
    await desk.attach('voucher.jpg');
    await desk.hear('adelanto de S/ 100');
    (answers.showForm as ReturnType<typeof vi.fn>).mockClear();
    await desk.hear('sí');
    expect(answers.submitForm).toHaveBeenCalled();
    expect(answers.showForm).toHaveBeenCalledWith(null);
  });

  it('does not open a kind the person cannot run', async () => {
    const { desk, answers } = place({ rows: { expense: row('registrar_gasto') } });
    await desk.hear('Adelanto del cliente');
    await desk.attach('voucher.jpg');
    expect(answers.runAction).not.toHaveBeenCalled();
  });

  it('gives up when the action did not run or the app failed', async () => {
    const notRun = place({ ran: false });
    await notRun.desk.attach('voucher.jpg');
    expect(notRun.answers.showForm).not.toHaveBeenCalled();
    const failed = place({ answer: { state: 'failed' } });
    await failed.desk.attach('voucher.jpg');
    expect(failed.answers.showForm).toHaveBeenCalledWith(null);
  });

  it('without signal and without the form on the phone it says so, not that expenses are off (José 22/12)', async () => {
    const away = place({ answer: { state: 'failed', message: 'Sin señal. Este formulario todavía no está guardado en el teléfono: ábrelo una vez con señal.' }, ran: false, rows: { payment: row('registrar_pago'), expense: row('registrar_gasto_de_servicio') } });
    const turn = await away.desk.send({ text: 'gasto del servicio, peaje', file: 'voucher.jpg' });
    expect(turn.said).toEqual([]);
    expect(away.desk.now().lines.at(-1)).toMatchObject({ who: 'note', text: expect.stringContaining('todavía no está guardado') });
    expect(away.answers.dismiss).toHaveBeenCalledWith('bad');
  });

  it('its copy without signal keeps the photo on the phone, does not read it and asks the amount', async () => {
    const { desk, answers } = place({ answer: formAnswer('offline-k1') });
    const turn = await desk.send({ text: 'Adelanto del cliente', file: 'voucher.jpg' });
    expect(answers.readPhoto).not.toHaveBeenCalled();
    expect(desk.now().lines.some((line) => line.who === 'note' && line.text.startsWith('Sin señal: la foto queda en el teléfono'))).toBe(true);
    expect(turn.said.at(-1)?.line?.id).toBe('askAmountUnread');
  });
});

describe('the rows of the payment and of the expense of a place', () => {
  const group = (keys: string[]) => [{ appId: 'portal', appName: 'Portal', shortcuts: keys.map((key) => ({ key, name: key })) }] as unknown as Parameters<typeof ledgerRowsOf>[0];
  it('an expense runs the service one when Portal offers it, and the project one otherwise', () => {
    expect(ledgerRowsOf(group(['registrar_pago', 'registrar_gasto', 'registrar_gasto_de_servicio'])).expense?.key).toBe('registrar_gasto_de_servicio');
    expect(ledgerRowsOf(group(['registrar_gasto'])).expense?.key).toBe('registrar_gasto');
    expect(ledgerRowsOf(group(['registrar_pago'])).expense).toBeUndefined();
  });
});

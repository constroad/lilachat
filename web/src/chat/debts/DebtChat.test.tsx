import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { avisarTarjeta, type Debt } from '@lilachat/shared';
import { ConversacionContext, type ContextoDeLaConversacion } from '../contextoDeLaConversacion';
import { MenuDelMensaje } from '../MenuDelMensaje';
import type { ChatSummary, MensajeEnPantalla } from '../types';
import { DebtMovementRow } from './DebtMovementRow';
import { forgetDebts } from './debtStore';
import { debtOf, jsonResponse, settledDebt } from './debtsTestKit';
import { useDebtChat } from './useDebtChat';

const chat: ChatSummary = { id: 'n1', kind: 'notas', name: 'Deuda con Luis (hermano)', memberIds: ['me'], lastSeq: 9, unread: 0, lastMessage: null, othersReadSeq: 0, othersDeliveredSeq: 0, debtId: 'd1' };
const cardOf = (seq: number, at = '2026-12-01T10:00:00.000Z'): MensajeEnPantalla => ({ chatId: 'n1', seq, senderId: 'me', clientKey: `k${seq}`, kind: 'text', body: 'Pagaste S/ 600.00', at, ref: { tipo: 'deuda', id: 'd1' } });
const photo: MensajeEnPantalla = { chatId: 'n1', seq: 8, senderId: 'me', clientKey: 'k8', kind: 'image', at: '2026-12-01T10:00:00.000Z', media: { url: 'https://files.test/p.jpg', mime: 'image/jpeg', fileName: 'p.jpg' } };

let served: Debt = debtOf();
let calls: { url: string; method: string; body: Record<string, unknown> }[] = [];
const reads = () => calls.filter((one) => one.method === 'GET').length;

beforeEach(() => {
  served = debtOf();
  calls = [];
  localStorage.clear();
  vi.useFakeTimers({ now: new Date('2026-12-10T15:00:00.000Z'), toFake: ['Date'] });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
    return jsonResponse({ debt: served });
  }));
});

afterEach(() => {
  forgetDebts();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The chat as the conversation builds it: the summary, its messages and the dialogs. */
function DebtChat({ messages = [], menuOf }: { messages?: MensajeEnPantalla[]; menuOf?: MensajeEnPantalla }) {
  const debt = useDebtChat({ chat, jwt: 't', onNotice: vi.fn() });
  const context: ContextoDeLaConversacion = { yo: 'me', jwt: 't', chat, detalle: null, nombres: new Map(), citado: () => undefined, onAccion: vi.fn(), onVerFoto: vi.fn(), puedeFijar: false, fijados: new Set(), onRegisterPayment: debt.onRegisterPayment };
  return (
    <ConversacionContext.Provider value={context}>
      {debt.summary}
      {messages.map((message) => <DebtMovementRow key={message.seq} message={message} grouped={false} />)}
      {menuOf ? <MenuDelMensaje mensaje={menuOf} mio /> : null}
      {debt.dialogs}
    </ConversacionContext.Provider>
  );
}

const openMenu = async (key: string) => {
  screen.getByTestId(`menu-${key}`).focus();
  await userEvent.keyboard('{Enter}');
};

describe('the fixed summary', () => {
  it('says what is left, how much is paid and the next instalment', async () => {
    render(<DebtChat />);
    const card = await screen.findByTestId('tarjeta-resumen-deuda');
    expect(card).toHaveTextContent('Me falta pagar');
    expect(screen.getByTestId('deuda-falta')).toHaveTextContent('S/ 4,800.00');
    expect(card).toHaveTextContent('20 % pagado');
    expect(screen.getByTestId('deuda-proximo')).toHaveTextContent('Próximo pago15 de diciembreS/ 600.00');
  });

  it('an instalment that went by says «Venció»', async () => {
    vi.setSystemTime(new Date('2026-12-20T15:00:00.000Z'));
    render(<DebtChat />);
    expect(await screen.findByTestId('deuda-proximo')).toHaveTextContent('Venció el 15 de diciembreS/ 600.00');
  });

  it('folds to one row and the chat remembers it', async () => {
    const { unmount } = render(<DebtChat />);
    await userEvent.click(await screen.findByTestId('btn-plegar-deuda'));
    expect(screen.queryByTestId('tarjeta-resumen-deuda')).toBeNull();
    unmount();
    render(<DebtChat />);
    await userEvent.click(await screen.findByTestId('btn-abrir-deuda'));
    expect(screen.getByTestId('tarjeta-resumen-deuda')).toBeInTheDocument();
  });

  it('starts folded on a short screen', async () => {
    vi.stubGlobal('innerHeight', 480);
    render(<DebtChat />);
    expect(await screen.findByTestId('btn-abrir-deuda')).toHaveTextContent('S/ 4,800.00');
  });

  it('a settled debt says it and offers no payment', async () => {
    served = settledDebt();
    render(<DebtChat menuOf={photo} />);
    expect(await screen.findByTestId('tarjeta-resumen-deuda')).toHaveTextContent('Deuda pagada');
    expect(screen.queryByTestId('btn-registrar-pago')).toBeNull();
    expect(screen.getByTestId('btn-ver-movimientos')).toBeInTheDocument();
    await openMenu('k8');
    await screen.findByTestId('accion-responder');
    expect(screen.queryByTestId('accion-registrar-pago')).toBeNull();
  });
});

describe('the movement cards', () => {
  it('each card shows its movement with one request for the whole chat', async () => {
    render(<DebtChat messages={[cardOf(1), cardOf(4)]} />);
    const loan = await screen.findByTestId('tarjeta-deuda-1');
    await waitFor(() => expect(loan).toHaveTextContent('Luis (hermano) te prestó'));
    expect(loan).toHaveTextContent('S/ 6,000.00');
    expect(loan).toHaveTextContent('Transferencia.pdf');
    expect(screen.queryByTestId('queda-1')).toBeNull();
    const payment = screen.getByTestId('tarjeta-deuda-4');
    expect(payment).toHaveTextContent('Pagaste');
    expect(payment).toHaveTextContent('15 nov · Yape');
    expect(screen.getByTestId('queda-4')).toHaveTextContent('Quedan S/ 4,800.00');
    expect(reads()).toBe(1);
  });

  it('a movement that is gone says so; one just written waits for its answer', async () => {
    render(<DebtChat messages={[cardOf(20), cardOf(21, new Date().toISOString())]} />);
    expect(await screen.findByText('Este movimiento se borró.')).toBeInTheDocument();
    expect(screen.getByTestId('tarjeta-deuda-21')).not.toHaveTextContent('se borró');
  });

  it('the photo of a proof opens in the chat viewer', async () => {
    render(<DebtChat messages={[cardOf(4)]} />);
    await userEvent.click(await screen.findByTestId('comprobante-5'));
    expect(screen.getByTestId('visor-foto')).toHaveAttribute('src', 'https://files.test/y.jpg');
  });

  it('a change on another device refreshes summary and cards', async () => {
    render(<DebtChat messages={[cardOf(4)]} />);
    await screen.findByTestId('queda-4');
    served = settledDebt();
    act(() => avisarTarjeta({ tipo: 'deuda', id: 'd1' }));
    await waitFor(() => expect(screen.getByTestId('queda-4')).toHaveTextContent('Quedaban S/ 4,800.00'));
    expect(reads()).toBe(2);
  });

  it('its menu does not offer «Editar»', async () => {
    render(<DebtChat messages={[cardOf(4, new Date().toISOString())]} />);
    await openMenu('k4');
    await screen.findByTestId('accion-responder');
    expect(screen.queryByTestId('accion-editar')).toBeNull();
    expect(screen.queryByTestId('accion-registrar-pago')).toBeNull();
  });
});

describe('its dialogs', () => {
  it('«Registrar como pago» on a photo opens the payment with it', async () => {
    render(<DebtChat menuOf={photo} />);
    await screen.findByTestId('tarjeta-resumen-deuda');
    await openMenu('k8');
    await userEvent.click(await screen.findByTestId('accion-registrar-pago'));
    expect(screen.getByTestId('comprobante-del-chat')).toHaveTextContent('p.jpg');
  });

  it('closing a dialog gives the focus back to its button', async () => {
    render(<DebtChat />);
    await userEvent.click(await screen.findByTestId('btn-registrar-pago'));
    expect(screen.getByTestId('monto-deuda')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('monto-deuda')).toBeNull();
    expect(screen.getByTestId('btn-registrar-pago')).toHaveFocus();
  });

  it('a movement is corrected and the list comes back on its row', async () => {
    render(<DebtChat />);
    await userEvent.click(await screen.findByTestId('btn-ver-movimientos'));
    expect(within(screen.getByTestId('lista-movimientos')).getAllByRole('button')).toHaveLength(3);
    await userEvent.click(screen.getByTestId('movimiento-m3'));
    await userEvent.clear(screen.getByTestId('monto-deuda'));
    await userEvent.type(screen.getByTestId('monto-deuda'), '700');
    await userEvent.click(screen.getByTestId('btn-guardar-movimiento'));
    await waitFor(() => expect(screen.getByTestId('movimiento-m3')).toHaveFocus());
    expect(calls.at(-1)).toMatchObject({ url: '/api/debts/d1/movements/m3', method: 'PATCH', body: { cents: 70_000, day: '2026-11-15', note: 'Yape' } });
  });

  it('deleting a payment asks first; the only loan is refused with its reason', async () => {
    render(<DebtChat />);
    await userEvent.click(await screen.findByTestId('btn-ver-movimientos'));
    await userEvent.click(screen.getByTestId('movimiento-m1'));
    await userEvent.click(screen.getByTestId('btn-borrar-movimiento'));
    expect(screen.getByTestId('error-deuda')).toHaveTextContent('corrígelo en vez de borrarlo');
    await userEvent.click(screen.getByTestId('btn-cerrar-overlay'));
    await userEvent.click(screen.getByTestId('movimiento-m2'));
    await userEvent.click(screen.getByTestId('btn-borrar-movimiento'));
    expect(calls.some((one) => one.method === 'DELETE')).toBe(false);
    await userEvent.click(screen.getByTestId('btn-confirmar'));
    await waitFor(() => expect(calls.at(-1)).toMatchObject({ url: '/api/debts/d1/movements/m2', method: 'DELETE' }));
  });

  it('«Cambiar» turns the reminder off and keeps the plan', async () => {
    render(<DebtChat />);
    await userEvent.click(await screen.findByTestId('btn-ver-movimientos'));
    expect(screen.getByTestId('fila-recordatorio')).toHaveTextContent('Recordatorio: cada día 15, 9:00 a. m.');
    await userEvent.click(screen.getByTestId('btn-cambiar-recordatorio'));
    await userEvent.click(screen.getByTestId('interruptor-recordar'));
    await userEvent.click(screen.getByTestId('btn-guardar-cuota'));
    await waitFor(() => expect(calls.at(-1)).toMatchObject({ url: '/api/debts/d1', method: 'PATCH', body: { plan: { monthlyCents: 60_000, dueDay: 15 }, remind: false } }));
  });

  it('the next payment of the summary opens its dates: the first instalment moves the day of every month (José 11/12)', async () => {
    served = debtOf({ plan: { monthlyCents: 60_000, dueDay: 5 }, movements: [{ id: 'm1', kind: 'loan', cents: 600_000, day: '2026-12-03', seq: 1 }] });
    render(<DebtChat />);
    expect(await screen.findByTestId('deuda-proximo')).toHaveTextContent('5 de enero de 2027');
    await userEvent.click(screen.getByTestId('deuda-proximo'));
    const first = screen.getByTestId('primera-cuota');
    expect(first).toHaveValue('2027-01-05');
    fireEvent.change(first, { target: { value: '2026-12-01' } });
    expect(first).toHaveValue('2027-01-05');
    fireEvent.change(first, { target: { value: '2027-02-10' } });
    expect(screen.getByTestId('dia-cuota')).toHaveValue('10');
    await userEvent.click(screen.getByTestId('btn-guardar-cuota'));
    await waitFor(() => expect(calls.at(-1)).toMatchObject({ method: 'PATCH', body: { plan: { monthlyCents: 60_000, dueDay: 10, firstMonth: '2027-02' }, remind: true } }));
    await waitFor(() => expect(screen.queryByTestId('form-cuota')).toBeNull());
    expect(screen.queryByTestId('lista-movimientos')).toBeNull();
  });

  it('«Me prestó más» is one tap from the chat and closes back to it', async () => {
    render(<DebtChat />);
    await userEvent.click(await screen.findByTestId('btn-resumen-presto-mas'));
    await userEvent.type(screen.getByTestId('monto-deuda'), '200');
    expect(screen.getByTestId('despues-del-prestamo')).toHaveTextContent('Con esto te faltarán S/ 5,000.00');
    await userEvent.click(screen.getByTestId('btn-guardar-prestamo'));
    await waitFor(() => expect(calls.at(-1)).toMatchObject({ method: 'POST', body: { kind: 'loan', cents: 20_000 } }));
    await waitFor(() => expect(screen.queryByTestId('form-prestamo')).toBeNull());
    expect(screen.queryByTestId('lista-movimientos')).toBeNull();
  });

  it('«Me prestó más» writes a loan, and the summary is copied as text', async () => {
    render(<DebtChat />);
    await userEvent.click(await screen.findByTestId('btn-ver-movimientos'));
    const writeText = vi.fn(async (_text: string) => undefined);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as Navigator, { clipboard: { writeText } }));
    fireEvent.click(screen.getByTestId('btn-copiar-resumen'));
    await waitFor(() => expect(screen.getByTestId('btn-copiar-resumen')).toHaveTextContent('Copiado'));
    expect(writeText.mock.calls[0]![0]).toContain('Falta: S/ 4,800.00');
    await userEvent.click(screen.getByTestId('btn-presto-mas'));
    await userEvent.type(screen.getByTestId('monto-deuda'), '200');
    await userEvent.click(screen.getByTestId('btn-guardar-prestamo'));
    await waitFor(() => expect(calls.at(-1)).toMatchObject({ method: 'POST', body: { kind: 'loan', cents: 20_000 } }));
  });
});

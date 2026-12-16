import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { colaDeArchivosWeb } from '../colaDeArchivosWeb';
import { avisarTarjeta } from '@lilachat/shared';
import { DebtsPanel } from './DebtsPanel';
import { forgetDebts } from './debtStore';
import { debtOf, jsonResponse, settledDebt } from './debtsTestKit';
import { NewDebtDialog } from './NewDebtDialog';

beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-12-10T15:00:00.000Z'), toFake: ['Date'] }));
afterEach(() => {
  forgetDebts();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const serve = (...responses: (() => Response)[]) => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => (responses.length > 1 ? responses.shift()! : responses[0]!)());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('«Deudas»', () => {
  const open = () => {
    const handlers = { onNew: vi.fn(), onOpenChat: vi.fn() };
    const view = render(<DebtsPanel jwt="t" version="n1" {...handlers} />);
    return { ...handlers, ...view };
  };

  it('totals what I owe by currency and opens the chat of a debt', async () => {
    const carla = debtOf({ id: 'd2', chatId: 'n2', person: 'Carla (prima)', currency: 'USD', plan: { monthlyCents: 5_000, dueDay: 5 }, movements: [{ id: 'a', kind: 'loan', cents: 100_000, day: '2026-11-01' }] });
    serve(() => jsonResponse({ debts: [debtOf(), carla, { ...settledDebt(), id: 'd3' }, debtOf({ id: 'd4', direction: 'owed', person: 'Ana' })] }));
    const { onOpenChat } = open();
    expect(await screen.findByTestId('total-deudas')).toHaveTextContent('Debo en totalS/ 4,800.001 deudaUS$ 1,000.001 deuda');
    expect(screen.getByTestId('deuda-d2')).toHaveTextContent('Venció el 5 de diciembre');
    expect(screen.queryByTestId('deuda-d3')).toBeNull();
    await userEvent.click(screen.getByTestId('btn-pagadas'));
    expect(screen.getByTestId('deuda-d3')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('deudas-owed'));
    expect(screen.getByTestId('deuda-d4')).toHaveTextContent('Ana');
    await userEvent.click(screen.getByTestId('deudas-owe'));
    await userEvent.click(screen.getByTestId('deuda-d2'));
    expect(onOpenChat).toHaveBeenCalledWith('n2');
  });

  it('empty offers «Nueva deuda»', async () => {
    serve(() => jsonResponse({ debts: [] }));
    const { onNew } = open();
    expect(screen.getByTestId('deudas-cargando')).toBeInTheDocument();
    await userEvent.click(await screen.findByTestId('btn-nueva-deuda-vacio'));
    expect(onNew).toHaveBeenCalled();
  });

  it('a payment made elsewhere and a new debt arrive without a skeleton', async () => {
    const paid = debtOf({ movements: [...debtOf().movements, { id: 'p9', kind: 'payment', cents: 60_000, day: '2026-12-10' }] });
    serve(() => jsonResponse({ debts: [debtOf()] }), () => jsonResponse({ debts: [paid] }), () => jsonResponse({ debts: [paid, debtOf({ id: 'd5', person: 'Ana' })] }));
    const { rerender, onNew, onOpenChat } = open();
    expect(await screen.findByTestId('deuda-d1')).toHaveTextContent('S/ 4,800.00');
    avisarTarjeta({ tipo: 'deuda', id: 'd1' });
    await waitFor(() => expect(screen.getByTestId('deuda-d1')).toHaveTextContent('S/ 4,200.00'));
    rerender(<DebtsPanel jwt="t" version="n1 n5" onNew={onNew} onOpenChat={onOpenChat} />);
    expect(screen.queryByTestId('deudas-cargando')).toBeNull();
    expect(await screen.findByTestId('deuda-d5')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('btn-nueva-deuda-panel'));
    expect(onNew).toHaveBeenCalled();
  });

  it('a failed read offers «Reintentar»', async () => {
    serve(() => jsonResponse({ message: 'Se cayó.' }, 500), () => jsonResponse({ debts: [debtOf()] }));
    open();
    expect(await screen.findByTestId('deudas-con-fallo')).toHaveTextContent('Se cayó.');
    await userEvent.click(screen.getByTestId('btn-reintentar-deudas'));
    expect(await screen.findByTestId('deuda-d1')).toBeInTheDocument();
  });
});

describe('«Nueva deuda»', () => {
  const open = () => {
    const handlers = { onClose: vi.fn(), onCreated: vi.fn(), onNotice: vi.fn() };
    render(<NewDebtDialog jwt="t" {...handlers} />);
    return handlers;
  };
  const save = () => userEvent.click(screen.getByTestId('btn-guardar-deuda'));

  it('waits for how much and with whom, and then says what is missing', async () => {
    const fetchMock = serve(() => jsonResponse({ debt: debtOf() }));
    open();
    expect(screen.getByTestId('btn-guardar-deuda')).toBeDisabled();
    await userEvent.type(screen.getByTestId('monto-deuda'), '6000');
    expect(screen.getByTestId('btn-guardar-deuda')).toBeDisabled();
    await userEvent.type(screen.getByTestId('monto-deuda'), '{Enter}');
    expect(screen.getByTestId('error-deuda')).toHaveTextContent('Escribe con quién es la deuda.');
    await userEvent.type(screen.getByTestId('persona-deuda'), 'Luis');
    expect(screen.getByTestId('termina-en')).toHaveTextContent('Escribe la cuota para ver cuándo termina.');
    await save();
    expect(screen.getByTestId('error-deuda')).toHaveTextContent('Escribe la cuota de cada mes.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('an amount that is not one keeps the button on and says it', async () => {
    serve(() => jsonResponse({ debt: debtOf() }));
    open();
    await userEvent.type(screen.getByTestId('monto-deuda'), '999999999999');
    await userEvent.type(screen.getByTestId('persona-deuda'), 'Luis');
    await save();
    expect(screen.getByTestId('error-deuda')).toHaveTextContent('Escribe cuánto.');
    expect(screen.getByTestId('monto-deuda')).toBeInvalid();
  });

  it('creates it, sends its proof as an answer to the loan and opens its chat; a retry keeps the key', async () => {
    const enqueue = vi.spyOn(colaDeArchivosWeb, 'encolar').mockResolvedValue(undefined);
    const fetchMock = serve(() => jsonResponse({ message: 'Se cayó.' }, 503), () => jsonResponse({ debt: debtOf() }, 201));
    const { onCreated } = open();
    const voucher = new File(['x'], 'voucher.pdf', { type: 'application/pdf' });
    await userEvent.type(screen.getByTestId('persona-deuda'), 'Luis (hermano)');
    await userEvent.type(screen.getByTestId('monto-deuda'), '6000');
    await userEvent.type(screen.getByTestId('cuota-mensual'), '600');
    expect(screen.getByTestId('termina-en')).toHaveTextContent('10 cuotas. Termina el 10 de octubre de 2027.');
    await userEvent.upload(screen.getByTestId('input-comprobante-archivo'), voucher);
    await save();
    expect(await screen.findByTestId('error-deuda')).toHaveTextContent('Se cayó.');
    await save();
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('n1'));
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    expect(bodies[0]).toMatchObject({ person: 'Luis (hermano)', direction: 'owe', currency: 'PEN', cents: 600_000, day: '2026-12-10', plan: { monthlyCents: 60_000, dueDay: 10 }, remind: true });
    expect(bodies[1]!.clientKey).toBe(bodies[0]!.clientKey);
    expect(enqueue).toHaveBeenCalledWith('n1', voucher, { target: { replyToSeq: 1 } });
  });

  it('without a monthly plan it sends none and does not ring', async () => {
    const fetchMock = serve(() => jsonResponse({ debt: debtOf() }, 201));
    open();
    await userEvent.type(screen.getByTestId('persona-deuda'), 'Ana');
    await userEvent.type(screen.getByTestId('monto-deuda'), '50');
    await userEvent.click(screen.getByTestId('sentido-owed'));
    await userEvent.click(screen.getByTestId('interruptor-cuota'));
    await save();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ direction: 'owed', remind: false });
    expect(body).not.toHaveProperty('plan');
  });
});

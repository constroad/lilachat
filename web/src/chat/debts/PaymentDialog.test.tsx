import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Debt } from '@lilachat/shared';
import { colaDeArchivosWeb } from '../colaDeArchivosWeb';
import { forgetDebts } from './debtStore';
import { debtOf, jsonResponse } from './debtsTestKit';
import { PaymentDialog } from './PaymentDialog';

type Sent = { url: string; method?: string; body: Record<string, unknown> };
let sent: Sent[] = [];
let answers: (() => Response | Promise<Response>)[] = [];
const PAID_SEQ = 12;

/** The debt once the payment is in it, with its card already in the chat. */
const paid = (cents: number, day = '2026-12-10', note?: string): Debt => debtOf({ movements: [...debtOf().movements, { id: 'new', kind: 'payment', cents, day, seq: PAID_SEQ, ...(note ? { note } : {}) }] });

// jsdom has no object URLs (the thumbnail of a chosen photo); set once, so unmounting still finds them.
Object.assign(URL, { createObjectURL: () => 'blob:proof', revokeObjectURL: () => undefined });

beforeEach(() => {
  sent = [];
  answers = [];
  vi.useFakeTimers({ now: new Date('2026-12-10T15:00:00.000Z'), toFake: ['Date'] });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    sent.push({ url, method: init?.method, body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
    return (answers.shift() ?? (() => jsonResponse({ debt: paid(60_000) }, 201)))();
  }));
});

afterEach(() => {
  forgetDebts();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(props: Partial<Parameters<typeof PaymentDialog>[0]> = {}) {
  const handlers = { onClose: vi.fn(), onSaved: vi.fn(), onNotice: vi.fn() };
  render(<PaymentDialog debt={debtOf()} jwt="t" {...handlers} {...props} />);
  return handlers;
}

const amount = () => screen.getByTestId<HTMLInputElement>('monto-deuda');
const save = () => userEvent.click(screen.getByTestId('btn-guardar-pago'));
const typeAmount = async (text: string) => {
  await userEvent.clear(amount());
  await userEvent.type(amount(), text);
};
const screenshot = () => new File(['png'], 'captura.png', { type: 'image/png' });

describe('registering a payment', () => {
  it('starts on what the instalment asks for and says what would be left', () => {
    open();
    expect(amount().value).toBe('600.00');
    expect(screen.getByTestId('deuda-subtitulo')).toHaveTextContent('A Luis (hermano) · me falta S/ 4,800.00');
    expect(screen.getByTestId('despues-del-pago')).toHaveTextContent('Después de este pago te faltarán S/ 4,200.00');
    expect(screen.getByText('Hoy')).toBeInTheDocument();
  });

  it('without a plan it starts on all that is left', () => {
    open({ debt: debtOf({ plan: undefined }) });
    expect(amount().value).toBe('4,800.00');
    expect(screen.queryByTestId('chip-cuota')).toBeNull();
  });

  it('«Todo» pays what is left', async () => {
    open();
    await userEvent.click(screen.getByTestId('chip-todo'));
    expect(amount().value).toBe('4,800.00');
    expect(screen.getByTestId('despues-del-pago')).toHaveTextContent('Con este pago terminas la deuda');
  });

  it('more than what is left is said while it is typed, and is not sent', async () => {
    open();
    await typeAmount('5000');
    expect(screen.getByTestId('error-deuda')).toHaveTextContent('Es más de lo que falta: S/ 4,800.00.');
    expect(screen.queryByTestId('despues-del-pago')).toBeNull();
    await save();
    expect(sent).toHaveLength(0);
  });

  it('an empty amount is asked for on save', async () => {
    open();
    await userEvent.clear(amount());
    expect(screen.queryByTestId('error-deuda')).toBeNull();
    await save();
    expect(screen.getByTestId('error-deuda')).toHaveTextContent('Escribe cuánto.');
    expect(sent).toHaveLength(0);
  });

  it('sends the movement and then its files as answers to the new card', async () => {
    const enqueue = vi.spyOn(colaDeArchivosWeb, 'encolar').mockResolvedValue(undefined);
    const { onSaved } = open();
    const pdf = new File(['%PDF'], 'voucher.pdf', { type: 'application/pdf' });
    await userEvent.upload(screen.getByTestId('input-comprobante-archivo'), pdf);
    await userEvent.type(screen.getByTestId('nota-deuda'), '  Yape ');
    expect(enqueue).not.toHaveBeenCalled();
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sent[0]).toMatchObject({ url: '/api/debts/d1/movements', method: 'POST', body: { kind: 'payment', cents: 60_000, day: '2026-12-10', note: 'Yape' } });
    expect(enqueue).toHaveBeenCalledWith('n1', pdf, { target: { replyToSeq: PAID_SEQ } });
  });

  it('a screenshot pasted or dropped anywhere becomes the proof, and can be taken out', async () => {
    open();
    const [pasted, dropped] = [screenshot(), new File(['b'], 'otra.png', { type: 'image/png' })];
    act(() => void fireEvent.paste(amount(), { clipboardData: { files: [pasted] } }));
    expect(screen.getAllByTestId('comprobante-elegido')).toHaveLength(1);
    act(() => void fireEvent.drop(document.body, { dataTransfer: { files: [dropped], types: ['Files'] } }));
    expect(screen.getAllByTestId('comprobante-elegido')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Quitar captura.png' }));
    expect(screen.getByTestId('comprobante-elegido')).toHaveTextContent('otra.png');
  });

  it('«Comprobante» opens its sources and says how many are waiting', async () => {
    open();
    expect(screen.getByTestId('btn-comprobante')).toHaveTextContent('Agregar');
    expect(screen.queryByTestId('btn-comprobante-galeria')).toBeNull();
    await userEvent.click(screen.getByTestId('btn-comprobante'));
    expect(screen.getByTestId('btn-comprobante-galeria')).toBeInTheDocument();
    await userEvent.upload(screen.getByTestId('input-comprobante-galeria'), screenshot());
    expect(screen.getByTestId('btn-comprobante')).toHaveTextContent('1 archivo');
    expect(screen.queryByTestId('btn-comprobante-galeria')).toBeNull();
  });

  it('a failure keeps everything typed, and the retry uses the same key', async () => {
    const enqueue = vi.spyOn(colaDeArchivosWeb, 'encolar').mockResolvedValue(undefined);
    answers = [() => Promise.reject(new TypeError('offline')), () => jsonResponse({ debt: paid(45_000, '2026-12-10', 'Yape') })];
    const { onSaved } = open();
    await typeAmount('450');
    await userEvent.type(screen.getByTestId('nota-deuda'), 'Yape');
    await userEvent.upload(screen.getByTestId('input-comprobante-galeria'), screenshot());
    await save();
    expect(await screen.findByTestId('error-deuda')).toHaveTextContent('Sin conexión. Revisa tu internet.');
    expect(amount().value).toBe('450.00');
    expect(screen.getByTestId<HTMLInputElement>('nota-deuda').value).toBe('Yape');
    expect(screen.getAllByTestId('comprobante-elegido')).toHaveLength(1);
    expect(enqueue).not.toHaveBeenCalled();
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.clientKey).toBe(sent[0]!.body.clientKey);
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it('when the first try was saved but its answer was lost, a corrected amount is what stays', async () => {
    answers = [() => Promise.reject(new TypeError('cut')), () => jsonResponse({ debt: paid(60_000) }), () => jsonResponse({ debt: paid(50_000) })];
    const { onSaved } = open();
    await save();
    await screen.findByTestId('error-deuda');
    await typeAmount('500');
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sent[2]).toMatchObject({ url: '/api/debts/d1/movements/new', method: 'PATCH', body: { cents: 50_000 } });
  });

  it('the payment already saved by a lost answer does not block its own retry', async () => {
    answers = [() => Promise.reject(new TypeError('cut')), () => jsonResponse({ debt: paid(480_000) })];
    const handlers = { onClose: vi.fn(), onSaved: vi.fn(), onNotice: vi.fn() };
    const { rerender } = render(<PaymentDialog debt={debtOf()} jwt="t" {...handlers} />);
    await userEvent.click(screen.getByTestId('chip-todo'));
    await save();
    await screen.findByTestId('error-deuda');
    rerender(<PaymentDialog debt={paid(480_000)} jwt="t" {...handlers} />);
    await save();
    await waitFor(() => expect(handlers.onSaved).toHaveBeenCalledTimes(1));
  });

  it('«Registrar como pago» sends the file of the chat as its proof', async () => {
    const { onSaved } = open({ proof: { seq: 7, kind: 'image', name: 'yape.jpg', url: 'https://files.test/y.jpg' } });
    expect(screen.getByTestId('comprobante-del-chat')).toHaveTextContent('yape.jpg');
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent[0]!.body.proofSeqs).toEqual([7]);
  });

  it('when they owe me, it speaks of them', () => {
    open({ debt: debtOf({ direction: 'owed' }) });
    expect(screen.getByTestId('deuda-subtitulo')).toHaveTextContent('De Luis (hermano) · le falta S/ 4,800.00');
    expect(screen.getByTestId('despues-del-pago')).toHaveTextContent('Después de este pago le faltarán S/ 4,200.00');
  });
});

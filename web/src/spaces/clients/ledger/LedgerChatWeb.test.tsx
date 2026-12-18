import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFormQueueStart } from '../../../chat/commands/offline/formQueueStore';
import { LedgerChatWeb } from './LedgerChatWeb';

/** José 18/12: Obrix in a service's «Cuenta»: the advance and the expense, said or written, with the voucher; a yes writes. */
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-1' };
const service = { id: 's1srv', name: 'Asfaltado Av. Los Álamos', isCredit: false };
const SERVICES = [{ const: 's1srv', title: 'Asfaltado Av. Los Álamos' }];
const paymentForm = { id: 'registrar_pago', title: 'Registrar un pago', schema: { type: 'object', required: ['servicioId', 'fecha', 'monto', 'voucherUrl'], properties: { servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICES }, fecha: { type: 'string', format: 'date', title: 'Fecha' }, monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 }, metodo: { type: 'string', title: 'Método' }, referencia: { type: 'string', title: 'Operación' }, nota: { type: 'string', title: 'Nota' }, voucherUrl: { type: 'array', title: 'Voucher', 'x-input': 'photo', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 1 } } } };
const expenseForm = { id: 'registrar_gasto', title: 'Registrar un gasto', schema: { type: 'object', required: ['deQue', 'servicioId', 'monto', 'descripcion', 'fotos'], properties: { deQue: { type: 'string', enum: ['proyecto', 'servicio'], title: 'De qué' }, estado: { type: 'string', enum: ['pagado', 'por_pagar'], title: 'Estado' }, servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICES }, monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 }, fecha: { type: 'string', format: 'date', title: 'Fecha' }, descripcion: { type: 'string', title: 'Descripción', maxLength: 120 }, fotos: { type: 'array', title: 'Comprobante', 'x-input': 'photo', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 6 } } } };

type Sent = { url: string; body: Record<string, unknown> | null };
let sent: Sent[] = [];
let groups: object[] = [];
const READ = { kind: 'voucher', voucher: { amount: 5000, date: '2026-12-18', method: 'Transferencia', reference: '004512' } };
const DONE = { status: 200, body: { commandId: 'c1', appId: 'p1', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Pago registrado: S/ 5,000.00' } } };
let reading: unknown = READ;
let submitReply: { status: number; body: unknown } = DONE;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function Signed({ children }: { children: ReactNode }) {
  useFormQueueStart(target.jwt, 'u1');
  return children;
}
const show = (onSaved = vi.fn()) => render(<Signed><LedgerChatWeb target={target} service={service} onSaved={onSaved} /></Signed>);
const say = (text: string) => {
  fireEvent.change(screen.getByTestId('obrix-cuenta-entrada'), { target: { value: text } });
  fireEvent.click(screen.getByTestId('obrix-cuenta-enviar'));
};
const photo = (name = 'voucher.jpg') => fireEvent.change(screen.getByTestId('obrix-cuenta-archivo'), { target: { files: [new File(['x'], name, { type: 'image/jpeg' })] } });
const obrix = () => screen.queryAllByTestId('obrix-cuenta-obrix').map((line) => line.textContent);

beforeEach(() => {
  sent = [];
  reading = READ;
  submitReply = DONE;
  groups = [{ appId: 'p1', appName: 'Portal', commands: [], shortcuts: [{ key: 'registrar_pago', name: 'Registrar pago' }, { key: 'registrar_gasto', name: 'Registrar gasto' }] }];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:v', revokeObjectURL: () => undefined }));
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    sent.push({ url: String(url), body });
    if (String(url).includes('/commands?place=space')) return json(200, { groups });
    if (String(url).endsWith('/shortcuts')) return json(200, { commandId: body?.shortcut === 'registrar_gasto' ? 'c2' : 'c1', appId: 'p1', appName: 'Portal', outcome: 'form', response: { responseType: 'ephemeral', form: body?.shortcut === 'registrar_gasto' ? expenseForm : paymentForm } });
    if (String(url).endsWith('/files')) return json(201, { fileId: 'f1' });
    if (String(url).endsWith('/read')) return json(200, { reading });
    if (String(url).endsWith('/form')) return json(submitReply.status, submitReply.body);
    return json(404, {});
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('Obrix in «Cuenta» of a service', () => {
  it('an advance: says it, sends the voucher, confirms, and writes with Portal\'s form, only after the yes', async () => {
    const onSaved = vi.fn();
    show(onSaved);
    await screen.findByTestId('chat-obrix-cuenta');
    say('Adelanto del cliente, segunda armada');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    photo();
    await waitFor(() => expect(obrix().at(-1)).toBe('Leí S/ 5,000.00 del 18 de diciembre, transferencia, operación 0 0 4 5 1 2. Lo registro como adelanto: segunda armada. ¿Lo registro?'));
    // Nothing is written until the yes.
    expect(sent.some((call) => call.url.endsWith('/form'))).toBe(false);
    const shortcut = sent.find((call) => call.url.endsWith('/shortcuts'))!;
    expect(shortcut.body).toMatchObject({ app_id: 'p1', shortcut: 'registrar_pago', values: { servicioId: 's1srv' } });
    say('Sí, regístralo');
    await waitFor(() => expect(obrix().at(-1)).toBe('Listo, registrado. ¿Algo más?'));
    const form = sent.find((call) => call.url.endsWith('/form'))!;
    expect(form.url).toContain('/commands/c1/form');
    expect(form.body).toMatchObject({ values: { servicioId: 's1srv', monto: 5000, fecha: '2026-12-18', metodo: 'Transferencia', referencia: '004512', nota: 'Segunda armada', voucherUrl: ['f1'] } });
    expect(onSaved).toHaveBeenCalledTimes(1);
    // The success page of Portal's form does not cover the conversation (or the voice): Obrix says it was registered.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Pago registrado: S/ 5,000.00')).not.toBeInTheDocument();
  });

  it('an expense to be returned is «por pagar»; the voucher is read in the form of the expense', async () => {
    reading = { kind: 'voucher', voucher: { amount: 180, date: '2026-12-18' } };
    show();
    await screen.findByTestId('chat-obrix-cuenta');
    say('Gasto reembolsable, combustible de la camioneta, lo pagué yo');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    photo('boleta.jpg');
    await waitFor(() => expect(obrix().at(-1)).toContain('Lo registro como gasto reembolsable a tu nombre: combustible de la camioneta. ¿Lo registro?'));
    say('Sí');
    await waitFor(() => expect(sent.some((call) => call.url.endsWith('/form'))).toBe(true));
    expect(sent.find((call) => call.url.endsWith('/shortcuts'))!.body).toMatchObject({ shortcut: 'registrar_gasto' });
    expect(sent.find((call) => call.url.endsWith('/form'))!.body).toMatchObject({ values: { deQue: 'servicio', estado: 'por_pagar', monto: 180, descripcion: 'Combustible de la camioneta', fotos: ['f1'] } });
  });

  it('a voucher that is not read asks the amount; a correction by voice changes it before the yes', async () => {
    reading = null;
    show();
    await screen.findByTestId('chat-obrix-cuenta');
    say('Adelanto del cliente');
    await waitFor(() => expect(obrix()).toHaveLength(1));
    photo();
    await waitFor(() => expect(obrix().at(-1)).toBe('¿De cuánto es?'));
    say('Son 4,500 soles');
    await waitFor(() => expect(obrix().at(-1)).toContain('S/ 4,500.00'));
    say('Sí');
    await waitFor(() => expect(sent.find((call) => call.url.endsWith('/form'))?.body).toMatchObject({ values: { monto: 4500 } }));
  });

  it('Portal refusing it keeps the draft and says why', async () => {
    submitReply = { status: 422, body: { message: 'El monto supera lo permitido.', errors: { monto: 'El monto supera lo permitido.' } } };
    show();
    await screen.findByTestId('chat-obrix-cuenta');
    say('Adelanto del cliente');
    await waitFor(() => expect(obrix()).toHaveLength(1));
    photo();
    await waitFor(() => expect(obrix().at(-1)).toContain('¿Lo registro?'));
    say('Sí');
    await waitFor(() => expect(obrix().at(-1)).toContain('No se pudo registrar'));
    expect(screen.getByTestId('obrix-cuenta-enviar')).toBeInTheDocument();
  });

  it('with the expense off it says so, and only the payment is offered', async () => {
    groups = [{ appId: 'p1', appName: 'Portal', commands: [], shortcuts: [{ key: 'registrar_pago', name: 'Registrar pago' }] }];
    show();
    await screen.findByTestId('chat-obrix-cuenta');
    say('Gasto de peaje');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    photo();
    await waitFor(() => expect(obrix().at(-1)).toBe('Los gastos no están activos en este espacio. Puedo registrar el adelanto del cliente.'));
  });

  it('is not drawn for who may run neither action', async () => {
    groups = [];
    show();
    await waitFor(() => expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.some(([url]) => String(url).includes('/commands?place=space'))).toBe(true));
    expect(screen.queryByTestId('chat-obrix-cuenta')).toBeNull();
  });

  it('the microphone is only for where the assistant is on', async () => {
    show();
    await screen.findByTestId('chat-obrix-cuenta');
    expect(screen.queryByTestId('obrix-cuenta-hablar')).toBeNull();
  });
});

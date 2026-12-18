import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingForTest } from '../../../chat/camera/cameraRequests';
import { useFormQueueStart } from '../../../chat/commands/offline/formQueueStore';
import { RegisterWithObrixWeb } from './RegisterWithObrixWeb';

/**
 * José 18/12: Obrix in a service's «Cuenta»: the advance and the expense, said or written, with the voucher; a yes writes.
 * The chat is a window that «Registrar con Obrix» opens over the service (prototype `svcchat`): a header, the thread that
 * scrolls, and the writing bar pinned at its foot.
 */
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-1' };
const service = { id: 's1srv', name: 'Asfaltado Av. Los Álamos', isCredit: false };
const SERVICES = [{ const: 's1srv', title: 'Asfaltado Av. Los Álamos' }];
const paymentFormOf = (bank: boolean) => ({ id: 'registrar_pago', title: 'Registrar un pago', schema: { type: 'object', required: ['servicioId', 'fecha', 'monto', 'voucherUrl', ...(bank ? ['banco'] : [])], properties: { ...(bank ? { banco: { type: 'string', title: 'Banco' } } : {}), servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICES }, fecha: { type: 'string', format: 'date', title: 'Fecha' }, monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 }, metodo: { type: 'string', title: 'Método' }, referencia: { type: 'string', title: 'Operación' }, nota: { type: 'string', title: 'Nota' }, voucherUrl: { type: 'array', title: 'Voucher', 'x-input': 'photo', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 1 } } } });
const expenseForm = { id: 'registrar_gasto', title: 'Registrar un gasto', schema: { type: 'object', required: ['deQue', 'servicioId', 'monto', 'descripcion', 'fotos'], properties: { deQue: { type: 'string', enum: ['proyecto', 'servicio'], title: 'De qué' }, estado: { type: 'string', enum: ['pagado', 'por_pagar'], title: 'Estado' }, servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICES }, monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 }, fecha: { type: 'string', format: 'date', title: 'Fecha' }, descripcion: { type: 'string', title: 'Descripción', maxLength: 120 }, fotos: { type: 'array', title: 'Comprobante', 'x-input': 'photo', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 6 } } } };

type Sent = { url: string; body: Record<string, unknown> | null };
let sent: Sent[] = [];
let groups: object[] = [];
const READ = { kind: 'voucher', voucher: { amount: 5000, date: '2026-12-18', method: 'Transferencia', reference: '004512' } };
const DONE = { status: 200, body: { commandId: 'c1', appId: 'p1', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Pago registrado: S/ 5,000.00' } } };
let reading: unknown = READ;
/** The payment's form asks for a field that Obrix cannot fill: it has to be completed in Portal's own form. */
let asksBank = false;
let submitReply: { status: number; body: unknown } = DONE;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function Signed({ children }: { children: ReactNode }) {
  useFormQueueStart(target.jwt, 'u1');
  return children;
}
const page = (onSaved = vi.fn()) => render(<Signed><RegisterWithObrixWeb target={target} service={service} onSaved={onSaved} /></Signed>);
/** The page with its button, and the window opened through it. */
const show = async (onSaved = vi.fn()) => {
  page(onSaved);
  fireEvent.click(await screen.findByTestId('registrar-con-obrix'));
  await screen.findByTestId('chat-obrix-cuenta');
};
const close = () => fireEvent.click(screen.getByTestId('obrix-cuenta-cerrar'));
const say = (text: string) => {
  fireEvent.change(screen.getByTestId('obrix-cuenta-entrada'), { target: { value: text } });
  fireEvent.click(screen.getByTestId('obrix-cuenta-enviar'));
};
const photo = (name = 'voucher.jpg') => fireEvent.change(screen.getByTestId('obrix-cuenta-archivo'), { target: { files: [new File(['x'], name, { type: 'image/jpeg' })] } });
const obrix = () => screen.queryAllByTestId('obrix-cuenta-obrix').map((line) => line.textContent);

beforeEach(() => {
  sent = [];
  reading = READ;
  asksBank = false;
  submitReply = DONE;
  groups = [{ appId: 'p1', appName: 'Portal', commands: [], shortcuts: [{ key: 'registrar_pago', name: 'Registrar pago' }, { key: 'registrar_gasto', name: 'Registrar gasto' }] }];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:v', revokeObjectURL: () => undefined }));
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    sent.push({ url: String(url), body });
    if (String(url).includes('/commands?place=space')) return json(200, { groups });
    if (String(url).endsWith('/shortcuts')) return json(200, { commandId: body?.shortcut === 'registrar_gasto' ? 'c2' : 'c1', appId: 'p1', appName: 'Portal', outcome: 'form', response: { responseType: 'ephemeral', form: body?.shortcut === 'registrar_gasto' ? expenseForm : paymentFormOf(asksBank) } });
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
    await show(onSaved);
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
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.queryByTestId('formulario-registrar_pago')).toBeNull();
    expect(screen.queryByText('Pago registrado: S/ 5,000.00')).not.toBeInTheDocument();
  });

  it('an expense to be returned is «por pagar»; the voucher is read in the form of the expense', async () => {
    reading = { kind: 'voucher', voucher: { amount: 180, date: '2026-12-18' } };
    await show();
    say('Gasto reembolsable, combustible de la camioneta, lo pagué yo');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    photo('boleta.jpg');
    await waitFor(() => expect(obrix().at(-1)).toContain('Lo registro como gasto reembolsable a tu nombre: combustible de la camioneta. ¿Lo registro?'));
    say('Sí');
    await waitFor(() => expect(sent.some((call) => call.url.endsWith('/form'))).toBe(true));
    expect(sent.find((call) => call.url.endsWith('/shortcuts'))!.body).toMatchObject({ shortcut: 'registrar_gasto' });
    expect(sent.find((call) => call.url.endsWith('/form'))!.body).toMatchObject({ values: { deQue: 'servicio', estado: 'por_pagar', monto: 180, descripcion: 'Combustible de la camioneta', fotos: ['f1'] } });
  });

  it('a voucher that is not read says so and asks the amount; what is said is «Anoté», never «Leí»', async () => {
    reading = null;
    await show();
    say('Adelanto del cliente');
    await waitFor(() => expect(obrix()).toHaveLength(1));
    photo();
    await waitFor(() => expect(obrix().at(-1)).toBe('No pude leer el voucher. Dime el monto y la fecha.'));
    say('Son 4,500 soles');
    await waitFor(() => expect(obrix().at(-1)).toContain('Anoté S/ 4,500.00'));
    say('Sí');
    await waitFor(() => expect(sent.find((call) => call.url.endsWith('/form'))?.body).toMatchObject({ values: { monto: 4500 } }));
  });

  it('Portal refusing it keeps the draft and says why', async () => {
    submitReply = { status: 422, body: { message: 'El monto supera lo permitido.', errors: { monto: 'El monto supera lo permitido.' } } };
    await show();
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
    await show();
    say('Gasto de peaje');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    photo();
    await waitFor(() => expect(obrix().at(-1)).toBe('Los gastos no están activos en este espacio. Puedo registrar el adelanto del cliente.'));
  });

  it('the button is only for who may run the payment or the expense, and the chat is not made until it is tapped', async () => {
    groups = [];
    page();
    await waitFor(() => expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.some(([url]) => String(url).includes('/commands?place=space'))).toBe(true));
    expect(screen.queryByTestId('registrar-con-obrix')).toBeNull();
    expect(screen.queryByTestId('chat-obrix-cuenta')).toBeNull();
  });

  it('with an action on, the button waits at the foot of the page and the chat is not open yet', async () => {
    page();
    const button = await screen.findByTestId('registrar-con-obrix');
    expect(button).toHaveTextContent('Registrar con Obrix');
    expect(button.className).toContain('sticky');
    expect(screen.queryByTestId('chat-obrix-cuenta')).toBeNull();
  });

  it('the microphone is only for where the assistant is on', async () => {
    await show();
    expect(screen.queryByTestId('obrix-cuenta-hablar')).toBeNull();
  });
});

describe('the window of Obrix over the service', () => {
  it('opens as a dialog with Obrix, who sees it and the service; it is closed by the X, with the focus back on the button', async () => {
    page();
    const button = await screen.findByTestId('registrar-con-obrix');
    fireEvent.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Obrix' });
    expect(dialog).toHaveTextContent('Solo tú lo ves · Asfaltado Av. Los Álamos');
    expect(dialog).toHaveTextContent('Solo tú ves esta conversación. El equipo ve el movimiento en Pagos y Gastos.');
    expect(screen.getByRole('button', { name: 'Cerrar el chat' })).toBe(screen.getByTestId('obrix-cuenta-cerrar'));
    // The writing bar is ready.
    expect(screen.getByTestId('obrix-cuenta-entrada')).toHaveFocus();
    close();
    expect(screen.queryByTestId('chat-obrix-cuenta')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('Escape closes it too, and what was said is gone when it opens again', async () => {
    await show();
    say('Adelanto del cliente');
    await waitFor(() => expect(obrix()).toHaveLength(1));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('chat-obrix-cuenta')).toBeNull();
    fireEvent.click(screen.getByTestId('registrar-con-obrix'));
    await screen.findByTestId('chat-obrix-cuenta');
    expect(screen.queryAllByTestId('obrix-cuenta-mio')).toHaveLength(0);
    expect(screen.getByTestId('obrix-cuenta-bienvenida')).toBeInTheDocument();
  });

  it('a tap on the scrim closes it, a tap inside does not', async () => {
    await show();
    fireEvent.click(screen.getByTestId('obrix-cuenta-lineas'));
    expect(screen.getByTestId('chat-obrix-cuenta')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('dialog', { name: 'Obrix' }).parentElement!);
    expect(screen.queryByTestId('chat-obrix-cuenta')).toBeNull();
  });

  it('opens with Obrix\'s welcome and the examples, and both go once the person speaks', async () => {
    await show();
    expect(screen.getByTestId('obrix-cuenta-bienvenida')).toHaveTextContent('Dime si es un adelanto del cliente o un gasto de este servicio, y manda la foto del voucher. Lo leo y te pregunto antes de registrarlo.');
    expect(within(screen.getByTestId('obrix-cuenta-sugerencias')).getAllByRole('button').map((chip) => chip.textContent)).toEqual(['Adelanto del cliente', 'Gasto reembolsable', 'Compra de insumos']);
    fireEvent.click(screen.getByRole('button', { name: 'Gasto reembolsable' }));
    expect(screen.getByTestId('obrix-cuenta-entrada')).toHaveValue('Gasto reembolsable: ');
    say('Gasto de peaje');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    expect(screen.queryByTestId('obrix-cuenta-bienvenida')).toBeNull();
    expect(screen.queryByTestId('obrix-cuenta-sugerencias')).toBeNull();
  });

  it('the writing bar is pinned under the thread: «+», the text with its camera, and the button of the round', async () => {
    await show();
    const thread = screen.getByTestId('obrix-cuenta-lineas');
    const entry = screen.getByTestId('obrix-cuenta-entrada');
    expect(entry).toHaveAttribute('placeholder', 'Adelanto o gasto…');
    for (const control of [entry, screen.getByTestId('obrix-cuenta-adjuntar'), screen.getByTestId('obrix-cuenta-camara'), screen.getByTestId('obrix-cuenta-enviar')]) expect(thread).not.toContainElement(control);
    expect(screen.getByTestId('obrix-cuenta-adjuntar')).toHaveAccessibleName('Adjuntar el voucher');
    expect(screen.getByTestId('obrix-cuenta-camara')).toHaveAccessibleName('Tomar la foto del voucher');
    // The camera is the app's own door (`openWebCamera`), not a second «capture» input.
    expect(screen.getByTestId('obrix-cuenta-archivo')).not.toHaveAttribute('capture');
    expect(screen.queryByTestId('obrix-cuenta-camara-archivo')).toBeNull();
    // Nothing to send yet.
    expect(screen.getByTestId('obrix-cuenta-enviar')).toBeDisabled();
  });

  it('on a computer the camera button opens the file picker, as there is no live camera to shoot', async () => {
    await show();
    const click = vi.spyOn(screen.getByTestId('obrix-cuenta-archivo') as HTMLInputElement, 'click');
    fireEvent.click(screen.getByTestId('obrix-cuenta-camara'));
    expect(click).toHaveBeenCalledTimes(1);
    expect(pendingForTest()).toBeNull();
  });

  it('on a phone the camera button opens Lilachat\'s camera and what it shoots goes as the voucher', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      await show();
      say('Adelanto del cliente');
      await waitFor(() => expect(obrix()).toHaveLength(1));
      fireEvent.click(screen.getByTestId('obrix-cuenta-camara'));
      expect(pendingForTest()?.title).toBe('Voucher');
      pendingForTest()!.finish(new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
      await waitFor(() => expect(obrix().at(-1)).toContain('¿Lo registro?'));
      expect(screen.getByAltText('Voucher')).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(navigator, 'mediaDevices');
    }
  });

  it('what was written stays in the thread as a card: the advance goes to «Pagos»', async () => {
    await show();
    say('Adelanto del cliente, segunda armada');
    await waitFor(() => expect(obrix()).toHaveLength(1));
    photo();
    await waitFor(() => expect(obrix().at(-1)).toContain('¿Lo registro?'));
    expect(screen.queryByTestId('obrix-cuenta-tarjeta')).toBeNull();
    say('Sí');
    const card = await screen.findByTestId('obrix-cuenta-tarjeta');
    expect(card).toHaveTextContent('Adelanto registrado');
    expect(card).toHaveTextContent('+ S/ 5,000.00');
    expect(card).toHaveTextContent('Transferencia');
    expect(card).toHaveTextContent(/queda en Pagos$/);
    expect(card.querySelector('time')?.textContent).toMatch(/^\d{1,2}:\d{2}/);
    // What Obrix says after it is still her line.
    await waitFor(() => expect(obrix().at(-1)).toBe('Listo, registrado. ¿Algo más?'));
  });

  it('an expense to be returned leaves its card in «Gastos», marked «por devolver»', async () => {
    reading = { kind: 'voucher', voucher: { amount: 180, date: '2026-12-18' } };
    await show();
    say('Gasto reembolsable, combustible de la camioneta, lo pagué yo');
    await waitFor(() => expect(obrix()).toHaveLength(1));
    photo('boleta.jpg');
    await waitFor(() => expect(obrix().at(-1)).toContain('¿Lo registro?'));
    say('Sí');
    const card = await screen.findByTestId('obrix-cuenta-tarjeta');
    expect(card).toHaveTextContent('Gasto por devolver registrado');
    expect(card).toHaveTextContent('S/ 180.00');
    expect(card).toHaveTextContent('por devolver');
    expect(card).toHaveTextContent('Combustible de la camioneta');
    expect(card).toHaveTextContent(/queda en Gastos$/);
  });

  it('Portal\'s own form opens over the window, and Escape closes the form first and only it', async () => {
    asksBank = true;
    await show();
    say('Adelanto del cliente');
    await waitFor(() => expect(obrix()).toHaveLength(1));
    photo();
    await waitFor(() => expect(obrix().at(-1)).toContain('¿Lo registro?'));
    say('Sí');
    const form = await screen.findByTestId('formulario-registrar_pago');
    // It is drawn after the window, so it is above it.
    const chat = screen.getByRole('dialog', { name: 'Obrix' });
    expect(chat.parentElement!.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chat.parentElement!.contains(form)).toBe(false);
    expect(obrix().at(-1)).toContain('Complétalo en el formulario');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('formulario-registrar_pago')).toBeNull());
    expect(screen.getByTestId('chat-obrix-cuenta')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('chat-obrix-cuenta')).toBeNull();
  });
});

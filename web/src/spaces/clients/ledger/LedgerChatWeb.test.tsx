import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EstadoDeGrabadora, NotaDeVozGrabada } from '../../../chat/useGrabadoraDeVoz';

/** The recorder, without a microphone: a tap records, and stopping it gives a note of 3 s (or nothing when discarded). */
const recorder = { started: 0, stopped: [] as boolean[] };
vi.mock('../../../chat/useGrabadoraDeVoz', () => ({
  useGrabadoraDeVoz: () => {
    const [estado, setEstado] = useState<EstadoDeGrabadora>({ fase: 'quieta' });
    return {
      estado,
      empezar: async () => (recorder.started += 1, setEstado({ fase: 'grabando', ms: 7000 })),
      terminar: async (cancelar: boolean): Promise<NotaDeVozGrabada | null> => (recorder.stopped.push(cancelar), setEstado({ fase: 'quieta' }), cancelar ? null : { file: new File(['s'], 'n.webm', { type: 'audio/webm' }), ms: 3000, onda: [] }),
      limpiarError: () => undefined,
    };
  },
}));
import { pendingForTest } from '../../../chat/camera/cameraRequests';
import { useFormQueueStart } from '../../../chat/commands/offline/formQueueStore';
import { lilaChats, recordingKinds } from '../../../chat/voice/dictate';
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
/** The space's assistant is on and agentes hears and speaks: the microphone and Obrix's voice are offered. */
let voice = false;
/** What agentes writes from a voice note. */
let heard = '';
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function Signed({ children }: { children: ReactNode }) {
  useFormQueueStart(target.jwt, 'u1');
  return children;
}
const page = (onSaved = vi.fn(), chatId?: string) => render(<Signed><RegisterWithObrixWeb target={target} chatId={chatId} service={service} onSaved={onSaved} /></Signed>);
/** The page with its button, and the window opened through it. */
const show = async (onSaved = vi.fn(), chatId?: string) => {
  page(onSaved, chatId);
  fireEvent.click(await screen.findByTestId('registrar-con-obrix'));
  await screen.findByTestId('chat-obrix-cuenta');
};
const close = () => fireEvent.click(screen.getByTestId('obrix-cuenta-cerrar'));
const say = (text: string) => {
  fireEvent.change(screen.getByTestId('obrix-cuenta-entrada'), { target: { value: text } });
  fireEvent.click(screen.getByTestId('obrix-cuenta-enviar'));
};
const photo = (name = 'voucher.jpg', type = 'image/jpeg') => fireEvent.change(screen.getByTestId('obrix-cuenta-archivo'), { target: { files: [new File(['x'], name, { type })] } });
/** The voucher alone, as one message. */
const sendPhoto = (name?: string) => {
  photo(name);
  fireEvent.click(screen.getByTestId('obrix-cuenta-enviar'));
};
const calls = (end: string) => sent.filter((call) => call.url.endsWith(end));
const obrix = () => screen.queryAllByTestId('obrix-cuenta-obrix').map((line) => line.textContent);

beforeEach(() => {
  sent = [];
  reading = READ;
  asksBank = false;
  submitReply = DONE;
  [voice, heard, recorder.started, recorder.stopped.length] = [false, '', 0, 0];
  recordingKinds.forget();
  lilaChats.forget();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    setTimeout(() => this.onended?.(new Event('ended')), 0);
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  groups = [{ appId: 'p1', appName: 'Portal', commands: [], shortcuts: [{ key: 'registrar_pago', name: 'Registrar pago' }, { key: 'registrar_gasto', name: 'Registrar gasto' }] }];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:v', revokeObjectURL: () => undefined }));
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    sent.push({ url: String(url), body });
    if (voice && String(url).endsWith('/voice/kinds')) return json(200, { kinds: ['audio'], talk: true });
    if (voice && String(url).endsWith('/lila-chat')) return json(200, { chatId: 'lc1', appId: 'lila' });
    if (String(url).endsWith('/voice/transcribe')) return json(200, { text: heard });
    if (String(url).endsWith('/voice/say-line')) return new Response('m4a', { status: 200 });
    if (String(url).includes('/commands?place=space')) return json(200, { groups });
    if (String(url).endsWith('/shortcuts')) return json(200, { commandId: body?.shortcut === 'registrar_gasto' ? 'c2' : 'c1', appId: 'p1', appName: 'Portal', outcome: 'form', response: { responseType: 'ephemeral', form: body?.shortcut === 'registrar_gasto' ? expenseForm : paymentFormOf(asksBank) } });
    if (String(url).endsWith('/files')) return json(201, { fileId: 'f1' });
    if (String(url).endsWith('/read')) return json(200, { reading });
    if (String(url).endsWith('/form')) return json(submitReply.status, submitReply.body);
    return json(404, {});
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Obrix in «Cuenta» of a service', () => {
  it('an advance: says it, sends the voucher, confirms, and writes with Portal\'s form, only after the yes', async () => {
    const onSaved = vi.fn();
    await show(onSaved);
    say('Adelanto del cliente, segunda armada');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    sendPhoto();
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
    sendPhoto('boleta.jpg');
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
    sendPhoto();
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
    sendPhoto();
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
    sendPhoto();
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
    expect(entry).toHaveAttribute('placeholder', 'Escribe o graba un audio…');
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
      // What it shoots waits over the bar, like a picked file, until «Enviar».
      await screen.findByTestId('obrix-cuenta-adjunto');
      expect(calls('/files')).toHaveLength(0);
      fireEvent.click(screen.getByTestId('obrix-cuenta-enviar'));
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
    sendPhoto();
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
    sendPhoto('boleta.jpg');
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
    sendPhoto();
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

describe('one message, as a chat: the voucher and the words go together (José 18/12)', () => {
  const READ_ADVANCE = 'Leí S/ 5,000.00 del 18 de diciembre, transferencia, operación 0 0 4 5 1 2. Lo registro como adelanto: segunda armada. ¿Lo registro?';
  const type = (text: string) => fireEvent.change(screen.getByTestId('obrix-cuenta-entrada'), { target: { value: text } });
  const sayLines = () => calls('/voice/say-line');
  /** The window where the space's assistant is on: the microphone is the round button once the voice is known. */
  const showWithVoice = async () => {
    voice = true;
    await show(vi.fn(), 'c9');
    await screen.findByTestId('obrix-cuenta-hablar');
  };

  it('a photo picked and words typed wait until «Enviar», and then Obrix answers once', async () => {
    await show();
    photo();
    type('Adelanto del cliente, segunda armada');
    expect(screen.getByTestId('obrix-cuenta-adjunto')).toContainElement(screen.getByAltText('Voucher por enviar'));
    expect(calls('/files')).toHaveLength(0);
    expect(screen.queryAllByTestId('obrix-cuenta-mio')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('obrix-cuenta-enviar'));
    await waitFor(() => expect(obrix()).toEqual([READ_ADVANCE]));
    const mine = screen.getAllByTestId('obrix-cuenta-mio');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toHaveTextContent('Adelanto del cliente, segunda armada');
    expect(within(mine[0]!).getByAltText('Voucher')).toBeInTheDocument();
    // The bar is clear again.
    expect(screen.queryByTestId('obrix-cuenta-adjunto')).toBeNull();
    expect(screen.getByTestId('obrix-cuenta-entrada')).toHaveValue('');
  });

  it('Enter sends what is waiting', async () => {
    await show();
    photo();
    type('Adelanto del cliente, segunda armada');
    fireEvent.submit(screen.getByTestId('obrix-cuenta-entrada').closest('form')!);
    await waitFor(() => expect(obrix()).toEqual([READ_ADVANCE]));
  });

  it('a waiting photo can be taken out, and a PDF waits with its name', async () => {
    await show();
    photo();
    expect(screen.getByTestId('obrix-cuenta-enviar')).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la foto' }));
    expect(screen.queryByTestId('obrix-cuenta-adjunto')).toBeNull();
    expect(screen.getByTestId('obrix-cuenta-enviar')).toBeDisabled();
    photo('factura.pdf', 'application/pdf');
    expect(screen.getByTestId('obrix-cuenta-adjunto')).toHaveTextContent('factura.pdf');
    expect(screen.queryByAltText('Voucher por enviar')).toBeNull();
    expect(calls('/files')).toHaveLength(0);
    // Sent, my bubble keeps its name: a PDF has no picture (José 22/12).
    fireEvent.click(screen.getByTestId('obrix-cuenta-enviar'));
    expect(await screen.findByTestId('obrix-cuenta-pdf-enviado')).toHaveTextContent('factura.pdf');
  });

  it('a recorded note goes with the waiting photo as one message, and Obrix answers aloud', async () => {
    heard = 'Adelanto del cliente, segunda armada';
    await showWithVoice();
    expect(screen.getByTestId('obrix-cuenta-hablar')).toHaveAccessibleName('Grabar un audio para Obrix');
    photo();
    fireEvent.click(screen.getByTestId('obrix-cuenta-hablar'));
    expect(await screen.findByTestId('obrix-cuenta-grabando')).toHaveTextContent('Grabando 0:07');
    expect(screen.queryByTestId('obrix-cuenta-entrada')).toBeNull();
    fireEvent.click(screen.getByTestId('obrix-cuenta-enviar'));
    await waitFor(() => expect(obrix()).toEqual([READ_ADVANCE]));
    expect(recorder.stopped).toEqual([false]);
    expect(calls('/voice/transcribe')).toHaveLength(1);
    expect(screen.getAllByTestId('obrix-cuenta-mio')).toHaveLength(1);
    expect(screen.getByTestId('obrix-cuenta-mio')).toHaveTextContent('Adelanto del cliente, segunda armada');
    await waitFor(() => expect(sayLines()).toHaveLength(1));
    expect(sayLines()[0]!.body).toMatchObject({ spaceId: 's1', line: expect.objectContaining({ id: expect.any(String) }) });
  });

  it('a note that could not be written says why and keeps the photo', async () => {
    heard = '';
    await showWithVoice();
    photo();
    fireEvent.click(screen.getByTestId('obrix-cuenta-hablar'));
    fireEvent.click(await screen.findByTestId('obrix-cuenta-enviar'));
    expect(await screen.findByTestId('obrix-cuenta-aviso')).toHaveTextContent('No se escuchó ninguna palabra.');
    expect(screen.getByTestId('obrix-cuenta-adjunto')).toBeInTheDocument();
    expect(screen.queryAllByTestId('obrix-cuenta-mio')).toHaveLength(0);
    expect(calls('/files')).toHaveLength(0);
  });

  it('the X throws the note away and nothing is sent', async () => {
    await showWithVoice();
    fireEvent.click(screen.getByTestId('obrix-cuenta-hablar'));
    fireEvent.click(await screen.findByTestId('obrix-cuenta-cancelar-audio'));
    await waitFor(() => expect(recorder.stopped).toEqual([true]));
    expect(await screen.findByTestId('obrix-cuenta-hablar')).toBeInTheDocument();
    expect(calls('/voice/transcribe')).toHaveLength(0);
  });

  it('with the voice muted Obrix answers only in writing', async () => {
    await showWithVoice();
    const toggle = screen.getByTestId('obrix-cuenta-voz');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveAccessibleName('Encender la voz de Obrix');
    say('Adelanto del cliente');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    expect(sayLines()).toHaveLength(0);
  });

  it('where the assistant is off there is no microphone and no voice: it only sends', async () => {
    await show(vi.fn(), 'c9');
    say('Adelanto del cliente');
    await waitFor(() => expect(obrix()).toEqual(['Manda la foto del voucher y lo leo.']));
    expect(screen.queryByTestId('obrix-cuenta-hablar')).toBeNull();
    expect(screen.queryByTestId('obrix-cuenta-voz')).toBeNull();
    expect(sayLines()).toHaveLength(0);
  });
});

/** A recognizer that the test can make hear things: «Hey Obrix» starts a note, as the microphone does. */
class Hearing {
  static live: Hearing[] = [];
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: ((event: { resultIndex: number; results: unknown[][] }) => void) | null = null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  constructor() {
    Hearing.live.push(this);
  }
  start() {}
  abort() {}
  hear(transcript: string) {
    this.onresult?.({ resultIndex: 0, results: [[{ transcript }]] });
  }
}

describe('«Hey Obrix» in the window of «Cuenta»', () => {
  const showWithVoice = async () => {
    voice = true;
    await show(vi.fn(), 'c9');
    await screen.findByTestId('obrix-cuenta-hablar');
  };
  beforeEach(() => {
    Hearing.live = [];
    localStorage.clear();
    vi.stubGlobal('webkitSpeechRecognition', Hearing);
  });

  it('is a chip, off by default, that the person turns on and remembers; nothing listens until then', async () => {
    await showWithVoice();
    const chip = screen.getByTestId('obrix-cuenta-hey');
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    expect(chip).toHaveAccessibleName('Activar el comando «Hey Obrix»');
    expect(chip).toHaveAttribute('title', 'Escucha solo con esta ventana abierta');
    expect(Hearing.live).toHaveLength(0);
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(chip).toHaveAccessibleName('Apagar el comando «Hey Obrix»');
    expect(localStorage.getItem('lilachat.heyObrix')).toBe('1');
    expect(Hearing.live).toHaveLength(1);
  });

  it('hearing «hey Obrix» starts the note like the microphone and sends nothing by itself', async () => {
    localStorage.setItem('lilachat.heyObrix', '1');
    await showWithVoice();
    await waitFor(() => expect(Hearing.live).toHaveLength(1));
    act(() => Hearing.live[0]!.hear('hey obrix'));
    expect(await screen.findByTestId('obrix-cuenta-grabando')).toBeInTheDocument();
    expect(recorder.started).toBe(1);
    expect(calls('/voice/transcribe')).toHaveLength(0);
    expect(sent.some((call) => call.url.endsWith('/form'))).toBe(false);
  });

  it('is not drawn where the browser cannot recognize speech', async () => {
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    await showWithVoice();
    expect(screen.queryByTestId('obrix-cuenta-hey')).toBeNull();
  });

  it('is not drawn where the voice is off', async () => {
    await show(vi.fn(), 'c9');
    expect(screen.queryByTestId('obrix-cuenta-hey')).toBeNull();
  });

  it('stops listening when the window closes', async () => {
    localStorage.setItem('lilachat.heyObrix', '1');
    const abort = vi.spyOn(Hearing.prototype, 'abort');
    await showWithVoice();
    await waitFor(() => expect(Hearing.live).toHaveLength(1));
    close();
    await waitFor(() => expect(abort).toHaveBeenCalled());
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { voucherReadingOf, type AppForm as FormDefinition, type EphemeralAnswer, type FormSchemaProperty, type FormSubmitOutcome, type FormValues, type PhotoProposal } from '@lilachat/shared';
import { AppForm } from '../AppForm';
import { pendingForTest } from '../../camera/cameraRequests';

/** The four forms José approved on 16/12, asked one question per screen (prototype v13). */
const ID = (n: number) => String(n).padStart(24, '0');
const photos = { type: 'array', 'x-input': 'photo', minItems: 1, maxItems: 6, title: 'Fotos' };
const formOf = (id: string, properties: Record<string, unknown>, required: string[]): FormDefinition => ({ id, title: 'De la app', schema: { type: 'object', properties: properties as Record<string, FormSchemaProperty>, required } });
const owner = { type: 'string', title: '¿De quién es?', oneOf: [{ const: ID(1), title: 'Constroad' }, { const: ID(2), title: 'Globofast' }], 'x-refresh': true };
const rest = { fletero: { type: 'string', maxLength: 60 }, m3: { type: 'number', exclusiveMinimum: 0, 'x-unit': 'm³' }, fotos: photos, fecha: { type: 'string', format: 'date' }, nota: { type: 'string', maxLength: 300 } };
const materialOpened = formOf('registrar_recepcion_material', { duenoId: owner, ...rest }, ['duenoId', 'fletero', 'm3', 'fotos']);
const materialOf = (who: string, names: string[]) => formOf('registrar_recepcion_material', { duenoId: { ...owner, default: ID(Number(who)) }, materialId: { type: 'string', oneOf: names.map((title, index) => ({ const: ID(index + 10 * Number(who)), title })) }, transportistaId: { type: 'string', oneOf: [{ const: ID(50), title: 'Transportes Ríos' }] }, canteraId: { type: 'string', oneOf: [{ const: ID(60), title: 'San Martín' }] }, ...rest }, ['duenoId', 'materialId', 'transportistaId', 'canteraId', 'fletero', 'm3', 'fotos']);
const tank = formOf('registrar_medida_tanque', { tanqueId: { type: 'string', oneOf: [{ const: ID(1), title: 'Tanque 1' }, { const: ID(2), title: 'Tanque 2' }] }, evento: { type: 'string', enum: ['medida', 'recarga', 'ajuste'], 'x-labels': { medida: 'Medida', recarga: 'Recarga', ajuste: 'Ajuste' } }, nivelCm: { type: 'number', minimum: 0, maximum: 2000, 'x-unit': 'cm' }, fotos: photos, nota: { type: 'string', maxLength: 300 }, medidoEn: { type: 'string', format: 'date-time' } }, ['tanqueId', 'evento', 'nivelCm', 'fotos', 'nota']);
const service = (n: number, title: string, dates: object) => ({ const: ID(n), title, description: 'Constructora Andina', ...dates });
const payment = (extra: Record<string, unknown> = {}) => formOf('registrar_pago', { servicioId: { type: 'string', title: 'Servicio', oneOf: [service(1, 'Parchado Av. Miraflores', { 'x-start': '2026-10-05', 'x-end': '2026-10-12' }), service(2, 'Av. Los Olivos', { 'x-start': '2026-12-02', 'x-end': null }), service(3, 'Sin programar', { 'x-start': null, 'x-end': null })] }, fecha: { type: 'string', format: 'date', title: 'Fecha del pago' }, monto: { type: 'number', title: 'Monto (S/)', exclusiveMinimum: 0 }, metodo: { type: 'string', maxLength: 60 }, referencia: { type: 'string', title: 'N.º de operación', maxLength: 60 }, voucherUrl: { type: 'string', 'x-input': 'photo', 'x-gallery': true }, ...extra }, ['fecha', 'monto', 'voucherUrl']);
const people = ['Andrés Quispe', 'Beto Ramos', 'Carlos Soto', 'Diego Paredes', 'Elena Flores', 'Fredy Huamán', 'Gloria Mena', 'Hugo Ruiz'].map((title, index) => ({ const: ID(index + 1), title }));
const signing = (extra: Record<string, unknown> = {}, action: Record<string, unknown> = {}) => formOf('registrar_asistencia', { empleadoId: { type: 'string', title: 'Tu nombre', oneOf: people, ...extra }, accion: { type: 'string', enum: ['ingreso', 'refrigerio', 'retorno', 'salida'], 'x-labels': { ingreso: 'Ingreso', refrigerio: 'Salida a refrigerio', retorno: 'Retorno de refrigerio', salida: 'Salida' }, ...action }, ubicacion: { type: 'object', 'x-input': 'location' }, foto: { type: 'string', 'x-input': 'photo' }, actividades: { type: 'string', maxLength: 300, 'x-visible-if': { accion: ['salida'] } } }, ['empleadoId', 'accion', 'ubicacion', 'foto']);

let turn = 0;
const answerOf = (form: FormDefinition, extra: Partial<EphemeralAnswer> = {}): EphemeralAnswer => ({ commandId: `c${turn}`, appName: 'Inframaq', command: '', state: 'form', response: { responseType: 'form', form }, ...extra });
function open(form: FormDefinition, deps: { submit?: (values: FormValues) => Promise<FormSubmitOutcome>; read?: PhotoProposal; refresh?: (draft: FormValues) => FormDefinition | null; repeat?: () => Promise<unknown> } = {}) {
  const submit = vi.fn(deps.submit ?? (async () => ({ done: true as const, answer: null })));
  const onClose = vi.fn();
  let shown = answerOf(form);
  let files = 0;
  const draw = () => (
    <AppForm answer={shown} onSubmit={submit} onClose={onClose} onUpload={async () => ({ ok: true, fileId: `f${(files += 1)}` })} onReadPhoto={async () => deps.read ?? null} onPlace={async () => 'Planta Huachipa'}
      {...(deps.repeat ? { onRepeat: deps.repeat } : {})}
      onRefresh={async (draft) => { const next = deps.refresh?.(draft); if (next) show({ response: { responseType: 'form', form: next } }); }} />
  );
  const view = render(draw());
  const show = (next: Partial<EphemeralAnswer>) => {
    shown = { ...shown, ...next };
    view.rerender(draw());
  };
  return { submit, onClose, show, view, draw };
}
const tap = (id: string) => fireEvent.click(screen.getByTestId(id));
const type = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const question = () => screen.getByTestId('pregunta').textContent;
const takePhoto = (id: string, file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })) => fireEvent.change(screen.getByTestId(id), { target: { files: [file] } });

beforeEach(() => {
  turn += 1;
  localStorage.clear();
  URL.createObjectURL = vi.fn(() => 'blob:qa');
});
afterEach(cleanup);

describe('medir tanque', () => {
  const toPhoto = () => {
    tap(`opcion-tanqueId-${ID(1)}`);
    tap('opcion-evento-medida');
    takePhoto('archivo-fotos');
  };
  it('from the tank to «Medida guardada», with the centimeters read from the photo', async () => {
    const { submit, show } = open(tank, { read: { kind: 'tape', levelCm: 112 } });
    expect(question()).toBe('¿Qué tanque mediste?');
    toPhoto();
    await waitFor(() => expect(question()).toBe('¿La wincha marca 112 cm?'));
    expect(within(screen.getByTestId('respuestas')).getAllByRole('button').map((pill) => pill.textContent)).toEqual(['Tanque 1', 'Medida']);
    tap('btn-mas');
    expect(screen.getByTestId('btn-continuar').textContent).toBe('Sí, 113 cm');
    tap('btn-continuar');
    tap('rapida-Antes de producir');
    expect(question()).toBe('Revisa y guarda');
    tap('btn-enviar-formulario');
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit.mock.calls[0]![0]).toMatchObject({ tanqueId: ID(1), evento: 'medida', nivelCm: '113', fotos: ['f1'], nota: 'Antes de producir' });
    show({ finished: { text: 'Quedan 4 200 galones.' } });
    expect(screen.getByTestId('formulario-listo').textContent).toContain('Medida guardada');
    expect(screen.getByTestId('formulario-listo').textContent).toContain('Tanque 1 en 113 cm');
    expect(screen.getByTestId('respuesta-de-la-app').textContent).toBe('Quedan 4 200 galones.');
  });

  it('not read: it asks for the number and nothing is proposed', async () => {
    open(tank);
    toPhoto();
    await waitFor(() => expect(question()).toBe('¿Cuánto marca la wincha?'));
    expect((screen.getByTestId('campo-nivelCm') as HTMLInputElement).value).toBe('');
    expect((screen.getByTestId('btn-continuar') as HTMLButtonElement).disabled).toBe(true);
    type('campo-nivelCm', '98.5');
    expect(screen.getByTestId('btn-continuar').textContent).toBe('Sí, 98.5 cm');
  });

  it('what is refused opens its question with the reason', async () => {
    const { submit } = open(tank, { submit: async () => ({ done: false, errors: { nivelCm: 'Pasa del alto del tanque.' } }) });
    toPhoto();
    await waitFor(() => screen.getByTestId('campo-nivelCm'));
    type('campo-nivelCm', '900');
    tap('btn-continuar');
    tap('rapida-Antes de producir');
    tap('btn-enviar-formulario');
    await waitFor(() => expect(submit).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('error-del-paso').textContent).toBe('Pasa del alto del tanque.'));
    expect((screen.getByTestId('campo-nivelCm') as HTMLInputElement).value).toBe('900');
  });

  it('the screen mounted again (the phone turned) finds everything', async () => {
    const { view, draw } = open(tank, { read: { kind: 'tape', levelCm: 112 } });
    toPhoto();
    await waitFor(() => expect(question()).toBe('¿La wincha marca 112 cm?'));
    view.unmount();
    render(draw());
    expect(question()).toBe('¿La wincha marca 112 cm?');
    expect(screen.getByAltText('Foto de la wincha')).toBeTruthy();
  });

  it('leaving asks only when something was answered', () => {
    const { onClose } = open(tank);
    tap('btn-cerrar-formulario');
    expect(onClose).toHaveBeenCalledTimes(1);
    tap(`opcion-tanqueId-${ID(1)}`);
    tap('btn-cerrar-formulario');
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('ingreso de material', () => {
  const refresh = (draft: FormValues) => (draft.duenoId === ID(1) ? materialOf('1', ['Arena', 'Confitillo']) : materialOf('2', ['Piedra chancada']));
  const fill = async () => {
    tap(`opcion-duenoId-${ID(1)}`);
    await waitFor(() => screen.getByText('Arena'));
    fireEvent.click(screen.getByText('Arena'));
    tap(`opcion-transportistaId-${ID(50)}`);
    tap(`opcion-canteraId-${ID(60)}`);
    type('campo-fletero', 'ABC-123');
    tap('btn-continuar');
    tap('rapida-18');
    takePhoto('archivo-fotos');
    await waitFor(() => expect(screen.getByTestId('btn-continuar').textContent).toBe('Continuar'));
    tap('btn-continuar');
  };
  it('on a phone the photos of the load are taken without closing the camera, and one can be taken back (José 17/12)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { mediaDevices: { getUserMedia: vi.fn() } }));
    open(materialOpened, { refresh });
    tap(`opcion-duenoId-${ID(1)}`);
    await waitFor(() => screen.getByText('Arena'));
    fireEvent.click(screen.getByText('Arena'));
    tap(`opcion-transportistaId-${ID(50)}`);
    tap(`opcion-canteraId-${ID(60)}`);
    type('campo-fletero', 'ABC-123');
    tap('btn-continuar');
    tap('rapida-18');
    tap('campo-fotos');
    const burst = pendingForTest()!.burst!;
    const shot = (name: string) => burst.onShot(new File(['x'], name, { type: 'image/jpeg' }));
    const [first, second] = await act(async () => [shot('a.jpg'), shot('b.jpg')]);
    expect(await first!.sent).toBe(true);
    expect(await second!.sent).toBe(true);
    expect(screen.getAllByAltText(/^Foto /)).toHaveLength(2);
    act(() => first!.remove!());
    expect(screen.getAllByAltText(/^Foto /)).toHaveLength(1);
    act(() => pendingForTest()!.finish(null));
    vi.unstubAllGlobals();
  });
  it('the owner first, then the lists of that owner, and the review with everything', async () => {
    open(materialOpened, { refresh });
    expect(question()).toBe('¿De quién es el material?');
    await fill();
    const review = screen.getByTestId('revision').textContent!;
    for (const text of ['Constroad', 'Arena', 'Transportes Ríos', 'San Martín', 'ABC-123', '18 m³', '1 foto']) expect(review).toContain(text);
  });

  it('another company asks for the material again and keeps the rest', async () => {
    open(materialOpened, { refresh });
    await fill();
    tap('cambiar-duenoId');
    tap(`opcion-duenoId-${ID(2)}`);
    await waitFor(() => screen.getByText('Piedra chancada'));
    expect(screen.queryByText('Arena')).toBeNull();
    expect(question()).toBe('¿Qué material llegó?');
    fireEvent.click(screen.getByText('Piedra chancada'));
    expect(question()).toBe('Revisa y guarda');
    expect(screen.getByTestId('revision').textContent).toContain('ABC-123');
  });

  it('lists that do not come are asked again, never invented', async () => {
    let ready = false;
    open(materialOpened, { refresh: (draft) => (ready ? refresh(draft) : null) });
    tap(`opcion-duenoId-${ID(1)}`);
    await waitFor(() => screen.getByTestId('btn-reintentar-opciones'));
    ready = true;
    tap('btn-reintentar-opciones');
    await waitFor(() => screen.getByText('Arena'));
  });
});

describe('registrar un pago', () => {
  const read: PhotoProposal = { kind: 'voucher', voucher: { amount: 4500, date: '2026-12-16', method: 'Transferencia' } };
  const toTarget = async () => {
    takePhoto('imagen-voucherUrl');
    await waitFor(() => expect(question()).toBe('Revisa lo que leímos'));
    tap('btn-continuar');
  };
  it('the voucher first; what was read can be changed and what was not is marked', async () => {
    open(payment(), { read });
    expect(question()).toBe('Primero, el voucher');
    takePhoto('imagen-voucherUrl');
    await waitFor(() => expect(question()).toBe('Revisa lo que leímos'));
    expect((screen.getByTestId('campo-monto') as HTMLInputElement).value).toBe('4500');
    expect(screen.getByText('N.º de operación · no se leyó')).toBeTruthy();
  });

  // As agentes answers (production, 16/12): what came is in its field, what did not is blank and says so.
  const blank = { amount: null, currency: null, date: null, method: null, operation: null, reason: null };
  it.each([
    ['whole', { ...blank, amount: 4500, currency: 'PEN', date: '2026-12-15', method: 'Yape', operation: '0738346' }, ['4500', 'Yape', '0738346'], []],
    ['partial', { ...blank, amount: 1, currency: 'PEN', date: '2026-12-16' }, ['1', '', ''], ['Cómo pagó · no se leyó', 'N.º de operación · no se leyó']],
    ['only the operation', { ...blank, operation: '0738346' }, ['', '', '0738346'], ['Monto · no se leyó', 'Fecha del pago · no se leyó', 'Cómo pagó · no se leyó']],
    ['in dollars', { ...blank, amount: 1200, currency: 'USD', date: '2026-12-16', method: 'transferencia' }, ['', 'Transferencia', ''], ['Monto en soles · el voucher está en dólares', 'N.º de operación · no se leyó']],
  ])('a voucher read %s', async (_case, answer, fields, marked) => {
    const voucher = voucherReadingOf(answer);
    open(payment(), { read: voucher && { kind: 'voucher', voucher } });
    takePhoto('imagen-voucherUrl');
    await waitFor(() => expect(question()).toBe('Revisa lo que leímos'));
    expect(['monto', 'metodo', 'referencia'].map((name) => (screen.getByTestId(`campo-${name}`) as HTMLInputElement).value)).toEqual(fields);
    expect(screen.queryAllByText(/no se leyó|en dólares/).map((label) => label.textContent)).toEqual(marked);
  });
  it('a voucher nothing was read from is written by hand, without saying it was read', async () => {
    const voucher = voucherReadingOf({ ...blank, reason: 'unreadable' });
    open(payment(), { read: voucher && { kind: 'voucher', voucher } });
    takePhoto('imagen-voucherUrl');
    await waitFor(() => screen.getByTestId('campo-monto'));
    expect(question()).not.toBe('Revisa lo que leímos');
    expect((screen.getByTestId('campo-monto') as HTMLInputElement).value).toBe('');
    expect(screen.queryByText(/no se leyó/)).toBeNull();
  });

  it('a PDF is offered only when the app takes one, and the project only when it comes', async () => {
    open(payment());
    expect(screen.queryByTestId('btn-pdf-voucherUrl')).toBeNull();
    cleanup();
    turn += 1;
    open(payment({ voucherUrl: { type: 'string', 'x-input': 'photo', 'x-gallery': true, 'x-accept': ['image', 'pdf'] }, proyectoId: { type: 'string', title: 'Proyecto', oneOf: [{ const: ID(9), title: 'Planta Lurín', 'x-start': '2026-11-10', 'x-end': null }] } }), { read });
    expect(screen.getByTestId('btn-pdf-voucherUrl')).toBeTruthy();
    await toTarget();
    tap('lista-proyectoId');
    fireEvent.click(screen.getByText('Planta Lurín'));
    expect(screen.getByTestId('revision').textContent).toContain('ProyectoPlanta Lurín');
  });

  it('opened from its service, the review says where the money goes, with nothing to change it by accident', async () => {
    const whole = payment({});
    const { servicioId: _known, ...properties } = whole.schema.properties!;
    open({ ...whole, schema: { ...whole.schema, properties }, known: [{ name: 'servicioId', label: 'Servicio', text: 'Av. Los Olivos', sub: 'Constructora Andina' }] }, { read });
    takePhoto('imagen-voucherUrl');
    await waitFor(() => expect(question()).toBe('Revisa lo que leímos'));
    tap('btn-continuar');
    expect(question()).toBe('Revisa y guarda');
    expect(screen.getByTestId('fijo-servicioId').textContent).toBe('ServicioAv. Los OlivosConstructora Andina');
    expect(screen.queryByTestId('cambiar-servicioId')).toBeNull();
  });

  it('a PDF over 10 MB is said as soon as it is picked, and a lighter one goes on', async () => {
    open(payment({ voucherUrl: { type: 'string', 'x-input': 'photo', 'x-gallery': true, 'x-accept': ['image', 'pdf'] } }), { read });
    const heavy = new File(['x'], 'banco.pdf', { type: 'application/pdf' });
    Object.defineProperty(heavy, 'size', { value: 10 * 1024 * 1024 + 1 });
    takePhoto('pdf-voucherUrl', heavy);
    expect(screen.getByText('El PDF pesa más de 10 MB. Elige uno más liviano.')).toBeTruthy();
    expect(question()).toBe('Primero, el voucher');
    takePhoto('pdf-voucherUrl', new File(['x'], 'banco.pdf', { type: 'application/pdf' }));
    await waitFor(() => expect(question()).toBe('Revisa lo que leímos'));
  });

  it('each service says its dates, the newest first', async () => {
    open(payment(), { read });
    await toTarget();
    expect(screen.queryByTestId('lista-servicioId')).toBeNull();
    const options = screen.getAllByTestId(/^opcion-servicioId/).map((option) => option.textContent);
    expect(options).toEqual(['Av. Los OlivosConstructora AndinaDesde el 02/12/2026', 'Parchado Av. MirafloresConstructora Andina05/10/2026 al 12/10/2026', 'Sin programarConstructora AndinaSin fechas']);
    type('buscar-opcion', 'olivos');
    expect(screen.getAllByTestId(/^opcion-servicioId/)).toHaveLength(1);
  });

  it('the amount goes as a number, though it was written with commas', async () => {
    const { submit } = open(payment());
    takePhoto('imagen-voucherUrl');
    await waitFor(() => expect(question()).toBe('Escribe los datos del pago'));
    type('campo-monto', '4,500.00');
    tap('btn-continuar');
    fireEvent.click(screen.getByText('Av. Los Olivos'));
    tap('btn-enviar-formulario');
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit.mock.calls[0]![0]).toMatchObject({ monto: '4500.00', servicioId: ID(2) });
  });
});

describe('firmar asistencia', () => {
  beforeEach(() => {
    const here = { coords: { latitude: -12, longitude: -77, accuracy: 6 }, timestamp: Date.now() };
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { geolocation: { getCurrentPosition: (ok: (at: unknown) => void) => ok({ ...here, timestamp: Date.now() }) }, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } }));
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(640);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['x'], { type: 'image/jpeg' })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const pick = (name: string) => fireEvent.click(screen.getByText(name));

  it('the person first, with a search; then one click takes the photo and signs', async () => {
    const repeat = vi.fn(async () => undefined);
    const { submit, show } = open(signing(), { repeat });
    expect(question()).toBe('¿Quién firma?');
    type('buscar-opcion', 'andres');
    expect(screen.getAllByTestId(/^firmante-/)).toHaveLength(1);
    pick('Andrés Quispe');
    // With no state of the day nobody decides for the person.
    expect(screen.getByTestId('btn-enviar-formulario').textContent).toBe('Elige qué firmas');
    tap('opcion-accion-ingreso');
    await act(async () => undefined);
    tap('btn-enviar-formulario');
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit.mock.calls[0]![0]).toMatchObject({ empleadoId: ID(1), accion: 'ingreso', foto: 'f1', ubicacion: { lat: -12, lng: -77, precision: 6 } });
    show({ finished: {} });
    expect(screen.getByTestId('btn-listo-principal').textContent).toBe('Firma otra persona');
    tap('btn-listo-principal');
    await waitFor(() => expect(repeat).toHaveBeenCalled());
  });

  it('with the state of the day: the line under each name, the next mark ready and the signed ones with their hour', () => {
    const working = { marcas: { ingreso: '06:55' }, siguiente: 'salida', firmaRefrigerio: false, turnosCerradosHoy: 0, turnoAbierto: { desde: '06:55', fecha: '2026-12-16', deAyer: false } };
    open(signing({ 'x-status': Object.fromEntries([1, 2, 3].map((n) => [ID(n), working])) }));
    expect(screen.getAllByText('Entró a las 6:55').length).toBeGreaterThan(0);
    pick('Carlos Soto');
    expect(screen.getByTestId('btn-enviar-formulario').textContent).toBe('Firmar salida');
    expect(screen.getByTestId('opcion-accion-ingreso').textContent).toBe('Ingreso6:55');
    expect((screen.getByTestId('opcion-accion-ingreso') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('campo-actividades')).toBeTruthy();
  });

  it('the state of the day that does not come leaves the four marks to pick', async () => {
    open(signing({ 'x-refresh': true }), { refresh: () => null });
    pick('Carlos Soto');
    await waitFor(() => expect(screen.getByTestId('chips-accion')).toBeTruthy());
    tap('opcion-accion-retorno');
    expect(screen.getByTestId('btn-enviar-formulario').textContent).toBe('Firmar retorno');
  });

  it('«Cambiar» goes back to the list', () => {
    open(signing());
    pick('Beto Ramos');
    tap('cambiar-firmante');
    expect(question()).toBe('¿Quién firma?');
  });
});

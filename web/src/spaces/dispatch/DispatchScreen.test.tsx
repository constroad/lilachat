import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DispatchDesk, type DispatchTool } from '@lilachat/shared';
import { companyA, rawDispatch, rawQueue } from '../../../../shared/src/plantDispatch.fixture';
import { DispatchScreen } from './DispatchScreen';

/** The plant's dispatches on the web (José 16/12, prototype `out_o9/v13`). */
type Raw = Record<string, unknown>;
// The queue of the fixture is today's: the next day it was «Ayer», and nothing could be ended.
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T15:00:00-05:00') }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function opened(answers: Partial<Record<DispatchTool, Raw>> = {}, queue: Raw = {}) {
  const sent: { tool: string; args: Raw }[] = [];
  const all: Partial<Record<DispatchTool, Raw>> = { cola_de_despachos: { data: rawQueue(queue) }, opciones_de_despacho: { data: { volquetes: [{ id: 't1', placa: 'ABC-123', m3: 15, cubicado: true }], choferes: [], plantas: [] } }, ...answers };
  const desk = new DispatchDesk({ send: async (tool, args) => (sent.push({ tool, args }), all[tool] ?? null), newId: () => 'request-1', wait: async () => undefined }, '2026-12-16');
  await desk.load();
  render(<DispatchScreen place={{ jwt: 'j', spaceId: 's' }} desk={desk} onClose={() => undefined} />);
  const tap = (testId: string) => act(async () => void fireEvent.click(screen.getByTestId(testId)));
  return { desk, sent, tap };
}
const ready = { temperatura: 146, temperaturaOrigen: 'manual', evidencias: 1, falta: [] };
const single = { empresas: [rawQueue().empresas[0]] };

describe('whose dispatch it is', () => {
  it('on its row, and while it is dispatched: the band and the finish sheet (José 16/12)', async () => {
    const { tap } = await opened({}, { despachos: [rawDispatch(ready)] });
    expect(within(screen.getByTestId('despacho-en-curso')).getByTestId('empresa-del-despacho')).toHaveTextContent(companyA.nombre);
    await tap('despacho-d1');
    expect(screen.getByTestId('franja-empresa')).toHaveTextContent('Empresa ACliente de prueba');
    await tap('paso-1');
    expect(screen.getByTestId('franja-empresa')).toBeVisible();
    await tap('paso-3');
    await tap('terminar-despacho');
    expect(screen.getByTestId('hoja-de-salida')).toHaveTextContent(/Empresa.*Empresa A.*ABC-123.*Chofer de prueba.*146 °C/);
  });

  it('with a single company it is not drawn anywhere', async () => {
    const { tap } = await opened({}, { ...single, despachos: [rawDispatch()] });
    expect(screen.queryByTestId('empresa-del-despacho')).toBeNull();
    await tap('despacho-d1');
    expect(screen.queryByTestId('franja-empresa')).toBeNull();
  });
});

describe('its photos by moment (José 17/12)', () => {
  const photo = (id: string, nombre: string, clase = 'evidencia') => ({ id, nombre, tipo: 'foto', clase, url: `https://x/${id}.jpg`, miniaturaUrl: `https://x/${id}s.jpg`, descargaUrl: 'https://x/d' });
  it('each in its place with what is left said, and one is enough to finish', async () => {
    const queue = { despachos: [rawDispatch(ready)] };
    const { tap } = await opened({ cola_de_despachos: { data: rawQueue({ ...queue, archivos: [photo('a', 'Ingreso-1.jpg'), photo('b', 'Carga')] }) } }, queue);
    await tap('despacho-d1');
    expect(screen.getByTestId('ver-arrival')).toBeVisible();
    expect(screen.getByTestId('lugar-temperature')).toHaveTextContent('146 °CA mano, sin foto');
    expect(screen.getByTestId('lugar-exit')).toHaveTextContent('Salida');
    expect(within(screen.getByTestId('lugar-other')).getByTestId('elegir-de-galeria')).toBeVisible();
    expect(within(screen.getByTestId('otras-fotos')).getByTestId('evidencia-b')).toBeVisible();
    expect(screen.getByTestId('fotos-que-faltan')).toHaveTextContent('Falta la foto de temperatura y salida. Puedes terminar igual.');
    await tap('terminar-despacho');
    expect(within(screen.getByTestId('hoja-de-salida').parentElement!).getByTestId('fotos-que-faltan')).toBeVisible();
    expect(screen.getByTestId('confirmar-salida')).toBeEnabled();
  });

  it('with trucks moving nobody starts a production, nor ends it before the last one leaves', async () => {
    await opened({}, { empresas: [{ ...rawQueue().empresas[0], produccion: { estado: 'sin_iniciar' } }], despachos: [rawDispatch(), rawDispatch({ id: 'd2', estado: 'despachado' })] });
    expect(screen.getByText('Producción en marcha')).toBeVisible();
    expect(screen.queryByTestId('comenzar-produccion-a')).toBeNull();
    expect(screen.queryByTestId('terminar-produccion-a')).toBeNull();
  });
});

describe('a unit', () => {
  it('cannot leave until Portal says nothing is missing, and says what is', async () => {
    const { tap } = await opened({}, { despachos: [rawDispatch()] });
    await tap('despacho-d1');
    expect(screen.getByTestId('terminar-despacho')).toBeDisabled();
    expect(screen.getByTestId('lo-que-falta')).toHaveTextContent('Falta la temperatura de salida. Falta al menos una foto');
  });

  it('who may only look sees no action at all', async () => {
    const { tap } = await opened({}, { empresas: [{ ...rawQueue().empresas[0], puedeEscribir: false }, rawQueue().empresas[1]], despachos: [rawDispatch(), rawDispatch({ id: 'd0', estado: 'pendiente' })] });
    await tap('despacho-d0');
    expect(screen.queryByTestId('comenzar-despacho')).toBeNull();
    await tap('despachos-volver');
    await tap('despacho-d1');
    for (const action of ['terminar-despacho', 'elegir-placa', 'tomar-foto', 'temperatura-a-mano', 'ya-despachado']) expect(screen.queryByTestId(action)).toBeNull();
  });

  it('the access taken away while it was open: it says so, and nothing is left to touch', async () => {
    const { tap } = await opened({ iniciar_despacho: { error: 'refused', code: 'dispatch_access_required', message: 'x' } }, { despachos: [rawDispatch({ estado: 'pendiente' })] });
    await tap('despacho-d1');
    await tap('comenzar-despacho');
    expect(screen.getByTestId('despachos-sin-acceso')).toHaveTextContent('Ya no tienes acceso a Despachos aquí.');
    expect(screen.queryByTestId('comenzar-despacho')).toBeNull();
  });

  it('a plate nobody has: offered by emergency; refused, the sheet stays with what was typed', async () => {
    const { tap, sent } = await opened({ registrar_unidad_de_emergencia: { error: 'refused', code: 'dato_invalido', message: 'Esa placa no se puede registrar.' } }, { despachos: [rawDispatch({ volquete: null })] });
    await tap('despacho-d1');
    await tap('elegir-placa');
    fireEvent.change(screen.getByTestId('buscar-placa'), { target: { value: 't3k456' } });
    await tap('placa-de-emergencia');
    expect(sent.at(-1)).toEqual({ tool: 'registrar_unidad_de_emergencia', args: { despachoId: 'd1', placa: 'T3K-456' } });
    expect(screen.getByTestId('buscar-placa')).toHaveValue('t3k456');
    expect(screen.getByTestId('aviso-despachos')).toHaveTextContent('Esa placa no se puede registrar.');
  });
});

describe('the plant beside its units', () => {
  it('the last unit of an order asks for the closing, with who dispatches as responsible', async () => {
    const { tap, sent } = await opened({ terminar_despacho: { data: { despacho: rawDispatch({ ...ready, estado: 'despachado' }) } }, cerrar_informe_de_planta: { data: { informes: 1 } } }, { despachos: [rawDispatch(ready)] });
    await tap('despacho-d1');
    await tap('terminar-despacho');
    await tap('confirmar-salida');
    expect(screen.getByTestId('hoja-cierre')).toHaveTextContent('Responsable, quien despacha');
    expect(screen.getByTestId('guardar-cierre')).toBeDisabled();
    await tap('sin-observaciones');
    await tap('guardar-cierre');
    expect(sent.at(-1)).toEqual({ tool: 'cerrar_informe_de_planta', args: { despachoId: 'd1' } });
    expect(screen.queryByTestId('hoja-cierre')).toBeNull();
  });

  it('without a plant report the closing goes by itself, saying why', async () => {
    const { tap } = await opened({ terminar_despacho: { data: { despacho: rawDispatch({ ...ready, estado: 'despachado' }) } }, cerrar_informe_de_planta: { error: 'refused', code: 'sin_informe', message: 'x' } }, { ...single, despachos: [rawDispatch(ready)] });
    await tap('despacho-d1');
    await tap('terminar-despacho');
    await tap('confirmar-salida');
    await tap('sin-observaciones');
    await tap('guardar-cierre');
    expect(screen.queryByTestId('hoja-cierre')).toBeNull();
    expect(screen.getByTestId('aviso-despachos')).toHaveTextContent('Este pedido no tiene un informe de planta que cerrar.');
    expect(screen.getByTestId('ver-en-cola')).toBeVisible();
    expect(screen.queryByTestId('ya-despachado')).toBeNull();
  });

  it('a unit that already left is named by its plate, with its client and its load', async () => {
    const { tap } = await opened({}, { ...single, despachos: [rawDispatch({ ...ready, estado: 'despachado' })] });
    await tap('ver-despachados');
    await tap('despacho-d1');
    expect(screen.getByRole('heading', { level: 2, name: 'ABC-123' })).toBeVisible();
    expect(screen.getByTestId('cliente-del-despacho')).toHaveTextContent('Cliente de prueba');
    expect(screen.getByText('15 m³ · MAC-2')).toBeVisible();
  });

  it('each tank is filled with the color its company gave it, and with the accent without one', async () => {
    const full = { capacidadGal: 100, galones: 50 };
    const { tap } = await opened({ aditivo_de_tanque: { data: { tanques: [{ id: 'a', nombre: 'Gasohol', color: '#16A34A', ...full }, { id: 'b', nombre: 'PEN', ...full }] } } });
    await tap('acciones-de-planta');
    await tap('accion-tanques');
    const [own, plain] = screen.getAllByRole('img', { name: '50 % lleno' }).map((drawing) => drawing.firstElementChild!);
    expect(own).toHaveStyle({ backgroundColor: '#16a34a' });
    expect(own).not.toHaveClass('bg-primary');
    expect(plain).toHaveClass('bg-primary');
  });

  it('a tank that is not asphalt has no additive to calculate', async () => {
    const { tap } = await opened({ aditivo_de_tanque: { data: { tanques: [{ id: 'pen', nombre: 'PEN', contenido: 'pen' }, { id: 'oil', nombre: 'Diésel', contenido: 'petroleum' }] } } });
    await tap('acciones-de-planta');
    await tap('accion-tanques');
    expect(screen.getByTestId('aditivo-pen')).toBeVisible();
    expect(screen.getByTestId('tanques')).toHaveTextContent('Diésel');
    expect(screen.queryByTestId('aditivo-oil')).toBeNull();
  });

  it('the production is offered where the person may write, and ending it tells the group once confirmed', async () => {
    const { tap, sent } = await opened({ produccion_de_planta: { data: { produccion: {} } } }, { despachos: [rawDispatch({ ...ready, estado: 'despachado' })] });
    expect(screen.queryByTestId('comenzar-produccion-b')).toBeNull();
    await tap('terminar-produccion-a');
    expect(sent.some((one) => one.tool === 'produccion_de_planta')).toBe(false);
    await tap('avisar-fin');
    expect(sent.find((one) => one.tool === 'produccion_de_planta')?.args).toEqual({ empresaId: 'a', accion: 'terminar' });
    expect(screen.getByTestId('aviso-despachos')).toHaveTextContent('Aviso enviado al grupo de planta.');
  });

  it('an order nobody gave a plant says so on its row and before starting', async () => {
    const { tap } = await opened({}, { despachos: [rawDispatch({ estado: 'pendiente', sinSede: true, planta: null })] });
    expect(screen.getByTestId('despacho-d1')).toHaveTextContent('Planta sin asignar');
    await tap('despacho-d1');
    expect(screen.getByText(/Planta sin asignar\. Confirma/)).toBeVisible();
    expect(screen.getByTestId('comenzar-despacho')).toBeEnabled();
  });

  it('a tank gives its additive without telling anybody', async () => {
    const { tap, sent } = await opened({ aditivo_de_tanque: { data: { tanques: [{ id: 't', nombre: 'Tanque 1', capacidadGal: 9000, nivelCm: 112, galones: 5400, utilizablesGal: null }], galones: 5400, aditivoKg: 16.64 } } });
    await tap('acciones-de-planta');
    await tap('accion-tanques');
    expect(screen.getByTestId('tanques')).toHaveTextContent('5 400 gal');
    await tap('aditivo-t');
    await tap('calcular-t');
    expect(screen.getByTestId('resultado-aditivo')).toHaveTextContent('16.64 kg de aditivo');
    expect(sent.some((one) => one.tool === 'avisar_aditivo_de_tanque')).toBe(false);
  });
});

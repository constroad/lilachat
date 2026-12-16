import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { DispatchDesk, type DispatchTool } from '@lilachat/shared';
import { companyA, rawDispatch, rawQueue } from '../../../../shared/src/plantDispatch.fixture';
import { DispatchScreen } from './DispatchScreen';

/** The plant's dispatches on the web (José 16/12, prototype `out_o9/v13`). */
type Raw = Record<string, unknown>;
afterEach(cleanup);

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

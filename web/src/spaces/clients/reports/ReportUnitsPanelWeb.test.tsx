import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CommandOutcome } from '@lilachat/shared';
import { baseDe } from '../../../local/baseLocal';
import { ServiceDetailWeb } from '../ServiceDetailWeb';
import { reportQueue } from './reportQueueStore';

/** The queue keeps its saves in this person's local base. */
vi.mock('../../../api', async (original) => ({ ...(await original<typeof import('../../../api')>()), loadPerfil: () => ({ userId: 'qa-user', phone: '', deviceId: 'd1' }) }));

/** José 30/11: on the wide web a control de pista opens in Portal's editor, and its units are sent to the group from there too. */
const service = { id: 'srv-318', name: 'Pavimentación Av. Los Álamos', status: 'in_progress' as const, stage_label: 'Ejecución', progress: 62 };
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
const status = { label: 'Borrador', tone: 'neutral' };
const pistaRow = { id: 'r7', title: 'Control de pista · 30 de noviembre', date: '2026-11-30', status, editor: 'v2' };
const imprimacionRow = { id: 'r8', title: 'Control de imprimación · 30 de noviembre', date: '2026-11-30', status, editor: 'v2' };
const detail = {
  service: { id: 'srv-318', name: service.name, url: 'https://portal.constroad.com/s/318' },
  orders: [], dispatches: [], reports: [pistaRow, imprimacionRow],
  totals: { orders: 0, dispatches: 0, reports: 2 },
};
const link = (id: string) => ({ url: `https://www.constroad.com/embed/report/${id}#t=a1`, expiresAt: '2026-12-01T08:00:00.000Z' });
const photoEntry = { id: 'foto-ingreso', title: 'Foto de ingreso', required: true, form: 'fotos', tool: 'agregar_foto_de_informe', photoKind: 'ingreso' };
const taken = { id: 'foto-ingreso', state: 'done', summary: [], values: { fotos: [{ id: 'p1', url: 'https://lila.example.com/f/p1.jpg', hora: '07:31' }] } };
const units = { id: 'unidades', kind: 'repeat', title: 'Unidades', required: true, state: 'partial', summary: [], results: [], itemTitle: 'Unidad', addLabel: '', min: 0, canAdd: false, template: [photoEntry], items: [{ id: 'd2', title: 'Unidad 2 · QAP-102', summary: [], results: [], sections: [taken] }] };
const pista = {
  document: {
    id: 'r7', type: 'CTL-PIS', title: 'Control de pista', status: 'draft',
    forms: { fotos: { type: 'object', properties: { foto: { type: 'string', title: 'Foto', 'x-input': 'photo' } } } },
    sections: [units], publish: { label: 'Publicar informe', missing: [] },
  },
};
const formOutcome: CommandOutcome = { commandId: 'c1', appId: 'p', appName: 'Portal', outcome: 'form', response: { responseType: 'form', form: { id: 'enviar_fotos_de_unidad', title: 'Fotos', schema: { type: 'object', properties: {} } } } };
const sentText: CommandOutcome = { commandId: 'c1', appId: 'p', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Se envió 1 foto al grupo.' } };

/** The server behind: the detail, the editor's link, the report's document by the same door as the form view, and the album's run. */
function serverWith() {
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body });
    const embedOf = /\/reports\/(r\d)\/embed$/.exec(url);
    if (embedOf) return new Response(JSON.stringify({ embed: link(embedOf[1]!) }), { status: 200 });
    if (url.endsWith('/reports/draft')) return new Response(JSON.stringify(pista), { status: 200 });
    if (url.endsWith('/reports/forms')) return new Response(JSON.stringify(formOutcome), { status: 200 });
    if (url.endsWith('/commands/c1/form')) return new Response(JSON.stringify(sentText), { status: 200 });
    return new Response(JSON.stringify({ detail }), { status: 200 });
  }));
  vi.stubGlobal('innerWidth', 1280);
  return calls;
}
const albumCalls = (calls: { url: string; body: unknown }[]) => calls.filter((call) => call.url.endsWith('/reports/forms')).map((call) => call.body as { kind: string });

async function openFramed(rowId: string, label: string) {
  render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
  fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
  fireEvent.click(within(screen.getByTestId(`fila-${rowId}`)).getByText(label));
  await screen.findByTestId('editor-portal-marco');
}

afterEach(async () => {
  await reportQueue.forget();
  await baseDe('qa-user').meta.clear();
  vi.unstubAllGlobals();
});

describe('«Unidades» over Portal\'s editor (José 30/11)', () => {
  it('a control de pista framed offers «Unidades»', async () => {
    // Arrange
    serverWith();
    // Act
    await openFramed('r7', 'Control de pista');
    // Assert
    expect(screen.getByTestId('editor-portal-unidades')).toHaveTextContent('Unidades');
  });

  it('a report without units shows no «Unidades»', async () => {
    serverWith();
    await openFramed('r8', 'Control de imprimación');
    expect(screen.queryByTestId('editor-portal-unidades')).toBeNull();
  });

  it('opening it lists the units with their card, the editor still underneath', async () => {
    // Arrange
    const calls = serverWith();
    await openFramed('r7', 'Control de pista');
    // Act
    fireEvent.click(screen.getByTestId('editor-portal-unidades'));
    // Assert
    expect(await screen.findByTestId('unidad-d2')).toHaveTextContent('QAP-102');
    expect(screen.getByTestId('terminar-d2')).toBeInTheDocument();
    expect(screen.getByTestId('editor-portal-marco')).toBeInTheDocument();
    expect(calls.find((call) => call.url.endsWith('/reports/draft'))?.body).toMatchObject({ type: 'CTL-PIS', report_id: 'r7' });
  });

  it('the review sends one call with its photos and the edited message, then says Portal\'s words', async () => {
    // Arrange
    const calls = serverWith();
    await openFramed('r7', 'Control de pista');
    fireEvent.click(screen.getByTestId('editor-portal-unidades'));
    fireEvent.click(await screen.findByTestId('terminar-d2'));
    fireEvent.change(await screen.findByTestId('album-mensaje'), { target: { value: 'Llegó la unidad 2' } });
    // Act
    fireEvent.click(screen.getByTestId('album-enviar'));
    // Assert
    expect(await screen.findByTestId('aviso-album')).toHaveTextContent('Se envió 1 foto al grupo.');
    await waitFor(() => expect(albumCalls(calls).filter((body) => body.kind === 'unit_album')).toEqual([expect.objectContaining({ report_id: 'r7', tramo_id: 'd2', fotos: ['https://lila.example.com/f/p1.jpg'], mensaje: 'Llegó la unidad 2' })]));
    expect(screen.queryByTestId('album-revision')).toBeNull();
    expect(screen.getByTestId('unidades-panel')).toBeInTheDocument();
  });

  it('closing the panel leaves the editor open', async () => {
    serverWith();
    await openFramed('r7', 'Control de pista');
    fireEvent.click(screen.getByTestId('editor-portal-unidades'));
    await screen.findByTestId('unidades-panel');
    fireEvent.click(screen.getByTestId('btn-cerrar-overlay'));
    expect(screen.queryByTestId('unidades-panel')).toBeNull();
    expect(screen.getByTestId('editor-portal')).toBeInTheDocument();
  });
});

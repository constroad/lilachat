import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { avisarTarjeta } from '@lilachat/shared';
import { TarjetaDelMensaje } from './TarjetaDelMensaje';
import { ConversacionContext, type ContextoDeLaConversacion } from '../contextoDeLaConversacion';
import type { ChatSummary, MensajeEnPantalla } from '../types';

/**
 * W3c (20/10): las tarjetas del chat en la web, como en la app. Lo que se fija
 * es el REQUEST (votar, responder) y lo que se ve con lo que el server manda.
 */
const chat: ChatSummary = { id: 'c1', kind: 'group', name: 'Obra', memberIds: ['yo', 'ana'], lastSeq: 9, unread: 0, lastMessage: null, othersReadSeq: 0, othersDeliveredSeq: 0 };
const respuestas: Record<string, { status: number; body: unknown }> = {};
let llamadas: { url: string; method: string; body: unknown }[] = [];

beforeEach(() => {
  llamadas = [];
  for (const clave of Object.keys(respuestas)) delete respuestas[clave];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const clave = Object.keys(respuestas).find((parte) => url.endsWith(parte));
      const respuesta = clave ? respuestas[clave]! : { status: 200, body: {} };
      return new Response(JSON.stringify(respuesta.body), { status: respuesta.status });
    })
  );
});

const mensaje = (tipo: 'encuesta' | 'evento' | 'recordatorio', id: string): MensajeEnPantalla => ({ chatId: 'c1', seq: 5, senderId: 'ana', clientKey: `k-${id}`, kind: 'text', body: 'tarjeta', at: new Date().toISOString(), ref: { tipo, id } });

function dibujar(m: MensajeEnPantalla, extra: Partial<ContextoDeLaConversacion> = {}) {
  const contexto: ContextoDeLaConversacion = { yo: 'yo', jwt: 'j', chat, detalle: null, nombres: new Map([['ana', 'Ana']]), citado: () => undefined, onAccion: vi.fn(), onVerFoto: vi.fn(), puedeFijar: false, fijados: new Set(), ...extra };
  render(
    <ConversacionContext.Provider value={contexto}>
      <TarjetaDelMensaje mensaje={m} mio={false} conAutor />
    </ConversacionContext.Provider>
  );
}

describe('la encuesta en el chat (web)', () => {
  it('muestra la pregunta y las opciones, y votar manda el índice', async () => {
    respuestas['/agenda/polls/p1'] = { status: 200, body: { poll: { id: 'p1', chatId: 'c1', question: '¿Qué llevamos?', options: [{ text: 'Arroz', votes: ['ana'] }, { text: 'Lasaña', votes: [] }], allowMultiple: false, anonymous: false } } };
    dibujar(mensaje('encuesta', 'p1'));
    expect(await screen.findByText('¿Qué llevamos?')).toBeTruthy();
    expect(screen.getByText('Encuesta de Ana')).toBeTruthy();
    await userEvent.click(screen.getByTestId('votar-p1-1'));
    await waitFor(() => expect(llamadas.find((l) => l.url.endsWith('/agenda/polls/p1/vote'))?.body).toEqual({ optionIndex: 1 }));
  });

  const options = [{ text: 'Arroz', votes: ['ana', 'yo'] }, { text: 'Lasaña', votes: ['beto'] }];
  const base = { id: 'p3', chatId: 'c1', question: '¿Qué llevamos?', options, allowMultiple: false, anonymous: false, personas: { ana: { phone: '900000002', name: 'Ana' }, beto: { phone: '900000003', name: 'Beto' } } };

  it('says who chose each option and the share behind it, and the bar moves with the vote', async () => {
    respuestas['/agenda/polls/p3'] = { status: 200, body: { poll: base } };
    dibujar(mensaje('encuesta', 'p3'));
    expect(await screen.findByText('Tú y Ana')).toBeTruthy();
    expect(screen.getByTestId('votar-p3-0')).toHaveTextContent('67 %');
    respuestas['/agenda/polls/p3/vote'] = { status: 200, body: { poll: { ...base, options: [{ text: 'Arroz', votes: ['ana'] }, { text: 'Lasaña', votes: ['beto', 'yo'] }] } } };
    await userEvent.click(screen.getByTestId('votar-p3-1'));
    expect(screen.getByTestId('barra-p3-1').style.transform).toBe('scaleX(0.67)');
    expect(screen.getByTestId('votar-p3-1')).toHaveAttribute('aria-pressed', 'true');
  });

  it('a vote the server refuses goes back and says why', async () => {
    respuestas['/agenda/polls/p4'] = { status: 200, body: { poll: { ...base, id: 'p4' } } };
    respuestas['/agenda/polls/p4/vote'] = { status: 400, body: { message: 'Esa encuesta ya se cerró.' } };
    dibujar(mensaje('encuesta', 'p4'));
    await userEvent.click(await screen.findByTestId('votar-p4-1'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esa encuesta ya se cerró.');
    expect(screen.getByTestId('votar-p4-0')).toHaveAttribute('aria-pressed', 'true');
  });

  it('only whoever asked closes it, after a question', async () => {
    respuestas['/agenda/polls/p5'] = { status: 200, body: { poll: { ...base, id: 'p5', esMia: true } } };
    respuestas['/agenda/polls/p5/close'] = { status: 200, body: { poll: { ...base, id: 'p5', esMia: true, closedAt: '2026-12-16T10:00:00.000Z' } } };
    dibujar(mensaje('encuesta', 'p5'));
    await userEvent.click(await screen.findByTestId('cerrar-encuesta-p5'));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Ya nadie podrá votar. Los resultados quedan a la vista.');
    expect(llamadas.some((l) => l.url.endsWith('/close'))).toBe(false);
    await userEvent.click(screen.getByTestId('btn-confirmar'));
    expect(await screen.findByText('3 votantes · Cerrada')).toBeTruthy();
    expect(screen.queryByTestId('cerrar-encuesta-p5')).toBeNull();
    expect(screen.getByTestId('votar-p5-0')).toBeDisabled();
  });

  it('anonymous: how many, never who; and nobody else closes it', async () => {
    respuestas['/agenda/polls/p6'] = { status: 200, body: { poll: { ...base, id: 'p6', anonymous: true, personas: {} } } };
    dibujar(mensaje('encuesta', 'p6'));
    expect(await screen.findByText('Resultados anónimos')).toBeTruthy();
    expect(screen.getByText('2 votos')).toBeTruthy();
    expect(screen.queryByTestId('eliminar-encuesta-p6')).toBeNull();
  });

  it('borrada (404) lo dice, sin reintentar para siempre', async () => {
    respuestas['/agenda/polls/p2'] = { status: 404, body: { message: 'no' } };
    dibujar(mensaje('encuesta', 'p2'));
    expect(await screen.findByText('Esta encuesta ya no está disponible.')).toBeTruthy();
  });
});

describe('el evento en el chat (web)', () => {
  it('responder «Voy» manda el rsvp; a quien lo creó no se le pregunta', async () => {
    respuestas['/agenda/events/e1'] = { status: 200, body: { event: { id: 'e1', chatId: 'c1', title: 'Almuerzo', startsAt: '2026-10-25T18:00:00.000Z', location: 'Av. Arequipa 1450', rsvpSummary: { yes: 4, maybe: 1, no: 0, pending: 2 }, myRsvp: null, mio: false } } };
    dibujar(mensaje('evento', 'e1'));
    expect(await screen.findByText('Almuerzo')).toBeTruthy();
    expect(screen.getByText('Av. Arequipa 1450')).toBeTruthy();
    expect(screen.getByTestId('evento-quienes-e1')).toHaveTextContent('4 van, 1 tal vez');
    await userEvent.click(screen.getByTestId('evento-quienes-e1'));
    expect(screen.getByRole('dialog')).toHaveTextContent('Almuerzo');
    await userEvent.click(screen.getByTestId('btn-cerrar-overlay'));
    await userEvent.click(screen.getByTestId('rsvp-e1-yes'));
    await waitFor(() => expect(llamadas.find((l) => l.url.endsWith('/agenda/events/e1/rsvp'))?.body).toEqual({ rsvp: 'yes' }));
  });

  it('se vuelve a pedir cuando el server avisa que cambió (ref.changed)', async () => {
    respuestas['/agenda/events/e2'] = { status: 200, body: { event: { id: 'e2', chatId: 'c1', title: 'Reunión', startsAt: '2026-10-27T00:00:00.000Z', rsvpSummary: { yes: 0, maybe: 0, no: 0, pending: 1 }, myRsvp: null, mio: true } } };
    dibujar(mensaje('evento', 'e2'));
    await screen.findByText('Reunión');
    expect(screen.queryByTestId('rsvp-e2-yes')).toBeNull();
    const antes = llamadas.filter((l) => l.url.endsWith('/agenda/events/e2')).length;
    avisarTarjeta({ tipo: 'evento', id: 'e2' });
    await waitFor(() => expect(llamadas.filter((l) => l.url.endsWith('/agenda/events/e2')).length).toBe(antes + 1));
  });
});

describe('the checklist in the chat (web)', () => {
  const checklistMessage = (id: string): MensajeEnPantalla => ({ ...mensaje('encuesta', id), ref: { tipo: 'checklist', id } });
  const checklist = { _id: 'k1', chatId: 'c1', title: 'Antes del vaciado', createdBy: 'yo', othersCanMark: true, othersCanAdd: true, items: [{ id: 't1', text: 'Señalización', doneBy: 'ana', doneAt: '2026-12-16T10:00:00.000Z' }, { id: 't2', text: 'Rodillo', doneBy: null, doneAt: null }] };

  it('its label counts, a tick shows at once and a refusal goes back', async () => {
    respuestas['/agenda/checklists/k1'] = { status: 200, body: { checklist } };
    respuestas['/agenda/checklists/k1/items/t2/toggle'] = { status: 403, body: { message: 'No puedes marcarla.' } };
    dibujar(checklistMessage('k1'));
    expect(await screen.findByText('Checklist, 1 de 2')).toBeTruthy();
    expect(screen.getByText(/Hecha por Ana/)).toBeTruthy();
    await userEvent.click(screen.getByTestId('checklist-marcar-1'));
    expect(await screen.findByText('No puedes marcarla.')).toBeTruthy();
    expect(screen.getByText('Checklist, 1 de 2')).toBeTruthy();
  });

  it('adds a task, and its author opens the options', async () => {
    respuestas['/agenda/checklists/k2'] = { status: 200, body: { checklist: { ...checklist, _id: 'k2' } } };
    respuestas['/agenda/checklists/k2/items'] = { status: 201, body: { checklist: { ...checklist, _id: 'k2', items: [...checklist.items, { id: 't3', text: 'Vibradora', doneBy: null, doneAt: null }] } } };
    dibujar(checklistMessage('k2'));
    await userEvent.click(await screen.findByTestId('checklist-agregar'));
    await userEvent.type(screen.getByTestId('checklist-nueva-tarea'), 'Vibradora{Enter}');
    expect(await screen.findByText('Checklist, 1 de 3')).toBeTruthy();
    expect(llamadas.find((l) => l.url.endsWith('/k2/items'))?.body).toEqual({ text: 'Vibradora' });
    await userEvent.click(screen.getByTestId('checklist-opciones'));
    expect(screen.getByTestId('opciones-checklist-titulo')).toHaveValue('Antes del vaciado');
    await userEvent.click(screen.getByTestId('opciones-checklist-eliminar'));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('No se puede deshacer.');
  });
});

describe('el recordatorio en el chat (web)', () => {
  it('título, cuándo suena y la descripción con su link tocable', async () => {
    respuestas['/agenda/reminders/r1'] = { status: 200, body: { reminder: { _id: 'r1', title: 'Hacer ejercicios', note: 'Rutina: https://youtu.be/sd4cF1Teoig', startsAt: '2030-10-21T11:30:00.000Z', recurrence: 'daily', active: true, chatId: 'c1' } } };
    dibujar(mensaje('recordatorio', 'r1'));
    expect(await screen.findByText('Hacer ejercicios')).toBeTruthy();
    expect(screen.getByText(/Diario/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'https://youtu.be/sd4cF1Teoig' }).getAttribute('href')).toBe('https://youtu.be/sd4cF1Teoig');
  });

  it('quien puede editarlo lo abre para editar', async () => {
    const recordatorio = { _id: 'r2', title: 'Pagar la luz', startsAt: '2030-10-21T14:00:00.000Z', recurrence: 'once', active: true, chatId: 'c1' };
    respuestas['/agenda/reminders/r2'] = { status: 200, body: { reminder: recordatorio } };
    const onEditarRecordatorio = vi.fn();
    dibujar(mensaje('recordatorio', 'r2'), { onEditarRecordatorio });
    await userEvent.click(await screen.findByTestId('editar-recordatorio-r2'));
    expect(onEditarRecordatorio).toHaveBeenCalledWith(expect.objectContaining({ _id: 'r2', title: 'Pagar la luz' }));
  });

  it('deleted an hour after ringing (17/12), the card says so without reopening the chat', async () => {
    const reminder = { _id: 'r3', title: 'Pagar el agua', startsAt: '2026-12-17T14:00:00.000Z', recurrence: 'once', active: false, deleteAfter: true, chatId: 'c1' };
    respuestas['/agenda/reminders/r3'] = { status: 200, body: { reminder } };
    dibujar(mensaje('recordatorio', 'r3'));
    expect(await screen.findByText('Pagar el agua')).toBeTruthy();
    respuestas['/agenda/reminders/r3'] = { status: 404, body: { message: 'no' } };
    act(() => avisarTarjeta({ chatId: 'c1', tipo: 'recordatorio', id: 'r3' }));
    expect(await screen.findByText('Este recordatorio ya no está.')).toBeTruthy();
    expect(screen.queryByText('Pagar el agua')).toBeNull();
  });
});

/** José 25/10: the reminder shows when it warns in advance and where it is, with «Maps o Waze». */
describe('el recordatorio con ubicación y avisos previos (web)', () => {
  const withExtra = (extra: Record<string, unknown>) => ({ _id: 'r9', title: 'Reunión', startsAt: '2030-10-21T14:00:00.000Z', recurrence: 'once', active: true, chatId: 'c1', ...extra });

  it('dice cuándo avisa antes', async () => {
    respuestas['/agenda/reminders/r9'] = { status: 200, body: { reminder: withExtra({ advance: [60, 15] }) } };
    dibujar(mensaje('recordatorio', 'r9'));
    expect(await screen.findByText('Avisa 1 h y 15 min antes')).toBeTruthy();
  });

  it('la ubicación ofrece abrirla en Maps o en Waze', async () => {
    respuestas['/agenda/reminders/r9'] = { status: 200, body: { reminder: withExtra({ location: 'Av. Javier Prado 123' }) } };
    dibujar(mensaje('recordatorio', 'r9'));
    expect(await screen.findByText('Av. Javier Prado 123')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir en Google Maps' }).getAttribute('href')).toContain('https://www.google.com/maps/search/?api=1&query=Av.%20Javier%20Prado%20123');
    expect(screen.getByRole('link', { name: 'Abrir en Waze' }).getAttribute('href')).toContain('https://waze.com/ul?q=Av.%20Javier%20Prado%20123');
  });

  it('los enlaces se abren aparte, sin pasar el origen', async () => {
    respuestas['/agenda/reminders/r9'] = { status: 200, body: { reminder: withExtra({ location: 'Planta Lurín' }) } };
    dibujar(mensaje('recordatorio', 'r9'));
    const maps = await screen.findByRole('link', { name: 'Abrir en Google Maps' });
    expect(maps.getAttribute('target')).toBe('_blank');
    expect(maps.getAttribute('rel')).toContain('noopener');
  });

  it('sin ubicación ni avisos no muestra nada de eso', async () => {
    respuestas['/agenda/reminders/r9'] = { status: 200, body: { reminder: withExtra({}) } };
    dibujar(mensaje('recordatorio', 'r9'));
    await screen.findByText('Reunión');
    expect(screen.queryByRole('link', { name: 'Abrir en Waze' })).toBeNull();
    expect(screen.queryByText(/Avisa /)).toBeNull();
  });
});


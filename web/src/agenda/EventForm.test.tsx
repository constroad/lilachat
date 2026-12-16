import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AgendaEvent } from '@lilachat/shared';
import { CreateEventOverlay } from './CreateEventPanel';
import { EventDetailSheet } from './EventDetailPane';

/** The event on the web reaches what the app had and the server already took (16/12): end, description, options, edit, cancel and invite. */
let calls: { url: string; method: string; body: unknown }[] = [];
const IN_TWO_DAYS = new Date(Date.now() + 2 * 86_400_000);
const event: AgendaEvent = {
  id: 'e1',
  chatId: 'c1',
  title: 'Reunión de obra',
  description: 'Avance',
  location: 'https://meet.google.com/abc',
  startsAt: IN_TWO_DAYS.toISOString(),
  endsAt: new Date(IN_TWO_DAYS.getTime() + 3_600_000).toISOString(),
  rsvpSummary: { yes: 1, maybe: 0, no: 0, pending: 0 },
  myRsvp: 'yes',
  mio: true,
  puedoInvitar: true,
  createdBy: 'yo',
  chat: { kind: 'group', name: 'Obra' },
  attendees: [{ userId: 'yo', rsvp: 'yes' }, { userId: 'u3', rsvp: 'yes' }],
  personas: { u3: { phone: '999333444', name: 'Martín' } },
};

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.includes('/contacts')) return new Response(JSON.stringify({ groups: [{ letter: 'M', contacts: [{ id: 'u2', name: 'Mamá', phone: '999111222' }, { id: 'u3', name: 'Martín', phone: '999333444' }] }] }), { status: 200 });
      return new Response(JSON.stringify({ id: 'x1', ok: true }), { status: 200 });
    })
  );
});
const sent = (method: string, part: string) => calls.find((call) => call.method === method && call.url.includes(part));

describe('a new event', () => {
  it('the end comes out only when it is added, and everything travels with the app\'s names', async () => {
    render(<CreateEventOverlay jwt="j" chat={{ id: 'c1', name: 'Obra' }} onClose={() => {}} onCreated={() => {}} />);
    await userEvent.type(screen.getByTestId('titulo-evento'), 'Reunión');
    await userEvent.type(screen.getByTestId('descripcion-evento'), 'Avance');
    expect(screen.queryByTestId('fila-termina')).toBeNull();
    await userEvent.click(screen.getByTestId('fila-fin'));
    expect(screen.getByTestId('fila-termina')).toBeTruthy();
    await userEvent.click(screen.getByTestId('fila-donde'));
    await userEvent.type(screen.getByTestId('lugar-evento'), 'Oficina');
    await userEvent.click(screen.getByTestId('evento-recordar'));
    await userEvent.click(screen.getByTestId('evento-invitar'));
    await userEvent.click(screen.getByTestId('btn-crear-evento'));
    await waitFor(() => expect(sent('POST', '/agenda/events')).toBeTruthy());
    const body = sent('POST', '/agenda/events')!.body as Record<string, string>;
    expect(body).toMatchObject({ chatId: 'c1', title: 'Reunión', description: 'Avance', location: 'Oficina', remindGuests: false, guestsCanInvite: true });
    expect(new Date(body.endsAt!).getTime()).toBeGreaterThan(new Date(body.startsAt!).getTime());
  });

  it('the X takes the end off', async () => {
    render(<CreateEventOverlay jwt="j" chat={{ id: 'c1' }} onClose={() => {}} onCreated={() => {}} />);
    await userEvent.click(screen.getByTestId('fila-fin'));
    await userEvent.click(screen.getByTestId('btn-quitar-fin'));
    expect(screen.queryByTestId('fila-termina')).toBeNull();
    expect(screen.getByTestId('fila-fin')).toBeTruthy();
  });

  it('an hour that went by is said and nothing is sent', async () => {
    render(<CreateEventOverlay jwt="j" chat={{ id: 'c1' }} onClose={() => {}} onCreated={() => {}} />);
    await userEvent.type(screen.getByTestId('titulo-evento'), 'Reunión');
    await userEvent.click(screen.getByTestId('fila-empieza'));
    fireEvent.change(screen.getByTestId('fecha-evento'), { target: { value: '2020-01-01T10:00' } });
    await userEvent.click(screen.getByTestId('btn-crear-evento'));
    expect(screen.getByTestId('error-formulario')).toHaveTextContent('Esa hora ya pasó');
    expect(sent('POST', '/agenda/events')).toBeUndefined();
  });
});

describe('an event of mine', () => {
  it('is edited with what it has, and the guests are not asked again', async () => {
    const onCreated = vi.fn();
    render(<CreateEventOverlay jwt="j" editing={event} onClose={() => {}} onCreated={onCreated} />);
    expect(screen.queryByTestId('fila-invitados')).toBeNull();
    const title = screen.getByTestId('titulo-evento');
    await userEvent.clear(title);
    await userEvent.type(title, 'Reunión semanal');
    await userEvent.click(screen.getByTestId('btn-crear-evento'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(sent('PATCH', '/agenda/events/e1')?.body).toMatchObject({ title: 'Reunión semanal', description: 'Avance', startsAt: event.startsAt, endsAt: event.endsAt });
  });

  it('is cancelled only after saying yes', async () => {
    render(<CreateEventOverlay jwt="j" editing={event} onClose={() => {}} onCreated={() => {}} />);
    await userEvent.click(screen.getByTestId('btn-cancelar-evento'));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('desaparece de la agenda de todos los invitados');
    expect(sent('DELETE', '/agenda/events/e1')).toBeUndefined();
    await userEvent.click(screen.getByTestId('btn-confirmar'));
    await waitFor(() => expect(sent('DELETE', '/agenda/events/e1')).toBeTruthy());
  });
});

describe('EventDetailSheet', () => {
  it('invites only who is not in it yet', async () => {
    const onInvited = vi.fn();
    render(<EventDetailSheet event={event} me="yo" jwt="j" onAnswer={() => {}} onClose={() => {}} onInvited={onInvited} />);
    await userEvent.click(screen.getByTestId('btn-invitar-evento'));
    await userEvent.click(await screen.findByTestId('contacto-u2'));
    expect(screen.queryByTestId('contacto-u3')).toBeNull();
    await userEvent.click(screen.getByTestId('btn-confirmar-invitar'));
    await waitFor(() => expect(onInvited).toHaveBeenCalled());
    expect(sent('POST', '/agenda/events/e1/invitar')?.body).toEqual({ userIds: ['u2'] });
  });

  it('whoever made it is not asked if they go; without «onEdit» it is not offered', () => {
    render(<EventDetailSheet event={event} me="yo" jwt="j" onAnswer={() => {}} onClose={() => {}} />);
    expect(screen.queryByTestId('rsvp-e1-yes')).toBeNull();
    expect(screen.queryByTestId('btn-editar-evento')).toBeNull();
  });

  it('a video call opens its link instead of a map', () => {
    render(<EventDetailSheet event={event} me="yo" jwt="j" onAnswer={() => {}} onClose={() => {}} />);
    expect(screen.getByText('Abrir').getAttribute('href')).toBe('https://meet.google.com/abc');
    expect(screen.queryByLabelText('Abrir en Waze')).toBeNull();
  });
});

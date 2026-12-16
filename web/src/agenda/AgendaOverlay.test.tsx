import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgendaOverlay } from './AgendaOverlay';

/** «Pendientes» on the web (prototype `plista`, 16/12): the «+» at the top asks what to make, and Escape goes one step back. */
const checklist = { _id: 'k1', chatId: 'c1', title: 'Vaciado', createdBy: 'otro', othersCanMark: true, othersCanAdd: true, cardSeq: 7, items: [{ id: 't1', text: 'Foto del tramo', assignee: 'yo' }] };
let calls: string[] = [];

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url);
      const body = url.endsWith('/checklists/mine') ? { checklists: [checklist] } : url.endsWith('/events') ? { events: [] } : url.endsWith('/polls') ? { polls: [] } : {};
      return new Response(JSON.stringify(body), { status: 200 });
    })
  );
});

function open(over: Partial<React.ComponentProps<typeof AgendaOverlay>> = {}) {
  const props = { jwt: 'j', myUserId: 'yo', onClose: vi.fn(), onCreateEvent: vi.fn(), onCreatePoll: vi.fn(), onCreateReminder: vi.fn(), onEditarRecordatorio: vi.fn(), chatNameOf: () => 'Obra', onOpenTask: vi.fn(), ...over };
  render(<AgendaOverlay {...props} />);
  return props;
}

describe('AgendaOverlay', () => {
  it('«+» offers an event, a reminder and a poll', async () => {
    const props = open();
    expect(screen.queryByTestId('btn-nuevo-evento')).toBeNull();
    await userEvent.click(screen.getByTestId('btn-crear-agenda'));
    expect(screen.getByRole('dialog', { name: '¿Qué quieres crear?' })).toBeTruthy();
    expect(screen.getByTestId('btn-nuevo-recordatorio')).toBeTruthy();
    expect(screen.getByTestId('btn-nueva-encuesta')).toBeTruthy();
    await userEvent.click(screen.getByTestId('btn-nuevo-evento'));
    expect(props.onCreateEvent).toHaveBeenCalledTimes(1);
  });

  it('Escape closes the sheet, not the page under it', async () => {
    const props = open();
    await userEvent.click(screen.getByTestId('btn-crear-agenda'));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('btn-nuevo-evento')).toBeNull();
    expect(props.onClose).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('«Mis tareas» says how many, ticks one and opens its chat on the checklist', async () => {
    const props = open();
    await waitFor(() => expect(screen.getByTestId('pestana-tareas')).toHaveTextContent('Mis tareas · 1'));
    await userEvent.click(screen.getByTestId('pestana-tareas'));
    expect(screen.getByTestId('tareas-none')).toHaveTextContent('Vaciado · Obra');
    await userEvent.click(screen.getByTestId('mi-tarea-t1'));
    expect(props.onOpenTask).toHaveBeenCalledWith('c1', 7);
    await userEvent.click(screen.getByTestId('marcar-tarea-t1'));
    await waitFor(() => expect(calls.some((url) => url.endsWith('/agenda/checklists/k1/items/t1/toggle'))).toBe(true));
  });

  it('nothing pending says so; the polls keep their place', async () => {
    const props = open();
    expect(await screen.findByTestId('pendientes-vacio')).toBeTruthy();
    await userEvent.click(screen.getByTestId('pestana-encuestas'));
    expect(await screen.findByTestId('encuestas-vacio')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Nueva encuesta' }));
    expect(props.onCreatePoll).toHaveBeenCalledTimes(1);
  });
});

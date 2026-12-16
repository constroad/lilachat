import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreateChecklistOverlay } from './CreateChecklistOverlay';

let bodies: unknown[] = [];
beforeEach(() => {
  bodies = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => (bodies.push(JSON.parse(String(init?.body))), new Response(JSON.stringify({ id: 'k' }), { status: 201 }))));
});

describe('CreateChecklistOverlay', () => {
  it('writing in the last task opens another; what is empty does not travel', async () => {
    const onClose = vi.fn();
    render(<CreateChecklistOverlay jwt="j" chatId="c1" onClose={onClose} />);
    expect(screen.getByTestId('btn-enviar-checklist')).toBeDisabled();
    await userEvent.type(screen.getByTestId('checklist-titulo'), 'Vaciado');
    await userEvent.type(screen.getByTestId('checklist-tarea-input-0'), 'Encofrado{Enter}');
    expect(screen.getByTestId('checklist-tarea-input-1')).toHaveFocus();
    await userEvent.type(screen.getByTestId('checklist-tarea-input-2'), 'Curado');
    expect(screen.getByTestId('checklist-tarea-input-3').getAttribute('placeholder')).toBe('Agregar tarea');
    await userEvent.click(screen.getByTestId('checklist-agregar'));
    await userEvent.click(screen.getByTestId('btn-enviar-checklist'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(bodies[0]).toEqual({ chatId: 'c1', title: 'Vaciado', items: ['Encofrado', 'Curado'], othersCanMark: true, othersCanAdd: false, pin: true });
  });

  it('a removed task does not go, and from a thread it is not pinned', async () => {
    render(<CreateChecklistOverlay jwt="j" chatId="c1" threadOf={9} onClose={() => {}} />);
    expect(screen.queryByTestId('checklist-fijar')).toBeNull();
    await userEvent.type(screen.getByTestId('checklist-titulo'), 'Vaciado');
    await userEvent.type(screen.getByTestId('checklist-tarea-input-0'), 'Encofrado');
    await userEvent.type(screen.getByTestId('checklist-tarea-input-1'), 'Error');
    await userEvent.click(screen.getByLabelText('Quitar la tarea 2'));
    await userEvent.click(screen.getByTestId('btn-enviar-checklist'));
    await waitFor(() => expect(bodies[0]).toMatchObject({ items: ['Encofrado'], hiloDe: 9 }));
  });
});

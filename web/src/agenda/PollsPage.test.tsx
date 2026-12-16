import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PollsPage } from './PollsPage';

const poll = (id: string, extra: object = {}) => ({
  id,
  chatId: 'c1',
  question: '¿Trabajamos el sábado?',
  options: [{ text: 'Sí', votes: ['ana'] }, { text: 'No', votes: [] }],
  allowMultiple: false,
  anonymous: false,
  chat: { kind: 'group', name: '#obra-miraflores' },
  autor: { id: 'ana', phone: '900000002', name: 'Ana Torres' },
  personas: { ana: { phone: '900000002', name: 'Ana Torres' } },
  ...extra,
});

let calls: { url: string; method: string }[] = [];
let answer: { status: number; body: unknown };

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET' });
      if (init?.method === 'DELETE') return new Response(JSON.stringify({ ok: true }), { status: 200 });
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    })
  );
});

const open = (onCreate = vi.fn()) => {
  render(<PollsPage jwt="j" me="me" onCreate={onCreate} onClose={vi.fn()} />);
  return onCreate;
};

describe('PollsPage', () => {
  it('says which chat and who asked, and the «+» creates one', async () => {
    answer = { status: 200, body: { polls: [poll('p1')] } };
    const onCreate = open();
    expect(await screen.findByText('#obra-miraflores · Ana Torres')).toBeInTheDocument();
    expect(screen.queryByTestId('eliminar-encuesta-p1')).toBeNull();
    await userEvent.click(screen.getByTestId('btn-nueva-encuesta'));
    expect(onCreate).toHaveBeenCalled();
  });

  it('whoever asked deletes it after confirming, and it leaves the list', async () => {
    answer = { status: 200, body: { polls: [poll('p1', { esMia: true }), poll('p2')] } };
    open();
    await userEvent.click(await screen.findByTestId('eliminar-encuesta-p1'));
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
    await userEvent.click(screen.getByTestId('btn-confirmar'));
    await waitFor(() => expect(screen.queryByTestId('encuesta-p1')).toBeNull());
    expect(calls.find((call) => call.method === 'DELETE')?.url).toContain('/agenda/polls/p1');
    expect(screen.getByTestId('encuesta-p2')).toBeInTheDocument();
  });

  it('a failure is not «no polls»: it offers to try again', async () => {
    answer = { status: 500, body: { message: 'x' } };
    open();
    const retry = await screen.findByTestId('encuestas-error');
    expect(screen.queryByTestId('encuestas-vacio')).toBeNull();
    answer = { status: 200, body: { polls: [] } };
    await userEvent.click(retry);
    expect(await screen.findByTestId('encuestas-vacio')).toBeInTheDocument();
  });
});

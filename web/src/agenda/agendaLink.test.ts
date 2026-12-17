import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { agendaAsked, agendaOpened, catchAgendaLink } from './agendaLink';

/** 16/12: the agenda's notices reach the web; each one shows and leads somewhere. */
describe('an agenda notice on the web', () => {
  const CHAT = 'b'.repeat(24);
  const worker = () => {
    const handlers: Record<string, (event: Record<string, unknown>) => void> = {};
    const showNotification = vi.fn(async (_title: string, _options: { tag: string }) => undefined);
    const openWindow = vi.fn(async () => undefined);
    const self = { addEventListener: (type: string, handler: (event: Record<string, unknown>) => void) => void (handlers[type] = handler), location: { origin: 'https://qa.test' }, registration: { showNotification }, clients: { matchAll: async () => [], openWindow } };
    new Function('self', 'caches', readFileSync(join(__dirname, '..', '..', 'public', 'sw.js'), 'utf8'))(self, {});
    const show = (title: string, data: object) => handlers.push!({ data: { json: () => ({ title, body: 'x', data }) }, waitUntil: () => undefined });
    const tap = async (data: object) => {
      const waits: Promise<unknown>[] = [];
      handlers.notificationclick!({ notification: { close: vi.fn(), data }, waitUntil: (one: Promise<unknown>) => waits.push(one) });
      await Promise.all(waits);
    };
    return { show, tap, showNotification, openWindow };
  };

  it('two reminders of a chat and its messages do not replace each other', () => {
    const { show, showNotification } = worker();
    show('Pagar luz', { chatId: CHAT, tipo: 'agenda' });
    show('Pagar agua', { chatId: CHAT, tipo: 'agenda' });
    show('Ana', { chatId: CHAT });
    expect(new Set(showNotification.mock.calls.map(([, options]) => options.tag)).size).toBe(3);
  });

  it('the one of a chat opens the chat, a personal one the Agenda', async () => {
    const { tap, openWindow } = worker();
    await tap({ chatId: CHAT, tipo: 'agenda' });
    await tap({ chatId: '', tipo: 'agenda' });
    expect(openWindow.mock.calls).toEqual([[`/c/${CHAT}`], ['/agenda']]);
  });

  it('the link waits for the app, once', () => {
    const history = { replaceState: vi.fn() };
    catchAgendaLink({ pathname: '/agenda/otra' }, history);
    expect(agendaAsked()).toBe(false);
    catchAgendaLink({ pathname: '/agenda' }, history);
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/');
    expect(agendaAsked()).toBe(true);
    agendaOpened();
    expect(agendaAsked()).toBe(false);
  });
});

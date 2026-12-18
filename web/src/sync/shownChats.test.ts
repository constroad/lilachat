import { describe, expect, it } from 'vitest';
import type { ChatMessage, ChatSummary, MensajeEnPantalla } from '../chat/types';
import { shownChats, shownMessages } from './shownChats';

const chat = (id: string) => ({ id }) as ChatSummary;

/** José 17/12: the server had answered and the screen waited for the phone's base to write. */
describe('the chats on screen', () => {
  it('the server list shows while the base has not written it', () => {
    expect(shownChats(null, [chat('a')])).toEqual([chat('a')]);
    expect(shownChats([], [chat('a')])).toEqual([chat('a')]);
  });
  it('once the base has chats, the base rules', () => expect(shownChats([chat('b')], [chat('a')])).toEqual([chat('b')]));
  it('nothing from either: still loading, or truly no chats', () => {
    expect(shownChats(null, null)).toBeNull();
    expect(shownChats([], null)).toEqual([]);
    expect(shownChats([], [])).toEqual([]);
  });
});

/** José 17/12: a chat opened on the PWA said «no hay mensajes» while the phone's base had not written its page. */
describe('the messages on screen', () => {
  const message = (seq: number) => ({ chatId: 'c', seq, body: `m${seq}` }) as ChatMessage;
  const sending = { chatId: 'c', seq: Number.MAX_SAFE_INTEGER, body: 'new', estado: 'enviando' } as MensajeEnPantalla;

  it('the server page shows while the base is empty or still reading', () => {
    expect(shownMessages([], [message(1)])).toEqual([message(1)]);
    expect(shownMessages(null, [message(1)])).toEqual([message(1)]);
  });
  it('what is being sent stays after the server page', () => expect(shownMessages([sending], [message(1)])).toEqual([message(1), sending]));
  it('once the base has a confirmed message, the base rules', () => expect(shownMessages([message(2)], [message(1)])).toEqual([message(2)]));
  it('without the server page, the base answers alone: «loading» is not «no messages»', () => {
    expect(shownMessages(null, null)).toBeNull();
    expect(shownMessages([], null)).toEqual([]);
  });
});

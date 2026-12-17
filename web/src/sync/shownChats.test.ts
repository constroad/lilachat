import { describe, expect, it } from 'vitest';
import type { ChatSummary } from '../chat/types';
import { shownChats } from './shownChats';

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

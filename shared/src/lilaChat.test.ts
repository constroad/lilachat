import { describe, expect, it, vi } from 'vitest';
import { LilaChats, OWN_OBRIX, isOwnObrixChat, lilaChatPath, ownLilaLine } from './lilaChat.js';
import { spaceSections } from './spaceSections.js';

describe("each person's own chat with Lila (José 17/12)", () => {
  it('a plain line goes to her as /lila; a command or nothing stays as it is', () => {
    expect(ownLilaLine('  cuánto cemento queda ')).toBe('/obrix cuánto cemento queda');
    expect(ownLilaLine('/despacho 4')).toBeNull();
    expect(ownLilaLine('   ')).toBeNull();
  });

  it('asks once per space, keeps the answer, and none when the space has no Lila', async () => {
    const chats = new LilaChats();
    const ask = vi.fn(async (spaceId: string) => (spaceId === 'w1' ? { chatId: 'c1', appId: 'a1' } : null));
    await Promise.all([chats.load('w1', ask), chats.load('w1', ask), chats.load('w2', ask)]);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(chats.of('w1')).toEqual({ chatId: 'c1', appId: 'a1' });
    expect(chats.of('w2')).toBeNull();
    expect(chats.of('w3')).toBeUndefined();
    expect(lilaChatPath('w1')).toBe('/api/workspaces/w1/lila-chat');
  });

  it('a failed ask is asked again; signing out forgets them all', async () => {
    const chats = new LilaChats();
    await chats.load('w1', async () => { throw new Error('no signal'); });
    expect(chats.of('w1')).toBeUndefined();
    await chats.load('w1', async () => ({ chatId: 'c1', appId: 'a1' }));
    expect(chats.of('w1')?.chatId).toBe('c1');
    chats.forget();
    expect(chats.of('w1')).toBeUndefined();
  });

  it('a row of «Apps», first there; never pinned on top (José 18/12)', () => {
    const chats = [
      { id: 'c1', kind: 'direct' as const, appId: 'a1', name: 'Lila', lastAt: '2026-12-01' },
      { id: 'c2', kind: 'direct' as const, appId: 'a2', name: 'Otra', lastAt: '2026-12-02' },
    ];
    const sections = spaceSections(chats, 'c1');
    expect(sections[0]?.key).toBe('channels');
    expect(sections.find((one) => one.key === 'apps')?.chats.map((chat) => chat.id)).toEqual(['c1', 'c2']);
    expect(spaceSections(chats).find((one) => one.key === 'apps')?.chats.map((chat) => chat.id)).toEqual(['c2', 'c1']);
  });

  it('the own chat shows as «Obrix», the assistant only the person sees; other app chats keep their name (José 18/12)', () => {
    expect(OWN_OBRIX).toEqual({ name: 'Obrix', subtitle: 'Tu asistente · solo tú lo ves' });
    expect(isOwnObrixChat('c1', { chatId: 'c1', appId: 'a1' })).toBe(true);
    expect(isOwnObrixChat('c2', { chatId: 'c1', appId: 'a1' })).toBe(false);
    expect(isOwnObrixChat('c1', null)).toBe(false);
    expect(isOwnObrixChat(undefined, { chatId: 'c1', appId: 'a1' })).toBe(false);
  });
});

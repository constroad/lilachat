import { describe, expect, it, vi } from 'vitest';
import type { ProspectView } from './prospectBoard.js';
import type { ChangeOutcome } from './prospectChange.js';
import { dismissProspect, looksLikeSupplier, quietedChats, validateListingChange, type DismissDesk, type UndoToast } from './prospectDismiss.js';

/** «No es cliente» (José 16/12, via agentes): someone who wrote from the ads to SELL leaves the inbox from its row. */
const prospect = (extra: Partial<ProspectView> = {}): ProspectView => ({ id: 'dali:p1', chatId: 'c1', name: 'Publicidad Lima SAC', phone: '51987100099', lastActivityAt: '2026-12-16T15:00:00.000Z', attendedBy: 'dali', version: 3, createdAt: '2026-12-16T14:00:00.000Z', ...extra });

describe('validateListingChange', () => {
  it('takes the version the seller saw and where the person goes', () => {
    expect(validateListingChange({ version: 3, listing: 'chat' })).toEqual({ ok: true, change: { version: 3, listing: 'chat' } });
    expect(validateListingChange({ version: 0, listing: 'prospect' })).toMatchObject({ ok: true });
  });

  it('refuses anything else', () => {
    for (const raw of [null, {}, { version: 3 }, { listing: 'chat' }, { version: -1, listing: 'chat' }, { version: 1.5, listing: 'chat' }, { version: 1, listing: 'spam' }]) expect(validateListingChange(raw).ok).toBe(false);
  });
});

describe('looksLikeSupplier', () => {
  it('Dali marked it lost and no person decided yet: «No es cliente» shows on the row', () => {
    expect(looksLikeSupplier(prospect({ stage: 'lost' }))).toBe(true);
    expect(looksLikeSupplier(prospect({ stage: 'lost', result: { outcome: 'lost', at: '2026-12-16T15:00:00.000Z' } }))).toBe(false);
    expect(looksLikeSupplier(prospect({ stage: 'to_quote' }))).toBe(false);
    expect(looksLikeSupplier(prospect({ stage: 'lost', listing: 'chat' }))).toBe(false);
  });
});

describe('quietedChats', () => {
  const chat = (id: string, unread: number, lastSeq: number) => ({ id, unread, lastSeq });

  it('what a dismissed person had unread does not move to the Chats tab', () => {
    expect(quietedChats([chat('c1', 4, 9)], [prospect({ listing: 'chat', quietSeq: 9 })])).toEqual([chat('c1', 0, 9)]);
  });

  it('what they write afterwards counts', () => {
    expect(quietedChats([chat('c1', 5, 11)], [prospect({ listing: 'chat', quietSeq: 9 })])).toEqual([chat('c1', 2, 11)]);
  });

  it('changes nothing else, and keeps the same list when there is nothing to quiet', () => {
    const chats = [chat('c1', 4, 9), chat('c2', 1, 3)];
    expect(quietedChats(chats, [prospect({ quietSeq: undefined })])).toBe(chats);
    expect(quietedChats(chats, [prospect({ listing: 'chat' })])).toBe(chats);
    expect(quietedChats(chats, [prospect({ listing: 'prospect', quietSeq: 9 })])).toBe(chats);
  });
});

describe('dismissProspect', () => {
  const saved = (extra: Partial<ProspectView>): ChangeOutcome => ({ ok: true, prospect: prospect(extra) });
  const deskWith = (answers: ChangeOutcome[]) => {
    const toasts: (UndoToast | null)[] = [];
    const shown: ProspectView[] = [];
    const desk = { save: vi.fn(async () => answers.shift()!), show: vi.fn((one: ProspectView) => void shown.push(one)), reload: vi.fn(), tell: vi.fn(), toast: vi.fn((one: UndoToast | null) => void toasts.push(one)) } satisfies DismissDesk;
    return { desk, toasts, shown };
  };

  it('leaves at once, before the server answers, with «Deshacer»', async () => {
    const { desk, toasts, shown } = deskWith([saved({ listing: 'chat', version: 4, quietSeq: 9 })]);
    const done = dismissProspect(prospect(), 9, desk);
    expect(shown[0]).toMatchObject({ listing: 'chat', quietSeq: 9 });
    expect(toasts[0]).toMatchObject({ text: 'No es cliente: Publicidad Lima SAC' });
    expect(toasts[0]?.undo).toBeTypeOf('function');
    await done;
    expect(desk.save).toHaveBeenCalledWith(expect.objectContaining({ version: 3 }), 'chat');
    expect(shown.at(-1)).toMatchObject({ version: 4 });
  });

  it('the server refuses: the row comes back with the reason and no undo is left', async () => {
    const { desk, toasts, shown } = deskWith([{ ok: false, stale: false, message: 'Sin conexión' }]);
    await dismissProspect(prospect(), 9, desk);
    expect(shown.at(-1)).toEqual(prospect());
    expect(desk.tell).toHaveBeenCalledWith('Sin conexión');
    expect(toasts.at(-1)).toBeNull();
    expect(desk.reload).not.toHaveBeenCalled();
  });

  it('someone changed it first: the list is read again', async () => {
    const { desk } = deskWith([{ ok: false, stale: true, message: 'Alguien lo cambió' }]);
    await dismissProspect(prospect(), 9, desk);
    expect(desk.reload).toHaveBeenCalledOnce();
  });

  it('«Deshacer» comes back at once, with the version the server left, even tapped before it answered', async () => {
    const { desk, toasts, shown } = deskWith([saved({ listing: 'chat', version: 4, quietSeq: 9 }), saved({ listing: 'prospect', version: 5 })]);
    const done = dismissProspect(prospect(), 9, desk);
    const undone = toasts[0]!.undo!();
    expect(shown.at(-1)?.listing).not.toBe('chat');
    await Promise.all([done, undone]);
    expect(desk.save).toHaveBeenLastCalledWith(expect.objectContaining({ version: 4 }), 'prospect');
    expect(shown.at(-1)).toMatchObject({ listing: 'prospect', version: 5 });
    expect(shown.slice(1).every((one) => one.listing !== 'chat')).toBe(true);
  });

  it('an undo the server refuses leaves it dismissed and says why', async () => {
    const { desk, toasts, shown } = deskWith([saved({ listing: 'chat', version: 4, quietSeq: 9 }), { ok: false, stale: false, message: 'Sin conexión' }]);
    await dismissProspect(prospect(), 9, desk);
    await toasts[0]!.undo!();
    expect(shown.at(-1)).toMatchObject({ listing: 'chat', version: 4 });
    expect(desk.tell).toHaveBeenCalledWith('Sin conexión');
  });
});

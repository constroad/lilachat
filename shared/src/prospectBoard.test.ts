import { describe, expect, it } from 'vitest';
import { daliChatSections, daliTabUnread, funnelOf, followUpsOf, inboxOf, inboxUnreadByView, inboxSectionOf, isSalesProspect, lacksNextAction, levelOf, missingLabelsOf, originOf, overdueOf, shownStageOf, unreadFirst, type ProspectView } from './prospectBoard.js';

/** Dali's inbox and funnel (dl-01, dl-08, BOTS-API «Fase 2: contrato»): every rule is code, never data. */
const now = new Date('2026-11-17T15:00:00.000Z'); // 10:00 in Lima
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
const ME = '6aecc7a354a328c01722f256';
const ROSA = '6aecc7a354a328c01722f257';

let next = 0;
function prospect(overrides: Partial<ProspectView> = {}): ProspectView {
  next += 1;
  return { id: `dali:constroad:${next}`, chatId: `chat${next}`, phone: '51949123824', lastActivityAt: minutesAgo(5), attendedBy: 'dali', version: 0, createdAt: minutesAgo(60), ...overrides };
}

describe('shownStageOf', () => {
  it('shows the result a seller marked over the stage agentes sent', () => {
    expect(shownStageOf(prospect({ stage: 'negotiation', result: { outcome: 'lost', reason: 'price', at: minutesAgo(1) } }))).toBe('lost');
  });

  it('starts at «missing information» while agentes has not said', () => {
    expect(shownStageOf(prospect())).toBe('missing_info');
  });
});

describe('levelOf', () => {
  it.each([
    [70, 'hot'],
    [69, 'warm'],
    [40, 'warm'],
    [39, 'cold'],
    [undefined, null],
  ])('%s → %s', (score, level) => {
    expect(levelOf(score)).toBe(level);
  });
});

describe('originOf', () => {
  it('names a click-to-WhatsApp ad «Meta» when agentes has not said which platform', () => {
    expect(originOf(prospect({ source: { kind: 'ctwa', adTitle: 'Asfalto' } }))).toEqual({ key: 'meta', label: 'Meta' });
    expect(originOf(prospect())).toEqual({ key: 'direct', label: 'Directo' });
  });

  it('José 20/11: names the platform once agentes sends it, keeping «meta» as the key', () => {
    expect(originOf(prospect({ source: { kind: 'ctwa', platform: 'instagram' } }))).toEqual({ key: 'meta', label: 'Instagram' });
    expect(originOf(prospect({ source: { kind: 'ctwa', platform: 'facebook' } }))).toEqual({ key: 'meta', label: 'Facebook' });
  });
});

describe('overdueOf', () => {
  it('flags a prospect ready to quote for more than 24 h', () => {
    expect(overdueOf(prospect({ stage: 'to_quote', readyAt: minutesAgo(27 * 60) }), now)).toEqual({ kind: 'to_quote_late', since: minutesAgo(27 * 60) });
    expect(overdueOf(prospect({ stage: 'to_quote', readyAt: minutesAgo(23 * 60) }), now)).toBeNull();
  });

  it('flags a quote with no answer for more than 3 days, not one the client answered', () => {
    const sentAt = minutesAgo(4 * 24 * 60);
    expect(overdueOf(prospect({ stage: 'quoted', quote: { code: 'COT-1', sentAt }, lastContactAt: minutesAgo(5 * 24 * 60) }), now)).toEqual({ kind: 'quote_unanswered', since: sentAt });
    expect(overdueOf(prospect({ stage: 'quoted', quote: { code: 'COT-1', sentAt }, lastContactAt: minutesAgo(60) }), now)).toBeNull();
  });

  it('flags a hot prospect that wrote 15 min ago and no person answered', () => {
    expect(overdueOf(prospect({ score: 86, lastContactAt: minutesAgo(20) }), now)).toEqual({ kind: 'hot_unanswered', since: minutesAgo(20) });
    expect(overdueOf(prospect({ score: 86, lastContactAt: minutesAgo(20), lastTeamReplyAt: minutesAgo(10) }), now)).toBeNull();
    expect(overdueOf(prospect({ score: 86, lastContactAt: minutesAgo(10) }), now)).toBeNull();
  });

  it('counts a quote sent after the last message as the team\'s answer: then it waits on the client, not on us', () => {
    const quoted = prospect({ score: 78, stage: 'quoted', lastContactAt: minutesAgo(5 * 24 * 60), quote: { code: 'COT-1', sentAt: minutesAgo(4 * 24 * 60) } });
    expect(overdueOf(quoted, now)).toEqual({ kind: 'quote_unanswered', since: minutesAgo(4 * 24 * 60) });
  });

  it('never flags a closed prospect', () => {
    expect(overdueOf(prospect({ stage: 'to_quote', readyAt: minutesAgo(50 * 60), result: { outcome: 'won', at: minutesAgo(1) } }), now)).toBeNull();
  });
});

describe('lacksNextAction', () => {
  it('asks for a next action on an open prospect with none and no follow-up drafted', () => {
    expect(lacksNextAction(prospect())).toBe(true);
    expect(lacksNextAction(prospect({ followUpDraft: { text: 'Hola', forAt: minutesAgo(-60) } }))).toBe(false);
    expect(lacksNextAction(prospect({ nextAction: { kind: 'call', at: minutesAgo(-60), assigneeId: ME } }))).toBe(false);
    expect(lacksNextAction(prospect({ result: { outcome: 'lost', reason: 'price', at: minutesAgo(1) } }))).toBe(false);
  });
});

describe('inboxSectionOf', () => {
  it('puts what a person must answer now first', () => {
    expect(inboxSectionOf(prospect({ score: 81 }), now)).toBe('now');
    expect(inboxSectionOf(prospect({ stage: 'to_quote' }), now)).toBe('now');
    expect(inboxSectionOf(prospect({ attendedBy: 'human', assignee: { id: ROSA, name: 'Rosa' }, lastContactAt: minutesAgo(3), lastTeamReplyAt: minutesAgo(30) }), now)).toBe('now');
  });

  it('keeps what someone already follows apart from what Dali is still talking', () => {
    expect(inboxSectionOf(prospect({ stage: 'quoted', score: 78, assignee: { id: ROSA, name: 'Rosa' } }), now)).toBe('following');
    expect(inboxSectionOf(prospect({ score: 22 }), now)).toBe('dali');
  });
});

describe('inboxOf', () => {
  it('orders each section unread first, then late, then the most recent (José 26/11: «todo muy desordenado»)', () => {
    // Arrange: four prospects of the same section (a seller attends them, nothing waits on the team)
    const seller = { id: ME, name: 'José' };
    const quiet = prospect({ chatId: 'quiet', assignee: seller, lastActivityAt: minutesAgo(1) });
    const late = prospect({ chatId: 'late', assignee: seller, lastActivityAt: minutesAgo(90), nextAction: { kind: 'call', at: minutesAgo(30), assigneeId: ME } });
    const unreadOld = prospect({ chatId: 'unread-old', assignee: seller, lastActivityAt: minutesAgo(300) });
    const unreadNew = prospect({ chatId: 'unread-new', assignee: seller, lastActivityAt: minutesAgo(20) });
    const unread = new Map([['unread-old', 1], ['unread-new', 4]]);
    // Act
    const inbox = inboxOf([quiet, late, unreadOld, unreadNew], { me: ME, view: 'all', unreadOf: (chatId) => unread.get(chatId) ?? 0 }, now);
    // Assert
    expect(inbox.sections.map((section) => section.key)).toEqual(['following']);
    expect(inbox.sections[0]!.items.map((item) => item.chatId)).toEqual(['unread-new', 'unread-old', 'late', 'quiet']);
  });

  it('without unread counts, the late ones still go first and then the most recent', () => {
    const seller = { id: ME, name: 'José' };
    const recent = prospect({ chatId: 'recent', assignee: seller, lastActivityAt: minutesAgo(2) });
    const future = prospect({ chatId: 'future', assignee: seller, lastActivityAt: minutesAgo(1), nextAction: { kind: 'call', at: new Date(now.getTime() + 3_600_000).toISOString(), assigneeId: ME } });
    const late = prospect({ chatId: 'late', assignee: seller, lastActivityAt: minutesAgo(500), nextAction: { kind: 'visit', at: minutesAgo(5), assigneeId: ME } });
    expect(inboxOf([recent, future, late], { me: ME, view: 'all' }, now).sections[0]!.items.map((item) => item.chatId)).toEqual(['late', 'future', 'recent']);
  });

  const services = { mezcla: { key: 'venta_mezcla', name: 'Venta de mezcla' }, base: { key: 'base', name: 'Base' } };
  const board = [
    prospect({ score: 81, service: services.mezcla }),
    prospect({ score: 78, stage: 'quoted', assignee: { id: ME, name: 'José' }, service: services.mezcla }),
    prospect({ score: 22, service: services.base }),
    prospect({ score: 90, result: { outcome: 'won', at: minutesAgo(30) }, assignee: { id: ME, name: 'José' } }),
  ];

  it('says which view holds the unread chats (José 25/11: a dot on Bandeja and nothing in «Míos»)', () => {
    // Arrange
    const withChats = board.map((one, index) => ({ ...one, chatId: `c${index}` }));
    const unread = new Map([['c0', 3], ['c1', 0], ['c3', 2]]);
    // Act
    const byView = inboxUnreadByView(withChats, (chatId) => unread.get(chatId) ?? 0, { me: ME });
    // Assert
    // c0 is open and nobody's; c3 is closed (won), so it counts nowhere.
    expect(byView).toEqual({ mine: 0, unassigned: 1, all: 1 });
  });

  it('counts open prospects for each view and leaves the closed ones out', () => {
    const inbox = inboxOf(board, { me: ME, view: 'all' }, now);
    expect(inbox.counts).toEqual({ mine: 1, unassigned: 2, all: 3 });
    expect(inbox.sections.map((section) => [section.label, section.items.length])).toEqual([
      ['Atender ahora', 1],
      ['En seguimiento', 1],
      ['Dali conversando', 1],
    ]);
  });

  it('filters by view and by service, and lists the services with their open prospects', () => {
    expect(inboxOf(board, { me: ME, view: 'mine' }, now).sections.flatMap((section) => section.items).map((item) => item.score)).toEqual([78]);
    expect(inboxOf(board, { me: ME, view: 'all', service: 'base' }, now).sections.flatMap((section) => section.items).map((item) => item.score)).toEqual([22]);
    expect(inboxOf(board, { me: ME, view: 'all' }, now).services).toEqual([
      { key: 'venta_mezcla', name: 'Venta de mezcla', count: 2 },
      { key: 'base', name: 'Base', count: 1 },
    ]);
  });

  it('folds the plain questions Dali answers alone into «Solo consultas», out of the team\'s way', () => {
    const asked = prospect({ score: 12, intent: 'information' });
    const taken = prospect({ score: 30, intent: 'information', assignee: { id: ME, name: 'José' } });
    const inbox = inboxOf([...board, asked, taken], { me: ME, view: 'all' }, now);
    expect(inbox.consults.map((item) => item.id)).toEqual([asked.id]);
    expect(inbox.sections.flatMap((section) => section.items).map((item) => item.id)).not.toContain(asked.id);
    expect(inbox.sections.flatMap((section) => section.items).map((item) => item.id)).toContain(taken.id);
    expect(inbox.counts.all).toBe(5);
  });

  it('José 20/11: a direct chat agentes marked `listing: \'chat\'` never counts as a prospect', () => {
    const chat = prospect({ score: 95, listing: 'chat' });
    const inbox = inboxOf([...board, chat], { me: ME, view: 'all' }, now);
    expect(inbox.counts.all).toBe(3);
    expect(inbox.sections.flatMap((section) => section.items).map((item) => item.id)).not.toContain(chat.id);
  });
});

describe('isSalesProspect', () => {
  it('is true without a listing (today\'s prospects) and false only for a direct chat', () => {
    expect(isSalesProspect({})).toBe(true);
    expect(isSalesProspect({ listing: 'prospect' })).toBe(true);
    expect(isSalesProspect({ listing: 'chat' })).toBe(false);
  });
});

describe('daliChatSections', () => {
  const prospect = (chatId: string, listing?: 'prospect' | 'chat') => ({ id: chatId, chatId, listing }) as Pick<ProspectView, 'id' | 'chatId' | 'listing'>;

  it('splits WhatsApp groups (fase 1) from direct 1:1s (the team\'s and non-lead prospects), leaving sales prospects out of both', () => {
    const chats = [{ id: 'c1' }, { id: 'c2' }, { id: 'c3', whatsapp: true as const }, { id: 'c4' }];
    const prospects = [prospect('c2', 'prospect'), prospect('c4', 'chat')];
    expect(daliChatSections(chats, prospects)).toEqual({ directs: [{ id: 'c1' }, { id: 'c4' }], whatsappGroups: [{ id: 'c3', whatsapp: true }] });
  });

  it('with no chats or no prospects, both sections are empty or plain, never a throw', () => {
    expect(daliChatSections([], [])).toEqual({ directs: [], whatsappGroups: [] });
    expect(daliChatSections([{ id: 'c1' }], [])).toEqual({ directs: [{ id: 'c1' }], whatsappGroups: [] });
  });
});

describe('unreadFirst (José 23/11: scroll para adivinar cuál no leyó)', () => {
  it('puts every chat with unread messages before the read ones', () => {
    const chats = [{ id: 'c1', unread: 0 }, { id: 'c2', unread: 3 }, { id: 'c3', unread: 0 }, { id: 'c4', unread: 1 }];
    expect(unreadFirst(chats).map((chat) => chat.id)).toEqual(['c2', 'c4', 'c1', 'c3']);
  });

  it('is stable: without dates the order of the list survives within each group', () => {
    expect(unreadFirst([{ id: 'c1', unread: 0 }, { id: 'c2', unread: 0 }])).toEqual([{ id: 'c1', unread: 0 }, { id: 'c2', unread: 0 }]);
  });

  it('orders each group by the latest message, since the server lists them as they were made; a chat marked unread is unread (José 22/12)', () => {
    const at = (day: number) => ({ lastMessage: { at: `2026-12-${String(day).padStart(2, '0')}T10:00:00Z` } });
    const chats = [{ id: 'made-first', unread: 0, ...at(1) }, { id: 'unread-old', unread: 2, ...at(5) }, { id: 'read-new', unread: 0, ...at(22) }, { id: 'marked', unread: 0, markedUnread: true, ...at(3) }, { id: 'unread-new', unread: 1, ...at(21) }];
    expect(unreadFirst(chats).map((chat) => chat.id)).toEqual(['unread-new', 'unread-old', 'marked', 'read-new', 'made-first']);
  });

  it('with nothing unread or an empty list, the order does not change', () => {
    expect(unreadFirst([])).toEqual([]);
  });
});

describe('daliTabUnread', () => {
  const prospect = (chatId: string, listing?: 'prospect' | 'chat') => ({ id: chatId, chatId, listing }) as Pick<ProspectView, 'id' | 'chatId' | 'listing'>;

  it('sums a sales prospect\'s unread into Bandeja, and a direct chat or WhatsApp group\'s into Chats (José 20/11, via agentes: ni la pestaña ni la bandeja marcaban nada)', () => {
    const chats = [
      { id: 'c1', unread: 3 }, // a direct chat (no prospect record)
      { id: 'c2', unread: 2 }, // a sales prospect
      { id: 'c3', unread: 5, whatsapp: true as const }, // a WhatsApp group
      { id: 'c4', unread: 1 }, // a prospect marked as a direct chat
    ];
    const prospects = [prospect('c2', 'prospect'), prospect('c4', 'chat')];
    expect(daliTabUnread(chats, prospects)).toEqual({ inbox: 2, chats: 3 + 5 + 1 });
  });

  it('with nothing unread, both tabs read zero', () => {
    expect(daliTabUnread([], [])).toEqual({ inbox: 0, chats: 0 });
    expect(daliTabUnread([{ id: 'c1', unread: 0 }], [])).toEqual({ inbox: 0, chats: 0 });
  });
});

describe('followUpsOf', () => {
  it('lists my actions due by the end of the day in Lima and the follow-ups Dali drafted for today', () => {
    const late = prospect({ nextAction: { kind: 'call', at: minutesAgo(90), assigneeId: ME } });
    const later = prospect({ nextAction: { kind: 'whatsapp', at: minutesAgo(-120), assigneeId: ME } });
    const tomorrow = prospect({ nextAction: { kind: 'visit', at: '2026-11-18T15:00:00.000Z', assigneeId: ME } });
    const rosas = prospect({ nextAction: { kind: 'call', at: minutesAgo(-30), assigneeId: ROSA } });
    const drafted = prospect({ followUpDraft: { text: 'Hola Carmen', forAt: minutesAgo(-60) } });
    const followUps = followUpsOf([late, later, tomorrow, rosas, drafted], ME, now);
    expect(followUps.items.map((item) => item.prospect.id)).toEqual([late.id, drafted.id, later.id]);
    expect(followUps.overdue).toBe(1);
  });

  it('a direct chat never shows up as a follow-up', () => {
    const chat = prospect({ listing: 'chat', nextAction: { kind: 'call', at: minutesAgo(90), assigneeId: ME } });
    expect(followUpsOf([chat], ME, now).items).toEqual([]);
  });
});

describe('funnelOf', () => {
  it('splits the open prospects and the ones closed since the period start by stage, with the four figures', () => {
    const since = minutesAgo(7 * 24 * 60);
    const board = [
      prospect({ stage: 'missing_info', name: 'Patricia' }),
      prospect({ stage: 'to_quote', readyAt: minutesAgo(27 * 60), name: 'Víctor' }),
      prospect({ stage: 'quoted', quote: { code: 'COT-1', sentAt: minutesAgo(4 * 24 * 60) }, nextAction: { kind: 'call', at: minutesAgo(-60), assigneeId: ME }, name: 'Luis' }),
      prospect({ result: { outcome: 'won', at: minutesAgo(60) }, name: 'Gabriela' }),
      prospect({ result: { outcome: 'lost', reason: 'price', at: minutesAgo(30 * 24 * 60) }, name: 'Viejo' }),
    ];
    const funnel = funnelOf(board, { since }, now);
    expect(funnel.columns.map((column) => [column.stage, column.items.map((item) => item.name)])).toEqual([
      ['missing_info', ['Patricia']],
      ['to_quote', ['Víctor']],
      ['visit', []],
      ['quoted', ['Luis']],
      ['negotiation', []],
      ['won', ['Gabriela']],
      ['lost', []],
    ]);
    expect(funnel.figures).toEqual({
      missingInfo: 1,
      toQuote: { count: 1, late: [{ name: 'Víctor', since: minutesAgo(27 * 60) }] },
      quoteUnanswered: { count: 1, late: [{ name: 'Luis', since: minutesAgo(4 * 24 * 60) }] },
      withoutNextAction: ['Patricia', 'Víctor'],
    });
  });

  it('a direct chat never joins a column or a figure', () => {
    const since = minutesAgo(7 * 24 * 60);
    const chat = prospect({ stage: 'missing_info', listing: 'chat', name: 'Chateando' });
    const funnel = funnelOf([chat], { since }, now);
    expect(funnel.columns.flatMap((column) => column.items)).toEqual([]);
    expect(funnel.figures.missingInfo).toBe(0);
    expect(funnel.open).toBe(0);
  });
});

describe('missingLabelsOf', () => {
  it('names what is missing with the label agentes sent, or the key made readable', () => {
    expect(missingLabelsOf(prospect({ missing: ['fecha', 'lugar_de_obra'], fields: [{ key: 'fecha', label: 'Fecha', value: '' }] }))).toEqual(['Fecha', 'lugar de obra']);
  });
});

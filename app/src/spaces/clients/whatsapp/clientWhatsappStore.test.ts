import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WHATSAPP_SEND_FAILED, WHATSAPP_UNDO_MS, type WhatsappChoice, type WhatsappMark } from '@lilachat/shared';

/** José 23/12 (approved prototype): the banner that offers the channel's photos to the client's group, the pill, the marks and the tab. */
const api = vi.hoisted(() => ({ jsonCall: vi.fn() }));
vi.mock('../../../api/jsonCall', () => api);
vi.mock('../../../api/client', () => ({ BASE_URL: 'https://obrix.test' }));
const store = await import('./clientWhatsappStore');

const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
const GROUP = { id: '120363000000000001@g.us', name: 'Recapeo · Constroad' };
const OWN = { id: '120363000000000002@g.us', name: 'Aucallama · cliente' };
const choices: WhatsappChoice[] = [{ key: OWN.id, group: OWN, serviceId: 'srv-320', label: 'Aucallama' }, { key: GROUP.id, group: GROUP, label: 'Grupo del cliente' }];
const bodyOf = (call: number) => JSON.parse(String((api.jsonCall.mock.calls[call] as [string, string, RequestInit])[2].body));
const photo = (seq: number, extra: Record<string, unknown> = {}) => ({ seq, kind: 'image', media: { mediaId: `m${seq}`, mime: 'image/jpeg', thumbUrl: `t${seq}` }, ...extra });
const video = (seq: number) => ({ seq, kind: 'video', media: { mediaId: `m${seq}`, mime: 'video/mp4' } });

beforeEach(() => api.jsonCall.mockReset());

describe('which group a send goes to', () => {
  it('the chosen one, else the server default, else the first', () => {
    expect(store.choiceOf({ choices, default_key: GROUP.id }, null)?.key).toBe(GROUP.id);
    expect(store.choiceOf({ choices, default_key: GROUP.id }, OWN.id)?.key).toBe(OWN.id);
    expect(store.choiceOf({ choices, default_key: 'gone@g.us' }, null)?.key).toBe(OWN.id);
    expect(store.choiceOf({ choices: [], default_key: null }, null)).toBeUndefined();
  });
  it('«send» carries the group, a service its service and the message trimmed; «later» only the photos', () => {
    expect(store.forwardBody([2, 1], 'send', choices[1]!, '')).toEqual({ seqs: [1, 2], answer: 'send', groupKey: GROUP.id });
    expect(store.forwardBody([1], 'send', choices[0]!, '  Avance del día  ')).toEqual({ seqs: [1], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320', message: 'Avance del día' });
    expect(store.forwardBody([3, 1], 'later', choices[0]!, 'no va')).toEqual({ seqs: [1, 3], answer: 'later' });
  });
});

describe('the banner: what it asks about and what it posts', () => {
  it('asks about what was opened by hand, else the server offer', () => {
    const offer = { seqs: [5, 6], photos: 2, videos: 0 };
    expect(store.askSetOf(null, offer)).toEqual([5, 6]);
    expect(store.askSetOf([2], offer)).toEqual([2]);
    expect(store.askSetOf(null, null)).toEqual([]);
  });
  it('«Ahora no» leaves the whole set waiting', () => {
    expect(store.laterRequest([7, 5, 6])).toEqual({ seqs: [5, 6, 7], answer: 'later' });
  });
  it('«Enviar N» sends the picked ones with the message, and leaves the unpicked ones waiting', () => {
    expect(store.bannerSendRequests([5, 6, 7, 8], new Set([5, 7, 8]), choices[1]!, 'Hoy en el tramo 2')).toEqual([
      { seqs: [5, 7, 8], answer: 'send', groupKey: GROUP.id, message: 'Hoy en el tramo 2' },
      { seqs: [6], answer: 'later' },
    ]);
    expect(store.bannerSendRequests([5, 6], new Set([5, 6]), choices[0]!, '')).toEqual([{ seqs: [5, 6], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320' }]);
    expect(store.bannerSendRequests([5, 6], new Set(), choices[0]!, '')).toEqual([]);
  });
  it('counts the picked photos and videos for its question, and draws the ones the chat has loaded', () => {
    const messages = [photo(5), video(6), photo(7), { seq: 8, kind: 'text' }];
    expect(store.pickedCounts([5, 6, 7], messages)).toEqual({ photos: 2, videos: 1 });
    expect(store.pickedCounts([5, 99], messages)).toEqual({ photos: 2, videos: 0 });
    expect(store.askItems([7, 5, 99, 8], messages).map((one) => one.seq)).toEqual([5, 7]);
  });
  it('says «Enviar N», and «Reintentar» after a failure', () => {
    expect(store.sendLabel(4, null)).toBe('Enviar 4');
    expect(store.sendLabel(4, 'El cliente no tiene grupo.')).toBe('Reintentar');
  });
});

describe('the 5 s to undo', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('nothing leaves before the window ends; then it does, once', () => {
    const commit = vi.fn();
    const window = store.startUndoWindow(commit);
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS - 1);
    expect(commit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(window.cancel()).toBe(false);
  });
  it('«Deshacer» (or leaving the chat) inside the window sends nothing', () => {
    const commit = vi.fn();
    const window = store.startUndoWindow(commit);
    vi.advanceTimersByTime(3000);
    expect(window.cancel()).toBe(true);
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS);
    expect(commit).not.toHaveBeenCalled();
    expect(window.cancel()).toBe(false);
  });
});

describe('the pill and the bubble chips', () => {
  const marks = (list: WhatsappMark[]) => new Map(list.map((one) => [one.seq, one]));
  it('the pill shows what waits, unless the banner is open or it was hidden for those photos', () => {
    const pending = { seqs: [3, 4], photos: 2, videos: 0 };
    expect(store.pillShows(pending, false, null)).toBe(true);
    expect(store.pillShows(pending, true, null)).toBe(false);
    expect(store.pillShows(pending, false, '3,4')).toBe(false);
    expect(store.pillShows({ ...pending, seqs: [3, 4, 5] }, false, '3,4')).toBe(true);
    expect(store.pillShows(null, false, null)).toBe(false);
  });
  it('a photo: «En el grupo · X» once sent, «Sin enviar al grupo» while it waits, nothing otherwise', () => {
    expect(store.markChips([1], marks([{ seq: 1, status: 'sent', group: 'Aucallama · obra' }]), GROUP.name)).toEqual([{ kind: 'sent', text: 'En el grupo · Aucallama · obra' }]);
    expect(store.markChips([1], marks([{ seq: 1, status: 'sent' }]), GROUP.name)).toEqual([{ kind: 'sent', text: `En el grupo · ${GROUP.name}` }]);
    expect(store.markChips([1], marks([{ seq: 1, status: 'later' }]), GROUP.name)).toEqual([{ kind: 'later', text: 'Sin enviar al grupo' }]);
    expect(store.markChips([1], marks([{ seq: 1, status: 'skipped' }]), GROUP.name)).toEqual([]);
    expect(store.markChips([1], marks([]), GROUP.name)).toEqual([]);
  });
  it('an album: one chip with the count of each', () => {
    const album = marks([{ seq: 1, status: 'sent', group: 'COPSAC' }, { seq: 2, status: 'sent', group: 'COPSAC' }, { seq: 3, status: 'sent', group: 'COPSAC' }, { seq: 4, status: 'later' }]);
    expect(store.markChips([1, 2, 3, 4], album, GROUP.name)).toEqual([
      { kind: 'sent', text: '3 en el grupo · COPSAC' },
      { kind: 'later', text: '1 sin enviar al grupo' },
    ]);
  });
});

describe('«Enviar al grupo de WhatsApp» on a message', () => {
  it('is offered only when everything chosen is a person’s photo or video', () => {
    expect(store.whatsappActionOffered([photo(1), video(2)])).toBe(true);
    expect(store.whatsappActionOffered([photo(1), { seq: 2, kind: 'text' }])).toBe(false);
    expect(store.whatsappActionOffered([photo(1, { media: { mediaId: 'g', mime: 'image/gif', animated: true } })])).toBe(false);
    expect(store.whatsappActionOffered([photo(1, { deletedAt: '2026-12-23T10:00:00Z' })])).toBe(false);
    expect(store.whatsappActionOffered([photo(1, { bot: true })])).toBe(false);
    expect(store.whatsappActionOffered([{ seq: 1, kind: 'file', media: { mediaId: 'f', mime: 'application/pdf' } }])).toBe(false);
    expect(store.whatsappActionOffered([])).toBe(false);
  });
  it('opens the banner only with what has not gone (nor is going)', () => {
    const marks: WhatsappMark[] = [{ seq: 1, status: 'sent' }, { seq: 2, status: 'sending' }, { seq: 3, status: 'later' }, { seq: 4, status: 'failed' }];
    expect(store.unsentSeqs([1, 2, 3, 4, 5], marks)).toEqual([3, 4, 5]);
    expect(store.unsentSeqs([1, 2], marks)).toEqual([]);
  });
});

describe('what the tab says', () => {
  it('counts the photos and videos that went', () => {
    expect(store.filesLine({ files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'video' }] })).toBe('1 foto · 1 video');
    expect(store.filesLine({ files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'image' }] })).toBe('2 fotos');
    expect(store.filesLine({ files: [{ seq: 1, kind: 'video' }, { seq: 2, kind: 'video' }, { seq: 3, kind: 'video' }] })).toBe('3 videos');
  });
  it('says who and when', () => {
    expect(store.entryMeta({ by: 'José', at: '2026-12-23T15:00:00.000Z' })).toMatch(/^José · 23 dic.*10:00/);
  });
  it('the newest photo or video reads the view again; text does not', () => {
    expect(store.lastMediaSeqOf([{ seq: 3, kind: 'image' }, { seq: 7, kind: 'video' }, { seq: 9, kind: 'text' }])).toBe(7);
    expect(store.lastMediaSeqOf([])).toBe(0);
  });
});

describe('the calls to the server', () => {
  it('reads the channel view with the session; a refusal (403, not an admin) is no view', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { choices, default_key: GROUP.id, can_write: true, offer: null, pending: { seqs: [3], photos: 1, videos: 0 }, marks: [{ seq: 3, status: 'later' }], log: [] } });
    const view = await store.loadClientWhatsapp(target);
    expect(view?.pending?.seqs).toEqual([3]);
    expect(view?.marks).toEqual([{ seq: 3, status: 'later' }]);
    expect(api.jsonCall).toHaveBeenCalledWith('https://obrix.test/api/workspaces/s1/clients/cli-cvs/whatsapp', 'jwt');
    api.jsonCall.mockResolvedValue({ ok: true, data: { choices, default_key: GROUP.id, can_write: true, offer: null, log: [] } });
    expect(await store.loadClientWhatsapp(target)).toMatchObject({ pending: null, marks: [] });
    api.jsonCall.mockResolvedValue({ ok: false, status: 403, message: 'Solo un admin.' });
    expect(await store.loadClientWhatsapp(target)).toBeNull();
  });
  it('answers the banner in order and stops at the first refusal', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { ok: true } });
    const bodies = store.bannerSendRequests([1, 2], new Set([1]), choices[1]!, 'Hola');
    expect(await store.answerAll(target, bodies)).toBeNull();
    expect(api.jsonCall.mock.calls[0]?.[0]).toBe('https://obrix.test/api/workspaces/s1/clients/cli-cvs/whatsapp/forward');
    expect(bodyOf(0)).toEqual({ seqs: [1], answer: 'send', groupKey: GROUP.id, message: 'Hola' });
    expect(bodyOf(1)).toEqual({ seqs: [2], answer: 'later' });
    api.jsonCall.mockReset();
    api.jsonCall.mockResolvedValue({ ok: false, status: 403, message: 'Solo un admin.' });
    expect(await store.answerAll(target, bodies)).toBe('Solo un admin.');
    expect(api.jsonCall).toHaveBeenCalledTimes(1);
    api.jsonCall.mockResolvedValue({ ok: false, status: 500 });
    expect(await store.answerWhatsappOffer(target, store.laterRequest([1]))).toBe(WHATSAPP_SEND_FAILED);
  });
  it('writes to the group: a refusal says the server message', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { entry: {} } });
    expect(await store.writeToWhatsapp(target, { text: 'Llegamos 7 a. m.', ...store.groupOf(choices[0]!) })).toBeNull();
    expect(api.jsonCall.mock.calls[0]?.[0]).toBe('https://obrix.test/api/workspaces/s1/clients/cli-cvs/whatsapp/messages');
    expect(bodyOf(0)).toEqual({ text: 'Llegamos 7 a. m.', groupKey: OWN.id, serviceId: 'srv-320' });
    api.jsonCall.mockResolvedValue({ ok: false, status: 502, message: 'Portal no pudo enviarlo.' });
    expect(await store.writeToWhatsapp(target, { text: 'Hola', groupKey: GROUP.id })).toBe('Portal no pudo enviarlo.');
  });
});

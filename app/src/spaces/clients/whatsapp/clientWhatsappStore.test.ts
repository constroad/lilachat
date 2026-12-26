import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WHATSAPP_SEND_FAILED, WHATSAPP_UNDO_MS, type WhatsappChoice, type WhatsappMark } from '@lilachat/shared';

/** José 23/12: no banner nor pill — an admin's long-press opens the send sheet by hand; the marks and the tab stay. */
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
const pdf = (seq: number) => ({ seq, kind: 'file', media: { mediaId: `m${seq}`, mime: 'application/pdf', fileName: 'Valorización 3.pdf' } });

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

describe('a bot photo or video, one at a time (José 25/12)', () => {
  const PHOTO = { url: 'https://lila.constroad.com/files/c/drive/foto-1.jpg', thumbUrl: 'https://lila.constroad.com/files/c/drive/foto-1-t.jpg', mime: 'image/jpeg', name: 'foto-1.jpg' };
  const VIDEO = { url: 'https://lila.constroad.com/files/c/drive/video-2.mp4', mime: 'video/mp4' };

  it('names the message and the place of the file, with the group and the edited message', () => {
    // Act
    const body = store.botFileSendRequest({ seq: 9, place: 1, file: VIDEO }, choices[0]!, '  Fisura\nUbicación: Eje 3  ');
    // Assert
    expect(body).toEqual({ seqs: [9], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320', message: 'Fisura\nUbicación: Eje 3', file: 1 });
  });

  it('an empty message goes without one', () => {
    // Act
    const body = store.botFileSendRequest({ seq: 9, place: 0, file: PHOTO }, choices[1]!, '   ');
    // Assert
    expect(body).toEqual({ seqs: [9], answer: 'send', groupKey: GROUP.id, file: 0 });
  });

  it('its thumbnail is the file itself, a photo or a video', () => {
    // Assert
    expect(store.botFileThumb({ seq: 9, place: 0, file: PHOTO })).toEqual({ seq: 9, kind: 'image', media: { url: PHOTO.url, thumbUrl: PHOTO.thumbUrl, mime: 'image/jpeg' } });
    expect(store.botFileThumb({ seq: 9, place: 1, file: VIDEO })).toEqual({ seq: 9, kind: 'video', media: { url: VIDEO.url, mime: 'video/mp4' } });
  });

  it('the tab draws a bot photo that went from its own picture, a person photo from the chat', () => {
    // Arrange
    const bySeq = new Map([[1, photo(1)]]);
    // Act
    const bot = store.logThumbOf({ seq: 9, kind: 'image', file: 0, thumbUrl: PHOTO.thumbUrl }, bySeq);
    const person = store.logThumbOf({ seq: 1, kind: 'image' }, bySeq);
    const unknown = store.logThumbOf({ seq: 5, kind: 'video' }, bySeq);
    // Assert
    expect(bot).toEqual({ seq: 9, kind: 'image', media: { thumbUrl: PHOTO.thumbUrl } });
    expect(person).toEqual(photo(1));
    expect(unknown).toEqual({ seq: 5, kind: 'video' });
  });
});

const view = (extra: Partial<import('./clientWhatsappStore').ClientWhatsappView> = {}) => ({ choices, default_key: GROUP.id, can_write: true, offer: null, pending: null, marks: [], log: [], ...extra });

describe('the send sheet: only by hand', () => {
  it('opens nothing on its own, even when the server offers photos or some wait', () => {
    const offered = view({ offer: { seqs: [5, 6], photos: 2, videos: 0, files: 0 }, pending: { seqs: [3], photos: 1, videos: 0, files: 0 } });
    expect(store.whatsappSheetSeqs(offered, null)).toBeNull();
    expect(store.whatsappSheetSeqs(offered, [])).toBeNull();
  });
  it('opens with what the admin chose, and not without a group to send to or a view (not an admin)', () => {
    expect(store.whatsappSheetSeqs(view({ offer: { seqs: [5, 6], photos: 2, videos: 0, files: 0 } }), [2])).toEqual([2]);
    expect(store.whatsappSheetSeqs(view({ choices: [] }), [2])).toBeNull();
    expect(store.whatsappSheetSeqs(null, [2])).toBeNull();
  });
  it('the message action opens it with the whole album chosen, less what went or is going', () => {
    const row = (seq: number, album?: string) => ({ seq, kind: 'image', senderId: 'u1', media: { album } });
    const messages = [row(1), row(2, 'qa-album'), row(3, 'qa-album'), row(4, 'qa-album')];
    expect(store.sheetSeqsFor([3], messages, [])).toEqual([2, 3, 4]);
    expect(store.sheetSeqsFor([3], messages, [{ seq: 2, status: 'sent' }, { seq: 4, status: 'sending' }])).toEqual([3]);
    expect(store.sheetSeqsFor([1], messages, [{ seq: 1, status: 'sent' }])).toEqual([]);
  });
  it('«Enviar N» sends only the picked ones with the message; the ones left out are not touched', () => {
    expect(store.sheetSendRequest([5, 6, 7, 8], new Set([5, 7, 8]), choices[1]!, 'Hoy en el tramo 2')).toEqual({ seqs: [5, 7, 8], answer: 'send', groupKey: GROUP.id, message: 'Hoy en el tramo 2' });
    expect(store.sheetSendRequest([5, 6], new Set([5, 6]), choices[0]!, '')).toEqual({ seqs: [5, 6], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320' });
    expect(store.sheetSendRequest([5, 6], new Set(), choices[0]!, '')).toBeNull();
  });
  it('counts the picked photos and videos for its question, and draws the ones the chat has loaded', () => {
    const messages = [photo(5), video(6), photo(7), { seq: 8, kind: 'text' }];
    expect(store.pickedCounts([5, 6, 7], messages)).toEqual({ photos: 2, videos: 1, files: 0 });
    expect(store.pickedCounts([5, 9], [...messages, pdf(9)])).toEqual({ photos: 1, videos: 0, files: 1 });
    expect(store.pickedCounts([5, 99], messages)).toEqual({ photos: 2, videos: 0, files: 0 });
    expect(store.askItems([7, 5, 99, 8], messages).map((one) => one.seq)).toEqual([5, 7]);
  });
  it('a tile says what it is, a document with its name', () => {
    expect(store.tileLabel(photo(1))).toBe('Foto');
    expect(store.tileLabel(video(1))).toBe('Video');
    expect(store.tileLabel(pdf(1))).toBe('Archivo: Valorización 3.pdf');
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
  it('«Deshacer» inside the window sends nothing', () => {
    const commit = vi.fn();
    const window = store.startUndoWindow(commit);
    vi.advanceTimersByTime(3000);
    expect(window.cancel()).toBe(true);
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS);
    expect(commit).not.toHaveBeenCalled();
    expect(window.cancel()).toBe(false);
  });
  it('closing the sheet inside the window sends at once, and only once (José 25/12: closing it lost the send)', () => {
    const commit = vi.fn();
    const window = store.startUndoWindow(commit);
    vi.advanceTimersByTime(2000);
    expect(window.flush()).toBe(true);
    expect(commit).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(window.flush()).toBe(false);
    expect(window.cancel()).toBe(false);
  });
  it('after «Deshacer» closing sends nothing', () => {
    const commit = vi.fn();
    const window = store.startUndoWindow(commit);
    window.cancel();
    expect(window.flush()).toBe(false);
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS);
    expect(commit).not.toHaveBeenCalled();
  });
  const body = { seqs: [5], answer: 'send' as const, groupKey: GROUP.id };
  it('closing the sheet during the 5 s posts right away', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { ok: true } });
    const onResult = vi.fn();
    const sending = store.sendAfterUndo(target, body, { onPosting: vi.fn(), onResult });
    vi.advanceTimersByTime(1000);
    sending.flush();
    expect(api.jsonCall).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(null));
  });
  it('a refusal is reported with its status and code only (LilaStore, origin «whatsapp»)', async () => {
    api.jsonCall.mockResolvedValue({ ok: false, status: 400, error: 'not_forwardable', message: 'Eso no se puede enviar.' });
    const onReport = vi.fn();
    const onResult = vi.fn();
    store.sendAfterUndo(target, { ...body, file: 0, message: 'Material suelto' }, { onPosting: vi.fn(), onResult, onReport });
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS);
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith('Eso no se puede enviar.'));
    expect(onReport).toHaveBeenCalledWith('forward refused: 400 not_forwardable file=0');
  });
  it('«Enviar» → 5 s → the POST, once, and the result says it went', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { ok: true } });
    const onPosting = vi.fn();
    const onResult = vi.fn();
    store.sendAfterUndo(target, body, { onPosting, onResult });
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS - 1);
    expect(api.jsonCall).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onPosting).toHaveBeenCalledTimes(1);
    expect(api.jsonCall).toHaveBeenCalledTimes(1);
    expect(api.jsonCall.mock.calls[0]?.[0]).toBe('https://obrix.test/api/workspaces/s1/clients/cli-cvs/whatsapp/forward');
    expect(bodyOf(0)).toEqual(body);
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(null));
  });
  it('«Deshacer» inside the 5 s posts nothing', () => {
    const onResult = vi.fn();
    const sending = store.sendAfterUndo(target, body, { onPosting: vi.fn(), onResult });
    vi.advanceTimersByTime(4000);
    expect(sending.cancel()).toBe(true);
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS);
    expect(api.jsonCall).not.toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
  });
  it('a refusal reaches the sheet, to retry', async () => {
    api.jsonCall.mockResolvedValue({ ok: false, status: 403, message: 'Solo un admin.' });
    const onResult = vi.fn();
    store.sendAfterUndo(target, body, { onPosting: vi.fn(), onResult });
    vi.advanceTimersByTime(WHATSAPP_UNDO_MS);
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith('Solo un admin.'));
  });
});

describe('the bubble chips', () => {
  const marks = (list: WhatsappMark[]) => new Map(list.map((one) => [one.seq, one]));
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
  it('is offered only when everything chosen is a person’s photo, video or document', () => {
    expect(store.whatsappActionOffered([photo(1), video(2), pdf(3)])).toBe(true);
    expect(store.whatsappActionOffered([photo(1), { seq: 2, kind: 'text' }])).toBe(false);
    expect(store.whatsappActionOffered([photo(1, { media: { mediaId: 'g', mime: 'image/gif', animated: true } })])).toBe(false);
    expect(store.whatsappActionOffered([photo(1, { deletedAt: '2026-12-23T10:00:00Z' })])).toBe(false);
    expect(store.whatsappActionOffered([photo(1, { bot: true })])).toBe(false);
    expect(store.whatsappActionOffered([{ seq: 1, kind: 'file', media: { mediaId: 'f', mime: 'text/html', fileName: 'a.html' } }])).toBe(false);
    expect(store.whatsappActionOffered([])).toBe(false);
  });
  it('what has not gone (nor is going)', () => {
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
    expect(store.filesLine({ files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'file' }] })).toBe('1 foto · 1 archivo');
  });
  it('says who and when', () => {
    expect(store.entryMeta({ by: 'José', at: '2026-12-23T15:00:00.000Z' })).toMatch(/^José · 23 dic.*10:00/);
  });
  it('the newest photo, video or document reads the view again; text does not', () => {
    expect(store.lastMediaSeqOf([{ seq: 3, kind: 'image' }, { seq: 7, kind: 'video' }, { seq: 8, kind: 'file' }, { seq: 9, kind: 'text' }])).toBe(8);
    expect(store.lastMediaSeqOf([])).toBe(0);
  });
});

describe('the calls to the server', () => {
  it('reads the channel view with the session; a refusal (403, not an admin) is no view', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { choices, default_key: GROUP.id, can_write: true, offer: null, pending: { seqs: [3], photos: 1, videos: 0, files: 0 }, marks: [{ seq: 3, status: 'later' }], log: [] } });
    const view = await store.loadClientWhatsapp(target);
    expect(view?.pending?.seqs).toEqual([3]);
    expect(view?.marks).toEqual([{ seq: 3, status: 'later' }]);
    expect(api.jsonCall).toHaveBeenCalledWith('https://obrix.test/api/workspaces/s1/clients/cli-cvs/whatsapp', 'jwt');
    api.jsonCall.mockResolvedValue({ ok: true, data: { choices, default_key: GROUP.id, can_write: true, offer: null, log: [] } });
    expect(await store.loadClientWhatsapp(target)).toMatchObject({ pending: null, marks: [] });
    api.jsonCall.mockResolvedValue({ ok: false, status: 403, message: 'Solo un admin.' });
    expect(await store.loadClientWhatsapp(target)).toBeNull();
  });
  it('forwards to the group: a refusal says the server message, else the generic one', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { ok: true } });
    expect(await store.forwardToWhatsapp(target, store.forwardBody([1], 'send', choices[1]!, 'Hola'))).toBeNull();
    expect(bodyOf(0)).toEqual({ seqs: [1], answer: 'send', groupKey: GROUP.id, message: 'Hola' });
    api.jsonCall.mockResolvedValue({ ok: false, status: 403, message: 'Solo un admin.' });
    expect(await store.forwardToWhatsapp(target, store.forwardBody([1], 'send', choices[1]!))).toBe('Solo un admin.');
    api.jsonCall.mockResolvedValue({ ok: false, status: 500 });
    expect(await store.forwardToWhatsapp(target, store.forwardBody([1], 'send', choices[1]!))).toBe(WHATSAPP_SEND_FAILED);
  });
  it('the line a refusal leaves: status and code, or that there was no connection; never the message nor the group', () => {
    expect(store.whatsappRefusalLine({ ok: false, status: 409, error: 'already_sent', message: 'Ya está en el grupo.' }, { seqs: [1], answer: 'send', groupKey: GROUP.id })).toBe('forward refused: 409 already_sent');
    expect(store.whatsappRefusalLine({ ok: false, status: 502 }, { seqs: [1], answer: 'send', groupKey: GROUP.id, file: 2 })).toBe('forward refused: 502 unknown file=2');
    expect(store.whatsappRefusalLine({ ok: false, message: 'Sin conexión.' }, { seqs: [1], answer: 'send', groupKey: GROUP.id })).toBe('forward failed: no_connection');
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

describe('«Enviar de nuevo» in the tab (José 25/12: a bot video of seq 431 stayed failed after the retry)', () => {
  const botFailed = { id: 'e431', kind: 'files' as const, text: 'Material suelto', files: [{ seq: 431, kind: 'video', file: 0, thumbUrl: 'https://lila.constroad.com/files/c/drive/v-t.jpg' }], group: OWN.name, groupKey: OWN.id, by: 'José', status: 'failed' as const, message: 'Portal no respondió.', at: '2026-12-25T21:28:00.000Z' };
  const personFailed = { id: 'e4', kind: 'files' as const, files: [{ seq: 3, kind: 'image' }, { seq: 4, kind: 'image' }], group: GROUP.name, by: 'José', status: 'failed' as const, at: '2026-12-23T17:17:00.000Z' };

  it('a bot photo posts the bot-file request again: that place, its message, the same group and service', async () => {
    // Arrange
    api.jsonCall.mockResolvedValue({ ok: true, data: { ok: true } });
    const openSheet = vi.fn();
    const retry = store.retryOfEntry(botFailed, view({ log: [botFailed] }));
    // Act
    const failed = await store.runWhatsappRetry(target, retry!, openSheet);
    // Assert
    expect(failed).toBeNull();
    expect(openSheet).not.toHaveBeenCalled();
    expect(api.jsonCall.mock.calls[0]?.[0]).toBe('https://obrix.test/api/workspaces/s1/clients/cli-cvs/whatsapp/forward');
    expect(bodyOf(0)).toEqual({ seqs: [431], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320', message: 'Material suelto', file: 0 });
  });

  it('a refused bot retry says why and leaves its line for the report', async () => {
    // Arrange
    api.jsonCall.mockResolvedValue({ ok: false, status: 409, error: 'already_sent', message: 'Ya está en el grupo.' });
    const report = vi.fn();
    // Act
    const failed = await store.runWhatsappRetry(target, store.retryOfEntry(botFailed, view({ log: [botFailed] }))!, vi.fn(), report);
    // Assert
    expect(failed).toBe('Ya está en el grupo.');
    expect(report).toHaveBeenCalledWith('forward refused: 409 already_sent file=0');
  });

  it('a person\'s photos open the sheet with what did not go, without a call', async () => {
    // Arrange
    const openSheet = vi.fn();
    const retry = store.retryOfEntry(personFailed, view({ log: [personFailed], marks: [{ seq: 4, status: 'sent' }] }));
    // Act
    const failed = await store.runWhatsappRetry(target, retry!, openSheet);
    // Assert
    expect(failed).toBeNull();
    expect(openSheet).toHaveBeenCalledWith([3]);
    expect(api.jsonCall).not.toHaveBeenCalled();
  });

  it('a person\'s retry opens the sheet with the failed line\'s message (José 26/12: only the video went)', async () => {
    // Arrange
    const openSheet = vi.fn();
    const captioned = { ...personFailed, text: ' Hoy enviaremos una unidad más 🚨 ' };
    const retry = store.retryOfEntry(captioned, view({ log: [captioned] }));
    // Act
    await store.runWhatsappRetry(target, retry!, openSheet);
    // Assert
    expect(openSheet).toHaveBeenCalledWith([3, 4], 'Hoy enviaremos una unidad más 🚨');
    expect(api.jsonCall).not.toHaveBeenCalled();
  });

  it('no «Enviar de nuevo» once the place went since', () => {
    // Arrange
    const again = { ...botFailed, id: 'e432', status: 'sent' as const, at: '2026-12-25T21:40:00.000Z' };
    // Act + Assert
    expect(store.retryOfEntry(botFailed, view({ log: [botFailed, again] }))).toBeNull();
  });
});

describe('sheetCaptionFor: the message the send sheet opens with (José 26/12: «Enviar por WhatsApp» left out «Primer volquete»)', () => {
  const messages = [{ seq: 7, body: 'Primer volquete' }, { seq: 8, body: 'Unidad 1. Temperatura' }, { seq: 9 }];

  it('from the chat: the chosen photos\' own texts', () => {
    // Act + Assert
    expect(store.sheetCaptionFor([7], undefined, messages)).toBe('Primer volquete');
    expect(store.sheetCaptionFor([8, 7, 9], undefined, messages)).toBe('Primer volquete\nUnidad 1. Temperatura');
  });

  it('a retry\'s message wins over the photos\' texts', () => {
    // Act + Assert
    expect(store.sheetCaptionFor([7], 'Lo que decía la línea', messages)).toBe('Lo que decía la línea');
  });

  it('nothing when no chosen photo has text', () => {
    // Act + Assert
    expect(store.sheetCaptionFor([9], undefined, messages)).toBeUndefined();
  });
});

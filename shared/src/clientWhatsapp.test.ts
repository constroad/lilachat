import { describe, expect, it } from 'vitest';
import {
  isWhatsappForwardable,
  whatsappCounts,
  whatsappCountsLine,
  whatsappFileTag,
  WHATSAPP_OFFER_WINDOW_MS,
  whatsappChoices,
  whatsappDefaultChoice,
  whatsappForwardOf,
  whatsappGroupOf,
  whatsappGroupFiles,
  isWhatsappConvertible,
  whatsappOffer,
  whatsappOfferQuestion,
  whatsappPending,
  whatsappPendingLine,
  whatsappSendRequestOf,
  whatsappTextOf,
  whatsappRetrySeqs,
  withThreadMessages,
  withWhatsappThumbs,
  whatsappGroupPeople,
  whatsappHeaderLine,
  whatsappPeopleLine,
  whatsappTimeline,
  whatsappBatchText,
  whatsappCaptionOf,
  WHATSAPP_CAPTION_MAX,
  whatsappCaptionOfSeqs,
  whatsappOutgoing,
  whatsappUploadFields,
  whatsappUploadOf,
  whatsappUploadOfChoice,
  whatsappUploadsFor,
} from './clientWhatsapp.js';
import { channelTabs } from './clientAccess.js';
import { validateClientState } from './clientChannels.js';

const GROUP = { id: '120363000000000001@g.us', name: 'Obra Recapeo · Constroad' };
const OTHER = { id: '120363000000000002@g.us', name: 'Aucallama · cliente' };
const NOW = Date.parse('2026-12-23T15:00:00Z');
const at = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();
const photo = (seq: number, minutesAgo = 5, extra: Record<string, unknown> = {}) => ({ seq, kind: 'image', at: at(minutesAgo), media: { mediaId: `m${seq}`, mime: 'image/jpeg' }, ...extra });
const video = (seq: number, minutesAgo = 5) => ({ seq, kind: 'video', at: at(minutesAgo), media: { mediaId: `v${seq}`, mime: 'video/mp4' } });

describe('whatsappGroupOf', () => {
  it('keeps a group jid with its name', () => {
    expect(whatsappGroupOf(GROUP)).toEqual(GROUP);
    expect(whatsappGroupOf({ id: ` ${GROUP.id} `, name: '  Obra  ' })).toEqual({ id: GROUP.id, name: 'Obra' });
  });
  it('refuses a person, a missing name or anything else', () => {
    expect(whatsappGroupOf({ id: '51999999999@s.whatsapp.net', name: 'José' })).toBeNull();
    expect(whatsappGroupOf({ id: GROUP.id, name: '' })).toBeNull();
    expect(whatsappGroupOf(null)).toBeNull();
    expect(whatsappGroupOf('x')).toBeNull();
  });
});

describe('the client state carries the groups', () => {
  const base = { name: 'COPSAC', last_activity_at: null, last_order_at: null, services: [{ id: 's1', name: 'Aucallama', status: 'pending', whatsapp_group: OTHER }, { id: 's2', name: 'Recapeo', status: 'in_progress', whatsapp_group: null }] };
  it('the client one and each service one, a broken one left out', () => {
    const valid = validateClientState({ ...base, whatsapp_group: GROUP });
    expect(valid.ok && valid.state.whatsappGroup).toEqual(GROUP);
    expect(valid.ok && valid.state.services.map((one) => one.whatsappGroup ?? null)).toEqual([OTHER, null]);
    const broken = validateClientState({ ...base, whatsapp_group: { id: 'nope', name: 'x' } });
    expect(broken.ok && 'whatsappGroup' in broken.state).toBe(false);
  });
});

describe('whatsappChoices', () => {
  const client = { whatsapp_group: GROUP, services: [{ id: 's1', name: 'Aucallama', status: 'pending' as const, whatsapp_group: OTHER }, { id: 's2', name: 'Recapeo', status: 'in_progress' as const }, { id: 's3', name: 'Viejo', status: 'completed' as const, whatsapp_group: OTHER }] };
  it('one per group: a service with its own, then the client one for the rest', () => {
    expect(whatsappChoices(client)).toEqual([
      { key: OTHER.id, group: OTHER, serviceId: 's1', label: 'Aucallama' },
      { key: GROUP.id, group: GROUP, label: 'Grupo del cliente' },
    ]);
  });
  it('none without any group', () => {
    expect(whatsappChoices({ services: [{ id: 's1', name: 'A', status: 'pending' as const }] })).toEqual([]);
  });
  it('the default is the group of a service in course, else the client one, else the first', () => {
    expect(whatsappDefaultChoice(client)?.key).toBe(GROUP.id);
    expect(whatsappDefaultChoice({ services: client.services })?.key).toBe(OTHER.id);
    expect(whatsappDefaultChoice({ services: [] })).toBeNull();
  });
});

describe('the WhatsApp tab', () => {
  it('shows only to an admin and only when the client has a group', () => {
    expect(channelTabs({ money: true, admin: true }, false, true)).toContain('whatsapp');
    expect(channelTabs({ money: false }, false, true)).not.toContain('whatsapp');
    expect(channelTabs({ money: true, admin: true }, false, false)).not.toContain('whatsapp');
    // José 23/12 (prototype Planta): right after «Chat».
    expect(channelTabs({ money: true, admin: true }, true, true)[1]).toBe('whatsapp');
  });
});

describe('whatsappOffer', () => {
  it('the photos and videos of the last hours nobody answered, oldest first', () => {
    const offer = whatsappOffer([photo(3, 30), video(4, 10), photo(5, 2)], NOW);
    expect(offer).toEqual({ seqs: [3, 4, 5], photos: 2, videos: 1, files: 0 });
  });
  it('leaves out what was answered, deleted, too old, a sticker or a document', () => {
    const messages = [
      photo(1, 2, { whatsappForward: { status: 'sent', by: 'u1', at: at(1) } }),
      photo(2, 2, { whatsappForward: { status: 'skipped', by: 'u1', at: at(1) } }),
      photo(3, 2, { deletedAt: at(1) }),
      photo(4, WHATSAPP_OFFER_WINDOW_MS / 60_000 + 1),
      photo(5, 2, { media: { mediaId: 'g', mime: 'image/gif', animated: true } }),
      { seq: 6, kind: 'file', at: at(2), media: { mediaId: 'f', mime: 'application/pdf', fileName: 'a.pdf' } },
      photo(7, 2, { bot: true }),
    ];
    expect(whatsappOffer(messages, NOW)).toBeNull();
  });
  it('nothing new after the last answer: an old photo does not come back', () => {
    const messages = [photo(1, 20), photo(2, 10, { whatsappForward: { status: 'skipped', by: 'u1', at: at(9) } }), photo(3, 2)];
    expect(whatsappOffer(messages, NOW)?.seqs).toEqual([3]);
  });
  it('a send in course or a failure still holds the banner, with what failed offered again', () => {
    expect(whatsappOffer([photo(1, 2, { whatsappForward: { status: 'sending', by: 'u1', at: at(1) } })], NOW)).toEqual({ seqs: [1], photos: 1, videos: 0, files: 0, sending: true });
    expect(whatsappOffer([photo(1, 2, { whatsappForward: { status: 'failed', by: 'u1', at: at(1), message: 'Sin grupo' } })], NOW)).toEqual({ seqs: [1], photos: 1, videos: 0, files: 0, failed: 'Sin grupo' });
  });
});

describe('whatsappPending', () => {
  const later = (minutesAgo: number) => ({ whatsappForward: { status: 'later' as const, by: 'u1', at: at(1) } });
  it('«Ahora no» leaves them waiting a week, and the banner does not ask again', () => {
    const messages = [photo(1, 30, later(30)), video(2, 30), photo(3, 2)];
    messages[1] = { ...messages[1]!, ...later(30) } as never;
    expect(whatsappPending(messages, NOW)).toEqual({ seqs: [1, 2], photos: 1, videos: 1, files: 0 });
    expect(whatsappOffer(messages, NOW)?.seqs).toEqual([3]);
    expect(whatsappPendingLine(2)).toBe('2 sin enviar al grupo');
  });
  it('a week later, or sent, they stop waiting', () => {
    expect(whatsappPending([photo(1, 8 * 24 * 60, later(0))], NOW)).toBeNull();
    expect(whatsappPending([photo(1, 30, { whatsappForward: { status: 'sent', by: 'u1', at: at(1) } })], NOW)).toBeNull();
  });
});

describe('PDF and other files (José 23/12: «agrégalo para PDF y otros archivos»)', () => {
  const file = (fileName: string, mime: string, extra: Record<string, unknown> = {}) => ({ seq: 9, kind: 'file', at: at(5), media: { mediaId: 'f9', mime, fileName }, ...extra });
  it('a document of a person can go; so do its photos and videos, never a text, a voice note, a GIF or a bot message', () => {
    expect(isWhatsappForwardable(file('Valorización 3.pdf', 'application/pdf'))).toBe(true);
    expect(isWhatsappForwardable(file('metrados.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))).toBe(true);
    expect(isWhatsappForwardable(file('plano.dwg', 'application/octet-stream'))).toBe(true);
    expect(isWhatsappForwardable(photo(1))).toBe(true);
    expect(isWhatsappForwardable(video(1))).toBe(true);
    expect(isWhatsappForwardable({ seq: 1, kind: 'text', at: at(1) })).toBe(false);
    expect(isWhatsappForwardable({ seq: 1, kind: 'audio', at: at(1), media: { mediaId: 'a', mime: 'audio/ogg' } })).toBe(false);
    expect(isWhatsappForwardable(photo(1, 1, { media: { mediaId: 'g', mime: 'image/gif', animated: true } }))).toBe(false);
    expect(isWhatsappForwardable(file('a.pdf', 'application/pdf', { bot: true }))).toBe(false);
    expect(isWhatsappForwardable(file('a.pdf', 'application/pdf', { deletedAt: at(1) }))).toBe(false);
  });
  it('a page or a program never goes to a client, by its type or its name', () => {
    expect(isWhatsappForwardable(file('a.html', 'text/html'))).toBe(false);
    expect(isWhatsappForwardable(file('a', 'text/html; charset=utf-8'))).toBe(false);
    expect(isWhatsappForwardable(file('logo.svg', 'image/svg+xml'))).toBe(false);
    expect(isWhatsappForwardable(file('Setup.EXE', 'application/octet-stream'))).toBe(false);
    expect(isWhatsappForwardable(file('app.apk', 'application/vnd.android.package-archive'))).toBe(false);
  });
  it('the server never offers one by itself, but one left for later waits', () => {
    expect(whatsappOffer([file('a.pdf', 'application/pdf')], NOW)).toBeNull();
    expect(whatsappPending([file('a.pdf', 'application/pdf', { whatsappForward: { status: 'later', by: 'u1', at: at(1) } })], NOW)).toEqual({ seqs: [9], photos: 0, videos: 0, files: 1 });
  });
  it('counts and names each kind', () => {
    expect(whatsappCounts(['image', 'video', 'file', 'file', undefined])).toEqual({ photos: 2, videos: 1, files: 2 });
    expect(whatsappCountsLine({ photos: 2, videos: 1, files: 1 })).toBe('2 fotos · 1 video · 1 archivo');
    expect(whatsappCountsLine({ photos: 0, videos: 0, files: 3 })).toBe('3 archivos');
    expect(whatsappFileTag({ fileName: 'Valorización 3.pdf', mime: 'application/pdf' })).toBe('PDF');
    expect(whatsappFileTag({ fileName: 'sin extension', mime: 'application/pdf' })).toBe('PDF');
    expect(whatsappFileTag({ fileName: 'raro.extensionlarga' })).toBe('Archivo');
    expect(whatsappFileTag(undefined)).toBe('Archivo');
  });
  it('asks about it by its kind', () => {
    expect(whatsappOfferQuestion({ photos: 0, videos: 0, files: 1 }, 'G')).toBe('¿Enviamos este archivo al grupo de WhatsApp con el cliente «G»?');
    expect(whatsappOfferQuestion({ photos: 1, videos: 0, files: 1 }, 'G')).toBe('¿Enviamos estos 2 archivos al grupo de WhatsApp con el cliente «G»?');
    expect(whatsappOfferQuestion({ photos: 0, videos: 0, files: 2 }, 'G')).toBe('¿Enviamos estos 2 archivos al grupo de WhatsApp con el cliente «G»?');
  });
});

describe('whatsappOfferQuestion', () => {
  it('says what goes and where', () => {
    expect(whatsappOfferQuestion({ seqs: [1], photos: 1, videos: 0, files: 0 }, GROUP.name)).toBe('¿Enviamos esta foto al grupo de WhatsApp con el cliente «Obra Recapeo · Constroad»?');
    expect(whatsappOfferQuestion({ seqs: [1], photos: 0, videos: 1, files: 0 }, 'G')).toBe('¿Enviamos este video al grupo de WhatsApp con el cliente «G»?');
    expect(whatsappOfferQuestion({ seqs: [1, 2, 3], photos: 3, videos: 0, files: 0 }, 'G')).toBe('¿Enviamos estas 3 fotos al grupo de WhatsApp con el cliente «G»?');
    expect(whatsappOfferQuestion({ seqs: [1, 2], photos: 0, videos: 2, files: 0 }, 'G')).toBe('¿Enviamos estos 2 videos al grupo de WhatsApp con el cliente «G»?');
    expect(whatsappOfferQuestion({ seqs: [1, 2], photos: 1, videos: 1, files: 0 }, 'G')).toBe('¿Enviamos estos 2 archivos al grupo de WhatsApp con el cliente «G»?');
  });
});

describe('the requests', () => {
  it('a send or a skip of some messages, to a choice', () => {
    expect(whatsappSendRequestOf({ seqs: [3, 3, 1], answer: 'send', groupKey: GROUP.id, serviceId: 's1' })).toEqual({ seqs: [1, 3], answer: 'send', groupKey: GROUP.id, serviceId: 's1' });
    expect(whatsappSendRequestOf({ seqs: [2], answer: 'skip' })).toEqual({ seqs: [2], answer: 'skip' });
    expect(whatsappSendRequestOf({ seqs: [2], answer: 'later', groupKey: GROUP.id })).toEqual({ seqs: [2], answer: 'later' });
    expect(whatsappSendRequestOf({ seqs: [1], answer: 'send', groupKey: GROUP.id, message: '  Avance del tramo 2  ' })).toEqual({ seqs: [1], answer: 'send', groupKey: GROUP.id, message: 'Avance del tramo 2' });
    expect(whatsappSendRequestOf({ seqs: [1], answer: 'send', groupKey: GROUP.id, message: 'x'.repeat(1001) })).toBeNull();
    expect(whatsappSendRequestOf({ seqs: [], answer: 'send', groupKey: GROUP.id })).toBeNull();
    expect(whatsappSendRequestOf({ seqs: [1], answer: 'send' })).toBeNull();
    expect(whatsappSendRequestOf({ seqs: Array.from({ length: 21 }, (_, i) => i + 1), answer: 'skip' })).toBeNull();
  });
  it('a text, trimmed, up to 4096', () => {
    expect(whatsappTextOf({ text: '  Hola  ', groupKey: GROUP.id })).toEqual({ text: 'Hola', groupKey: GROUP.id });
    expect(whatsappTextOf({ text: ' ', groupKey: GROUP.id })).toBeNull();
    expect(whatsappTextOf({ text: 'x'.repeat(4097), groupKey: GROUP.id })).toBeNull();
  });
  it('reads a stored forward mark', () => {
    expect(whatsappForwardOf({ status: 'sent', by: 'u1', at: at(1), group: 'G' })).toEqual({ status: 'sent', by: 'u1', at: at(1), group: 'G' });
    expect(whatsappForwardOf({ status: 'odd' })).toBeNull();
  });
});

describe('withWhatsappThumbs (José 24/12: the tab\'s thumbnails were empty grey squares)', () => {
  it('adds what the chat has not loaded, keeps what it has, oldest first', () => {
    const chat = [{ seq: 400, kind: 'image', tag: 'chat' }, { seq: 224, kind: 'image', tag: 'chat' }];
    const thumbs = [{ seq: 224, kind: 'image', tag: 'server' }, { seq: 210, kind: 'image', tag: 'server' }];
    expect(withWhatsappThumbs(chat, thumbs).map((one) => [one.seq, one.tag])).toEqual([[210, 'server'], [224, 'chat'], [400, 'chat']]);
  });
  it('without thumbnails the chat stays as it is', () => {
    const chat = [{ seq: 2 }, { seq: 1 }];
    expect(withWhatsappThumbs(chat, undefined)).toBe(chat);
    expect(withWhatsappThumbs(chat, [])).toBe(chat);
  });
});

/** José 25/12: «Enviar al grupo de WhatsApp» from a thread, as from the chat; its replies are not in the chat's page. */
describe('withThreadMessages', () => {
  it('adds the open thread\'s root and replies the chat has not loaded, oldest first', () => {
    // Arrange
    const chat = [{ seq: 40, tag: 'chat' }, { seq: 52, tag: 'chat' }];
    const root = { seq: 40, tag: 'thread' };
    const replies = [{ seq: 41, tag: 'thread' }, { seq: 45, tag: 'thread' }];
    // Act
    const merged = withThreadMessages(chat, root, replies);
    // Assert
    expect(merged.map((one) => [one.seq, one.tag])).toEqual([[40, 'chat'], [41, 'thread'], [45, 'thread'], [52, 'chat']]);
  });
  it('with no thread open, or a reply still without its seq, the chat stays as it is', () => {
    const chat = [{ seq: 2 }];
    expect(withThreadMessages(chat, null, undefined)).toBe(chat);
    expect(withThreadMessages(chat, undefined, [{ seq: 0 }])).toBe(chat);
  });
});

describe('whatsappRetrySeqs («Enviar de nuevo» in the tab, José 24/12)', () => {
  const failed = { kind: 'files', status: 'failed', files: [{ seq: 224 }, { seq: 225 }, { seq: 226 }] };
  it('a failed send offers what did not reach the group nor is going', () => {
    expect(whatsappRetrySeqs(failed, [{ seq: 225, status: 'sent' }, { seq: 226, status: 'failed' }])).toEqual([224, 226]);
  });
  it('nothing when all of it went since, for a text, or for a send that went', () => {
    expect(whatsappRetrySeqs(failed, [224, 225, 226].map((seq) => ({ seq, status: 'sent' as const })))).toEqual([]);
    expect(whatsappRetrySeqs({ ...failed, status: 'sent' }, [])).toEqual([]);
    expect(whatsappRetrySeqs({ kind: 'text', status: 'failed', files: [] }, [])).toEqual([]);
  });
});

describe('the group read in the tab (José 24/12: «muéstralo solo para admins»)', () => {
  const said = (id: string, at: string, author: string | null, phone?: string) => ({ id, group: 'g@g.us', at, author, ...(phone ? { phone } : {}), kind: 'text', text: id });
  it('what Obrix sent and what the group wrote go in one timeline, oldest first', () => {
    const log = [{ id: 'e1', at: '2026-12-23T17:17:00.000Z' }, { id: 'e2', at: '2026-12-24T09:00:00.000Z' }];
    const group = { messages: [said('m1', '2026-12-23T18:00:00.000Z', 'Ana'), said('m0', '2026-12-23T10:00:00.000Z', 'Luis')], people: [] };
    expect(whatsappTimeline(log, group).map((one) => (one.side === 'mine' ? one.entry.id : one.message.id))).toEqual(['m0', 'e1', 'm1', 'e2']);
    expect(whatsappTimeline(log, null).map((one) => one.side)).toEqual(['mine', 'mine']);
  });
  it('the people who wrote, newest first, once each; a message without author is nobody', () => {
    const people = whatsappGroupPeople([said('a', '2026-12-24T08:00:00Z', 'Ana', '51911'), said('b', '2026-12-24T09:00:00Z', 'Luis'), said('c', '2026-12-24T10:00:00Z', 'Ana R.', '51911'), said('d', '2026-12-24T11:00:00Z', null)]);
    expect(people).toEqual([{ name: 'Ana R.', phone: '51911' }, { name: 'Luis' }]);
  });
  it('the header says whether the group is read, and who writes', () => {
    expect(whatsappHeaderLine(true)).toBe('Grupo de WhatsApp del cliente · lo que escriben ahí llega aquí');
    expect(whatsappHeaderLine(false)).toBe('Grupo de WhatsApp del cliente · aquí queda lo que Obrix le envía');
    expect(whatsappPeopleLine([{ name: 'Ana' }, { name: 'Luis' }, { name: 'Pedro' }, { name: 'Rosa' }])).toBe('Escriben: Ana, Luis y 2 más');
    expect(whatsappPeopleLine([{ name: 'Ana' }])).toBe('Escriben: Ana');
    expect(whatsappPeopleLine([])).toBe('');
  });
});

describe('files sent from the tab composer (José 24/12)', () => {
  const choice = { key: GROUP.id, serviceId: 'srv-1' };

  it('every file of one send names the same batch, how many go and the group', () => {
    expect(whatsappUploadOfChoice(choice, 3, 'almx12abc')).toEqual({ groupKey: GROUP.id, serviceId: 'srv-1', batch: 'almx12abc', total: 3 });
    expect(whatsappUploadOfChoice({ key: GROUP.id }, 1, 'almx12abc')).toEqual({ groupKey: GROUP.id, batch: 'almx12abc', total: 1 });
  });

  it('one upload per file: up to 20 share a batch, the 21st starts the next', () => {
    let made = 0;
    const uploads = whatsappUploadsFor(choice, 22, () => `almx12ba${(made += 1)}`);
    expect(uploads).toHaveLength(22);
    expect(new Set(uploads.slice(0, 20).map((one) => one.batch))).toEqual(new Set(['almx12ba1']));
    expect(uploads[0]!.total).toBe(20);
    expect(uploads[21]).toEqual({ groupKey: GROUP.id, serviceId: 'srv-1', batch: 'almx12ba2', total: 2 });
    expect(whatsappUploadsFor(choice, 0, () => 'x')).toEqual([]);
  });

  it('the server reads the body back, and refuses a person chat, a bad batch or more than 20', () => {
    const fields = whatsappUploadFields(whatsappUploadOfChoice(choice, 2, 'almx12abc'));
    expect(whatsappUploadOf(fields)).toEqual({ groupKey: GROUP.id, serviceId: 'srv-1', batch: 'almx12abc', total: 2 });
    expect(whatsappUploadOf({ ...fields, waGroupKey: '51999999999@s.whatsapp.net' })).toBeNull();
    expect(whatsappUploadOf({ ...fields, waBatch: 'a b' })).toBeNull();
    expect(whatsappUploadOf({ ...fields, waTotal: '21' })).toBeNull();
    expect(whatsappUploadOf({ ...fields, waTotal: '0' })).toBeNull();
    expect(whatsappUploadOf({})).toBeNull();
  });

  it('the tab line takes each caption once, in order, and none when no file had one', () => {
    expect(whatsappBatchText([' Avance km 3 ', undefined, 'Avance km 3', 'Tramo 2'])).toBe('Avance km 3\nTramo 2');
    expect(whatsappBatchText([undefined, ' '])).toBeUndefined();
  });

  it('what is still going up groups by batch, in the order it was sent, and leaves out the chat files', () => {
    const one = { key: 'a', whatsapp: whatsappUploadOfChoice(choice, 2, 'almx12aaa') };
    const two = { key: 'b', whatsapp: whatsappUploadOfChoice(choice, 1, 'almx12bbb') };
    const three = { key: 'c', whatsapp: one.whatsapp };
    const chat = { key: 'd' };
    expect(whatsappOutgoing([one, chat, two, three])).toEqual([
      { batch: 'almx12aaa', total: 2, items: [one, three] },
      { batch: 'almx12bbb', total: 1, items: [two] },
    ]);
  });
});

describe('whatsappGroupFiles (José 25/12: tapping a group video restarted the APK)', () => {
  const at = '2026-12-25T15:00:00.000Z';
  const base = { group: 'OBRA AUCALLAMA', at, author: 'jeremychristianrejanopena' };

  it('turns the group photos, videos and documents into files the viewer opens, in order', () => {
    const files = whatsappGroupFiles([
      { ...base, id: 'a', kind: 'image', media: { url: 'https://obrix.test/media/a.jpg', mime: 'image/jpeg', thumbUrl: 'https://obrix.test/media/a-t.jpg' } },
      { ...base, id: 'b', kind: 'text', text: 'hola' },
      { ...base, id: 'c', kind: 'video', media: { url: 'https://obrix.test/media/c.mp4', mime: 'video/mp4' } },
      { ...base, id: 'd', kind: 'file', media: { url: 'https://obrix.test/media/d.pdf', mime: 'application/pdf', fileName: 'Plano.pdf' } },
    ]);
    expect(files.map((one) => one.id)).toEqual(['a', 'c', 'd']);
    expect(files[0]!.file).toEqual({ url: 'https://obrix.test/media/a.jpg', name: 'jeremychristianrejanopena', mime: 'image/jpeg', thumbUrl: 'https://obrix.test/media/a-t.jpg', when: at });
    expect(files[2]!.file.name).toBe('Plano.pdf');
  });

  it('gives a photo or video without a mime type one from its kind, so it opens in the viewer and never leaves the app', () => {
    const [video, photo] = whatsappGroupFiles([
      { ...base, id: 'v', kind: 'video', media: { url: 'https://obrix.test/media/v' } },
      { ...base, id: 'p', kind: 'image', media: { url: 'https://obrix.test/media/p', mime: 'application/octet-stream' } },
    ]);
    expect(video!.file.mime).toBe('video/mp4');
    expect(photo!.file.mime).toBe('image/jpeg');
  });

  it('leaves out voice notes, locations and media without an address', () => {
    expect(whatsappGroupFiles([
      { ...base, id: 'n', kind: 'audio', media: { url: 'https://obrix.test/media/n.ogg', mime: 'audio/ogg' } },
      { ...base, id: 'l', kind: 'location' },
      { ...base, id: 'x', kind: 'image', media: { thumbUrl: 'https://obrix.test/media/x-t.jpg' } },
    ])).toEqual([]);
  });

  it('names a file of someone unknown as the group does', () => {
    const [one] = whatsappGroupFiles([{ ...base, author: null, id: 'u', kind: 'image', media: { url: 'https://obrix.test/media/u.jpg', mime: 'image/jpeg' } }]);
    expect(one!.file.name).toBe('Alguien del grupo');
  });
});

describe('the message a send to the group starts with (José 26/12: «Enviar por WhatsApp» ignored the photo\'s text)', () => {
  it('is the text of what goes, trimmed', () => {
    // Act + Assert
    expect(whatsappCaptionOf([' Primer volquete '])).toBe('Primer volquete');
  });

  it('several messages join their texts once each, in order, one per line', () => {
    // Act + Assert
    expect(whatsappCaptionOf(['Unidad 1. Temperatura', undefined, 'Unidad 1. Temperatura', 'Unidad 2'])).toBe('Unidad 1. Temperatura\nUnidad 2');
  });

  it('clips to what a caption takes, and is empty when nothing has text', () => {
    // Act + Assert
    expect(whatsappCaptionOf(['a'.repeat(WHATSAPP_CAPTION_MAX + 5)])).toBe('a'.repeat(WHATSAPP_CAPTION_MAX));
    expect(whatsappCaptionOf([undefined, '  '])).toBe('');
  });

  it('by seqs: the chosen messages\' texts, in the order of the chat, and nothing of the others', () => {
    // Arrange
    const messages = [{ seq: 3, body: 'Segundo' }, { seq: 1, body: 'Primer volquete' }, { seq: 2 }, { seq: 9, body: 'Otro' }];
    // Act + Assert
    expect(whatsappCaptionOfSeqs([3, 1, 2], messages)).toBe('Primer volquete\nSegundo');
    expect(whatsappCaptionOfSeqs([2, 7], messages)).toBe('');
  });
});

describe('isWhatsappConvertible (José 29/12: a plan the group sent, as a PDF in the tab)', () => {
  const base = { group: 'OBRA AUCALLAMA', at: '2026-12-29T15:00:00.000Z', author: 'Ing. Pérez' };

  it('a Word, an Excel or a CAD plan of the group converts; a PDF, a photo or a file without address does not', () => {
    // Act / Assert
    expect(isWhatsappConvertible({ ...base, id: 'a', kind: 'file', media: { url: 'https://o/m/planta.dwg', fileName: 'Planta.dwg' } })).toBe(true);
    expect(isWhatsappConvertible({ ...base, id: 'b', kind: 'file', media: { url: 'https://o/m/i.docx', fileName: 'Informe.docx' } })).toBe(true);
    expect(isWhatsappConvertible({ ...base, id: 'c', kind: 'file', media: { url: 'https://o/m/p.pdf', mime: 'application/pdf', fileName: 'p.pdf' } })).toBe(false);
    expect(isWhatsappConvertible({ ...base, id: 'd', kind: 'image', media: { url: 'https://o/m/f.jpg', mime: 'image/jpeg' } })).toBe(false);
    expect(isWhatsappConvertible({ ...base, id: 'e', kind: 'file', media: { fileName: 'sin.dwg' } })).toBe(false);
  });
});

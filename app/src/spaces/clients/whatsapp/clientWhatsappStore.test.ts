import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WHATSAPP_SEND_FAILED, type WhatsappChoice } from '@lilachat/shared';

/** José 23/12: the banner that offers the channel's photos and videos to the client's group, and the «WhatsApp» tab. */
const api = vi.hoisted(() => ({ jsonCall: vi.fn() }));
vi.mock('../../../api/jsonCall', () => api);
vi.mock('../../../api/client', () => ({ BASE_URL: 'https://obrix.test' }));
const store = await import('./clientWhatsappStore');

const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
const GROUP = { id: '120363000000000001@g.us', name: 'Recapeo · Constroad' };
const OWN = { id: '120363000000000002@g.us', name: 'Aucallama · cliente' };
const choices: WhatsappChoice[] = [{ key: OWN.id, group: OWN, serviceId: 'srv-320', label: 'Aucallama' }, { key: GROUP.id, group: GROUP, label: 'Grupo del cliente' }];
const bodyOf = (call: number) => JSON.parse(String((api.jsonCall.mock.calls[call] as [string, string, RequestInit])[2].body));

beforeEach(() => api.jsonCall.mockReset());

describe('which group a send goes to', () => {
  it('the chosen one, else the server default, else the first', () => {
    expect(store.choiceOf({ choices, default_key: GROUP.id }, null)?.key).toBe(GROUP.id);
    expect(store.choiceOf({ choices, default_key: GROUP.id }, OWN.id)?.key).toBe(OWN.id);
    expect(store.choiceOf({ choices, default_key: 'gone@g.us' }, null)?.key).toBe(OWN.id);
    expect(store.choiceOf({ choices: [], default_key: null }, null)).toBeUndefined();
  });
  it('«Sí» carries the group and a service its service; «No» only the messages', () => {
    expect(store.offerAnswer([1, 2], 'send', choices[1]!)).toEqual({ seqs: [1, 2], answer: 'send', groupKey: GROUP.id });
    expect(store.offerAnswer([1, 2], 'send', choices[0]!)).toEqual({ seqs: [1, 2], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320' });
    expect(store.offerAnswer([1, 2], 'skip', choices[0]!)).toEqual({ seqs: [1, 2], answer: 'skip' });
  });
});

describe('what the tab and the banner say', () => {
  it('counts the photos and videos that went', () => {
    expect(store.filesLine({ files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'video' }] })).toBe('1 foto · 1 video');
    expect(store.filesLine({ files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'image' }] })).toBe('2 fotos');
    expect(store.filesLine({ files: [{ seq: 1, kind: 'video' }, { seq: 2, kind: 'video' }, { seq: 3, kind: 'video' }] })).toBe('3 videos');
  });
  it('says who, where and when before the state', () => {
    expect(store.entryMeta({ by: 'José', group: GROUP.name, at: '2026-12-23T15:00:00.000Z' })).toMatch(/^José · Recapeo · Constroad · 23 dic.* · $/);
    expect(store.STATUS_WORD).toEqual({ sending: 'Enviando…', sent: 'Enviado', failed: 'No se pudo enviar' });
  });
  it('the button sends, retries after a failure, and waits while it goes', () => {
    expect(store.sendLabel(false, null)).toBe('Sí, enviar');
    expect(store.sendLabel(false, 'El cliente no tiene grupo.')).toBe('Reintentar');
    expect(store.sendLabel(true, 'El cliente no tiene grupo.')).toBe('Enviando…');
  });
  it('the newest photo or video asks the banner again; text does not', () => {
    expect(store.lastMediaSeqOf([{ seq: 3, kind: 'image' }, { seq: 7, kind: 'video' }, { seq: 9, kind: 'text' }])).toBe(7);
    expect(store.lastMediaSeqOf([])).toBe(0);
  });
});

describe('the calls to the server', () => {
  it('reads the channel view with the session', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { choices, default_key: GROUP.id, can_write: true, offer: null, log: [] } });
    expect((await store.loadClientWhatsapp(target))?.default_key).toBe(GROUP.id);
    expect(api.jsonCall).toHaveBeenCalledWith('https://obrix.test/api/workspaces/s1/clients/cli-cvs/whatsapp', 'jwt');
    api.jsonCall.mockResolvedValue({ ok: false, message: 'Sin conexión.' });
    expect(await store.loadClientWhatsapp(target)).toBeNull();
  });
  it('answers the banner: null when it went, else why', async () => {
    api.jsonCall.mockResolvedValue({ ok: true, data: { ok: true } });
    expect(await store.answerWhatsappOffer(target, store.offerAnswer([1, 2], 'send', choices[1]!))).toBeNull();
    expect(api.jsonCall.mock.calls[0]?.[0]).toBe('https://obrix.test/api/workspaces/s1/clients/cli-cvs/whatsapp/forward');
    expect(bodyOf(0)).toEqual({ seqs: [1, 2], answer: 'send', groupKey: GROUP.id });
    api.jsonCall.mockResolvedValue({ ok: false, status: 403, message: 'Solo un admin.' });
    expect(await store.answerWhatsappOffer(target, store.offerAnswer([1], 'skip', choices[1]!))).toBe('Solo un admin.');
    api.jsonCall.mockResolvedValue({ ok: false, status: 500 });
    expect(await store.answerWhatsappOffer(target, store.offerAnswer([1], 'skip', choices[1]!))).toBe(WHATSAPP_SEND_FAILED);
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

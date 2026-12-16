import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OutboxItem, SendOutcome } from '@lilachat/shared';
import { baseDe, BaseLocal, borrarBaseDe, usableBase } from './baseLocal';
import { descartarEnvio, drenarCola, encolarEnvio, reintentarEnvio } from './colaDeEnvio';
import { aplicarEntrante } from './mensajesLocales';

/**
 * On a phone whose browser does not open the base, the queue lives in memory:
 * a message still unsent has to outlive closing the app (José's phone, 16/12).
 */
const item = (clientKey: string): OutboxItem => ({ clientKey, chatId: 'c1', kind: 'text', body: `text ${clientKey}`, queuedAt: '2026-12-16T15:00:00.000Z', attempts: 0 });
const keptCopies = () => Object.keys(localStorage).filter((key) => key.startsWith('lilachat.unsent.'));

/** What opening the app again does: no base of the last page is left, only what the browser kept. */
async function openPage(userId: string, opens: boolean): Promise<BaseLocal> {
  vi.resetModules();
  const fresh = await import('./baseLocal');
  const own = fresh.baseDe(userId);
  if (!opens) vi.spyOn(own, 'open').mockRejectedValue(new Error('UnknownError'));
  return fresh.usableBase(own, 1000);
}

describe('a message not sent yet, on a phone whose base does not open', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('comes back after closing the app, with the base still not opening', async () => {
    await encolarEnvio(await openPage('again', false), item('a'));
    expect((await (await openPage('again', false)).cola.toArray()).map((one) => one.body)).toEqual(['text a']);
    expect(await (await openPage('someone-else', false)).cola.count()).toBe(0);
  });

  it('moves to the phone base on the day it opens, and the copy goes away', async () => {
    await encolarEnvio(await openPage('healed', false), item('a'));
    const healed = await openPage('healed', true);
    expect((await healed.cola.toArray()).map((one) => one.clientKey)).toEqual(['a']);
    expect(keptCopies()).toEqual([]);
  });

  it('one written while the browser was still not answering is not lost', async () => {
    const own = baseDe('waiting');
    vi.spyOn(own, 'open').mockImplementation((() => new Promise(() => undefined)) as unknown as typeof own.open);
    vi.spyOn(own, 'transaction').mockImplementation((() => new Promise(() => undefined)) as unknown as typeof own.transaction);
    void encolarEnvio(own, item('a'));
    const other = await usableBase(own, 20);
    expect((await other.cola.toArray()).map((one) => one.clientKey)).toEqual(['a']);
  });

  it('sent, discarded or brought back by the server: it does not return', async () => {
    const base = await openPage('done', false);
    await encolarEnvio(base, item('sent'));
    await drenarCola({ base, yo: 'me', enviar: async () => ({ status: 'sent', seq: 1 }) as unknown as SendOutcome });
    await encolarEnvio(base, item('discarded'));
    await descartarEnvio(base, 'discarded');
    await encolarEnvio(base, item('echoed'));
    await aplicarEntrante(base, { chatId: 'c1', seq: 2, senderId: 'me', clientKey: 'echoed', kind: 'text', body: 'x', at: item('x').queuedAt });
    expect(await base.cola.count()).toBe(0);
    expect(keptCopies()).toEqual([]);
  });

  it('a refused one comes back as refused, not as one to send by itself; retried, it comes back pending', async () => {
    const base = await openPage('refused-one', false);
    await encolarEnvio(base, item('a'));
    await base.cola.update('a', { fallo: 'Ya no eres miembro' });
    const again = await openPage('refused-one', false);
    expect((await again.cola.get('a'))?.fallo).toBe('Ya no eres miembro');
    await reintentarEnvio(again, 'a');
    expect((await (await openPage('refused-one', false)).cola.get('a'))?.fallo).toBeUndefined();
  });

  it('signing out deletes it', async () => {
    await encolarEnvio(await openPage('leaves', false), item('a'));
    expect(keptCopies()).toHaveLength(1);
    await borrarBaseDe('leaves');
    expect(keptCopies()).toEqual([]);
  });

  it('with a base that opens, no copy stays outside of it', async () => {
    await encolarEnvio(await openPage('healthy', true), item('a'));
    expect(keptCopies()).toEqual([]);
  });

  it('without storage in the browser the message is queued all the same', async () => {
    const base = await openPage('blocked', false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    await encolarEnvio(base, item('a'));
    expect(await base.cola.count()).toBe(1);
  });
});

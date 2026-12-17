import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReportSave } from '@lilachat/shared';
import { fakeCaches } from '../../../test/fakeCaches';

const reads = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock('./reportsApi', () => ({ askReportDraft: reads.ask, openReportForm: vi.fn() }));

/** 16/12: with the base not opening, a report's unsent saves and photos died with the page, and nothing was sent either. */
const save = (clientKey: string): ReportSave => ({ clientKey, ref: { spaceId: 's', clientId: 'c', chatId: 'ch', serviceId: 'sv', type: 'daily' }, reportId: 'r1', path: { sectionId: 'x' }, title: 'Clima', values: {}, queuedAt: '2026-12-16T20:00:00.000Z', attempts: 0 }) as unknown as ReportSave;

async function openPage(userId: string, opens: boolean) {
  vi.resetModules();
  const base = await import('../../../local/baseLocal');
  const own = base.baseDe(userId);
  if (!opens) vi.spyOn(own, 'open').mockRejectedValue(new Error('UnknownError'));
  const store = await import('./reportQueueStore');
  const work = await import('../../../local/unsavedWork');
  renderHook(() => store.useReportQueueStart('jwt', userId));
  const ready = await base.usableBase(own);
  return { store, work, base: ready, saves: () => store.reportQueue.snapshot().saves.map((one) => one.clientKey) };
}

describe('a report not sent yet, on a browser whose base does not open', () => {
  let aside: ReturnType<typeof fakeCaches>;
  beforeEach(() => {
    aside = fakeCaches();
    // Never answered: a page «closed» here is still alive in this process, and its retries would write again.
    reads.ask.mockReset().mockImplementation(() => new Promise(() => undefined));
    URL.createObjectURL = vi.fn(() => 'blob:photo');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is still there after closing, and the queue does try to send it', async () => {
    const first = await openPage('closed', false);
    const photo = await first.store.keepReportPhoto(new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    await first.store.reportQueue.add({ ...save('a'), photo: { ...photo, field: 'foto' } } as ReportSave);
    await waitFor(() => expect(aside.kept().sort()).toEqual([`report:report-photo:${photo.ref}`, 'report:report-queue']));
    await waitFor(() => expect(first.work.hasUnsavedWork()).toBe(false));
    reads.ask.mockClear();
    const next = await openPage('closed', false);
    await waitFor(() => expect(next.saves()).toEqual(['a']));
    await waitFor(() => expect(reads.ask).toHaveBeenCalled());
    expect(await next.base.meta.get(`report-photo:${photo.ref}`)).toBeDefined();
  });

  it('joins what the phone base had on the day it opens, without repeating, and leaves nothing outside', async () => {
    const before = await openPage('healed', true);
    await before.store.reportQueue.add(save('old'));
    const ill = await openPage('healed', false);
    reads.ask.mockClear();
    await ill.store.reportQueue.add(save('new'));
    await waitFor(() => expect(reads.ask).toHaveBeenCalled());
    await waitFor(() => expect(aside.kept()).toEqual(['report:report-queue']));
    const healed = await openPage('healed', true);
    await waitFor(() => expect(healed.saves()).toEqual(['old', 'new']));
    await waitFor(() => expect(aside.kept()).toEqual([]));
  });

  it('a browser that keeps nothing: the person is told', async () => {
    aside.open.mockRejectedValue(new Error('SecurityError'));
    const { store, work } = await openPage('refused', false);
    await store.reportQueue.add(save('a'));
    await waitFor(() => expect(work.refusedText()).toBe('los cambios de un informe'));
    await store.reportQueue.discard('a');
    await waitFor(() => expect(work.hasUnsavedWork()).toBe(false));
  });
});

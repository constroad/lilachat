import { describe, expect, it } from 'vitest';
import { PUSH_OFF_SNOOZE_MS, pushOffNoticeFor, pushReportDue } from './pushOffNotice';

const NOW = 1_800_000_000_000;

describe('pushOffNoticeFor', () => {
  it('says nothing before the registration ran, or once it reached the server', () => {
    expect(pushOffNoticeFor(null, null, NOW)).toBeNull();
    expect(pushOffNoticeFor({ kind: 'sent', at: NOW }, null, NOW)).toBeNull();
  });

  it('says nothing when the server refused: the person cannot fix that from the phone', () => {
    expect(pushOffNoticeFor({ kind: 'refused', at: NOW, status: 500 }, null, NOW)).toBeNull();
  });

  // Nikole (22/12): a «no» on the first day left her phone mute for a month, and nothing on screen said so.
  it('asks again from the band when the phone still lets the app ask', () => {
    expect(pushOffNoticeFor({ kind: 'denied', at: NOW, canAskAgain: true }, null, NOW)).toEqual({ kind: 'denied', action: 'ask' });
  });

  it('sends to the phone settings once Android no longer shows the dialog', () => {
    expect(pushOffNoticeFor({ kind: 'denied', at: NOW, canAskAgain: false }, null, NOW)).toEqual({ kind: 'denied', action: 'settings' });
  });

  it('offers a retry when the phone could not give a token (no Google services, no network)', () => {
    expect(pushOffNoticeFor({ kind: 'failed', at: NOW }, null, NOW)).toEqual({ kind: 'failed', action: 'retry' });
  });

  it('stays away while snoozed and comes back after', () => {
    const denied = { kind: 'denied', at: NOW, canAskAgain: true } as const;
    expect(pushOffNoticeFor(denied, NOW + PUSH_OFF_SNOOZE_MS, NOW)).toBeNull();
    expect(pushOffNoticeFor(denied, NOW - 1, NOW)).toEqual({ kind: 'denied', action: 'ask' });
  });
});

describe('pushReportDue', () => {
  it('reports a mute phone once per kind, so it does not push its real errors out of the store', () => {
    expect(pushReportDue(null, { kind: 'denied', at: NOW, canAskAgain: false })).toBe(true);
    expect(pushReportDue('denied', { kind: 'denied', at: NOW, canAskAgain: false })).toBe(false);
    expect(pushReportDue('denied', { kind: 'failed', at: NOW })).toBe(true);
  });

  it('never reports a phone that works', () => {
    expect(pushReportDue(null, { kind: 'sent', at: NOW })).toBe(false);
    expect(pushReportDue(null, null)).toBe(false);
  });
});

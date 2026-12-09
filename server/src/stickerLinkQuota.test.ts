import { describe, expect, it } from 'vitest';
import { DownloadQuota } from './stickerLinkQuota.js';

const HOUR_MS = 3_600_000;

describe('DownloadQuota', () => {
  it('allows up to the hourly cap and then refuses', () => {
    const quota = new DownloadQuota({ perHour: 3, perDay: 10 });
    for (let index = 0; index < 3; index += 1) {
      expect(quota.allows('ana', 0)).toBe(true);
      quota.record('ana', 0);
    }
    expect(quota.allows('ana', 0)).toBe(false);
  });

  it('asking does not use the quota: only a recorded download counts', () => {
    const quota = new DownloadQuota({ perHour: 1, perDay: 10 });
    for (let index = 0; index < 5; index += 1) expect(quota.allows('ana', 0)).toBe(true);
    quota.record('ana', 0);
    expect(quota.allows('ana', 0)).toBe(false);
  });

  it('an hour later the hourly cap frees, the daily one still counts', () => {
    const quota = new DownloadQuota({ perHour: 2, perDay: 3 });
    quota.record('ana', 0);
    quota.record('ana', 0);
    expect(quota.allows('ana', HOUR_MS - 1)).toBe(false);
    expect(quota.allows('ana', HOUR_MS + 1)).toBe(true);
    quota.record('ana', HOUR_MS + 1);
    expect(quota.allows('ana', 2 * HOUR_MS + 2)).toBe(false);
    expect(quota.allows('ana', 25 * HOUR_MS)).toBe(true);
  });

  it('each person has their own quota', () => {
    const quota = new DownloadQuota({ perHour: 1, perDay: 1 });
    quota.record('ana', 0);
    expect(quota.allows('ana', 0)).toBe(false);
    expect(quota.allows('beto', 0)).toBe(true);
  });

  it('forgets people whose downloads are all older than a day', () => {
    const quota = new DownloadQuota({ perHour: 1, perDay: 1 });
    quota.record('ana', 0);
    quota.allows('beto', 25 * HOUR_MS);
    expect(quota.people()).toBe(0);
  });
});

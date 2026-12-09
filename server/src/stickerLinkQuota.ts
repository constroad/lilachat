/**
 * How many real downloads each person made (José 09/12: a repeated video, a
 * failure or a cancel used to count against the limit). Asking does not use
 * it: only `record`, once a preview was really fetched. In memory; a restart
 * forgets it, which is fine for an anti-abuse cap.
 */
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export class DownloadQuota {
  private readonly times = new Map<string, number[]>();

  constructor(private readonly caps: { perHour: number; perDay: number }) {}

  allows(userId: string, now: number): boolean {
    this.forget(now);
    const times = this.times.get(userId) ?? [];
    const lastHour = times.filter((at) => now - at < HOUR_MS).length;
    return lastHour < this.caps.perHour && times.length < this.caps.perDay;
  }

  record(userId: string, now: number): void {
    this.times.set(userId, [...(this.times.get(userId) ?? []), now]);
  }

  people(): number {
    return this.times.size;
  }

  private forget(now: number): void {
    for (const [userId, times] of this.times) {
      const recent = times.filter((at) => now - at < DAY_MS);
      if (recent.length > 0) this.times.set(userId, recent);
      else this.times.delete(userId);
    }
  }
}

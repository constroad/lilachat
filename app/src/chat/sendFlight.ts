import { MOTION_MS, type FieldRect } from '@lilachat/shared';

/**
 * The text just sent, on its way from the writing bar to its place (José
 * 16/12, `specs/CHAT-MOTION.spec.md` e). PURE: who flies, which row it becomes
 * and when the two swap. `SendFlightLayer` draws it over the bar: inside the
 * list it was clipped by the scroll and covered by the bar, so nobody saw it.
 */
export type Flight = { id: number; text: string; field: FieldRect; barHeight: number; at: number };

/** The list's own glide ends a little after the climb: the swap waits for it. */
export const ROW_SETTLE_MS = 60;
/** A flight whose row never came (a failed send, a busy phone) leaves on its own. */
export const FLIGHT_CAP_MS = 1500;

export class SendFlight {
  private flight: Flight | null = null;
  private rowKey: string | null = null;
  private climbAt: number | null = null;
  private isLanded = false;
  private listeners = new Set<() => void>();
  private nextId = 1;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly current = (): Flight | null => this.flight;

  /** A second text sent while one flies: the first lands at once. */
  begin(start: Omit<Flight, 'id' | 'at'>, now: number): void {
    this.flight = { ...start, id: this.nextId++, at: now };
    this.rowKey = null;
    this.climbAt = null;
    this.isLanded = false;
    this.notify();
  }

  /**
   * My row that just arrived asks if it is the one flying: then it stays hidden until `holds` says no.
   */
  claim(key: string, now: number): boolean {
    if (!this.flight || this.isLanded || this.rowKey || now - this.flight.at > FLIGHT_CAP_MS) return false;
    this.rowKey = key;
    this.notify();
    return true;
  }

  holds(key: string): boolean {
    return this.flight !== null && !this.isLanded && this.rowKey === key;
  }

  /**
   * The list starts gliding to the new row: the bubble, still over the field, climbs with it. Climbing
   * at once, on a busy phone it landed on the message before (emulator, 16/12).
   */
  climb(now: number): void {
    if (!this.flight || this.rowKey === null || this.climbAt !== null) return;
    this.climbAt = now;
    this.notify();
  }

  climbs(): boolean {
    return this.flight !== null && this.climbAt !== null;
  }

  /** How long until the flight ends: once it climbed, or at the cap without a row. */
  endsIn(now: number): number {
    if (!this.flight) return 0;
    const end = this.climbAt === null ? this.flight.at + FLIGHT_CAP_MS : this.climbAt + MOTION_MS.sendFlight + ROW_SETTLE_MS;
    return Math.max(0, end - now);
  }

  /** Its row may show now; the flying bubble leaves right after (`end`), so no frame lacks both. */
  land(id: number): void {
    if (this.flight?.id !== id || this.isLanded) return;
    this.isLanded = true;
    this.notify();
  }

  landed(): boolean {
    return this.isLanded;
  }

  end(id: number): void {
    if (this.flight?.id !== id) return;
    this.flight = null;
    this.rowKey = null;
    this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

/** One per app: the open chat's bar writes it, its list and its layer read it. */
export const sendFlight = new SendFlight();

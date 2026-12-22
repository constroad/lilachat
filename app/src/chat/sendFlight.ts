import { MOTION_MS, type FieldRect } from '@lilachat/shared';

/**
 * The text just sent, on its way from the writing bar to its place (José
 * 16/12, `specs/CHAT-MOTION.spec.md` e). PURE: who flies, which row it becomes
 * and when the two swap. `SendFlightLayer` draws it over the bar: inside the
 * list it was clipped by the scroll and covered by the bar, so nobody saw it.
 *
 * It leaves on the tap (José 22/12: «se siente lento»). It used to wait over the
 * field until the list began making room, ≈ 200 ms of a JS thread busy with the
 * send; now the bubble and the list (`glides`) move on the UI thread from the
 * first frame and the row only has to be there when they land.
 */
export type Flight = {
  id: number;
  text: string;
  field: FieldRect;
  barHeight: number;
  at: number;
  /** The list was at its end: it glides up on the UI thread with the bubble, and nothing else scrolls it meanwhile. */
  glides: boolean;
};

/** The list's own glide ends with the climb: one beat more before the swap. */
export const ROW_SETTLE_MS = 60;
/** A row that comes after the climb shows once drawn: two frames. */
export const ROW_SHOW_MS = 32;
/** A flight whose row never came (a failed send, a busy phone) leaves on its own. */
export const FLIGHT_CAP_MS = 1500;
/** The top padding of a row (`MessageRow`): under one of mine it sits close (pt-0.5), else apart (pt-3). */
export const ROW_GAP = { underMine: 2, apart: 12 } as const;

/** How far the list glides up: the new row's height, told by the bubble before the row is drawn. */
export function glideBy(bubbleHeight: number, underMine: boolean): number {
  return bubbleHeight + (underMine ? ROW_GAP.underMine : ROW_GAP.apart);
}

export class SendFlight {
  private flight: Flight | null = null;
  private rowKey: string | null = null;
  private rowAt: number | null = null;
  private isLanded = false;
  private listeners = new Set<() => void>();
  private nextId = 1;
  /** Whether the conversation's last row is mine (`ListaDeMensajes` tells it on each render). */
  tailIsMine = false;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly current = (): Flight | null => this.flight;

  /** A second text sent while one flies: the first lands at once. */
  begin(start: Omit<Flight, 'id' | 'at'>, now: number): void {
    this.flight = { ...start, id: this.nextId++, at: now };
    this.rowKey = null;
    this.rowAt = null;
    this.isLanded = false;
    this.notify();
  }

  /** My row that just arrived asks if it is the one flying: then it stays hidden until `holds` says no. */
  claim(key: string, now: number): boolean {
    if (!this.flight || this.isLanded || this.rowKey || now - this.flight.at > FLIGHT_CAP_MS) return false;
    this.rowKey = key;
    this.rowAt = now;
    this.notify();
    return true;
  }

  holds(key: string): boolean {
    return this.flight !== null && !this.isLanded && this.rowKey === key;
  }

  /** The list glides with the bubble: whoever would scroll it to the end leaves it alone until the flight ends. */
  glides(): boolean {
    return this.flight?.glides === true;
  }

  /** How long until the flight ends: its climb from the tap and its row drawn, or the cap without a row. */
  endsIn(now: number): number {
    if (!this.flight) return 0;
    const end = this.rowAt === null ? this.flight.at + FLIGHT_CAP_MS : Math.max(this.flight.at + MOTION_MS.sendFlight + ROW_SETTLE_MS, this.rowAt + ROW_SHOW_MS);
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
    this.rowAt = null;
    this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

/** One per app: the open chat's bar writes it, its list and its layer read it. */
export const sendFlight = new SendFlight();

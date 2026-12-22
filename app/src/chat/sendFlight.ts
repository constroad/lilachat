import { MOTION_MS, type FieldRect } from '@lilachat/shared';

/**
 * The text just sent, on its way from the writing bar to its place (José
 * 16/12, `specs/CHAT-MOTION.spec.md` e). PURE: who flies, which row it becomes
 * and when the two swap. `SendFlightLayer` draws it over the bar: inside the
 * list it was clipped by the scroll and covered by the bar, so nobody saw it.
 *
 * It leaves on the tap (José 22/12: «se siente lento»). It used to wait over the
 * field until the list began making room, ≈ 200 ms of a JS thread busy with the
 * send. Now the bubble climbs and the list is lifted by a transform (`glides`,
 * `sendGlide`) on the UI thread from the first frame: FlashList grows its content
 * only when JS is free (up to seconds on a loaded phone), so the scroll cannot
 * make the room in time. The scroll takes the lift's place when it comes, and the
 * bubble stays on its place until it did (`roomReady`), so its row is never missing.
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
/** A list lifted by the glide waits this long at most for the scroll to take the lift's place. */
export const ROOM_CAP_MS = 5000;
/** FlashList lays a new row out in two passes: the row shows once the second one is in. */
export const ROOM_SETTLE_MS = 100;
/**
 * What a text row takes besides its bubble: its top padding (`MessageRow`, pt-3) and the half pixel of
 * its border, measured on the emulator (22/12): 12.6 dp with one line and with two, under a message of
 * mine or not (a pending row does not join the block above). A little more than less: a lift that came
 * out short leaves the bubble on the message before, one a bit long just comes down at the end.
 */
export const ROW_EXTRA_DP = 13;

/** How far the list glides up: the new row's height, told by the bubble before the row is drawn. */
export function glideBy(bubbleHeight: number): number {
  return bubbleHeight + ROW_EXTRA_DP;
}

/**
 * Where the glide ends once the content held its size: on the row FlashList mounted. It mounts the row
 * first at an estimated height and measures it after, so before that nothing follows it. PURE (worklet).
 */
export function glideSettlesOn(target: number, grown: number): number {
  'worklet';
  return grown > 0 && Math.abs(grown - target) > 0.5 ? grown : target;
}

/** The glide ended and the row it stands on is mounted: the real row shows where the bubble lands. PURE (worklet). */
export function glideCaughtUp(want: number, target: number, grown: number): boolean {
  'worklet';
  return target > 0 && want >= target - 0.5 && grown >= target - 0.5;
}

export class SendFlight {
  private flight: Flight | null = null;
  private rowKey: string | null = null;
  private rowAt: number | null = null;
  private isLanded = false;
  private isRoomReady = false;
  private roomAt: number | null = null;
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
    this.rowAt = null;
    this.isLanded = false;
    this.isRoomReady = !start.glides;
    this.roomAt = null;
    this.notify();
  }

  /** The scroll took the lift's place (`sendGlide`): the row is drawn where the bubble is. */
  roomReady(now: number): void {
    if (!this.flight || this.isRoomReady) return;
    this.isRoomReady = true;
    this.roomAt = now;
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
    if (!this.isRoomReady) return Math.max(0, this.flight.at + (this.rowAt === null ? FLIGHT_CAP_MS : ROOM_CAP_MS) - now);
    const end = this.rowAt === null ? this.flight.at + FLIGHT_CAP_MS : Math.max(this.flight.at + MOTION_MS.sendFlight + ROW_SETTLE_MS, this.rowAt + ROW_SHOW_MS, this.roomAt === null ? 0 : this.roomAt + ROOM_SETTLE_MS);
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

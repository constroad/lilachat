import { describe, expect, it, vi } from 'vitest';
import { MOTION_MS } from '@lilachat/shared';
import { FLIGHT_CAP_MS, ROW_GAP, ROW_SETTLE_MS, ROW_SHOW_MS, SendFlight, glideBy } from './sendFlight';

const start = { text: 'Hola', field: { x: 60, y: 6, width: 200, height: 50 }, barHeight: 72, glides: true };

describe('SendFlight (CHAT-MOTION e)', () => {
  it('the row that arrives is held until the flight ends', () => {
    const flights = new SendFlight();
    flights.begin(start, 0);
    expect(flights.claim('me1', 100)).toBe(true);
    expect(flights.holds('me1')).toBe(true);
    const { id } = flights.current()!;
    flights.land(id);
    expect(flights.holds('me1')).toBe(false);
    // The bubble that flew is still drawn until the row has painted.
    expect(flights.current()).not.toBeNull();
    flights.end(id);
    expect(flights.current()).toBeNull();
  });
  it('only one row is the flying one, and none without a flight', () => {
    const flights = new SendFlight();
    expect(flights.claim('me1', 0)).toBe(false);
    flights.begin(start, 0);
    flights.claim('me1', 10);
    expect(flights.claim('me2', 20)).toBe(false);
  });
  it('climbs from the tap: it ends a climb after it, never waiting for the list (José 22/12)', () => {
    const flights = new SendFlight();
    flights.begin(start, 0);
    // Its row was drawn in the same commit as the bubble, ≈ 1 frame in.
    flights.claim('me1', 16);
    expect(flights.endsIn(16)).toBe(MOTION_MS.sendFlight + ROW_SETTLE_MS - 16);
    expect(MOTION_MS.sendFlight + ROW_SETTLE_MS).toBeLessThan(400);
  });
  it('a row that comes after the climb shows once drawn; without one, the flight leaves at the cap', () => {
    const flights = new SendFlight();
    flights.begin(start, 0);
    expect(flights.endsIn(0)).toBe(FLIGHT_CAP_MS);
    flights.claim('me1', 700);
    expect(flights.endsIn(700)).toBe(ROW_SHOW_MS);
  });
  it('the list glides with it only when it was at its end, and only while it flies', () => {
    const flights = new SendFlight();
    flights.begin({ ...start, glides: false }, 0);
    expect(flights.glides()).toBe(false);
    flights.begin(start, 10);
    expect(flights.glides()).toBe(true);
    flights.end(flights.current()!.id);
    expect(flights.glides()).toBe(false);
  });
  it('the list glides by the new row: the bubble and its top padding', () => {
    expect(glideBy(40, true)).toBe(40 + ROW_GAP.underMine);
    expect(glideBy(40, false)).toBe(40 + ROW_GAP.apart);
  });
  it('a second text releases the first row; the end of the first does not end the second', () => {
    const flights = new SendFlight();
    flights.begin(start, 0);
    const first = flights.current()!.id;
    flights.claim('me1', 10);
    flights.begin(start, 50);
    expect(flights.holds('me1')).toBe(false);
    flights.end(first);
    expect(flights.current()).not.toBeNull();
  });
  it('a row that comes after the cap shows on its own, and changes are told', () => {
    const flights = new SendFlight();
    const listener = vi.fn();
    flights.subscribe(listener);
    flights.begin(start, 0);
    expect(flights.claim('me1', FLIGHT_CAP_MS + 1)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

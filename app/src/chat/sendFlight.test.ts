import { describe, expect, it, vi } from 'vitest';
import { MOTION_MS } from '@lilachat/shared';
import { FLIGHT_CAP_MS, ROW_SETTLE_MS, SendFlight } from './sendFlight';

const start = { text: 'Hola', field: { x: 60, y: 6, width: 200, height: 50 }, barHeight: 72 };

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
  it('waits over the field for its row, then climbs with the list; ends once it climbed', () => {
    const flights = new SendFlight();
    flights.begin(start, 0);
    expect(flights.endsIn(0)).toBe(FLIGHT_CAP_MS);
    expect(flights.climbs()).toBe(false);
    flights.climb(300);
    expect(flights.climbs()).toBe(false);
    flights.claim('me1', 350);
    expect(flights.climbs()).toBe(false);
    flights.climb(400);
    flights.climb(450);
    expect(flights.climbs()).toBe(true);
    expect(flights.endsIn(400)).toBe(MOTION_MS.sendFlight + ROW_SETTLE_MS);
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

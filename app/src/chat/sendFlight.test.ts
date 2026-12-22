import { describe, expect, it, vi } from 'vitest';
import { MOTION_MS } from '@lilachat/shared';
import { FLIGHT_CAP_MS, ROOM_CAP_MS, ROOM_SETTLE_MS, ROW_EXTRA_DP, ROW_SETTLE_MS, ROW_SHOW_MS, SendFlight, glideBy, glideCaughtUp, glideSettlesOn } from './sendFlight';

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
    flights.begin({ ...start, glides: false }, 0);
    // Its row was drawn in the same commit as the bubble, ≈ 1 frame in.
    flights.claim('me1', 16);
    expect(flights.endsIn(16)).toBe(MOTION_MS.sendFlight + ROW_SETTLE_MS - 16);
    expect(MOTION_MS.sendFlight + ROW_SETTLE_MS).toBeLessThan(400);
  });
  it('a row that comes after the climb shows once drawn; without one, the flight leaves at the cap', () => {
    const flights = new SendFlight();
    flights.begin({ ...start, glides: false }, 0);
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
  it('with the list lifted, the bubble stays on its place until the scroll took the lift (FlashList grows late)', () => {
    const flights = new SendFlight();
    flights.begin(start, 0);
    flights.claim('me1', 16);
    expect(flights.endsIn(400)).toBe(ROOM_CAP_MS - 400);
    flights.roomReady(600);
    // FlashList's second pass: the row shows a beat after the scroll took the lift.
    expect(flights.endsIn(600)).toBe(ROOM_SETTLE_MS);
  });
  it('the glide settles on the row only once its size held, up or down; nothing if it already fits', () => {
    expect(glideSettlesOn(40, 46)).toBe(46);
    expect(glideSettlesOn(40, 34)).toBe(34);
    expect(glideSettlesOn(40, 40.3)).toBe(40);
    // No row came (the send failed before FlashList had it): the flight's cap brings the list down.
    expect(glideSettlesOn(40, 0)).toBe(40);
  });
  it('the glide is caught up once it ended and the row it stands on is mounted', () => {
    expect(glideCaughtUp(20, 40, 40)).toBe(false);
    expect(glideCaughtUp(40, 40, 39.8)).toBe(true);
    expect(glideCaughtUp(40, 40, 20)).toBe(false);
    expect(glideCaughtUp(0, 0, 0)).toBe(false);
  });
  it('the list glides by the new row: the bubble and what a row adds, measured', () => {
    expect(glideBy(35.4)).toBe(35.4 + ROW_EXTRA_DP);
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

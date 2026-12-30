import { describe, expect, it, vi } from 'vitest';
import { EMPTY_STREET } from './workStreetDraft.js';
import { linkEndsFrame, linkEndsProblem, linkPointOf, linkProbeOf, linkedStreet, STREET_LINK_TEXTS, streetFromLinkEnds } from './streetLinks.js';

const M_PER_DEG_LNG = 111_195 * Math.cos((12 * Math.PI) / 180);
const east = (meters: number) => ({ lat: -12, lng: -77 + meters / M_PER_DEG_LNG });
const road = (name: string | undefined, from: number, to: number) => ({ properties: { class: 'minor', ...(name ? { name } : {}) }, geometry: { type: 'LineString', coordinates: [[east(from).lng, -12], [east(to).lng, -12]] } });
const roadsAt = (meters: number) => ({ underFinger: [road(undefined, 0, 500)], nearby: [road('Jr. Los Pinos', 0, 500)], tap: east(meters) });
const nothingAt = (meters: number) => ({ underFinger: [], nearby: [], tap: east(meters) });

describe('linkPointOf (prototype «Nuevo tramo» › «Pegar enlaces de Google Maps», José 30/12)', () => {
  it('reads the point of a long link here, without asking the server', async () => {
    // Arrange
    const ask = vi.fn();
    // Act
    const read = await linkPointOf('https://www.google.com/maps/place/Jr.+Lampa/@-12.0464,-77.0300,17z/data=!3d-12.04641!4d-77.03012', ask);
    // Assert
    expect(read).toEqual({ ok: true, point: { lat: -12.04641, lng: -77.03012 } });
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks the server to open a short link and takes its first place', async () => {
    // Arrange
    const ask = vi.fn(async () => ({ ok: true as const, results: [{ name: 'Jr. Lampa 500', lat: -12.05, lng: -77.03 }] }));
    // Act
    const read = await linkPointOf('  https://maps.app.goo.gl/AbCdEf123 ', ask);
    // Assert
    expect(ask).toHaveBeenCalledWith('https://maps.app.goo.gl/AbCdEf123');
    expect(read).toEqual({ ok: true, point: { lat: -12.05, lng: -77.03 } });
  });

  it('says what is wrong with an empty field, a name, or a link that opens nowhere', async () => {
    // Arrange
    const nowhere = vi.fn(async () => ({ ok: true as const, results: [] }));
    const offline = vi.fn(async () => ({ ok: false as const, message: 'No se pudo buscar. Revisa tu señal y vuelve a intentar.' }));
    // Act
    const [empty, name, none, failed] = await Promise.all([linkPointOf('  ', nowhere), linkPointOf('Jr. Lampa', nowhere), linkPointOf('https://maps.app.goo.gl/x1', nowhere), linkPointOf('https://maps.app.goo.gl/x1', offline)]);
    // Assert
    expect(empty).toEqual({ ok: false, message: STREET_LINK_TEXTS.missing });
    expect(name).toEqual({ ok: false, message: STREET_LINK_TEXTS.notALink });
    expect(none).toEqual({ ok: false, message: STREET_LINK_TEXTS.notALink });
    expect(failed).toEqual({ ok: false, message: 'No se pudo buscar. Revisa tu señal y vuelve a intentar.' });
  });
});

describe('linkEndsProblem and linkEndsFrame', () => {
  it('stops two links on the same spot or kilometres apart, and frames both ends', () => {
    // Act / Assert
    expect(linkEndsProblem(east(0), east(3))).toBe(STREET_LINK_TEXTS.samePoint);
    expect(linkEndsProblem(east(0), east(6000))).toBe(STREET_LINK_TEXTS.tooFar);
    expect(linkEndsProblem(east(0), east(320))).toBeNull();
    expect(linkEndsFrame(east(320), east(0))).toEqual([[east(0).lng, -12], [east(320).lng, -12]]);
  });
});

describe('streetFromLinkEnds: «la línea sigue la vía»', () => {
  it('picks the map street under the start and marks the stretch between both links on it', () => {
    // Act
    const { draft, followed } = streetFromLinkEnds({ ...EMPTY_STREET, widthM: 6 }, roadsAt(100), roadsAt(320));
    // Assert
    expect(followed).toBe(true);
    expect(draft.mode).toBe('street');
    expect(draft.name).toBe('Jr. Los Pinos');
    expect(draft.widthM).toBe(6);
    expect(draft.points[0]?.lng).toBeCloseTo(east(100).lng, 6);
    expect(draft.points.at(-1)?.lng).toBeCloseTo(east(320).lng, 6);
  });

  it('keeps the order she pasted: an end before the start turns the line around', () => {
    // Act
    const { draft } = streetFromLinkEnds(EMPTY_STREET, roadsAt(320), roadsAt(100));
    // Assert
    expect(draft.points[0]?.lng).toBeCloseTo(east(320).lng, 6);
    expect(draft.points.at(-1)?.lng).toBeCloseTo(east(100).lng, 6);
  });

  it('with no street of the map there, it leaves a straight line by hand, both ends to drag', () => {
    // Act
    const { draft, followed } = streetFromLinkEnds({ ...EMPTY_STREET, name: 'Pasaje 2' }, nothingAt(0), nothingAt(80));
    // Assert
    expect(followed).toBe(false);
    expect(draft).toMatchObject({ mode: 'hand', name: 'Pasaje 2', points: [east(0), east(80)] });
  });
});

describe('linkProbeOf and linkedStreet: what the map answers', () => {
  it('reads the draft when the roads come back, and leaves the street, its frame and the note', () => {
    // Arrange
    let draft = { ...EMPTY_STREET };
    const done = vi.fn();
    const probe = linkProbeOf(east(100), east(320), () => draft, done);
    draft = { ...draft, widthM: 7 };
    // Act
    probe.onRoads([roadsAt(100), roadsAt(320)]);
    // Assert
    expect(probe.points).toEqual([east(100), east(320)]);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ note: STREET_LINK_TEXTS.followed, frame: [[east(100).lng, -12], [east(320).lng, -12]], draft: expect.objectContaining({ widthM: 7, name: 'Jr. Los Pinos' }) }));
  });

  it('says the line stayed straight with no map street, and gives nothing without both readings', () => {
    // Act / Assert
    expect(linkedStreet(EMPTY_STREET, [nothingAt(0), nothingAt(80)])?.note).toBe(STREET_LINK_TEXTS.straight);
    expect(linkedStreet(EMPTY_STREET, [roadsAt(100)])).toBeNull();
  });
});

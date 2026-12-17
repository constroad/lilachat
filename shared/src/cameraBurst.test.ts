import { describe, expect, it } from 'vitest';
import { addShot, burstHint, doneLabel, dropShot, roomLeft, settleShot, takenLabel, type BurstShot } from './cameraBurst.js';

const shot = (key: string, video = false) => ({ key, uri: `file:///${key}.jpg`, video });
const taken = (...keys: string[]): BurstShot[] => keys.reduce<BurstShot[]>((shots, key) => addShot(shots, shot(key)), []);

describe('the camera that stays open (José 17/12)', () => {
  it('the button closes with nothing taken, and says how many once there are', () => {
    expect([doneLabel([]), doneLabel(taken('a')), doneLabel(taken('a', 'b', 'c'))]).toEqual(['Cancelar', 'Listo · 1 foto', 'Listo · 3 fotos']);
    expect(doneLabel(addShot([], shot('v', true)))).toBe('Listo · 1 video');
    expect(doneLabel(addShot(addShot([], shot('v', true)), shot('w', true)))).toBe('Listo · 2 videos');
    expect(doneLabel(addShot(taken('a'), shot('v', true)))).toBe('Listo · 2 archivos');
    expect(takenLabel(taken('a', 'b'))).toBe('Ver lo que tomaste: 2 fotos');
  });

  it('says they go up by themselves, and which one did not', () => {
    const two = taken('a', 'b');
    expect([burstHint([]), burstHint(two)]).toEqual([null, 'Se suben solas, puedes seguir']);
    const first = settleShot(two, 'a', true);
    expect(burstHint(first)).toBe('Se suben solas, puedes seguir');
    expect(burstHint(settleShot(first, 'b', true))).toBe('Ya subieron, puedes tomar otra');
    expect(burstHint(settleShot(first, 'b', false))).toBe('Una no subió. Ábrelas para verla');
    // Kept on the phone without signal is not a failure: it goes by itself when the signal is back.
    expect(burstHint(settleShot(first, 'b', 'kept'))).toBe('Sin señal: se suben solas al volver');
    expect(settleShot(first, 'b', 'kept').find((shot) => shot.key === 'b')?.state).toBe('kept');
  });

  it('with a ceiling it stops there, and taking one back makes room', () => {
    const full = taken('a', 'b');
    expect([roomLeft(full, 2), roomLeft(full, 6), roomLeft(full)]).toEqual([0, 4, Number.POSITIVE_INFINITY]);
    expect(burstHint(full, 2)).toBe('Ya están las 2');
    expect(roomLeft(dropShot(full, 'a'), 2)).toBe(1);
  });

  it('a late answer for one already taken back changes nothing', () => {
    expect(settleShot(dropShot(taken('a', 'b'), 'a'), 'a', true).map((one) => one.key)).toEqual(['b']);
  });
});

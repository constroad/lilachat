import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SOURCE = join(__dirname, '..', '..');
const shots = readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
  .flatMap((file) => readFileSync(join(SOURCE, file), 'utf8').match(/takePictureAsync\(\{[^}]*/g)?.map((call) => ({ file, call })) ?? []);

/** José 17/12: «quítale el sonido de tomar la foto». Expo plays a click unless it is told not to. */
describe('taking a photo makes no sound', () => {
  it('in every camera of the app', () => {
    expect(shots.length).toBeGreaterThanOrEqual(2);
    expect(shots.filter(({ call }) => !call.includes('shutterSound: false'))).toEqual([]);
  });
});

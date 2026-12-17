import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PUBLIC = join(__dirname, '..', '..', 'public');

/** José 17/12: the installed web and the APK are both «Obrix» with the same black icon; the foot of Ajustes tells them apart. */
describe.each(['manifest.json', 'manifest-dark.json'])('%s', (file) => {
  const manifest = JSON.parse(readFileSync(`${PUBLIC}/${file}`, 'utf8')) as { name: string; short_name: string; icons: { src: string }[] };

  it('is «Obrix» with the black mark, the same in light and dark', () => {
    expect([manifest.name, manifest.short_name]).toEqual(['Obrix', 'Obrix']);
    for (const { src } of manifest.icons) {
      expect(src).toMatch(/^\/icons\/(icon|maskable)-\d+\.png\?v=\d+$/);
      expect(existsSync(`${PUBLIC}${src.split('?')[0]}`)).toBe(true);
    }
  });
});

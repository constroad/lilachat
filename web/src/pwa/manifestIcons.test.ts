import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PUBLIC = join(__dirname, '..', '..', 'public');

/** José 17/12: he opened the APK believing it was the web. Both say «Obrix»; the icon tells them apart. */
describe.each(['manifest.json', 'manifest-dark.json'])('%s', (file) => {
  const manifest = JSON.parse(readFileSync(`${PUBLIC}/${file}`, 'utf8')) as { name: string; short_name: string; icons: { src: string }[] };

  it('is «Obrix» with its own icons, not the APK\'s', () => {
    expect([manifest.name, manifest.short_name]).toEqual(['Obrix', 'Obrix']);
    for (const { src } of manifest.icons) {
      expect(src).toMatch(/^\/icons\/pwa-/);
      expect(existsSync(`${PUBLIC}${src.split('?')[0]}`)).toBe(true);
    }
  });
});

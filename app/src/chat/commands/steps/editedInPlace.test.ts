import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * José 17/12, the day before a prime coat: correcting the street of a tramo (it comes written by the GPS) put every
 * letter before the last one, «CBA» for «ABC». A field with `value` gets its text back on each key and the cursor
 * does not move; `OwnedTextInput` keeps what is being typed. These are the fields a field report is filled with.
 */
const FILLED_ON_SITE = [
  'chat/commands/AppFormFields.tsx',
  'chat/commands/CompactFields.tsx',
  'chat/commands/ListField.tsx',
  'spaces/clients/reports/CreateReportSheet.tsx',
  'spaces/clients/reports/UnitAlbumSheet.tsx',
  'spaces/clients/observations/NewObservationScreen.tsx',
  'spaces/clients/observations/LiftObservationScreen.tsx',
  'ui/DecimalInput.tsx',
];
const sourceOf = (path: string) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), 'utf8');

describe('a text already written is corrected in place', () => {
  it.each(FILLED_ON_SITE)('%s writes with OwnedTextInput', (path) => {
    expect(sourceOf(path)).toContain('<OwnedTextInput');
    expect(sourceOf(path)).not.toMatch(/<TextInput\b/);
  });
});

describe('a form closed with its X', () => {
  it('puts the keyboard away before it leaves: the hidden composer took it and covered the next section (17/12)', () => {
    const sheet = sourceOf('chat/commands/AppFormSheet.tsx');
    expect(sheet).toMatch(/const leave = \(\) => \{\s*Keyboard\.dismiss\(\);\s*props\.onClose\(\);/);
    expect(sheet).toContain("style: 'destructive', onPress: leave");
  });
});

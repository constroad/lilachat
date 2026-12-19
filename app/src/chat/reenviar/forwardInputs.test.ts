import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** José 18/12: with `value` the phone gave back stale text while the keyboard was composing, and editing a word in the middle garbled it (FL12 in `useWritingField`). The phone owns what is typed. */
describe('the share screen inputs', () => {
  const source = readFileSync(new URL('./ForwardScreen.tsx', import.meta.url), 'utf8');
  it.each(['input-buscar-reenviar', 'input-mensaje-reenviar'])('%s is not a controlled field', (testID) => {
    const tag = source.split('<TextInput').find((piece) => piece.includes(`testID="${testID}"`))!;
    expect(tag).toBeDefined();
    expect(tag.split('/>')[0]).toContain('defaultValue=');
    expect(tag.split('/>')[0]).not.toMatch(/\svalue=/);
  });
});

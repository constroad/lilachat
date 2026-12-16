import { describe, expect, it } from 'vitest';
import { ownedText, receivedText, typedText } from './ownedText';

describe('a field that owns its text (E2E 16/12)', () => {
  it('its own letters come back late without mounting it again', () => {
    const fast = typedText(typedText(ownedText(''), '1'), '18');
    const late = receivedText(fast, '1');
    expect(late.outside).toBe(false);
    expect(receivedText(late.owned, '18')).toEqual({ owned: ownedText('18'), outside: false });
  });

  it('a value from outside mounts it again, even one it had typed before', () => {
    const settled = receivedText(typedText(ownedText(''), '112'), '112').owned;
    const plus = receivedText(settled, '113');
    expect(plus.outside).toBe(true);
    expect(receivedText(plus.owned, '112').outside).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { ownedText, receivedText, typedText } from './ownedText';

describe('a field that owns its text (E2E 16/12)', () => {
  it('its own letters come back late without mounting it again', () => {
    const fast = typedText(typedText(ownedText(''), '1'), '18');
    const late = receivedText(fast, '1');
    expect(late.outside).toBe(false);
    expect(receivedText(late.owned, '18')).toEqual({ owned: { text: '18', onTheirWay: [], mountedWith: '' }, outside: false });
  });

  it('the native field keeps the text it was mounted with while it is typed in, and gets a new one only from outside (17/12)', () => {
    const typed = receivedText(typedText(ownedText('JR'), 'JR C'), 'JR C');
    expect(typed.owned.mountedWith).toBe('JR');
    expect(receivedText(typed.owned, 'Av. Lima').owned.mountedWith).toBe('Av. Lima');
  });

  it('a value from outside mounts it again, even one it had typed before', () => {
    const settled = receivedText(typedText(ownedText(''), '112'), '112').owned;
    const plus = receivedText(settled, '113');
    expect(plus.outside).toBe(true);
    expect(receivedText(plus.owned, '112').outside).toBe(true);
  });
});

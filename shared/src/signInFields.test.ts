import { describe, expect, it } from 'vitest';
import { groupedPhone, phoneGhost, typedCode, typedPeruPhone } from './signInFields.js';

describe('typedCode (José 16/12: after a wrong code, the next key starts it again)', () => {
  it('keeps six digits and drops everything else', () => {
    expect(typedCode({ previous: '12', typed: '123', refused: false })).toBe('123');
    expect(typedCode({ previous: '', typed: 'tu código: 424 242', refused: false })).toBe('424242');
    expect(typedCode({ previous: '424242', typed: '4242429', refused: false })).toBe('424242');
  });

  it('refused: one more digit is the first of the new code', () => {
    expect(typedCode({ previous: '000000', typed: '0000004', refused: true })).toBe('4');
  });

  it('refused: erasing clears it, and a code that arrives whole replaces it', () => {
    expect(typedCode({ previous: '000000', typed: '00000', refused: true })).toBe('');
    expect(typedCode({ previous: '000000', typed: '424242', refused: true })).toBe('424242');
    expect(typedCode({ previous: '000000', typed: '000000424242', refused: true })).toBe('424242');
  });
});

describe('typedPeruPhone', () => {
  it('keeps the nine digits of a number, however it was written', () => {
    expect(typedPeruPhone('902 049 935')).toBe('902049935');
    expect(typedPeruPhone('+51 902 049 935')).toBe('902049935');
    expect(typedPeruPhone('0051902049935')).toBe('902049935');
    expect(typedPeruPhone('9020499351')).toBe('902049935');
  });

  it('a number being written that starts like the prefix is not cut', () => {
    expect(typedPeruPhone('51')).toBe('51');
    expect(typedPeruPhone('')).toBe('');
  });
});

describe('groupedPhone and phoneGhost', () => {
  it('groups by threes while it is written, and the zeros that are left complete it', () => {
    expect(groupedPhone('9020')).toBe('902 0');
    expect(groupedPhone('902049935')).toBe('902 049 935');
    expect(groupedPhone('902')).toBe('902');
    for (const digits of ['', '9', '902', '9020', '902049', '902049935']) expect(groupedPhone(digits) + phoneGhost(digits)).toHaveLength('000 000 000'.length);
    expect(phoneGhost('')).toBe('000 000 000');
    expect(phoneGhost('902')).toBe(' 000 000');
    expect(phoneGhost('902049935')).toBe('');
  });
});

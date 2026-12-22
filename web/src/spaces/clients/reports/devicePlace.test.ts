import { describe, expect, it } from 'vitest';
import { accuracyOf } from './devicePlace';

/** lilachat 22/12: the photo carries the GPS accuracy, so Portal draws its margin on the pin. */
describe('accuracyOf', () => {
  it('whole meters when the browser says, nothing when it does not', () => {
    expect(accuracyOf(6.4)).toEqual({ precisionM: 6 });
    expect(accuracyOf(null)).toEqual({});
    expect(accuracyOf(Number.NaN)).toEqual({});
    expect(accuracyOf(-1)).toEqual({});
  });
});

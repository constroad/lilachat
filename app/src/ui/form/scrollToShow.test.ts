import { describe, expect, it } from 'vitest';
import { scrollToShow } from './scrollToShow';

/** José 16/12, batch 6: no field ends up under the keyboard, and the form does not jump when it already shows. */
describe('scrollToShow', () => {
  const view = { offset: 100, viewport: 300, room: 16 };

  it('a field already in sight does not move the form', () => {
    expect(scrollToShow({ ...view, top: 180, height: 60 })).toBeNull();
  });

  it('a field under the keyboard comes up just enough, with room under it', () => {
    expect(scrollToShow({ ...view, top: 390, height: 60 })).toBe(390 + 60 + 16 - 300);
  });

  it('a field over the top comes down, and never past the beginning', () => {
    expect(scrollToShow({ ...view, top: 90, height: 60 })).toBe(74);
    expect(scrollToShow({ ...view, top: 4, height: 60 })).toBe(0);
  });

  it('a field taller than what is left shows its beginning: that is where one writes', () => {
    expect(scrollToShow({ ...view, top: 500, height: 400 })).toBe(484);
  });

  it('before the form has a size there is nothing to decide', () => {
    expect(scrollToShow({ offset: 0, viewport: 0, room: 16, top: 500, height: 60 })).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { cadCardInksOf } from './cadCardInks';

/** Design A (José 30/12, prototype `cad-card-v2`): the CAD card wears the ink of the bubble it sits in. */
describe('cadCardInksOf', () => {
  it('in my bubble every piece takes my bubble\'s ink, «Ver plano» too: the accent does not read on graphite or white', () => {
    // Arrange / Act
    const inks = cadCardInksOf(true);
    // Assert
    expect(inks.action).toBe('text-on-burbuja-propia');
    expect(inks.actionColor).toBe('on-burbuja-propia');
    expect(inks.hairline).toBe('border-on-burbuja-propia/15');
    expect(inks.muted).toBe('text-on-burbuja-propia-suave');
    expect(inks.glyph.color).toBe('on-burbuja-propia');
    expect(Object.values(inks).map((ink) => (typeof ink === 'string' ? ink : ink.color)).join(' ')).not.toContain('primary');
  });

  it('in someone else\'s bubble or the WhatsApp tab «Ver plano» takes the accent and the hairlines the outline', () => {
    // Arrange / Act
    const inks = cadCardInksOf(false);
    // Assert
    expect(inks.action).toBe('text-primary');
    expect(inks.actionColor).toBe('primary');
    expect(inks.hairline).toBe('border-outline/20');
    expect(inks.text).toBe('text-on-burbuja-ajena');
    expect(inks.muted).toBe('text-on-surface-variant');
  });

  it('the file\'s glyph keeps its fold a step darker than its sheet, so the corner reads in both bubbles', () => {
    // Act / Assert
    for (const mine of [true, false]) {
      const { glyph } = cadCardInksOf(mine);
      expect(glyph.fold).toBeGreaterThan(glyph.sheet);
      expect(glyph.sheet).toBeGreaterThan(0);
      expect(glyph.fold).toBeLessThan(1);
    }
  });
});

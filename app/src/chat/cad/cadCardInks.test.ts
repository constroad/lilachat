import { describe, expect, it } from 'vitest';
import { cadCardInksOf } from './cadCardInks';

/** One UI (José 30/12): the CAD card wears the ink of the bubble it sits in, as the file card does. */
describe('cadCardInksOf', () => {
  it('in my bubble every piece, the file\'s tile too, takes my bubble\'s ink: the accent does not read on graphite or white', () => {
    // Arrange / Act
    const inks = cadCardInksOf(true);
    // Assert
    expect(inks.tile).toBe('bg-on-burbuja-propia/15');
    expect(inks.tileText).toBe('text-on-burbuja-propia');
    expect(inks.soft).toBe('bg-on-burbuja-propia/15');
    expect(Object.values(inks).join(' ')).not.toContain('primary');
  });

  it('in someone else\'s bubble or the WhatsApp tab the tile keeps the accent and the buttons that bubble\'s ink', () => {
    // Arrange / Act
    const inks = cadCardInksOf(false);
    // Assert
    expect(inks.tile).toBe('bg-primary/10');
    expect(inks.tileText).toBe('text-primary');
    expect(inks.soft).toBe('bg-on-burbuja-ajena/[0.08]');
    expect(inks.color).toBe('on-burbuja-ajena');
  });
});

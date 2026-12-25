import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileOpening, openingPercentOf, OPENING_SHOW_AFTER_MS } from './fileOpening';

afterEach(() => fileOpening.reset());

/** José 25/12: «Abrir» took ages with nothing on screen before the app chooser showed up. */
describe('fileOpening', () => {
  it('says which file is coming and how much of it, and forgets it when done', () => {
    // Arrange
    const listener = vi.fn();
    const unsubscribe = fileOpening.subscribe(listener);
    // Act
    const id = fileOpening.begin('Informe.docx', vi.fn());
    fileOpening.progress(id, 0.45);
    const during = fileOpening.current();
    fileOpening.end(id);
    unsubscribe();
    // Assert
    expect(during).toEqual(expect.objectContaining({ id, name: 'Informe.docx', fraction: 0.45 }));
    expect(fileOpening.current()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('a percent that did not change does not redraw', () => {
    // Arrange
    const listener = vi.fn();
    const id = fileOpening.begin('a.xlsx', vi.fn());
    fileOpening.subscribe(listener);
    // Act
    fileOpening.progress(id, 0.451);
    fileOpening.progress(id, 0.452);
    // Assert
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('«Cancelar» stops the download it belongs to', () => {
    // Arrange
    const cancel = vi.fn();
    fileOpening.begin('a.zip', cancel);
    // Act
    fileOpening.cancelCurrent();
    // Assert
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(fileOpening.current()).toBeNull();
  });

  it('an old download ending does not hide the newer one', () => {
    // Arrange
    const old = fileOpening.begin('viejo.docx', vi.fn());
    const fresh = fileOpening.begin('nuevo.docx', vi.fn());
    // Act
    fileOpening.end(old);
    fileOpening.progress(old, 0.9);
    // Assert
    expect(fileOpening.current()).toEqual(expect.objectContaining({ id: fresh, fraction: null }));
  });

  it('reads the percent, and an unknown size as no percent', () => {
    // Act / Assert
    expect(openingPercentOf(512, 1024)).toBe(0.5);
    expect(openingPercentOf(512, -1)).toBeNull();
    expect(openingPercentOf(2048, 1024)).toBe(1);
    expect(OPENING_SHOW_AFTER_MS).toBeGreaterThan(0);
  });
});

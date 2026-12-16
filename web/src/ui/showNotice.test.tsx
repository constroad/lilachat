import { act, fireEvent, screen } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { showNotice } from './showNotice';

/** José 16/12: what could not be done is said in the app's own card, not in the browser's box. */
describe('showNotice', () => {
  it('says it in a card and «Entendido» closes it', () => {
    act(() => showNotice('No se pudo quitar el emoji.'));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('No se pudo quitar el emoji.');
    act(() => void fireEvent.click(screen.getByText('Entendido')));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('Escape closes it too', () => {
    act(() => showNotice('Sin conexión.'));
    act(() => void fireEvent.keyDown(window, { key: 'Escape' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('no screen uses the browser\'s own boxes', () => {
    const src = join(__dirname, '..');
    const files = (readdirSync(src, { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'));
    expect(files.filter((file) => /window\.(alert|confirm|prompt)\(/.test(readFileSync(join(src, file), 'utf8')))).toEqual([]);
  });
});

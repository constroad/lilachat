import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formFields } from '@lilachat/shared';
import { PhotoListField } from './PhotoListField';
import { pendingForTest } from '../camera/cameraRequests';

/** Several photos, each removable (José, 24/10). */
const [fotos] = formFields({ id: 'registrar_medida_tanque', title: 'Medida', schema: { type: 'object', properties: { fotos: { type: 'array', 'x-input': 'photo', maxItems: 2, title: 'Fotos de la wincha' } }, required: [] } });

describe('a list of photos in an app form', () => {
  it('uploads each one, removes one and lets add again up to the maximum', async () => {
    // Arrange
    if (fotos?.kind !== 'photo') throw new Error('photo');
    URL.createObjectURL = vi.fn(() => 'blob:x');
    const onChange = vi.fn();
    let next = 0;
    const upload = vi.fn(async () => ({ ok: true as const, fileId: `f${(next += 1)}` }));
    render(<PhotoListField field={fotos} onChange={onChange} upload={upload} />);
    const file = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
    // Act
    fireEvent.change(screen.getByTestId('archivo-fotos'), { target: { files: [file('a.jpg'), file('b.jpg'), file('c.jpg')] } });
    // Assert
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(['f1', 'f2']));
    expect(upload).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('campo-fotos')).toBeNull();
    fireEvent.click(screen.getByTestId('quitar-foto-fotos-0'));
    expect(onChange).toHaveBeenLastCalledWith(['f2']);
    expect(screen.getByTestId('campo-fotos')).toBeInTheDocument();
  });

  it('opens a photo big on a tap, with the rest to swipe (Wilson via José 09/11)', async () => {
    // Arrange
    if (fotos?.kind !== 'photo') throw new Error('photo');
    let made = 0;
    URL.createObjectURL = vi.fn(() => `blob:p${(made += 1)}`);
    const upload = vi.fn(async () => ({ ok: true as const, fileId: 'f' }));
    render(<PhotoListField field={fotos} onChange={vi.fn()} upload={upload} />);
    fireEvent.change(screen.getByTestId('archivo-fotos'), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' }), new File(['x'], 'b.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
    // Act
    fireEvent.click(screen.getByTestId('ver-foto-fotos-1'));
    // Assert
    expect(screen.getByRole('dialog')).toHaveTextContent('Fotos de la wincha · 2 de 2');
  });

  describe('on a phone, with the camera open (José 17/12)', () => {
    afterEach(() => {
      pendingForTest()?.finish(null);
      vi.unstubAllGlobals();
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
    });

    it('takes what fits, sends one after another, and a photo taken back before its turn never goes', async () => {
      // Arrange
      if (fotos?.kind !== 'photo') throw new Error('photo');
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } });
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
      URL.createObjectURL = vi.fn(() => 'blob:x');
      const land: ((fileId: string) => Promise<void>)[] = [];
      const upload = vi.fn(() => new Promise<{ ok: true; fileId: string }>((resolve) => land.push(async (fileId) => act(async () => resolve({ ok: true, fileId })))));
      const onChange = vi.fn();
      render(<PhotoListField field={fotos} onChange={onChange} upload={upload} />);
      fireEvent.click(screen.getByTestId('campo-fotos'));
      const burst = pendingForTest()!.burst!;
      const shot = (name: string) => burst.onShot(new File(['x'], name, { type: 'image/jpeg' }));
      // Act
      const receipts = await act(async () => [shot('a.jpg'), shot('b.jpg')]);
      // Assert
      expect(burst.max).toBe(2);
      expect(upload).toHaveBeenCalledTimes(1);
      act(() => receipts[1]!.remove!());
      await land[0]!('f1');
      expect(await receipts[0]!.sent).toBe(true);
      expect(await receipts[1]!.sent).toBe(false);
      expect(upload).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenLastCalledWith(['f1']);
      // Room for one more: that one is reviewed, as always.
      act(() => pendingForTest()!.finish(null));
      fireEvent.click(screen.getByTestId('campo-fotos'));
      expect(pendingForTest()!.burst).toBeUndefined();
    });
  });
});

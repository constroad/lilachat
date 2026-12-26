import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { DispatchDesk, LabFile } from '@lilachat/shared';
import { EvidenceViewer } from './EvidenceViewer';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const photo = { id: 'p1', name: 'Ingreso-ABC123.jpg', kind: 'photo', thermometer: false, url: 'https://portal.test/f/p1', thumbUrl: 'https://portal.test/t/p1', downloadUrl: 'https://portal.test/d/p1' } as LabFile;

/** José 25/12: Despachos' «Descargar» saves the photo with its name and the viewer stays. */
describe('EvidenceViewer · Descargar', () => {
  it('saves the photo with its own name without leaving the viewer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['jpg']), { status: 200 })));
    URL.createObjectURL = vi.fn(() => 'blob:obrix/p1');
    URL.revokeObjectURL = vi.fn();
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
    render(<EvidenceViewer desk={{} as DispatchDesk} files={[photo]} at={0} canRemove={false} canWrite={false} onMove={vi.fn()} onClose={vi.fn()} />);

    const followed = fireEvent.click(screen.getByTestId('visor-descargar'));

    expect(followed).toBe(false);
    await vi.waitFor(() => expect(saved).toEqual(['Ingreso-ABC123.jpg']));
  });
});

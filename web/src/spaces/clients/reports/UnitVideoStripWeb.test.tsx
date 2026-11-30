import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fieldDocumentOf, type RepeatItem, type RepeatSection } from '@lilachat/shared';
import { UnitVideoStripWeb, type WebUnitVideos } from './UnitVideoStripWeb';

/** José 30/11: the unit's optional videos under its extra photos (Portal 44525ae4). */
const clip = (name: string) => ({ id: name, url: `https://x/${name}.mp4`, thumb_url: `https://x/${name}-t.jpg`, fecha: '2026-11-30', hora: '08:30', descripcion: 'Video adicional', medio: 'video' });

function unitWith(count: number): RepeatItem {
  const body = {
    id: 'r1', type: 'CTL-PIS', title: 'Control de pista', status: 'draft', forms: {},
    sections: [{ id: 'unidades', kind: 'repeat', title: 'Unidades', required: true, state: 'partial', summary: [], results: [], itemTitle: 'Unidad', addLabel: '', min: 1, template: [{ id: 'videos', title: 'Videos adicionales', required: false, form: 'videos', tool: 'agregar_video_adicional', max: 5 }], items: [{ id: 'd1', title: 'Unidad 1 · BBE 942', summary: [], results: [], sections: [{ id: 'videos', state: count ? 'done' : 'empty', values: { videos: Array.from({ length: count }, (_, index) => clip(`v${index}`)) } }] }] }],
    publish: { label: 'Publicar informe', missing: [] },
  };
  return (fieldDocumentOf(body)!.sections[0] as RepeatSection).items[0]!;
}

const handlers = (overrides: Partial<WebUnitVideos> = {}): WebUnitVideos => ({ canAdd: true, canRemove: true, add: vi.fn(), remove: vi.fn(), view: vi.fn(), noteOf: () => null, ...overrides });

describe('UnitVideoStripWeb', () => {
  it('shows each video with its own «Quitar», and «Agregar video»', () => {
    // Arrange
    const videos = handlers();
    render(<UnitVideoStripWeb item={unitWith(2)} videos={videos} />);
    // Act
    fireEvent.click(screen.getByTestId('video-v1'));
    fireEvent.click(screen.getByTestId('quitar-video-v0'));
    // Assert
    expect(screen.getByText('Videos adicionales · opcional (2)')).toBeInTheDocument();
    expect(screen.getByTestId('agregar-video-d1')).toHaveTextContent('Agregar video');
    expect(videos.view).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: 'v1' }));
    expect(videos.remove).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: 'v0' }));
  });

  it('offers no more at five videos', () => {
    render(<UnitVideoStripWeb item={unitWith(5)} videos={handlers()} />);
    expect(screen.queryByTestId('agregar-video-d1')).toBeNull();
  });

  it('a published report keeps its videos: no «Quitar»', () => {
    render(<UnitVideoStripWeb item={unitWith(1)} videos={handlers({ canRemove: false })} />);
    expect(screen.queryByTestId('quitar-video-v0')).toBeNull();
  });

  it('says the failure under the strip', () => {
    render(<UnitVideoStripWeb item={unitWith(0)} videos={handlers({ noteOf: () => ({ text: 'No se pudo agregar el video; inténtalo de nuevo.', failed: true }) })} />);
    expect(screen.getByTestId('videos-nota-d1')).toHaveTextContent('No se pudo agregar el video; inténtalo de nuevo.');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('holds the button while a video goes up', () => {
    render(<UnitVideoStripWeb item={unitWith(0)} videos={handlers({ noteOf: () => ({ text: 'Subiendo video…', failed: false }) })} />);
    expect(screen.getByTestId('agregar-video-d1')).toBeDisabled();
  });
});

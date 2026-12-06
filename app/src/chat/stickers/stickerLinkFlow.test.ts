import { describe, expect, it } from 'vitest';
import { stickerLinkSourceOf, type StickerLinkJobView } from '@lilachat/shared';
import { IDLE, linkFlowReducer, type LinkFlowAsk, type LinkFlowState } from './stickerLinkFlow';

/** José 06/12: paste a link, «Hacer sticker», preparing, trim, the editor. */
const ask: LinkFlowAsk = { jwt: 'jwt', chatId: '6b10c56ad91a50091af8707d', source: stickerLinkSourceOf('https://youtu.be/q69xmwAffro')! };
const job = (over: Partial<StickerLinkJobView> = {}): StickerLinkJobView => ({ id: 'a1b2c3d4e5f6a1b2c3d4e5f6', stage: 'probing', percent: 0, site: 'youtube', title: null, author: null, thumbnail: null, totalMs: null, error: null, preview: null, ...over });
const preview = { videoUrl: '/api/sticker-links/x/preview.mp4?t=1', framesUrl: '/api/sticker-links/x/frames/{n}.jpg?t=1', durationMs: 23_452, width: 640, height: 360, offsetMs: 0, totalMs: 23_000, hasAudio: true };
const open = (): LinkFlowState => linkFlowReducer(IDLE, { type: 'open', ask });

describe('linkFlowReducer', () => {
  it('«Hacer sticker» opens the preparing sheet', () => {
    // Act
    const state = open();
    // Assert
    expect(state).toEqual({ kind: 'preparing', ask, job: null, hidden: false });
  });

  it('progress stays in the sheet; ready opens the trim', () => {
    const fetching = linkFlowReducer(open(), { type: 'job', job: job({ stage: 'fetching', percent: 62 }) });
    expect(fetching).toMatchObject({ kind: 'preparing', job: { percent: 62 } });
    const ready = linkFlowReducer(fetching, { type: 'job', job: job({ stage: 'ready', percent: 100, preview }) });
    expect(ready.kind).toBe('trimming');
  });

  it('a failure is one line in the same sheet', () => {
    const failed = linkFlowReducer(open(), { type: 'job', job: job({ stage: 'failed', error: { code: 'private', message: 'Este video no es público.' } }) });
    expect(failed).toMatchObject({ kind: 'failed', message: 'Este video no es público.' });
    expect(linkFlowReducer(open(), { type: 'refused', message: 'Hay muchos pedidos. Prueba en un minuto.' })).toMatchObject({ kind: 'failed', message: 'Hay muchos pedidos. Prueba en un minuto.' });
  });

  it('news of another job is ignored', () => {
    const mine = linkFlowReducer(open(), { type: 'job', job: job({ stage: 'fetching', percent: 10 }) });
    const other = linkFlowReducer(mine, { type: 'job', job: job({ id: 'ffffffffffffffffffffffff', stage: 'ready', preview }) });
    expect(other).toBe(mine);
  });

  it('back hides the sheet and the job goes on: ready still opens the trim', () => {
    const hidden = linkFlowReducer(open(), { type: 'hide' });
    expect(hidden).toMatchObject({ kind: 'preparing', hidden: true });
    expect(linkFlowReducer(hidden, { type: 'job', job: job({ stage: 'ready', preview }) }).kind).toBe('trimming');
  });

  it('back on a failure closes; «Cancelar» always closes', () => {
    const failed = linkFlowReducer(open(), { type: 'refused', message: 'x' });
    expect(linkFlowReducer(failed, { type: 'hide' })).toBe(IDLE);
    expect(linkFlowReducer(open(), { type: 'close' })).toBe(IDLE);
  });

  it('nothing happens while idle', () => {
    expect(linkFlowReducer(IDLE, { type: 'job', job: job({ stage: 'ready', preview }) })).toBe(IDLE);
    expect(linkFlowReducer(IDLE, { type: 'hide' })).toBe(IDLE);
  });
});

import { describe, expect, it } from 'vitest';
import { storedMime } from './mediaPublish.js';

describe('storedMime (José 12/12: a heavy video is kept as its mp4 copy)', () => {
  it('a video stored as mp4 is an mp4', () => {
    expect(storedMime('video-2026_ab.mp4', 'video/quicktime')).toBe('video/mp4');
  });

  it('anything else keeps the type it was sent with', () => {
    expect(storedMime('clip_ab.mov', 'video/quicktime')).toBe('video/quicktime');
    expect(storedMime('foto_ab.jpg', 'image/jpeg')).toBe('image/jpeg');
    expect(storedMime('doc_ab.mp4', 'application/octet-stream')).toBe('application/octet-stream');
  });
});

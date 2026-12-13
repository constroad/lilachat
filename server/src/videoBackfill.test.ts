import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backfillName, compactChatVideos, type StoredVideo } from './videoBackfill.js';

describe('backfillName (José 13/12: the videos already sent in a chat get their light copy)', () => {
  it('names the copy next to the original', () => {
    expect(backfillName('apps/lilachat/c1/video-2026_ab.mp4')).toBe('apps/lilachat/c1/video-2026_ab_720.mp4');
    expect(backfillName('apps/lilachat/c1/clip_ab.mov')).toBe('apps/lilachat/c1/clip_ab_720.mp4');
  });

  it('a copy is never copied again', () => {
    expect(backfillName('apps/lilachat/c1/video-2026_ab_720.mp4')).toBeNull();
  });
});

describe('compactChatVideos', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'lilachat-backfill-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  const video = async (seq: number, name: string, bytes: number): Promise<StoredVideo> => {
    const relative = `apps/lilachat/c1/${name}`;
    await mkdir(path.join(root, 'apps/lilachat/c1'), { recursive: true });
    await writeFile(path.join(root, relative), Buffer.alloc(bytes, 1));
    return { seq, url: `/media/${relative}`, sizeBytes: bytes };
  };

  it('points each heavy video at its lighter copy and keeps the original', async () => {
    // Arrange: one heavy video, one already light, one already copied.
    const heavy = await video(10, 'video-a_ab.mp4', 6 * 1024 * 1024);
    const light = await video(11, 'video-b_cd.mp4', 1024);
    const copied = await video(12, 'video-c_ef_720.mp4', 6 * 1024 * 1024);
    // Act
    const results = await compactChatVideos({
      root,
      videos: [heavy, light, copied],
      compactor: async (_source, target) => (await writeFile(target, Buffer.alloc(1024 * 1024, 2)), true),
    });
    // Assert
    expect(results[0]).toEqual({ seq: 10, outcome: 'compacted', from: 6 * 1024 * 1024, to: 1024 * 1024, url: '/media/apps/lilachat/c1/video-a_ab_720.mp4' });
    expect(results.map((one) => one.outcome)).toEqual(['compacted', 'light', 'already']);
    expect((await stat(path.join(root, 'apps/lilachat/c1/video-a_ab.mp4'))).size).toBe(6 * 1024 * 1024);
  });

  it('when the copy fails or is not lighter, the message stays as it was and no copy is left', async () => {
    const heavy = await video(20, 'video-d_gh.mp4', 6 * 1024 * 1024);
    const results = await compactChatVideos({ root, videos: [heavy], compactor: async () => false });
    expect(results[0]?.outcome).toBe('kept');
    await expect(stat(path.join(root, 'apps/lilachat/c1/video-d_gh_720.mp4'))).rejects.toThrow();
  });

  it('a video that is not on our disk is skipped', async () => {
    const results = await compactChatVideos({ root, videos: [{ seq: 30, url: '/files/companies/x/old.mp4', sizeBytes: 9 * 1024 * 1024 }], compactor: async () => true });
    expect(results[0]?.outcome).toBe('elsewhere');
  });
});

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServiceFile } from '@lilachat/shared';
import { Disco } from './disco.js';
import { MEDIA_MARKER } from './mediaDisk.js';
import { buildDrivePreviewRouter, drivePreviewUrl, withDrivePreviews } from './drivePreview.js';

/**
 * José 30/12 (Aucallama, Pachacamac): the Drive's PDFs were black boxes. Portal stores the PDF itself as its
 * «thumbnail» while it has none, so a report PDF never had a picture. Our server draws page 1 once, keeps it on
 * its own disk and serves it for a year; only Portal's files (lila) and only links this server signed.
 */
const LILA_PDF = 'https://lila.constroad.com/files/companies/acme/service/s1/Formato Control.pdf';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const pdf = (over: Partial<ServiceFile> = {}): ServiceFile => ({ name: 'Formato Control.pdf', mime: 'application/pdf', url: LILA_PDF, thumbUrl: LILA_PDF, modifiedAt: '2026-12-30T12:32:00.000Z', ...over });

let root: string;
let disk: Disco;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'drive-preview-'));
  await writeFile(path.join(root, MEDIA_MARKER), '');
  disk = new Disco(root, { marca: MEDIA_MARKER });
});
afterEach(() => rm(root, { recursive: true, force: true }));

const pathOf = (url: string) => url.slice(url.indexOf('/media/'));
const appWith = (deps: Partial<Parameters<typeof buildDrivePreviewRouter>[0]>) =>
  express().use('/media/drive-preview', buildDrivePreviewRouter({ disk: () => disk, fetchSource: vi.fn(async () => Buffer.from('%PDF-1.4')), render: vi.fn(async () => JPEG), ...deps }));

describe('withDrivePreviews', () => {
  it('gives a PDF without a real thumbnail our preview link, and leaves the rest alone', () => {
    // Arrange
    const photo: ServiceFile = { name: 'a.jpg', mime: 'image/jpeg', url: 'https://lila.constroad.com/files/companies/acme/a.jpg' };
    const drawn = pdf({ thumbUrl: 'https://lila.constroad.com/files/companies/acme/.thumbs/thumb_x_0123456789.jpg' });
    const foreign = pdf({ url: 'https://example.com/x.pdf', thumbUrl: undefined });
    // Act
    const [withPreview, photoAfter, drawnAfter, foreignAfter] = withDrivePreviews([pdf(), photo, drawn, foreign]);
    // Assert
    expect(withPreview!.thumbUrl).toMatch(/\/media\/drive-preview\/[a-f0-9]{32}\?u=/);
    expect([photoAfter, drawnAfter, foreignAfter]).toEqual([photo, drawn, foreign]);
  });

  it('a file saved again (new modifiedAt) gets another link, so an old picture never stays', () => {
    expect(drivePreviewUrl(pdf())).not.toBe(drivePreviewUrl(pdf({ modifiedAt: '2026-12-31T08:00:00.000Z' })));
  });
});

describe('GET /media/drive-preview/:key', () => {
  it('draws page 1 once, keeps it on the disk and serves it for a year', async () => {
    // Arrange
    const fetchSource = vi.fn(async () => Buffer.from('%PDF-1.4'));
    const render = vi.fn(async () => JPEG);
    const app = appWith({ fetchSource, render });
    const url = pathOf(drivePreviewUrl(pdf())!);
    // Act
    const first = await request(app).get(url);
    const second = await request(app).get(url);
    // Assert
    expect(first.status).toBe(200);
    expect(first.headers['content-type']).toBe('image/jpeg');
    expect(first.headers['cache-control']).toContain('max-age=31536000');
    expect(Buffer.from(second.body as Buffer)).toEqual(JPEG);
    expect(fetchSource).toHaveBeenCalledTimes(1);
    expect(fetchSource).toHaveBeenCalledWith(LILA_PDF);
    const key = url.split('/').pop()!.split('?')[0]!;
    expect(await readFile(path.join(root, 'drive-previews', `${key}.jpg`))).toEqual(JPEG);
  });

  it('refuses a link it did not sign or a source outside Portal (no fetch at all)', async () => {
    const fetchSource = vi.fn(async () => Buffer.from('%PDF-1.4'));
    const app = appWith({ fetchSource });
    const signed = pathOf(drivePreviewUrl(pdf())!);
    const tampered = signed.replace(encodeURIComponent('Formato'), encodeURIComponent('Otro'));
    expect((await request(app).get(tampered)).status).toBe(404);
    expect((await request(app).get(`/media/drive-preview/${'a'.repeat(32)}?u=${encodeURIComponent('http://169.254.169.254/latest')}`)).status).toBe(404);
    expect(fetchSource).not.toHaveBeenCalled();
  });

  it('a PDF that does not draw is a 404 that is not cached, and is not fetched again right away', async () => {
    const fetchSource = vi.fn(async () => Buffer.from('%PDF-1.4'));
    const app = appWith({ fetchSource, render: vi.fn(async () => null) });
    const url = pathOf(drivePreviewUrl(pdf())!);
    const failed = await request(app).get(url);
    expect(failed.status).toBe(404);
    expect(failed.headers['cache-control']).toBe('no-store');
    expect((await request(app).get(url)).status).toBe(404);
    expect(fetchSource).toHaveBeenCalledTimes(1);
  });

  it('without its disk it answers 503 with Retry-After, never a 404 that would stick', async () => {
    const app = appWith({ disk: () => new Disco(path.join(root, 'nope'), { marca: MEDIA_MARKER }) });
    const answer = await request(app).get(pathOf(drivePreviewUrl(pdf())!));
    expect(answer.status).toBe(503);
    expect(answer.headers['retry-after']).toBeDefined();
  });
});

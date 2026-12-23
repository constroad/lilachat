import { describe, expect, it } from 'vitest';
import { SERVICE_FILES_MAX, driveFolders, filesInFolder, searchServiceFiles, serviceFilesOf, driveFileLine } from './serviceFiles.js';

/** The service's Drive on demand (pending 121, design f-06): what agentes answers to `client.files.requested`. */
const file = (name: string, folder?: string, extra: object = {}) => ({ name, mime: 'application/pdf', url: `https://lila.constroad.com/f/${name}`, ...(folder ? { folder } : {}), ...extra });

describe('serviceFilesOf', () => {
  it('keeps the folders Portal lists, empty ones too; drops what is not text', () => {
    expect(serviceFilesOf({ files: [], drive_url: null, folders: ['Planos', 'Fotos / 22 dic', 3, ''] })).toEqual({ files: [], driveUrl: null, folders: ['Planos', 'Fotos / 22 dic'] });
  });

  it('keeps valid https files and the Drive link; drops the rest', () => {
    const reply = serviceFilesOf({
      files: [file('a.pdf', 'Informes'), { name: 'b.jpg', mime: 'image/jpeg', url: 'http://inseguro/b.jpg' }, { mime: 'x', url: 'https://x/y' }, file('c.jpg', 'Fotos / Día 1', { thumb_url: 'https://x/t.jpg', size_bytes: 2048, modified_at: '2026-10-29T10:00:00Z' })],
      drive_url: 'https://drive.google.com/drive/folders/abc',
    });
    expect(reply?.files.map((one) => one.name)).toEqual(['a.pdf', 'c.jpg']);
    expect(reply?.files[1]).toMatchObject({ thumbUrl: 'https://x/t.jpg', sizeBytes: 2048, folder: 'Fotos / Día 1' });
    expect(reply?.driveUrl).toBe('https://drive.google.com/drive/folders/abc');
  });

  it('a null drive_url is fine; a broken body is null; more than the cap is cut', () => {
    expect(serviceFilesOf({ files: [], drive_url: null })).toEqual({ files: [], driveUrl: null });
    expect(serviceFilesOf({ nada: true })).toBeNull();
    expect(serviceFilesOf(null)).toBeNull();
    const many = Array.from({ length: SERVICE_FILES_MAX + 5 }, (_, index) => file(`${index}.pdf`));
    expect(serviceFilesOf({ files: many, drive_url: null })?.files).toHaveLength(SERVICE_FILES_MAX);
  });

  it('keeps Portal\'s file id (cffb259b), the one that marks it «antes» or «después»; a long one is left out', () => {
    const reply = serviceFilesOf({ files: [file('a.jpg', undefined, { id: 'f-1' }), file('b.jpg', undefined, { id: 'x'.repeat(65) })], drive_url: null });
    expect(reply?.files.map((one) => one.id)).toEqual(['f-1', undefined]);
  });
});

describe('folders and search', () => {
  const files = serviceFilesOf({ files: [file('a.pdf', 'Informes'), file('b.jpg', 'Fotos / Día 1'), file('c.jpg', 'Fotos / Día 2'), file('suelto.pdf')], drive_url: null })!.files;

  it('the top folders with how many files each, sub-folders included', () => {
    expect(driveFolders(files)).toEqual([{ name: 'Fotos', count: 2 }, { name: 'Informes', count: 1 }]);
  });

  it('its direct files only; without one, the loose files (José 20/11: entering a folder showed every nested file flattened)', () => {
    expect(filesInFolder(files, ['Informes']).map((one) => one.name)).toEqual(['a.pdf']);
    expect(filesInFolder(files, null).map((one) => one.name)).toEqual(['suelto.pdf']);
  });

  it('a folder with only sub-folders has no direct files of its own, but lists them, each with its own files', () => {
    expect(filesInFolder(files, ['Fotos'])).toEqual([]);
    expect(driveFolders(files, ['Fotos'])).toEqual([{ name: 'Día 1', count: 1 }, { name: 'Día 2', count: 1 }]);
    expect(filesInFolder(files, ['Fotos', 'Día 1']).map((one) => one.name)).toEqual(['b.jpg']);
    expect(filesInFolder(files, ['Fotos', 'Día 2']).map((one) => one.name)).toEqual(['c.jpg']);
  });

  it('a sub-folder one level deeper than it exists lists nothing (no third level here)', () => {
    expect(driveFolders(files, ['Fotos', 'Día 1'])).toEqual([]);
  });

  it('search by name or folder, without accents or case; two letters at least', () => {
    expect(searchServiceFiles(files, 'dia 2').map((one) => one.name)).toEqual(['c.jpg']);
    expect(searchServiceFiles(files, 'INFORM').map((one) => one.name)).toEqual(['a.pdf']);
    expect(searchServiceFiles(files, 'a')).toEqual(files);
  });
});

describe('driveFileLine', () => {
  it('folder · MB · day in Lima, skipping what is missing', () => {
    expect(driveFileLine({ name: 'a.pdf', mime: 'application/pdf', url: 'https://x/a', folder: 'Informes', sizeBytes: 2_516_582, modifiedAt: '2026-10-21T15:00:00.000Z' })).toBe('Informes · 2.4 MB · 21 oct');
    expect(driveFileLine({ name: 'b.jpg', mime: 'image/jpeg', url: 'https://x/b', modifiedAt: '2026-10-22T03:30:00.000Z' })).toBe('21 oct');
    expect(driveFileLine({ name: 'c', mime: 'x', url: 'https://x/c' })).toBe('');
  });
});

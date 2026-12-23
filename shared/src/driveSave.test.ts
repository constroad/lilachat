import { describe, expect, it } from 'vitest';
import {
  DRIVE_FOLDER_DEPTH_MAX,
  driveChildFolders,
  driveCopyChip,
  driveCopyOf,
  driveFileNameOf,
  driveSaveButton,
  driveSaveNames,
  driveSaveRequestOf,
  driveSaveTargetOf,
  driveSaveTitle,
  folderNameProblem,
  isDriveSavable,
  originalDriveName,
  sameDrivePlace,
  type DriveCopy,
  pendingDriveCopies,
} from './driveSave.js';

const copy = (over: Partial<DriveCopy> = {}): DriveCopy => ({ serviceId: 's41', folder: ['Fotos de obra', '22 dic'], name: 'Riego km 2', status: 'done', by: 'u1', at: '2026-12-22T14:00:00.000Z', ...over });

describe('folderNameProblem', () => {
  it('asks for a name, refuses a slash, a long one and a repeated one (accents and case aside)', () => {
    expect(folderNameProblem('  ', [])).toBe('Escribe un nombre para la carpeta.');
    expect(folderNameProblem('a/b', [])).toBe('El nombre no puede llevar «/».');
    expect(folderNameProblem('x'.repeat(81), [])).toBe('Máximo 80 letras.');
    expect(folderNameProblem('fotos de OBRA', ['Fotós de obra'])).toBe('Ya hay una carpeta «fotos de OBRA» aquí.');
    expect(folderNameProblem('22 dic', ['Fotos de obra'])).toBeNull();
  });
});

describe('driveChildFolders', () => {
  const files = [
    { name: 'a.jpg', mime: 'image/jpeg', url: 'https://x/a', folder: 'Fotos de obra / 20 dic' },
    { name: 'b.jpg', mime: 'image/jpeg', url: 'https://x/b', folder: 'Fotos de obra' },
    { name: 'c.pdf', mime: 'application/pdf', url: 'https://x/c' },
  ];
  it('joins the folders the files hang from with the empty ones Portal lists and the ones made here', () => {
    expect(driveChildFolders(files, ['Planos', 'Fotos de obra / 21 dic'], [], [])).toEqual([
      { name: 'Fotos de obra', count: 2 },
      { name: 'Planos', count: 0 },
    ]);
    expect(driveChildFolders(files, ['Fotos de obra / 21 dic'], [['Fotos de obra', '22 dic']], ['Fotos de obra'])).toEqual([
      { name: '20 dic', count: 1 },
      { name: '21 dic', count: 0 },
      { name: '22 dic', count: 0 },
    ]);
  });
});

describe('names', () => {
  it('a file name keeps its extension once and loses the characters a Drive refuses', () => {
    expect(driveFileNameOf('Riego km 2', 'jpg')).toBe('Riego km 2.jpg');
    expect(driveFileNameOf('Riego km 2.JPG', 'jpg')).toBe('Riego km 2.jpg');
    expect(driveFileNameOf('  a/b:c*?  ', 'mp4')).toBe('a b c.mp4');
    expect(driveFileNameOf('   ', 'pdf', 'IMG_1')).toBe('IMG_1.pdf');
  });
  it('one name for many numbers them in order; none keeps the camera ones', () => {
    expect(driveSaveNames(['IMG_1', 'VID_2'], 'Riego tramo 2')).toEqual(['Riego tramo 2 (1)', 'Riego tramo 2 (2)']);
    expect(driveSaveNames(['IMG_1', 'VID_2'], '  ')).toEqual(['IMG_1', 'VID_2']);
    expect(driveSaveNames(['IMG_1'], 'Riego')).toEqual(['Riego']);
  });
  it('the original name of a shot is the camera kind and its Lima time; a document keeps its own', () => {
    expect(originalDriveName({ mime: 'image/jpeg' }, '2026-12-22T14:12:04.000Z')).toBe('IMG_20261222_091204');
    expect(originalDriveName({ mime: 'video/mp4' }, '2026-12-22T14:16:33.000Z')).toBe('VID_20261222_091633');
    expect(originalDriveName({ mime: 'application/pdf', fileName: 'Informe final.pdf' }, '2026-12-22T14:16:33.000Z')).toBe('Informe final');
  });
});

describe('isDriveSavable', () => {
  it('photos, videos and documents; not stickers, voice notes, other files nor deleted messages', () => {
    expect(isDriveSavable({ kind: 'image', media: { mediaId: 'm', mime: 'image/jpeg' } })).toBe(true);
    expect(isDriveSavable({ kind: 'video', media: { mediaId: 'm', mime: 'video/mp4' } })).toBe(true);
    expect(isDriveSavable({ kind: 'file', media: { mediaId: 'm', mime: 'application/octet-stream', fileName: 'a.xlsx' } })).toBe(true);
    expect(isDriveSavable({ kind: 'file', media: { mediaId: 'm', mime: 'application/zip', fileName: 'a.zip' } })).toBe(false);
    expect(isDriveSavable({ kind: 'audio', media: { mediaId: 'm', mime: 'audio/mp4' } })).toBe(false);
    expect(isDriveSavable({ kind: 'sticker', media: { mediaId: 'm', mime: 'image/webp' } })).toBe(false);
    expect(isDriveSavable({ kind: 'image', deletedAt: '2026-12-22', media: { mediaId: 'm', mime: 'image/jpeg' } })).toBe(false);
    expect(isDriveSavable({ kind: 'image' })).toBe(false);
  });
});

describe('driveSaveRequestOf', () => {
  it('takes the seqs, the service, a clean folder path and the names', () => {
    expect(driveSaveRequestOf({ seqs: [3, 4], serviceId: 's41', folder: [' Fotos de obra ', '22 dic'], names: ['a', 'b'], key: 'k1' })).toEqual({ seqs: [3, 4], serviceId: 's41', folder: ['Fotos de obra', '22 dic'], names: ['a', 'b'], key: 'k1' });
  });
  it('refuses what is off the contract', () => {
    expect(driveSaveRequestOf({ seqs: [], serviceId: 's41', folder: [], names: [] })).toBeNull();
    expect(driveSaveRequestOf({ seqs: [1], serviceId: 'no valid!', folder: [], names: ['a'] })).toBeNull();
    expect(driveSaveRequestOf({ seqs: [1], serviceId: 's41', folder: ['a/b'], names: ['a'] })).toBeNull();
    expect(driveSaveRequestOf({ seqs: [1], serviceId: 's41', folder: Array(DRIVE_FOLDER_DEPTH_MAX + 1).fill('x'), names: ['a'] })).toBeNull();
    expect(driveSaveRequestOf({ seqs: [1, 2], serviceId: 's41', folder: [], names: ['a'] })).toBeNull();
    expect(driveSaveRequestOf({ seqs: [1.5], serviceId: 's41', folder: [], names: ['a'] })).toBeNull();
  });
});

describe('driveCopyOf', () => {
  it('reads a stored copy and drops a broken one', () => {
    expect(driveCopyOf(copy())).toEqual(copy());
    expect(driveCopyOf({ ...copy(), status: 'failed', message: 'No se pudo' })).toMatchObject({ status: 'failed', message: 'No se pudo' });
    expect(driveCopyOf({ ...copy(), folder: 'Fotos' })).toBeNull();
    expect(driveCopyOf(null)).toBeNull();
  });
});

describe('driveCopyChip', () => {
  const services = [{ id: 's41', name: 'Imprimación Av. Los Pinos' }];
  it('names the service and the folder, and says how it is going', () => {
    expect(driveCopyChip([copy()], 1, services)).toEqual({ label: 'Fotos de obra › 22 dic · Imprimación Av. Los Pinos', state: 'done' });
    expect(driveCopyChip([copy({ status: 'saving' }), copy()], 2, services, Date.parse('2026-12-22T14:01:00.000Z'))?.state).toBe('saving');
    expect(driveCopyChip([copy({ status: 'failed' })], 1, services)).toEqual({ label: 'No se guardó en el Drive · Toca para reintentar', state: 'failed' });
    expect(driveCopyChip([copy()], 1, [])).toEqual({ label: 'Fotos de obra › 22 dic', state: 'done' });
  });
  it('an album with its photos in different places counts them', () => {
    expect(driveCopyChip([copy(), copy({ folder: ['Planos'] }), undefined], 3, services)).toEqual({ label: '2 de 3 en el Drive', state: 'done' });
    expect(driveCopyChip([undefined], 1, services)).toBeNull();
  });
  it('a save the server left half-way reads as failed after 15 minutes', () => {
    const at = Date.parse('2026-12-22T14:00:00.000Z');
    expect(driveCopyChip([copy({ status: 'saving' })], 1, services, at + 60_000)?.state).toBe('saving');
    expect(driveCopyChip([copy({ status: 'saving' })], 1, services, at + 16 * 60_000)?.state).toBe('failed');
  });
  it('waiting for signal is said as such', () => {
    expect(driveCopyChip([copy({ status: 'queued' })], 1, services)).toEqual({ label: 'En cola · Fotos de obra › 22 dic · Imprimación Av. Los Pinos', state: 'queued' });
  });
});

describe('driveSaveTargetOf', () => {
  const services = [
    { id: 's35', name: 'Bacheo', status: 'completed' as const },
    { id: 's41', name: 'Imprimación', status: 'in_progress' as const },
    { id: 's38', name: 'Base', status: 'in_progress' as const },
  ];
  it('the last service and its last folder; else the first in progress at its root', () => {
    expect(driveSaveTargetOf(services, { serviceId: 's38', folders: { s38: ['Fotos'] } })).toEqual({ serviceId: 's38', folder: ['Fotos'] });
    expect(driveSaveTargetOf(services, { serviceId: 'gone', folders: {} })).toEqual({ serviceId: 's41', folder: [] });
    expect(driveSaveTargetOf(services, null)).toEqual({ serviceId: 's41', folder: [] });
    expect(driveSaveTargetOf([], null)).toBeNull();
  });
  it('the copy the files already have wins: that is where they are', () => {
    expect(driveSaveTargetOf(services, null, copy({ serviceId: 's38', folder: ['Planos'] }))).toEqual({ serviceId: 's38', folder: ['Planos'] });
  });
  it('same place compares service and path', () => {
    expect(sameDrivePlace({ serviceId: 'a', folder: ['x'] }, { serviceId: 'a', folder: ['x'] })).toBe(true);
    expect(sameDrivePlace({ serviceId: 'a', folder: ['x'] }, { serviceId: 'a', folder: [] })).toBe(false);
  });
});

describe('driveSaveButton', () => {
  it('names the folder, or the Drive at its root', () => {
    expect(driveSaveButton({ serviceId: 's', folder: ['Fotos', '22 dic'] }, false)).toBe('Guardar en «22 dic»');
    expect(driveSaveButton({ serviceId: 's', folder: [] }, false)).toBe('Guardar en el Drive del servicio');
    expect(driveSaveButton({ serviceId: 's', folder: [] }, true)).toBe('Mover al Drive del servicio');
  });
});

describe('driveSaveTitle', () => {
  it('says what goes: a photo, a video or how many of each', () => {
    expect(driveSaveTitle(['image/jpeg'])).toBe('Foto');
    expect(driveSaveTitle(['video/mp4'])).toBe('Video');
    expect(driveSaveTitle(['image/jpeg', 'image/png', 'video/mp4'])).toBe('3 archivos · 2 fotos y 1 video');
    expect(driveSaveTitle(['application/pdf', 'image/png'])).toBe('2 archivos · 1 foto y 1 documento');
  });
});

describe('pendingDriveCopies', () => {
  it('paints each file where it goes and keeps the Drive id of one already there', () => {
    const request = { seqs: [1, 2], serviceId: 's2', folder: ['Fotos'], names: ['A', 'B'] };
    const done = { serviceId: 's1', folder: [], name: 'A', status: 'done' as const, by: 'u', at: 'x', mediaId: 'm1' };
    const copies = pendingDriveCopies({ request, previous: { '1': done, '2': null }, by: 'u', status: 'queued', at: 't' });
    expect(copies).toEqual([
      { seq: 1, copy: { serviceId: 's2', folder: ['Fotos'], name: 'A', status: 'queued', by: 'u', at: 't', mediaId: 'm1' } },
      { seq: 2, copy: { serviceId: 's2', folder: ['Fotos'], name: 'B', status: 'queued', by: 'u', at: 't' } },
    ]);
  });
});


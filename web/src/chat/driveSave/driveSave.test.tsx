import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriveCopy, SpaceClient } from '@lilachat/shared';
import { DriveChipWeb, DriveChipWebContext } from './DriveChipWeb';
import { DriveSaveSheetWeb } from './DriveSaveSheetWeb';
import { drainDriveSaves, queueDriveSave, subscribeDriveCopy, subscribeDriveRefusal, type DriveCopyChange } from './driveSaveStore';
import type { MensajeEnPantalla } from '../types';

/** «Guardar en el Drive» on the web (José 22/12, prototype «Obrix guardar en el Drive»). */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const services = [
  { id: 's41', name: 'Imprimación Av. Los Pinos', status: 'in_progress', stage_label: 'Obra' },
  { id: 's38', name: 'Base granular Jr. Lima', status: 'in_progress', stage_label: 'Obra' },
] as SpaceClient['services'];
const client = { id: 'cli-1', chat_id: 'c1', name: 'Consorcio', live: true, archived_since: null, last_activity_at: null, last_order_at: null, services } as unknown as SpaceClient;
const copy: DriveCopy = { serviceId: 's41', folder: ['Fotos de obra', '22 dic'], name: 'Riego', status: 'done', by: 'u1', at: '2026-12-22T14:00:00.000Z', mediaId: 'm1' };
const photo = (seq: number, over: Partial<MensajeEnPantalla> = {}) => ({ chatId: 'c1', seq, clientKey: `k${seq}`, senderId: 'u1', kind: 'image', at: '2026-12-22T14:12:04.000Z', media: { mediaId: `i${seq}`, url: `/media/${seq}.jpg`, mime: 'image/jpeg' }, ...over }) as MensajeEnPantalla;

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('the bubble says where the photo went', () => {
  it('names the service and the folder; a click opens the change', () => {
    const open = vi.fn();
    render(<DriveChipWebContext.Provider value={{ services, open }}><DriveChipWeb mensaje={photo(3, { driveCopy: copy })} mio edge /></DriveChipWebContext.Provider>);
    fireEvent.click(screen.getByTestId('drive-chip-3'));
    expect(screen.getByText('Fotos de obra › 22 dic · Imprimación Av. Los Pinos')).toBeTruthy();
    expect(open).toHaveBeenCalledWith([3]);
  });

  it('says nothing to who does not see the Drive, nor for a photo that was not kept', () => {
    const { container } = render(<DriveChipWeb mensaje={photo(3, { driveCopy: copy })} mio edge />);
    render(<DriveChipWebContext.Provider value={{ services, open: vi.fn() }}><DriveChipWeb mensaje={photo(4)} mio edge /></DriveChipWebContext.Provider>);
    expect(container.innerHTML).toBe('');
    expect(screen.queryByTestId('drive-chip-4')).toBeNull();
  });
});

describe('the sheet', () => {
  const draw = (items: MensajeEnPantalla[], onSave = vi.fn()) => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ files: [{ name: 'a.jpg', mime: 'image/jpeg', url: 'https://x/a', folder: 'Fotos de obra / 20 dic' }], drive_url: null, folders: ['Planos'] })));
    render(<DriveSaveSheetWeb items={items} client={client} target={{ jwt: 't', spaceId: 'w1', clientId: 'cli-1' }} online memory={null} onClose={vi.fn()} onSave={onSave} />);
    return onSave;
  };

  it('opens on the service in progress, enters a folder, makes one and saves there with the chosen name', async () => {
    const onSave = draw([photo(3)]);
    fireEvent.click(await screen.findByTestId('drive-carpeta-Fotos de obra'));
    fireEvent.click(screen.getByTestId('drive-nueva-carpeta'));
    fireEvent.change(screen.getByTestId('drive-nueva-carpeta-nombre'), { target: { value: '22 dic' } });
    fireEvent.click(screen.getByTestId('drive-nueva-carpeta-nombre-guardar'));
    fireEvent.change(screen.getByTestId('drive-nombre'), { target: { value: 'Riego km 2' } });
    await waitFor(() => expect(screen.getByTestId('btn-guardar-drive').textContent).toContain('«22 dic»'));
    fireEvent.click(screen.getByTestId('btn-guardar-drive'));
    expect(onSave).toHaveBeenCalledWith({ serviceId: 's41', folder: ['Fotos de obra', '22 dic'] }, ['Riego km 2']);
  });

  it('a photo already there opens where it is and does not save it again unchanged', async () => {
    draw([photo(3, { driveCopy: copy })]);
    expect(screen.getByTestId('drive-esta-en').textContent).toContain('Fotos de obra › 22 dic · Imprimación');
    await waitFor(() => expect((screen.getByTestId('btn-guardar-drive') as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(screen.getByTestId('drive-servicio-s38'));
    expect(screen.getByTestId('btn-guardar-drive').textContent).toContain('Mover al Drive del servicio');
  });

  it('many files take one name, numbered', () => {
    draw([photo(3), photo(4)]);
    fireEvent.change(screen.getByTestId('drive-nombre'), { target: { value: 'Riego' } });
    expect(screen.getByTestId('drive-nombres-vista').textContent).toBe('Quedan como «Riego (1)» … «Riego (2)»');
  });
});

describe('the request without signal', () => {
  it('paints «en cola», waits, and goes when the network is back', async () => {
    const changes: DriveCopyChange[] = [];
    const stop = subscribeDriveCopy((change) => changes.push(change));
    vi.stubGlobal('navigator', { onLine: false });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    queueDriveSave({ spaceId: 'w1', clientId: 'cli-1', chatId: 'c1', request: { seqs: [3], serviceId: 's41', folder: [], names: ['Riego'], key: 'k1' }, previous: { 3: null }, jwt: 't', me: 'u1' });
    await waitFor(() => expect(changes[0]?.driveCopy?.status).toBe('queued'));
    vi.stubGlobal('fetch', vi.fn(async () => json({ copies: [{ seq: 3, driveCopy: { ...copy, folder: [], status: 'saving' } }] }, 202)));
    await drainDriveSaves('t');
    expect(changes[changes.length - 1]?.driveCopy?.status).toBe('saving');
    expect(JSON.parse(localStorage.getItem('obrix.driveSave.queue') ?? '[]')).toEqual([]);
    stop();
  });

  it('a refusal puts the file back where it was and says why', async () => {
    const changes: DriveCopyChange[] = [];
    const said: string[] = [];
    const stop = [subscribeDriveCopy((change) => changes.push(change)), subscribeDriveRefusal((text) => said.push(text))];
    vi.stubGlobal('fetch', vi.fn(async () => json({ message: 'Ese archivo ya no está en el Drive.' }, 409)));
    queueDriveSave({ spaceId: 'w1', clientId: 'cli-1', chatId: 'c1', request: { seqs: [3], serviceId: 's38', folder: [], names: ['Riego'], key: 'k2' }, previous: { 3: copy }, jwt: 't', me: 'u1' });
    await waitFor(() => expect(said).toEqual(['Ese archivo ya no está en el Drive.']));
    expect(changes[changes.length - 1]?.driveCopy).toEqual(copy);
    stop.forEach((one) => one());
  });
});

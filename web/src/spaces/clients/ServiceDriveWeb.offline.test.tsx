import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRIVE_OPEN_NEEDS_CONNECTION, DRIVE_UPLOAD_NEEDS_CONNECTION } from '@lilachat/shared';
import { borrarBaseDe } from '../../local/baseLocal';
import { readKeptServiceAnswer } from './keptServiceAnswers';
import { ServiceDetailWeb } from './ServiceDetailWeb';
import { ServiceDriveWeb } from './ServiceDriveWeb';

/**
 * José 30/12: «haz que el Drive abra sin internet en la PWA». The APK kept the list on the phone; the web kept nothing,
 * so offline the tab did not open although the previews were in the service worker.
 */
const PERSON = { userId: 'u-drive', phone: '', deviceId: 'd-1' };
const service = { id: 'srv-318', name: 'Pavimentación Av. Los Álamos', status: 'in_progress' as const, stage_label: '' };
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
const lila = (name: string) => `https://lila.constroad.com/files/companies/x/${name}`;
const files = [
  { name: 'acta.pdf', mime: 'application/pdf', url: lila('acta.pdf'), folder: 'Informes' },
  { name: 't1.jpg', mime: 'image/jpeg', url: lila('t1.jpg'), thumbUrl: lila('.thumbs/t1.jpg'), folder: 'Fotos de obra' },
  { name: 't2.jpg', mime: 'image/jpeg', url: lila('t2.jpg') },
];
const online = vi.fn(async () => new Response(JSON.stringify({ files, drive_url: null }), { status: 200 }));
const offline = vi.fn(async () => {
  throw new TypeError('Failed to fetch');
});
const setOnLine = (value: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value });

async function seenOnline(): Promise<void> {
  vi.stubGlobal('fetch', online);
  const { unmount } = render(<ServiceDriveWeb target={target} service={service} chatId="chat-1" />);
  await screen.findByTestId('carpeta-Informes');
  await waitFor(async () => expect(await readKeptServiceAnswer(target, 'files', service.id)).not.toBeNull());
  unmount();
}

async function openedOffline(): Promise<void> {
  await seenOnline();
  setOnLine(false);
  vi.stubGlobal('fetch', offline);
  render(<ServiceDriveWeb target={target} service={service} chatId="chat-1" />);
  await screen.findByTestId('drive-sin-conexion');
}

beforeEach(() => localStorage.setItem('lilachat.perfil', JSON.stringify(PERSON)));
afterEach(async () => {
  vi.unstubAllGlobals();
  setOnLine(true);
  localStorage.removeItem('lilachat.perfil');
  await borrarBaseDe(PERSON.userId);
});

describe('the Drive opened again without a connection', () => {
  it('opens the kept list: folders, files, chips with their counts, and a small «Sin conexión» note', async () => {
    // Act
    await openedOffline();
    // Assert
    expect(screen.getByTestId('drive-sin-conexion')).toHaveTextContent(/^Sin conexión · datos guardados el /);
    expect(screen.getByTestId('carpeta-Informes')).toHaveTextContent('1 archivo');
    expect(screen.getByTestId('carpeta-Fotos de obra')).toBeInTheDocument();
    expect(screen.getByTestId('drive-tipo-all')).toHaveTextContent('3');
    expect(screen.queryByTestId('drive-fallo')).toBeNull();
  });

  it('online the note does not show: the kept copy is refreshed quietly', async () => {
    await seenOnline();
    vi.stubGlobal('fetch', online);
    render(<ServiceDriveWeb target={target} service={service} chatId="chat-1" />);
    await screen.findByTestId('carpeta-Informes');
    expect(screen.queryByTestId('drive-sin-conexion')).toBeNull();
  });

  it('«Subir» says it needs a connection instead of failing in silence', async () => {
    await openedOffline();
    fireEvent.click(screen.getByTestId('subir-al-drive'));
    fireEvent.click(screen.getByTestId('drive-galeria'));
    expect(await screen.findByText(DRIVE_UPLOAD_NEEDS_CONNECTION)).toBeInTheDocument();
    expect(offline).not.toHaveBeenCalledWith(expect.stringContaining('/reports/forms'), expect.anything());
  });

  it('a dropped file says it needs a connection too, and nothing is asked', async () => {
    await openedOffline();
    offline.mockClear();
    fireEvent.drop(screen.getByTestId('drive-servicio'), { dataTransfer: { files: [new File(['x'], 'nota.pdf', { type: 'application/pdf' })], types: ['Files'] } });
    expect(await screen.findByText(DRIVE_UPLOAD_NEEDS_CONNECTION)).toBeInTheDocument();
    expect(offline).not.toHaveBeenCalled();
  });

  it('a PDF never opened here says it opens when the connection is back', async () => {
    await openedOffline();
    fireEvent.click(screen.getByTestId('carpeta-Informes'));
    fireEvent.click(screen.getAllByTestId('archivo-drive')[0]!);
    expect(await screen.findByTestId('drive-aviso')).toHaveTextContent(DRIVE_OPEN_NEEDS_CONNECTION);
    expect(screen.queryByTestId('pdf-preparando')).toBeNull();
  });

  it('a photo the browser cannot show offline says the same; one it can show opens in the viewer', async () => {
    // Arrange: the browser has no copy of the first photo it is asked for, and has one of the next.
    let kept = false;
    vi.stubGlobal('Image', class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_url: string) {
        setTimeout(() => (kept ? this.onload?.() : this.onerror?.()), 0);
      }
    });
    await openedOffline();
    // Act
    fireEvent.click(screen.getByTestId('drive-tipo-photo'));
    fireEvent.click(screen.getAllByTestId('archivo-drive')[0]!);
    // Assert
    expect(await screen.findByTestId('drive-aviso')).toHaveTextContent(DRIVE_OPEN_NEEDS_CONNECTION);
    kept = true;
    fireEvent.click(screen.getAllByTestId('archivo-drive')[0]!);
    expect(await screen.findByTestId('visor-foto')).toBeInTheDocument();
  });
});

/** The Drive is a tab of the service: without the service's detail kept, offline there was no tab to open. */
describe('the service opened again without a connection', () => {
  const detail = { service: { id: 'srv-318', name: 'Pavimentación Av. Los Álamos', url: 'https://portal.constroad.com/s/318' }, orders: [], dispatches: [], reports: [], totals: { orders: 0, dispatches: 0, reports: 0 } };
  const answerOf = (url: string) => new Response(JSON.stringify(url.endsWith('/files') ? { files, drive_url: null } : { detail }), { status: 200 });

  it('opens from its kept detail, and the Drive tab opens its kept list', async () => {
    // Arrange: one visit with the connection, Drive included.
    vi.stubGlobal('fetch', vi.fn(async (url: string) => answerOf(url)));
    const first = render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney seesDrive onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-drive'));
    await screen.findByTestId('carpeta-Informes');
    await waitFor(async () => expect(await readKeptServiceAnswer(target, 'detail', service.id)).not.toBeNull());
    await waitFor(async () => expect(await readKeptServiceAnswer(target, 'files', service.id)).not.toBeNull());
    first.unmount();
    // Act: the connection is gone.
    setOnLine(false);
    vi.stubGlobal('fetch', offline);
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney seesDrive onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-drive'));
    // Assert
    expect(await screen.findByTestId('drive-sin-conexion')).toBeInTheDocument();
    expect(screen.getByTestId('carpeta-Informes')).toBeInTheDocument();
    expect(screen.queryByTestId('detalle-fallo')).toBeNull();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReportCopy, ReportPhotoTarget, SpaceClient } from '@lilachat/shared';
import { ReportChipWeb, ReportChipWebContext } from './ReportChipWeb';
import { ReportPhotoDialogWeb, ReportPlacesWeb } from './ReportPhotoDialogWeb';
import { drainReportPhotos, queueReportPhotos, readReportTargets, subscribeReportCopies, type ReportCopiesChange } from './reportPhotoStore';
import { SelectionBar } from '../seleccion/SelectionBar';
import type { MensajeEnPantalla } from '../types';

/** «Agregar al informe» on the web (José 23/12, prototype «foto del chat al informe»). */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const services = [{ id: 's41', name: 'Imprimación Av. Los Pinos', status: 'in_progress', stage_label: 'Obra' }] as SpaceClient['services'];
const client = { id: 'cli-1', chat_id: 'c1', name: 'Consorcio', services } as unknown as SpaceClient;
const copy: ReportCopy = { serviceId: 's41', reportId: 'r1', tramoId: 'control-1', label: 'Control de imprimación › Tramo 1', status: 'done', by: 'u1', at: '2026-12-22T14:20:00.000Z', photoId: 'f1' };
const photo = (seq: number, over: Partial<MensajeEnPantalla> = {}) => ({ chatId: 'c1', seq, clientKey: `k${seq}`, senderId: 'u1', kind: 'image', at: '2026-12-22T14:12:04.000Z', media: { mediaId: `i${seq}`, url: `/media/${seq}.jpg`, mime: 'image/jpeg', stamped: true }, ...over }) as MensajeEnPantalla;
const imprimacion: ReportPhotoTarget = { id: 'r1', type: 'CTL-IMP', title: 'Control de imprimación', day: '2026-12-22', photos: 6, tramos: [{ id: 'control-1', title: 'Tramo 1', summary: '0+000 a 0+050' }, { id: 'control-2', title: 'Tramo 2' }], tool: 'agregar_foto_de_informe' };
const area: ReportPhotoTarget = { id: 'r2', type: 'IAA', title: 'Área adicional', photos: 0, tramos: null, blocked: 'Todavía no recibe fotos del chat' };
const fresado: ReportPhotoTarget = { id: 'r3', type: 'FRE-PAV', title: 'Fresado de pavimento', photos: 0, tramos: [{ id: 't1', title: 'Tramo 1' }], tool: 'agregar_foto_de_parte', kinds: [{ id: 'ANTES', title: 'Foto antes' }, { id: 'DURANTE', title: 'Foto durante' }] };

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('the bubble says which report the photo is in', () => {
  it('names the report and the tramo; a click opens «En el informe»', () => {
    const open = vi.fn();
    render(<ReportChipWebContext.Provider value={{ open }}><ReportChipWeb mensaje={photo(3, { reportCopies: [copy] })} mio edge /></ReportChipWebContext.Provider>);
    expect(screen.getByText('Control de imprimación › Tramo 1')).toBeTruthy();
    fireEvent.click(screen.getByTestId('informe-chip-3'));
    expect(open).toHaveBeenCalledWith([3], null);
  });

  it('says nothing to who does not see the reports, nor for a photo in none', () => {
    const { container } = render(<ReportChipWeb mensaje={photo(3, { reportCopies: [copy] })} mio edge />);
    render(<ReportChipWebContext.Provider value={{ open: vi.fn() }}><ReportChipWeb mensaje={photo(4)} mio edge /></ReportChipWebContext.Provider>);
    expect(container.innerHTML).toBe('');
    expect(screen.queryByTestId('informe-chip-4')).toBeNull();
  });
});

describe('the selection bar', () => {
  it('the report icon pulses while the selection can be added; with a video it is off and says why', () => {
    const onAdd = vi.fn();
    const { rerender } = render(<SelectionBar count={2} onForward={vi.fn()} onClose={vi.fn()} report={{ addable: true, onAdd }} />);
    expect(screen.getByTestId('pulso-informe').className).toContain('obrix-report-pulse');
    fireEvent.click(screen.getByTestId('informe-seleccion'));
    expect(onAdd).toHaveBeenCalled();
    rerender(<SelectionBar count={2} onForward={vi.fn()} onClose={vi.fn()} report={{ addable: false, reason: 'Los videos no van al informe: solo fotos', onAdd: vi.fn() }} />);
    expect(screen.queryByTestId('pulso-informe')).toBeNull();
    expect(screen.getByTestId('informe-seleccion').getAttribute('aria-label')).toBe('Los videos no van al informe: solo fotos');
  });
});

describe('the dialog', () => {
  const draw = (items: MensajeEnPantalla[], targets: ReportPhotoTarget[], onAdd = vi.fn()) => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ targets })));
    render(<ReportPhotoDialogWeb items={items} client={client} target={{ jwt: 't', spaceId: 'w1', clientId: 'cli-1' }} memory={null} onClose={vi.fn()} onAdd={onAdd} />);
    return onAdd;
  };

  it('lists every draft, the area off with its reason; asks the tramo, then adds there with the description', async () => {
    const onAdd = draw([photo(3), photo(4)], [area, imprimacion]);
    await screen.findByTestId('informe-fila-r1');
    expect((screen.getByTestId('informe-fila-r2') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('informe-fila-r2').textContent).toContain('Todavía no recibe fotos del chat');
    expect(screen.getByTestId('informe-fila-r1').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('informe-por-que').textContent).toBe('Elige el tramo de la foto.');
    expect((screen.getByTestId('btn-agregar-informe') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('informe-tramo-control-1'));
    fireEvent.change(screen.getByTestId('informe-descripcion'), { target: { value: 'Bandeja 2' } });
    expect(screen.getByTestId('btn-agregar-informe').textContent).toBe('Agregar 2 fotos al Tramo 1');
    expect(screen.getByTestId('informe-datos').textContent).toContain('Ya tienen el sello de Obrix: van tal cual.');
    fireEvent.click(screen.getByTestId('btn-agregar-informe'));
    expect(onAdd).toHaveBeenCalledWith({ serviceId: 's41', target: imprimacion, tramoId: 'control-1', photoKind: null, description: 'Bandeja 2', seqs: [3, 4] });
  });

  it('a photo already in that tramo is not repeated', async () => {
    draw([photo(3, { reportCopies: [copy] })], [imprimacion]);
    fireEvent.click(await screen.findByTestId('informe-tramo-control-1'));
    expect(screen.getByTestId('btn-agregar-informe').textContent).toBe('Ya están en el informe');
    expect(screen.getByTestId('informe-datos').textContent).toContain('Ya está en este tramo: no se repite.');
  });

  it('a FRE-PAV tramo asks its moment', async () => {
    const onAdd = draw([photo(3)], [fresado]);
    await screen.findByTestId('informe-momento-DURANTE');
    expect(screen.getByTestId('informe-por-que').textContent).toBe('Elige el momento de la foto.');
    fireEvent.click(screen.getByTestId('informe-momento-DURANTE'));
    fireEvent.click(screen.getByTestId('btn-agregar-informe'));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ tramoId: 't1', photoKind: 'DURANTE' }));
  });

  it('«En el informe» opens the report or takes the photo out', () => {
    const onView = vi.fn();
    const onRemove = vi.fn();
    render(<ReportPlacesWeb items={[photo(3, { reportCopies: [copy] })]} canView onClose={vi.fn()} onView={onView} onRemove={onRemove} />);
    fireEvent.click(screen.getByTestId('informe-ver-r1'));
    fireEvent.click(screen.getByTestId('informe-quitar-r1'));
    expect(onView).toHaveBeenCalledWith(copy);
    expect(onRemove).toHaveBeenCalledWith(copy);
  });
});

describe('without signal', () => {
  it('paints «en cola», waits, and goes when the network is back', async () => {
    const changes: ReportCopiesChange[] = [];
    const stop = subscribeReportCopies((change) => changes.push(change));
    vi.stubGlobal('navigator', { onLine: false });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    queueReportPhotos({ spaceId: 'w1', clientId: 'cli-1', chatId: 'c1', request: { serviceId: 's41', reportId: 'r1', type: 'CTL-IMP', tramoId: 'control-1', seqs: [3], key: 'k1' }, label: copy.label, previous: { 3: [] }, jwt: 't', me: 'u1' });
    await waitFor(() => expect(changes[0]?.reportCopies[0]?.status).toBe('queued'));
    vi.stubGlobal('fetch', vi.fn(async () => json({ copies: [{ seq: 3, reportCopies: [{ ...copy, status: 'saving' }] }] }, 202)));
    await drainReportPhotos('t');
    expect(changes[changes.length - 1]?.reportCopies[0]?.status).toBe('saving');
    expect(JSON.parse(localStorage.getItem('obrix.reportPhoto.queue') ?? '[]')).toEqual([]);
    stop();
  });

  it('the dialog\'s reports are the ones kept from the last time', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ targets: [imprimacion] })));
    await readReportTargets({ jwt: 't', spaceId: 'w1', clientId: 'cli-1' }, 's41');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const kept = await readReportTargets({ jwt: 't', spaceId: 'w1', clientId: 'cli-1' }, 's41');
    expect(kept).toMatchObject({ ok: true, targets: [imprimacion], keptAt: expect.any(String) });
  });
});

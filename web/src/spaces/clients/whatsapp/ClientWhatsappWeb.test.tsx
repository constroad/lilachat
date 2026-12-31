import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConversacionContext, type ContextoDeLaConversacion } from '../../../chat/contextoDeLaConversacion';
import { MenuDelMensaje } from '../../../chat/MenuDelMensaje';
import type { ChatSummary, MensajeEnPantalla } from '../../../chat/types';
import { ClientWhatsappTab, WhatsappOfferBanner } from './ClientWhatsappWeb';
import { useClientWhatsapp, type ClientWhatsappView } from './clientWhatsappStore';
import { useWhatsappAsk } from './useWhatsappAsk';
import { WhatsappMarkChip, WhatsappMarksContext } from './WhatsappMarkChipWeb';
import { crearColaDeArchivos } from '../../../chat/colaDeArchivos';

/** José 23/12 (approved prototype): the banner, the pill, the bubble's chip, the menu item and the «WhatsApp» tab. */
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
const GROUP = { id: '120363000000000001@g.us', name: 'Recapeo · Constroad' };
const OWN = { id: '120363000000000002@g.us', name: 'Aucallama · cliente' };
const AT = new Date().toISOString();
const media = (seq: number, mime: string): MensajeEnPantalla => ({ chatId: 'c1', seq, senderId: 'ana', clientKey: `k${seq}`, kind: mime.startsWith('video/') ? 'video' : 'image', media: { mediaId: `m${seq}`, url: `https://storage.test/${seq}`, thumbUrl: `https://storage.test/${seq}-t.jpg`, mime }, at: AT });
const photo = (seq: number) => media(seq, 'image/jpeg');
const video = (seq: number) => media(seq, 'video/mp4');
const pdf = (seq: number): MensajeEnPantalla => ({ ...media(seq, 'application/pdf'), kind: 'file', media: { mediaId: `m${seq}`, url: `https://storage.test/${seq}`, mime: 'application/pdf', fileName: 'Valorización 3.pdf' } });
const MESSAGES = [photo(1), video(2), photo(3), photo(4)];
const view = (over: Partial<ClientWhatsappView> = {}): ClientWhatsappView => ({
  choices: [{ key: OWN.id, group: OWN, serviceId: 'srv-320', label: 'Aucallama' }, { key: GROUP.id, group: GROUP, label: 'Grupo del cliente' }],
  default_key: GROUP.id,
  can_write: true,
  offer: { seqs: [1, 2], photos: 1, videos: 1, files: 0 },
  pending: null,
  marks: [],
  log: [],
  ...over,
});
const reply = (status: number, body: object) => vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
type FetchMock = ReturnType<typeof reply>;
const bodies = (mock: FetchMock) => mock.mock.calls.map((call) => JSON.parse(String(call[1]?.body)));
const reload = vi.fn();
type Upload = Parameters<Parameters<typeof crearColaDeArchivos>[0]['subir']>[0];
type UploadAnswer = Awaited<ReturnType<Parameters<typeof crearColaDeArchivos>[0]['subir']>>;
/** The chat's own file queue with a fake upload: what the tab's box sends lands here. */
function testQueue(answer: (upload: Upload) => UploadAnswer = () => ({ ok: true })) {
  const sent: Upload[] = [];
  let made = 0;
  const queue = crearColaDeArchivos({ subir: async (upload) => (sent.push(upload), answer(upload)), preparar: async (file) => ({ archivo: file, nombre: file.name, mime: file.type }), crearVista: () => null, revocarVista: () => undefined, uuid: () => `u${(made += 1)}`, ahora: () => AT });
  return { queue, sent };
}

function Banner(props: { view: ClientWhatsappView; chatId?: string; messages?: MensajeEnPantalla[] }) {
  const ask = useWhatsappAsk({ view: props.view, target, chatId: props.chatId ?? 'c1', messages: props.messages ?? MESSAGES, reload });
  return (
    <>
      <button type="button" data-testid="abrir" onClick={() => ask.open([1, 2])} />
      <WhatsappOfferBanner ask={ask} />
      <p data-testid="aviso">{ask.notice}</p>
    </>
  );
}
const question = () => screen.getByTestId('banner-whatsapp').textContent;
const openDialog = () => fireEvent.click(screen.getByTestId('abrir'));

describe('WhatsappOfferBanner', () => {
  it('the server offer opens nothing by itself: only an admin opening some does (José 23/12, «quita el banner»)', () => {
    render(<Banner view={view()} />);
    expect(screen.queryByTestId('banner-whatsapp')).toBeNull();
    openDialog();
    expect(screen.getByRole('dialog', { name: 'Enviar al grupo de WhatsApp' })).toBeInTheDocument();
  });

  it('asks about the picked ones only: a thumbnail toggles, and none picked cannot send', () => {
    render(<Banner view={view()} />);
    openDialog();
    expect(question()).toContain('¿Enviamos estos 2 archivos al grupo de WhatsApp con el cliente «Recapeo · Constroad»?');
    expect(question()).toContain('Toca una miniatura para dejarla fuera');
    fireEvent.click(screen.getByTestId('banner-whatsapp-miniatura-2'));
    expect(screen.getByTestId('banner-whatsapp-miniatura-2')).toHaveAttribute('aria-pressed', 'false');
    expect(question()).toContain('¿Enviamos esta foto al grupo');
    expect(screen.getByTestId('banner-whatsapp-si').textContent).toBe('Enviar 1');
    fireEvent.click(screen.getByTestId('banner-whatsapp-miniatura-1'));
    expect(question()).toContain('Elige al menos una');
    expect(screen.getByTestId('banner-whatsapp-si')).toBeDisabled();
    fireEvent.click(screen.getByTestId('banner-whatsapp-miniatura-2'));
    expect(question()).toContain('¿Enviamos este video al grupo');
  });

  it('«Cancelar» or a tap outside closes it and records nothing', () => {
    const fetchMock = reply(200, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<Banner view={view()} />);
    openDialog();
    fireEvent.click(screen.getByTestId('banner-whatsapp-no'));
    expect(screen.queryByTestId('banner-whatsapp')).toBeNull();
    openDialog();
    fireEvent.click(screen.getByTestId('fondo-whatsapp'));
    expect(screen.queryByTestId('banner-whatsapp')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('«Enviar» posts nothing for 5 s, then the picked ones with the message and the group, and the rest wait', async () => {
    vi.useFakeTimers();
    const fetchMock = reply(202, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<Banner view={view()} />);
    openDialog();
    fireEvent.click(screen.getByTestId('banner-whatsapp-miniatura-2'));
    fireEvent.click(screen.getByTestId('banner-whatsapp-agregar-mensaje'));
    fireEvent.change(screen.getByTestId('banner-whatsapp-mensaje'), { target: { value: '  Avance del tramo 2  ' } });
    expect(screen.getByTestId('banner-whatsapp').textContent).toContain('22/1000');
    fireEvent.click(screen.getByTestId('banner-whatsapp-grupo'));
    fireEvent.click(screen.getByTestId(`banner-whatsapp-grupo-${OWN.id}`));
    expect(question()).toContain('«Aucallama · cliente»');
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    expect(screen.getByTestId('banner-whatsapp').textContent).toContain('Enviando 1 a «Aucallama · cliente»');
    expect(screen.getByTestId('banner-whatsapp-deshacer')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(4999));
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1));
    expect(bodies(fetchMock)).toEqual([
      { seqs: [1], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320', message: 'Avance del tramo 2' },
      { seqs: [2], answer: 'later' },
    ]);
    await act(async () => undefined);
    expect(screen.getByTestId('aviso').textContent).toBe('Enviado a «Aucallama · cliente»');
  });

  it('«Deshacer» sends nothing: all of them wait', async () => {
    vi.useFakeTimers();
    const fetchMock = reply(200, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<Banner view={view()} />);
    openDialog();
    fireEvent.click(screen.getByTestId('banner-whatsapp-miniatura-2'));
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    await act(async () => vi.advanceTimersByTime(2000));
    fireEvent.click(screen.getByTestId('banner-whatsapp-deshacer'));
    expect(screen.getByTestId('aviso').textContent).toBe('No se envió nada: quedan pendientes');
    await act(async () => vi.advanceTimersByTime(6000));
    expect(bodies(fetchMock)).toEqual([{ seqs: [1, 2], answer: 'later' }]);
  });

  it('leaving the chat during the 5 s sends right away: only «Deshacer» calls it off (José 25/12)', async () => {
    vi.useFakeTimers();
    const fetchMock = reply(202, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const { unmount } = render(<Banner view={view()} />);
    openDialog();
    fireEvent.click(screen.getByTestId('banner-whatsapp-miniatura-2'));
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    await act(async () => vi.advanceTimersByTime(1000));
    unmount();
    expect(bodies(fetchMock)).toEqual([{ seqs: [1], answer: 'send', groupKey: GROUP.id }]);
    await act(async () => vi.advanceTimersByTime(6000));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies(fetchMock)[1]).toEqual({ seqs: [2], answer: 'later' });
  });

  it('a refused send comes back with why and «Reintentar»', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', reply(502, { message: 'Portal no respondió.' }));
    render(<Banner view={view()} />);
    openDialog();
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    await act(async () => vi.advanceTimersByTime(5000));
    await act(async () => undefined);
    expect(screen.getByTestId('banner-whatsapp-error').textContent).toContain('Portal no respondió.');
    expect(screen.getByTestId('banner-whatsapp-si').textContent).toBe('Reintentar');
  });
});

describe('WhatsappMarkChip', () => {
  const marks = new Map([
    [1, { seq: 1, status: 'sent' as const, group: GROUP.name }],
    [2, { seq: 2, status: 'later' as const }],
    [3, { seq: 3, status: 'sent' as const, group: GROUP.name }],
  ]);
  const withMarks = (node: ReactNode) => render(<WhatsappMarksContext.Provider value={{ marks, groupName: OWN.name, offerFor: () => undefined }}>{node}</WhatsappMarksContext.Provider>);

  it('a sent photo is in the group, one left for later waits', () => {
    withMarks(<><WhatsappMarkChip mensaje={photo(1)} mio={false} edge /><WhatsappMarkChip mensaje={video(2)} mio={false} edge /><WhatsappMarkChip mensaje={photo(4)} mio={false} edge /></>);
    expect(screen.getByTestId('whatsapp-marca-1').textContent).toBe('En el grupo · Recapeo · Constroad');
    expect(screen.getByTestId('whatsapp-marca-2').textContent).toBe('Sin enviar al grupo');
    expect(screen.queryByTestId('whatsapp-marca-4')).toBeNull();
  });

  it('an album counts its own; nothing without the context (not an admin)', () => {
    withMarks(<WhatsappMarkChip mensaje={photo(1)} album={[photo(1), video(2), photo(3)]} mio edge />);
    expect(screen.getByTestId('whatsapp-marca-1').textContent).toBe('2 en el grupo · Recapeo · Constroad1 sin enviar al grupo');
    render(<WhatsappMarkChip mensaje={photo(3)} mio edge />);
    expect(screen.getAllByTestId(/whatsapp-marca-/)).toHaveLength(1);
  });
});

describe('«Enviar al grupo de WhatsApp» in the message menu', () => {
  const chat: ChatSummary = { id: 'c1', kind: 'group', name: 'CVS', memberIds: ['yo', 'ana'], lastSeq: 4, unread: 0, lastMessage: null, othersReadSeq: 0, othersDeliveredSeq: 0, workspaceId: 's1' };
  const context: ContextoDeLaConversacion = { yo: 'yo', jwt: 'j', chat, detalle: null, nombres: new Map(), citado: () => undefined, onAccion: vi.fn(), onVerFoto: vi.fn(), puedeFijar: false, fijados: new Set() };

  function MenuWith(props: { message: MensajeEnPantalla; view: ClientWhatsappView | null; admin: boolean }) {
    const ask = useWhatsappAsk({ view: props.view, target, chatId: 'c-menu', messages: [props.message], reload });
    const marks = props.admin ? { marks: ask.marks, groupName: GROUP.name, offerFor: ask.offerFor } : null;
    return (
      <WhatsappMarksContext.Provider value={marks}>
        <ConversacionContext.Provider value={context}>
          <MenuDelMensaje mensaje={props.message} mio={false} />
        </ConversacionContext.Provider>
        <WhatsappOfferBanner ask={ask} />
      </WhatsappMarksContext.Provider>
    );
  }
  const openMenu = async (key: string) => {
    screen.getByTestId(`menu-${key}`).focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByTestId('accion-responder');
  };

  it('a photo not in the group yet offers it and opens the banner with it', async () => {
    render(<MenuWith message={photo(3)} view={view({ offer: null })} admin />);
    await openMenu('k3');
    await userEvent.click(screen.getByTestId('btn-enviar-al-grupo'));
    expect(screen.getByTestId('banner-whatsapp-miniatura-3')).toBeInTheDocument();
  });

  it('a photo with its text opens the banner with that text written (José 26/12: «Primer volquete» did not go)', async () => {
    // Arrange
    render(<MenuWith message={{ ...photo(3), body: 'Primer volquete' }} view={view({ offer: null })} admin />);
    await openMenu('k3');
    // Act
    await userEvent.click(screen.getByTestId('btn-enviar-al-grupo'));
    // Assert
    expect((screen.getByTestId('banner-whatsapp-mensaje') as HTMLTextAreaElement).value).toBe('Primer volquete');
  });

  it('a PDF offers it too, asks about «este archivo» and shows its type and name (José 23/12, «para PDF y otros archivos»)', async () => {
    render(<MenuWith message={pdf(6)} view={view({ offer: null })} admin />);
    await openMenu('k6');
    await userEvent.click(screen.getByTestId('btn-enviar-al-grupo'));
    expect(question()).toContain('¿Enviamos este archivo al grupo de WhatsApp');
    const tile = screen.getByTestId('banner-whatsapp-miniatura-6');
    expect(tile.textContent).toContain('PDF');
    expect(tile).toHaveAttribute('aria-label', 'Archivo 1: Valorización 3.pdf');
  });

  it('a page never offers it', async () => {
    const page: MensajeEnPantalla = { ...pdf(7), media: { mediaId: 'm7', url: 'https://storage.test/7', mime: 'text/html', fileName: 'a.html' } };
    render(<MenuWith message={page} view={view({ offer: null })} admin />);
    await openMenu('k7');
    expect(screen.queryByTestId('btn-enviar-al-grupo')).toBeNull();
  });

  it('not when it is already there, not on a text, not for who is not an admin', async () => {
    const { unmount } = render(<MenuWith message={photo(3)} view={view({ offer: null, marks: [{ seq: 3, status: 'sent' }] })} admin />);
    await openMenu('k3');
    expect(screen.queryByTestId('btn-enviar-al-grupo')).toBeNull();
    unmount();
    const text: MensajeEnPantalla = { chatId: 'c1', seq: 5, senderId: 'ana', clientKey: 'k5', kind: 'text', body: 'Hola', at: AT };
    const second = render(<MenuWith message={text} view={view({ offer: null })} admin />);
    await openMenu('k5');
    expect(screen.queryByTestId('btn-enviar-al-grupo')).toBeNull();
    second.unmount();
    render(<MenuWith message={photo(3)} view={null} admin={false} />);
    await openMenu('k3');
    expect(screen.queryByTestId('btn-enviar-al-grupo')).toBeNull();
  });
});

describe('ClientWhatsappTab', () => {
  // jsdom has no blob addresses: the waiting thumbnails ask for one.
  Object.assign(URL, { createObjectURL: () => 'blob:local', revokeObjectURL: () => undefined });
  const bySeq = new Map(MESSAGES.map((one) => [one.seq, one] as const));
  const log: ClientWhatsappView['log'] = [
    { id: 'e1', kind: 'files', text: 'Avance del día', files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'video' }], group: GROUP.name, by: 'José', status: 'sent', at: '2026-12-23T15:00:00.000Z' },
    { id: 'e2', kind: 'text', text: 'Mañana empezamos', files: [], group: GROUP.name, by: 'José', status: 'failed', message: 'Portal no respondió.', at: '2026-12-23T15:05:00.000Z' },
  ];
  const tab = (over: Partial<ClientWhatsappView>, props: { onChanged?: () => void; onSendPending?: (seqs: number[], message?: string) => void; queue?: ReturnType<typeof testQueue>['queue'] } = {}) => <ClientWhatsappTab view={view(over)} target={target} chatId="c1" queue={props.queue ?? testQueue().queue} bySeq={bySeq} onChanged={props.onChanged ?? vi.fn()} onSendPending={props.onSendPending ?? vi.fn()} />;

  it('a group video or photo opens in the chat\'s viewer, swiping among the group\'s, never in a new tab (José 25/12)', async () => {
    const opened = vi.fn();
    vi.stubGlobal('open', opened);
    const group = {
      people: [],
      messages: [
        { id: 'g1', group: GROUP.name, at: '2026-12-25T15:00:00.000Z', author: 'jeremychristianrejanopena', kind: 'image', media: { url: 'https://storage.test/g1.jpg', mime: 'image/jpeg' } },
        { id: 'g2', group: GROUP.name, at: '2026-12-25T15:01:00.000Z', author: 'jeremychristianrejanopena', kind: 'video', media: { url: 'https://storage.test/g2', thumbUrl: 'https://storage.test/g2-t.jpg' } },
      ],
    };
    render(tab({ group }));
    await userEvent.click(screen.getByTestId('whatsapp-abrir-g2'));
    expect(screen.getByTestId('visor-fotos')).toBeInTheDocument();
    expect(screen.getByTestId('visor-posicion').textContent).toContain('2');
    expect(opened).not.toHaveBeenCalled();
  });

  it('a CAD plan of the group gets its card, whose «Ver como PDF» opens the tab\'s PDF, posted nowhere (José 29/12)', async () => {
    // Arrange
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetchMock);
    const group = {
      people: [],
      messages: [
        { id: '65b2', group: GROUP.name, at: '2026-12-29T15:00:00.000Z', author: 'Ing. Pérez', kind: 'file', media: { url: 'https://storage.test/planta.dwg', mime: 'application/octet-stream', fileName: 'Planta típica.dwg' } },
        { id: '65b3', group: GROUP.name, at: '2026-12-29T15:01:00.000Z', author: 'Ing. Pérez', kind: 'file', media: { url: 'https://storage.test/v.pdf', mime: 'application/pdf', fileName: 'Valorización.pdf' } },
      ],
    };
    render(tab({ group }));
    // Act
    await userEvent.click(screen.getByTestId('plano-tarjeta-pdf-65b2'));
    // Assert
    expect(screen.getByTestId('plano-tarjeta-pdf-65b2')).toHaveTextContent('Ver como PDF');
    // Design A (José 30/12): no note under the card; «Ver como PDF» already says it is only seen.
    expect(screen.queryByText('El PDF solo se ve aquí: no se envía al grupo.')).toBeNull();
    expect(screen.queryByTestId('whatsapp-pdf-65b2')).toBeNull();
    expect(screen.queryByTestId('whatsapp-pdf-65b3')).toBeNull();
    expect(screen.getByTestId('visor-archivo-subtitulo')).toHaveTextContent('Preparando el documento…');
    expect(fetchMock).toHaveBeenCalledWith('/api/workspaces/s1/clients/cli-cvs/whatsapp/files/65b2/pdf', { headers: { Authorization: 'Bearer jwt' } });
    expect(fetchMock).toHaveBeenCalledWith('/api/workspaces/s1/clients/cli-cvs/whatsapp/files/65b2/plan-thumb', { headers: { Authorization: 'Bearer jwt' } });
  });

  it('tapping a plan of the group opens the plan viewer; one the server could not draw offers the original (José 29/12)', async () => {
    // Arrange
    const fetchMock = vi.fn(async () => new Response('{}', { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);
    const group = { people: [], messages: [{ id: '65b2', group: GROUP.name, at: '2026-12-29T15:00:00.000Z', author: 'Ing. Pérez', kind: 'file' as const, media: { url: 'https://storage.test/planta.dxf', fileName: 'Planta.dxf' } }] };
    render(tab({ group }));
    // Act
    await userEvent.click(screen.getByTestId('plano-tarjeta-ver-65b2'));
    // Assert
    expect(await screen.findByTestId('plano-error')).toHaveTextContent('No se pudo abrir este plano aquí. Ábrelo con otra app.');
    expect(screen.getByTestId('plano-abrir-afuera')).toHaveTextContent('Descargar el original');
    expect(fetchMock).toHaveBeenCalledWith('/api/workspaces/s1/clients/cli-cvs/whatsapp/files/65b2/plan', { headers: { Authorization: 'Bearer jwt' } });
  });

  it('photos and a PDF wait in the box and go through the chat\'s queue with the typed text, to the chosen group (José 24/12)', async () => {
    const fetchMock = reply(200, {});
    vi.stubGlobal('fetch', fetchMock);
    const { queue, sent } = testQueue();
    render(tab({}, { queue }));
    const picked = [new File(['a'], 'obra.jpg', { type: 'image/jpeg' }), new File(['b'], 'obra-2.jpg', { type: 'image/jpeg' }), new File(['c'], 'Valorización 3.pdf', { type: 'application/pdf' })];
    await userEvent.upload(screen.getByTestId('whatsapp-archivo'), picked);
    expect(screen.getAllByTestId('adjunto-en-espera')).toHaveLength(3);
    fireEvent.change(screen.getByTestId('whatsapp-texto'), { target: { value: ' Avance km 3 ' } });
    fireEvent.click(screen.getByTestId('whatsapp-enviar'));
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent.map((one) => [one.nombre, one.caption ?? null])).toEqual([['obra.jpg', 'Avance km 3'], ['obra-2.jpg', null], ['Valorización 3.pdf', null]]);
    expect(sent.map((one) => one.whatsapp)).toEqual(Array(3).fill({ groupKey: GROUP.id, batch: sent[0]!.whatsapp!.batch, total: 3 }));
    // The two photos are one album in the channel too; the document is not.
    expect(sent[0]!.albumId).toBeTruthy();
    expect(sent[1]!.albumId).toBe(sent[0]!.albumId);
    expect(sent[2]!.albumId).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId('adjunto-en-espera')).toHaveLength(0);
    expect((screen.getByTestId('whatsapp-texto') as HTMLTextAreaElement).value).toBe('');
  });

  it('what is still going up is its own bubble; a refused file says why and offers «Reintentar» (José 24/12)', async () => {
    const { queue } = testQueue(() => ({ ok: false, message: 'El archivo pesa más de 10 MB.', reintentable: false }));
    render(tab({}, { queue }));
    await userEvent.upload(screen.getByTestId('whatsapp-archivo'), [new File(['a'], 'obra.jpg', { type: 'image/jpeg' })]);
    fireEvent.click(screen.getByTestId('whatsapp-enviar'));
    const bubble = await screen.findByTestId('whatsapp-subiendo');
    await waitFor(() => expect(bubble.textContent).toContain('El archivo pesa más de 10 MB.'));
    expect(screen.getByTestId('whatsapp-subida-reintentar')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('whatsapp-subida-quitar'));
    await waitFor(() => expect(screen.queryByTestId('whatsapp-subiendo')).toBeNull());
  });

  it('shows the group, what went (thumbnails and their message) and an admin writes to the chosen group', async () => {
    const fetchMock = reply(200, { entry: {} });
    vi.stubGlobal('fetch', fetchMock);
    const onChanged = vi.fn();
    render(tab({ log }, { onChanged }));
    expect(screen.getByTestId('pestana-whatsapp').textContent).toContain('Grupo de WhatsApp del cliente · aquí queda lo que Obrix le envía');
    const files = screen.getByTestId('whatsapp-entrada-e1');
    expect(files.querySelectorAll('img')).toHaveLength(2);
    expect(files.querySelector('[role="group"]')).toHaveAttribute('aria-label', '1 foto · 1 video');
    expect(files.textContent).toContain('Avance del día');
    expect(screen.getByTestId('whatsapp-entrada-e2').textContent).toContain('Portal no respondió.');
    fireEvent.change(screen.getByTestId('whatsapp-texto'), { target: { value: '  Llegamos 7 a. m.  ' } });
    fireEvent.keyDown(screen.getByTestId('whatsapp-texto'), { key: 'Enter' });
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/whatsapp/messages');
    expect(bodies(fetchMock)).toEqual([{ text: 'Llegamos 7 a. m.', groupKey: GROUP.id }]);
    expect((screen.getByTestId('whatsapp-texto') as HTMLTextAreaElement).value).toBe('');
  });

  it('a document that went shows its type, also when the chat has not loaded it', () => {
    const files = [{ id: 'e3', kind: 'files' as const, files: [{ seq: 1, kind: 'image' }, { seq: 60, kind: 'file' }], group: GROUP.name, by: 'José', status: 'sent' as const, at: '2026-12-23T15:00:00.000Z' }];
    render(tab({ log: files }));
    const entry = screen.getByTestId('whatsapp-entrada-e3');
    expect(entry.querySelector('[role="group"]')).toHaveAttribute('aria-label', '1 foto · 1 archivo');
    expect(entry.textContent).toContain('Archivo');
  });

  it('the tab draws a bot photo that went from its own picture', () => {
    // Arrange
    const sent = [{ id: 'e9', kind: 'files' as const, files: [{ seq: 9, kind: 'image', file: 0, thumbUrl: 'https://lila.constroad.com/files/c/drive/foto-1-t.jpg' }], group: GROUP.name, by: 'José', status: 'sent' as const, at: '2026-12-25T15:00:00.000Z' }];
    // Act
    render(tab({ log: sent }));
    // Assert
    expect(screen.getByTestId('whatsapp-entrada-e9').querySelector('img')).toHaveAttribute('src', 'https://lila.constroad.com/files/c/drive/foto-1-t.jpg');
  });

  it('what waits has its card, and its «Enviar» goes to the chat with them', () => {
    const onSendPending = vi.fn();
    render(tab({ pending: { seqs: [3, 4], photos: 2, videos: 0, files: 0 } }, { onSendPending }));
    expect(screen.getByTestId('whatsapp-pendientes').textContent).toContain('2 del chat sin enviar');
    expect(screen.queryByTestId('whatsapp-vacio')).toBeNull();
    fireEvent.click(screen.getByTestId('whatsapp-pendientes-enviar'));
    expect(onSendPending).toHaveBeenCalledWith([3, 4]);
  });

  it('a send that failed offers «Enviar de nuevo» with what did not reach the group (José 24/12)', () => {
    const onSendPending = vi.fn();
    const failed = { id: 'e4', kind: 'files' as const, text: 'Fin 2do volquete', files: [{ seq: 3, kind: 'image' }, { seq: 4, kind: 'image' }], group: GROUP.name, by: 'J zamora', status: 'failed' as const, message: 'No llegó al grupo de WhatsApp. Envíala de nuevo.', at: '2026-12-23T17:17:00.000Z' };
    render(tab({ log: [log[0]!, failed], marks: [{ seq: 4, status: 'sent', group: GROUP.name }] }, { onSendPending }));
    expect(screen.queryByTestId('whatsapp-reintentar-e1')).toBeNull();
    expect(screen.queryByTestId('whatsapp-reintentar-e2')).toBeNull();
    fireEvent.click(screen.getByTestId('whatsapp-reintentar-e4'));
    // José 26/12: the line's message goes with them, or only the video reached the group.
    expect(onSendPending).toHaveBeenCalledWith([3], 'Fin 2do volquete');
  });

  it('a bot video that failed goes again by its own request: that place, its message, the same group (José 25/12, seq 431)', async () => {
    // Arrange
    const fetchMock = reply(202, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const onSendPending = vi.fn();
    const onChanged = vi.fn();
    const bot = { id: 'e431', kind: 'files' as const, text: 'Material suelto', files: [{ seq: 431, kind: 'video', file: 0, thumbUrl: 'https://lila.constroad.com/files/c/drive/v-t.jpg' }], group: OWN.name, groupKey: OWN.id, by: 'José', status: 'failed' as const, message: 'Portal no respondió.', at: '2026-12-25T21:28:00.000Z' };
    render(tab({ log: [bot] }, { onSendPending, onChanged }));
    // Act
    fireEvent.click(screen.getByTestId('whatsapp-reintentar-e431'));
    // Assert
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(onSendPending).not.toHaveBeenCalled();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/whatsapp/forward');
    expect(bodies(fetchMock)).toEqual([{ seqs: [431], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320', message: 'Material suelto', file: 0 }]);
  });

  it('a refused bot retry says why under its line; once that place went, there is no «Enviar de nuevo»', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply(409, { error: 'already_sent', message: 'Ya está en el grupo.' }));
    const bot = { id: 'e431', kind: 'files' as const, files: [{ seq: 431, kind: 'video', file: 0 }], group: OWN.name, groupKey: OWN.id, by: 'José', status: 'failed' as const, message: 'Portal no respondió.', at: '2026-12-25T21:28:00.000Z' };
    const { rerender } = render(tab({ log: [bot] }));
    // Act
    fireEvent.click(screen.getByTestId('whatsapp-reintentar-e431'));
    // Assert
    expect((await screen.findByTestId('whatsapp-reintento-error-e431')).textContent).toBe('Ya está en el grupo.');
    rerender(tab({ log: [bot, { ...bot, id: 'e432', status: 'sent', at: '2026-12-25T21:40:00.000Z' }] }));
    expect(screen.queryByTestId('whatsapp-reintentar-e431')).toBeNull();
  });

  it('what the group wrote goes on the left, between what Obrix sent, with who wrote it, and the header says it is read (José 24/12)', () => {
    const group = {
      messages: [
        { id: 'g1', group: GROUP.name, at: '2026-12-23T14:00:00.000Z', author: 'Ing. Pérez', phone: '51911222333', kind: 'text', text: 'Llegó el volquete' },
        { id: 'g2', group: GROUP.name, at: '2026-12-23T16:00:00.000Z', author: 'Rosa', kind: 'image', media: { mediaId: 'x', url: 'https://storage.test/g2.jpg', thumbUrl: 'https://storage.test/g2-t.jpg', mime: 'image/jpeg' } },
      ],
      people: [{ name: 'Rosa' }, { name: 'Ing. Pérez', phone: '51911222333' }],
    };
    render(tab({ log, group }));
    expect(screen.getByTestId('pestana-whatsapp').textContent).toContain('Grupo de WhatsApp del cliente · lo que escriben ahí llega aquí');
    expect(screen.getByTestId('whatsapp-personas').textContent).toBe('Escriben: Rosa, Ing. Pérez');
    const order = [...screen.getByTestId('pestana-whatsapp').querySelectorAll('[data-testid^="whatsapp-entrada-"], [data-testid^="whatsapp-grupo-"]')].map((one) => one.getAttribute('data-testid'));
    expect(order).toEqual(['whatsapp-grupo-g1', 'whatsapp-entrada-e1', 'whatsapp-entrada-e2', 'whatsapp-grupo-g2']);
    expect(screen.getByTestId('whatsapp-grupo-g1').textContent).toContain('Ing. Pérez');
    expect(screen.getByTestId('whatsapp-grupo-g1').textContent).toContain('Llegó el volquete');
    expect(screen.getByTestId('whatsapp-grupo-g2').querySelector('img')?.getAttribute('src')).toBe('https://storage.test/g2-t.jpg');
  });

  it('a refusal stays under the box; empty, it says what goes there; a member only reads', async () => {
    vi.stubGlobal('fetch', reply(502, { error: 'not_sent', message: 'Solo un administrador del espacio…' }));
    const { rerender } = render(tab({}));
    expect(screen.getByTestId('whatsapp-vacio').textContent).toBe('Aquí queda lo que se envía al grupo de WhatsApp del cliente.');
    fireEvent.change(screen.getByTestId('whatsapp-texto'), { target: { value: 'Hola' } });
    fireEvent.click(screen.getByTestId('whatsapp-enviar'));
    expect((await screen.findByTestId('whatsapp-error')).textContent).toBe('Solo un administrador del espacio…');
    rerender(tab({ can_write: false }));
    expect(screen.queryByTestId('whatsapp-texto')).toBeNull();
    expect(screen.getByTestId('whatsapp-solo-admins')).toBeInTheDocument();
  });
});

describe('the tab\'s thumbnails of photos the chat has not loaded (José 24/12: empty grey squares)', () => {
  it('useWhatsappAsk draws them from the GET\'s thumbs; what the chat has wins', () => {
    const old = { ...photo(224), media: { mediaId: 'm224', url: 'https://storage.test/224', thumbUrl: 'https://storage.test/224-t.jpg', mime: 'image/jpeg' } };
    const { result } = renderHook(() => useWhatsappAsk({ view: view({ thumbs: [old, { ...photo(1), clientKey: 'server-copy' }] }), target, chatId: 'c1', messages: MESSAGES, reload }));
    expect(result.current.bySeq.get(224)?.media?.thumbUrl).toBe('https://storage.test/224-t.jpg');
    expect(result.current.bySeq.get(1)?.clientKey).toBe('k1');
  });
  it('the pending card shows each one as a picture, not an empty square', () => {
    function Tab() {
      const ask = useWhatsappAsk({ view: view({ pending: { seqs: [210, 211], photos: 2, videos: 0, files: 0 }, thumbs: [photo(210), photo(211)] }), target, chatId: 'c1', messages: MESSAGES, reload });
      return <ClientWhatsappTab view={view({ pending: { seqs: [210, 211], photos: 2, videos: 0, files: 0 } })} target={target} chatId="c1" queue={testQueue().queue} bySeq={ask.bySeq} onChanged={vi.fn()} onSendPending={vi.fn()} />;
    }
    render(<Tab />);
    const sources = [...screen.getByTestId('whatsapp-pendientes').querySelectorAll('img')].map((one) => one.getAttribute('src'));
    expect(sources).toEqual(['https://storage.test/210-t.jpg', 'https://storage.test/211-t.jpg']);
  });
});

describe('useClientWhatsapp', () => {
  it('any answer but OK (403 for who is not an admin) is no view', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(view()), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useClientWhatsapp(target, 'c1', undefined));
    await waitFor(() => expect(result.current.view?.default_key).toBe(GROUP.id));
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 }));
    await act(async () => result.current.reload());
    expect(result.current.view).toBeNull();
  });
});

const BOT_PHOTO = { url: 'https://lila.constroad.com/files/c/drive/foto-1.jpg', thumbUrl: 'https://lila.constroad.com/files/c/drive/foto-1-t.jpg', mime: 'image/jpeg', name: 'foto-1.jpg' };
const BOT_VIDEO = { url: 'https://lila.constroad.com/files/c/drive/video-2.mp4', thumbUrl: 'https://lila.constroad.com/files/c/drive/video-2.jpg', mime: 'video/mp4', name: 'video-2.mp4' };
const observation: MensajeEnPantalla = { chatId: 'c1', seq: 9, senderId: 'portal', clientKey: 'k9', kind: 'text', body: 'OBSERVACIÓN', card: { kicker: 'OBSERVACIÓN', title: 'Fisura en la losa', fields: [{ label: 'Ubicación', value: 'Eje 3' }] }, files: [BOT_PHOTO, BOT_VIDEO], at: AT } as MensajeEnPantalla;

function BotFileBanner(props: { view: ClientWhatsappView }) {
  const ask = useWhatsappAsk({ view: props.view, target, chatId: 'c1', messages: [...MESSAGES, observation], reload });
  return (
    <>
      <button type="button" data-testid="abrir-video" onClick={() => ask.openBotFile({ seq: 9, place: 1, file: BOT_VIDEO, caption: 'Fisura en la losa\nUbicación: Eje 3' })} />
      <WhatsappOfferBanner ask={ask} />
      <p data-testid="aviso">{ask.notice}</p>
    </>
  );
}

describe('a bot photo or video to the group, with its message to edit (José 25/12)', () => {
  it('opens with that one file and the observation already written', () => {
    // Act
    render(<BotFileBanner view={view()} />);
    fireEvent.click(screen.getByTestId('abrir-video'));
    // Assert
    expect(question()).toContain('¿Enviamos este video al grupo');
    expect(screen.getByTestId('banner-whatsapp-miniatura-9').querySelector('img')).toHaveAttribute('src', BOT_VIDEO.thumbUrl);
    expect((screen.getByTestId('banner-whatsapp-mensaje') as HTMLTextAreaElement).value).toBe('Fisura en la losa\nUbicación: Eje 3');
  });

  it('«Enviar» sends that place of that message with the edited message, and nothing waits', async () => {
    // Arrange
    vi.useFakeTimers();
    const fetchMock = reply(202, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<BotFileBanner view={view()} />);
    fireEvent.click(screen.getByTestId('abrir-video'));
    fireEvent.change(screen.getByTestId('banner-whatsapp-mensaje'), { target: { value: 'Fisura en la losa, lado norte' } });
    // Act
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    await act(async () => vi.advanceTimersByTime(5000));
    // Assert
    expect(bodies(fetchMock)).toEqual([{ seqs: [9], answer: 'send', groupKey: GROUP.id, message: 'Fisura en la losa, lado norte', file: 1 }]);
  });
});

function RetryBanner(props: { view: ClientWhatsappView }) {
  const ask = useWhatsappAsk({ view: props.view, target, chatId: 'c1', messages: MESSAGES, reload });
  return (
    <>
      <button type="button" data-testid="reintentar" onClick={() => ask.open([1, 2], 'Hoy enviaremos una unidad más 🚨')} />
      <button type="button" data-testid="abrir" onClick={() => ask.open([1, 2])} />
      <WhatsappOfferBanner ask={ask} />
    </>
  );
}

describe('«Enviar de nuevo» opens the dialog with the failed line\'s message (José 26/12: only the video went)', () => {
  it('the message is already written and goes with the files', async () => {
    // Arrange
    vi.useFakeTimers();
    const fetchMock = reply(202, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<RetryBanner view={view()} />);
    // Act
    fireEvent.click(screen.getByTestId('reintentar'));
    expect((screen.getByTestId('banner-whatsapp-mensaje') as HTMLTextAreaElement).value).toBe('Hoy enviaremos una unidad más 🚨');
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    await act(async () => vi.advanceTimersByTime(5000));
    // Assert
    expect(bodies(fetchMock)[0]).toEqual({ seqs: [1, 2], answer: 'send', groupKey: GROUP.id, message: 'Hoy enviaremos una unidad más 🚨' });
  });

  it('the same photos opened by hand start with no message', () => {
    // Act
    render(<RetryBanner view={view()} />);
    fireEvent.click(screen.getByTestId('abrir'));
    // Assert
    expect(screen.queryByTestId('banner-whatsapp-mensaje')).toBeNull();
  });
});

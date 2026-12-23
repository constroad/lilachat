import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConversacionContext, type ContextoDeLaConversacion } from '../../../chat/contextoDeLaConversacion';
import { MenuDelMensaje } from '../../../chat/MenuDelMensaje';
import type { ChatSummary, MensajeEnPantalla } from '../../../chat/types';
import { ClientWhatsappTab, WhatsappOfferBanner, WhatsappPendingPill } from './ClientWhatsappWeb';
import { useClientWhatsapp, type ClientWhatsappView } from './clientWhatsappStore';
import { useWhatsappAsk } from './useWhatsappAsk';
import { WhatsappMarkChip, WhatsappMarksContext } from './WhatsappMarkChipWeb';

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
const MESSAGES = [photo(1), video(2), photo(3), photo(4)];
const view = (over: Partial<ClientWhatsappView> = {}): ClientWhatsappView => ({
  choices: [{ key: OWN.id, group: OWN, serviceId: 'srv-320', label: 'Aucallama' }, { key: GROUP.id, group: GROUP, label: 'Grupo del cliente' }],
  default_key: GROUP.id,
  can_write: true,
  offer: { seqs: [1, 2], photos: 1, videos: 1 },
  pending: null,
  marks: [],
  log: [],
  ...over,
});
const reply = (status: number, body: object) => vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
type FetchMock = ReturnType<typeof reply>;
const bodies = (mock: FetchMock) => mock.mock.calls.map((call) => JSON.parse(String(call[1]?.body)));
const reload = vi.fn();

function Banner(props: { view: ClientWhatsappView; chatId?: string; messages?: MensajeEnPantalla[] }) {
  const ask = useWhatsappAsk({ view: props.view, target, chatId: props.chatId ?? 'c1', messages: props.messages ?? MESSAGES, reload });
  return (
    <>
      <WhatsappPendingPill ask={ask} />
      <WhatsappOfferBanner ask={ask} />
      <p data-testid="aviso">{ask.notice}</p>
    </>
  );
}
const question = () => screen.getByTestId('banner-whatsapp').textContent;

describe('WhatsappOfferBanner', () => {
  it('asks about the picked ones only: a thumbnail toggles, and none picked cannot send', () => {
    render(<Banner view={view()} />);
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

  it('«Ahora no» leaves every one of them waiting and the banner goes', async () => {
    const fetchMock = reply(200, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<Banner view={view()} />);
    fireEvent.click(screen.getByTestId('banner-whatsapp-miniatura-1'));
    fireEvent.click(screen.getByTestId('banner-whatsapp-no'));
    await waitFor(() => expect(bodies(fetchMock)).toEqual([{ seqs: [1, 2], answer: 'later' }]));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/workspaces/s1/clients/cli-cvs/whatsapp/forward');
    expect(screen.getByTestId('aviso').textContent).toBe('Quedan pendientes: decide cuando quieras');
    await waitFor(() => expect(screen.queryByTestId('banner-whatsapp')).toBeNull());
  });

  it('«Enviar» posts nothing for 5 s, then the picked ones with the message and the group, and the rest wait', async () => {
    vi.useFakeTimers();
    const fetchMock = reply(202, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<Banner view={view()} />);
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
    expect(screen.getByTestId('aviso').textContent).toBe('Enviadas a «Aucallama · cliente»');
  });

  it('«Deshacer» sends nothing: all of them wait', async () => {
    vi.useFakeTimers();
    const fetchMock = reply(200, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<Banner view={view()} />);
    fireEvent.click(screen.getByTestId('banner-whatsapp-miniatura-2'));
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    await act(async () => vi.advanceTimersByTime(2000));
    fireEvent.click(screen.getByTestId('banner-whatsapp-deshacer'));
    expect(screen.getByTestId('aviso').textContent).toBe('No se envió nada: quedan pendientes');
    await act(async () => vi.advanceTimersByTime(6000));
    expect(bodies(fetchMock)).toEqual([{ seqs: [1, 2], answer: 'later' }]);
  });

  it('a refused send comes back with why and «Reintentar»', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', reply(502, { message: 'Portal no respondió.' }));
    render(<Banner view={view()} />);
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    await act(async () => vi.advanceTimersByTime(5000));
    await act(async () => undefined);
    expect(screen.getByTestId('banner-whatsapp-error').textContent).toContain('Portal no respondió.');
    expect(screen.getByTestId('banner-whatsapp-si').textContent).toBe('Reintentar');
  });

  it('the server sending shows «Enviando…»; a failed one says why; nothing to ask, no banner', () => {
    const { rerender } = render(<Banner view={view({ offer: { seqs: [1], photos: 1, videos: 0, sending: true } })} />);
    expect(screen.getByTestId('banner-whatsapp-si').textContent).toBe('Enviando…');
    expect(screen.getByTestId('banner-whatsapp-no')).toBeDisabled();
    rerender(<Banner view={view({ offer: { seqs: [1], photos: 1, videos: 0, failed: 'El cliente no tiene grupo.' } })} />);
    expect(screen.getByTestId('banner-whatsapp-error').textContent).toContain('El cliente no tiene grupo.');
    expect(screen.getByTestId('banner-whatsapp-si').textContent).toBe('Reintentar');
    const other = render(<Banner chatId="c-otro" view={view({ offer: null })} />);
    expect(within(other.container).queryByTestId('banner-whatsapp')).toBeNull();
  });
});

describe('WhatsappPendingPill', () => {
  const waiting = view({ offer: null, pending: { seqs: [3, 4], photos: 2, videos: 0 } });

  it('says how many wait and «Enviar» opens the banner with them', () => {
    render(<Banner chatId="c-pill" view={waiting} />);
    expect(screen.getByTestId('pildora-whatsapp').textContent).toContain('2 sin enviar al grupo');
    expect(screen.queryByTestId('banner-whatsapp')).toBeNull();
    fireEvent.click(screen.getByTestId('pildora-whatsapp-enviar'));
    expect(screen.getByTestId('banner-whatsapp-miniatura-3')).toBeInTheDocument();
    expect(screen.getByTestId('banner-whatsapp-miniatura-4')).toBeInTheDocument();
    expect(question()).toContain('¿Enviamos estas 2 fotos');
    expect(screen.queryByTestId('pildora-whatsapp')).toBeNull();
  });

  it('× hides it for now and says where they are', () => {
    render(<Banner chatId="c-pill-x" view={waiting} />);
    fireEvent.click(screen.getByTestId('pildora-whatsapp-ocultar'));
    expect(screen.queryByTestId('pildora-whatsapp')).toBeNull();
    expect(screen.getByTestId('aviso').textContent).toBe('Siguen en la pestaña WhatsApp');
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
  const bySeq = new Map(MESSAGES.map((one) => [one.seq, one] as const));
  const log: ClientWhatsappView['log'] = [
    { id: 'e1', kind: 'files', text: 'Avance del día', files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'video' }], group: GROUP.name, by: 'José', status: 'sent', at: '2026-12-23T15:00:00.000Z' },
    { id: 'e2', kind: 'text', text: 'Mañana empezamos', files: [], group: GROUP.name, by: 'José', status: 'failed', message: 'Portal no respondió.', at: '2026-12-23T15:05:00.000Z' },
  ];
  const tab = (over: Partial<ClientWhatsappView>, props: { onChanged?: () => void; onSendPending?: (seqs: number[]) => void } = {}) => <ClientWhatsappTab view={view(over)} target={target} bySeq={bySeq} onChanged={props.onChanged ?? vi.fn()} onSendPending={props.onSendPending ?? vi.fn()} />;

  it('shows the group, what went (thumbnails and their message) and an admin writes to the chosen group', async () => {
    const fetchMock = reply(200, { entry: {} });
    vi.stubGlobal('fetch', fetchMock);
    const onChanged = vi.fn();
    render(tab({ log }, { onChanged }));
    expect(screen.getByTestId('pestana-whatsapp').textContent).toContain('Grupo de WhatsApp del cliente · lo que escriben ahí llegará aquí pronto');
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

  it('what waits has its card, and its «Enviar» goes to the chat with them', () => {
    const onSendPending = vi.fn();
    render(tab({ pending: { seqs: [3, 4], photos: 2, videos: 0 } }, { onSendPending }));
    expect(screen.getByTestId('whatsapp-pendientes').textContent).toContain('2 del chat sin enviar');
    expect(screen.queryByTestId('whatsapp-vacio')).toBeNull();
    fireEvent.click(screen.getByTestId('whatsapp-pendientes-enviar'));
    expect(onSendPending).toHaveBeenCalledWith([3, 4]);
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

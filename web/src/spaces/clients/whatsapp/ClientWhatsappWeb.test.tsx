import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClientWhatsappTab, WhatsappOfferBanner } from './ClientWhatsappWeb';
import type { ClientWhatsappView } from './clientWhatsappStore';

/** José 23/12: the banner that offers the channel's photos and videos to the client's group, and the «WhatsApp» tab. */
afterEach(() => vi.unstubAllGlobals());
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
const GROUP = { id: '120363000000000001@g.us', name: 'Recapeo · Constroad' };
const OWN = { id: '120363000000000002@g.us', name: 'Aucallama · cliente' };
const view = (over: Partial<ClientWhatsappView> = {}): ClientWhatsappView => ({
  choices: [{ key: OWN.id, group: OWN, serviceId: 'srv-320', label: 'Aucallama' }, { key: GROUP.id, group: GROUP, label: 'Grupo del cliente' }],
  default_key: GROUP.id,
  can_write: true,
  offer: { seqs: [1, 2], photos: 1, videos: 1 },
  log: [],
  ...over,
});
const reply = (status: number, body: object) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const bodyOf = (mock: ReturnType<typeof vi.fn>) => JSON.parse(String((mock.mock.calls[0] as unknown as [string, RequestInit])[1].body));

describe('WhatsappOfferBanner', () => {
  it('asks with the default group and «Sí» sends those messages there', async () => {
    const fetchMock = reply(202, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<WhatsappOfferBanner view={view()} target={target} />);
    expect(screen.getByTestId('banner-whatsapp').textContent).toContain('¿Enviamos estos 2 archivos al grupo de WhatsApp con el cliente «Recapeo · Constroad»?');
    fireEvent.click(screen.getByTestId('banner-whatsapp-si'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toContain('/api/workspaces/s1/clients/cli-cvs/whatsapp/forward');
    expect(bodyOf(fetchMock)).toEqual({ seqs: [1, 2], answer: 'send', groupKey: GROUP.id });
  });
  it('another group carries its service; «No» only answers', async () => {
    const fetchMock = reply(200, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    render(<WhatsappOfferBanner view={view()} target={target} />);
    fireEvent.change(screen.getByTestId('banner-whatsapp-grupo'), { target: { value: OWN.id } });
    expect(screen.getByTestId('banner-whatsapp').textContent).toContain('«Aucallama · cliente»');
    fireEvent.click(screen.getByTestId('banner-whatsapp-no'));
    await waitFor(() => expect(bodyOf(fetchMock)).toEqual({ seqs: [1, 2], answer: 'skip' }));
  });
  it('a failed send says why and offers to try again; nothing to ask, no banner', () => {
    const { rerender } = render(<WhatsappOfferBanner view={view({ offer: { seqs: [1], photos: 1, videos: 0, failed: 'El cliente no tiene grupo.' } })} target={target} />);
    expect(screen.getByTestId('banner-whatsapp-error').textContent).toContain('El cliente no tiene grupo.');
    expect(screen.getByTestId('banner-whatsapp-si').textContent).toBe('Reintentar');
    rerender(<WhatsappOfferBanner view={view({ offer: null })} target={target} />);
    expect(screen.queryByTestId('banner-whatsapp')).toBeNull();
  });
});

describe('ClientWhatsappTab', () => {
  const log: ClientWhatsappView['log'] = [
    { id: 'e1', kind: 'files', files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'video' }], group: GROUP.name, by: 'José', status: 'sent', at: '2026-12-23T15:00:00.000Z' },
    { id: 'e2', kind: 'text', text: 'Mañana empezamos', files: [], group: GROUP.name, by: 'José', status: 'sent', at: '2026-12-23T15:05:00.000Z' },
  ];
  it('lists what went and an admin writes to the chosen group', async () => {
    const fetchMock = reply(200, { entry: {} });
    vi.stubGlobal('fetch', fetchMock);
    const onChanged = vi.fn();
    render(<ClientWhatsappTab view={view({ log })} target={target} onChanged={onChanged} />);
    expect(screen.getByTestId('whatsapp-entrada-e1').textContent).toContain('1 foto · 1 video');
    expect(screen.getByTestId('whatsapp-entrada-e2').textContent).toContain('Mañana empezamos');
    fireEvent.change(screen.getByTestId('whatsapp-texto'), { target: { value: '  Llegamos 7 a. m.  ' } });
    fireEvent.click(screen.getByTestId('whatsapp-enviar'));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toContain('/whatsapp/messages');
    expect(bodyOf(fetchMock)).toEqual({ text: 'Llegamos 7 a. m.', groupKey: GROUP.id });
    expect((screen.getByTestId('whatsapp-texto') as HTMLTextAreaElement).value).toBe('');
  });
  it('a refusal stays in the box; a member only reads', async () => {
    vi.stubGlobal('fetch', reply(502, { error: 'not_sent', message: 'Solo un administrador del espacio…' }));
    const { rerender } = render(<ClientWhatsappTab view={view()} target={target} onChanged={vi.fn()} />);
    expect(screen.getByTestId('whatsapp-vacio')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('whatsapp-texto'), { target: { value: 'Hola' } });
    fireEvent.click(screen.getByTestId('whatsapp-enviar'));
    expect((await screen.findByTestId('whatsapp-error')).textContent).toBe('Solo un administrador del espacio…');
    rerender(<ClientWhatsappTab view={view({ can_write: false })} target={target} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('whatsapp-texto')).toBeNull();
    expect(screen.getByTestId('whatsapp-solo-admins')).toBeInTheDocument();
  });
});

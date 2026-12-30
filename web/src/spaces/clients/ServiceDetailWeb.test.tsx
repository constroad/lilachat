import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
/** The map's door is the server's; here the channel's fake `map` stands in for it. */
vi.mock('./workMap/workProgressSender', async (original) => ({ ...(await original<typeof import('./workMap/workProgressSender')>()), doorMapLinks: (links: unknown) => links }));
import { ServiceDetailWeb } from './ServiceDetailWeb';

/** José 30/10: «no veo cómo navegar en el servicio, qué informes, qué pedidos, qué despachos» (design f-04). */
afterEach(() => vi.unstubAllGlobals());
const service = { id: 'srv-318', name: 'Pavimentación Av. Los Álamos', status: 'in_progress' as const, stage_label: 'Ejecución', progress: 62 };
const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
const reply = (body: object) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
const detail = {
  service: { id: 'srv-318', name: 'Pavimentación Av. Los Álamos', url: 'https://portal.constroad.com/s/318' },
  orders: [{ id: 'o1', product: 'Asfalto MAC 2', quantity: 120, unit: 'm³', date: '2026-10-22', status: { label: 'Entregado', tone: 'ok' } }],
  dispatches: [{ id: 'd1', plate: 'ABC-123', quantity: 12, unit: 'm³', status: { label: 'En ruta', tone: 'info' }, guideUrl: 'https://lila.constroad.com/g/1' }],
  reports: [],
  totals: { orders: 148, dispatches: 1, reports: 0 },
};

describe('an open service takes the whole conversation (José 06/11: «ocupe todo con sus tabs de pedido informes drive»)', () => {
  const driveReply = { files: [{ name: 'densidades.pdf', mime: 'application/pdf', url: 'https://x/d', folder: 'Informes' }], drive_url: null };
  const askedFor = (url: string) => new Response(JSON.stringify(url.endsWith('/files') ? driveReply : { detail }), { status: 200 });

  it('one head for the four sections: «Servicios» goes back, the name, its state and line (José 19/11; one row, client not repeated: José 20/11)', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(async (url: string) => askedFor(url)));
    const onBack = vi.fn();
    render(<ServiceDetailWeb target={target} chatId="chat-1" clientName="CONSORCIO EL ALMIRANTE" service={service} seesMoney onBack={onBack} />);
    // Act
    fireEvent.click(await screen.findByTestId('volver-a-servicios'));
    // Assert
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('cabecera-servicio')).not.toHaveTextContent('CONSORCIO EL ALMIRANTE');
    expect(screen.getByTestId('servicio-nombre')).toHaveTextContent('Pavimentación Av. Los Álamos');
    expect(screen.getByTestId('servicio-linea')).toHaveTextContent('Avance 62 % · Etapa: Ejecución');
    expect(screen.queryByTestId('ruta-servicio')).toBeNull();
  });

  it('«Crear informe» sits in Informes\' own toolbar, not the shared tab bar (audit 20/11: it pushed the header to a second row)', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(async (url: string) => askedFor(url)));
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney={false} onBack={() => undefined} />);
    // Act
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    // Assert
    expect(screen.queryByTestId('crear-informe')).not.toBeNull();
    expect(within(screen.getByTestId('acciones-seccion')).queryByTestId('crear-informe')).toBeNull();
    fireEvent.click(screen.getByTestId('pestana-detalle-orders'));
    expect(screen.queryByTestId('crear-informe')).toBeNull();
  });

  it('the Drive is one more tab: its folders open and come back without leaving the service', async () => {
    // Arrange
    const fetchMock = vi.fn(async (url: string) => askedFor(url));
    vi.stubGlobal('fetch', fetchMock);
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney seesDrive onBack={() => undefined} />);
    // Act
    fireEvent.click(await screen.findByTestId('pestana-detalle-drive'));
    fireEvent.click(await screen.findByTestId('carpeta-Informes'));
    fireEvent.click(await screen.findByTestId('volver-a-drive'));
    // Assert
    expect(await screen.findByTestId('carpeta-Informes')).toHaveTextContent('1');
    expect(fetchMock.mock.calls.map((call) => String(call[0])).some((url) => url.includes('/services/srv-318/files'))).toBe(true);
    expect(screen.queryByTestId('fila-o1')).toBeNull();
  });

  it('without the Drive there is no such tab', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(async (url: string) => askedFor(url)));
    // Act
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney={false} onBack={() => undefined} />);
    // Assert
    expect(await screen.findByTestId('pestana-detalle-reports')).toBeInTheDocument();
    expect(screen.queryByTestId('pestana-detalle-drive')).toBeNull();
  });

  it('a member an admin gave only the Drive sees it alone: the orders are not even asked', async () => {
    // Arrange
    const fetchMock = vi.fn(async (url: string) => askedFor(url));
    vi.stubGlobal('fetch', fetchMock);
    // Act
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney={false} seesDrive driveOnly onBack={() => undefined} />);
    // Assert
    expect(await screen.findByTestId('carpeta-Informes')).toBeInTheDocument();
    expect(screen.queryByTestId('pestana-detalle-orders')).toBeNull();
    expect(fetchMock.mock.calls.map((call) => String(call[0])).every((url) => url.endsWith('/files'))).toBe(true);
  });
});

describe('ServiceDetailWeb', () => {
  it('José 12/11: on the wide web a draft of an editor type opens the editor even without Portal\'s mark', async () => {
    const reports = [{ id: 'r8', title: 'Control de imprimación · 12 de noviembre', typeLabel: 'Control de imprimación', date: '2026-11-12', status: { label: 'Borrador', tone: 'neutral' } }];
    const link = { url: 'https://www.constroad.com/embed/report/r8#t=a1', expiresAt: '2026-11-13T08:00:00.000Z' };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(String(url).endsWith('/embed') ? { embed: link } : { detail: { ...detail, reports, totals: { ...detail.totals, reports: 1 } } }), { status: 200 })));
    vi.stubGlobal('innerWidth', 1280);
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    fireEvent.click(within(screen.getByTestId('fila-r8')).getByText('Control de imprimación'));
    expect(await screen.findByTestId('editor-portal-marco')).toHaveAttribute('src', link.url);
    expect(screen.queryByTestId('informe-documento')).toBeNull();
  });

  it('José 12/11: on the wide web «Crear informe» opens Portal\'s editor, never the form; CON-CAP too', async () => {
    // Arrange
    const link = { url: 'https://www.constroad.com/embed/report/6af0000000000000000000a1#t=n1', expiresAt: '2026-11-13T08:00:00.000Z' };
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/reports/embed') ? { embed: link } : { detail }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('innerWidth', 1280);
    render(<ServiceDetailWeb people={['Rosa Vega']} target={target} chatId="chat-1" service={service} seesMoney={false} onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    // Act
    fireEvent.click(screen.getByTestId('crear-informe'));
    expect(screen.getByTestId('tipo-informe-CON-CAP').tagName).toBe('BUTTON');
    fireEvent.click(screen.getByTestId('tipo-informe-CTL-IMP'));
    fireEvent.click(screen.getByTestId('responsable-opcion-Rosa Vega'));
    fireEvent.click(screen.getByTestId('responsable-confirmar'));
    // Assert
    expect(await screen.findByTestId('editor-portal-marco')).toHaveAttribute('src', link.url);
    expect(screen.queryByTestId('informe-documento')).toBeNull();
    const created = fetchMock.mock.calls.find((call) => String((call as unknown as [string])[0]).endsWith('/reports/embed')) as unknown as [string, RequestInit];
    expect(JSON.parse(String(created[1].body))).toEqual({ type: 'CTL-IMP', responsible: 'Rosa Vega' });
  });

  it('José 16/11: on the wide web an admin creates Portal\'s block sheet in its editor', async () => {
    // Arrange
    const link = { url: 'https://www.constroad.com/embed/report/6af0000000000000000000a2#t=n2', expiresAt: '2026-11-17T08:00:00.000Z' };
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/reports/embed') ? { embed: link } : { detail }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('innerWidth', 1280);
    render(<ServiceDetailWeb people={['Rosa Vega']} target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    // Act
    fireEvent.click(screen.getByTestId('crear-informe'));
    fireEvent.click(screen.getByTestId('tipo-informe-PNL-FOT'));
    fireEvent.click(screen.getByTestId('responsable-opcion-Rosa Vega'));
    fireEvent.click(screen.getByTestId('responsable-confirmar'));
    // Assert
    expect(await screen.findByTestId('editor-portal-marco')).toHaveAttribute('src', link.url);
    const created = fetchMock.mock.calls.find((call) => String((call as unknown as [string])[0]).endsWith('/reports/embed')) as unknown as [string, RequestInit];
    expect(JSON.parse(String(created[1].body))).toEqual({ type: 'PNL-FOT', responsible: 'Rosa Vega' });
  });

  it('José 16/11: on the wide web a member without money is offered none of Portal\'s block sheets (José 07/11: «todo lo que es plata solo admins»)', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply({ detail }));
    vi.stubGlobal('innerWidth', 1280);
    render(<ServiceDetailWeb people={['Rosa Vega']} target={target} chatId="chat-1" service={service} seesMoney={false} onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    // Act
    fireEvent.click(screen.getByTestId('crear-informe'));
    // Assert
    const types = within(screen.getByTestId('crear-informe-tipos')).getAllByTestId(/^tipo-informe-/);
    expect(types).toHaveLength(9);
    expect(screen.queryByTestId('tipo-informe-MET-RES')).toBeNull();
    expect(screen.queryByTestId('tipo-informe-PNL-FOT')).toBeNull();
  });

  it('José 05/11: «Crear informe» for everyone with the services; the picker offers the nine types without money, all open here since 18/11, and on a phone-width web CTL-IMP opens the form', async () => {
    // Arrange
    vi.stubGlobal('innerWidth', 800);
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/reports/draft') ? { error: 'report_draft_failed', message: 'No se pudo abrir el informe' } : { detail }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ServiceDetailWeb people={['Rosa Vega']} target={target} chatId="chat-1" service={service} seesMoney={false} onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    expect(screen.queryByTestId('generar-informe-servicio')).toBeNull();
    // Act
    fireEvent.click(screen.getByTestId('crear-informe'));
    // Assert
    const types = within(screen.getByTestId('crear-informe-tipos')).getAllByTestId(/^tipo-informe-/);
    expect(types).toHaveLength(9);
    // SOL-IMP opens here since 18/11 (Portal ce8591df); APR-ADI carries amounts and is not offered without money.
    expect(screen.getByTestId('tipo-informe-SOL-IMP')).not.toHaveAttribute('href');
    expect(screen.getByTestId('tipo-informe-SOL-IMP')).not.toHaveTextContent('En Portal');
    expect(screen.queryByTestId('tipo-informe-APR-ADI')).toBeNull();
    // FRE-PAV and RCP-CAM open here since Portal's tools (José 13/11).
    expect(screen.getByTestId('tipo-informe-FRE-PAV')).not.toHaveAttribute('href');
    // IAA opens here since Portal's tools (12/11): the iPhone's Medición.
    expect(screen.getByTestId('tipo-informe-IAA')).not.toHaveAttribute('href');
    expect(screen.getByTestId('tipo-informe-IAA')).not.toHaveTextContent('En Portal');
    fireEvent.click(screen.getByTestId('tipo-informe-CTL-IMP'));
    expect(screen.getByTestId('responsable-de-informe')).toHaveTextContent('¿Quién es el responsable?');
    fireEvent.change(screen.getByTestId('responsable-nombre'), { target: { value: '' } });
    expect(screen.getByTestId('responsable-confirmar')).toBeDisabled();
    fireEvent.click(screen.getByTestId('responsable-opcion-Rosa Vega'));
    fireEvent.click(screen.getByTestId('responsable-confirmar'));
    expect(await screen.findByTestId('informe-fallo')).toHaveTextContent('No se pudo abrir el informe');
    expect(String((fetchMock.mock.calls.at(-1) as unknown as [string])[0])).toContain('/services/srv-318/reports/draft');
    fireEvent.click(screen.getByTestId('volver-al-servicio'));
    expect(await screen.findByTestId('crear-informe')).toBeInTheDocument();
  });

  it('asks for the detail and shows the head, Portal’s counts and the orders', async () => {
    // Arrange
    const fetchMock = reply({ detail });
    vi.stubGlobal('fetch', fetchMock);
    // Act
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney admin onBack={() => undefined} />);
    // Assert
    expect(await screen.findByTestId('fila-o1')).toHaveTextContent('Asfalto MAC 2');
    expect(screen.getByTestId('fila-o1')).toHaveTextContent('120 m³ · 22 oct');
    expect(screen.getByTestId('fila-o1')).toHaveTextContent('Entregado');
    expect(screen.getByTestId('detalle-servicio')).toHaveTextContent('Etapa: Ejecución');
    expect(screen.getByTestId('pestana-detalle-orders')).toHaveTextContent('Planta148');
    // José 30/10: progress comes from Portal, stage by stage; 30/10 night: folded in the progress card.
    expect(screen.getByTestId('etapas-servicio')).toHaveTextContent(/Etapas · \d+ de \d+/);
    expect(screen.queryByTestId('etapa-orders-done')).toBeNull();
    fireEvent.click(screen.getByTestId('etapas-toggle'));
    expect(screen.getByTestId('etapa-orders-done')).toHaveTextContent('Pedidos');
    expect(screen.getByText('Mostrando 1 de 148 · el resto está en el Portal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('servicio-mas'));
    expect(screen.getByTestId('abrir-servicio-portal')).toHaveAttribute('href', 'https://portal.constroad.com/s/318');
    // The kept copy is read first (30/12), so the detail is not always the first request of the page.
    expect(fetchMock.mock.calls.map((call) => String((call as unknown as [string])[0])).some((url) => url.includes('/api/workspaces/s1/clients/cli-cvs/services/srv-318/detail'))).toBe(true);
  });

  it('a member who is not an admin sees no stages, not even with money marked (José 07/11: «quitar el detalle para los que no son admins»)', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply({ detail }));
    // Act
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    // Assert
    expect(await screen.findByTestId('fila-o1')).toBeInTheDocument();
    expect(screen.queryByTestId('etapas-servicio')).not.toBeInTheDocument();
    expect(screen.getByTestId('detalle-servicio')).toHaveTextContent('Etapa: Ejecución');
  });

  it('no «Despachos» tab: an order opens its dispatches, each with its file in the viewer, and closing goes back to the order (José 01/11)', async () => {
    vi.stubGlobal('fetch', reply({ detail: { ...detail, dispatches: [{ ...detail.dispatches[0], orderId: 'o1' }] } }));
    const opened = vi.fn();
    vi.stubGlobal('open', opened);
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    expect(await screen.findByTestId('fila-o1')).toHaveTextContent('1 despacho');
    expect(screen.queryByTestId('pestana-detalle-dispatches')).toBeNull();
    fireEvent.click(screen.getByText('Asfalto MAC 2'));
    fireEvent.click(screen.getByTestId('relacionado-d1'));
    expect(screen.getByTestId('ficha-registro')).toHaveTextContent('Pedido');
    fireEvent.click(screen.getByTestId('papel-guia'));
    // José 30/10 night: «solo abre la url en la web» — a photo or a PDF opens in the viewer; a file of unknown kind, in a tab.
    expect(opened).toHaveBeenCalledWith('https://lila.constroad.com/g/1', '_blank', 'noopener');
    fireEvent.click(screen.getByRole('button', { name: /cerrar/i }));
    expect(screen.getByTestId('relacionado-d1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /cerrar/i }));
    expect(screen.queryByTestId('ficha-registro')).toBeNull();
    fireEvent.click(screen.getByTestId('pestana-detalle-reports'));
    expect(screen.getByText('Todavía no hay informes.')).toBeInTheDocument();
  });

  it('José 05/11: no money tab, even when the answer brings it; a dispatch shows its photos and cubicaje, guides in their order', async () => {
    // Arrange
    const billing = { isCredit: false, total: 1000, collected: 0, pending: 1000, items: [], payments: [] };
    const orders = [{ ...detail.orders[0], invoice: 'F001-9', invoiceUrl: 'https://lila.constroad.com/f9.pdf', guides: [{ name: 'Guía 001-2', url: 'https://lila.constroad.com/g2.jpg' }] }];
    const dispatches = [{ ...detail.dispatches[0], orderId: 'o1', pictures: [{ url: 'https://lila.constroad.com/p1.jpg', mime: 'image/jpeg' }], cubicage: { m3: 25.5, shape: 'Cuadrado', dimensions: [] } }];
    vi.stubGlobal('fetch', reply({ detail: { ...detail, orders, dispatches, quotes: [{ id: 'q1', code: '300', status: { label: 'Borrador', tone: 'neutral' } }], billing, totals: { ...detail.totals, quotes: 1 } } }));
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    // Act
    const tabs = (await screen.findAllByRole('tab')).map((tab) => tab.getAttribute('data-testid'));
    fireEvent.click(screen.getByText('Asfalto MAC 2'));
    const guides = screen.getByTestId('ficha-registro').textContent;
    fireEvent.click(screen.getByTestId('relacionado-d1'));
    // José 31/10, prototype Planta 23/12: the cubicaje is folded behind «Ver cubicaje».
    const folded = screen.queryByTestId('cubicaje-ficha');
    fireEvent.click(screen.getByTestId('ver-cubicaje'));
    const cubicage = screen.getByTestId('cubicaje-ficha').textContent;
    fireEvent.click(screen.getByTestId('media-ficha-0'));
    // Assert
    expect(tabs).toEqual(['pestana-detalle-orders', 'pestana-detalle-reports']);
    expect(screen.queryByTestId('cobranza')).toBeNull();
    expect(guides).toContain('Guía 001-2');
    expect(folded).toBeNull();
    expect(cubicage).toContain('Volumen25.5 m³');
    expect(screen.getByTestId('visor-fotos')).toBeInTheDocument();
  });

  it('a report Portal edits in its canvas opens framed over the window from 1024 px, even a draft; narrower, its sheet (Portal 11/11)', async () => {
    // Arrange
    const reports = [{ id: 'r7', title: 'Control de pista · 11 de noviembre', date: '2026-11-11', status: { label: 'Borrador', tone: 'neutral' }, editor: 'v2' }];
    const link = { url: 'https://www.constroad.com/embed/report/r7#t=a1', expiresAt: '2026-11-12T08:00:00.000Z' };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(String(url).endsWith('/embed') ? { embed: link } : { detail: { ...detail, reports, totals: { ...detail.totals, reports: 1 } } }), { status: 200 })));
    vi.stubGlobal('innerWidth', 1280);
    const { unmount } = render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    // Act
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    fireEvent.click(within(screen.getByTestId('fila-r7')).getByText('Control de pista'));
    // Assert
    expect(await screen.findByTestId('editor-portal-marco')).toHaveAttribute('src', link.url);
    fireEvent.click(screen.getByTestId('editor-portal-volver'));
    expect(screen.queryByTestId('editor-portal')).toBeNull();
    unmount();
    vi.stubGlobal('innerWidth', 800);
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    fireEvent.click(within(screen.getByTestId('fila-r7')).getByText('Control de pista'));
    expect(screen.queryByTestId('editor-portal')).toBeNull();
  });

  it('the reports come under a header per day, newest first (José 31/10: «como lo hace la web»)', async () => {
    // Arrange
    const status = { label: 'Borrador', tone: 'neutral' };
    const reports = [{ id: 'r5', title: 'Control de pista · 5 de octubre', date: '2026-10-05', status }, { id: 'r6', title: 'Producción de planta · 6 de octubre', date: '2026-10-06', status }];
    vi.stubGlobal('fetch', reply({ detail: { ...detail, reports, totals: { ...detail.totals, reports: 2 } } }));
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    // Act
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    // Assert
    const days = screen.getAllByTestId(/^dia-informes-/).map((day) => day.getAttribute('data-testid'));
    expect(days).toEqual(['dia-informes-6 de octubre', 'dia-informes-5 de octubre']);
    expect(within(screen.getByTestId('fila-r6')).getByText('Producción de planta')).toBeInTheDocument();
  });

  it('an order\'s sheet makes its link with what Portal\'s modal asks (José 31/10: «un CTA para crear el enlace de pedido»)', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply({ detail }));
    const open = vi.fn();
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} links={{ can: (kind) => kind === 'order', open, map: vi.fn() }} />);
    // Act
    fireEvent.click(within(await screen.findByTestId('fila-o1')).getByText('Asfalto MAC 2'));
    fireEvent.click(screen.getByTestId('accion-ficha'));
    // Assert
    expect(screen.getByTestId('accion-ficha')).toHaveTextContent('Crear enlace del pedido');
    expect(open).toHaveBeenCalledWith({ kind: 'order', clientId: 'cli-cvs', orderId: 'o1' });
  });

  it('«Mapa» is for every member of the channel, even when the link shortcut is off for them (José 07/11, the engineer Jeremy)', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply({ detail: { ...detail, service: { ...detail.service, hasMap: true } } }));
    const map = vi.fn(async () => ({ ok: true as const, url: 'https://constroad.com/public/mapa' }));
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} links={{ can: () => false, open: vi.fn(), map }} />);
    // Act
    fireEvent.click(await screen.findByTestId('pestana-detalle-map'));
    // Assert: the fake server sends no streets, so the tab offers to draw them.
    expect(await screen.findByTestId('mapa-primera-calle')).toBeInTheDocument();
    expect(map).toHaveBeenCalledWith({ kind: 'service', clientId: 'cli-cvs', serviceId: 'srv-318' });
  });

  it('everyone who can open the service gets «Mapa» before there are streets, and is sent to draw them in Portal (José 07/11, design o-10)', async () => {
    // Arrange
    const adminPage = 'https://portal.constroad.com/admin/service-management/6aedcc3a0c104549fea4aa30';
    vi.stubGlobal('fetch', reply({ detail: { ...detail, service: { ...detail.service, url: adminPage } } }));
    const map = vi.fn(async () => ({ ok: true as const, url: 'https://constroad.com/public/mapa' }));
    const links = { can: (kind: string) => kind === 'service', open: vi.fn(), map };
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney={false} onBack={() => undefined} links={links} />);
    // Act
    fireEvent.click(await screen.findByTestId('pestana-detalle-map'));
    // Assert
    expect(await screen.findByTestId('mapa-dibujar-portal')).toHaveAttribute('href', `${adminPage}?tab=mapa`);
  });

  it('the map goes under the same head and bar, and «Pedidos» brings the list back (design o-01, José 07/11)', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply({ detail: { ...detail, service: { ...detail.service, hasMap: true } } }));
    const map = vi.fn(async () => ({ ok: true as const, url: 'https://constroad.com/public/mapa' }));
    const onMapOpen = vi.fn();
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} onMapOpen={onMapOpen} links={{ can: (kind) => kind === 'service', open: vi.fn(), map }} />);

    // Act
    fireEvent.click(await screen.findByTestId('pestana-detalle-map'));

    // Assert
    await screen.findByTestId('mapa-primera-calle');
    expect(onMapOpen).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId('cabecera-servicio')).toBeInTheDocument();
    expect(screen.getByTestId('pestana-detalle-map')).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByTestId('pestana-detalle-orders'));
    expect(onMapOpen).toHaveBeenLastCalledWith(false);
    expect(screen.queryByTestId('mapa-primera-calle')).not.toBeInTheDocument();
  });

  it('José 20/11 (design mapa-v2): on «Mapa» the service and its tabs fit one row, the client is not repeated', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply({ detail: { ...detail, service: { ...detail.service, hasMap: true } } }));
    const map = vi.fn(async () => ({ ok: true as const, url: 'https://constroad.com/public/mapa' }));
    render(<ServiceDetailWeb target={target} chatId="chat-1" clientName="CONSORCIO EL ALMIRANTE" service={service} seesMoney onBack={() => undefined} links={{ can: (kind) => kind === 'service', open: vi.fn(), map }} />);
    // Act
    fireEvent.click(await screen.findByTestId('pestana-detalle-map'));
    await screen.findByTestId('mapa-primera-calle');
    // Assert
    const head = screen.getByTestId('cabecera-servicio-mapa');
    expect(within(head).getByTestId('pestana-detalle-map')).toBeInTheDocument();
    expect(head).toHaveTextContent('Pavimentación Av. Los Álamos');
    expect(screen.getByTestId('cabecera-servicio')).not.toHaveTextContent('CONSORCIO EL ALMIRANTE');
    fireEvent.click(screen.getByTestId('pestana-detalle-orders'));
    expect(screen.getByTestId('cabecera-servicio-mapa')).toBeInTheDocument();
  });

  it('José 20/11 («sigo viendo duplicado el nombre del cliente»): on a computer Pedidos and Informes get the one-row head too', async () => {
    // Arrange
    vi.stubGlobal('fetch', reply({ detail }));
    render(<ServiceDetailWeb target={target} chatId="chat-1" clientName="CONSORCIO EL ALMIRANTE" service={service} seesMoney onBack={() => undefined} />);
    // Act
    const head = await screen.findByTestId('cabecera-servicio-mapa');
    // Assert
    expect(within(head).getByTestId('pestana-detalle-orders')).toHaveAttribute('aria-selected', 'true');
    expect(within(head).getByTestId('servicio-linea')).toHaveTextContent('Avance 62 %');
    expect(screen.getByTestId('cabecera-servicio')).not.toHaveTextContent('CONSORCIO EL ALMIRANTE');
    for (const tab of ['reports']) {
      fireEvent.click(screen.getByTestId(`pestana-detalle-${tab}`));
      expect(within(screen.getByTestId('cabecera-servicio-mapa')).getByTestId(`pestana-detalle-${tab}`)).toHaveAttribute('aria-selected', 'true');
    }
  });

  it('audit 20/11 (ped-v2-movil): on a phone every tab gets the one-row head «CLIENTE · 62 %», Pedidos included', async () => {
    // Arrange
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('fetch', reply({ detail }));
    // Act
    render(<ServiceDetailWeb target={target} chatId="chat-1" clientName="CONSORCIO EL ALMIRANTE" service={service} seesMoney onBack={() => undefined} />);
    // Assert
    const head = await screen.findByTestId('cabecera-servicio-mapa');
    expect(head).toHaveTextContent('Pavimentación Av. Los Álamos');
    expect(within(head).getByTestId('servicio-linea')).toHaveTextContent('CONSORCIO EL ALMIRANTE · 62 %');
    expect(screen.getByTestId('pestana-detalle-orders')).toHaveAttribute('aria-selected', 'true');
  });

  it('one «Crear informe» (José 28/11): «Informe de servicio» is the picker\'s first type and runs informe_de_servicio from the space (Portal refuses it in a group, 01/11)', async () => {
    // Arrange
    const groups = [{ appId: 'p1', appName: 'Portal', commands: [], shortcuts: [{ key: 'informe_de_servicio', name: 'Informe de servicio' }] }];
    const answered = { commandId: 'c2', appId: 'p1', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Tu informe está listo' } };
    const fetchMock = vi.fn(async (url: string) => {
      const body = String(url).includes('/commands?place=space') ? { groups } : String(url).endsWith('/shortcuts') ? answered : { detail };
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    expect(screen.getAllByTestId('crear-informe')).toHaveLength(1);
    // Act
    fireEvent.click(screen.getByTestId('crear-informe'));
    await vi.waitFor(() => expect(within(screen.getByTestId('crear-informe-tipos')).getAllByTestId(/^tipo-informe-/)[0]).toHaveTextContent('Informe de servicio'));
    fireEvent.click(within(screen.getByTestId('crear-informe-tipos')).getAllByTestId(/^tipo-informe-/)[0]!);
    // Assert
    expect(await screen.findByText('Tu informe está listo')).toBeInTheDocument();
    expect(screen.queryByTestId('crear-informe-tipos')).toBeNull();
    const shortcut = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/shortcuts')) as unknown as [string, RequestInit];
    expect(shortcut[0]).toContain('/api/workspaces/s1/shortcuts');
    expect(JSON.parse(String(shortcut[1].body))).toMatchObject({ app_id: 'p1', shortcut: 'informe_de_servicio', values: { servicioId: 'srv-318' } });
  });

  it('no «Informe de servicio» in the picker while the server does not offer it to that person', async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes('/commands?place=space') ? { groups: [] } : { detail }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/commands?place=space'))).toBe(true));
    fireEvent.click(screen.getByTestId('crear-informe'));
    expect(screen.queryByTestId('tipo-informe-INF-SERV')).toBeNull();
  });

  it('José 05/11: «Informe de servicio» makes a liquidation with amounts: not for whoever does not see money', async () => {
    // Arrange
    const groups = [{ appId: 'p1', appName: 'Portal', commands: [], shortcuts: [{ key: 'informe_de_servicio', name: 'Informe' }] }];
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes('/commands?place=space') ? { groups } : { detail }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    // Act
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney={false} onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    fireEvent.click(screen.getByTestId('crear-informe'));
    // Assert
    expect(screen.queryByTestId('tipo-informe-INF-SERV')).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/commands?place=space'))).toBe(false);
  });

  it('a row opens its sheet inside Lilachat: an order with its dispatches, Portal only at the foot', async () => {
    vi.stubGlobal('fetch', reply({ detail: { ...detail, dispatches: [{ ...detail.dispatches[0], orderId: 'o1' }] } }));
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    fireEvent.click(await screen.findByText('Asfalto MAC 2'));
    expect(screen.getByTestId('ficha-registro')).toHaveTextContent('Cantidad120 m³');
    expect(screen.getByTestId('relacionado-d1')).toHaveTextContent('ABC-123');
    expect(screen.queryByTestId('ficha-en-portal')).toBeNull();
  });

  it('when the app fails it says so with Portal’s link; «Servicios» goes back', async () => {
    const onBack = vi.fn();
    vi.stubGlobal('fetch', reply({ error: 'detail_failed', message: 'No se pudo traer el detalle del servicio', portal_url: 'https://portal.constroad.com/s/318' }));
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={onBack} />);
    expect(await screen.findByTestId('detalle-fallo')).toHaveTextContent('No se pudo traer el detalle del servicio');
    expect(screen.getByTestId('detalle-fallo-portal')).toHaveAttribute('href', 'https://portal.constroad.com/s/318');
    fireEvent.click(screen.getByTestId('volver-a-servicios'));
    expect(onBack).toHaveBeenCalled();
  });
  it('a report with no PDF stored asks Portal; while it generates it says so, and ready its link opens (agentes 30/10)', async () => {
    // Arrange
    const withReport = { ...detail, reports: [{ id: 'r9', title: 'Control de compactación', status: { label: 'Publicado', tone: 'ok' } }], totals: { ...detail.totals, reports: 1 } };
    const bodies = [{ detail: withReport }, { pdf: { status: 'generating', retryAfterS: 1 } }, { pdf: { status: 'ready', pdfUrl: 'https://lila.constroad.com/r9.pdf' } }];
    // Informes also asks the space for its button; that answer is not one of these.
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes('/commands?place=space') ? { groups: [] } : bodies.shift()), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} />);
    fireEvent.click(await screen.findByTestId('pestana-detalle-reports'));
    fireEvent.click(within(screen.getByTestId('fila-r9')).getByRole('button'));
    // Act
    fireEvent.click(screen.getByTestId('pedir-pdf-ficha'));
    // Assert
    expect(await screen.findByText('Preparando…')).toBeInTheDocument();
    expect(await screen.findByTestId('abrir-pdf-ficha', {}, { timeout: 3000 })).toHaveAttribute('href', 'https://lila.constroad.com/r9.pdf');
    const portalCalls = fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => !url.includes('/commands?place=space'));
    expect(portalCalls[1]).toContain('/api/workspaces/s1/clients/cli-cvs/services/srv-318/reports/r9/pdf');
    expect(portalCalls).toHaveLength(3);
  });
});

describe('«Enlace del servicio» makes the link in place (José 20/11: «solo me lleva al chat y no hace nada»)', () => {
  const linkUrl = 'https://constroad.com/public/service-report/tok/service/srv-318';
  const opened = { commandId: 'run-1', appId: 'p', appName: 'Portal', outcome: 'form' };
  const made = { commandId: 'run-1', appId: 'p', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', card: { title: 'Enlace del servicio', fields: [], link: { label: 'Abrir', url: linkUrl } } } };
  const server = () => {
    const sent: { url: string; body: unknown }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      sent.push({ url: String(url), body });
      if (String(url).endsWith('/reports/forms')) return new Response(JSON.stringify(opened), { status: 200 });
      if (String(url).endsWith('/commands/run-1/form')) return new Response(JSON.stringify(made), { status: 200 });
      return new Response(JSON.stringify({ detail }), { status: 200 });
    }));
    return sent;
  };

  it('opens its sheet over the service, never the chat, and «Crear enlace» shows the link to copy', async () => {
    // Arrange
    const sent = server();
    const links = { can: (kind: string) => kind === 'service', open: vi.fn(), map: vi.fn() };
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} links={links} />);
    // Act
    fireEvent.click(await screen.findByTestId('enlace-servicio'));
    fireEvent.click(screen.getByTestId('enlace-servicio-dias-30'));
    fireEvent.click(screen.getByTestId('enlace-servicio-crear'));
    // Assert
    expect(await screen.findByTestId('enlace-servicio-url')).toHaveTextContent(linkUrl);
    expect(links.open).not.toHaveBeenCalled();
    expect(sent.find((call) => call.url.endsWith('/reports/forms'))?.body).toEqual({ kind: 'service_link', forms: expect.any(Number) });
    expect(sent.find((call) => call.url.endsWith('/commands/run-1/form'))?.body).toEqual({ values: { dias: 30, noExpira: false } });
    expect(screen.getByTestId('enlace-servicio-copiar')).toBeInTheDocument();
  });

  it('a link Portal refuses says why and the sheet stays open to try again', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).endsWith('/reports/forms') ? new Response(JSON.stringify({ message: 'no' }), { status: 500 }) : new Response(JSON.stringify({ detail }), { status: 200 }))));
    render(<ServiceDetailWeb target={target} chatId="chat-1" service={service} seesMoney onBack={() => undefined} links={{ can: (kind) => kind === 'service', open: vi.fn(), map: vi.fn() }} />);
    // Act
    fireEvent.click(await screen.findByTestId('enlace-servicio'));
    fireEvent.click(screen.getByTestId('enlace-servicio-crear'));
    // Assert
    expect(await screen.findByTestId('enlace-servicio-error')).toHaveTextContent('No se pudo crear el enlace del servicio. Prueba de nuevo.');
    expect(screen.getByTestId('enlace-servicio-crear')).not.toBeDisabled();
  });
});

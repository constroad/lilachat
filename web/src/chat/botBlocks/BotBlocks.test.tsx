import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { validateBotCard } from '@lilachat/shared';
import { BotCardView } from '../BotCardView';
import { CardCommandContext } from './cardCommand';
import { ConversacionContext, type ContextoDeLaConversacion } from '../contextoDeLaConversacion';

/** The card kit on the web (§118.4, designs r155-*): a drawn tank, bars, the update time and the detail. */
const card = validateBotCard({
  kicker: 'MEDIDA DE TANQUE',
  title: 'GRUPO WILSON',
  fields: [],
  updated_at: '2026-10-23T13:33:00.000Z',
  blocks: [
    { type: 'tank', items: [{ name: 'GRUPO WILSON', level: 0.81, min: 0.2, value: '81 cm', sub: '50 gl disponibles', delta: '−0,06 gl', tone: 'ok' }] },
    { type: 'chart', kind: 'bar-h', unit: 'm³', points: [{ label: 'INFRA PEN 2', value: 18, tone: 'error', note: 'Bajo' }] },
  ],
  detail: { title: 'Control de tanques', blocks: [{ type: 'rows', rows: [{ label: '08:33 · Darío Paredes', value: '−0,06 gl' }] }] },
});

describe('BotCardView with the kit', () => {
  it('draws the tank and the bars, says when it was updated, and opens the detail', () => {
    if (!card.ok) throw new Error(card.message);
    render(<BotCardView card={card.card} chatId="c" seq={1} jwt="j" />);
    expect(screen.getByRole('img', { name: 'GRUPO WILSON: 81 %' })).toBeInTheDocument();
    expect(screen.getByTestId('bloque-grafico-barras-h').textContent).toContain('18 m³');
    expect(screen.getByTestId('tarjeta-actualizada').textContent).toMatch(/^Actualizado /);
    fireEvent.click(screen.getByTestId('tarjeta-ver-detalle'));
    expect(screen.getByTestId('detalle-tarjeta').textContent).toContain('08:33 · Darío Paredes');
  });
});

describe('the color of a tank (José 17/12)', () => {
  it('paints the liquid; the verdict keeps its own', () => {
    const tank = { name: 'GASOHOL #2', level: 0.5, value: '42 cm', tone: 'warn', status: 'Stock medio' };
    const tanks = validateBotCard({ title: 'Tanques', fields: [], blocks: [{ type: 'tank', items: [{ ...tank, color: '#16A34A' }, { ...tank, name: 'PEN #1' }] }] });
    if (!tanks.ok) throw new Error(tanks.message);
    render(<BotCardView card={tanks.card} chatId="c" seq={1} jwt="j" />);
    const liquid = (name: string) => screen.getByRole('img', { name: `${name}: 50 %` }).querySelectorAll('rect')[1]!;
    expect(liquid('GASOHOL #2')).toHaveAttribute('fill', '#16a34a');
    expect(liquid('PEN #1')).toHaveClass('fill-warning');
    expect(screen.getAllByTestId('tanque-estado')).toHaveLength(2);
  });
});

describe('people on a card (José, 04/11: initials alone say nothing)', () => {
  const attendance = validateBotCard({
    kicker: 'ASISTENCIA',
    title: 'Vinieron',
    fields: [],
    blocks: [{ type: 'people', names: ['Jensen Castillo Ruiz', 'Darío Paredes'], more: 2 }],
    detail: { title: 'Asistencia de hoy', blocks: [{ type: 'people', names: ['Jensen Castillo Ruiz', 'Darío Paredes'], more: 2 }] },
  });

  it('writes the short name on the card and the whole name in its detail', () => {
    if (!attendance.ok) throw new Error(attendance.message);
    render(<BotCardView card={attendance.card} chatId="c" seq={1} jwt="j" />);
    const onCard = screen.getByTestId('bloque-personas').textContent;
    expect(onCard).toContain('Jensen C.');
    expect(onCard).toContain('Darío P.');
    expect(onCard).toContain('+2');
    expect(onCard).not.toContain('Castillo');
    fireEvent.click(screen.getByTestId('tarjeta-ver-detalle'));
    const inDetail = screen.getByTestId('detalle-tarjeta').textContent;
    expect(inDetail).toContain('Jensen Castillo Ruiz');
    expect(inDetail).toContain('y 2 más');
  });
});

describe('the weather block (pending 96, design e-33)', () => {
  const weather = validateBotCard({
    kicker: 'INFRAMAQ · CLIMA',
    title: 'Ate, Lima',
    fields: [],
    blocks: [{ type: 'weather', place: 'Ate', days: [
      { label: 'Hoy', icon: 'partly', max: 22, min: 16, temp: 19, summary: 'Parcialmente nublado', rain: 10, humidity: 78, wind: 12, risk: { label: 'Riesgo medio para asfaltar', tone: 'warn' }, hours: [{ at: '06:00', temp: 16, rain: 0, wind: 8 }, { at: '09:00', temp: 18, rain: 40, mm: 3.2, wind: 10 }] },
      { label: 'sáb', icon: 'rain', max: 20, min: 15, summary: 'Lluvia', rain: 70, risk: { label: 'Riesgo alto para asfaltar', tone: 'error' }, note: 'Tendencia', hours: [] },
    ] }],
  });

  it('shows the now with its facts and risk, switches the curve by tab, and a day changes the top', () => {
    // Arrange
    if (!weather.ok) throw new Error(weather.message);
    render(<BotCardView card={weather.card} chatId="c" seq={1} jwt="j" />);
    // Act + Assert
    expect(screen.getByTestId('clima-temperatura').textContent).toBe('19 °C');
    expect(screen.getByTestId('bloque-clima').textContent).toContain('Humedad 78 %');
    expect(screen.getByLabelText('Clima en Ate')).toBeInTheDocument();
    expect(screen.getByTestId('clima-riesgo').textContent).toBe('Riesgo medio para asfaltar');
    expect(screen.getByTestId('clima-curva').textContent).toBe('16°18°');
    fireEvent.click(screen.getByTestId('clima-pestana-rain'));
    expect(screen.getByTestId('clima-curva').textContent).toBe('0 %3,2 mm');
    fireEvent.click(screen.getByTestId('clima-dia-1'));
    expect(screen.getByTestId('clima-temperatura').textContent).toBe('20 °C');
    expect(screen.getByTestId('clima-riesgo').textContent).toBe('Riesgo alto para asfaltar');
    expect(screen.getByTestId('bloque-clima').textContent).toContain('Tendencia');
    expect(screen.queryByTestId('clima-curva')).toBeNull();
  });
});

describe('tapping a tank opens its detail (José, 24/10)', () => {
  it('a tank with a detail is a button that opens the big tank and its rows; one without stays still', () => {
    // Arrange
    const tank = { name: 'INFRA PEN #1', level: 0.84, min: 0.2, value: '84 cm', tone: 'ok' };
    const tanks = validateBotCard({ title: 'Tanques', fields: [], blocks: [{ type: 'tank', items: [{ ...tank, detail: { title: 'INFRA PEN #1', blocks: [{ type: 'tank', items: [tank] }, { type: 'rows', rows: [{ label: 'Disponible', value: '2589,1 gl' }] }] } }, { ...tank, name: 'INFRA PEN #2' }] }] });
    if (!tanks.ok) throw new Error(tanks.message);
    render(<BotCardView card={tanks.card} chatId="c" seq={1} jwt="j" />);
    // Act
    expect(screen.getByTestId('tanque-INFRA PEN #2')).toBeDisabled();
    fireEvent.click(screen.getByTestId('tanque-INFRA PEN #1'));
    // Assert
    expect(screen.getByTestId('detalle-tanque').textContent).toContain('Disponible2589,1 gl');
    expect(screen.getByTestId('detalle-tanque').querySelector('[data-testid="bloque-tanque"]')).not.toBeNull();
  });

  it('the change of a tank stands out, with its arrow (José, 04/11: «casi pasa desapercibido»)', () => {
    if (!card.ok) throw new Error(card.message);
    render(<BotCardView card={card.card} chatId="c" seq={1} jwt="j" />);
    const delta = screen.getByTestId('tanque-delta');
    expect(delta.textContent).toContain('−0,06 gl');
    expect(delta.querySelector('svg')).not.toBeNull();
  });

  it('each person shows their time on the card and in the detail (José, 04/11)', () => {
    const attendance = validateBotCard({
      title: 'Asistencia',
      fields: [],
      blocks: [{ type: 'people', names: ['Carlos Dario Paredes', 'Jensen Stewen'], times: ['07:12'] }],
      detail: { title: 'Detalle', blocks: [{ type: 'people', names: ['Carlos Dario Paredes', 'Jensen Stewen'], times: ['07:12'] }] },
    });
    if (!attendance.ok) throw new Error(attendance.message);
    render(<BotCardView card={attendance.card} chatId="c" seq={1} jwt="j" />);
    expect(screen.getByTestId('bloque-personas').textContent).toContain('07:12');
    fireEvent.click(screen.getByTestId('tarjeta-ver-detalle'));
    expect(screen.getByTestId('detalle-tarjeta').textContent).toContain('Carlos Dario Paredes07:12');
  });

  describe('where they signed, and the photo (José, 04/11)', () => {
    const photo = 'https://inframaq.constroad.com/api/public/marca/abc?sig=1';
    const map = 'https://maps.google.com/?q=-12.02,-77.02';
    const people = { type: 'people', names: ['Carlos Dario Paredes', 'Jensen Stewen'], evidence: [{ photo, place: 'Planta Huachipa', map }] };
    const renderDetail = () => {
      const attendance = validateBotCard({ title: 'Asistencia', fields: [], blocks: [people], detail: { title: 'Detalle', blocks: [people] } });
      if (!attendance.ok) throw new Error(attendance.message);
      render(<BotCardView card={attendance.card} chatId="c" seq={1} jwt="j" />);
    };

    it('the card stays light: faces and names, no photo', () => {
      renderDetail();
      expect(screen.queryByRole('img', { name: 'Foto de Carlos Dario Paredes' })).toBeNull();
    });

    it('the detail shows the photo and the place, and the place opens the map', () => {
      renderDetail();
      fireEvent.click(screen.getByTestId('tarjeta-ver-detalle'));
      expect(screen.getByRole('img', { name: 'Foto de Carlos Dario Paredes' })).toHaveAttribute('src', photo);
      expect(screen.getByRole('link', { name: 'Planta Huachipa' })).toHaveAttribute('href', map);
    });

    it('a photo that no longer loads falls back to the initials', () => {
      renderDetail();
      fireEvent.click(screen.getByTestId('tarjeta-ver-detalle'));
      fireEvent.error(screen.getByRole('img', { name: 'Foto de Carlos Dario Paredes' }));
      expect(screen.queryByRole('img', { name: 'Foto de Carlos Dario Paredes' })).toBeNull();
      expect(screen.getByTestId('detalle-tarjeta').textContent).toContain('Carlos Dario Paredes');
    });
  });
});

describe('a row with a command (José, 05/11: «si toco un distrito no muestra el detalle»)', () => {
  const weatherTitle = 'Clima de hoy';
  const weather = validateBotCard({
    title: weatherTitle,
    fields: [],
    blocks: [{ type: 'rows', rows: [{ label: 'Miraflores', value: '21°', command: '/clima hoy en Miraflores' }] }],
    detail: { title: 'Distritos', blocks: [{ type: 'rows', rows: [{ label: 'Ate', value: '24°', command: '/clima hoy en Ate' }, { label: 'Lurín', value: '22°' }] }] },
  });
  const renderCard = (run: ((line: string) => void) | null) => {
    if (!weather.ok) throw new Error(weather.message);
    render(<CardCommandContext.Provider value={run}><BotCardView card={weather.card} chatId="c" seq={1} jwt="j" /></CardCommandContext.Provider>);
  };

  it('on the card, tapping it runs the line', () => {
    // Arrange
    const run = vi.fn();
    renderCard(run);
    // Act
    fireEvent.click(screen.getByRole('button', { name: /Miraflores/ }));
    // Assert
    expect(run).toHaveBeenCalledWith('/clima hoy en Miraflores', 1, expect.objectContaining({ title: weatherTitle }), undefined);
  });

  describe('a button with a line (José, 05/11: «Completar» on a card that lacks a piece of data)', () => {
    const lacking = validateBotCard({ title: 'Gasto', fields: [], actions: [{ id: 'completar', label: 'Completar', style: 'primary', command: '/gastos completar 7' }, { id: 'descartar', label: 'Descartar', style: 'danger', value: 'x' }] });
    const renderLacking = (run: ((line: string) => void) | null) => {
      if (!lacking.ok) throw new Error(lacking.message);
      render(<CardCommandContext.Provider value={run}><BotCardView card={lacking.card} chatId="c" seq={4} jwt="j" /></CardCommandContext.Provider>);
    };

    it('runs its line and does not lock the card: the form can be closed and opened again', () => {
      // Arrange
      const run = vi.fn();
      const sent = vi.spyOn(globalThis, 'fetch');
      renderLacking(run);
      // Act
      fireEvent.click(screen.getByTestId('accion-tarjeta-completar'));
      // Assert
      expect(run).toHaveBeenCalledWith('/gastos completar 7', 4, expect.objectContaining({ title: 'Gasto' }), 'Completar');
      expect(sent).not.toHaveBeenCalled();
      expect((screen.getByTestId('accion-tarjeta-descartar') as HTMLButtonElement).disabled).toBe(false);
      sent.mockRestore();
    });

    it('where its answer could not be shown it is not offered, and the other buttons stay', () => {
      renderLacking(null);
      expect(screen.queryByTestId('accion-tarjeta-completar')).toBeNull();
      expect(screen.getByTestId('accion-tarjeta-descartar')).toBeTruthy();
    });
  });

  it('in the detail, it closes first: the answer lands in the chat, behind it', () => {
    const run = vi.fn();
    renderCard(run);
    fireEvent.click(screen.getByTestId('tarjeta-ver-detalle'));
    fireEvent.click(screen.getByRole('button', { name: /Ate/ }));
    expect(run).toHaveBeenCalledWith('/clima hoy en Ate', 1, expect.objectContaining({ title: weatherTitle }), undefined);
    expect(screen.queryByTestId('detalle-tarjeta')).toBeNull();
  });

  it('a row without a command is not a button', () => {
    renderCard(vi.fn());
    fireEvent.click(screen.getByTestId('tarjeta-ver-detalle'));
    expect(screen.getByText('Lurín').closest('button')).toBeNull();
  });

  it('where the answer could not be shown, the row stays still', () => {
    renderCard(null);
    expect(screen.getByText('Miraflores').closest('button')).toBeNull();
  });
});

describe('the gallery on a unit card (José via agentes, 09/11)', () => {
  const items = Array.from({ length: 6 }, (_, index) => ({ url: `https://lila.constroad.com/files/u${index}.jpg`, mime: 'image/jpeg', name: `Foto ${index + 1}` }));
  const gallery = validateBotCard({ kicker: 'DESPACHO', title: 'Unidad ABC-123', fields: [], blocks: [{ type: 'gallery', items }] });
  it('shows four thumbnails, counts the rest, and opens the viewer on the tapped one', () => {
    if (!gallery.ok) throw new Error(gallery.message);
    render(<BotCardView card={gallery.card} chatId="c" seq={2} jwt="j" />);
    expect(screen.getAllByTestId(/^bloque-galeria-\d$/)).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Ver 2 más' }).textContent).toContain('+2');
    fireEvent.click(screen.getByTestId('bloque-galeria-1'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('the map block on an attendance card (José via agentes, 09/11)', () => {
  it('shows the place name and its still map', () => {
    const marked = validateBotCard({ kicker: 'ASISTENCIA', title: 'Darío Paredes · 07:12', fields: [], blocks: [{ type: 'map', lat: -12.02, lng: -76.94, label: 'Planta Huachipa', precision_m: 12 }] });
    if (!marked.ok) throw new Error(marked.message);
    render(<BotCardView card={marked.card} chatId="c" seq={3} jwt="j" />);
    expect(screen.getByTestId('bloque-mapa')).toHaveTextContent('Planta Huachipa');
  });

  /** Portal 13/11 (visits, lv01): the visit's points in order, joined by a dotted line, each with its label. */
  it('draws a route with its points and labels', () => {
    const visit = validateBotCard({ kicker: 'VISITA TÉCNICA · V-0012', title: 'Condominio Los Álamos', fields: [], blocks: [{ type: 'map', points: [{ lat: -12.1201, lng: -77.0301, label: '1 · Ingreso' }, { lat: -12.1205, lng: -77.0309, label: '2 · Rampa' }, { lat: -12.1199, lng: -77.0312 }] }] });
    if (!visit.ok) throw new Error(visit.message);

    render(<BotCardView card={visit.card} chatId="c" seq={4} jwt="j" />);

    expect(screen.getByTestId('mapa-ruta').querySelector('polyline')?.getAttribute('stroke-dasharray')).toBeTruthy();
    expect(screen.getByTestId('punto-ruta-1')).toHaveTextContent('1 · Ingreso');
    expect(screen.getByTestId('punto-ruta-2')).toHaveTextContent('2 · Rampa');
    expect(screen.getByTestId('punto-ruta-3')).toHaveTextContent('3');
  });
});

describe('a row with a link (José 27/11: «quiero abrir cada uno»)', () => {
  const videos = validateBotCard({
    title: 'Videos',
    fields: [],
    blocks: [{ type: 'rows', rows: [{ label: 'Bacheo en Ate', value: '2:10', url: 'https://www.youtube.com/watch?v=abc' }, { label: 'Con las dos', value: '1', url: 'https://youtu.be/x', command: '/videos ver 2' }] }],
    detail: { title: 'Canales', blocks: [{ type: 'rows', rows: [{ label: 'Carlos', value: 'canal', url: 'https://www.youtube.com/@carlos' }] }] },
  });
  const renderCard = (run: ((line: string) => void) | null) => {
    if (!videos.ok) throw new Error(videos.message);
    render(<CardCommandContext.Provider value={run}><BotCardView card={videos.card} chatId="c" seq={1} jwt="j" /></CardCommandContext.Provider>);
  };

  it('opens the link in a new tab, without handing it the chat', () => {
    renderCard(vi.fn());
    const link = screen.getByTestId('fila-enlace-0');
    expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abc');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(link).toHaveTextContent('Bacheo en Ate');
  });

  it('a row with both runs its command, not the link', () => {
    const run = vi.fn();
    renderCard(run);
    fireEvent.click(screen.getByRole('button', { name: /Con las dos/ }));
    expect(run).toHaveBeenCalledWith('/videos ver 2', 1, expect.objectContaining({ title: 'Videos' }), undefined);
    expect(screen.queryByTestId('fila-enlace-1')).toBeNull();
  });

  it('the link works where commands cannot run', () => {
    renderCard(null);
    expect(screen.getByTestId('fila-enlace-0')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abc');
  });
});

/** José 16/12: «La Molina» came one letter per line beside «1,9 mm · 1 de 5 modelos». The widths are measured in the browser (scripts/e2e-dali.ts, `/card`). */
describe('a card on a narrow phone', () => {
  const narrow = validateBotCard({
    title: 'Clima',
    fields: [{ label: 'Correo', value: 'administracion@inversionesportales.com' }, { label: 'Fecha', value: '17 dic' }],
    blocks: [
      { type: 'rows', rows: [{ label: 'La Molina', value: '1,9 mm · 1 de 5 modelos', tone: 'warn' }] },
      { type: 'chips', items: ['Jue', 'Vie', 'Sáb', 'Dom', 'Lun', 'Mar'].map((label) => ({ label, tone: 'ok' })) },
    ],
  });

  it('a row keeps room for its name and wraps its value; the chips wrap; an address takes the whole row', () => {
    if (!narrow.ok) throw new Error(narrow.message);
    render(<BotCardView card={narrow.card} chatId="c" seq={1} jwt="j" />);
    expect(screen.getByTestId('fila-textos')).toHaveClass('flex-wrap');
    expect(screen.getByText('La Molina')).toHaveClass('basis-[42%]');
    expect(screen.getByTestId('bloque-chips')).toHaveClass('flex-wrap');
    expect(screen.getByText('administracion@inversionesportales.com').parentElement).toHaveClass('col-span-2');
    expect(screen.getByText('17 dic').parentElement).not.toHaveClass('col-span-2');
  });
});

describe('a row with a lane opens that lane of the card\'s thread (José 23/12: the order\'s plant and site threads)', () => {
  const order = validateBotCard({
    title: 'PEDIDO · 260 m³',
    fields: [],
    blocks: [{ type: 'rows', rows: [{ label: 'Hilo de planta', value: '3 unidades', lane: 'planta' }, { label: 'Obra', value: '1', lane: 'obra', command: '/pedido obra' }, { label: 'Hilo de obra', value: '2 unidades', lane: 'obra' }] }],
    detail: { title: 'Pedido', blocks: [{ type: 'rows', rows: [{ label: 'Hilo de obra', value: '2', lane: 'obra' }] }] },
  });
  const renderCard = (onAbrirHilo: ContextoDeLaConversacion['onAbrirHilo'], props: { still?: boolean } = {}) => {
    if (!order.ok) throw new Error(order.message);
    const conversation = { onAbrirHilo } as unknown as ContextoDeLaConversacion;
    render(<ConversacionContext.Provider value={conversation}><CardCommandContext.Provider value={vi.fn()}><BotCardView card={order.card} chatId="c" seq={12} jwt="j" {...props} /></CardCommandContext.Provider></ConversacionContext.Provider>);
  };

  it('opens this card\'s thread in the lane, titled with the row', () => {
    const open = vi.fn();
    renderCard(open);
    fireEvent.click(screen.getByTestId('fila-carril-0'));
    expect(open).toHaveBeenCalledWith(12, { lane: 'planta', title: 'Hilo de planta' });
  });

  it('a command wins over the lane', () => {
    const open = vi.fn();
    renderCard(open);
    expect(screen.queryByTestId('fila-carril-1')).toBeNull();
    expect(screen.getByTestId('fila-comando-1')).toBeInTheDocument();
  });

  it('from the detail too, which closes first', () => {
    const open = vi.fn();
    renderCard(open);
    fireEvent.click(screen.getByTestId('tarjeta-ver-detalle'));
    fireEvent.click(within(screen.getByTestId('detalle-tarjeta')).getByTestId('fila-carril-0'));
    expect(open).toHaveBeenCalledWith(12, { lane: 'obra', title: 'Hilo de obra' });
    expect(screen.queryByTestId('detalle-tarjeta')).toBeNull();
  });

  it('a thread\'s reply or a chat without threads keeps the row as plain text', () => {
    renderCard(vi.fn(), { still: true });
    expect(screen.queryByTestId('fila-carril-0')).toBeNull();
    cleanup();
    renderCard(undefined);
    expect(screen.queryByTestId('fila-carril-0')).toBeNull();
    expect(screen.getByText('Hilo de planta')).toBeInTheDocument();
  });
});

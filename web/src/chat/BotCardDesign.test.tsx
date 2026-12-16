import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { BotCard } from '@lilachat/shared';
import { BotCardView } from './BotCardView';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const URL_OF_CONSUMPTION = 'https://inframaq.constroad.com/consumos/6a9f';

/** Inframaq's consumption card as agentes sends it after Stitch a10 (José, 12/11). */
const registered: BotCard = {
  kicker: 'Consumo de planta',
  title: 'Obra Las Lomas',
  status: { label: 'Registrado', tone: 'ok' },
  accent: 'brand',
  subtitle: 'Consorcio Lomas',
  url: URL_OF_CONSUMPTION,
  fields: [],
  link: { label: 'Ver consumo', url: URL_OF_CONSUMPTION, style: 'button' },
  footer: 'Registró Wilson Zamora · 9:28',
  actions: [{ id: 'corregir', label: 'Corregir', style: 'secondary', value: 'c-1' }],
  blocks: [
    { type: 'stat', caption: 'Lecturas · mié 11 nov · 02:46 → 13:54', label: 'Producción', value: '268,00', unit: 'm³' },
    { type: 'section', title: 'Combustible', aside: 'Consumo total en planta' },
    { type: 'rows', rows: [{ label: 'PEN', mid: '24,43 gl/m³', value: '6 546,59 gl', tone: 'neutral' }] },
    { type: 'section', title: 'Agregados · Globofast Solkali', aside: '268,00 m³' },
    { type: 'tiles', items: [{ label: 'Arena primaria', value: '93,80 m³' }, { label: 'Grava 6/7', value: '67,00 m³' }] },
    { type: 'rows', rows: [{ label: 'Arena secundaria', before: '268,00', value: '261,50 m³', tone: 'warn' }] },
  ],
};
const draw = (card: BotCard = registered) => render(<BotCardView card={card} chatId="c1" seq={7} jwt="jwt" />);

describe('the consumption card of Stitch a10 on the web', () => {
  it('draws the brand bar, the subtitle and the footer with the solid «Ver consumo» button', () => {
    // Act
    draw();
    // Assert
    expect(screen.getByTestId('tarjeta-acento').className).toContain('bg-primary-brand');
    expect(screen.getByTestId('tarjeta-subtitulo').textContent).toBe('Consorcio Lomas');
    const footer = screen.getByTestId('tarjeta-pie');
    expect(within(footer).getByText('Registró Wilson Zamora · 9:28')).toBeTruthy();
    const button = within(footer).getByRole('link', { name: /Ver consumo/ });
    expect(button.getAttribute('href')).toBe(URL_OF_CONSUMPTION);
    // One UI (José 15/12): the solid link is the ink pill `.fc.on`.
    expect(button.className).toContain('bg-on-surface');
    expect(button.className).toContain('rounded-[17px]');
  });

  it('a corrected card carries the warn bar', () => {
    draw({ ...registered, accent: 'warn', status: { label: 'Corregido desde Portal', tone: 'warn' } });
    expect(screen.getByTestId('tarjeta-acento').className).toContain('bg-warning');
  });

  it('draws the inset figure, the section headers, the fuel line, the tiles and the struck value', () => {
    draw();
    const stat = screen.getByTestId('bloque-estadistica');
    expect(stat.textContent).toContain('Lecturas · mié 11 nov · 02:46 → 13:54');
    expect(stat.textContent).toContain('Producción');
    expect(stat.textContent).toContain('268,00m³');
    const sections = screen.getAllByTestId('bloque-seccion');
    expect(sections.map((one) => one.textContent)).toEqual(['CombustibleConsumo total en planta', 'Agregados · Globofast Solkali268,00 m³']);
    expect(within(sections[1]!).getByText('268,00 m³').className).toContain('font-bold');
    expect(screen.getByTestId('fila-medio').textContent).toBe('24,43 gl/m³');
    expect(screen.getByTestId('bloque-casillas').className).toContain('grid-cols-2');
    // agentes 12/11: the materials go as sent («Arena primaria»), never forced to capitals.
    expect(screen.getByText('Arena primaria').className).not.toContain('uppercase');
    expect(screen.getByTestId('fila-antes').tagName).toBe('S');
  });

  it('a tap on the body opens the consumption; a tap on a button does not', () => {
    // Arrange
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    draw();
    // Act
    fireEvent.click(screen.getByText('Combustible'));
    fireEvent.click(screen.getByTestId('accion-tarjeta-corregir'));
    // Assert
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(URL_OF_CONSUMPTION, '_blank', 'noopener,noreferrer');
    expect(screen.getByTestId('tarjeta-titulo').getAttribute('href')).toBe(URL_OF_CONSUMPTION);
  });

  it('no text of the card is cut with «…» nor clamped', () => {
    draw();
    const card = screen.getByTestId('tarjeta-bot');
    const cut = [...card.querySelectorAll('*')].filter((node) => /\b(truncate|line-clamp-\d)\b/.test(node.getAttribute('class') ?? ''));
    expect(cut).toEqual([]);
  });

  it('a card from before draws as it did: text link, no bar, no footer', () => {
    draw({ title: 'Pedido 1024', fields: [], link: { label: 'Ver en Portal', url: 'https://www.constroad.com/pedidos/1024' } });
    expect(screen.queryByTestId('tarjeta-acento')).toBeNull();
    expect(screen.queryByTestId('tarjeta-pie')).toBeNull();
    expect(screen.getByRole('link', { name: /Ver en Portal/ }).className).not.toContain('bg-primary');
  });
});

/** One UI (José 15/12, prototype `out_o9/v5` `botCard`): the card's frame, head, fields and pills. */
describe('the bot card in One UI', () => {
  const quote: BotCard = {
    kicker: 'Portal · Pedidos',
    title: '¿Confirmas el pedido 1024?',
    status: { label: 'Por confirmar', tone: 'warn' },
    fields: [{ label: 'Cliente', value: 'Obra Miraflores' }],
    actions: [{ id: 'confirm', label: 'Confirmar', style: 'primary', value: 'p' }, { id: 'cancel', label: 'Cancelar', style: 'danger', value: 'p' }],
  };

  it('is a surface of radius 20, 286 wide, with a 4 px bar on top', () => {
    draw({ ...quote, accent: 'brand' });
    const card = screen.getByTestId('tarjeta-bot');
    expect(card.className).toContain('rounded-[20px]');
    expect(card.className).toContain('max-w-[286px]');
    expect(card.className).toContain('bg-surface');
    expect(screen.getByTestId('tarjeta-acento').className).toContain('h-1');
  });

  it('the status is a borderless pill of its tone at 13 %, and the title reads 16 extrabold', () => {
    draw(quote);
    const status = screen.getByTestId('tarjeta-estado');
    expect(status.className).toContain('bg-warning/[0.13]');
    expect(status.className).toContain('text-warning');
    expect(status.className).not.toMatch(/\bborder\b/);
    expect(screen.getByText('¿Confirmas el pedido 1024?').className).toContain('text-[16px] font-extrabold');
    expect(screen.getByText('Obra Miraflores').className).toContain('text-[14px] font-bold');
  });

  it('the actions are 34 px pills: the primary in ink, the danger one in error', () => {
    draw(quote);
    const confirm = screen.getByTestId('accion-tarjeta-confirm');
    const cancel = screen.getByTestId('accion-tarjeta-cancel');
    expect(confirm.className).toContain('h-[34px]');
    expect(confirm.className).toContain('bg-on-surface text-background');
    expect(cancel.className).toContain('text-error');
    expect(cancel.className).toContain('border-outline/25');
  });
});

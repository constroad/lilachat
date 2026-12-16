import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ChatSummary } from '../../chat/types';
import { DaliInbox } from './DaliInbox';
import { chatOf, listOf, ME, minutesAgo, NOW, prospectOf } from './daliTestData';
import type { ProspectList } from './prospectsApi';

afterEach(cleanup);

const SERVICES = { mix: { key: 'venta_mezcla', name: 'Venta de mezcla' }, paving: { key: 'asfaltado', name: 'Asfaltado' } };
const DAY_MINUTES = 24 * 60;
const BOARD = [
  prospectOf({ id: 'p-hot', chatId: 'c-hot', name: 'Ricardo Huamán', score: 81, stage: 'to_quote', readyAt: minutesAgo(20), service: SERVICES.mix, summary: 'Mezcla 18 m³' }),
  prospectOf({ id: 'p-mine', chatId: 'c-mine', name: 'Elena Rojas', score: 64, stage: 'missing_info', assignee: { id: ME, name: 'José' }, service: SERVICES.paving, lastActivityAt: minutesAgo(3 * DAY_MINUTES) }),
  prospectOf({ id: 'p-asked', chatId: 'c-asked', score: 22, intent: 'information', stage: 'missing_info' }),
];

function renderInbox(overrides: { list?: ProspectList | null; chats?: ChatSummary[]; phone?: boolean; failed?: boolean; layout?: 'list' | 'board' } = {}) {
  const handlers = { onService: vi.fn(), onOpenProspect: vi.fn(), onRetry: vi.fn(), onFollowUps: vi.fn(), onLayout: vi.fn(), onNotClient: vi.fn() };
  render(
    <DaliInbox
      list={overrides.list === undefined ? listOf(BOARD) : overrides.list}
      failed={overrides.failed ?? false}
      chats={overrides.chats ?? [chatOf(), chatOf({ id: 'c-hot', name: 'Ricardo Huamán', prospect: true, unread: 2 })]}
      yo={ME}
      selectedChatId={null}
      now={NOW}
      phone={overrides.phone}
      onOpenChat={vi.fn()}
      onChatAction={vi.fn()}
      layout={overrides.layout ?? 'list'}
      board={(shown) => <p data-testid="tablero-falso">{shown.length}</p>}
      {...handlers}
    />,
  );
  return handlers;
}

describe('«No es cliente» on a row (José 16/12)', () => {
  it('is in the row\'s menu, as in the chat list, and does not open the conversation', () => {
    const handlers = renderInbox();
    fireEvent.keyDown(screen.getByTestId('menu-prospecto-p-mine'), { key: 'Enter' });
    fireEvent.click(screen.getByTestId('accion-no-es-cliente'));
    expect(handlers.onNotClient).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-mine' }));
    expect(handlers.onOpenProspect).not.toHaveBeenCalled();
  });

  it('is in sight when Dali already closed it by itself as a supplier, and only there', () => {
    const supplier = prospectOf({ id: 'p-ads', chatId: 'c-ads', name: 'Publicidad Lima SAC', stage: 'lost' });
    const handlers = renderInbox({ list: listOf([...BOARD, supplier]) });
    fireEvent.click(screen.getByTestId('vista-bandeja-all'));
    const buttons = screen.getAllByTestId(/^no-es-cliente-/);
    expect(buttons.map((one) => one.dataset.testid)).toEqual(['no-es-cliente-p-ads']);
    fireEvent.click(buttons[0]!);
    expect(handlers.onNotClient).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-ads' }));
  });
});

describe('DaliInbox (dl-01 v3)', () => {
  it('opens on «Míos» when something is mine, and «Todos» shows the rest', () => {
    renderInbox();
    expect(screen.getByTestId('vista-bandeja-mine').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Elena Rojas')).toBeTruthy();
    expect(screen.queryByText('Ricardo Huamán')).toBeNull();
    fireEvent.click(screen.getByTestId('vista-bandeja-all'));
    expect(screen.getByText('Ricardo Huamán')).toBeTruthy();
  });

  it('marks the prospect chats with something unread (the team chats live in the Chats tab)', () => {
    renderInbox();
    fireEvent.click(screen.getByTestId('vista-bandeja-all'));
    expect(screen.getByTestId('sin-leer-prospecto').textContent).toBe('2');
    expect(screen.queryByTestId('chats-del-equipo')).toBeNull();
  });

  it('says which view holds the unread chat while «Míos» has none (José 25/11)', () => {
    // Arrange / Act
    renderInbox();
    // Assert
    expect(screen.queryByTestId('vista-bandeja-mine-sin-leer')).toBeNull();
    expect(screen.getByTestId('vista-bandeja-all-sin-leer').textContent).toBe('1');
  });

  it('keeps the only-asked folded, and a prospect without a name shows a phone, not «·»', () => {
    renderInbox({ phone: true });
    fireEvent.click(screen.getByTestId('vista-bandeja-all'));
    expect(screen.queryByText('+51 949 123 824')).toBeNull();
    fireEvent.click(screen.getByTestId('solo-consultas'));
    const row = screen.getByTestId('fila-prospecto-p-asked');
    expect(row.textContent).toContain('+51 949 123 824');
    expect(row.textContent).not.toContain('·+51');
    expect(row.querySelector('svg')).toBeTruthy();
  });

  it('shows the three figures, and «Para hoy» opens today\'s follow-ups while one is due (prototype v5)', () => {
    // Arrange
    const due = prospectOf({ id: 'p-due', chatId: 'c-due', name: 'Paola Ríos', assignee: { id: ME, name: 'José' }, nextAction: { kind: 'call', at: minutesAgo(-60), assigneeId: ME } });
    const { onFollowUps } = renderInbox({ list: listOf([...BOARD, due]) });
    // Act
    fireEvent.click(screen.getByTestId('cifra-today'));
    // Assert
    expect(screen.getByTestId('cifra-late').textContent).toBe('Atrasados0seguimientos pasados de hora');
    expect(screen.getByTestId('cifra-today').textContent).toBe('Para hoy1seguimientos que faltan hoy');
    expect(screen.getByTestId('cifra-fresh').textContent).toBe('Nuevos4llegaron este mes');
    expect(screen.getByTestId('cifra-fresh').tagName).toBe('DIV');
    expect(onFollowUps).toHaveBeenCalledTimes(1);
  });

  it('each figure carries the chip that says what it counts (IA link 346)', () => {
    renderInbox();
    expect(screen.getByTestId('chip-late').textContent).toBe('seguimientos pasados de hora');
    expect(screen.getByTestId('chip-fresh').textContent).toBe('llegaron este mes');
  });

  it('Tablero takes the list\'s place, with what the search leaves, and hides the views', () => {
    // Arrange
    const { onLayout } = renderInbox({ layout: 'board' });
    // Act
    fireEvent.change(screen.getByTestId('buscar-prospecto'), { target: { value: 'elena' } });
    fireEvent.click(screen.getByTestId('vista-dali-list'));
    // Assert
    expect(screen.getByTestId('tablero-falso').textContent).toBe('1');
    expect(screen.queryByTestId('vista-bandeja-mine')).toBeNull();
    expect(onLayout).toHaveBeenCalledWith('list');
  });

  it('finds a prospect by name or number, and says when nobody matches', () => {
    // Arrange
    renderInbox();
    // Act
    fireEvent.change(screen.getByTestId('buscar-prospecto'), { target: { value: 'ricardo' } });
    // Assert
    expect(screen.getByText('Ricardo Huamán')).toBeTruthy();
    expect(screen.queryByText('Elena Rojas')).toBeNull();
    fireEvent.change(screen.getByTestId('buscar-prospecto'), { target: { value: 'nadie así' } });
    expect(screen.getByText('Nadie con ese nombre, número o servicio.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('limpiar-busqueda-prospecto'));
    expect(screen.getByText('Elena Rojas')).toBeTruthy();
  });

  it('draws the row as the prototype: what was asked, the pill and «service · origin · who»', () => {
    // Arrange / Act
    renderInbox();
    fireEvent.click(screen.getByTestId('vista-bandeja-all'));
    const row = screen.getByTestId('fila-prospecto-p-hot');
    // Assert
    expect(row.querySelector('[data-testid="pedido-prospecto"]')?.textContent).toBe('Mezcla 18 m³');
    expect(row.querySelector('[data-testid="meta-prospecto"]')?.textContent).toBe('Venta de mezcla · Directo · Sin asignar');
    expect(row.querySelector('[data-testid="puntaje-prospecto"]')?.textContent).toBe('81');
  });

  it('filters by service once the space has two', () => {
    const { onService } = renderInbox();
    fireEvent.change(screen.getByTestId('filtro-servicio'), { target: { value: 'asfaltado' } });
    expect(onService).toHaveBeenCalledWith('asfaltado');
  });

  it('offers to retry when the first reading failed', () => {
    const { onRetry } = renderInbox({ list: null, failed: true });
    fireEvent.click(screen.getByTestId('reintentar-bandeja'));
    expect(onRetry).toHaveBeenCalled();
  });
});

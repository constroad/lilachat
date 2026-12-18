import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConversacionContext, type ContextoDeLaConversacion } from './contextoDeLaConversacion';
import { ListaDeMensajes } from './ListaDeMensajes';
import type { ChatSummary, MensajeEnPantalla } from './types';

/**
 * José 10/12 (screen recording): going up slowly from the end, the list came
 * back down again and again. jsdom has no layout: the heights are set by hand.
 */
const VIEW_PX = 600;
let contentPx = 2000;

const chat = { id: 'c1', kind: 'group', name: 'flujo-caja', memberIds: ['yo', 'ana'] } as unknown as ChatSummary;
const conversation: ContextoDeLaConversacion = { yo: 'yo', jwt: '', chat, detalle: null, nombres: new Map(), citado: () => undefined, onAccion: vi.fn(), onVerFoto: vi.fn(), puedeFijar: false, fijados: new Set() };
const messages = (count: number): MensajeEnPantalla[] =>
  Array.from({ length: count }, (_, index) => ({ chatId: 'c1', seq: index + 1, senderId: 'ana', clientKey: `k${index + 1}`, kind: 'text', body: `Mensaje ${index + 1}`, at: '2026-12-10T09:00:00.000Z' }) as MensajeEnPantalla);

const listOf = (count: number, jump?: { seq: number; vez: number }, escribiendo: { id: string; name: string }[] = []) => (
  <ConversacionContext.Provider value={conversation}>
    <ListaDeMensajes mensajes={messages(count)} yo="yo" chat={chat} hayAnteriores={false} escribiendo={escribiendo} onCargarAnteriores={vi.fn()} onReintentar={vi.fn()} onDescartar={vi.fn()} onLeido={vi.fn()} salto={jump} />
  </ConversacionContext.Provider>
);
const scrollTo = (list: HTMLElement, top: number) => {
  list.scrollTop = top;
  fireEvent.scroll(list);
};

describe('the conversation and its end', () => {
  beforeEach(() => {
    contentPx = 2000;
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW_PX);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => contentPx);
  });
  afterEach(() => vi.restoreAllMocks());

  it('going up a little, a change of height does not bring the list back down', () => {
    const { rerender } = render(listOf(20));
    const list = screen.getByTestId('lista-mensajes');
    scrollTo(list, contentPx - VIEW_PX);
    fireEvent.wheel(list, { deltaY: -40 });
    scrollTo(list, contentPx - VIEW_PX - 40);
    contentPx = 2100;
    rerender(listOf(21));
    expect(list.scrollTop).toBe(2000 - VIEW_PX - 40);
  });

  it('the height changes between the wheel and its scroll: it does not bring it down either', () => {
    const { rerender } = render(listOf(20));
    const list = screen.getByTestId('lista-mensajes');
    scrollTo(list, contentPx - VIEW_PX);
    fireEvent.wheel(list, { deltaY: -40 });
    list.scrollTop = contentPx - VIEW_PX - 40;
    contentPx = 2100;
    rerender(listOf(21));
    expect(list.scrollTop).toBe(2000 - VIEW_PX - 40);
  });

  it('at the end, what arrives is followed', () => {
    const { rerender } = render(listOf(20));
    const list = screen.getByTestId('lista-mensajes');
    scrollTo(list, contentPx - VIEW_PX);
    contentPx = 2100;
    rerender(listOf(21));
    expect(list.scrollTop).toBe(2100);
  });

  // José 16/12: the «bajar» arrow covered the last message's time with the list already at the end.
  it('going to a message that is already on the last screen does not leave the arrow there', () => {
    const { rerender } = render(listOf(20));
    const list = screen.getByTestId('lista-mensajes');
    scrollTo(list, contentPx - VIEW_PX);
    rerender(listOf(20, { seq: 20, vez: 1 }));
    expect(screen.queryByTestId('btn-bajar')).toBeNull();
    contentPx = 2100;
    rerender(listOf(21, { seq: 20, vez: 1 }));
    expect(list.scrollTop).toBe(2100);
  });

  it('what is below goes away without a scroll: the arrow goes with it', () => {
    const { rerender } = render(listOf(21));
    const list = screen.getByTestId('lista-mensajes');
    scrollTo(list, contentPx - VIEW_PX);
    fireEvent.wheel(list, { deltaY: -40 });
    scrollTo(list, contentPx - VIEW_PX - 40);
    expect(screen.getByTestId('btn-bajar')).toBeTruthy();
    contentPx = 1960;
    rerender(listOf(20));
    expect(screen.queryByTestId('btn-bajar')).toBeNull();
  });

  it('pressing the arrow takes it away at once, also when there is nothing left to scroll', () => {
    render(listOf(20));
    const list = screen.getByTestId('lista-mensajes');
    scrollTo(list, 200);
    fireEvent.wheel(list, { deltaY: -40 });
    scrollTo(list, 160);
    fireEvent.click(screen.getByTestId('btn-bajar'));
    expect(screen.queryByTestId('btn-bajar')).toBeNull();
  });

  it('a message that arrives just out of sight brings the arrow with its count', () => {
    const { rerender } = render(listOf(20));
    const list = screen.getByTestId('lista-mensajes');
    scrollTo(list, contentPx - VIEW_PX);
    fireEvent.wheel(list, { deltaY: -10 });
    scrollTo(list, contentPx - VIEW_PX - 10);
    expect(screen.queryByTestId('btn-bajar')).toBeNull();
    contentPx = 2060;
    rerender(listOf(21));
    expect(screen.getByTestId('nuevos-abajo').textContent).toBe('1');
  });
});

describe('who is writing (José 17/12)', () => {
  it('shows at the end with their face and the three dots, and says who it is', () => {
    render(listOf(3, undefined, [{ id: 'ana', name: 'Ana' }]));
    const row = screen.getByTestId('escribiendo');
    expect(row).toHaveAttribute('aria-label', 'Ana está escribiendo');
    expect(row.querySelectorAll('span.rounded-full span.absolute')).toHaveLength(3);
  });
  it('nobody writing, no row', () => {
    render(listOf(3));
    expect(screen.queryByTestId('escribiendo')).toBeNull();
  });
});

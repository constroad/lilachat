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

const listOf = (count: number) => (
  <ConversacionContext.Provider value={conversation}>
    <ListaDeMensajes mensajes={messages(count)} yo="yo" chat={chat} hayAnteriores={false} escribiendo={false} onCargarAnteriores={vi.fn()} onReintentar={vi.fn()} onDescartar={vi.fn()} onLeido={vi.fn()} />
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
});

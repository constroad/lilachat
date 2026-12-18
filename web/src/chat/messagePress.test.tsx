import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConversacionContext, type ContextoDeLaConversacion } from './contextoDeLaConversacion';
import { MenuDelMensaje } from './MenuDelMensaje';
import { LONG_PRESS_MS, pressMessage, useLongPressMessage } from './messagePress';
import type { ChatSummary, MensajeEnPantalla } from './types';

/** José 17/12: on the PWA, holding a message did nothing; the APK opens its reactions and actions. */
const chat: ChatSummary = { id: 'c1', kind: 'group', name: 'Familia', memberIds: ['yo', 'ana'], lastSeq: 3, unread: 0, lastMessage: null, othersReadSeq: 0, othersDeliveredSeq: 0 };
const message: MensajeEnPantalla = { chatId: 'c1', seq: 3, senderId: 'ana', clientKey: 'k3', kind: 'text', body: 'Hola', at: new Date().toISOString() };

function Row({ onTap }: { onTap: () => void }) {
  const press = useLongPressMessage('k3', true);
  return (
    <div data-testid="row" {...press}>
      <button type="button" data-testid="photo" onClick={onTap}>foto</button>
      <MenuDelMensaje mensaje={message} mio={false} />
    </div>
  );
}

function mount(onReaccionar = vi.fn()) {
  const onTap = vi.fn();
  const context: ContextoDeLaConversacion = { yo: 'yo', jwt: 'j', chat, detalle: null, nombres: new Map(), citado: () => undefined, onAccion: vi.fn(), onVerFoto: vi.fn(), puedeFijar: false, fijados: new Set(), onReaccionar };
  render(
    <ConversacionContext.Provider value={context}>
      <Row onTap={onTap} />
    </ConversacionContext.Provider>
  );
  return { onTap, onReaccionar };
}

afterEach(() => {
  vi.useRealTimers();
  act(() => pressMessage(null));
});

/** jsdom has no PointerEvent: a mouse event carrying the pointer's type. */
const pointer = (type: string, pointerType: string, clientY = 10) => fireEvent(screen.getByTestId('photo'), Object.assign(new MouseEvent(type, { bubbles: true, clientX: 10, clientY }), { pointerType }));
const hold = (pointerType: string, ms = LONG_PRESS_MS) => {
  pointer('pointerdown', pointerType);
  act(() => vi.advanceTimersByTime(ms));
};

describe('holding a message on a touch screen', () => {
  it('opens its menu with the quick reactions, and a reaction goes', async () => {
    vi.useFakeTimers();
    const { onReaccionar } = mount();
    hold('touch');
    vi.useRealTimers();
    expect(await screen.findByTestId('accion-responder')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('reaccion-mantener-👍'));
    expect(onReaccionar).toHaveBeenCalledWith(3, '👍');
  });

  it('the finger lifting after the hold does not tap what was under it', () => {
    vi.useFakeTimers();
    const { onTap } = mount();
    hold('touch');
    pointer('pointerup', 'touch');
    fireEvent.click(screen.getByTestId('photo'));
    expect(onTap).not.toHaveBeenCalled();
  });

  it('a short tap, a scrolling finger or the mouse do not open it', () => {
    vi.useFakeTimers();
    const { onTap } = mount();
    pointer('pointerdown', 'touch');
    pointer('pointerup', 'touch');
    act(() => vi.advanceTimersByTime(LONG_PRESS_MS));
    pointer('pointerdown', 'touch');
    pointer('pointermove', 'touch', 40);
    act(() => vi.advanceTimersByTime(LONG_PRESS_MS));
    hold('mouse');
    expect(screen.queryByTestId('accion-responder')).toBeNull();
    fireEvent.click(screen.getByTestId('photo'));
    expect(onTap).toHaveBeenCalledTimes(1);
  });
});

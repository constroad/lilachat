import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BurbujaDeMensaje } from './BurbujaDeMensaje';
import { ConversacionContext, type ContextoDeLaConversacion } from './contextoDeLaConversacion';
import type { ChatSummary, MensajeEnPantalla } from './types';

const chat: ChatSummary = { id: 'c', kind: 'group', name: 'Obra', memberIds: ['yo', 'ana'], lastSeq: 9, unread: 0, lastMessage: null, othersReadSeq: 0, othersDeliveredSeq: 0 };
const context: ContextoDeLaConversacion = { yo: 'yo', jwt: 'j', chat, detalle: null, nombres: new Map(), citado: () => undefined, onAccion: vi.fn(), onVerFoto: vi.fn(), puedeFijar: false, fijados: new Set(), flat: false, onCancelUpload: vi.fn() };
const going = (extra: Partial<MensajeEnPantalla> = {}): MensajeEnPantalla => ({ chatId: 'c', seq: Number.MAX_SAFE_INTEGER, senderId: 'yo', clientKey: 'k1', kind: 'video', at: '2026-12-17T12:00:00.000Z', estado: 'enviando', progreso: 0.3, media: { mime: 'video/mp4', fileName: 'v.mp4' }, ...extra }) as MensajeEnPantalla;
const show = (mensaje: MensajeEnPantalla) =>
  render(
    <ConversacionContext.Provider value={context}>
      <BurbujaDeMensaje mensaje={mensaje} mio agrupado={false} ultimoDelGrupo conAutor={false} chat={chat} onReintentar={vi.fn()} onDescartar={vi.fn()} />
    </ConversacionContext.Provider>
  );

describe('a video on its way in the web (17/12)', () => {
  it('has its frame and its ring while it is made light and sent: the bubble was empty', () => {
    show(going());
    expect(screen.getByTestId('foto-k1-sin-miniatura')).toBeInTheDocument();
    expect(screen.getByTestId('anillo-de-subida')).toHaveAttribute('aria-valuenow', '30');
  });

  it('its × calls it off, until every byte is up', () => {
    const { unmount } = show(going());
    fireEvent.click(screen.getByTestId('cancelar-subida-k1'));
    expect(context.onCancelUpload).toHaveBeenCalledWith('k1');
    unmount();
    show(going({ progreso: 1 }));
    expect(screen.queryByTestId('cancelar-subida-k1')).toBeNull();
  });

  it('a document on its way shows its name, its ring and its ×', () => {
    show(going({ kind: 'file', media: { mime: 'application/zip', fileName: 'planos.zip' } }));
    expect(screen.getByTestId('subiendo-k1')).toHaveTextContent('planos.zip');
    expect(screen.getByTestId('cancelar-subida-k1')).toBeInTheDocument();
  });

  it('one already sent has neither', () => {
    show(going({ estado: undefined, media: { url: '/v.mp4', mime: 'video/mp4' } }));
    expect(screen.queryByTestId('cancelar-subida-k1')).toBeNull();
  });
});

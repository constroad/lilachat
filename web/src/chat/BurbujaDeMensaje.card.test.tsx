import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BurbujaDeMensaje } from './BurbujaDeMensaje';
import { ConversacionContext, type ContextoDeLaConversacion } from './contextoDeLaConversacion';
import type { ChatSummary, MensajeEnPantalla } from './types';

/** José 15/12 (take the bot's card out of the bubble, as the prototype): `.gi` + `botCard()`, no bubble, no name, no clock. */
const chat: ChatSummary = { id: 'c1', kind: 'group', name: 'planta-asfalto', memberIds: ['yo', 'inframaq'], lastSeq: 9, unread: 0, lastMessage: null, othersReadSeq: 0, othersDeliveredSeq: 0 };
const card = { kicker: 'MEDIDA DE TANQUE', title: 'Grupo Wilson', fields: [{ label: 'Tanque', value: 'INFRA PEN 2' }] };

function draw(extra: Partial<MensajeEnPantalla> = {}) {
  const context: ContextoDeLaConversacion = { yo: 'yo', jwt: 'j', chat, detalle: null, nombres: new Map([['inframaq', 'Inframaq']]), citado: () => undefined, onAccion: vi.fn(), onVerFoto: vi.fn(), puedeFijar: false, fijados: new Set(), flat: false, onViewPerson: vi.fn() };
  const message: MensajeEnPantalla = { chatId: 'c1', seq: 7, senderId: 'inframaq', clientKey: 'k7', kind: 'text', at: '2026-12-15T13:33:00.000Z', body: 'Medida de tanque', card, ...extra };
  render(
    <ConversacionContext.Provider value={context}>
      <BurbujaDeMensaje mensaje={message} mio={false} agrupado={false} ultimoDelGrupo conAutor chat={chat} flat={false} onReintentar={vi.fn()} onDescartar={vi.fn()} />
    </ConversacionContext.Provider>
  );
}

describe('a bot card in the chat', () => {
  it('goes bare beside the avatar: no bubble around it, no author name', () => {
    // Act
    draw();
    // Assert
    const bare = screen.getByTestId('tarjeta-suelta-k7');
    expect(bare.querySelector('[data-testid="tarjeta-bot"]')).not.toBeNull();
    expect(bare.closest('.bg-burbuja-ajena')).toBeNull();
    expect(screen.queryByTestId('autor-k7')).toBeNull();
    expect(screen.getByTestId('avatar-k7')).toBeInTheDocument();
  });

  it('a field observation draws its card and then the photos and videos it carries (José 25/12)', () => {
    // Arrange
    const files = [{ url: 'https://lila.constroad.com/f/1.jpg', mime: 'image/jpeg' }, { url: 'https://lila.constroad.com/f/2.mp4', mime: 'video/mp4' }];
    // Act
    draw({ card: { kicker: 'OBSERVACIÓN', title: 'Fisura en la losa', fields: [] }, files });
    // Assert
    expect(screen.getByTestId('tarjeta-bot')).toBeInTheDocument();
    expect(screen.getByTestId('album-app-foto-7-0')).toBeInTheDocument();
    expect(screen.getByTestId('album-app-foto-7-1')).toBeInTheDocument();
  });

  it('an observation with one photo draws that photo, not an empty square (José 25/12)', () => {
    // Arrange
    const files = [{ url: 'https://lila.constroad.com/f/1.jpg', thumbUrl: 'https://lila.constroad.com/f/1-t.jpg', mime: 'image/jpeg', name: 'foto-1.jpg' }];
    // Act
    draw({ card: { kicker: 'OBSERVACIÓN', title: 'Fisura en la losa', fields: [] }, files });
    // Assert
    expect(screen.getByTestId('album-app-foto-7-0').querySelector('img')).toHaveAttribute('src', 'https://lila.constroad.com/f/1-t.jpg');
  });

  it('a card with no files draws no album', () => {
    // Act
    draw({ files: [] });
    // Assert
    expect(screen.getByTestId('tarjeta-bot')).toBeInTheDocument();
    expect(screen.queryByTestId('album-app-7')).toBeNull();
  });

  it('deleted, it is a deleted message in a bubble, not a bare card', () => {
    // Act
    draw({ deletedAt: '2026-12-15T13:40:00.000Z' });
    // Assert
    expect(screen.queryByTestId('tarjeta-suelta-k7')).toBeNull();
  });
});

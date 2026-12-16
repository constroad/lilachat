import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CabeceraDeLaConversacion } from './Conversation';
import type { ChatSummary } from './types';

const channel = { id: 'c1', kind: 'group', workspaceId: 's1', channel: { visibility: 'public' }, name: 'planta', memberIds: ['u1', 'u2'] } as unknown as ChatSummary;

describe('the conversation header (José 16/12)', () => {
  it("a channel's «#» is on its tile, not in its name, as in the list and in the app", () => {
    // Arrange / Act
    render(<CabeceraDeLaConversacion chat={channel} typingName={null} showBack={false} onBack={vi.fn()} />);
    // Assert
    expect(screen.getByText('planta')).toBeInTheDocument();
    expect(screen.queryByText('#planta')).toBeNull();
  });
});

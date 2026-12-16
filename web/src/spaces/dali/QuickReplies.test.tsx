import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { subscribeComposerInserts } from '../../chat/composerInsert';
import { fetchKnowledge } from './prospectsApi';
import { QuickReplies } from './QuickReplies';

vi.mock('./prospectsApi', () => ({ fetchKnowledge: vi.fn() }));
afterEach(cleanup);

describe('QuickReplies (IA link 346)', () => {
  it('a chip per FAQ writes its answer into the field, and asks Dali once per space', async () => {
    // Arrange
    const faqs = [{ id: 'f1', question: '¿Atienden sábados?', answer: 'Sí, de 8:00 a 13:00.' }];
    vi.mocked(fetchKnowledge).mockResolvedValue({ ok: true, data: { knowledge: { services: [], catalog: [], faqs } } });
    const written: string[] = [];
    const stop = subscribeComposerInserts((text) => written.push(text));
    render(<QuickReplies jwt="jwt" spaceId="s-faq" />);
    // Act
    fireEvent.click(await screen.findByTestId('respuesta-f1'));
    render(<QuickReplies jwt="jwt" spaceId="s-faq" />);
    // Assert
    await waitFor(() => expect(screen.getAllByText('Atienden sábados')).toHaveLength(2));
    expect(written).toEqual(['Sí, de 8:00 a 13:00.']);
    expect(fetchKnowledge).toHaveBeenCalledTimes(1);
    stop();
  });

  it('draws nothing when Dali does not answer', async () => {
    vi.mocked(fetchKnowledge).mockResolvedValue({ ok: false, status: 502, message: 'x' });
    const { container } = render(<QuickReplies jwt="jwt" spaceId="s-down" />);
    await Promise.resolve();
    expect(container.textContent).toBe('');
  });
});

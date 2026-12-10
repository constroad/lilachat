import { describe, expect, it } from 'vitest';
import { deleteChatsPrompt } from './deleteChatsPrompt';

const person = { kind: 'direct' as const };
const notes = { kind: 'notas' as const };
const debt = { kind: 'notas' as const, debtId: 'd1' };

describe('deleteChatsPrompt', () => {
  it('a debt says its payments and its reminder go too', () => {
    expect(deleteChatsPrompt([debt])).toEqual({ title: '¿Eliminar esta deuda?', message: expect.stringContaining('su recordatorio deja de sonar') });
  });

  it('nobody else is named for my own notes', () => {
    expect(deleteChatsPrompt([notes])).toEqual({ title: '¿Eliminar este chat?', message: 'Se borra lo que guardaste. No se puede deshacer.' });
  });

  it('a conversation stays with the other person', () => {
    expect(deleteChatsPrompt([person]).message).toBe('Se borran los mensajes de este teléfono. La otra persona los sigue teniendo.');
  });

  it('several with a debt among them say so', () => {
    const prompt = deleteChatsPrompt([person, debt]);
    expect(prompt.title).toBe('¿Eliminar 2 chats?');
    expect(prompt.message).toContain('La otra persona los sigue teniendo. Las deudas elegidas');
  });
});

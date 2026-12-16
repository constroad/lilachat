import { describe, expect, it } from 'vitest';
import { chatInfoLine, leaveLabel } from './chatInfoLine.js';

const base = { kind: 'group' as const, members: 12, channel: false };

describe('chatInfoLine', () => {
  it('a channel says its space', () => {
    expect(chatInfoLine({ ...base, channel: true, spaceName: 'CONSTROAD' })).toBe('Canal de CONSTROAD · 12 miembros');
    expect(chatInfoLine({ ...base, channel: true })).toBe('Canal · 12 miembros');
  });
  it('a group, a person and the chat with yourself', () => {
    expect(chatInfoLine({ ...base, members: 1 })).toBe('Grupo · 1 miembro');
    expect(chatInfoLine({ kind: 'direct', members: 2, channel: false, phone: '960397018' })).toBe('960 397 018');
    expect(chatInfoLine({ kind: 'notas', members: 1, channel: false })).toBe('Solo tú lo ves');
  });
});

describe('leaveLabel', () => {
  it('a channel is left as a channel', () => {
    expect(leaveLabel(true)).toBe('Salir del canal');
    expect(leaveLabel(false)).toBe('Salir del grupo');
  });
});

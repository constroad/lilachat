import { describe, expect, it } from 'vitest';
import type { ChatSummary } from '../types';
import { groupTargets, NEW_SELF_TARGET, orderSources, ownChatTargets, targetName, targetOfChat, type TargetSource } from './forwardTargetGroups';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const chat = (id: string, extra: Partial<ChatSummary> = {}): ChatSummary => ({ id, kind: 'direct', memberIds: [], name: id, ...extra }) as ChatSummary;
const target = (id: string, at: string, extra: object = {}) => ({ id, nombre: id, ultimoEn: at, ...extra });
const source = (id: string, title: string, chats: ReturnType<typeof target>[], extra: Partial<TargetSource> = {}): TargetSource => ({ id, title, chats, ...extra });

describe('targetOfChat', () => {
  it('names a channel with its #', () => {
    // Arrange
    const channel = chat('c1', { kind: 'group', name: 'general', channel: { visibility: 'public' } });
    // Act
    const shown = targetOfChat(channel);
    // Assert
    expect(shown.nombre).toBe('#general');
    expect(shown.esGrupo).toBe(true);
  });

  it('falls back to the phone, then to «Conversación»', () => {
    expect(targetOfChat(chat('a', { name: undefined, phone: '999' })).nombre).toBe('999');
    expect(targetOfChat(chat('b', { name: undefined })).nombre).toBe('Conversación');
  });
});

describe('ownChatTargets', () => {
  it('adds a «Tú» to create when there is none', () => {
    expect(ownChatTargets([chat('a')]).map((one) => one.id)).toEqual(['a', NEW_SELF_TARGET]);
  });

  it('keeps the existing «Tú» and adds nothing', () => {
    expect(ownChatTargets([chat('me', { propio: true })]).map((one) => one.nombre)).toEqual(['Tú']);
  });
});

describe('orderSources', () => {
  const own = source('x', 'x', []);
  const spaces = [source('s1', 'Uno', []), source('s2', 'Test', [])];

  it('puts the open space first, then the own chats, then the rest', () => {
    // Act
    const ordered = orderSources({ ownChats: own, spaces, currentSpaceId: 's2' });
    // Assert
    expect(ordered.map((one) => one.title)).toEqual(['Test', 'Chats personales', 'Uno']);
  });

  it('starts with the own chats when no space is open', () => {
    expect(orderSources({ ownChats: own, spaces, currentSpaceId: null }).map((one) => one.title)).toEqual(['Chats personales', 'Uno', 'Test']);
  });
});

describe('groupTargets', () => {
  const sources = [
    source('test', 'Test', [target('general', '2026-12-14T10:00:00Z'), target('obras', '2026-12-14T11:00:00Z')]),
    source('personal', 'Chats personales', [target('Ana', '2026-12-13T10:00:00Z')]),
    source('otro', 'Otro', [target('ventas', '2026-12-12T10:00:00Z'), target('general', '2026-12-14T10:00:00Z')]),
  ];

  it('groups by source, most recent first, and lists a shared channel once', () => {
    // Act
    const groups = groupTargets({ sources, frequencies: {}, query: '', now: NOW });
    // Assert
    expect(groups.map((group) => [group.title, group.chats.map((one) => one.id)])).toEqual([
      ['Test', ['obras', 'general']],
      ['Chats personales', ['Ana']],
      ['Otro', ['ventas']],
    ]);
  });

  it('puts the frequent ones on top and out of their group', () => {
    // Arrange
    const frequencies = { ventas: { puntaje: 3, en: NOW } };
    // Act
    const groups = groupTargets({ sources, frequencies, query: '', now: NOW });
    // Assert
    expect(groups[0]).toMatchObject({ title: 'Chats frecuentes', chats: [expect.objectContaining({ id: 'ventas' })] });
    expect(groups.map((group) => group.title)).not.toContain('Otro');
  });

  it('filters every group without accents and drops the empty ones', () => {
    // Arrange
    const withAccent = [source('s', 'S', [target('Obrás', '2026-12-14T10:00:00Z'), target('caja', '2026-12-14T10:00:00Z')])];
    // Act
    const groups = groupTargets({ sources: [...withAccent, ...sources], frequencies: { caja: { puntaje: 1, en: NOW } }, query: 'obras', now: NOW });
    // Assert
    expect(groups.map((group) => [group.title, group.chats.map((one) => one.id)])).toEqual([
      ['S', ['Obrás']],
      ['Test', ['obras']],
    ]);
  });

  it('never offers a secret chat', () => {
    const secret = [source('p', 'P', [target('s', '2026-12-14T10:00:00Z', { cifrado: true })])];
    expect(groupTargets({ sources: secret, frequencies: {}, query: '', now: NOW })).toEqual([]);
  });

  it('keeps a space that is still loading, but not while searching', () => {
    const loading = [source('l', 'Cargando', [], { loading: true })];
    expect(groupTargets({ sources: loading, frequencies: {}, query: '', now: NOW })).toEqual([{ key: 'l', title: 'Cargando', chats: [], loading: true }]);
    expect(groupTargets({ sources: loading, frequencies: {}, query: 'x', now: NOW })).toEqual([]);
  });
});

describe('targetName', () => {
  it('finds a chosen target in any source, or gives an empty name', () => {
    const sources = [source('a', 'A', [target('x', '')]), source('b', 'B', [target('y', '')])];
    expect(targetName(sources, 'y')).toBe('y');
    expect(targetName(sources, 'z')).toBe('');
  });
});

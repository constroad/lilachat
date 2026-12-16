import { describe, expect, it } from 'vitest';
import { CALL_MENU, chatMenuOptions, GROUP_CALL_MENU } from './chatHeaderMenu';

/** José, 21/10: the ⋮ opened the same as the avatar; WhatsApp's has options. */
describe('chat header menu', () => {
  it('a group: add members, info, media, search and mute', () => {
    expect(chatMenuOptions({ kind: 'group', muted: false }).map((option) => option.label)).toEqual(['Agregar miembros', 'Info del grupo', 'Medios del grupo', 'Buscar', 'Silenciar notificaciones', 'Fondo del chat']);
  });

  it('a channel says channel', () => {
    expect(chatMenuOptions({ kind: 'channel', muted: false }).map((option) => option.label)).toEqual(['Agregar miembros', 'Info del canal', 'Medios del canal', 'Buscar', 'Silenciar notificaciones', 'Fondo del chat']);
  });

  it('a 1:1: the contact, its media, search and mute', () => {
    expect(chatMenuOptions({ kind: 'direct', muted: false }).map((option) => option.id)).toEqual(['info', 'media', 'search', 'mute', 'background']);
    expect(chatMenuOptions({ kind: 'direct', muted: false })[0]!.label).toBe('Ver contacto');
  });

  it('muted, it offers to turn the notifications back on', () => {
    expect(chatMenuOptions({ kind: 'direct', muted: true }).at(-2)).toEqual({ id: 'unmute', label: 'Activar notificaciones' });
  });

  it('notes to myself have nothing to mute and nobody to add', () => {
    expect(chatMenuOptions({ kind: 'notes', muted: false }).map((option) => option.id)).toEqual(['info', 'media', 'search', 'background']);
  });

  it('every chat offers «Fondo del chat» last (José 15/12, prototype o9 v5)', () => {
    for (const kind of ['group', 'channel', 'direct', 'notes'] as const) expect(chatMenuOptions({ kind, muted: false }).at(-1)).toEqual({ id: 'background', label: 'Fondo del chat' });
  });

  it('the call menu: voice, video, scheduling and a link, like the camera with its arrow in WhatsApp (pending 42)', () => {
    expect(CALL_MENU.map((option) => option.label)).toEqual(['Llamada de voz', 'Videollamada', 'Programar llamada', 'Crear enlace de llamada']);
  });
});

describe('the call menu of a group (pending 56)', () => {
  it('offers only voice and video: a scheduled call and a link are for a 1:1', () => {
    expect(GROUP_CALL_MENU.map((option) => option.label)).toEqual(['Llamada grupal de voz', 'Videollamada grupal']);
  });

  it('a notes chat offers to sort its links by category, and to stop (José 18/11)', () => {
    expect(chatMenuOptions({ kind: 'notes', muted: false, linksSorted: false }).at(-2)).toEqual({ id: 'link-sorting', label: 'Ordenar enlaces por categoría' });
    expect(chatMenuOptions({ kind: 'notes', muted: false, linksSorted: true }).at(-2)).toEqual({ id: 'link-sorting', label: 'Dejar de ordenar enlaces' });
  });

  it('other chats never offer it', () => {
    expect(chatMenuOptions({ kind: 'group', muted: false, linksSorted: false }).some((option) => option.id === 'link-sorting')).toBe(false);
  });
});

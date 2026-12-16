import { describe, expect, it } from 'vitest';
import { AVATAR_TONES, avatarToneOf, channelToneOf, initialsOfName } from './channelTone.js';
import { unreadChatCount } from './filtrosDeChats.js';

describe('avatarToneOf', () => {
  it('returns the same tone for the same key', () => {
    // Arrange
    const key = 'Ana Torres';
    // Act
    const first = avatarToneOf(key);
    const second = avatarToneOf(key);
    // Assert
    expect(first).toBe(second);
    expect(AVATAR_TONES).toContain(first);
  });

  it('keeps the hash the APK avatars already use', () => {
    // The APK painted people with this hash before it moved to shared: a person keeps their color.
    expect(avatarToneOf('')).toBe('avatar-1');
    expect(avatarToneOf('a')).toBe(AVATAR_TONES[97 % AVATAR_TONES.length]);
  });

  it('spreads different names over more than one tone', () => {
    const names = ['general', 'obra-miraflores', 'planta-asfalto', 'flota', 'flujo-caja', 'mantenimiento', 'ventas'];
    const tones = new Set(names.map(avatarToneOf));
    expect(tones.size).toBeGreaterThan(2);
  });
});

describe('initialsOfName', () => {
  it('two letters, from two words or from one; nothing for a phone number', () => {
    expect(initialsOfName('Ana Torres')).toBe('AT');
    expect(initialsOfName('carla')).toBe('CA');
    expect(initialsOfName('+51 999 000 111')).toBeNull();
    expect(initialsOfName(' ')).toBeNull();
  });
});

describe('channelToneOf', () => {
  it('ignores the leading #, spaces and case of a channel name', () => {
    expect(channelToneOf('#General')).toBe(channelToneOf('general'));
    // The chat's header names it «# planta»: violet there and blue in the list (emulator, 16/12).
    expect(channelToneOf('# planta')).toBe(channelToneOf('planta'));
    expect(channelToneOf('  obra-miraflores ')).toBe(channelToneOf('Obra-Miraflores'));
  });

  it('gives a tone even without a name', () => {
    expect(AVATAR_TONES).toContain(channelToneOf(null));
    expect(AVATAR_TONES).toContain(channelToneOf(undefined));
    expect(AVATAR_TONES).toContain(channelToneOf('###'));
  });
});

describe('unreadChatCount', () => {
  it('counts chats with unread messages or marked unread, once each', () => {
    const chats = [{ unread: 3 }, { unread: 0, markedUnread: true }, { unread: 0 }, { unread: 1, markedUnread: true }];
    expect(unreadChatCount(chats)).toBe(3);
  });

  it('is zero for an empty or missing list', () => {
    expect(unreadChatCount([])).toBe(0);
    expect(unreadChatCount(null)).toBe(0);
  });
});

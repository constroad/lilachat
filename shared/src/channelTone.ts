/**
 * The tone of an avatar without a photo, by name (FL13), now shared so a
 * channel can wear one too (One UI redesign, batch 1, José 15/12): a channel
 * gets a fixed color per name from the same palette as people. The tones are
 * theme classes (`bg-avatar-1`…), never hex.
 */
export const AVATAR_TONES = ['avatar-1', 'avatar-2', 'avatar-3', 'avatar-4', 'avatar-5', 'avatar-6'] as const;
export type AvatarTone = (typeof AVATAR_TONES)[number];

/** One tone per name: the same person wears it everywhere. */
export function avatarToneOf(key: string): AvatarTone {
  let hash = 0;
  for (const character of key) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length]!;
}

/** «#General» and «general» are the same channel: same tone. */
export function channelToneOf(name: string | null | undefined): AvatarTone {
  return avatarToneOf((name ?? '').replace(/^[#\s]+/, '').trim().toLowerCase());
}

const firstLetter = (word: string): string => [...word].find((character) => /\p{L}/u.test(character)) ?? '';

/** «Ana Torres» → «AT», «carla» → «CA»; a phone number has no initials (it wears the person icon, as WhatsApp). */
export function initialsOfName(name: string): string | null {
  const words = name.trim().split(/\s+/).filter((word) => firstLetter(word));
  if (words.length === 0) return null;
  if (words.length === 1) return [...words[0]!].filter((character) => /\p{L}/u.test(character)).slice(0, 2).join('').toUpperCase();
  return (firstLetter(words[0]!) + firstLetter(words[1]!)).toUpperCase();
}

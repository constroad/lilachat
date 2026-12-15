/**
 * The tone of an avatar without a photo, by name (FL13), now shared so a
 * channel can wear one too (One UI redesign, batch 1, José 15/12): a channel
 * gets a fixed color per name from the same palette as people. The tones are
 * theme classes (`bg-avatar-1`…), never hex.
 */
export const AVATAR_TONES = ['avatar-1', 'avatar-2', 'avatar-3', 'avatar-4', 'avatar-5'] as const;
export type AvatarTone = (typeof AVATAR_TONES)[number];

/** Same hash the APK avatars used since FL13: a person keeps their color. */
export function avatarToneOf(key: string): AvatarTone {
  let hash = 0;
  for (const character of key) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length]!;
}

/** «#General» and «general» are the same channel: same tone. */
export function channelToneOf(name: string | null | undefined): AvatarTone {
  return avatarToneOf((name ?? '').trim().replace(/^#+/, '').toLowerCase());
}

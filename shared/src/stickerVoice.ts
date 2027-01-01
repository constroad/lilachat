/**
 * A voice as a sticker's sound (José 27/11: Latin Spanish voices, admins only, only Valeria and Daniel).
 * The person writes a short phrase and picks a voice; agentes speaks it (Voice Studio, on José's machine)
 * and the server keeps the audio as the sticker's sound. Only a space owner or admin can use it.
 */
import { canManageMembers, type WorkspaceRole } from './workspaces.js';

export type StickerVoiceId = 'valeria' | 'daniel';
export type StickerVoice = { id: StickerVoiceId; label: string; detail: string };

/** Peruvian voices (José 01/01/2027: Camila reads `valeria`, Alex reads `daniel`; ids unchanged); never Lila's (Lucía), Lumi's (Mateo) or José's clone. */
export const STICKER_VOICES: readonly StickerVoice[] = [
  { id: 'valeria', label: 'Camila', detail: 'Peruana · mujer' },
  { id: 'daniel', label: 'Alex', detail: 'Peruano · hombre' },
];

/** The longest phrase agentes speaks for a sticker: it has to fit in 6 seconds. */
export const MAX_VOICE_TEXT = 120;

export function stickerVoiceOf(voiceId: string): StickerVoice | null {
  return STICKER_VOICES.find((voice) => voice.id === voiceId) ?? null;
}

/** Voice Studio is one machine: only a space owner or admin gets it. */
export function canUseStickerVoice(role: WorkspaceRole | null | undefined): boolean {
  return role ? canManageMembers(role) : false;
}

/**
 * The space a voice is asked from (its agentes app signs it and its daily cap counts it): the open one when I manage
 * it, otherwise the first space I manage (José 27/11: in Personal or a direct chat «Voz» did not show). Null for
 * whoever manages no space.
 */
export function stickerVoiceSpaceOf(openSpaceId: string | null | undefined, spaces: ReadonlyArray<{ id: string; role: WorkspaceRole }> | null | undefined): string | null {
  if (!spaces) return null;
  const managed = spaces.filter((space) => canUseStickerVoice(space.role));
  return (managed.find((space) => space.id === openSpaceId) ?? managed[0])?.id ?? null;
}

/** The phrase to speak, trimmed, or null when it is empty, too long or not text. */
export function voiceTextOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  return text.length > 0 && text.length <= MAX_VOICE_TEXT ? text : null;
}

/** The stored file's name says which voice it is, so the sticker can name it later. */
export function stickerVoiceFileName(voiceId: StickerVoiceId): string {
  return `sticker-voz-${voiceId}.m4a`;
}

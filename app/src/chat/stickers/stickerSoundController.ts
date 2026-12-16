import { shouldReplaySound } from '@lilachat/shared';
import type { SoundOutcome } from './stickerSoundStatus';

/**
 * The sound of a sticker in the chat (José 26/11, design ss-03): it never
 * plays by itself; a tap on its speaker plays it `STICKER_SOUND_PLAYS` times
 * in a row, a second tap stops it, and only one sticker sounds at a time.
 * The player is created on the tap and released when it ends: players kept
 * alive made the app slow (`winkSounds.ts`, 21/10). A sound that fails or that
 * something else pauses stops showing as playing (José 07/12). Only the first
 * is reported: a call, another app's audio or leaving the app pause a sound
 * every day, and each one reached José as a red crash (15/12). Pure: the player
 * comes in.
 */
export type LoopPlayer = {
  play: () => void;
  /** Back to the beginning, for the next play. */
  rewind: () => void;
  release: () => void;
};

export type CreateLoopPlayer = (url: string, onOutcome: (outcome: SoundOutcome) => void) => LoopPlayer;

/** `replay` says whether another play follows the ones done; a sheet's listen plays once (José 27/11). */
export type SoundControllerOptions = { replay?: (playsDone: number) => boolean };

/** Which sound it was, without its host or its query (a signature never reaches a log). */
const soundNameOf = (url: string): string => url.split(/[?#]/)[0]!.split('/').pop() ?? '';

type Current = { id: string; url: string; player: LoopPlayer; playsDone: number };

export function createStickerSoundController(createPlayer: CreateLoopPlayer, report: (where: string, error: unknown) => void, options: SoundControllerOptions = {}) {
  const replay = options.replay ?? shouldReplaySound;
  let current: Current | null = null;
  const listeners = new Set<() => void>();
  const announce = () => listeners.forEach((listener) => listener());

  const release = (player: LoopPlayer) => {
    try {
      player.release();
    } catch (error) {
      report('stickerSound.release', error);
    }
  };

  /** Stops what is sounding (only `id`'s, when given). */
  const stop = (id?: string) => {
    if (!current || (id !== undefined && current.id !== id)) return;
    const { player } = current;
    current = null;
    release(player);
    announce();
  };

  const finished = (playing: Current) => {
    playing.playsDone += 1;
    if (!replay(playing.playsDone)) return stop(playing.id);
    try {
      playing.player.rewind();
      playing.player.play();
    } catch (error) {
      report('stickerSound.replay', error);
      stop(playing.id);
    }
  };

  /** What a player says counts only while it is the one sounding. */
  const settle = (playing: Current | null, outcome: SoundOutcome) => {
    if (!playing || current !== playing) return;
    if (outcome.kind === 'finished') return finished(playing);
    if (outcome.kind === 'failed') report('stickerSound.load', new Error(`${outcome.reason} (${soundNameOf(playing.url)})`));
    stop(playing.id);
  };

  const start = (id: string, url: string) => {
    stop();
    try {
      let started: Current | null = null;
      const player = createPlayer(url, (outcome) => settle(started, outcome));
      started = { id, url, player, playsDone: 0 };
      current = started;
      player.play();
    } catch (error) {
      report('stickerSound.play', error);
      stop();
      return;
    }
    announce();
  };

  /** The speaker's tap: plays this sticker's sound (stopping any other), or stops it. */
  const toggle = (id: string, url: string) => (current?.id === id ? stop(id) : start(id, url));

  return {
    toggle,
    /** Plays from the beginning, even when it is already sounding. */
    play: start,
    stop,
    playingId: (): string | null => current?.id ?? null,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type StickerSoundController = ReturnType<typeof createStickerSoundController>;

/** The sound's key for a message: the same in the chat, a channel row and a thread, so one at a time holds everywhere. */
export const stickerSoundKey = (message: { chatId: string; seq: number }): string => `${message.chatId}:${message.seq}`;

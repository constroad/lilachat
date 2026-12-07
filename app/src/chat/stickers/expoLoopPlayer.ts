import { createAudioPlayer } from 'expo-audio';
import { reportarError } from '../../ui/reportarError';
import { disposeSoundPlayer } from '../disposeSoundPlayer';
import type { LoopPlayer } from './stickerSoundController';
import { createSoundStatusReader, type SoundOutcome } from './stickerSoundStatus';

/** One expo-audio player per play, disposed when the plays end or the sound is stopped. */
export function createExpoLoopPlayer(url: string, onOutcome: (outcome: SoundOutcome) => void): LoopPlayer {
  const player = createAudioPlayer({ uri: url });
  const reader = createSoundStatusReader();
  const listening = player.addListener('playbackStatusUpdate', (status) => {
    const outcome = reader.read(status);
    if (outcome) onOutcome(outcome);
  });
  return {
    play: () => player.play(),
    rewind: () => void player.seekTo(0),
    release: () => {
      listening.remove();
      disposeSoundPlayer(player, (error) => reportarError('stickerSound.dispose', error));
    },
  };
}

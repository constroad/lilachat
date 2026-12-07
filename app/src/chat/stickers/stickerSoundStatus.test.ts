import { describe, expect, it } from 'vitest';
import { createSoundStatusReader, type SoundStatus } from './stickerSoundStatus';

const status = (changes: Partial<SoundStatus> = {}): SoundStatus => ({ didJustFinish: false, playing: false, playbackState: 'ready', error: null, ...changes });

/** José 07/12: the speaker said «playing» and nothing sounded. The player's own status says when that is a lie. */
describe('createSoundStatusReader', () => {
  it('says nothing while the sound loads and plays', () => {
    const reader = createSoundStatusReader();
    expect(reader.read(status({ playbackState: 'buffering' }))).toBeNull();
    expect(reader.read(status())).toBeNull();
    expect(reader.read(status({ playing: true }))).toBeNull();
  });

  it('says it finished', () => {
    const reader = createSoundStatusReader();
    reader.read(status({ playing: true }));
    expect(reader.read(status({ didJustFinish: true, playbackState: 'ended' }))).toEqual({ kind: 'finished' });
  });

  it('says it failed, with the reason, when the file cannot be played', () => {
    const reader = createSoundStatusReader();
    expect(reader.read(status({ playbackState: 'idle', error: 'Source error' }))).toEqual({ kind: 'failed', reason: 'Source error' });
  });

  it('says it was interrupted when something else paused a sound that was playing', () => {
    const reader = createSoundStatusReader();
    reader.read(status({ playing: true }));
    expect(reader.read(status())).toEqual({ kind: 'interrupted' });
    expect(reader.read(status())).toBeNull();
  });

  it('does not take the end, the rewind or a buffering pause for an interruption', () => {
    const reader = createSoundStatusReader();
    reader.read(status({ playing: true }));
    reader.read(status({ didJustFinish: true, playbackState: 'ended' }));
    expect(reader.read(status({ playbackState: 'ended' }))).toBeNull();
    expect(reader.read(status({ playbackState: 'buffering' }))).toBeNull();
    expect(reader.read(status())).toBeNull();
    reader.read(status({ playing: true }));
    expect(reader.read(status({ playbackState: 'buffering' }))).toBeNull();
    expect(reader.read(status({ playbackState: 'idle' }))).toBeNull();
  });
});

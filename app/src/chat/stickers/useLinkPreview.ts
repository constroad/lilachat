import { useEffect, useRef, useState } from 'react';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import type { LinkTrim } from '@lilachat/shared';
import { shouldLoopBack } from './videoStickerTrim';

const MS_PER_SECOND = 1_000;
/** Often enough to loop the trim on time and move the playhead smoothly. */
const TIME_UPDATE_S = 0.1;

/**
 * The preview of «Recortar» (design sl-07): the server's light preview played
 * by streaming, only the trim, with play/pause, loop and sound buttons. It
 * starts playing in a loop with sound off, as the gallery's editor.
 */
export function useLinkPreview(uri: string, trim: LinkTrim) {
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(true);
  const player = useVideoPlayer(uri, (created) => {
    created.muted = true;
    created.timeUpdateEventInterval = TIME_UPDATE_S;
    created.currentTime = trim.startMs / MS_PER_SECOND;
    created.play();
  });
  const latest = useRef({ trim, loop });
  latest.current = { trim, loop };

  useEffect(() => {
    const onTime = player.addListener('timeUpdate', ({ currentTime }) => {
      const window = latest.current.trim;
      if (!shouldLoopBack(currentTime * MS_PER_SECOND, window)) return;
      player.currentTime = window.startMs / MS_PER_SECOND;
      if (latest.current.loop) return;
      player.pause();
      setPlaying(false);
    });
    return () => onTime.remove();
  }, [player]);

  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);

  /** After the trim moved: back to its start, playing. */
  const restart = (next: LinkTrim) => {
    player.currentTime = next.startMs / MS_PER_SECOND;
    player.play();
    setPlaying(true);
  };
  const togglePlay = () => {
    if (playing) player.pause();
    else player.play();
    setPlaying(!playing);
  };
  const stop = () => {
    player.pause();
    setPlaying(false);
  };

  return { player, loop, muted, playing, restart, togglePlay, stop, toggleLoop: () => setLoop((on) => !on), toggleSound: () => setMuted((off) => !off) };
}

export type LinkPreview = ReturnType<typeof useLinkPreview>;

/** Where the preview is now (ms), for the playhead over the filmstrip; only this hook re-renders with it. */
export function usePlayheadMs(player: VideoPlayer): number {
  const [atMs, setAtMs] = useState(0);
  useEffect(() => {
    const onTime = player.addListener('timeUpdate', ({ currentTime }) => setAtMs(Math.round(currentTime * MS_PER_SECOND)));
    return () => onTime.remove();
  }, [player]);
  return atMs;
}

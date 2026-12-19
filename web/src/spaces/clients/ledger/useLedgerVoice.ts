import { useCallback, useEffect, useRef, useState } from 'react';
import type { LedgerLine, LedgerTurn } from '@lilachat/shared';
import { playSpoken } from '../../../chat/voice/useLilaTalk';

type Playing = { current: HTMLAudioElement | null };

/** Obrix's voice for a line of «Cuenta»: the server builds what it says from its facts. Not played if it was stopped meanwhile. */
async function playLine(jwt: string, spaceId: string, line: LedgerLine, playing: Playing, still: () => boolean): Promise<void> {
  const response = await fetch('/api/voice/say-line', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ spaceId, line }) }).catch(() => null);
  if (still()) await playSpoken(response, playing);
}

export type LedgerVoiceParams = { jwt: string; spaceId: string; /** Where the space's assistant is on and agentes can speak. */ on: boolean };

/**
 * Obrix answers aloud (José 18/12: answer me with audio): each line of a turn, one after another. A new turn, the
 * mute or leaving the window stops what was playing.
 */
export function useLedgerVoice({ jwt, spaceId, on }: LedgerVoiceParams) {
  const playing = useRef<HTMLAudioElement | null>(null);
  const round = useRef(0);
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const mutedNow = useRef(muted);
  mutedNow.current = muted;

  const stop = useCallback(() => {
    round.current += 1;
    playing.current?.pause();
    setSpeaking(false);
  }, []);
  useEffect(() => stop, [stop]);

  const speak = useCallback(async (turn: LedgerTurn) => {
    if (!on || mutedNow.current) return;
    stop();
    const mine = round.current;
    const still = () => round.current === mine && !mutedNow.current;
    setSpeaking(true);
    for (const said of turn.said) {
      if (!still()) break;
      if (said.line) await playLine(jwt, spaceId, said.line, playing, still);
    }
    if (round.current === mine) setSpeaking(false);
  }, [jwt, spaceId, on, stop]);

  const toggleMute = useCallback(() => {
    const next = !mutedNow.current;
    if (next) stop();
    mutedNow.current = next;
    setMuted(next);
  }, [stop]);

  return { on, muted, speaking, speak, stop, toggleMute };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LedgerLine, LedgerTurn } from '@lilachat/shared';
import { BASE_URL } from '../../../api/client';
import { playSpoken, type Playing } from '../../../chat/voice/useLilaTalk';

const SAY_TIMEOUT_MS = 20_000;

/** Obrix's voice for a line of «Cuenta»: the server builds what she says from its facts. */
async function playLine(jwt: string, spaceId: string, line: LedgerLine, playing: Playing): Promise<boolean> {
  const response = await fetch(`${BASE_URL}/api/voice/say-line`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ spaceId, line }), signal: AbortSignal.timeout(SAY_TIMEOUT_MS) }).catch(() => null);
  return playSpoken(response, `obrix-line-${Date.now()}`, playing);
}

/**
 * Obrix answers aloud (José 18/12, «que me responda con audio»): each answer of a message is read once, after it is on
 * screen. No microphone stays open: the person records a note and sends it, as in any chat. `on` is false where the space
 * has no assistant or agentes cannot speak; muted, the answer is only written.
 */
export function useLedgerVoice({ jwt, spaceId, on }: { jwt: string; spaceId: string; on: boolean }) {
  const playing = useRef<{ stop: () => void } | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      playing.current?.stop();
    };
  }, []);

  const speak = useCallback(async (turn: LedgerTurn) => {
    playing.current?.stop();
    for (const said of turn.said) {
      if (!on || mutedRef.current || !alive.current || !said.line) continue;
      await playLine(jwt, spaceId, said.line, playing);
    }
  }, [jwt, spaceId, on]);

  const mute = useCallback((off: boolean) => {
    mutedRef.current = off;
    setMuted(off);
    if (off) playing.current?.stop();
  }, []);
  /** Before recording: her voice stops, so the note does not hear her. */
  const hush = useCallback(() => playing.current?.stop(), []);
  return { on, muted, mute, speak, hush };
}

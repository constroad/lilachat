import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ledgerTalkPorts, LilaTalk, type LedgerDesk, type LedgerLine, type LedgerTurn, type TalkView } from '@lilachat/shared';
import { BASE_URL } from '../../../api/client';
import type { NotaGrabada } from '../../../chat/useGrabadorDeVoz';
import { writeNote } from '../../../chat/voice/dictate';
import { turnVoiceLight } from '../../../chat/voice/liveVoice';
import { playSpoken, useTalkRecorder, type Playing } from '../../../chat/voice/useLilaTalk';
import type { LedgerPhoto } from './useLedgerChat';

const CLOSED: TalkView = { phase: 'closed', lines: [], proposal: null, voiceOff: false };
const closed = () => CLOSED;
const noWatch = () => () => undefined;
const SAY_TIMEOUT_MS = 20_000;

/** Obrix's voice for a line of «Cuenta»: the server builds what she says from its facts. */
async function playLine(jwt: string, spaceId: string, line: LedgerLine, playing: Playing): Promise<boolean> {
  const response = await fetch(`${BASE_URL}/api/voice/say-line`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ spaceId, line }), signal: AbortSignal.timeout(SAY_TIMEOUT_MS) }).catch(() => null);
  return playSpoken(response, `obrix-line-${Date.now()}`, playing);
}

export type LedgerTalkParams = { jwt: string; spaceId: string; chatId: string; desk: LedgerDesk<LedgerPhoto> };

/**
 * The microphone of «Cuenta» in the app (José 18/12), the twin of the web's `useLedgerTalk`: open until one says «eso es todo»
 * or taps the X. Each phrase becomes words, goes to the desk, and what Obrix answers is read aloud while the microphone is
 * closed, so it never hears her.
 */
export function useLedgerTalk({ jwt, spaceId, chatId, desk }: LedgerTalkParams) {
  const playing = useRef<{ stop: () => void } | null>(null);
  const [talk, setTalk] = useState<LilaTalk<NotaGrabada> | null>(null);
  const talkRef = useRef<LilaTalk<NotaGrabada> | null>(null);
  const closing = useRef(false);

  const end = useCallback(() => {
    const open = talkRef.current;
    talkRef.current = null;
    closing.current = false;
    turnVoiceLight(false);
    playing.current?.stop();
    open?.close();
    setTalk(null);
  }, []);

  const start = useCallback(() => {
    if (talkRef.current) return;
    const ports = ledgerTalkPorts<NotaGrabada, LedgerPhoto>(desk, (note) => writeNote(jwt, chatId, note), (line) => playLine(jwt, spaceId, line, playing), closing);
    const opened = new LilaTalk(ports);
    talkRef.current = opened;
    turnVoiceLight(true);
    setTalk(opened);
  }, [jwt, spaceId, chatId, desk]);

  useEffect(() => end, [end]);
  const view = useSyncExternalStore(talk?.subscribe ?? noWatch, talk?.now ?? closed);
  const { recording, denied } = useTalkRecorder(talk, view);
  // «Eso es todo»: it closes once it has finished saying goodbye.
  useEffect(() => {
    if (talk && closing.current && view.phase === 'listening') end();
  }, [talk, view.phase, end]);

  /** What came by itself in a turn (a voucher read, a line typed): it is read in her turn, and it may close the conversation. */
  const announce = useCallback(async (turn: LedgerTurn) => {
    for (const line of turn.said) if (line.line) await talkRef.current?.announce({ commandId: '', text: line.text, line: line.line });
    if (turn.close && talkRef.current) end();
  }, [end]);

  const mute = (off: boolean) => {
    if (off) playing.current?.stop();
    talk?.mute(off);
  };
  return { talking: talk !== null, view, recording, denied, start, end, announce, mute };
}

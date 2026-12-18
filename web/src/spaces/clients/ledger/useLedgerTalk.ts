import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { LilaTalk, type LedgerDesk, type LedgerLine, type LedgerTurn, type LilaAnswer, type TalkPorts, type TalkView } from '@lilachat/shared';
import type { NotaDeVozGrabada } from '../../../chat/useGrabadoraDeVoz';
import { writeNote } from '../../../chat/voice/dictate';
import { playSpoken, useTalkRecorder } from '../../../chat/voice/useLilaTalk';
import { turnVoiceLight } from '../../../chat/voice/liveVoice';

const CLOSED: TalkView = { phase: 'closed', lines: [], proposal: null, voiceOff: false };
const closed = () => CLOSED;
const noWatch = () => () => undefined;

/** Obrix's voice for a line of «Cuenta»: the server builds what she says from its facts. */
async function playLine(jwt: string, spaceId: string, line: LedgerLine, playing: { current: HTMLAudioElement | null }): Promise<boolean> {
  const response = await fetch('/api/voice/say-line', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ spaceId, line }) }).catch(() => null);
  return playSpoken(response, playing);
}

const answerOf = (turn: LedgerTurn): LilaAnswer => {
  const last = turn.said.at(-1);
  return { commandId: '', text: turn.said.map((line) => line.text).join(' '), ...(last?.line ? { line: last.line } : {}) };
};

export type LedgerTalkParams = { jwt: string; spaceId: string; chatId: string; desk: LedgerDesk<File> };

/**
 * The microphone of «Cuenta» (José 18/12): open until one says «eso es todo» or taps the X. Each phrase becomes words,
 * goes to the desk, and what Obrix answers is read aloud while the microphone is closed, so it never hears her.
 */
export function useLedgerTalk({ jwt, spaceId, chatId, desk }: LedgerTalkParams) {
  const playing = useRef<HTMLAudioElement | null>(null);
  const [talk, setTalk] = useState<LilaTalk<NotaDeVozGrabada> | null>(null);
  const talkRef = useRef<LilaTalk<NotaDeVozGrabada> | null>(null);
  const closing = useRef(false);

  const end = useCallback(() => {
    const open = talkRef.current;
    talkRef.current = null;
    closing.current = false;
    turnVoiceLight(false);
    playing.current?.pause();
    open?.close();
    setTalk(null);
  }, []);

  const start = useCallback(() => {
    if (talkRef.current) return;
    const ports: TalkPorts<NotaDeVozGrabada> = {
      hear: (note) => writeNote(jwt, chatId, { ...note, bytes: note.file.size }),
      ask: async (text) => {
        const turn = await desk.hear(text);
        closing.current = closing.current || turn.close;
        return answerOf(turn);
      },
      speak: (answer) => (answer.line ? playLine(jwt, spaceId, answer.line, playing) : Promise.resolve(true)),
      share: async () => false,
    };
    const opened = new LilaTalk(ports);
    talkRef.current = opened;
    turnVoiceLight(true);
    setTalk(opened);
  }, [jwt, spaceId, chatId, desk]);

  useEffect(() => end, [end]);
  const view = useSyncExternalStore(talk?.subscribe ?? noWatch, talk?.now ?? closed);
  const { recording, failed } = useTalkRecorder(talk, view);
  // «Eso es todo»: it closes once it has finished saying goodbye.
  useEffect(() => {
    if (talk && closing.current && view.phase === 'listening') end();
  }, [talk, view.phase, end]);

  /** What came by itself in a turn (a voucher read, a line typed): it is read in her turn, and it may close the conversation. */
  const announce = useCallback(async (turn: LedgerTurn) => {
    for (const line of turn.said) if (line.line) await talkRef.current?.announce({ commandId: '', text: line.text, line: line.line });
    if (turn.close && talkRef.current) end();
  }, [end]);

  return { talking: talk !== null, view, recording, failed, start, end, announce, mute: (off: boolean) => {
    if (off) playing.current?.pause();
    talk?.mute(off);
  } };
}

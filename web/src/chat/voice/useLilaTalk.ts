import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { LILA_TALK_COMMAND, lilaAnswerOf, lilaOutcomeOf, LilaTalk, NEW_PHRASE, noticeOf, phraseStep, TALK_TEXT, talkLengthLine, type LilaAnswer, type TalkView, type PhraseClock, type TalkPorts } from '@lilachat/shared';
import { currentSocket } from '../../useSocket';
import { runCommand } from '../commands/commandsApi';
import type { ChatCommands } from '../commands/useChatCommands';
import { useGrabadoraDeVoz, type NotaDeVozGrabada } from '../useGrabadoraDeVoz';
import { writeNote } from './dictate';
import { liveVoice, turnVoiceLight, watchLiveVoice } from './liveVoice';

const OPENING: TalkView = { phase: 'listening', lines: [], proposal: null, voiceOff: false };
const opening = () => OPENING;
const noWatch = () => () => undefined;

/** A late answer of Lila: agentes takes a while on a hard question. */
const LATE_ANSWER_MS = 60_000;

/** Lila's voice for her answer, played to its end; false when there is none. */
async function playAnswer(jwt: string, answer: LilaAnswer, playing: { current: HTMLAudioElement | null }): Promise<boolean> {
  const response = await fetch('/api/voice/say', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ commandId: answer.commandId }) }).catch(() => null);
  if (!response?.ok) return false;
  const address = URL.createObjectURL(await response.blob());
  const audio = new Audio(address);
  playing.current = audio;
  try {
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error('audio'));
      audio.onpause = () => resolve();
      void audio.play().catch(reject);
    });
    return true;
  } catch {
    return false;
  } finally {
    playing.current = null;
    URL.revokeObjectURL(address);
  }
}

function portsOf(commands: ChatCommands, appId: string, playing: { current: HTMLAudioElement | null }, said: (text: string) => void): TalkPorts<NotaDeVozGrabada> {
  const { jwt, chatId } = commands;
  return {
    hear: (note) => writeNote(jwt, chatId, { ...note, bytes: note.file.size }),
    async ask(text) {
      said(text);
      let answered: Awaited<ReturnType<typeof runCommand>> | null = null;
      // As written: her answer is drawn with the others only I see.
      await commands.appAnswers.track({ appName: 'Lila', command: LILA_TALK_COMMAND }, async () => (answered = await runCommand(jwt, chatId, { appId, command: LILA_TALK_COMMAND, text, spoken: true })));
      const reply = answered as Awaited<ReturnType<typeof runCommand>> | null;
      if (!reply?.ok) return { error: reply?.message || TALK_TEXT.failed };
      const now = lilaOutcomeOf(reply.data);
      if (now === 'posted') return { error: TALK_TEXT.failed };
      if (now !== 'pending') return now;
      const late = await noticeOf(currentSocket(), reply.data.commandId, LATE_ANSWER_MS);
      return lilaAnswerOf(reply.data.commandId, late?.response);
    },
    speak: (answer) => playAnswer(jwt, answer, playing),
    share: async (commandId) => (await commands.share?.(commandId)) === null,
  };
}

/**
 * The conversation with Lila of a channel (José 17/12): the microphone listens while it is her turn to hear, each
 * phrase goes when one stops talking, and her voice plays while it does not listen. In one's own chat with her,
 * `onSaid` leaves each phrase there as one's own message.
 */
export function useLilaTalk(commands: ChatCommands, appId: string, onEnd: (line: string) => void, onSaid?: (text: string) => void) {
  const playing = useRef<HTMLAudioElement | null>(null);
  // One per opening: closing it (or leaving the chat) ends it, and a late answer changes nothing.
  const [talk, setTalk] = useState<LilaTalk<NotaDeVozGrabada> | null>(null);
  const latest = useRef({ commands, appId, onSaid });
  latest.current = { commands, appId, onSaid };
  useEffect(() => {
    const opened = new LilaTalk(portsOf(latest.current.commands, latest.current.appId, playing, (text) => latest.current.onSaid?.(text)));
    setTalk(opened);
    turnVoiceLight(true);
    return () => {
      turnVoiceLight(false);
      playing.current?.pause();
      opened.close();
    };
  }, []);
  const view = useSyncExternalStore(talk?.subscribe ?? noWatch, talk?.now ?? opening);
  const recorder = useGrabadoraDeVoz();
  const mic = useRef(recorder);
  mic.current = recorder;
  const listening = Boolean(talk) && view.phase === 'listening';
  const recording = recorder.estado.fase === 'grabando';

  // Her turn to hear: record. Otherwise the microphone is closed, so it never hears her own voice.
  useEffect(() => {
    if (listening && !recording) void mic.current.empezar();
    if (!listening && recording) void mic.current.terminar(true);
  }, [listening, recording]);

  const clock = useRef<PhraseClock>(NEW_PHRASE);
  useEffect(() => {
    if (!recording) return undefined;
    clock.current = NEW_PHRASE;
    let before = Date.now();
    return watchLiveVoice(() => {
      const now = Date.now();
      const step = phraseStep(clock.current, liveVoice().level, now - before);
      [clock.current, before] = [step.clock, now];
      if (step.verdict === 'phrase') void mic.current.terminar(false).then((note) => (note ? talk?.phrase(note) : undefined));
      else if (step.verdict === 'restart') void mic.current.terminar(true);
    });
  }, [recording, talk]);

  return {
    view,
    recording,
    failed: recorder.estado.fase === 'error' ? recorder.estado.motivo : null,
    mute: (off: boolean) => {
      if (off) playing.current?.pause();
      talk?.mute(off);
    },
    post: () => void talk?.post(),
    close: () => onEnd(talk?.close() ?? talkLengthLine(0)),
  };
}

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createAudioPlayer } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { LILA_TALK_COMMAND, lilaAnswerOf, lilaOutcomeOf, LilaTalk, NEW_PHRASE, noticeOf, phraseStep, TALK_TEXT, talkLengthLine, type LilaAnswer, type PhraseClock, type TalkPorts, type TalkView } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { runCommand } from '../commands/commandsApi';
import type { ChatCommands } from '../commands/useChatCommands';
import { getSocket } from '../socketClient';
import { audioBase64Of } from '../stickers/spokenVoice';
import { disposeSoundPlayer } from '../disposeSoundPlayer';
import { useGrabadorDeVoz, type NotaGrabada } from '../useGrabadorDeVoz';
import { reportarError } from '../../ui/reportarError';
import { writeNote } from './dictate';
import { turnVoiceLight, watchVoiceLevel } from './liveVoice';

/** A late answer of Lila: agentes takes a while on a hard question. */
const LATE_ANSWER_MS = 60_000;
const SAY_TIMEOUT_MS = 70_000;
const OPENING: TalkView = { phase: 'listening', lines: [], proposal: null, voiceOff: false };
const opening = () => OPENING;
const noWatch = () => () => undefined;

type Playing = { current: { stop: () => void } | null };

/** Lila's voice for her answer, played to its end from the cache; false when there is none. */
async function playAnswer(jwt: string, answer: LilaAnswer, playing: Playing): Promise<boolean> {
  const uri = `${FileSystem.cacheDirectory}lila-${answer.commandId}.m4a`;
  try {
    const response = await fetch(`${BASE_URL}/api/voice/say`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ commandId: answer.commandId }), signal: AbortSignal.timeout(SAY_TIMEOUT_MS) });
    if (!response.ok) return false;
    await FileSystem.writeAsStringAsync(uri, audioBase64Of(await response.arrayBuffer()), { encoding: FileSystem.EncodingType.Base64 });
    const player = createAudioPlayer(uri);
    await new Promise<void>((resolve) => {
      const listening = player.addListener('playbackStatusUpdate', (status) => {
        if (!status.didJustFinish) return;
        listening.remove();
        resolve();
      });
      playing.current = { stop: () => (listening.remove(), resolve()) };
      player.play();
    });
    disposeSoundPlayer(player, (error) => reportarError('lilaVoice', error));
    return true;
  } catch {
    return false;
  } finally {
    playing.current = null;
    void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  }
}

function portsOf(commands: ChatCommands, appId: string, playing: Playing, said: (text: string) => void): TalkPorts<NotaGrabada> {
  const { jwt, chatId } = commands;
  return {
    hear: (note) => writeNote(jwt, chatId, note),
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
      const late = await noticeOf(getSocket(), reply.data.commandId, LATE_ANSWER_MS);
      return lilaAnswerOf(reply.data.commandId, late?.response);
    },
    speak: (answer) => playAnswer(jwt, answer, playing),
    share: async (commandId) => (await commands.share?.(commandId)) === null,
  };
}

/**
 * The conversation with Lila of a channel (José 17/12): it records while it is her turn to hear, and plays her voice while it
 * does not. In one's own chat with her, `onSaid` leaves each phrase there as one's own message.
 */
export function useLilaTalk(commands: ChatCommands, appId: string, onEnd: (line: string) => void, onSaid?: (text: string) => void) {
  const playing = useRef<{ stop: () => void } | null>(null);
  const [talk, setTalk] = useState<LilaTalk<NotaGrabada> | null>(null);
  const latest = useRef({ commands, appId, onSaid });
  latest.current = { commands, appId, onSaid };
  useEffect(() => {
    const opened = new LilaTalk(portsOf(latest.current.commands, latest.current.appId, playing, (text) => latest.current.onSaid?.(text)));
    setTalk(opened);
    turnVoiceLight(true);
    return () => {
      turnVoiceLight(false);
      playing.current?.stop();
      opened.close();
    };
  }, []);
  const view = useSyncExternalStore(talk?.subscribe ?? noWatch, talk?.now ?? opening);
  const recorder = useGrabadorDeVoz();
  const mic = useRef(recorder);
  mic.current = recorder;
  const listening = Boolean(talk) && view.phase === 'listening';
  const recording = recorder.estado.fase === 'grabando';

  // Her turn to hear: record. Otherwise the microphone is closed, so it never hears her own voice.
  useEffect(() => {
    if (listening && !recording) void mic.current.empezar();
    if (!listening && recording) void mic.current.terminar({ cancelar: true });
  }, [listening, recording]);

  const clock = useRef<PhraseClock>(NEW_PHRASE);
  useEffect(() => {
    if (!recording) return undefined;
    clock.current = NEW_PHRASE;
    let before = Date.now();
    return watchVoiceLevel((level) => {
      const now = Date.now();
      const step = phraseStep(clock.current, level, now - before);
      [clock.current, before] = [step.clock, now];
      if (step.verdict === 'phrase') void mic.current.terminar().then((note) => (note ? talk?.phrase(note) : undefined));
      else if (step.verdict === 'restart') void mic.current.terminar({ cancelar: true });
    });
  }, [recording, talk]);

  return {
    view,
    denied: recorder.estado.fase === 'sin-permiso',
    mute: (off: boolean) => {
      if (off) playing.current?.stop();
      talk?.mute(off);
    },
    post: () => void talk?.post(),
    close: () => onEnd(talk?.close() ?? talkLengthLine(0)),
  };
}

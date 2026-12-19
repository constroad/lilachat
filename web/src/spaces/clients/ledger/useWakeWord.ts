import { useEffect, useRef, useState } from 'react';
import { heardWakeWord } from '@lilachat/shared';

/** The slice of the browser's recognizer that the wake word uses (it is not in lib.dom). */
export type WakeRecognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: WakeResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
export type WakeResultEvent = { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> };
export type WakeRecognizerCtor = new () => WakeRecognizer;

const LANG = 'es-PE';
const RESTART_MS = 400;
/** Errors after which listening again would only loop: the microphone is refused or the recognizer is not there. */
const FATAL = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);

/** The browser's recognizer (Chrome, Edge, Android Chrome), or null where there is none (Safari, Firefox). */
export function browserRecognizer(): WakeRecognizerCtor | null {
  const scope = (typeof window === 'undefined' ? {} : window) as { SpeechRecognition?: WakeRecognizerCtor; webkitSpeechRecognition?: WakeRecognizerCtor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

/** What was said in the newest results of an event, as one line. */
function saidIn(event: WakeResultEvent): string {
  const said: string[] = [];
  for (let at = event.resultIndex; at < event.results.length; at += 1) said.push(event.results[at]?.[0]?.transcript ?? '');
  return said.join(' ');
}

export type WakeWordParams = {
  /** Listen only while true: the window is open, voice is on, nothing is recorded and Obrix is not speaking. */
  enabled: boolean;
  onWake: () => void;
  /** The microphone was refused or cannot be used: the caller turns the command off. */
  onDenied: () => void;
  /** Injected in tests; the browser's own by default. */
  recognizer?: WakeRecognizerCtor | null;
};

/** One listening session: starts the recognizer and restarts it when the browser ends it for silence. Returns what stops it. */
function listen(Ctor: WakeRecognizerCtor, calls: { wake: () => void; denied: () => void }): () => void {
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const recognizer = new Ctor();
  recognizer.lang = LANG;
  recognizer.continuous = true;
  recognizer.interimResults = true;
  const begin = () => {
    try {
      recognizer.start();
    } catch {
      // Already listening: the browser throws when started twice; nothing to do.
    }
  };
  recognizer.onresult = (event) => {
    if (!active || !heardWakeWord(saidIn(event))) return;
    active = false;
    recognizer.abort();
    calls.wake();
  };
  recognizer.onerror = (event) => {
    if (!active || !FATAL.has(event.error ?? '')) return;
    active = false;
    calls.denied();
  };
  recognizer.onend = () => {
    if (active) timer = setTimeout(begin, RESTART_MS);
  };
  begin();
  return () => {
    active = false;
    clearTimeout(timer);
    recognizer.onresult = recognizer.onerror = recognizer.onend = null;
    recognizer.abort();
  };
}

/** True while the tab is in front: the recognizer is not kept listening behind another tab. */
function useTabVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');
  useEffect(() => {
    const change = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  return visible;
}

/**
 * «Hey Obrix» (José 18/12): the browser's recognizer listens while `enabled`, and tells when it hears the wake word. It
 * keeps and sends no audio itself (the browser's recognizer may use its own service). `supported` is false where the
 * browser has no recognizer, so the caller draws no switch for it.
 */
export function useWakeWord({ enabled, onWake, onDenied, recognizer }: WakeWordParams) {
  const Ctor = recognizer === undefined ? browserRecognizer() : recognizer;
  const visible = useTabVisible();
  const calls = useRef({ wake: onWake, denied: onDenied });
  calls.current = { wake: onWake, denied: onDenied };
  useEffect(() => {
    if (!enabled || !visible || !Ctor) return undefined;
    return listen(Ctor, { wake: () => calls.current.wake(), denied: () => calls.current.denied() });
  }, [enabled, visible, Ctor]);
  return { supported: Boolean(Ctor) };
}

const KEY = 'lilachat.heyObrix';

/** The person's choice of «Hey Obrix», off until chosen and remembered on this device. */
export function useHeyObrixChoice() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  const choose = (next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      // Storage is blocked: the choice lasts while the window is open.
    }
  };
  return { on, choose };
}

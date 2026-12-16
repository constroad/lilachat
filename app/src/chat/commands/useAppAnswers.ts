import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { answerOfOutcome, closesOnItsPage, createHold, finishForm, formSubmitOutcome, giveUpPending, giveUpWaiting, isStepForm, markWaiting, noticeIsFor, PENDING_GIVE_UP_MS, replaceAnswer, withAnswer, withNotice, WRITE_GIVE_UP_MS, type CardContext, type CommandNotice, type CommandOutcome, type CommandScope, type EphemeralAnswer, type FileTap, type FormSubmitOutcome, type FormValues, type FormPhotoStamp, type GeoPoint, type PreviewReply, type ShortcutRow, type ShortcutValues } from '@lilachat/shared';
import type { JsonResult } from '../../api/jsonCall';
import { connectSocket } from '../socketClient';
import { previewAppForm, readPhotoOfForm, refreshAppForm, runShortcut, submitAppForm, readFormPlace, uploadFormPhoto } from './commandsApi';

export type AppAnswers = ReturnType<typeof useAppAnswers>;

/** The form by steps open in each place: turning the phone mounts the chat again, and it was lost (José 16/12). */
const openForms = createHold<EphemeralAnswer>();

const heldIn = (key: string): EphemeralAnswer[] => [openForms.read(key)].filter((held) => held !== undefined);
const scopeKey = (scope: CommandScope) => ('chatId' in scope ? `c:${scope.chatId}` : `s:${scope.workspaceId}`);

/**
 * What the apps answered only to me in one place (a chat, or the space's ⚡):
 * the «está trabajando…» card at once, the answer in its place, late ones
 * from the socket, and the app's form opened on its own (R160, design e-28).
 * The same as the web's `useAppAnswers`.
 */
export function useAppAnswers(params: { jwt: string; scope: CommandScope | null; /** Keeps its open form by steps while the screen is mounted again (the phone turned): one name per place that draws it. */ hold?: 'chat' | 'space' }) {
  const { jwt, scope } = params;
  const key = scope ? scopeKey(scope) : '';
  const held = params.hold && key ? `${params.hold}:${key}` : '';
  const [answers, setAnswers] = useState<EphemeralAnswer[]>(() => heldIn(held));
  const [openFormId, setOpenFormId] = useState<string | null>(() => heldIn(held)[0]?.commandId ?? null);
  // Its owner builds the scope on every render; the socket listener follows its key.
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  // Read by the socket listener: in the space, a late answer is only this place's if it started it.
  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => {
    setAnswers(heldIn(held));
    setOpenFormId(heldIn(held)[0]?.commandId ?? null);
  }, [key]);

  const track = useCallback(async (start: { appName: string; command: string; action?: string; avatarUrl?: string; /** The action touched, to run it again. */ row?: ShortcutRow; /** The card whose button started it (design gst-02). */ context?: CardContext; /** A card's button or row: an answer that is only a file opens in the viewer (José 16/12). */ fileTap?: FileTap }, call: () => Promise<JsonResult<CommandOutcome>>): Promise<boolean> => {
    const placeholderId = `sending-${Date.now()}`;
    const label = start.action ? { action: start.action } : {};
    const logo = start.avatarUrl ? { avatarUrl: start.avatarUrl } : {};
    const card = { ...(start.context ? { context: start.context } : {}), ...(start.row ? { row: start.row } : {}) };
    setAnswers((list) => withAnswer(list, { commandId: placeholderId, appName: start.appName, command: start.command, ...label, ...logo, ...(start.fileTap ? { fileTap: start.fileTap } : {}), state: 'pending' }));
    const result = await call();
    if (!result.ok) {
      setAnswers((list) => replaceAnswer(list, placeholderId, { commandId: `local-${Date.now()}`, appName: 'Obrix', command: start.command, ...label, state: 'failed', message: result.message ?? 'No se pudo mandar.' }));
      return false;
    }
    const answer = answerOfOutcome(result.data, start.command);
    setAnswers((list) => replaceAnswer(list, placeholderId, answer ? { ...answer, ...label, ...card } : null));
    if (answer?.state === 'form') setOpenFormId(answer.commandId);
    return true;
  }, []);

  const runAction = useCallback(
    (row: ShortcutRow, values?: ShortcutValues) => (scopeRef.current ? track({ ...(row.kind === 'command' ? { appName: row.appName, command: row.key } : { appName: row.appName, command: '', action: row.name }), ...(row.avatarUrl ? { avatarUrl: row.avatarUrl } : {}), ...(values ? {} : { row }) }, () => runShortcut(jwt, scopeRef.current!, row, values)) : Promise.resolve(false)),
    [jwt, track]
  );
  const placeOf = useCallback(
    (commandId: string, point: GeoPoint) => (scopeRef.current ? readFormPlace(jwt, scopeRef.current, commandId, point) : Promise.resolve(null)),
    [jwt]
  );
  const uploadPhoto = useCallback(
    (commandId: string, photo: { uri: string; mime: string }, stamp?: FormPhotoStamp) => (scopeRef.current ? uploadFormPhoto(jwt, scopeRef.current, commandId, photo, stamp) : Promise.resolve({ ok: false as const, message: 'Sin sesión.' })),
    [jwt]
  );
  /** A proposal for what the photo says; nothing when it cannot be read. */
  const readPhoto = useCallback((commandId: string, fileId: string) => (scopeRef.current ? readPhotoOfForm(jwt, scopeRef.current, commandId, fileId) : Promise.resolve(null)), [jwt]);

  /** Done: the app's answer takes the form's place and the sheet closes; otherwise what to fix. */
  const submitForm = useCallback(
    async (answer: EphemeralAnswer, values: FormValues): Promise<FormSubmitOutcome> => {
      if (!scopeRef.current) return { done: false, errors: {}, message: 'Sin sesión.' };
      const outcome = formSubmitOutcome(await submitAppForm(jwt, scopeRef.current, answer.commandId, values), answer.command);
      // Answered later by /respond: the sheet stays open with «Enviando…» until the answer or the errors arrive.
      if (!outcome.done && outcome.waiting) setAnswers((list) => markWaiting(list, answer.commandId));
      if (outcome.done) {
        const label = answer.action ? { action: answer.action } : {};
        // The next form (the code after the destination) still belongs to the same card.
        const card = answer.context ? { context: answer.context } : {};
        // A form by steps says it on its own page; a card or the next form goes as always.
        if (closesOnItsPage(answer, outcome.answer?.response)) {
          setAnswers((list) => finishForm(list, answer.commandId, outcome.answer?.response));
          return outcome;
        }
        setAnswers((list) => replaceAnswer(list, answer.commandId, outcome.answer ? { ...outcome.answer, ...label, ...card } : null));
        // The app answered with the next form (the code after the destination): it opens on its own.
        setOpenFormId(outcome.answer?.state === 'form' ? outcome.answer.commandId : null);
      }
      return outcome;
    },
    [jwt]
  );

  /** A new period: the form the app sends back takes the open one's place; a late one comes by the socket the same way. */
  const refreshForm = useCallback(
    async (answer: EphemeralAnswer, values: FormValues): Promise<void> => {
      if (!scopeRef.current) return;
      const result = await refreshAppForm(jwt, scopeRef.current, answer.commandId, values);
      const next = result.ok ? answerOfOutcome(result.data, answer.command) : null;
      if (next?.state !== 'form') return;
      setAnswers((list) => replaceAnswer(list, answer.commandId, { ...next, ...(answer.action ? { action: answer.action } : {}), ...(answer.row ? { row: answer.row } : {}), ...(answer.avatarUrl ? { avatarUrl: answer.avatarUrl } : {}) }));
    },
    [jwt]
  );

  const previewForm = useCallback(
    async (answer: EphemeralAnswer, values: FormValues): Promise<PreviewReply> => {
      const result = scopeRef.current ? await previewAppForm(jwt, scopeRef.current, answer.commandId, values) : null;
      return result?.ok ? result.data : { blocks: [], errors: {} };
    },
    [jwt]
  );

  useEffect(() => {
    // `connectSocket`, not `getSocket`: this screen's effect runs before the one of whoever opens it.
    if (!key || !jwt) return;
    const socket = connectSocket(jwt);
    const onNotice = (notice: CommandNotice) => {
      if (!scopeRef.current || !noticeIsFor(answersRef.current, notice, scopeRef.current)) return;
      setAnswers((list) => withNotice(list, notice));
      if (notice.response.form) setOpenFormId(notice.commandId);
    };
    socket.on('command.response', onNotice);
    return () => {
      socket.off('command.response', onNotice);
    };
  }, [key, jwt]);

  const dismiss = useCallback((commandId: string) => {
    setAnswers((list) => list.filter((entry) => entry.commandId !== commandId));
    setOpenFormId((open) => (open === commandId ? null : open));
  }, []);
  const removeAnswer = useCallback((commandId: string) => setAnswers((list) => list.filter((entry) => entry.commandId !== commandId)), []);
  /** A line from Lilachat itself on top of the composer (pending 102: «/kardex no es un comando de este chat»). */
  const say = useCallback((command: string, message: string) => setAnswers((list) => withAnswer(list, { commandId: `local-${Date.now()}`, appName: 'Obrix', command, state: 'failed', message })), []);
  // «Working…» never stays forever (pending 103): past the wait it says the app did not answer.
  const giveUpTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    // A form that stopped waiting (answered, refused) loses its timer: sent again, it gets a fresh one.
    for (const [key, timer] of giveUpTimers.current) {
      if (key.startsWith('write:') && !answers.some((entry) => entry.waiting && `write:${entry.commandId}` === key)) {
        clearTimeout(timer);
        giveUpTimers.current.delete(key);
      }
    }
    for (const entry of answers) {
      // A sent form (a write) gives up sooner, and says to check before sending again (consensus 24/10).
      const timerKey = entry.waiting ? `write:${entry.commandId}` : entry.commandId;
      if ((entry.state !== 'pending' && !entry.waiting) || entry.commandId.startsWith('sending-') || giveUpTimers.current.has(timerKey)) continue;
      giveUpTimers.current.set(timerKey, entry.waiting ? setTimeout(() => setAnswers((list) => giveUpWaiting(list, entry.commandId)), WRITE_GIVE_UP_MS) : setTimeout(() => setAnswers((list) => giveUpPending(list, entry.commandId)), PENDING_GIVE_UP_MS));
    }
  }, [answers]);
  useEffect(() => {
    const timers = giveUpTimers.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, []);
  const openForm = answers.find((entry) => entry.commandId === openFormId && entry.state === 'form') ?? null;
  useEffect(() => {
    if (!held) return;
    if (openForm && isStepForm(openForm.response?.form)) openForms.keep(held, openForm);
    else openForms.release(held);
  }, [held, openForm]);
  // One object while nothing changes: the bar is memoized and a new one redrew it with every message (F4, 02/11).
  return useMemo(
    () => ({ answers, track, runAction, placeOf, uploadPhoto, readPhoto, submitForm, refreshForm, previewForm, dismiss, removeAnswer, say, openForm, showForm: setOpenFormId }),
    [answers, track, runAction, placeOf, uploadPhoto, readPhoto, submitForm, refreshForm, previewForm, dismiss, removeAnswer, say, openForm]
  );
}

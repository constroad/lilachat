import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { answerOfOutcome, heldForm, holdForm, noticeIsFor, replaceAnswer, withAnswer, withNotice, type CardContext, type CommandNotice, type CommandOutcome, type CommandScope, type EphemeralAnswer, type FileTap, type ShortcutRow, type ShortcutValues } from '@lilachat/shared';
import type { JsonResult } from '../../api/jsonCall';
import { connectSocket } from '../socketClient';
import { useAnswerTimeouts } from './useAnswerTimeouts';
import { useAppFormCalls } from './useAppFormCalls';
import { usePageOpener } from './usePageOpener';
import { runShortcut } from './commandsApi';

export type AppAnswers = ReturnType<typeof useAppAnswers>;

const heldList = (place: string): EphemeralAnswer[] => [heldForm(place)].filter((open) => open !== undefined);
const scopeKey = (scope: CommandScope) => ('chatId' in scope ? `c:${scope.chatId}` : `s:${scope.workspaceId}`);

/**
 * What the apps answered only to me in one place (a chat, or the space's ⚡):
 * the «está trabajando…» card at once, the answer in its place, late ones
 * from the socket, and the app's form opened on its own (R160, design e-28).
 * The same as the web's `useAppAnswers`.
 */
export function useAppAnswers(params: { jwt: string; scope: CommandScope | null; /** Keeps its open form by steps while the screen is mounted again (the phone turned): one name per place that draws it. */ hold?: 'chat' | 'space'; /** An action's page opened: the ⚡ that asked for it has nothing left to show. */ onPageOpened?: () => void }) {
  const { jwt, scope } = params;
  const key = scope ? scopeKey(scope) : '';
  const held = params.hold && key ? `${params.hold}:${key}` : '';
  const [answers, setAnswers] = useState<EphemeralAnswer[]>(() => heldList(held));
  const [openFormId, setOpenFormId] = useState<string | null>(() => heldForm(held)?.commandId ?? null);
  // Its owner builds the scope on every render; the socket listener follows its key.
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  // Read by the socket listener: in the space, a late answer is only this place's if it started it.
  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => {
    setAnswers(heldList(held));
    setOpenFormId(heldForm(held)?.commandId ?? null);
  }, [key]);
  const pages = usePageOpener(key, params.onPageOpened);

  const track = useCallback(async (start: { appName: string; command: string; action?: string; avatarUrl?: string; /** The action touched, to run it again. */ row?: ShortcutRow; /** The card whose button started it (design gst-02). */ context?: CardContext; /** A card's button or row: an answer that is only a file opens in the viewer (José 16/12). */ fileTap?: FileTap }, call: () => Promise<JsonResult<CommandOutcome>>): Promise<boolean> => {
    const placeholderId = `sending-${Date.now()}`;
    const label = start.action ? { action: start.action } : {};
    const logo = start.avatarUrl ? { avatarUrl: start.avatarUrl } : {};
    const card = { ...(start.context ? { context: start.context } : {}), ...(start.row ? { row: start.row } : {}) };
    setAnswers((list) => withAnswer(list, { commandId: placeholderId, appName: start.appName, command: start.command, ...label, ...logo, ...(start.fileTap ? { fileTap: start.fileTap } : {}), state: 'pending' }));
    const askedFrom = pages.place;
    const result = await call();
    if (!result.ok) {
      setAnswers((list) => replaceAnswer(list, placeholderId, { commandId: `local-${Date.now()}`, appName: 'Obrix', command: start.command, ...label, state: 'failed', message: result.message ?? 'No se pudo mandar.' }));
      return false;
    }
    const answer = answerOfOutcome(result.data, start.command);
    if (await pages.follow(answer, start.fileTap, askedFrom)) {
      setAnswers((list) => replaceAnswer(list, placeholderId, null));
      return true;
    }
    setAnswers((list) => replaceAnswer(list, placeholderId, answer ? { ...answer, ...label, ...card } : null));
    if (answer?.state === 'form') setOpenFormId(answer.commandId);
    return true;
  }, [pages]);

  const runAction = useCallback(
    (row: ShortcutRow, values?: ShortcutValues) => (scopeRef.current ? track({ ...(row.kind === 'command' ? { appName: row.appName, command: row.key } : { appName: row.appName, command: '', action: row.name }), ...(row.avatarUrl ? { avatarUrl: row.avatarUrl } : {}), ...(values ? {} : { row, fileTap: { at: Date.now(), promised: false, page: true as const } }) }, () => runShortcut(jwt, scopeRef.current!, row, values)) : Promise.resolve(false)),
    [jwt, track]
  );
  const forms = useAppFormCalls({ jwt, scope: scopeRef, setAnswers, setOpenFormId });
  const removeAnswer = useCallback((commandId: string) => setAnswers((list) => list.filter((entry) => entry.commandId !== commandId)), []);
  useEffect(() => {
    // `connectSocket`, not `getSocket`: this screen's effect runs before the one of whoever opens it.
    if (!key || !jwt) return;
    const socket = connectSocket(jwt);
    const onNotice = async (notice: CommandNotice) => {
      if (!scopeRef.current || !noticeIsFor(answersRef.current, notice, scopeRef.current)) return;
      const tap = answersRef.current.find((entry) => entry.commandId === notice.commandId)?.fileTap;
      if (await pages.follow({ state: 'answered', response: notice.response }, tap)) return removeAnswer(notice.commandId);
      setAnswers((list) => withNotice(list, notice));
      if (notice.response.form) setOpenFormId(notice.commandId);
    };
    socket.on('command.response', onNotice);
    return () => {
      socket.off('command.response', onNotice);
    };
  }, [key, jwt, pages, removeAnswer]);

  const dismiss = useCallback((commandId: string) => {
    setAnswers((list) => list.filter((entry) => entry.commandId !== commandId));
    setOpenFormId((open) => (open === commandId ? null : open));
  }, []);
  /** A line from Lilachat itself on top of the composer (pending 102: «/kardex no es un comando de este chat»). */
  const say = useCallback((command: string, message: string) => setAnswers((list) => withAnswer(list, { commandId: `local-${Date.now()}`, appName: 'Obrix', command, state: 'failed', message })), []);
  useAnswerTimeouts(answers, setAnswers);
  const openForm = answers.find((entry) => entry.commandId === openFormId && entry.state === 'form') ?? null;
  useEffect(() => {
    holdForm(held, openForm);
  }, [held, openForm]);
  // One object while nothing changes: the bar is memoized and a new one redrew it with every message (F4, 02/11).
  return useMemo(
    () => ({ answers, track, runAction, ...forms, dismiss, removeAnswer, say, openForm, showForm: setOpenFormId }),
    [answers, track, runAction, forms, dismiss, removeAnswer, say, openForm]
  );
}

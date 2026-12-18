import { useCallback, useEffect, useRef } from 'react';
import { answerOfOutcome, noticeIsFor, replaceAnswer, withAnswer, withNotice, worksOffline, type CardContext, type CommandNotice, type CommandOutcome, type CommandScope, type FileTap, type ShortcutRow, type ShortcutValues } from '@lilachat/shared';
import type { ApiResult } from '../../api';
import { currentSocket } from '../../useSocket';
import { runShortcut } from './commandsApi';
import { formDesk } from './offline/formQueueStore';
import { useSocketTurn } from '../../socketTurn';
import { useAnswerTimeouts } from './useAnswerTimeouts';
import { useAppFormCalls } from './useAppFormCalls';
import { useHeldAnswers } from './useHeldAnswers';
import { preparePage } from './openPage';
import { usePageOpener } from './usePageOpener';

export type AppAnswers = ReturnType<typeof useAppAnswers>;

const scopeKey = (scope: CommandScope) => ('chatId' in scope ? `c:${scope.chatId}` : `s:${scope.workspaceId}`);

/**
 * What the apps answered only to me in one place (a chat, or the space's ⚡):
 * the «está trabajando…» card at once, the answer in its place, late ones
 * from the socket, and the app's form opened on its own (R160, design e-28).
 */
export function useAppAnswers(params: { jwt?: string; scope: CommandScope | null; /** Keeps its open form by steps while the screen is mounted again (the phone turned): one name per place that draws it. */ hold?: 'chat' | 'space'; /** An action's page opened in its own tab: the ⚡ that asked for it has nothing left to show. */ onPageOpened?: () => void }) {
  const { jwt, scope } = params;
  const key = scope ? scopeKey(scope) : '';
  const { answers, setAnswers, openForm, setOpenFormId } = useHeldAnswers(key, params.hold);
  // Its owner builds the scope on every render; the socket listener follows its key.
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  // Read by the socket listener: in the space, a late answer is only this place's if it started it.
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const pages = usePageOpener(key, params.onPageOpened);

  /** The card while the app thinks (José, 23/10: no sign it was thinking), swapped for what the server said. */
  const track = useCallback(async (start: { appName: string; command: string; action?: string; avatarUrl?: string; /** The action touched, to run it again. */ row?: ShortcutRow; /** The card whose button started it (design gst-02). */ context?: CardContext; /** A card's button or row: an answer that is only a file opens in the viewer (José 16/12). */ fileTap?: FileTap }, call: () => Promise<ApiResult<CommandOutcome>>): Promise<boolean> => {
    const placeholderId = `sending-${Date.now()}`;
    const label = start.action ? { action: start.action } : {};
    const logo = start.avatarUrl ? { avatarUrl: start.avatarUrl } : {};
    const card = { ...(start.context ? { context: start.context } : {}), ...(start.row ? { row: start.row } : {}) };
    setAnswers((list) => withAnswer(list, { commandId: placeholderId, appName: start.appName, command: start.command, ...label, ...logo, ...(start.fileTap ? { fileTap: start.fileTap } : {}), state: 'pending', since: Date.now() }));
    const askedFrom = pages.place;
    const result = await call();
    if (!result.ok) {
      pages.giveUp();
      setAnswers((list) => replaceAnswer(list, placeholderId, { commandId: `local-${Date.now()}`, appName: 'Obrix', command: start.command, ...label, state: 'failed', message: result.message }));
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

  const runAction = useCallback((row: ShortcutRow, values?: ShortcutValues) => {
    const offline = worksOffline(row);
    if (!scope || (!jwt && !offline)) return Promise.resolve(false);
    if (row.link && !values) pages.prepare(preparePage());
    const named = row.kind === 'command' ? { command: row.key } : { command: '', action: row.name };
    const start = { appName: row.appName, ...named, ...(row.avatarUrl ? { avatarUrl: row.avatarUrl } : {}), ...(values ? {} : { row, fileTap: { at: Date.now(), promised: false, page: true as const } }) };
    // Its copy opens when there is no signal (José 17/12).
    const openKept = async (): Promise<ApiResult<CommandOutcome>> => {
      const reply = await formDesk.open(scope, row, values);
      return reply.ok ? reply : { ok: false, status: reply.status ?? 0, message: reply.message ?? 'Sin conexión. Revisa tu internet.' };
    };
    return track(start, () => (offline ? openKept() : runShortcut(jwt!, scope, row, values)));
  }, [jwt, scope, track, pages]);

  const forms = useAppFormCalls({ jwt, scope: scopeRef, setAnswers, setOpenFormId });
  const removeAnswer = useCallback((commandId: string) => setAnswers((list) => list.filter((entry) => entry.commandId !== commandId)), []);
  const socketTurn = useSocketTurn();
  useEffect(() => {
    const socket = currentSocket();
    if (!socket || !key || !jwt) return;
    const onNotice = async (notice: CommandNotice) => {
      if (!scopeRef.current || !noticeIsFor(answersRef.current, notice, scopeRef.current)) return;
      const tap = answersRef.current.find((entry) => entry.commandId === notice.commandId)?.fileTap;
      if (await pages.follow({ state: 'answered', response: notice.response }, tap)) return removeAnswer(notice.commandId);
      if (notice.response.form) await formDesk.adopt(notice.commandId, notice.response);
      setAnswers((list) => withNotice(list, notice));
      if (notice.response.form) setOpenFormId(notice.commandId);
    };
    socket.on('command.response', onNotice);
    return () => {
      socket.off('command.response', onNotice);
    };
  }, [key, jwt, socketTurn, pages, removeAnswer]);

  const dismiss = useCallback((commandId: string) => {
    void formDesk.close(commandId);
    setAnswers((list) => list.filter((entry) => entry.commandId !== commandId));
    setOpenFormId((open) => (open === commandId ? null : open));
  }, []);
  /** A line from Lilachat itself on top of the composer (pending 102: «/kardex no es un comando de este chat»). */
  const say = useCallback((command: string, message: string) => setAnswers((list) => withAnswer(list, { commandId: `local-${Date.now()}`, appName: 'Obrix', command, state: 'failed', message })), []);
  useAnswerTimeouts(answers, setAnswers);
  return { answers, track, runAction, ...forms, dismiss, removeAnswer, say, openForm, showForm: setOpenFormId };
}

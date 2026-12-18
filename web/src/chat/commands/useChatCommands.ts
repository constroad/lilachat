import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { channelButtonRows, commandOf, commandPromptOf, isAsking, promptWhileAsking, matchCommands, parseSlashInput, promisesPdf, quickActionRows, slashQuery, unknownCommandMessage, writtenCommand, type CardContext, type CommandGroup, type ShortcutRow, type ShortcutValues } from '@lilachat/shared';
import { currentSocket } from '../../useSocket';
import { runAnswerCommand, runCardCommand, runCommand, shareCommandAnswer, spaceCommands } from './commandsApi';
import { useAppAnswers } from './useAppAnswers';
import { actionsWithCopy } from './offline/formQueueStore';
import { runVisitShortcut } from '../../spaces/visits/visitShortcut';
import { useSocketTurn } from '../../socketTurn';

export type ChatCommands = ReturnType<typeof useChatCommands>;

/**
 * The «/» of a space's chat (§c-bis), like the app's: the commands are asked
 * once, at the first slash; the answers only I see live here and are gone on
 * reload. On the web the panel also answers to the keyboard.
 */
export function useChatCommands(params: { jwt?: string; chatId: string; workspaceId?: string; /** A channel or a group: what only I saw can be sent there. */ shareable?: boolean }) {
  const { jwt, chatId, workspaceId } = params;
  const [groups, setGroups] = useState<CommandGroup[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  /** The command already chosen, while its text is written: the card over the bar. */
  const [written, setWritten] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const scope = useMemo(() => ({ chatId }), [chatId]);
  const appAnswers = useAppAnswers({ jwt, scope: workspaceId ? scope : null, hold: 'chat' });
  // José 05/11: `appAnswers` is a new object on every render, its functions are not. `runCardLine` goes up to the
  // conversation in an effect: depending on the object looped the render forever in every space's chat.
  const { track, say, removeAnswer } = appAnswers;
  const loaded = useRef<CommandGroup[] | null>(null);
  const inflight = useRef<Promise<CommandGroup[] | null> | null>(null);
  // Opened without signal there is no token yet: the ⚡ shows what this chat offered last (José 17/12).
  const enabled = Boolean(workspaceId && jwt !== undefined);

  /** Asked once, at the first slash; the send waits for it (a fast «/clima» + Enter went to the channel as text, 23/10). */
  const load = useCallback(async (): Promise<CommandGroup[] | null> => {
    if (!workspaceId || jwt === undefined) return null;
    if (loaded.current) return loaded.current;
    inflight.current ??= spaceCommands(jwt, workspaceId, { chatId }).then(async (result) => {
      const groups = await actionsWithCopy({ chatId }, result);
      inflight.current = null; // a failure asks again on the next slash
      if (result.ok) loaded.current = result.data.groups;
      if (groups) setGroups(groups);
      return result.ok ? groups : null;
    });
    return inflight.current;
  }, [jwt, workspaceId, chatId]);

  // What is enabled depends on the chat (R160): another chat reads its own list.
  useEffect(() => {
    loaded.current = null;
    setGroups([]);
    setWritten(null);
  }, [chatId, workspaceId]);

  const onType = useCallback(
    (text: string) => {
      if (!enabled) return;
      const next = slashQuery(text);
      const chosen = writtenCommand(text);
      if (next !== null || chosen) void load();
      setQuery((current) => (current === next ? current : next));
      setWritten(chosen);
      setAsking(isAsking(text));
      setActive(0);
    },
    [enabled, load]
  );

  const suggestions = useMemo(() => (query === null ? [] : matchCommands(groups, query)), [groups, query]);
  const flat = useMemo(() => suggestions.flatMap((group) => group.commands.map((entry) => entry.command)), [suggestions]);

  /** ↑↓ move, Tab or Enter complete the active one, Escape closes. True when the key was the panel's. */
  const onKey = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>, pick: (command: string) => void) => {
      if (flat.length === 0) return false;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((index) => (index + (event.key === 'ArrowDown' ? 1 : flat.length - 1)) % flat.length);
        return true;
      }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
        event.preventDefault();
        pick(flat[Math.min(active, flat.length - 1)]!);
        return true;
      }
      if (event.key === 'Escape') {
        setQuery(null);
        return true;
      }
      return false;
    },
    [flat, active]
  );

  /**
   * A line that starts with «/»: once the space's commands are known, sends it
   * to its app; `not-command` when no app has it (it goes to the chat as text);
   * false (the text goes back to the field) if it did not reach the server.
   */
  const runIfCommand = useCallback(
    async (text: string): Promise<boolean | 'not-command'> => {
      if (!enabled || !parseSlashInput(text)) return 'not-command';
      const known = await load();
      const found = known ? commandOf(known, text) : null;
      // A command no app of this chat has is not sent as text (pending 102): it says which ones there are.
      if (!found && known) {
        say(parseSlashInput(text)!.command, unknownCommandMessage(parseSlashInput(text)!.command, known));
        return true;
      }
      if (!found) return 'not-command';
      if (!jwt) return false;
      setQuery(null);
      setWritten(null);
      const group = known!.find((one) => one.appId === found.appId);
      return track({ appName: group?.appName ?? 'La app', command: found.command, ...(group?.avatarUrl ? { avatarUrl: group.avatarUrl } : {}) }, () => runCommand(jwt, chatId, found));
    },
    [enabled, load, jwt, chatId, track, say]
  );

  /** A card's row: a stored card (`seq`) runs where the app posted it, even with the command off; one only I see, like typing it. `label`: the button's words («Ver PDF»). */
  const runCardLine = useCallback(
    async (line: string, seq?: number, context?: CardContext, label?: string): Promise<boolean | 'not-command'> => {
      const parsed = parseSlashInput(line);
      if (!seq) return runIfCommand(line);
      if (!jwt || !parsed) return false;
      return track({ appName: 'La app', command: parsed.command, ...(context ? { context } : {}), fileTap: { at: Date.now(), promised: promisesPdf(label) } }, () => runCardCommand(jwt, chatId, { seq, line }));
    },
    [runIfCommand, jwt, chatId, track]
  );

  /**
   * A row of an answer only I saw (José 15/11): it runs as that app's row, not as if I typed it, so a
   * command off here still answers. The new answer lands as its own chip; once it ran, the row's own
   * panel has nothing left to do (José 20/11: it stayed open after the bot already posted the card).
   * A choice that «Ver PDF» asked (several quotes with that number) still promises its PDF.
   */
  const runAnswerLine = useCallback(
    async (commandId: string, line: string): Promise<boolean> => {
      const parsed = parseSlashInput(line);
      if (!jwt || !parsed) return false;
      const source = appAnswers.answers.find((answer) => answer.commandId === commandId);
      const ok = await track({ appName: source?.appName ?? 'La app', command: parsed.command, ...(source?.avatarUrl ? { avatarUrl: source.avatarUrl } : {}), fileTap: { at: Date.now(), promised: source?.fileTap?.promised ?? false } }, () => runAnswerCommand(jwt, chatId, { commandId, line }));
      if (ok) appAnswers.dismiss(commandId);
      return ok;
    },
    [jwt, chatId, track, appAnswers.answers, appAnswers.dismiss]
  );

  // A manifest or the commands changed (23/10): the list already read is stale; read again if it was in use.
  const socketTurn = useSocketTurn();
  useEffect(() => {
    const socket = currentSocket();
    if (!socket || !enabled) return;
    const onAppsChanged = (frame: { workspaceId?: string }) => {
      if (frame.workspaceId !== workspaceId || !loaded.current) return;
      loaded.current = null;
      void load();
    };
    socket.on('workspace.apps.changed', onAppsChanged);
    return () => {
      socket.off('workspace.apps.changed', onAppsChanged);
    };
  }, [enabled, workspaceId, load, socketTurn]);

  /** «Enviar al canal» (José, 23/10): once posted, the card leaves the «only you» list. Null when it went; the reason when not. */
  const share = useCallback(
    async (commandId: string): Promise<string | null> => {
      if (!jwt) return 'Sin sesión.';
      const result = await shareCommandAnswer(jwt, chatId, commandId);
      if (!result.ok) return result.message;
      removeAnswer(commandId);
      return null;
    },
    [jwt, chatId, removeAnswer]
  );
  /** The chat's ⚡ (R31/10): its actions, asked on open in a channel or the chat with an app. */
  const actions = useMemo(() => quickActionRows(groups, 'chat'), [groups]);
  /** A client channel's buttons (José 01/11): links and the service report, out of the ⚡. */
  const buttons = useMemo(() => channelButtonRows(groups), [groups]);
  // «Visita técnica» opens the visit's «Datos» (José 14/11); every other row is the app's.
  const runRow = (row: ShortcutRow, values?: ShortcutValues) => runVisitShortcut(row, jwt && workspaceId ? { jwt, spaceId: workspaceId, chatId } : null, track) ?? appAnswers.runAction(row, values);
  const prompt = useMemo(() => promptWhileAsking(commandPromptOf(groups, written), asking), [groups, written, asking]);
  return { runRow, enabled, suggestions, prompt, activeCommand: flat[Math.min(active, flat.length - 1)] ?? null, onType, onKey, runIfCommand, runCardLine, runAnswerLine, answers: appAnswers.answers, dismiss: appAnswers.dismiss, appAnswers, actions, buttons, loadActions: load, share: params.shareable ? share : undefined, jwt: jwt ?? '', chatId, ...(workspaceId ? { spaceId: workspaceId } : {}) };
}

/** A channel or the chat with an app also asks for its actions on open, for its ⚡ (R31/10); a person's chat asks nothing. */
export function useChatCommandsWithActions(params: Parameters<typeof useChatCommands>[0] & { actionPlace: boolean }): ChatCommands {
  const commands = useChatCommands(params);
  const { loadActions } = commands;
  useEffect(() => {
    if (params.actionPlace) void loadActions();
  }, [params.actionPlace, loadActions]);
  return commands;
}

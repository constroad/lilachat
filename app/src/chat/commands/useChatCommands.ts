import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { channelButtonRows, commandOf, commandPromptOf, isSiteVisitShortcut, matchCommands, parseSlashInput, promisesPdf, quickActionRows, slashQuery, unknownCommandMessage, visitDraftResultOf, writtenCommand, type CardContext, type CommandGroup } from '@lilachat/shared';
import { getSocket } from '../socketClient';
import { runAnswerCommand, runCardCommand, runCommand, shareCommandAnswer, spaceCommands } from './commandsApi';
import { useAppAnswers } from './useAppAnswers';
import { spaceDiskKey } from '../../spaces/spaceCache';
import { prefetchVisitTemplate } from '../../spaces/visits/visitCopies';
import { askVisitDraft } from '../../spaces/visits/visitsApi';
import { afterChatOpening } from '../chatOpening';

export type ChatCommands = ReturnType<typeof useChatCommands>;

/**
 * The «/» of a space's chat (§c-bis): the commands are asked once, the first
 * time a line starts with a slash (never polled); the answers only I see live
 * here and die with the screen, like Slack's.
 */
/** A saved list, or `null` when missing or broken. */
function savedGroupsOf(raw: string | null): CommandGroup[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CommandGroup[]) : null;
  } catch {
    return null;
  }
}

export function useChatCommands(params: { jwt: string; chatId: string; workspaceId?: string | null; /** A channel or a group: what only I saw can be sent there. */ shareable?: boolean }) {
  const { jwt, chatId, workspaceId } = params;
  const [groups, setGroups] = useState<CommandGroup[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  /** The command already chosen, while its text is written: the card over the bar. */
  const [written, setWritten] = useState<string | null>(null);
  const scope = useMemo(() => ({ chatId }), [chatId]);
  const appAnswers = useAppAnswers({ jwt, scope: workspaceId ? scope : null, hold: 'chat' });
  const loaded = useRef<CommandGroup[] | null>(null);
  const inflight = useRef<Promise<CommandGroup[] | null> | null>(null);

  /** Asked once, at the first slash; the send waits for it (a fast «/clima» + Enter went to the channel as text, 23/10). */
  const load = useCallback(async (): Promise<CommandGroup[] | null> => {
    if (!workspaceId) return null;
    if (loaded.current) return loaded.current;
    inflight.current ??= spaceCommands(jwt, workspaceId, { chatId }).then(async (result) => {
      inflight.current = null; // a failure asks again on the next slash
      const savedKey = spaceDiskKey(`${workspaceId}:commands:${chatId}`);
      if (!result.ok) {
        // Without signal the ⚡ shows what this chat offered last time (José 26/11: «Visita técnica» at the site).
        const saved = savedGroupsOf(await AsyncStorage.getItem(savedKey).catch(() => null));
        if (saved) setGroups(saved);
        return saved;
      }
      loaded.current = result.data.groups;
      setGroups(result.data.groups);
      AsyncStorage.setItem(savedKey, JSON.stringify(result.data.groups)).catch(() => undefined);
      if (quickActionRows(result.data.groups).some(isSiteVisitShortcut)) {
        prefetchVisitTemplate(workspaceId, () => askVisitDraft({ jwt, spaceId: workspaceId, chatId }, null), (reply) => {
          const draft = visitDraftResultOf(reply);
          return draft.ok ? draft.document : null;
        });
      }
      return result.data.groups;
    });
    return inflight.current;
  }, [jwt, workspaceId, chatId]);

  // What is enabled depends on the chat (R160): another chat reads its own list.
  useEffect(() => {
    loaded.current = null;
    setGroups([]);
    setWritten(null);
  }, [chatId, workspaceId]);

  /** Called on every keystroke: it only sets state when the slash query changes. */
  const onType = useCallback(
    (text: string) => {
      if (!workspaceId) return;
      const next = slashQuery(text);
      const chosen = writtenCommand(text);
      if (next !== null || chosen) void load();
      setQuery((current) => (current === next ? current : next));
      setWritten(chosen);
    },
    [workspaceId, load]
  );

  /**
   * A line that starts with «/»: once the space's commands are known, sends it
   * to its app; `not-command` when no app has it (it goes to the chat as text);
   * false (the text goes back to the field) if it did not reach the server.
   */
  const runIfCommand = useCallback(
    async (text: string): Promise<boolean | 'not-command'> => {
      if (!workspaceId || !parseSlashInput(text)) return 'not-command';
      const known = await load();
      const found = known ? commandOf(known, text) : null;
      // A command no app of this chat has is not sent as text (pending 102): it says which ones there are.
      if (!found && known) {
        appAnswers.say(parseSlashInput(text)!.command, unknownCommandMessage(parseSlashInput(text)!.command, known));
        return true;
      }
      if (!found) return 'not-command';
      setQuery(null);
      setWritten(null);
      const group = known!.find((one) => one.appId === found.appId);
      return appAnswers.track({ appName: group?.appName ?? 'La app', command: found.command, ...(group?.avatarUrl ? { avatarUrl: group.avatarUrl } : {}) }, () => runCommand(jwt, chatId, found));
    },
    [workspaceId, load, jwt, chatId, appAnswers]
  );

  /** A card's row: a stored card (`seq`) runs where the app posted it, even with the command off; one only I see, like typing it. `label`: the button's words («Ver PDF»). */
  const runCardLine = useCallback(
    async (line: string, seq?: number, context?: CardContext, label?: string): Promise<boolean | 'not-command'> => {
      const parsed = parseSlashInput(line);
      if (!seq) return runIfCommand(line);
      if (!parsed) return false;
      return appAnswers.track({ appName: 'La app', command: parsed.command, ...(context ? { context } : {}), fileTap: { at: Date.now(), promised: promisesPdf(label) } }, () => runCardCommand(jwt, chatId, { seq, line }));
    },
    [runIfCommand, jwt, chatId, appAnswers]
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
      if (!parsed) return false;
      const source = appAnswers.answers.find((answer) => answer.commandId === commandId);
      const ok = await appAnswers.track({ appName: source?.appName ?? 'La app', command: parsed.command, ...(source?.avatarUrl ? { avatarUrl: source.avatarUrl } : {}), fileTap: { at: Date.now(), promised: source?.fileTap?.promised ?? false } }, () => runAnswerCommand(jwt, chatId, { commandId, line }));
      if (ok) appAnswers.dismiss(commandId);
      return ok;
    },
    [jwt, chatId, appAnswers]
  );

  // A manifest or the commands changed (23/10): the list already read is stale; read again if it was in use.
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !workspaceId) return;
    const onAppsChanged = (frame: { workspaceId?: string }) => {
      if (frame.workspaceId !== workspaceId || !loaded.current) return;
      loaded.current = null;
      void load();
    };
    socket.on('workspace.apps.changed', onAppsChanged);
    return () => {
      socket.off('workspace.apps.changed', onAppsChanged);
    };
  }, [workspaceId, load]);

  const suggestions = useMemo(() => (query === null ? [] : matchCommands(groups, query)), [groups, query]);
  /** «Enviar al canal» (José, 23/10): once posted, the card leaves the «only you» list. Null when it went; the reason when not. */
  const share = useCallback(
    async (commandId: string): Promise<string | null> => {
      const result = await shareCommandAnswer(jwt, chatId, commandId);
      if (!result.ok) return result.message ?? 'No se pudo enviar.';
      appAnswers.removeAnswer(commandId);
      return null;
    },
    [jwt, chatId, appAnswers]
  );
  /** The chat's ⚡ (R31/10): its actions, asked on open in a channel or the chat with an app. */
  const actions = useMemo(() => quickActionRows(groups, 'chat'), [groups]);
  /** A client channel's buttons (José 01/11): links and the service report, out of the ⚡. */
  const buttons = useMemo(() => channelButtonRows(groups), [groups]);
  const prompt = useMemo(() => commandPromptOf(groups, written), [groups, written]);
  const shareable = params.shareable;
  // Stable while nothing changes, like `useAppAnswers`: the memoized bar receives it (F4, 02/11).
  return useMemo(
    () => ({ enabled: Boolean(workspaceId), jwt, chatId, spaceId: workspaceId ?? null, suggestions, prompt, onType, runIfCommand, runCardLine, runAnswerLine, answers: appAnswers.answers, dismiss: appAnswers.dismiss, appAnswers, actions, buttons, loadActions: load, share: shareable ? share : undefined }),
    [workspaceId, jwt, chatId, suggestions, prompt, onType, runIfCommand, runCardLine, runAnswerLine, appAnswers, actions, buttons, load, shareable, share]
  );
}

/** A channel or the chat with an app also asks for its actions on open, for its ⚡ (R31/10); a person's chat asks nothing. */
export function useChatCommandsWithActions(params: Parameters<typeof useChatCommands>[0] & { actionPlace: boolean }): ChatCommands {
  const commands = useChatCommands(params);
  const { loadActions } = commands;
  useEffect(() => {
    if (params.actionPlace) void afterChatOpening().then(loadActions);
  }, [params.actionPlace, loadActions]);
  return commands;
}

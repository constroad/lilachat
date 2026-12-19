import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AudioLines, Zap } from 'lucide-react-native';
import { commandToWrite, isSiteVisitShortcut, isTalkRow, opensDispatches, withoutAssistantRows, withTalkRow } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { keptUploads, openDesk } from '../../spaces/dispatch/dispatchApi';
import { QuickActionsSheet } from './QuickActionsSheet';
import type { ChatCommands } from './useChatCommands';

/**
 * The ⚡ of a chat (R31/10, like Slack's shortcuts button): the apps' actions and
 * commands in one list (José 06/11: the ⚡ and a «/» beside it showed different
 * things and took the field's room). It only shows when this chat has one. A
 * command that needs its text goes to the field; the rest run from here. Grey and
 * hollow like the camera beside it, no amber (José 16/12, option B of the prototype).
 */
/** `onStartVisit`: «Visita técnica» opens the visit's screen here (José 14/11), never the app's shortcut. */
export function ChatQuickActions(props: { commands: ChatCommands; onWriteCommand: (text: string) => void; onStartVisit?: () => void; /** «Hablar con Obrix» (José 17/12): first, and her only entry. */ onTalk?: (appId: string) => void; /** The own chat: the pill «Hablar con Obrix» is the way in, her rows are not listed (José 18/12). */ talkIsButton?: boolean }) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const { actions, appAnswers, jwt, spaceId, chatId } = props.commands;
  const listed = props.talkIsButton ? withoutAssistantRows(actions) : actions;
  if (!listed.length) return null;
  const [first, ...rest] = props.onTalk && !props.talkIsButton ? withTalkRow(listed) : listed;
  const talk = first && isTalkRow(first) ? first : null;
  return (
    <>
      <Pressable testID="btn-acciones-chat" accessibilityLabel="Acciones rápidas" onPress={() => setOpen(true)} android_ripple={{ color: colors.outline, borderless: true, radius: 20 }} className="h-[50px] w-11 items-center justify-center">
        <Zap size={21} color={colors['on-surface-variant']} />
      </Pressable>
      <QuickActionsSheet
        visible={open}
        title="Acciones rápidas"
        rows={talk ? rest : listed}
        loading={false}
        failed={false}
        emptyText=""
        testID="hoja-acciones-chat"
        testPrefix="accion-chat"
        onRetry={() => undefined}
        onPick={(row) => {
          setOpen(false);
          if (opensDispatches(row, spaceId ? { jwt, spaceId, chatId } : null, openDesk, keptUploads)) return;
          const line = commandToWrite(row);
          if (props.onStartVisit && isSiteVisitShortcut(row)) props.onStartVisit();
          else if (line) props.onWriteCommand(line);
          else void appAnswers.runAction(row);
        }}
        onClose={() => setOpen(false)}
      >
        {talk ? (
          <Pressable testID="accion-chat-hablar-con-lila" accessibilityRole="button" onPress={() => { setOpen(false); props.onTalk?.(talk.appId); }} className="min-h-[62px] flex-row items-center gap-3.5 rounded-[26px] bg-surface px-4 py-2">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-badge"><AudioLines size={20} color={colors['on-badge']} /></View>
            <View className="min-w-0 flex-1">
              <Text className="text-base font-bold text-on-surface">{talk.name}</Text>
              <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{talk.description}</Text>
            </View>
          </Pressable>
        ) : null}
      </QuickActionsSheet>
    </>
  );
}

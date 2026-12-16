import { useState } from 'react';
import { Pressable } from 'react-native';
import { Zap } from 'lucide-react-native';
import { commandToWrite, isSiteVisitShortcut, opensDispatches } from '@lilachat/shared';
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
export function ChatQuickActions(props: { commands: ChatCommands; onWriteCommand: (text: string) => void; onStartVisit?: () => void }) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const { actions, appAnswers, jwt, spaceId, chatId } = props.commands;
  if (!actions.length) return null;
  return (
    <>
      <Pressable testID="btn-acciones-chat" accessibilityLabel="Acciones rápidas" onPress={() => setOpen(true)} android_ripple={{ color: colors.outline, borderless: true, radius: 20 }} className="h-[50px] w-11 items-center justify-center">
        <Zap size={21} color={colors['on-surface-variant']} />
      </Pressable>
      <QuickActionsSheet
        visible={open}
        title="Acciones rápidas"
        rows={actions}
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
      />
    </>
  );
}

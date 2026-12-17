import { useState } from 'react';
import { Zap } from 'lucide-react';
import { commandToWrite, opensDispatches } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { AppActionList } from './AppActionList';
import { keptUploads, openDesk } from '../../spaces/dispatch/dispatchApi';
import type { ChatCommands } from './useChatCommands';

/**
 * The ⚡ of a chat (R31/10, like Slack's shortcuts button): the apps' actions and
 * commands in one list (José 06/11: the ⚡ and a «/» beside it showed different
 * things and took the field's room). It only shows when this chat has one. A
 * command that needs its text goes to the field; the rest run from here. Grey and
 * hollow like the camera beside it, no amber (José 16/12, option B of the prototype).
 */
export function ChatQuickActions(props: { commands: ChatCommands; onWriteCommand: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const { actions, appAnswers } = props.commands;
  const { jwt, spaceId, chatId } = props.commands;
  if (!actions.length) return null;
  return (
    <>
      <button type="button" data-testid="btn-acciones-chat" aria-label="Acciones rápidas" title="Acciones rápidas" onClick={() => setOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-background">
        <Zap size={20} />
      </button>
      {open ? (
        <Overlay look="sheet" title="Acciones rápidas" onClose={() => setOpen(false)}>
          <div data-testid="hoja-acciones-chat">
            <AppActionList
              rows={actions}
              testPrefix="accion-chat"
              onPick={(row) => {
                setOpen(false);
                if (opensDispatches(row, spaceId ? { jwt: jwt ?? '', spaceId, chatId } : null, openDesk, keptUploads)) return;
                const line = commandToWrite(row);
                if (line) props.onWriteCommand(line);
                else void props.commands.runRow(row);
              }}
            />
          </div>
        </Overlay>
      ) : null}
    </>
  );
}

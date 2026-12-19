import { useState } from 'react';
import { AudioLines, Zap } from 'lucide-react';
import { commandToWrite, isTalkRow, opensDispatches, withoutAssistantRows, withTalkRow } from '@lilachat/shared';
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
export function ChatQuickActions(props: { commands: ChatCommands; onWriteCommand: (text: string) => void; /** «Hablar con Obrix» (José 17/12): first, and her only entry. */ onTalk?: (appId: string) => void; /** The own chat: the pill «Hablar con Obrix» is the way in, her rows are not listed (José 18/12). */ talkIsButton?: boolean }) {
  const [open, setOpen] = useState(false);
  const { actions, appAnswers } = props.commands;
  const { jwt, spaceId, chatId } = props.commands;
  const listed = props.talkIsButton ? withoutAssistantRows(actions) : actions;
  if (!listed.length) return null;
  const [first, ...rest] = props.onTalk && !props.talkIsButton ? withTalkRow(listed) : listed;
  const talk = first && isTalkRow(first) ? first : null;
  const rows = talk ? rest : listed;
  return (
    <>
      <button type="button" data-testid="btn-acciones-chat" aria-label="Acciones rápidas" title="Acciones rápidas" onClick={() => setOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-background">
        <Zap size={20} />
      </button>
      {open ? (
        <Overlay look="sheet" title="Acciones rápidas" onClose={() => setOpen(false)}>
          <div data-testid="hoja-acciones-chat" className="space-y-3">
            {talk ? (
              <button type="button" data-testid="accion-chat-hablar-con-lila" onClick={() => { setOpen(false); props.onTalk?.(talk.appId); }} className="flex min-h-[62px] w-full items-center gap-3.5 rounded-[22px] bg-surface px-4 py-2 text-left hover:bg-surface/70">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-badge text-on-badge"><AudioLines size={20} /></span>
                <span className="min-w-0 flex-1"><span className="block text-base font-bold">{talk.name}</span><span className="block truncate text-[13px] text-on-surface-variant">{talk.description}</span></span>
              </button>
            ) : null}
            <AppActionList
              rows={rows}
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

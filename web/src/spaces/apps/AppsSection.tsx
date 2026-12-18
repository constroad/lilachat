import { ChevronDown, ChevronRight, LayoutGrid, Plus } from 'lucide-react';
import { DESKTOP_SECTION_LABEL, PHONE_SECTION_LABEL } from '../../chat/phoneList/phoneListLayout';
import { OWN_OBRIX, installedWithoutChat, type DirectoryApp } from '@lilachat/shared';
import { Logo } from '../../ui/Logo';
import type { ChatSummary } from '../../chat/types';
import { AppBadge, AppLogo } from './AppLogo';
import type { SpaceApps } from './useSpaceApps';

/**
 * «Apps» in the space's list (design e-23, like Slack's): the 1:1s with apps,
 * as compact as the direct messages, plus the installed apps not talked to
 * yet. «Explorar apps» and «+» open the directory.
 */
export function AppsSection(props: { chats: ChatSummary[]; apps: SpaceApps; folded: boolean; onToggle: () => void; selectedChatId: string | null; onOpenChat: (chat: ChatSummary) => void; /** Its rows in a card (the phone list, José 15/12). */ cardClass?: string; /** The person's own Obrix chat: drawn as Obrix (José 18/12). */ ownChatId?: string }) {
  const installed = (props.apps.directory?.apps ?? []).filter((app) => app.installation);
  const appOf = (appId?: string) => installed.find((app) => app.appId === appId) ?? props.apps.directory?.apps.find((app) => app.appId === appId);
  const withoutChat = installedWithoutChat(installed, props.chats);
  if (props.chats.length === 0 && installed.length === 0 && !props.apps.directory?.canInstall) return null;
  const row = (key: string, app: DirectoryApp | undefined, name: string, onOpen: () => void, chat?: ChatSummary) => {
    const unread = chat ? chat.unread : 0;
    const chatId = chat?.id ?? (app ? props.apps.openedChats[app.appId] : undefined);
    const selected = Boolean(chatId) && chatId === props.selectedChatId;
    if (chat && chat.id === props.ownChatId) {
      return (
        <button key={key} type="button" data-testid="app-fila-obrix" aria-current={selected} onClick={onOpen} className={`flex min-h-[52px] w-full items-center gap-2.5 px-4 py-1.5 text-left ${selected ? 'bg-primary/10' : 'hover:bg-background'}`}>
          <span aria-hidden className="flex shrink-0"><Logo size={28} /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-bold">{OWN_OBRIX.name}</span>
            <span className="block truncate text-[12px] text-on-surface-variant">{OWN_OBRIX.subtitle}</span>
          </span>
          {unread > 0 ? <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-badge px-1.5 text-xs font-bold text-on-badge">{unread}</span> : null}
        </button>
      );
    }
    return (
      <button key={key} type="button" data-testid={`app-fila-${app?.appId ?? key}`} aria-current={selected} onClick={onOpen} className={`flex h-11 w-full items-center gap-2.5 px-4 text-left ${selected ? 'bg-primary/10' : 'hover:bg-background'}`}>
        <AppLogo avatarUrl={app?.avatarUrl} size={24} rounded="rounded-md" />
        <span className={`min-w-0 truncate text-base font-bold`}>{name}</span>
        <AppBadge />
        <span className="flex-1" />
        {unread > 0 ? <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-badge px-1.5 text-xs font-bold text-on-badge">{unread}</span> : null}
      </button>
    );
  };
  return (
    <section data-testid="seccion-apps" className="pt-1">
      <div className="flex items-center pr-2">
        <button type="button" data-testid="plegar-apps" aria-expanded={!props.folded} onClick={props.onToggle} className="flex h-10 flex-1 items-center gap-1.5 px-4 text-left">
          {props.folded ? <ChevronRight size={14} className="text-on-surface-variant" /> : <ChevronDown size={14} className="text-on-surface-variant" />}
          <span className={`flex-1 ${props.cardClass ? PHONE_SECTION_LABEL : DESKTOP_SECTION_LABEL}`}>Apps</span>
        </button>
        <button type="button" data-testid="explorar-apps" aria-label="Explorar apps" title="Explorar apps" onClick={() => props.apps.openDirectory()} className="grid h-8 w-8 place-items-center rounded-full text-on-surface-variant hover:bg-background"><LayoutGrid size={15} /></button>
        <button type="button" data-testid="nuevo-apps" aria-label="Agregar apps" title="Agregar apps" onClick={() => props.apps.openDirectory()} className="grid h-8 w-8 place-items-center rounded-full text-on-surface-variant hover:bg-background"><Plus size={16} /></button>
      </div>
      {props.folded ? null : (
        <div className={props.cardClass}>
          {props.chats.map((chat) => row(chat.id, appOf(chat.appId), chat.name ?? 'App', () => props.onOpenChat(chat), chat))}
          {withoutChat.map((app) => row(app.appId, app, app.name, () => props.apps.message(app)))}
        </div>
      )}
    </section>
  );
}

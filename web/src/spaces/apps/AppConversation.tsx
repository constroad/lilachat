import { ArrowLeft } from 'lucide-react';
import { OWN_OBRIX, type BotCommand, type DirectoryApp } from '@lilachat/shared';
import { Logo } from '../../ui/Logo';
import { insertIntoComposer } from '../../chat/composerInsert';
import { AppBadge, AppLogo } from './AppLogo';

export type AppConversationTab = 'messages' | 'info';

/**
 * The head of a 1:1 with an app (designs e-23 web and e-26): its logo, «APP»,
 * who made it and the Mensajes / Información tabs. No calls: an app does not
 * answer the phone.
 */
export function AppConversationHeader(props: { app: DirectoryApp; tab: AppConversationTab; onTab: (tab: AppConversationTab) => void; showBack: boolean; onBack: () => void; /** The person's own Obrix chat: Obrix's mark, name and line (José 18/12). */ ownObrix?: boolean }) {
  const tabs: { key: AppConversationTab; label: string }[] = [{ key: 'messages', label: 'Mensajes' }, { key: 'info', label: 'Información' }];
  return (
    <header data-testid="cabecera-app" className="border-b border-outline/15 bg-surface">
      <div className="flex items-center gap-3 px-4 py-3">
        {props.showBack ? (
          <button type="button" data-testid="btn-volver" aria-label="Volver" onClick={props.onBack} className="grid h-11 w-11 place-items-center rounded-full text-on-surface-variant hover:bg-background"><ArrowLeft size={20} /></button>
        ) : null}
        {props.ownObrix ? <span aria-hidden className="flex shrink-0"><Logo size={40} /></span> : <AppLogo avatarUrl={props.app.avatarUrl} size={40} rounded="rounded-xl" />}
        {props.ownObrix ? (
          <div className="min-w-0 flex-1">
            <h2 data-testid="titulo-del-chat" className="truncate text-base font-bold">{OWN_OBRIX.name}</h2>
            <p className="truncate text-[13px] text-on-surface-variant">{OWN_OBRIX.subtitle}</p>
          </div>
        ) : (
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 truncate text-base font-bold">{props.app.name} <AppBadge /></h2>
            {props.app.developer ? <p className="truncate text-[13px] text-on-surface-variant">de {props.app.developer}</p> : null}
          </div>
        )}
      </div>
      <nav className="flex gap-6 px-6" aria-label="Secciones de la app">
        {tabs.map((tab) => (
          <button key={tab.key} type="button" data-testid={`pestana-app-${tab.key}`} aria-pressed={props.tab === tab.key} onClick={() => props.onTab(tab.key)} className={`border-b-2 pb-2.5 text-[15px] font-medium ${props.tab === tab.key ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface'}`}>
            {tab.label}
          </button>
        ))}
      </nav>
    </header>
  );
}

/** The app's own commands over the bar (design e-23): a tap writes «/command » in the field. */
export function AppCommandsBar(props: { commands: readonly BotCommand[] }) {
  if (props.commands.length === 0) return null;
  return (
    <div data-testid="comandos-de-la-app" role="group" aria-label="Comandos" className="flex items-center gap-2 overflow-x-auto px-4 pb-1 pt-2">
      {props.commands.map((entry) => (
        <button key={entry.command} type="button" title={entry.description} onClick={() => insertIntoComposer(`/${entry.command} `)} className="min-h-[40px] shrink-0 rounded-full bg-surface px-4 text-[14px] font-semibold text-on-surface hover:bg-primary/10">
          /{entry.command}
        </button>
      ))}
    </div>
  );
}

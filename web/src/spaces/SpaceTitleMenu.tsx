import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ArrowLeftRight, ChevronDown, Inbox, Settings2, UserCog, Users, type LucideIcon } from 'lucide-react';
import { canManageMembers, membersLabel, requestsFor, spaceSubtitle, type ClientWorkspace } from '@lilachat/shared';
import { MENU_PANEL, MENU_ROW } from '../ui/menuStyle';
import { SpaceLogo } from './SpaceLogo';
import { MenuRoot } from '../ui/MenuRoot';

export type WorkspaceLink = 'directory' | 'members' | 'requests' | 'settings';

const TITLE = 'flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none';
const BADGE_MAX = 99;

/** `elsewhere`: chats with something new in another space, which a phone has no rail to show. */
function TitleBody(props: { space: ClientWorkspace; pending: number; elsewhere: number; subtitle?: string; /** Not beside the desk's rail, whose logo is the only one (José 16/12). */ logo: boolean }) {
  const { space, pending, elsewhere } = props;
  const subtitle = props.subtitle ?? spaceSubtitle(space, { membersFirst: true });
  return (
    <>
      {props.logo ? <SpaceLogo space={space} size={36} /> : null}
      <span className="min-w-0">
        <span className="flex items-center gap-1">
          <span className="truncate text-base font-extrabold tracking-tight">{space.name}</span>
          <ChevronDown size={16} className="shrink-0 text-on-surface-variant" />
          {pending > 0 ? <span data-testid="aviso-solicitudes" aria-label={`${pending} solicitudes`} className="h-2 w-2 shrink-0 rounded-full bg-primary" /> : null}
          {elsewhere > 0 ? <span data-testid="badge-otros-espacios" aria-label={`${elsewhere} ${elsewhere === 1 ? 'chat' : 'chats'} con algo nuevo en otro espacio`} className="ml-0.5 grid h-5 min-w-[20px] shrink-0 place-items-center rounded-full bg-badge px-1 text-[11px] font-bold text-on-badge">{elsewhere > BADGE_MAX ? `${BADGE_MAX}+` : elsewhere}</span> : null}
        </span>
        {subtitle ? <span className="block truncate text-[12px] text-on-surface-variant">{subtitle}</span> : null}
      </span>
    </>
  );
}

/**
 * The space's name opens its menu, like Slack's (José 30/10: the
 * «Espacio de trabajo» section on top of the list only took room). The
 * directory for everyone; members, requests and settings for its admins;
 * and switching space. Waiting requests keep a dot on the title. On a phone
 * the title goes straight to the switcher, like the APK (José 06/11).
 */
export function SpaceTitleMenu(props: { space: ClientWorkspace; onOpen: (link: WorkspaceLink) => void; onSwitch: () => void; phone?: boolean; elsewhere?: number; /** A Dali space says what it is (dl-01 v3); empty, no line. */ subtitle?: string }) {
  const { space } = props;
  const admin = canManageMembers(space.role);
  const pending = requestsFor(space);
  if (props.phone) {
    return <button type="button" data-testid="titulo-espacio" aria-label="Cambiar de espacio" onClick={props.onSwitch} className={TITLE}><TitleBody space={space} pending={pending} elsewhere={props.elsewhere ?? 0} subtitle={props.subtitle} logo /></button>;
  }
  return (
    <MenuRoot>
      <DropdownMenu.Trigger asChild>
        <button type="button" data-testid="titulo-espacio" aria-label={`Menú de ${space.name}`} className={TITLE}><TitleBody space={space} pending={pending} elsewhere={0} subtitle={props.subtitle} logo={false} /></button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} onCloseAutoFocus={(event) => event.preventDefault()} className={`min-w-[270px] ${MENU_PANEL}`}>
          <MenuRow Icon={Users} label="Directorio de equipo" trailing={membersLabel(space.members)} onSelect={() => props.onOpen('directory')} />
          {admin ? <MenuRow Icon={UserCog} label="Miembros y roles" onSelect={() => props.onOpen('members')} /> : null}
          {pending > 0 ? <MenuRow Icon={Inbox} label="Solicitudes" badge={String(pending)} onSelect={() => props.onOpen('requests')} /> : null}
          {admin ? <MenuRow Icon={Settings2} label="Ajustes del espacio" onSelect={() => props.onOpen('settings')} /> : null}
          <MenuRow Icon={ArrowLeftRight} label="Cambiar de espacio" onSelect={props.onSwitch} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </MenuRoot>
  );
}

function MenuRow(props: { Icon: LucideIcon; label: string; trailing?: string; badge?: string; onSelect: () => void }) {
  return (
    <DropdownMenu.Item onSelect={props.onSelect} className={MENU_ROW}>
      <props.Icon size={20} className={`shrink-0 ${props.badge ? 'text-primary' : ''}`} />
      <span className={`min-w-0 flex-1 truncate ${props.badge ? 'font-bold' : ''}`}>{props.label}</span>
      {props.trailing ? <span className="text-xs font-medium text-on-surface-variant">{props.trailing}</span> : null}
      {props.badge ? <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-badge px-1.5 text-xs font-extrabold text-on-badge">{props.badge}</span> : null}
    </DropdownMenu.Item>
  );
}

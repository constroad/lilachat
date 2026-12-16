import { ArrowLeftRight, ChevronRight, Hash, Images, Inbox, LayoutGrid, Settings2, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { canManageMembers, spaceCardLine, spaceSettingsRows, spaceShortcuts, type ClientWorkspace, type SpaceSettingsRow } from '@lilachat/shared';
import { SpaceLogo } from '../spaces/SpaceLogo';
import { SettingsCard, SettingsRow } from '../ui/SettingsRow';

const ICONS: Record<SpaceSettingsRow['key'], LucideIcon> = { settings: Settings2, members: Users, channels: Hash, apps: LayoutGrid, invite: UserPlus, media: Images };
type SpaceLink = 'members' | 'requests' | 'settings' | 'channels' | 'apps' | 'invite' | 'switch';
/** The space open and what each of its links does. */
export type SettingsSpace = { space: ClientWorkspace; apps: readonly string[]; on: Record<SpaceLink, () => void> };

/** The space under my profile (José 16/12, option B): its card opens its page, and what is used most is one click away. */
export function SpaceCard(props: SettingsSpace & { onOpenPage: () => void }) {
  const { space } = props;
  return (
    <div data-testid="ajustes-del-espacio" className="shrink-0 overflow-hidden rounded-[26px] bg-surface">
      <button type="button" data-testid="ajustes-espacio-cabecera" onClick={props.onOpenPage} className="flex min-h-[76px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-background">
        <SpaceLogo space={space} size={48} radius={15} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-bold">{space.name}</span>
          <span className="block truncate text-sm text-on-surface-variant">{spaceCardLine(space)}</span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
      </button>
      <div className="flex px-1 pb-3 pt-1">
        {spaceShortcuts(space).map((one) => {
          const Icon = ICONS[one.key];
          return (
            <button key={one.key} type="button" data-testid={`atajo-espacio-${one.key}`} onClick={props.on[one.key]} className="flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-bold hover:bg-background">
              <Icon size={24} className="text-primary" />
              {one.title}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The space's page: everything that can be done in it, and the way to another one. `onMedia`: where this window shows its files. */
export function SpacePageRows({ space, apps, on, onMedia }: SettingsSpace & { onMedia?: () => void }) {
  const requests = canManageMembers(space.role) ? space.pendingRequests ?? 0 : 0;
  return (
    <>
      <SettingsCard testId="filas-del-espacio">
        {spaceSettingsRows(space, apps).map((row) => {
          const onClick = row.key === 'media' ? onMedia : on[row.key];
          return onClick ? <SettingsRow key={row.key} testId={`ajustes-espacio-${row.key}`} Icon={ICONS[row.key]} title={row.title} value={row.value} onClick={onClick} /> : null;
        })}
        {requests > 0 ? <SettingsRow testId="ajustes-espacio-requests" Icon={Inbox} title="Solicitudes" value={String(requests)} onClick={on.requests} /> : null}
      </SettingsCard>
      <SettingsCard>
        <SettingsRow testId="ajustes-espacio-switch" Icon={ArrowLeftRight} title="Cambiar de espacio" onClick={on.switch} />
      </SettingsCard>
    </>
  );
}

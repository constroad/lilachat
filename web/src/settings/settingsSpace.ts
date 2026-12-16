import type { ClientWorkspace } from '@lilachat/shared';
import type { WorkspaceLink } from '../spaces/SpaceTitleMenu';
import type { SettingsSpace } from './SpaceCard';

/** What «Ajustes» needs of the spaces (`useSpacesWeb`). */
type Spaces = {
  current: ClientWorkspace | null;
  apps: { directory: { apps: readonly { name: string; installation?: unknown }[] } | null; openDirectory: () => void };
  openWorkspace: (link: WorkspaceLink) => void;
  openChannels: () => void;
  openInvite: () => void;
  openSwitcher: () => void;
};

/**
 * The space open, for its card: each link leaves «Ajustes» first, because what it
 * opens may end in a chat and the panel would cover it. Members who cannot manage
 * the space see its people in the directory.
 */
export function settingsSpaceOf(spaces: Spaces, leave: () => void): SettingsSpace | null {
  const { current } = spaces;
  if (!current) return null;
  const then = (open: () => void) => () => {
    leave();
    open();
  };
  const manages = current.role === 'owner' || current.role === 'admin';
  return {
    space: current,
    apps: (spaces.apps.directory?.apps ?? []).filter((app) => app.installation).map((app) => app.name),
    on: {
      members: then(() => spaces.openWorkspace(manages ? 'members' : 'directory')),
      requests: then(() => spaces.openWorkspace('requests')),
      settings: then(() => spaces.openWorkspace('settings')),
      channels: then(spaces.openChannels),
      apps: then(() => spaces.apps.openDirectory()),
      invite: then(spaces.openInvite),
      switch: then(spaces.openSwitcher),
    },
  };
}

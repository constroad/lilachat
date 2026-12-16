import type { ShortcutRow } from '@lilachat/shared';
import { AppLogo } from '../../spaces/apps/AppLogo';
import { ListCard } from '../../ui/ListCard';

const LOGO = 36;

/** The apps' actions as rows (designs e-29 and e-30, dressed as the prototype's `.acts`): the space's ⚡ and a chat's draw the same. */
export function AppActionList(props: { rows: readonly ShortcutRow[]; testPrefix: string; onPick: (row: ShortcutRow) => void }) {
  return (
    <ListCard kind="sheet">
      {props.rows.map((row) => (
        <button key={`${row.appId}:${row.key}`} type="button" data-testid={`${props.testPrefix}-${row.key}`} onClick={() => props.onPick(row)} className="flex min-h-[58px] w-full items-center gap-3.5 px-[18px] py-1.5 text-left hover:bg-background">
          <AppLogo avatarUrl={row.avatarUrl} size={LOGO} rounded="rounded-[11px]" />
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-[15px] font-bold ${row.kind === 'command' ? 'font-mono' : ''}`}>{row.name}</span>
            <span className="block truncate text-xs font-medium text-on-surface-variant">{row.appName}</span>
          </span>
        </button>
      ))}
    </ListCard>
  );
}

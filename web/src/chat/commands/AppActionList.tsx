import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { quickActionLayout, sharesItsName, type ShortcutRow } from '@lilachat/shared';
import { ListCard } from '../../ui/ListCard';
import { ActionGlyph } from './ActionGlyph';
import { readActionUses, rememberActionUse } from './actionUses';

/** The actions of a ⚡, the space's or a chat's (prototype `rayo`, José 16/12): the four used most, big; the rest, and the commands, in rows. */
export function AppActionList(props: { rows: readonly ShortcutRow[]; testPrefix: string; onPick: (row: ShortcutRow) => void }) {
  // Read once when it opens: the order does not move under the finger.
  const [uses] = useState(readActionUses);
  const { tiles, list } = quickActionLayout(props.rows, uses);
  const pick = (row: ShortcutRow) => {
    rememberActionUse(row);
    props.onPick(row);
  };
  const actionOf = (row: ShortcutRow) => ({ key: `${row.appId}:${row.kind}:${row.key}`, type: 'button' as const, 'data-testid': `${props.testPrefix}-${row.key}`, onClick: () => pick(row) });
  const appLine = (row: ShortcutRow) => (sharesItsName(props.rows, row) ? <span className="block truncate text-[13px] font-medium text-on-surface-variant">{row.appName}</span> : null);
  return (
    <div className="space-y-3">
      {tiles.length ? (
        <div className="grid grid-cols-2 gap-2.5">
          {tiles.map((row) => {
            const { key, ...action } = actionOf(row);
            return (
              <button key={key} {...action} className="flex min-h-[104px] min-w-0 flex-col items-start justify-between gap-2 rounded-[26px] bg-surface p-4 text-left hover:bg-surface/70">
                <ActionGlyph row={row} size="tile" />
                <span className="min-w-0 max-w-full"><span className="block text-base font-extrabold leading-5">{row.name}</span>{appLine(row)}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      {list.length ? (
        <ListCard kind="sheet">
          {list.map((row) => {
            const { key, ...action } = actionOf(row);
            return (
              <button key={key} {...action} className="flex min-h-[62px] w-full items-center gap-3.5 px-4 py-2 text-left hover:bg-background">
                <ActionGlyph row={row} size="row" />
                <span className="min-w-0 flex-1"><span className="block truncate text-base font-bold">{row.name}</span>{appLine(row)}</span>
                <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
              </button>
            );
          })}
        </ListCard>
      ) : null}
    </div>
  );
}

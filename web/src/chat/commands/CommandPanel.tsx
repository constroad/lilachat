import type { CommandGroup } from '@lilachat/shared';

/**
 * The commands over the field (prototype `comandos`, José 16/12): one clean
 * floating card, no code letters nor capitals. The active one (↑↓) is the tinted
 * one; a click, Tab or Enter writes «/command » for its text.
 */
export function CommandPanel(props: { groups: readonly CommandGroup[]; active: string | null; onPick: (command: string) => void }) {
  if (props.groups.length === 0) return null;
  return (
    <div data-testid="panel-comandos" role="listbox" aria-label="Comandos" className="mb-2 max-h-[336px] overflow-y-auto rounded-[26px] bg-surface p-1.5 shadow-lg">
      {props.groups.flatMap((group) => group.commands.map((entry) => {
        const active = entry.command === props.active;
        return (
          <button
            key={`${group.appId}:${entry.command}`}
            type="button"
            role="option"
            aria-selected={active}
            data-testid={`comando-${entry.command}`}
            // mousedown keeps the field's focus: a click on the option must not close the keyboard flow.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => props.onPick(entry.command)}
            className={`block min-h-[58px] w-full rounded-[20px] px-3.5 py-2.5 text-left ${active ? 'bg-background' : 'hover:bg-background/60'}`}
          >
            <span className="block truncate text-base font-bold">/{entry.command}{entry.usageHint ? <span className="font-medium text-on-surface-variant"> {entry.usageHint}</span> : null}</span>
            <span className="mt-0.5 block truncate text-[13px] text-on-surface-variant">{entry.description}</span>
          </button>
        );
      }))}
    </div>
  );
}

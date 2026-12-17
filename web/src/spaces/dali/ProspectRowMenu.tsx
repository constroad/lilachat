import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, UserX } from 'lucide-react';
import { NOT_CLIENT_LABEL } from '@lilachat/shared';
import { MenuRoot } from '../../ui/MenuRoot';

/**
 * A prospect row's menu (José 16/12), the one of the chat list's rows (`MenuDeChat`): the arrow shows with the mouse
 * over it or with the focus; on a touch screen, which has no mouse over, always.
 */
export function ProspectRowMenu(props: { id: string; onNotClient: () => void }) {
  return (
    <MenuRoot modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          data-testid={`menu-prospecto-${props.id}`}
          aria-label="Opciones del prospecto"
          className="grid h-7 w-7 place-items-center rounded-full bg-surface/80 text-on-surface-variant opacity-0 transition-opacity hover:bg-background focus:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
        >
          <ChevronDown size={16} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} onCloseAutoFocus={(event) => event.preventDefault()} className="z-40 min-w-[230px] rounded-xl border border-outline/15 bg-surface p-1 shadow-lg">
          <DropdownMenu.Item data-testid="accion-no-es-cliente" onSelect={props.onNotClient} className="flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-background">
            <UserX size={16} className="shrink-0" />
            {NOT_CLIENT_LABEL}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </MenuRoot>
  );
}

import { useEffect, useRef, useState } from 'react';
import { MoreVertical, type LucideIcon } from 'lucide-react';
import { useBackCloses } from '../pwa/useBackCloses';

export type ChatListMenuAction = { id: string; label: string; icon: LucideIcon; run: () => void };

/**
 * The ⋮ of the personal list's header (create a chat, a group, a draft, a debt;
 * the agenda, starred messages, «Leer todo»). Moved out of `ChatList` so the
 * desk header and the phone's pinned actions draw the same one.
 */
export function ChatListMenu({ actions }: { actions: readonly ChatListMenuAction[] }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useBackCloses(open, () => setOpen(false));
  // A menu that only closes with its own button stays open over the list
  // while the person tries to tap a chat.
  useEffect(() => {
    if (!open) return;
    const onPointerOutside = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <button type="button" data-testid="btn-menu" aria-label="Menú" aria-expanded={open} onClick={() => setOpen((before) => !before)} className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-background">
        <MoreVertical size={18} />
      </button>
      {open ? (
        <div data-testid="menu-crear" className="absolute right-0 top-10 z-30 w-56 rounded-xl border border-outline/15 bg-surface p-1.5 shadow-lg">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              data-testid={`btn-${action.id}`}
              onClick={() => {
                setOpen(false);
                action.run();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-background"
            >
              <action.icon size={16} className="shrink-0 text-on-surface-variant" />
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

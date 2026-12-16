import { useRef, useState } from 'react';
import { EllipsisVertical, Wallpaper } from 'lucide-react';
import { useDismiss } from '../../ui/useDismiss';
import { ChatBackgroundGallery } from './ChatBackgroundGallery';
import { useChatBackgroundSync } from './chatBackgroundStore';

/** The conversation's ⋮ on the web (José 15/12, prototype o9 v5): today «Fondo del chat», the person's own. */
export function ChatHeaderMoreMenu({ jwt }: { jwt: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // Every open chat keeps the background in step with the APK (at most once a minute).
  useChatBackgroundSync(jwt);
  useDismiss(menuOpen, menuRef, () => setMenuOpen(false), { ignore: '[data-testid="btn-mas-del-chat"]' });
  return (
    <div ref={menuRef} className="relative">
      <button type="button" data-testid="btn-mas-del-chat" aria-label="Más opciones" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="grid h-[42px] w-[42px] place-items-center rounded-full text-on-surface transition-transform hover:bg-on-surface/5 active:scale-90">
        <EllipsisVertical size={20} />
      </button>
      {menuOpen ? (
        <div role="menu" className="absolute right-0 top-12 z-20 min-w-[220px] overflow-hidden rounded-2xl border border-outline/15 bg-surface py-1.5 shadow-xl">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              setGalleryOpen(true);
            }}
            className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-sm hover:bg-background"
          >
            <Wallpaper size={17} className="text-on-surface-variant" />
            Fondo del chat
          </button>
        </div>
      ) : null}
      {galleryOpen ? <ChatBackgroundGallery jwt={jwt} onClose={() => setGalleryOpen(false)} /> : null}
    </div>
  );
}

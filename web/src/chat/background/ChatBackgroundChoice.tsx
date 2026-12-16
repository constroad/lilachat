import { useState } from 'react';
import { ChevronRight, Wallpaper } from 'lucide-react';
import { resolveChatBackground } from '@lilachat/shared';
import { ChatBackgroundGallery } from './ChatBackgroundGallery';
import { useChatBackground, useChatBackgroundSync } from './chatBackgroundStore';

/** Settings → «Fondo del chat»: the one in use, and the gallery to change it (José 15/12). */
export function ChatBackgroundChoice({ jwt }: { jwt: string }) {
  const [open, setOpen] = useState(false);
  const chosen = resolveChatBackground(useChatBackground());
  useChatBackgroundSync(jwt);
  return (
    <div className="border-b border-outline/10 pb-1">
      <button type="button" data-testid="btn-fondo-del-chat" onClick={() => setOpen(true)} className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-background">
        <Wallpaper size={16} />
        <span className="min-w-0 flex-1">Fondo del chat</span>
        <span className="text-on-surface-variant">{chosen.name}</span>
        <ChevronRight size={16} className="text-on-surface-variant" />
      </button>
      {open ? <ChatBackgroundGallery jwt={jwt} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

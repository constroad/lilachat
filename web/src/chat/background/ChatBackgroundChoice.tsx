import { useState } from 'react';
import { Wallpaper } from 'lucide-react';
import { resolveChatBackground } from '@lilachat/shared';
import { SettingsRow } from '../../ui/SettingsRow';
import { ChatBackgroundGallery } from './ChatBackgroundGallery';
import { useChatBackground, useChatBackgroundSync } from './chatBackgroundStore';

/** Settings → «Fondo del chat»: the one in use, and the gallery to change it (José 15/12). */
export function ChatBackgroundChoice({ jwt }: { jwt: string }) {
  const [open, setOpen] = useState(false);
  const chosen = resolveChatBackground(useChatBackground());
  useChatBackgroundSync(jwt);
  return (
    <div>
      <SettingsRow testId="btn-fondo-del-chat" Icon={Wallpaper} title="Fondo del chat" value={chosen.name} onClick={() => setOpen(true)} />
      {open ? <ChatBackgroundGallery jwt={jwt} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

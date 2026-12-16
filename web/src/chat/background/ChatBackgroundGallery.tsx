import { useState } from 'react';
import { Check } from 'lucide-react';
import { chatBackgroundCss, chatBackgroundsByGroup, type ChatBackground } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { useDarkClass } from '../../ui/useDarkClass';
import { chooseChatBackground, useChatBackground } from './chatBackgroundStore';

const GROUPS = chatBackgroundsByGroup();

/**
 * «Fondo del chat» (José 15/12, «como un market»): every background by group, each a phone-shaped tile with a
 * mini chat over it, in the mode on screen. A click applies it at once here and, through the server, in the APK.
 */
export function ChatBackgroundGallery({ jwt, onClose }: { jwt: string; onClose: () => void }) {
  const chosen = useChatBackground();
  const [error, setError] = useState('');
  const choose = (id: string) => {
    setError('');
    void chooseChatBackground(jwt, id).then((saved) => saved || setError('No se guardó el fondo. Revisa tu conexión e inténtalo otra vez.'));
  };
  return (
    <Overlay title="Fondo del chat" onClose={onClose} wide>
      <p className="text-sm text-on-surface-variant">Elige cómo se ve detrás de tus mensajes. Se guarda en tu cuenta y se ve igual en la app.</p>
      {error ? <p role="alert" className="mt-3 rounded-lg bg-error/10 px-3 py-2 text-sm text-error">{error}</p> : null}
      {GROUPS.map((group) => (
        <section key={group.id} aria-labelledby={`fondos-${group.id}`}>
          <h3 id={`fondos-${group.id}`} className="mb-2 mt-5 text-[11px] font-bold uppercase tracking-[0.15em] text-on-surface-variant">{group.name}</h3>
          <div role="radiogroup" aria-label={group.name} className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {group.backgrounds.map((background) => (
              <BackgroundTile key={background.id} background={background} chosen={background.id === chosen} onChoose={choose} />
            ))}
          </div>
        </section>
      ))}
    </Overlay>
  );
}

function BackgroundTile({ background, chosen, onChoose }: { background: ChatBackground; chosen: boolean; onChoose: (id: string) => void }) {
  const dark = useDarkClass();
  return (
    <button type="button" role="radio" aria-checked={chosen} aria-label={background.name} data-testid={`fondo-${background.id}`} onClick={() => onChoose(background.id)} className="group min-w-0 text-left">
      <div
        style={chatBackgroundCss(background.id, dark ? 'dark' : 'light')}
        className={`relative flex aspect-[1/1.45] flex-col justify-end gap-1.5 overflow-hidden rounded-[20px] border-2 p-2 transition-transform group-active:scale-[0.97] ${chosen ? 'border-primary' : 'border-outline/10 group-hover:border-outline/30'}`}
      >
        <span className="max-w-[85%] self-start truncate rounded-xl rounded-bl-sm bg-burbuja-ajena px-2 py-1 text-[10px] text-on-burbuja-ajena">¿Ya salió el mixer?</span>
        <span className="max-w-[85%] self-end truncate rounded-xl rounded-br-sm bg-burbuja-propia px-2 py-1 text-[10px] text-on-burbuja-propia">Va en camino</span>
        {chosen ? (
          <span data-testid={`fondo-elegido-${background.id}`} className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-on-primary">
            <Check size={15} strokeWidth={3} />
          </span>
        ) : null}
      </div>
      <span className={`mt-1.5 block truncate text-center text-[12px] ${chosen ? 'font-semibold text-primary' : 'text-on-surface-variant'}`}>{background.name}</span>
    </button>
  );
}

import { useRef, useState, type ReactNode } from 'react';
import { ChevronDown, PanelLeftClose } from 'lucide-react';
import type { ClientWorkspace } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { Logo } from '../../ui/Logo';
import { ObrixMark } from '../../ui/ObrixMark';
import { SpaceLogo } from '../../spaces/SpaceLogo';
import { compactBarOpacity, compactHeaderShown, unreadLine } from './phoneListLayout';

const BADGE_MAX = 99;
const BRAND_PICTURE_PX = 34;
const BRAND_BADGE_PX = 16;
const SPACE_LOGO_RADIUS_PX = 11;
const AVATAR_PX = 32;

/**
 * The phone list's scroll (One UI redesign, José 15/12, prototype `tabScreen`):
 * the brand row and the big title scroll with the list, and a compact bar
 * with «Chats» fades in with the scroll as they go (`.mini`). The header actions live
 * ONCE, pinned at the top right over both: the ⚡ keeps a single sheet and its
 * socket. The bottom padding clears the floating bar.
 */
export function PhoneListFrame(props: { actions: ReactNode; children: ReactNode; /** The desk has no floating bar to clear (One UI batch 3). */ desk?: boolean }) {
  // Only crossing the threshold re-renders (who may tap it, what a reader hears); the opacity follows the
  // scroll every frame straight on the element, without React (José 15/12: the bar popped in).
  const [compact, setCompact] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const onScroll = (scrollTop: number) => {
    setCompact(compactHeaderShown(scrollTop));
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      if (bar.current) bar.current.style.opacity = String(compactBarOpacity(scrollTop));
    });
  };
  return (
    <div className="relative isolate min-h-0 flex-1">
      <div ref={bar} data-testid="barra-compacta" aria-hidden={!compact} style={{ opacity: 0 }} className={`absolute inset-x-0 top-0 z-10 flex h-14 items-center bg-list/85 pl-4 backdrop-blur-md ${compact ? '' : 'pointer-events-none'}`}>
        <span className="text-lg font-bold">Chats</span>
      </div>
      <div className="absolute right-2 top-0 z-20 flex h-14 items-center gap-0.5">{props.actions}</div>
      <div data-testid="lista-desplazable" onScroll={(event) => onScroll(event.currentTarget.scrollTop)} className={`h-full overflow-y-auto ${props.desk ? 'pb-4' : 'pb-[calc(96px+env(safe-area-inset-bottom))]'}`}>
        {props.children}
      </div>
    </div>
  );
}

/** The brand row (its right side is the frame's pinned actions), «Chats» and how many are unread. */
export function PhoneChatsHeading(props: { brand: ReactNode; unread: number }) {
  return (
    <div className="pb-[18px] pl-3.5 pr-2">
      <div className="flex h-14 items-center pr-24">{props.brand}</div>
      <h1 className="mt-5 text-[32px] font-extrabold leading-[1.05] tracking-[-0.02em]">Chats</h1>
      <p data-testid="chats-sin-leer" className="mt-2 text-sm font-bold text-on-surface-variant">{unreadLine(props.unread)}</p>
    </div>
  );
}

/**
 * Top left, where the space is chosen (José 15/12: «Arriba a la izquierda»):
 * its picture, its name and the chevron; it opens the space switcher. A dot
 * for waiting requests, and the count of what is new in other spaces.
 */
export function PhoneBrandButton(props: { testId: string; /** None beside the desk's rail, whose logo is the only one (José 16/12). */ picture?: ReactNode; name: string; elsewhere?: number; pending?: boolean; onClick?: () => void }) {
  const elsewhere = props.elsewhere ?? 0;
  return (
    <button type="button" data-testid={props.testId} aria-label="Cambiar de espacio" onClick={props.onClick} className="flex min-w-0 items-center gap-2.5 rounded-xl text-left">
      {props.picture}
      <span className="truncate text-lg font-extrabold tracking-[-0.01em]">{props.name}</span>
      <ChevronDown size={20} className="-ml-1.5 shrink-0 text-on-surface-variant" />
      {props.pending ? <span data-testid="aviso-solicitudes" aria-label="Solicitudes pendientes" className="h-2 w-2 shrink-0 rounded-full bg-primary" /> : null}
      {elsewhere > 0 ? <span data-testid="badge-otros-espacios" aria-label={`${elsewhere} ${elsewhere === 1 ? 'chat' : 'chats'} con algo nuevo en otro espacio`} className="grid h-5 min-w-[20px] shrink-0 place-items-center rounded-full bg-badge px-1 text-[11px] font-bold text-on-badge">{elsewhere > BADGE_MAX ? `${BADGE_MAX}+` : elsewhere}</span> : null}
    </button>
  );
}

/** Own account: the Lilachat logo alone (never «Personal» next to a logo). */
export const LilachatBrandPicture = () => <ObrixMark size={BRAND_PICTURE_PX} draw="opening" />;

/** A space: its logo with the Lilachat logo in its corner, ringed by the list's background. */
export function SpaceBrandPicture({ space }: { space: Pick<ClientWorkspace, 'name' | 'logoUrl'> }) {
  return (
    <span className="relative flex shrink-0">
      <SpaceLogo space={space} size={BRAND_PICTURE_PX} radius={SPACE_LOGO_RADIUS_PX} />
      <span className="absolute -bottom-[5px] -right-[5px] flex rounded-[7px] bg-list ring-2 ring-list">
        <Logo size={BRAND_BADGE_PX} />
      </span>
    </span>
  );
}

/** Me, top right: it opens Ajustes (Ajustes left the bottom bar). */
export function ProfileButton(props: { me: { name?: string | null; phone: string }; onClick?: () => void }) {
  return (
    <button type="button" data-testid="btn-perfil" aria-label="Tu perfil y ajustes" onClick={props.onClick} className="grid h-10 w-10 shrink-0 place-items-center rounded-full">
      <Avatar name={props.me.name ?? props.me.phone} size={AVATAR_PX} />
    </button>
  );
}

/** Folds the list beside the desk's rail (José, 21/10), pinned at the top right with the ⋮ (One UI batch 3). */
export function CollapseButton({ onCollapse }: { onCollapse: () => void }) {
  return (
    <button type="button" data-testid="btn-plegar-lista" aria-label="Plegar la lista" title="Plegar la lista" onClick={onCollapse} className="grid h-10 w-10 place-items-center rounded-full text-on-surface-variant hover:bg-surface">
      <PanelLeftClose size={18} />
    </button>
  );
}

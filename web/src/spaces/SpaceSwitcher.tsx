import { useEffect, type ReactNode } from 'react';
import { CircleCheck, KeyRound, Plus, X, type LucideIcon } from 'lucide-react';
import { requestsFor, requestsLabel, spaceSubtitle, type ClientWorkspace } from '@lilachat/shared';
import { ListCard } from '../ui/ListCard';
import { Logo } from '../ui/Logo';
import { SHEET_LOOK, SheetGrab } from '../ui/Overlay';
import { SpaceLogo } from './SpaceLogo';
import { useBackCloses } from '../pwa/useBackCloses';

const STATUS_PILL: Partial<Record<ClientWorkspace['status'], string>> = { pending: 'PENDIENTE', deactivated: 'SIN ACCESO' };
const PICTURE_PX = 40;

/**
 * «Cambiar de espacio» (design `e1-06-selector-espacios`, dressed as the
 * prototype's «Espacios» sheet): the personal account and each space with its
 * unread chats, the active one marked, and joining with a code or creating
 * one. Asks the list again when it opens.
 */
export function SpaceSwitcher(props: { spaces: readonly ClientWorkspace[] | null; currentId: string | null; me: { name?: string | null; phone: string }; personalUnread: number; onPick: (spaceId: string | null) => void; onJoin: () => void; onCreate: () => void; onClose: () => void; onOpen: () => void }) {
  useBackCloses(true, props.onClose);
  const { onOpen, onClose } = props;
  useEffect(() => {
    onOpen();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // Once per opening: the list is asked again when the switcher shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] sm:items-start sm:justify-start sm:p-3" onClick={onClose}>
      <div data-testid="selector-de-espacios" role="dialog" aria-label="Cambiar de espacio" onClick={(event) => event.stopPropagation()} className={`flex w-full flex-col overflow-hidden shadow-2xl sm:w-[420px] ${SHEET_LOOK.panel}`}>
        <SheetGrab />
        <header className={`flex items-center gap-2 ${SHEET_LOOK.header}`}>
          <h2 className={`min-w-0 flex-1 ${SHEET_LOOK.title}`}>Espacios</h2>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface">
            <X size={20} />
          </button>
        </header>
        <div className={`min-h-0 flex-1 overflow-y-auto ${SHEET_LOOK.body}`}>
          <ListCard kind="sheet">
            <SpaceRow id="personal" active={props.currentId === null} unread={props.personalUnread} name="Obrix · Personal" detail={`${props.me.name || props.me.phone} · Chats directos`} picture={<span aria-hidden className="flex shrink-0"><Logo size={PICTURE_PX} /></span>} onPick={() => props.onPick(null)} />
            {props.spaces === null ? <div className={`${ROW} animate-pulse`}><span className="h-10 w-10 rounded-xl bg-surface-variant" /><span className="h-4 w-2/5 rounded-full bg-surface-variant" /></div> : null}
            {(props.spaces ?? []).map((space) => {
              const active = props.currentId === space.id;
              return <SpaceRow key={space.id} id={space.id} active={active} blocked={space.status !== 'active'} unread={space.unreadChats} name={space.name} detail={spaceSubtitle(space)} requests={requestsFor(space)} tag={active ? 'ACTIVO' : STATUS_PILL[space.status]} picture={<SpaceLogo space={space} size={PICTURE_PX} quiet={!active} />} onPick={() => props.onPick(space.id)} />;
            })}
            <ActionRow testId="selector-unirme" Icon={KeyRound} label="Unirme con un código" onClick={props.onJoin} />
            <ActionRow testId="selector-crear" Icon={Plus} label="Crear un espacio" onClick={props.onCreate} />
          </ListCard>
        </div>
      </div>
    </div>
  );
}

const ROW = 'flex min-h-[64px] w-full items-center gap-3.5 px-[18px] py-2 text-left';

/** One account to enter: its picture, what it is and what is new in it; a check on the one I am in. */
function SpaceRow(props: { id: string; active: boolean; blocked?: boolean; unread: number; name: string; detail: string; /** Waiting to come in, for its admins (José 16/12). */ requests?: number; tag?: string; picture: ReactNode; onPick: () => void }) {
  return (
    <button type="button" data-testid={`selector-${props.id}`} disabled={props.blocked} aria-current={props.active} onClick={props.onPick} className={`${ROW} ${props.blocked ? 'opacity-60' : 'hover:bg-background'}`}>
      {props.picture}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[15px] font-bold">{props.name}</span>
          {props.tag ? <span className={`shrink-0 rounded-md px-1.5 text-[10px] font-extrabold leading-4 ${props.active ? 'bg-primary/10 text-primary' : 'bg-surface-variant text-on-surface-variant'}`}>{props.tag}</span> : null}
        </span>
        <span className="block truncate text-xs font-medium text-on-surface-variant">{props.detail}</span>
        {props.requests ? <span data-testid={`solicitudes-${props.id}`} className="block truncate text-xs font-bold text-primary">{requestsLabel(props.requests)}</span> : null}
      </span>
      {!props.blocked && props.unread > 0 ? <span className="grid h-[22px] min-w-[22px] shrink-0 place-items-center rounded-full bg-badge px-1.5 text-xs font-extrabold text-on-badge">{props.unread}</span> : null}
      {props.active ? <CircleCheck size={24} className="shrink-0 fill-on-surface text-surface" /> : null}
    </button>
  );
}

function ActionRow({ testId, Icon, label, onClick }: { testId: string; Icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" data-testid={testId} onClick={onClick} className="flex min-h-[52px] w-full items-center gap-3.5 px-[18px] text-left text-[15px] font-semibold hover:bg-background">
      <Icon size={22} className="shrink-0" /> {label}
    </button>
  );
}

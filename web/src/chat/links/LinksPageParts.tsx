import { ArrowLeft, EllipsisVertical, Link2, RotateCw, Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CategoryFilter, LinkChip, LinkGroup } from '@lilachat/shared';
import { HEADER_ICON } from '../headerIcon';
import type { LinkOrder } from './categoryViewModel';
import { LinkRow, LinkTile, type LinkActions } from './LinkRows';

/** The pieces of «Enlaces» (José 16/12, prototype out_o9/v8): its bar, title, chips, groups and states. */
const ICON = 22;

function IconButton({ testId, label, onClick, children }: { testId: string; label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" data-testid={testId} aria-label={label} title={label} onClick={onClick} className={HEADER_ICON}>{children}</button>;
}

type TopBarProps = { /** `null`: not searching. */ query: string | null; onQuery: (query: string | null) => void; onBack: () => void; /** Absent: nothing to change here (a channel's member). */ onMenu?: () => void; searchable: boolean };

/** Back, search and ⋮; the search takes the bar while it lasts. */
export function LinksTopBar({ query, onQuery, onBack, onMenu, searchable }: TopBarProps) {
  const searching = query !== null;
  return (
    <header className="flex h-[62px] shrink-0 items-center px-2 md:px-3">
      <IconButton testId="btn-volver-enlaces" label={searching ? 'Cerrar la búsqueda' : 'Volver al chat'} onClick={() => (searching ? onQuery(null) : onBack())}><ArrowLeft size={ICON} /></IconButton>
      {searching ? (
        <input autoFocus type="search" data-testid="buscar-enlaces" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Buscar por autor o texto" aria-label="Buscar por autor o texto" className="h-11 min-w-0 flex-1 bg-transparent px-1.5 text-[16px] text-on-surface outline-none placeholder:text-on-surface-variant [&::-webkit-search-cancel-button]:hidden" />
      ) : <span className="flex-1" />}
      {query ? <IconButton testId="limpiar-busqueda-enlaces" label="Limpiar la búsqueda" onClick={() => onQuery('')}><X size={ICON} /></IconButton> : null}
      {!searching && searchable ? <IconButton testId="btn-buscar-enlaces" label="Buscar" onClick={() => onQuery('')}><Search size={ICON} /></IconButton> : null}
      {!searching && onMenu ? <IconButton testId="btn-menu-enlaces" label="Más opciones" onClick={onMenu}><EllipsisVertical size={ICON} /></IconButton> : null}
    </header>
  );
}

export function LinksTitle({ line, children }: { line: string; children?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 px-5 pb-4 pt-2">
      <div className="min-w-0">
        <h2 className="text-[30px] font-extrabold leading-[1.1] tracking-tight text-on-surface">Enlaces</h2>
        <p data-testid="enlaces-guardados" className="mt-[5px] truncate text-[14px] text-on-surface-variant">{line || ' '}</p>
      </div>
      {children}
    </div>
  );
}

type PickerProps = { chips: readonly LinkChip[]; only: CategoryFilter; onOnly: (only: CategoryFilter) => void };

const countTone = (active: boolean) => `text-[12px] font-extrabold tabular-nums ${active ? 'text-background' : 'text-primary'}`;

/** One row of chips that scrolls sideways, drawn as the Chats filters. */
export function LinkChips({ chips, only, onOnly }: PickerProps) {
  return (
    <div role="tablist" aria-label="Categorías" className="flex shrink-0 gap-2 overflow-x-auto px-3 pb-1.5 pt-3 [scrollbar-width:none]">
      {chips.map((chip) => {
        const active = only === chip.id;
        return (
          <button key={chip.id} type="button" role="tab" aria-selected={active} data-testid={`chip-${chip.id}`} onClick={() => onOnly(chip.id)} className={`flex h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-[13px] text-[13px] font-bold ${active ? 'border-on-surface bg-on-surface text-background' : 'border-outline/25 text-on-surface hover:bg-surface'}`}>
            {chip.name}
            <span className={countTone(active)}>{chip.count}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The categories as a column, on a computer. */
export function CategoryColumn({ chips, only, onOnly }: PickerProps) {
  return (
    <nav aria-label="Categorías" className="flex w-[232px] shrink-0 flex-col gap-0.5 overflow-y-auto pb-6 pl-3">
      {chips.map((chip) => {
        const active = only === chip.id;
        return (
          <button key={chip.id} type="button" data-testid={`categoria-${chip.id}`} aria-current={active ? 'true' : undefined} onClick={() => onOnly(chip.id)} className={`flex min-h-[44px] items-center gap-2 rounded-full px-4 text-left text-[14px] font-bold ${active ? 'bg-on-surface text-background' : 'text-on-surface hover:bg-surface'}`}>
            <span className="min-w-0 flex-1 truncate">{chip.name}</span>
            <span className={countTone(active)}>{chip.count}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function OrderSelect({ order, onOrder }: { order: LinkOrder; onOrder: (order: LinkOrder) => void }) {
  return (
    <select data-testid="orden-enlaces" aria-label="Orden" value={order} onChange={(event) => onOrder(event.target.value === 'oldest' ? 'oldest' : 'newest')} className="h-[38px] shrink-0 rounded-full border border-outline/25 bg-transparent px-3 text-[13px] font-bold text-on-surface outline-none focus-visible:border-primary">
      <option value="newest">Más nuevos</option>
      <option value="oldest">Más viejos</option>
    </select>
  );
}

/** The grouped lists: a card of rows on a phone, a grid of cards on a computer. */
export function LinkGroups({ groups, wide, actions, onSeeAll }: { groups: readonly LinkGroup[]; wide: boolean; actions: LinkActions; onSeeAll: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-2 px-3 pb-10 pt-1">
      {groups.map((group) => (
        <section key={group.id} data-testid={`seccion-${group.id}`}>
          <div className="flex min-h-[44px] items-center justify-between gap-2 pl-3 pr-1">
            <h3 className="min-w-0 truncate text-[15px] font-extrabold text-on-surface">{group.name}<span className="ml-1.5 font-semibold text-on-surface-variant">{group.count}</span></h3>
            {group.more ? <button type="button" data-testid={`ver-todas-${group.id}`} onClick={() => onSeeAll(group.id)} className="min-h-[44px] shrink-0 px-2 text-[14px] font-bold text-primary">Ver todos</button> : null}
          </div>
          {wide ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">{group.items.map((item) => <LinkTile key={item.seq} item={item} actions={actions} />)}</ul>
          ) : (
            <ul className="overflow-hidden rounded-[26px] bg-surface">{group.items.map((item) => <LinkRow key={item.seq} item={item} actions={actions} />)}</ul>
          )}
        </section>
      ))}
    </div>
  );
}

const SKELETON_CHIPS = ['w-[72px]', 'w-[124px]', 'w-[108px]'];
const SKELETON_ROWS = [0, 1, 2];

export function LinksSkeleton() {
  return (
    <div data-testid="enlaces-cargando" className="px-3 pt-3 motion-safe:animate-pulse">
      <div className="flex gap-2">{SKELETON_CHIPS.map((width) => <div key={width} className={`h-[38px] rounded-full bg-on-surface/5 ${width}`} />)}</div>
      <div className="mb-3 ml-3 mt-6 h-3.5 w-32 rounded bg-on-surface/5" />
      <div className="rounded-[26px] bg-surface">
        {SKELETON_ROWS.map((row) => (
          <div key={row} className="flex items-center gap-3.5 px-3 py-[11px]">
            <div className="h-[62px] w-[62px] rounded-2xl bg-on-surface/5" />
            <div className="flex-1 space-y-2"><div className="h-3.5 w-11/12 rounded bg-on-surface/5" /><div className="h-3 w-1/2 rounded bg-on-surface/5" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

const PILL_BUTTON = 'mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-on-surface px-5 text-sm font-bold text-background';

export function LinksEmpty({ onBack }: { onBack: () => void }) {
  return (
    <div data-testid="enlaces-vacio" className="grid min-h-0 flex-1 place-items-center px-6 pb-24 text-center">
      <div className="max-w-xs">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-surface text-on-surface-variant"><Link2 size={26} aria-hidden /></span>
        <p className="mt-4 text-[17px] font-bold text-on-surface">Todavía no hay enlaces guardados</p>
        <p className="mt-1 text-[14px] text-on-surface-variant">Comparte un reel o pega un enlace en el chat.</p>
        <button type="button" onClick={onBack} className={PILL_BUTTON}>Ir al chat</button>
      </div>
    </div>
  );
}

export function LinksError({ message, onRetry }: { message?: string; onRetry: () => void }) {
  return (
    <div data-testid="enlaces-error" className="grid min-h-0 flex-1 place-items-center px-6 pb-24 text-center">
      <div className="max-w-xs">
        <p className="text-[16px] font-bold text-on-surface">No se pudieron traer tus enlaces</p>
        {message ? <p className="mt-1 text-[14px] text-on-surface-variant">{message}</p> : null}
        <button type="button" data-testid="btn-reintentar-enlaces" onClick={onRetry} className={PILL_BUTTON}><RotateCw size={16} aria-hidden /> Reintentar</button>
      </div>
    </div>
  );
}

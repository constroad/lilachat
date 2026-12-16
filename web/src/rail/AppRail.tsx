import { Avatar } from '../ui/Avatar';
import { Logo } from '../ui/Logo';
import { TAB_INFO } from './MobileNav';
import { mobileTabsFor, type BarPlace, type MobileTab } from './mobileTabs';

const COUNT_MAX = 99;
const RAIL_LOGO_PX = 40;
const RAIL_AVATAR_PX = 38;

/**
 * The desk's rail (One UI batch 3, prototype `out_o9/v5` › Escritorio): the
 * logo on top (it goes home), the same tabs as the phone's floating bar, and me
 * at the foot (Ajustes), on the list's own ground with a thin line (José 16/12:
 * the prototype's, no longer violet ink). No spaces here: the space is picked top left of the
 * list. Medios and Destacados moved to Ajustes and the list's ⋮, as in the APK.
 */
export function AppRail(props: {
  place: BarPlace;
  active: MobileTab | null;
  counts?: Partial<Record<MobileTab, number>>;
  me: { name?: string | null; phone: string };
  onPick: (tab: MobileTab) => void;
  onHome: () => void;
  onSettings: () => void;
}) {
  return (
    <nav data-testid="riel" aria-label="Obrix" className="flex h-full w-[72px] shrink-0 flex-col items-center gap-2.5 border-r border-outline/15 bg-list py-3.5">
      <a href="/" data-testid="logo-inicio" aria-label="Ir al inicio" title="Ir al inicio" onClick={(event) => { event.preventDefault(); props.onHome(); }} className="mb-2.5 rounded-xl">
        <Logo size={RAIL_LOGO_PX} />
      </a>
      {mobileTabsFor(props.place).map((tab) => (
        <RailTab key={tab} tab={tab} selected={tab === props.active} count={props.counts?.[tab] ?? 0} onPick={props.onPick} />
      ))}
      <span className="flex-1" />
      <button type="button" data-testid="riel-perfil" aria-label={`Mi perfil y ajustes: ${props.me.name ?? props.me.phone}`} title="Ajustes" onClick={props.onSettings} className="rounded-full p-0.5">
        <Avatar name={props.me.name ?? props.me.phone} size={RAIL_AVATAR_PX} />
      </button>
    </nav>
  );
}

/** A tab as the prototype draws it: the icon in a pill (56 × 34), the word under it. */
function RailTab(props: { tab: MobileTab; selected: boolean; count: number; onPick: (tab: MobileTab) => void }) {
  const { label, Icon } = TAB_INFO[props.tab];
  return (
    <button type="button" data-testid={`riel-${props.tab}`} aria-label={label} aria-current={props.selected || undefined} onClick={() => props.onPick(props.tab)} className={`flex flex-col items-center gap-0.5 text-[11px] font-bold ${props.selected ? 'text-primary' : 'text-on-surface-variant'}`}>
      <span className={`relative grid h-[34px] w-14 place-items-center rounded-full ${props.selected ? 'bg-primary/15' : 'hover:bg-on-surface/5'}`}>
        <Icon size={20} />
        {props.count > 0 ? <span data-testid={`riel-contador-${props.tab}`} className="absolute -top-1 right-1 min-w-[18px] rounded-full bg-badge px-1 text-center text-[10px] font-bold leading-[18px] text-on-badge">{props.count > COUNT_MAX ? `${COUNT_MAX}+` : props.count}</span> : null}
      </span>
      {label}
    </button>
  );
}

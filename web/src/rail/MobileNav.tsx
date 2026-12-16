import { AtSign, BarChart3, ListTodo, MessageCircle, Phone, SquarePen, Users, type LucideIcon } from 'lucide-react';
import { mobileTabsFor, type BarPlace, type MobileTab } from './mobileTabs';

/** Each tab's word and icon, the APK's (`app/src/ui/BottomNav.tsx`). */
export const TAB_INFO: Record<MobileTab, { label: string; Icon: LucideIcon }> = {
  chats: { label: 'Chats', Icon: MessageCircle },
  calls: { label: 'Llamadas', Icon: Phone },
  agenda: { label: 'Pendientes', Icon: ListTodo },
  encuestas: { label: 'Encuestas', Icon: BarChart3 },
  directory: { label: 'Directorio', Icon: Users },
  mentions: { label: 'Menciones', Icon: AtSign },
};
const COUNT_MAX = 99;

/**
 * The bar over the list on a phone, instead of the rail (José 06/11: the rail
 * took a fifth of the screen), floating like One UI's (José 15/12, prototype
 * `.nav/.cap/.round`): a translucent capsule with the tabs, the active one in a
 * tinted pill, and the list's pencil as the round button beside it. The
 * spaces switch from the list's own header; Ajustes, from my avatar.
 */
export function MobileNav(props: { place: BarPlace; active: MobileTab | null; counts?: Partial<Record<MobileTab, number>>; onPick: (tab: MobileTab) => void; onCompose?: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-[14px] bottom-[calc(18px+env(safe-area-inset-bottom))] z-10 flex items-center gap-2.5">
      <nav data-testid="barra-de-pestanas" aria-label="Secciones" className="pointer-events-auto flex h-[62px] flex-1 items-center justify-around rounded-[31px] bg-surface/80 px-1.5 shadow-lg ring-1 ring-outline/10 backdrop-blur-xl">
        {mobileTabsFor(props.place).map((tab) => (
          <TabButton key={tab} tab={tab} selected={tab === props.active} count={props.counts?.[tab] ?? 0} onPick={props.onPick} />
        ))}
      </nav>
      {props.onCompose ? (
        <button type="button" data-testid="btn-lapiz-nuevo-chat" aria-label="Nuevo chat" title="Nuevo chat" onClick={props.onCompose} className="pointer-events-auto grid h-[62px] w-[62px] shrink-0 place-items-center rounded-full bg-badge text-on-badge shadow-lg">
          <SquarePen size={24} />
        </button>
      ) : null}
    </div>
  );
}

function TabButton(props: { tab: MobileTab; selected: boolean; count: number; onPick: (tab: MobileTab) => void }) {
  const { label, Icon } = TAB_INFO[props.tab];
  return (
    <button type="button" data-testid={`tab-${props.tab}`} aria-label={label} aria-current={props.selected || undefined} onClick={() => props.onPick(props.tab)} className={`relative flex h-[50px] min-w-0 flex-1 flex-col items-center justify-center gap-px rounded-[25px] text-[11px] font-bold ${props.selected ? 'bg-primary/15 text-primary' : 'text-on-surface-variant'}`}>
      <Icon size={21} />
      {props.count > 0 ? <span data-testid={`contador-${props.tab}`} className="absolute left-1/2 top-1 ml-1.5 min-w-[18px] rounded-full bg-badge px-1 text-center text-[10px] font-bold leading-[18px] text-on-badge">{props.count > COUNT_MAX ? `${COUNT_MAX}+` : props.count}</span> : null}
      {label}
    </button>
  );
}

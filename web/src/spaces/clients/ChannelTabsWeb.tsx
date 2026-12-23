import { ClipboardList, ListChecks, MessageCircle, MessagesSquare, ReceiptText, Wallet, type LucideIcon } from 'lucide-react';
import { CHANNEL_TAB_LABELS, type ChannelTab } from '@lilachat/shared';

/** Prototype `CLIENT_TABS`: forum, account_balance_wallet, receipt_long, checklist, pending_actions. */
const TAB_ICONS: Record<ChannelTab, LucideIcon> = { chat: MessagesSquare, account: Wallet, services: ReceiptText, checklist: ListChecks, pending: ClipboardList, whatsapp: MessageCircle };

/**
 * A client's channel (designs f-03 and e2-17), in José's order of 30/10 night:
 * Chat · Cuenta · Servicios · Checklist · Pendientes. Cuenta only for whoever
 * sees money; a restricted member only gets the tabs an admin picked
 * (`channelTabsFor`, decided in shared).
 *
 * The tabs of a client's channel under the chat's head (José 15/12, One UI, prototype `.tabs`):
 * a row that scrolls sideways, padding 0 12 8, gap 6; each tab a pill of 34 px, 13 bold, its icon
 * of 18; the open one tinted with the brand.
 */
export function ChannelTabs(props: { tabs: ChannelTab[]; tab: ChannelTab; onTab: (tab: ChannelTab) => void; counter: string | null; services: number; overdue: boolean; /** Where the red dot of overdue tasks goes. */ overdueOn: ChannelTab }) {
  const badges: Partial<Record<ChannelTab, string | null>> = { services: props.services ? String(props.services) : null, checklist: props.counter };
  return (
    <div role="tablist" data-testid="pestanas-canal" className="flex shrink-0 gap-1.5 overflow-x-auto bg-background px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {props.tabs.map((key) => {
        const Icon = TAB_ICONS[key];
        const on = props.tab === key;
        return (
          <button key={key} type="button" role="tab" aria-selected={on} data-testid={`pestana-canal-${key}`} onClick={() => props.onTab(key)} className={`flex h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[17px] px-3.5 text-[13px] font-bold transition-[transform,background-color] active:scale-[0.975] ${on ? 'bg-primary/10 text-primary' : 'text-on-surface-variant hover:bg-on-surface/5 hover:text-on-surface'}`}>
            <Icon size={18} className="shrink-0" />
            {CHANNEL_TAB_LABELS[key]}
            {badges[key] ? <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-bold text-primary">{badges[key]}</span> : null}
            {key === props.overdueOn && props.overdue ? <span data-testid={`pestana-canal-${key}-vencidos`} className="h-2 w-2 rounded-full bg-error" /> : null}
          </button>
        );
      })}
    </div>
  );
}

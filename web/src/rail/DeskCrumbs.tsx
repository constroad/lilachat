import { Fragment } from 'react';
import { breadcrumbOf, type CrumbChat } from '../layout';
import { useClientOfChat } from '../spaces/clients/useSpaceClients';

/**
 * The route over the chat on the desk (One UI batch 3, prototype `out_o9/v5` ›
 * Escritorio `.crumbs`): «CONSTROAD › Canales › obra-miraflores», the last in ink.
 */
export function DeskCrumbs(props: { chat: CrumbChat & { id: string }; spaceName?: string | null }) {
  const isClient = useClientOfChat(props.chat.id) !== null;
  const crumbs = breadcrumbOf({ spaceName: props.spaceName, chat: props.chat, isClient });
  return (
    <nav data-testid="migas" aria-label="Dónde estás" className="flex h-[52px] shrink-0 items-center gap-1.5 border-b border-outline/15 bg-background px-[18px] text-[13px] font-semibold text-on-surface-variant">
      {crumbs.map((crumb, index) => (
        <Fragment key={index}>
          {index > 0 ? <span aria-hidden>›</span> : null}
          {index === crumbs.length - 1 ? <b className="truncate text-on-surface">{crumb}</b> : <span className="shrink-0">{crumb}</span>}
        </Fragment>
      ))}
    </nav>
  );
}

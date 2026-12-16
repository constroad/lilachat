import { UserX } from 'lucide-react';
import { avatarToneOf, looksLikeSupplier, NOT_CLIENT_LABEL, prospectNameOf, prospectTimeOf, rowLinesOf, rowScoreOf, rowStatusOf, type ProspectView } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { Pill, ProspectAvatar, initialsOf } from './daliParts';
import { ProspectRowMenu } from './ProspectRowMenu';

/** What `initialsOf` gives a name without letters: a prospect that is still only a phone number. */
const NO_INITIALS = '·';
const ROW_AVATAR = 48;

/**
 * A prospect in the inbox, One UI (prototype out_o9/v5, `daliInbox()`): the circle in the person's tone; the name and
 * when; what was asked; the ONE pill of what to do (late, what is missing or the stage, dl-01 v4) with «service · origin
 * · who attends»; and on the right the score and the unread count. Rows sit in their section's card. «No es cliente» is
 * in the row's menu, and in sight when Dali closed it by itself as a supplier.
 */
export function ProspectRow(props: { prospect: ProspectView; unread?: number; selected: boolean; now: Date; onOpen: () => void; onNotClient: (prospect: ProspectView) => void }) {
  const { prospect, now } = props;
  const name = prospectNameOf(prospect);
  const unread = props.unread ?? 0;
  const status = rowStatusOf(prospect, now);
  const lines = rowLinesOf(prospect, now);
  const score = rowScoreOf(prospect.score);
  const selected = props.selected ? 'bg-primary/10' : 'hover:bg-on-surface/5';
  return (
    <div className={`group relative transition-colors ${selected}`}>
      <button
        type="button"
        data-testid={`fila-prospecto-${prospect.id}`}
        aria-current={props.selected}
        onClick={props.onOpen}
        className="flex w-full items-start gap-3 px-4 py-3 text-left active:scale-[0.99]"
      >
        {initialsOf(name) === NO_INITIALS ? <ProspectAvatar name={name} size="xl" /> : <Avatar name={name} size={ROW_AVATAR} tone={avatarToneOf(name)} />}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={`min-w-0 flex-1 truncate text-[16px] ${unread > 0 ? 'font-extrabold' : 'font-bold'}`}>{name}</span>
            <span className={`shrink-0 text-[12px] ${unread > 0 || props.selected ? 'font-bold text-primary' : 'text-on-surface-variant'}`}>{prospectTimeOf(prospect.lastActivityAt, now)}</span>
          </span>
          <span data-testid="pedido-prospecto" className="mt-0.5 block h-5 truncate text-[14px] text-on-surface-variant">{lines.ask ?? ''}</span>
          <span className="mt-1.5 flex min-w-0 items-center gap-1.5">
            <span data-testid="estado-prospecto" title={status.full ?? status.text} className="flex min-w-0 shrink"><Pill shrink tone={status.tone}>{status.text}</Pill></span>
            <span data-testid="meta-prospecto" className="min-w-0 flex-1 truncate text-[12px] text-on-surface-variant">{lines.meta}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
          {score ? <b data-testid="puntaje-prospecto" aria-label={`${score.score} puntos`} className="text-[13px] font-extrabold tabular-nums">{score.score}</b> : null}
          {unread > 0 ? <span data-testid="sin-leer-prospecto" className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-badge px-1.5 text-[12px] font-extrabold text-on-badge">{unread}</span> : null}
        </span>
      </button>
      {looksLikeSupplier(prospect) ? (
        <button type="button" data-testid={`no-es-cliente-${prospect.id}`} onClick={() => props.onNotClient(prospect)} className="mb-3 ml-[76px] inline-flex h-9 items-center gap-1.5 rounded-full border border-outline/30 px-3.5 text-[13px] font-semibold hover:bg-background">
          <UserX size={15} /> {NOT_CLIENT_LABEL}
        </button>
      ) : null}
      <div className="absolute bottom-2 right-3">
        <ProspectRowMenu id={prospect.id} onNotClient={() => props.onNotClient(prospect)} />
      </div>
    </div>
  );
}

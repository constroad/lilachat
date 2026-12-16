import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, BellRing, CalendarClock, CircleCheck, Flag, Hand } from 'lucide-react';
import { BOARD_ACTION_LABEL, UNDO_TOAST_MS, avatarToneOf, boardActionOf, boardOf, prospectNameOf, rowLinesOf, rowScoreOf, rowStatusOf, undoPatchOf, undoToastTextOf, type BoardColumnKey, type ProspectView, type UndoableKind } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { ResultDialog } from './ResultDialog';
import { sendChange, type ChangeOutcome } from './sellerDesk';
import { Pill, ProspectAvatar, initialsOf } from './daliParts';

/**
 * Dali's board by lead state (IA link 346, José 15/12; prototype out_o9/v6): four columns, one button per card that
 * moves it on («Tomar», «Resultado»), and a toast with «Deshacer». On a phone the columns scroll sideways, one under
 * the thumb; on a computer they share the width beside the list.
 */

const COLUMN_ICON: Record<BoardColumnKey, typeof Bot> = { dali: Bot, now: BellRing, following: CalendarClock, closed: CircleCheck };
const CARD = 'rounded-[24px] bg-surface p-2.5 dark:bg-surface-variant';
const NO_INITIALS = '·';

export type UndoToast = { text: string; undo: (() => Promise<void>) | null };

type BoardProps = {
  jwt: string;
  spaceId: string;
  prospects: readonly ProspectView[];
  me: string;
  service?: string;
  unreadOf: (chatId: string) => number;
  now: Date;
  wide?: boolean;
  onOpen: (prospect: ProspectView) => void;
  onChanged: (prospect: ProspectView) => void;
  onStale: () => void;
  onToast: (toast: UndoToast) => void;
};

export function ProspectBoard(props: BoardProps) {
  const { prospects, me, service, unreadOf, now } = props;
  const columns = useMemo(() => boardOf(prospects, { me, service, unreadOf }, now), [prospects, me, service, unreadOf, now]);
  const [resultOf, setResultOf] = useState<ProspectView | null>(null);
  const settle = useSettle(props);
  const take = async (prospect: ProspectView) => settle('take', prospect, await sendChange(props.jwt, props.spaceId, prospect, { assignee: 'me' }));
  return (
    <div data-testid="tablero-dali" className={`flex items-start gap-2.5 ${props.wide ? 'overflow-x-auto px-4 pb-8 pt-1' : 'snap-x snap-mandatory overflow-x-auto px-3 pb-6 [scrollbar-width:none]'}`}>
      {columns.map((column) => {
        const Icon = COLUMN_ICON[column.key];
        return (
          <section key={column.key} data-testid={`columna-${column.key}`} className={`${CARD} ${props.wide ? 'min-w-[220px] flex-1' : 'w-[272px] shrink-0 snap-start'}`}>
            <h4 className="mx-1 mb-1 mt-0.5 flex items-center gap-2 text-[14px] font-extrabold">
              <Icon size={18} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{column.label}</span>
              <span className="grid h-[22px] min-w-[24px] place-items-center rounded-full bg-primary/10 px-1.5 text-[12px] text-primary">{column.items.length}</span>
            </h4>
            {column.items.length === 0 ? <p className="px-2 py-4 text-center text-[13px] text-on-surface-variant">Nada aquí</p> : null}
            {column.items.map((prospect) => (
              <BoardCard key={prospect.id} prospect={prospect} unread={unreadOf(prospect.chatId)} now={now} onOpen={() => props.onOpen(prospect)} onAction={(action) => (action === 'take' ? void take(prospect) : setResultOf(prospect))} />
            ))}
          </section>
        );
      })}
      {resultOf ? (
        <ResultDialog
          jwt={props.jwt}
          spaceId={props.spaceId}
          prospect={resultOf}
          onClose={() => setResultOf(null)}
          onDone={(answer) => {
            setResultOf(null);
            settle('result', resultOf, answer);
          }}
        />
      ) : null}
    </div>
  );
}

/** After an action: the board shows it at once, and the toast offers to undo it with the version it left. */
function useSettle(props: Pick<BoardProps, 'jwt' | 'spaceId' | 'onChanged' | 'onStale' | 'onToast'>) {
  const { jwt, spaceId, onChanged, onStale, onToast } = props;
  return useCallback(
    (kind: UndoableKind, before: ProspectView, answer: ChangeOutcome) => {
      if (!answer.ok) {
        if (answer.stale) onStale();
        onToast({ text: answer.message, undo: null });
        return;
      }
      const after = answer.prospect;
      onChanged(after);
      const change = undoPatchOf(kind, before);
      const undo = change
        ? async () => {
            const back = await sendChange(jwt, spaceId, after, change);
            if (back.ok) onChanged(back.prospect);
            else onStale();
          }
        : null;
      onToast({ text: undoToastTextOf(kind, after, after.result?.outcome), undo });
    },
    [jwt, spaceId, onChanged, onStale, onToast],
  );
}

function BoardCard(props: { prospect: ProspectView; unread: number; now: Date; onOpen: () => void; onAction: (action: 'take' | 'result') => void }) {
  const { prospect, now } = props;
  const name = prospectNameOf(prospect);
  const action = boardActionOf(prospect);
  const status = rowStatusOf(prospect, now);
  const score = rowScoreOf(prospect.score);
  return (
    <div data-testid={`tarjeta-${prospect.id}`} className="mt-2 rounded-[18px] bg-background p-2.5">
      <button type="button" onClick={props.onOpen} className="flex w-full items-center gap-2.5 text-left">
        {initialsOf(name) === NO_INITIALS ? <ProspectAvatar name={name} size="sm" /> : <Avatar name={name} size={34} tone={avatarToneOf(name)} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold">{name}</span>
          <span className="block truncate text-[13px] text-on-surface-variant">{rowLinesOf(prospect, now).meta}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {score ? <b className="text-[13px] tabular-nums">{score.score}</b> : null}
          {props.unread > 0 ? <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-primary px-1 text-[11px] font-extrabold text-on-primary">{props.unread}</span> : null}
        </span>
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span title={status.full ?? status.text} className="flex min-w-0 flex-[1_1_120px]"><Pill shrink tone={status.tone}>{status.text}</Pill></span>
        {action ? (
          <button type="button" data-testid={`accion-${prospect.id}`} onClick={() => props.onAction(action)} className="ml-auto inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-on-surface px-3.5 text-[13px] font-extrabold text-surface active:scale-95">
            {action === 'take' ? <Hand size={15} /> : <Flag size={15} />}
            {BOARD_ACTION_LABEL[action]}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** The video's dark toast with «Deshacer»: it leaves by itself; undoing closes it at once. */
export function UndoToastView(props: { toast: UndoToast | null; onClose: () => void }) {
  const { toast, onClose } = props;
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(onClose, UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, onClose]);
  if (!toast) return null;
  return (
    <div role="status" data-testid="aviso-deshacer" className="fixed bottom-24 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-2xl bg-on-surface py-2 pl-4 pr-2 text-[13px] font-bold text-surface shadow-lg">
      <span className="min-w-0 truncate">{toast.text}</span>
      {toast.undo ? (
        <button
          type="button"
          data-testid="deshacer"
          onClick={() => {
            const undo = toast.undo;
            onClose();
            void undo?.();
          }}
          className="h-8 shrink-0 rounded-xl bg-surface/20 px-3 font-extrabold"
        >
          Deshacer
        </button>
      ) : null}
    </div>
  );
}

const LAYOUT_KEY = 'lilachat.dali.vista';

/** Lista or Tablero, remembered by this browser (a seller who works on the board opens on it). */
export function useInboxLayout(): ['list' | 'board', (layout: 'list' | 'board') => void] {
  const [layout, setLayout] = useState<'list' | 'board'>(() => {
    try {
      return localStorage.getItem(LAYOUT_KEY) === 'board' ? 'board' : 'list';
    } catch {
      return 'list';
    }
  });
  const choose = useCallback((next: 'list' | 'board') => {
    setLayout(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // Private mode: the choice lasts this visit.
    }
  }, []);
  return [layout, choose];
}

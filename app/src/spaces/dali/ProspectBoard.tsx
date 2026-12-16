import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BellRing, Bot, CalendarClock, CircleCheck, Flag, Hand } from 'lucide-react-native';
import { BOARD_ACTION_LABEL, UNDO_TOAST_MS, boardActionOf, boardOf, prospectNameOf, rowLinesOf, rowScoreOf, rowStatusOf, undoPatchOf, undoToastTextOf, type BoardColumnKey, type ChangeOutcome, type ProspectView, type UndoableKind, type UndoToast } from '@lilachat/shared';
import { createPrefStore } from '../../ui/prefStore';
import { useColores } from '../../ui/tema';
import { Pill, notify } from './daliParts';
import { ProspectAvatar } from './ProspectRow';
import { ResultSheet } from './ResultSheet';
import { sendChange } from './sellerDesk';

/**
 * Dali's board by lead state on the APK (IA link 346, José 15/12; prototype out_o9/v6): the four columns slide
 * sideways, one under the thumb; one button per card moves it on («Tomar», «Resultado»), and a toast with «Deshacer»
 * undoes it with the seller changes that already exist. Same engines as the web (`shared/prospectBoardView`).
 */

const COLUMN_ICON: Record<BoardColumnKey, typeof Bot> = { dali: Bot, now: BellRing, following: CalendarClock, closed: CircleCheck };
/** A column's width (dp): the prototype's 272, so the next one peeks at the edge. */
const COLUMN_WIDTH = 272;
const CARD_AVATAR = 34;
const ICON = 18;
const SMALL_ICON = 15;

export type BoardDesk = { jwt: string; spaceId: string; onChanged: (prospect: ProspectView) => void; onStale: () => void };

type BoardProps = { desk: BoardDesk; prospects: readonly ProspectView[]; me: string; service?: string; unreadOf: (chatId: string) => number; now: Date; onOpen: (prospect: ProspectView) => void; onHold: (prospect: ProspectView) => void; onToast: (toast: UndoToast) => void };

export function ProspectBoard(props: BoardProps) {
  const { prospects, me, service, unreadOf, now, desk } = props;
  const columns = useMemo(() => boardOf(prospects, { me, service, unreadOf }, now), [prospects, me, service, unreadOf, now]);
  const [resultOf, setResultOf] = useState<ProspectView | null>(null);
  const settle = useSettle(desk, props.onToast);
  const take = async (prospect: ProspectView) => settle('take', prospect, await sendChange(desk.jwt, desk.spaceId, prospect, { assignee: 'me' }));
  return (
    <>
      <ScrollView testID="tablero-dali" horizontal showsHorizontalScrollIndicator={false} snapToInterval={COLUMN_WIDTH + 10} decelerationRate="fast" contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
        {columns.map((column) => (
          <Column key={column.key} columnKey={column.key} label={column.label} count={column.items.length}>
            {column.items.map((prospect) => (
              <BoardCard key={prospect.id} prospect={prospect} unread={unreadOf(prospect.chatId)} now={now} onOpen={props.onOpen} onHold={props.onHold} onAction={(action) => (action === 'take' ? void take(prospect) : setResultOf(prospect))} />
            ))}
          </Column>
        ))}
      </ScrollView>
      <ResultSheet
        visible={resultOf !== null}
        jwt={desk.jwt}
        spaceId={desk.spaceId}
        prospect={resultOf}
        onClose={() => setResultOf(null)}
        onDone={(answer) => {
          const before = resultOf;
          setResultOf(null);
          if (before) settle('result', before, answer);
        }}
      />
    </>
  );
}

/** After an action: the board shows it at once, and the toast offers to undo it with the version it left. */
function useSettle(desk: BoardDesk, onToast: (toast: UndoToast) => void) {
  const { jwt, spaceId, onChanged, onStale } = desk;
  return useCallback(
    (kind: UndoableKind, before: ProspectView, answer: ChangeOutcome) => {
      if (!answer.ok) {
        if (answer.stale) onStale();
        notify(answer.message);
        return;
      }
      const after = answer.prospect;
      onChanged(after);
      const patch = undoPatchOf(kind, before);
      const undo = patch
        ? async () => {
            const back = await sendChange(jwt, spaceId, after, patch);
            if (back.ok) onChanged(back.prospect);
            else onStale();
          }
        : null;
      onToast({ text: undoToastTextOf(kind, after, after.result?.outcome), undo });
    },
    [jwt, spaceId, onChanged, onStale, onToast],
  );
}

function Column(props: { columnKey: BoardColumnKey; label: string; count: number; children: ReactNode }) {
  const colors = useColores();
  const Icon = COLUMN_ICON[props.columnKey];
  return (
    <View testID={`columna-${props.columnKey}`} style={{ width: COLUMN_WIDTH }} className="self-start rounded-[24px] bg-surface p-2.5">
      <View className="mx-1 mb-1 mt-0.5 flex-row items-center gap-2">
        <Icon size={ICON} color={colors['on-surface']} />
        <Text numberOfLines={1} className="min-w-0 flex-1 text-[14px] font-extrabold text-on-surface">{props.label}</Text>
        <View className="h-[22px] min-w-[24px] items-center justify-center rounded-full bg-primary/10 px-1.5">
          <Text className="text-[12px] font-bold text-primary">{String(props.count)}</Text>
        </View>
      </View>
      {props.count === 0 ? <Text className="px-2 py-4 text-center text-[13px] text-on-surface-variant">Nada aquí</Text> : props.children}
    </View>
  );
}

function BoardCard(props: { prospect: ProspectView; unread: number; now: Date; onOpen: (prospect: ProspectView) => void; onHold: (prospect: ProspectView) => void; onAction: (action: 'take' | 'result') => void }) {
  const colors = useColores();
  const { prospect, now } = props;
  const name = prospectNameOf(prospect);
  const action = boardActionOf(prospect);
  const status = rowStatusOf(prospect, now);
  const score = rowScoreOf(prospect.score);
  const ActionIcon = action === 'take' ? Hand : Flag;
  return (
    <View testID={`tarjeta-${prospect.id}`} className="mt-2 rounded-[18px] bg-background p-2.5">
      <Pressable accessibilityRole="button" onPress={() => props.onOpen(prospect)} onLongPress={() => props.onHold(prospect)} className="flex-row items-center gap-2.5">
        <ProspectAvatar name={name} size={CARD_AVATAR} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[15px] font-bold text-on-surface">{name}</Text>
          <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{rowLinesOf(prospect, now).meta}</Text>
        </View>
        <View className="shrink-0 items-end gap-1">
          {score ? <Text className="text-[13px] font-extrabold text-on-surface">{String(score.score)}</Text> : null}
          {props.unread > 0 ? (
            <View className="h-5 min-w-[20px] items-center justify-center rounded-full bg-badge px-1">
              <Text className="text-[11px] font-extrabold text-on-badge">{String(props.unread)}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      <View className="mt-2 flex-row flex-wrap items-center gap-x-2 gap-y-1.5">
        <View style={{ flexShrink: 1 }} className="flex-row">
          <Pill shrink tone={status.tone}>{status.text}</Pill>
        </View>
        {action ? (
          <Pressable testID={`accion-${prospect.id}`} accessibilityRole="button" onPress={() => props.onAction(action)} className="ml-auto h-9 flex-row items-center gap-1.5 rounded-full bg-on-surface px-3.5">
            <ActionIcon size={SMALL_ICON} color={colors.surface} />
            <Text className="text-[13px] font-extrabold text-surface">{BOARD_ACTION_LABEL[action]}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** The video's dark toast with «Deshacer», over the bottom bar: it leaves by itself; undoing closes it at once. */
export function UndoSnackbar(props: { toast: UndoToast | null; onClose: () => void; /** In its place, not floating: the foot of a full screen. */ inline?: boolean }) {
  const { toast, onClose } = props;
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(onClose, UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, onClose]);
  if (!toast) return null;
  return (
    <View pointerEvents="box-none" className={props.inline ? 'items-center' : 'absolute bottom-4 left-0 right-0 items-center px-4'}>
      <View testID="aviso-deshacer" accessibilityLiveRegion="polite" className="max-w-full flex-row items-center gap-3 rounded-2xl bg-on-surface py-2 pl-4 pr-2">
        <Text numberOfLines={1} className="min-w-0 shrink text-[13px] font-bold text-surface">{toast.text}</Text>
        {toast.undo ? (
          <Pressable
            testID="deshacer"
            accessibilityRole="button"
            onPress={() => {
              const undo = toast.undo;
              onClose();
              void undo?.();
            }}
            className="h-9 justify-center rounded-xl bg-surface/20 px-3"
          >
            <Text className="text-[13px] font-extrabold text-surface">Deshacer</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Lista or Tablero, remembered on the phone as the web remembers it in the browser. */
const layoutPref = createPrefStore<'list' | 'board'>('lilachat.dali.vista', (stored) => (stored === 'board' ? 'board' : 'list'), 'list');
export function useInboxLayout(): ['list' | 'board', (layout: 'list' | 'board') => void] {
  return [layoutPref.use(), layoutPref.set];
}

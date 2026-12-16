import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import type { ShortcutRow } from '@lilachat/shared';
import { CardRows } from '../../ui/CardRows';
import { CARD_CLASS } from '../../ui/oneUi';
import { Sheet } from '../../ui/Sheet';
import { SheetRowSkeleton, SheetTitle } from '../../ui/SheetMenu';
import { AppActionRows } from './AppActionRows';

const MAX_SCREEN_SHARE = 0.85;
const SKELETON_ROWS = [0, 1, 2];

export type QuickActionsSheetProps = {
  visible: boolean;
  title: string;
  hint: string;
  rows: readonly ShortcutRow[];
  /** Still asking: skeleton rows. */
  loading: boolean;
  failed: boolean;
  emptyText: string;
  testID: string;
  testPrefix: string;
  footer?: string;
  onRetry: () => void;
  onPick: (row: ShortcutRow) => void;
  onClose: () => void;
  /** What sits above the rows (the space's ⚡ shows its answers there). */
  children?: ReactNode;
};

/** The sheet of a ⚡: the space's (prototype `rayo`, José 16/12) and a chat's (R31/10) draw the same. */
export function QuickActionsSheet(props: QuickActionsSheetProps) {
  const { height } = useWindowDimensions();
  return (
    // On a tablet the card keeps a phone's width (560), centered.
    <Sheet visible={props.visible} onClose={props.onClose} testID={props.testID} tone="background" className="w-full max-w-[560px] self-center px-3" dragArea="handle" maxHeight={height * MAX_SCREEN_SHARE} bottomRoom={12}>
      <SheetTitle onClose={props.onClose}>{props.title}</SheetTitle>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text className="px-2 text-[13px] text-on-surface-variant">{props.hint}</Text>
        {props.children ? <View className={CARD_CLASS}>{props.children}</View> : null}
        {props.loading ? <CardRows>{SKELETON_ROWS.map((index) => <SheetRowSkeleton key={index} />)}</CardRows> : null}
        {props.failed ? <Pressable onPress={props.onRetry} className="min-h-[44px] justify-center rounded-[26px] bg-error/10 px-4 py-3"><Text className="text-[13px] text-error">No se pudieron leer las acciones. Toca para reintentar.</Text></Pressable> : null}
        {!props.loading && !props.failed && props.rows.length === 0 ? <Text testID="acciones-vacias" className="rounded-[26px] bg-surface p-4 text-[14px] text-on-surface-variant">{props.emptyText}</Text> : null}
        {props.rows.length ? <AppActionRows rows={props.rows} testPrefix={props.testPrefix} onPick={props.onPick} /> : null}
        {props.footer ? <Text className="text-center text-[12px] text-on-surface-variant">{props.footer}</Text> : null}
      </ScrollView>
    </Sheet>
  );
}

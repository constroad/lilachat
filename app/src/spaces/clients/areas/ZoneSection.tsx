import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Cta } from '../../../ui/form/FormActions';
import { CARD_CLASS, SECTION_HEADER_CLASS, SECTION_LABEL_CLASS } from '../../../ui/oneUi';

/** The filled field of a One UI card: no box line, the screen's background under the text. */
export const ZONE_FIELD_CLASS = 'min-h-[48px] rounded-2xl bg-background px-3';

/**
 * José 23/12 («que use One UI y el tema de Obrix»): each part of a zone is a One UI section, its muted
 * label in sentence case over a rounded card on the background, as in the chats and the forms.
 */
export function ZoneSection({ title, aside, asideTone = 'muted', right, testID, children }: { title: string; aside?: string; asideTone?: 'muted' | 'accent' | 'error'; right?: ReactNode; testID?: string; children: ReactNode }) {
  const tone = asideTone === 'accent' ? 'text-primary' : asideTone === 'error' ? 'text-error' : 'text-on-surface-variant';
  return (
    <View testID={testID}>
      <View className={SECTION_HEADER_CLASS}>
        <Text accessibilityRole="header" className={`flex-1 ${SECTION_LABEL_CLASS}`}>{title}</Text>
        {aside ? <Text className={`text-[13px] font-bold ${tone}`}>{aside}</Text> : null}
        {right}
      </View>
      <View className={`${CARD_CLASS} gap-2 p-4`}>{children}</View>
    </View>
  );
}

/** A One UI label inside a card (where the card is itself a row, as in the photo-and-tape screen). */
export function ZoneCardTitle({ title, side }: { title: string; side?: string }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className={`min-w-0 flex-1 ${SECTION_LABEL_CLASS}`}>{title}</Text>
      {side ? <Text className="text-[13px] font-bold text-primary">{side}</Text> : null}
    </View>
  );
}

/**
 * The one action of a zone screen (José 23/12: «¿el botón lila es el tema de Obrix?»): the One UI ink
 * button, graphite in light and white in dark, as in the chats; what stops it is said under it.
 */
export function ZoneBottomAction(props: { testID: string; label: string; Icon: LucideIcon; busy: boolean; note?: string | null; onPress: () => void }) {
  return (
    <View className="gap-1.5 bg-background px-4 pb-4 pt-2">
      <Cta testID={props.testID} label={props.label} Icon={props.Icon} busy={props.busy} onPress={props.onPress} />
      {props.note ? <Text testID={`${props.testID}-nota`} className="text-center text-[13px] text-on-surface-variant">{props.note}</Text> : null}
    </View>
  );
}

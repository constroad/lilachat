import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useColores } from '../../ui/tema';

const FRAME = 'w-full overflow-hidden rounded-[22px] bg-surface';

export type ChatCardProps = {
  testID?: string;
  Icon: LucideIcon;
  /** What it is: «Encuesta de Ana Torres», «Checklist, 2 de 3». */
  label: string;
  title: string;
  /** Muted, under the title; an empty one is not drawn. */
  lines?: readonly { text: string | null | undefined; testID?: string }[];
  /** At the right of the label: the menu of a checklist. */
  aside?: ReactNode;
  /** Edge to edge over the label: the photo of a reminder. */
  media?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  children?: ReactNode;
};

/**
 * The one card of the chat (José 16/12, prototype `echat`): the poll, the event, the reminder and the
 * checklist. On the card's own surface whoever sent it: the ink of my bubbles would hide its controls.
 */
export function ChatCard(props: ChatCardProps) {
  const colors = useColores();
  const body = (
    <>
      {props.media}
      <View className="px-3.5 pb-3 pt-3.5">
        <View className="mb-1.5 min-h-[20px] flex-row items-center gap-2">
          <props.Icon size={18} color={colors.primary} />
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px] font-semibold text-on-surface-variant">{props.label}</Text>
          {props.aside}
        </View>
        <Text className="text-[16px] font-extrabold leading-[21px] text-on-surface">{props.title}</Text>
        {props.lines?.map((line, index) => (line.text ? <Text key={index} testID={line.testID} className="mt-0.5 text-[13px] leading-[18px] text-on-surface-variant">{line.text}</Text> : null))}
        {props.children}
      </View>
    </>
  );
  if (!props.onPress) return <View testID={props.testID} className={FRAME}>{body}</View>;
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={props.accessibilityLabel} onPress={props.onPress} onLongPress={props.onLongPress} delayLongPress={350} className={FRAME}>
      {body}
    </Pressable>
  );
}

export const ChatCardError = ({ text, testID }: { text?: string; testID?: string }) => (text ? <Text testID={testID} accessibilityLiveRegion="polite" className="mt-2 text-[13px] font-bold leading-[18px] text-error">{text}</Text> : null);

type PendingProps = { failed: boolean; failedText: string; testID: string; onRetry: () => void };

/** In the card's place until it arrives; it did not, a tap asks again. */
export function ChatCardPending(props: PendingProps) {
  if (!props.failed) return <View className="h-36 w-full rounded-[22px] bg-surface opacity-60" />;
  return (
    <Pressable testID={props.testID} accessibilityRole="button" onPress={props.onRetry} className={`min-h-[52px] justify-center px-3.5 py-3 ${FRAME}`}>
      <Text className="text-[13px] leading-[18px] text-on-surface-variant">{`${props.failedText} Toca para reintentar.`}</Text>
    </Pressable>
  );
}

export const ChatCardGone = ({ text }: { text: string }) => <Text className="px-1 text-[13px] italic text-on-surface-variant">{text}</Text>;

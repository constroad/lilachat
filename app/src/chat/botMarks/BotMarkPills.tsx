import { memo } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AlertTriangle, Check, Clock, ExternalLink, Trash2, type LucideIcon } from 'lucide-react-native';
import { botMarkPills, type BotMarkIcon, type BotMarkPill, type CardTone } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { TONE_CLASS, TONE_COLOR } from '../botBlocks/tones';

/**
 * Under a bubble (photo, file or text), in the chat, the flat rows and the thread: the status marks bots put on it
 * (José 25/12), «Registrado en Portal · S/ 120.00», «Sin registrar», «Borrado en Portal». One with a link opens it.
 * Theme tones only, the same as the cards' blocks.
 */
const ICON: Record<BotMarkIcon, LucideIcon> = { check: Check, clock: Clock, removed: Trash2, alert: AlertTriangle };
const ICON_SIZE = 13;
type Ink = (typeof TONE_COLOR)[CardTone];
const inkOf = (tone: CardTone): Ink => (tone === 'neutral' ? 'on-surface-variant' : TONE_COLOR[tone]);

function PillBody({ pill, ink }: { pill: BotMarkPill; ink: string }) {
  const Icon = ICON[pill.icon];
  return (
    <>
      <Icon size={ICON_SIZE} strokeWidth={2.6} color={ink} />
      <Text numberOfLines={1} className={`shrink text-[12px] font-bold ${TONE_CLASS[pill.tone].text}`}>{pill.label}</Text>
      {pill.url ? <ExternalLink size={12} color={ink} /> : null}
    </>
  );
}

function Pills({ seq, marks, mine }: { seq: number; marks: unknown; mine: boolean }) {
  const colors = useColores();
  const pills = botMarkPills(marks);
  if (!pills.length) return null;
  return (
    <Animated.View entering={FadeInDown.duration(220)} testID={`marcas-bot-${seq}`} className={`mt-1 max-w-full flex-row flex-wrap gap-1 ${mine ? 'self-end justify-end' : 'self-start'}`}>
      {pills.map((pill) => {
        const look = `max-w-full flex-row items-center gap-1.5 rounded-full border px-2.5 ${TONE_CLASS[pill.tone].soft}`;
        const ink = colors[inkOf(pill.tone)];
        const testID = `marca-bot-${seq}-${pill.id}`;
        return pill.url ? (
          <Pressable key={pill.id} testID={testID} accessibilityRole="link" accessibilityLabel={pill.a11y} hitSlop={6} onPress={() => void Linking.openURL(pill.url!)} className={`min-h-[30px] ${look}`}>
            <PillBody pill={pill} ink={ink} />
          </Pressable>
        ) : (
          <View key={pill.id} testID={testID} accessible accessibilityLabel={pill.a11y} className={`min-h-[26px] ${look}`}>
            <PillBody pill={pill} ink={ink} />
          </View>
        );
      })}
    </Animated.View>
  );
}

export const BotMarkPills = memo(Pills);

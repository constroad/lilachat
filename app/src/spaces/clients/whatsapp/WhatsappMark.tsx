import { createContext, useContext } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Check, Clock, MessageCircle } from 'lucide-react-native';
import type { WhatsappMark } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { markChips, type BotFilePick } from './clientWhatsappStore';

/**
 * Under a photo, video or album of a client's channel (José 23/12, prototype `.wachip`): «En el grupo · X» once it
 * went to the client's WhatsApp group, «Sin enviar al grupo» while «Ahora no» keeps it waiting. Only a space admin
 * gets marks (the server answers nobody else), so with no context there is no chip.
 */
export type WhatsappMarkContextValue = {
  marks: ReadonlyMap<number, WhatsappMark>;
  group: string;
  /** «Enviar al grupo de WhatsApp» of one bot photo or video, with a message to edit (José 25/12); only while the channel can send. */
  sendBotFile?: (pick: BotFilePick) => void;
};
export const WhatsappMarkContext = createContext<WhatsappMarkContextValue | null>(null);

type MarkItem = { seq: number };

/** Whether the row draws a chip: the time then takes its own line, not over the photo. */
/** What a bot album offers for its photos: absent for who cannot send to the group. */
export const useBotFileSend = (): ((pick: BotFilePick) => void) | undefined => useContext(WhatsappMarkContext)?.sendBotFile;

export function useHasWhatsappMark(items: readonly MarkItem[] | null): boolean {
  const context = useContext(WhatsappMarkContext);
  return Boolean(context && items?.some((one) => context.marks.has(one.seq)));
}

export function WhatsappMarkRow({ items, mine }: { items: readonly MarkItem[] | null; mine: boolean }) {
  const context = useContext(WhatsappMarkContext);
  const colors = useColores();
  if (!context || !items?.length) return null;
  const chips = markChips(items.map((one) => one.seq), context.marks, context.group);
  if (!chips.length) return null;
  const ink = mine ? colors['on-burbuja-propia'] : colors['on-surface'];
  return (
    <Animated.View entering={FadeInDown.duration(220)} testID={`whatsapp-marca-${items[0]!.seq}`} className="gap-1 px-1 pt-1.5">
      {chips.map((chip) => (
        <View key={chip.kind} accessibilityLabel={chip.text} className={`min-h-[32px] flex-row items-center gap-2 rounded-xl px-2.5 py-1.5 ${mine ? 'bg-white/10' : 'bg-black/5'} ${chip.kind === 'later' ? 'opacity-75' : ''}`}>
          <MessageCircle size={15} color={ink} />
          <Text numberOfLines={1} className={`min-w-0 flex-1 text-[12.5px] font-bold ${mine ? 'text-on-burbuja-propia' : 'text-on-surface'}`}>{chip.text}</Text>
          {chip.kind === 'sent' ? (
            <View className="h-[18px] w-[18px] items-center justify-center rounded-full bg-en-linea">
              <Check size={11} strokeWidth={3.2} color={colors.surface} />
            </View>
          ) : <Clock size={15} color={ink} />}
        </View>
      ))}
    </Animated.View>
  );
}

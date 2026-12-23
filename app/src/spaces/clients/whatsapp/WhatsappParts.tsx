import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Check, ChevronDown, FileText, MessageCircle, Play } from 'lucide-react-native';
import { whatsappFileTag, type WhatsappChoice } from '@lilachat/shared';
import { Sheet } from '../../../ui/Sheet';
import { SheetTitle } from '../../../ui/SheetMenu';
import { useColores } from '../../../ui/tema';
import { miniaturaDe } from '../../../chat/filasDelChat';
import { useVideoFrame } from '../../../chat/useVideoFrame';

/**
 * The pieces the send sheet and the «WhatsApp» tab share (José 23/12, prototype `.wa`, `.gchip`, `.sheet`,
 * `.th`): the green round icon, the group chip that opens «¿A qué grupo?» with 2+ groups, and a photo's thumbnail
 * drawn from the chat's own message, as its bubble draws it.
 */
export const COLUMN = { width: '100%', maxWidth: 720, alignSelf: 'center' } as const;

/** The WhatsApp-green round icon (prototype `.wa`). */
export function WaIcon(props: { size?: number }) {
  const colors = useColores();
  const side = props.size ?? 38;
  return (
    <View className="items-center justify-center rounded-full bg-en-linea/15" style={{ width: side, height: side }}>
      <MessageCircle size={Math.round(side * 0.52)} color={colors['en-linea']} />
    </View>
  );
}

type ThumbMessage = { seq: number; kind: string; clientKey?: string; media?: { thumbUrl?: string; url?: string; mime?: string; fileName?: string } | null };

/** A photo, video or document of the chat, square, covered; a document says its type, over its icon when it has no page. */
export function MediaThumb(props: { message: ThumbMessage | undefined; side: number; radius: number }) {
  const media = props.message?.media ?? undefined;
  const colors = useColores();
  const tag = props.message?.kind === 'file' ? whatsappFileTag(media) : null;
  // A document only has a picture when the server drew its first page.
  const own = tag ? media?.thumbUrl : media ? miniaturaDe(media) : undefined;
  const picture = useVideoFrame(own, media?.mime);
  const frame = { width: props.side, height: props.side, borderRadius: props.radius };
  return (
    <View style={frame} className="overflow-hidden bg-on-surface/10">
      {picture ? <Image source={{ uri: picture }} recyclingKey={props.message?.clientKey} contentFit="cover" style={{ width: props.side, height: props.side }} /> : null}
      {tag && picture ? <Text numberOfLines={1} className="absolute bottom-1 left-1 rounded-md bg-black/60 px-1 text-[9.5px] font-extrabold text-white">{tag}</Text> : null}
      {tag && !picture ? (
        <View className="flex-1 items-center justify-center gap-0.5 bg-primary/10">
          <FileText size={Math.round(props.side * 0.36)} color={colors.primary} />
          <Text numberOfLines={1} className="px-0.5 text-[9.5px] font-extrabold text-primary">{tag}</Text>
        </View>
      ) : null}
      {props.message?.kind === 'video' ? (
        <View className="absolute bottom-1 left-1 h-[18px] w-[18px] items-center justify-center rounded-full bg-black/60">
          <Play size={10} color="white" fill="white" />
        </View>
      ) : null}
    </View>
  );
}

/** The group a send goes to: with one group a label, with more a chip that opens the chooser. */
export function GroupChip(props: { choices: readonly WhatsappChoice[]; choice: WhatsappChoice; onChange: (key: string) => void; testID: string; compact?: boolean }) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const many = props.choices.length > 1;
  const height = props.compact ? 'h-7' : 'h-9';
  return (
    <>
      <Pressable testID={props.testID} disabled={!many} onPress={() => setOpen(true)} accessibilityRole={many ? 'button' : 'text'} accessibilityLabel={many ? `Grupo: ${props.choice.group.name}. Tocar para cambiar` : `Grupo: ${props.choice.group.name}`} hitSlop={props.compact ? { top: 8, bottom: 8 } : undefined} className={`${height} min-w-0 flex-row items-center gap-1.5 rounded-full bg-surface-variant pl-3 ${many ? 'pr-2' : 'pr-3'}`}>
        <MessageCircle size={15} color={colors['en-linea']} />
        <Text numberOfLines={1} className={`min-w-0 shrink font-bold text-on-surface ${props.compact ? 'text-[12.5px]' : 'flex-1 text-[13px]'}`}>{props.choice.group.name}</Text>
        {many ? <ChevronDown size={16} color={colors['on-surface-variant']} /> : null}
      </Pressable>
      {many ? <GroupSheet visible={open} choices={props.choices} value={props.choice.key} onClose={() => setOpen(false)} onChange={(key) => { setOpen(false); props.onChange(key); }} testID={props.testID} /> : null}
    </>
  );
}

/** «¿A qué grupo?» (prototype `.sheet .opt`): each group with its icon, its label and a round mark on the chosen one. */
function GroupSheet(props: { visible: boolean; choices: readonly WhatsappChoice[]; value: string; onClose: () => void; onChange: (key: string) => void; testID: string }) {
  const colors = useColores();
  return (
    <Sheet visible={props.visible} onClose={props.onClose} testID={`${props.testID}-hoja`} tone="background" className="px-3">
      <SheetTitle onClose={props.onClose}>¿A qué grupo?</SheetTitle>
      <View className="gap-1.5">
        {props.choices.map((one) => {
          const on = one.key === props.value;
          return (
            <Pressable key={one.key} testID={`${props.testID}-${one.key}`} onPress={() => props.onChange(one.key)} accessibilityRole="radio" accessibilityState={{ selected: on }} android_ripple={{ color: colors.outline }} className="min-h-[60px] flex-row items-center gap-3 rounded-[18px] bg-surface px-3 py-2.5">
              <WaIcon size={38} />
              <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="text-[14.5px] font-bold text-on-surface">{one.group.name}</Text>
                <Text numberOfLines={1} className="text-[12.5px] text-on-surface-variant">{one.label}</Text>
              </View>
              <View className={`h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${on ? 'border-en-linea bg-en-linea' : 'border-on-surface-variant'}`}>
                {on ? <Check size={12} strokeWidth={3.4} color={colors.surface} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

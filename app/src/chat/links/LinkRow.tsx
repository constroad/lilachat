import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { EllipsisVertical } from 'lucide-react-native';
import { linkRowMetaOf, linkTitleOf, type LinkNoteItem } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { LinkCover } from './LinkCardParts';

const COVER = 62;
const COVER_RADIUS = 16;
const PLAY = { size: 22 };
const LONG_PRESS_MS = 350;
const MORE_ICON = 20;

export type LinkRowProps = { item: LinkNoteItem; onOpen: (item: LinkNoteItem) => void; onMore: (item: LinkNoteItem) => void };

/**
 * One saved link (prototype `.lr`): its cover, what the post says first and, under it, its network and author. A
 * tap opens it (a reel plays inside the app); the ⋮ or a long press opens «Mover a». `memo` on the item: a
 * new card for one link redraws only that one.
 */
export const LinkRow = memo(function LinkRow({ item, onOpen, onMore }: LinkRowProps) {
  const colors = useColores();
  const { link } = item;
  return (
    <View className="flex-row items-center gap-3.5 py-[11px] pl-3 pr-1.5">
      <Pressable
        testID={`enlace-${item.seq}`}
        accessibilityRole="link"
        onPress={() => onOpen(item)}
        onLongPress={() => {
          void Haptics.selectionAsync();
          onMore(item);
        }}
        delayLongPress={LONG_PRESS_MS}
        className="min-w-0 flex-1 flex-row items-center gap-3.5 active:opacity-70"
      >
        <LinkCover link={link} width={COVER} height={COVER} radius={COVER_RADIUS} play={PLAY} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={2} className="text-[15px] font-bold leading-[19.5px] text-on-surface">{linkTitleOf(link)}</Text>
          <Text numberOfLines={1} className="mt-[3px] text-[13px] text-on-surface-variant">{linkRowMetaOf(link)}</Text>
        </View>
      </Pressable>
      <Pressable testID={`mas-enlace-${item.seq}`} accessibilityRole="button" accessibilityLabel="Más opciones del enlace" onPress={() => onMore(item)} android_ripple={{ color: colors.outline, borderless: true, radius: 20 }} className="h-12 w-10 items-center justify-center">
        <EllipsisVertical size={MORE_ICON} color={colors['on-surface-variant']} />
      </Pressable>
    </View>
  );
});

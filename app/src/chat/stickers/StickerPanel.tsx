import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Plus } from 'lucide-react-native';
import { stickerSections, type LibrarySticker, type StickerSection } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import type { StickersState } from './useStickers';
import { itemEntering } from './panelEntering';
import { useAvailableWidth } from '../../ui/availableWidth';

type Filter = 'all' | 'recent' | 'favorites' | 'mine';
const COLUMNS = 4;
/** One UI (José 15/12, prototype `.stk`): four square cells, 10 apart, radius 18 on the surface. */
const GAP = 10;
const SIDE_PADDING = 12;
/** «Mis stickers» shows two rows; «Ver todos» opens the rest (design). */
const COLLAPSED_MINE = 7;
const FILTERS: { key: Exclude<Filter, 'all'>; label: string }[] = [
  { key: 'recent', label: 'Recientes' },
  { key: 'favorites', label: 'Favoritos' },
  { key: 'mine', label: 'Mis stickers' },
];

/**
 * The Stickers tab of the panel (José, 20/10; design `s1-app-panel-stickers`),
 * like WhatsApp: Recientes, Favoritos, Mis stickers, the default pack, and
 * «Crear» first. A tap sends; a long press opens its options, its sound first (José 27/11, design sa-01).
 */
export function StickerPanel(props: { stickers: StickersState; onSend: (sticker: LibrarySticker) => void; /** «Crear» (José 26/11): a photo, a video or a GIF of the gallery. */ onCreate: () => void; /** A long press: the options sheet of that sticker. */ onOptions: (sticker: LibrarySticker) => void }) {
  const colors = useColores();
  const reducedMotion = useReducedMotion();
  const width = useAvailableWidth();
  const [filter, setFilter] = useState<Filter>('all');
  const [allMine, setAllMine] = useState(false);
  const { library, recents, packs } = props.stickers;
  const side = (width - SIDE_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS;
  const sections = stickerSections({ library: library ?? [], recents, packs });
  const visible = filter === 'all' ? sections : sections.filter((section) => section.key === filter);
  const shown = (section: StickerSection) => (section.key === 'mine' && !allMine && filter === 'all' ? section.stickers.slice(0, COLLAPSED_MINE) : section.stickers);

  return (
    <View testID="panel-stickers" className="flex-1">
      {/* The filters are One UI chips (prototype `.fc`): the chosen one filled with the ink. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: SIDE_PADDING, paddingBottom: 10 }} style={{ flexGrow: 0 }}>
        {FILTERS.map(({ key, label }) => {
          const active = filter === key;
          return (
            <Pressable key={key} testID={`filtro-stickers-${key}`} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setFilter(active ? 'all' : key)} className={`h-[34px] flex-row items-center rounded-full border px-[13px] ${active ? 'border-on-surface bg-on-surface' : 'border-outline/25'}`}>
              <Text className={`text-[13px] font-bold ${active ? 'text-background' : 'text-on-surface'}`}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {library === null ? (
        <View className="flex-1 items-center justify-center"><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: SIDE_PADDING, paddingBottom: 12 }}>
          {visible.map((section, index) => (
            <View key={section.key} testID={`seccion-stickers-${section.key}`}>
              <View className="flex-row items-center justify-between px-1 pb-2 pt-1">
                <Text className="text-[12px] font-extrabold uppercase tracking-wider text-on-surface-variant">{section.title}</Text>
                {section.key === 'mine' && filter === 'all' && section.stickers.length > COLLAPSED_MINE ? (
                  <Pressable testID="btn-ver-todos-stickers" onPress={() => setAllMine((before) => !before)} hitSlop={8}>
                    <Text className="text-[13px] font-bold text-primary">{allMine ? 'Ver menos' : 'Ver todos'}</Text>
                  </Pressable>
                ) : null}
              </View>
              <View className="mb-2 flex-row flex-wrap" style={{ gap: GAP }}>
                {index === 0 ? <CreateTile side={side} onCreate={props.onCreate} entering={itemEntering(0, reducedMotion)} /> : null}
                {shown(section).map((sticker, position) => (
                  // Only the first section's cells rise when the tab opens (35 ms apart, the first ten).
                  <Animated.View key={`${section.key}-${sticker.id}`} entering={index === 0 ? itemEntering(position + 1, reducedMotion) : undefined}>
                    <Pressable testID={`sticker-${section.key}-${sticker.id}`} accessibilityLabel="Mandar el sticker" onPress={() => props.onSend(sticker)} onLongPress={() => props.onOptions(sticker)} className="items-center justify-center rounded-[18px] bg-surface active:opacity-80" style={{ width: side, height: side }}>
                      <Image source={{ uri: sticker.url }} style={{ width: side - 14, height: side - 14 }} contentFit="contain" recyclingKey={sticker.id} />
                    </Pressable>
                  </Animated.View>
                ))}
              </View>
              {section.key === 'mine' && section.stickers.length === 0 ? (
                <Text className="px-1 pb-2 text-[13px] text-on-surface-variant">Crea tu primer sticker desde una foto, un video o un GIF.</Text>
              ) : null}
            </View>
          ))}
        </ScrollView>
      )}
      {props.stickers.error ? <Text className="px-4 pb-2 text-[12px] text-error">{props.stickers.error}</Text> : null}
    </View>
  );
}

/**
 * The first tile of the panel (José 26/11, design sc-01a): one «Crear» for a
 * photo, a video or a GIF; the three tiles that did the same thing are gone.
 */
function CreateTile(props: { side: number; onCreate: () => void; entering: ReturnType<typeof itemEntering> }) {
  const colors = useColores();
  return (
    <Animated.View entering={props.entering}>
      {/* Prototype `.stk .crear`: a dashed cell, «+ Crear» in the accent and «Foto, video o GIF» muted. */}
      <Pressable testID="btn-crear-sticker" accessibilityLabel="Crear sticker: foto, video o GIF" onPress={props.onCreate} className="items-center justify-center rounded-[18px] border-2 border-dashed border-outline/30 px-1 active:opacity-80" style={{ width: props.side, height: props.side }}>
        <Plus size={26} color={colors.primary} />
        <Text className="text-[12px] font-bold text-primary">Crear</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit className="text-center text-[9px] font-semibold text-on-surface-variant">Foto, video o GIF</Text>
      </Pressable>
    </Animated.View>
  );
}

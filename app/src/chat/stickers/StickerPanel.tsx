import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Plus } from 'lucide-react-native';
import { stickerSections, type LibrarySticker } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import type { StickersState } from './useStickers';
import { itemEntering } from './panelEntering';
import { ITEM_RISE, MAX_STAGGERED } from './panelMotion';
import { stickerPanelRows, type StickerRow } from './stickerPanelRows';
import { useAvailableWidth } from '../../ui/availableWidth';

type Filter = 'all' | 'recent' | 'favorites' | 'mine';
const COLUMNS = 4;
/** One UI (José 15/12, prototype `.stk`): four square cells, 10 apart, radius 18 on the surface. */
const GAP = 10;
const SIDE_PADDING = 12;
/** Under each section's last row. */
const SECTION_GAP = 8;
/** «Mis stickers» shows two rows; «Ver todos» opens the rest (design). */
const COLLAPSED_MINE = 7;
/**
 * What fits in the panel when it opens goes first and alone: with the rows below decoding too, the first stickers took
 * twice as long to show. Then a panel of rows above and below; the rest is not decoding.
 */
const INITIAL_ROWS = 3;
const WINDOW_PANELS = 3;
/** The last of the first ten cells has risen by then. */
const ENTRIES_MS = ITEM_RISE.durationMs + ITEM_RISE.stepMs * MAX_STAGGERED;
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
  const width = useAvailableWidth();
  const [filter, setFilter] = useState<Filter>('all');
  const [allMine, setAllMine] = useState(false);
  const { library, recents, packs } = props.stickers;
  const side = Math.floor((width - SIDE_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const sections = stickerSections({ library: library ?? [], recents, packs });
  const visible = filter === 'all' ? sections : sections.filter((section) => section.key === filter);
  const rows = stickerPanelRows(visible, { columns: COLUMNS, collapsedMine: COLLAPSED_MINE, allMine, filtered: filter !== 'all' });
  const fold = useCallback(() => setAllMine((before) => !before), []);
  // The cells rise when the tab opens, not when a row comes back by scrolling.
  const [settled, setSettled] = useState(false);
  const loaded = library !== null;
  useEffect(() => {
    if (!loaded) return;
    const done = setTimeout(() => setSettled(true), ENTRIES_MS);
    return () => clearTimeout(done);
  }, [loaded]);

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
        <FlatList
          data={rows}
          keyExtractor={(row) => row.key}
          renderItem={({ item }) => <StickerListRow row={item} side={side} allMine={allMine} settled={settled} onFold={fold} onSend={props.onSend} onCreate={props.onCreate} onOptions={props.onOptions} />}
          initialNumToRender={INITIAL_ROWS}
          maxToRenderPerBatch={2}
          windowSize={settled ? WINDOW_PANELS : 1}
          showsVerticalScrollIndicator={settled}
          removeClippedSubviews
          style={{ flexShrink: 1 }}
          contentContainerStyle={{ paddingHorizontal: SIDE_PADDING, paddingBottom: 12 }}
        />
      )}
      {props.stickers.error ? <Text className="px-4 pb-2 text-[12px] text-error">{props.stickers.error}</Text> : null}
    </View>
  );
}

/** A section's title, four cells, or the hint of an empty «Mis stickers». */
function StickerListRow(props: {
  row: StickerRow;
  side: number;
  allMine: boolean;
  settled: boolean;
  onFold: () => void;
  onSend: (sticker: LibrarySticker) => void;
  onCreate: () => void;
  onOptions: (sticker: LibrarySticker) => void;
}) {
  const { row, side } = props;
  const reducedMotion = useReducedMotion();
  // Decided when the row mounts and kept: a later render never replays it.
  const [rises] = useState(!props.settled);
  if (row.kind === 'header') {
    return (
      <View testID={`seccion-stickers-${row.section}`} className="flex-row items-center justify-between px-1 pb-2 pt-1">
        <Text className="text-[12px] font-extrabold uppercase tracking-wider text-on-surface-variant">{row.title}</Text>
        {row.foldable ? (
          <Pressable testID="btn-ver-todos-stickers" onPress={props.onFold} hitSlop={8}>
            <Text className="text-[13px] font-bold text-primary">{props.allMine ? 'Ver menos' : 'Ver todos'}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  if (row.kind === 'hint') return <Text className="px-1 pb-2 text-[13px] text-on-surface-variant">Crea tu primer sticker desde una foto, un video o un GIF.</Text>;
  return (
    <View className="flex-row" style={{ gap: GAP, marginBottom: row.last ? SECTION_GAP : GAP }}>
      {row.cells.map(({ sticker, entry }) => {
        // Only the first section's cells rise when the tab opens (35 ms apart, the first ten).
        const entering = rises && entry !== null ? itemEntering(entry, reducedMotion) : undefined;
        if (!sticker) return <CreateTile key="create" side={side} onCreate={props.onCreate} entering={entering} />;
        return (
          <Animated.View key={sticker.id} entering={entering}>
            <Pressable testID={`sticker-${row.section}-${sticker.id}`} accessibilityLabel="Mandar el sticker" onPress={() => props.onSend(sticker)} onLongPress={() => props.onOptions(sticker)} className="items-center justify-center rounded-[18px] bg-surface active:opacity-80" style={{ width: side, height: side }}>
              <Image source={{ uri: sticker.url }} style={{ width: side - 14, height: side - 14 }} contentFit="contain" recyclingKey={sticker.id} />
            </Pressable>
          </Animated.View>
        );
      })}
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

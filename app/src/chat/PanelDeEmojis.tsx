import AsyncStorage from '@react-native-async-storage/async-storage';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Clock3, Flag, Hand, Lightbulb, PawPrint, Pizza, Plane, Search, Shapes, Smile, Trophy } from 'lucide-react-native';
import { emojisByCategory } from 'rn-emoji-keyboard';
import { closeRecents, loadEmojiNames, openRecents, pickRecent, searchEmojis, type EmojiName, type RecentsSession } from '@lilachat/shared';
import { useColores } from '../ui/tema';
import { emojiLayout, recentEmojis, sectionAtOffset, type EmojiRow, type EmojiSection } from './emojiPanel/emojiLayout';
import { isEmojiPanelOpen, subscribeEmojiPanel } from './emojiPanel';
import { useAvailableWidth } from '../ui/availableWidth';

const RECENTS_KEY = 'lilachat.emojis.recientes';
const RECENTS_LIMIT = 32;
const SEARCH_LIMIT = 64;
/** Eight per row and a big glyph, like WhatsApp. */
const COLUMNS = 8;
const HEADER_HEIGHT = 32;
const GLYPH_SIZE = 26;
/** The grid's side margin (prototype: the sheet's 12 px). */
const SIDE_PADDING = 12;

const CATEGORIES: { key: string; title: string; Icon: typeof Smile }[] = [
  { key: 'recently_used', title: 'Recientes', Icon: Clock3 },
  { key: 'smileys_emotion', title: 'Caras y emociones', Icon: Smile },
  { key: 'people_body', title: 'Personas', Icon: Hand },
  { key: 'animals_nature', title: 'Animales y naturaleza', Icon: PawPrint },
  { key: 'food_drink', title: 'Comida y bebida', Icon: Pizza },
  { key: 'travel_places', title: 'Viajes y lugares', Icon: Plane },
  { key: 'activities', title: 'Actividades', Icon: Trophy },
  { key: 'objects', title: 'Objetos', Icon: Lightbulb },
  { key: 'symbols', title: 'Símbolos', Icon: Shapes },
  { key: 'flags', title: 'Banderas', Icon: Flag },
];

/** The catalog, read once: only the glyphs travel to the list. */
const CATALOG = new Map(emojisByCategory.map((category) => [category.title as string, category.data.map((one) => one.emoji)]));

/**
 * Recents survive closing the app, like WhatsApp. Not secret: AsyncStorage is enough.
 * While the panel is open the row does not move (José 30/11: tapping the same
 * emoji again hit another one, the row reordered under the finger); the picks
 * are applied when the chat's panel closes or this panel unmounts.
 */
function useRecents() {
  const [recents, setRecents] = useState<string[]>([]);
  const session = useRef<RecentsSession>(openRecents([]));
  useEffect(() => {
    AsyncStorage.getItem(RECENTS_KEY)
      .then((stored) => {
        const loaded = recentEmojis(stored ? JSON.parse(stored) : [], RECENTS_LIMIT);
        session.current = { shown: loaded, picked: session.current.picked };
        setRecents(loaded);
      })
      .catch(() => setRecents([]));
  }, []);
  const flush = useCallback((mounted: boolean) => {
    if (!session.current.picked.length) return;
    const next = closeRecents(session.current, RECENTS_LIMIT);
    session.current = openRecents(next);
    AsyncStorage.setItem(RECENTS_KEY, JSON.stringify(next)).catch(() => undefined);
    if (mounted) setRecents(next);
  }, []);
  useEffect(() => {
    // The chat's panel stays mounted: its closing is the moment to reorder. The reactions sheet unmounts instead.
    const unsubscribe = subscribeEmojiPanel(() => {
      if (!isEmojiPanelOpen()) flush(true);
    });
    return () => {
      unsubscribe();
      flush(false);
    };
  }, [flush]);
  const remember = useCallback((emoji: string) => {
    session.current = pickRecent(session.current, emoji);
  }, []);
  return { recents, remember };
}

/** Spanish and English names, loaded the first time someone searches. */
function useEmojiSearch(query: string): string[] | null {
  const [table, setTable] = useState<EmojiName[] | null>(null);
  useEffect(() => {
    if (query.trim() && !table) void loadEmojiNames().then(setTable);
  }, [query, table]);
  return useMemo(() => (query.trim() && table ? searchEmojis(table, query.trim(), SEARCH_LIMIT) : null), [query, table]);
}

/**
 * The emoji panel (José, 18/10), in place of the keyboard. Since 02/11 every
 * category is in ONE scroll, like WhatsApp: the bar on top jumps to a category
 * and follows the scroll. Recents first, and a search in Spanish or English.
 */
export function PanelDeEmojis({ onElegir }: { onElegir: (emoji: string) => void }) {
  const colors = useColores();
  const width = useAvailableWidth();
  const cell = Math.floor((width - SIDE_PADDING * 2) / COLUMNS);
  const { recents, remember } = useRecents();
  const [query, setQuery] = useState('');
  const found = useEmojiSearch(query);
  const list = useRef<FlatList<EmojiRow>>(null);
  const [active, setActive] = useState<string | null>(null);

  const layout = useMemo(() => {
    const sections: EmojiSection[] = found
      ? [{ key: 'search', title: found.length ? 'Resultados' : 'Sin resultados', emojis: found.length ? found : [' '] }]
      : CATEGORIES.map(({ key, title }) => ({ key, title, emojis: key === 'recently_used' ? recents : (CATALOG.get(key) ?? []) }));
    return emojiLayout(sections, { columns: COLUMNS, rowHeight: cell, headerHeight: HEADER_HEIGHT });
  }, [found, recents, cell]);
  const pick = useCallback((emoji: string) => {
    if (!emoji.trim()) return;
    remember(emoji);
    onElegir(emoji);
  }, [remember, onElegir]);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const key = sectionAtOffset(layout.sections, event.nativeEvent.contentOffset.y + 1);
    setActive((before) => (before === key ? before : key));
  };
  const jump = (key: string) => {
    const start = layout.sections.find((section) => section.key === key);
    if (start) list.current?.scrollToOffset({ offset: start.offset, animated: false });
    setActive(key);
  };
  const shown = active ?? layout.sections[0]?.key;

  return (
    <View testID="panel-emojis" style={{ flex: 1 }}>
      {/* One UI (José 15/12, prototype `.srch`): a round 44 search on the surface. */}
      <View className="mx-3 mb-1 h-11 flex-row items-center gap-2 rounded-full bg-surface px-3.5">
        <Search size={20} color={colors['on-surface-variant']} />
        <TextInput testID="buscar-emoji" value={query} onChangeText={setQuery} placeholder="Buscar emoji" placeholderTextColor={colors['on-surface-variant']} className="flex-1 py-0 text-[15px]" style={{ color: colors['on-surface'] }} />
      </View>
      <FlatList
        ref={list}
        data={layout.rows}
        keyExtractor={(row) => row.key}
        getItemLayout={(_data, index) => ({ length: layout.rows[index]!.height, offset: layout.rows[index]!.offset, index })}
        renderItem={({ item }) => <EmojiListRow row={item} cell={cell} onPick={pick} />}
        onScroll={onScroll}
        scrollEventThrottle={64}
        keyboardShouldPersistTaps="always"
        initialNumToRender={12}
        windowSize={7}
        removeClippedSubviews
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: SIDE_PADDING }}
      />
      {/* The categories go under the grid, the current one in the accent (prototype `.cats`). */}
      {found ? null : (
        <View className="flex-row justify-between px-3 pb-1 pt-1.5">
          {CATEGORIES.filter(({ key }) => layout.sections.some((section) => section.key === key)).map(({ key, title, Icon }) => (
            <Pressable key={key} testID={`categoria-emoji-${key}`} accessibilityLabel={title} accessibilityState={{ selected: shown === key }} onPress={() => jump(key)} className="h-9 w-9 items-center justify-center rounded-full">
              <Icon size={20} color={shown === key ? colors.primary : colors['on-surface-variant']} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** A row of the grid: a section label (prototype `.lbl2`: 12, extra bold, upper case, muted) or eight emojis in 12-radius cells. */
const EmojiListRow = memo(function EmojiListRow(props: { row: EmojiRow; cell: number; onPick: (emoji: string) => void }) {
  const { row, cell } = props;
  if (row.kind === 'header') {
    return (
      <Text className="px-1 pt-3 text-[12px] font-extrabold uppercase tracking-wider text-on-surface-variant" style={{ height: row.height }}>
        {row.title}
      </Text>
    );
  }
  return (
    <View className="flex-row" style={{ height: row.height }}>
      {row.emojis.map((emoji, index) => (
        <Pressable key={`${emoji}-${index}`} onPress={() => props.onPick(emoji)} android_ripple={{ borderless: false }} className="items-center justify-center overflow-hidden rounded-[12px] active:bg-surface" style={{ width: cell, height: cell }}>
          <Text style={{ fontSize: GLYPH_SIZE }}>{emoji}</Text>
        </Pressable>
      ))}
    </View>
  );
});

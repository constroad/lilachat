import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { BackHandler, FlatList, Keyboard, StyleSheet, Text, View } from 'react-native';
import { buildCategoryView, linkGroupsOf, linkPageChips, savedLinksLine, type CategoryFilter, type LinkCategory, type LinkNoteItem } from '@lilachat/shared';
import { MeasuredWidth, useAvailableWidth } from '../../ui/availableWidth';
import { COVER_ROW_LINE_CLASS } from '../../ui/oneUi';
import { useMargenes } from '../../ui/useMargenes';
import { ChatPushIn } from '../ChatOpeningMotion';
import { LinkRow } from './LinkRow';
import { LinkCategoryColumn, LinkChipRow, LinkGroupHeader, LinksEmpty, LinksError, LinksSkeleton, LinksTitle, LinksTopBar } from './LinksParts';
import { listRowsOf, pageSplitOf, type LinkListRow } from './linkView';
import type { ChatLinks } from './linksApi';
import type { ChatLinksState } from './useChatLinks';

/** Few rows drawn ahead: 60 links are light, 600 must stay so. */
const LIST_WINDOW = 7;
const FOOT_ROOM = 40;

type Props = {
  state: ChatLinksState;
  chat: Parameters<typeof savedLinksLine>[1];
  onOpen: (item: LinkNoteItem) => void;
  onMore: (item: LinkNoteItem) => void;
  /** Holding a chip and the ⋮: absent for a channel's member, who does not rename or merge. */
  onCategory?: (category: LinkCategory) => void;
  onMenu?: () => void;
  onClose: () => void;
};

/**
 * «Enlaces» (José 16/12, prototype out_o9/v8, option B): a page over the chat, which stays mounted under it, so
 * «Atrás» goes back to where it was. Big title, chips and the links in grouped lists; where there is room, the
 * categories go in a column and the links in a grid.
 */
export function LinksPage(props: Props) {
  const { state, onClose } = props;
  const [query, setQuery] = useState<string | null>(null);
  useEffect(() => {
    Keyboard.dismiss();
  }, []);
  const search = useCallback((next: string | null) => {
    // The field goes away: without this the focus falls to the chat's composer, under the page.
    if (next === null) Keyboard.dismiss();
    setQuery(next);
  }, []);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (query === null) onClose();
      else search(null);
      return true;
    });
    return () => back.remove();
  }, [query, onClose, search]);
  const { links } = state;
  return (
    <View testID="pagina-enlaces" style={[StyleSheet.absoluteFill, styles.over]} className="bg-background">
      <ChatPushIn>
        <LinksTopBar query={query} onQuery={search} onBack={onClose} onMenu={props.onMenu} searchable={Boolean(links?.items.length)} />
        {links?.items.length ? <MeasuredWidth><LinksBody {...props} links={links} query={query ?? ''} /></MeasuredWidth> : (
          <>
            <LinksTitle line="" />
            {links ? <LinksEmpty /> : state.status === 'error' ? <LinksError onRetry={state.reload} /> : <LinksSkeleton />}
          </>
        )}
      </ChatPushIn>
    </View>
  );
}

function LinksBody({ links, query, chat, onOpen, onMore, onCategory }: Props & { links: ChatLinks; query: string }) {
  const [picked, setPicked] = useState<CategoryFilter>('all');
  const split = pageSplitOf(useAvailableWidth());
  const view = useMemo(() => buildCategoryView(links.items, links.categories, { query, only: picked }), [links, query, picked]);
  const chips = useMemo(() => linkPageChips(view), [view]);
  // A merged category's chip is gone: back to «Todos».
  if (!chips.some((chip) => chip.id === picked)) setPicked('all');
  const rows = useMemo(() => listRowsOf(linkGroupsOf(view, { only: picked, query }), split.columns), [view, picked, query, split.columns]);
  const holdChip = (id: string) => {
    const category = links.categories.find((one) => one.id === id);
    if (category) onCategory?.(category);
  };
  const picker = { chips, only: picked, onPick: setPicked, onHold: onCategory ? holdChip : undefined };
  const title = <LinksTitle line={savedLinksLine(view.total, chat)} />;
  const list = <LinkList rows={rows} columns={split.columns} query={query} header={split.categories ? title : <>{title}<LinkChipRow {...picker} /></>} onShowAll={setPicked} onOpen={onOpen} onMore={onMore} />;
  if (!split.categories) return list;
  return (
    <View className="flex-1 flex-row">
      <LinkCategoryColumn {...picker} width={split.categories} />
      <View className="flex-1">{list}</View>
    </View>
  );
}

type ListProps = { rows: LinkListRow[]; columns: number; query: string; header: ReactElement; onShowAll: (id: string) => void; onOpen: (item: LinkNoteItem) => void; onMore: (item: LinkNoteItem) => void };

function LinkList({ rows, columns, query, header, onShowAll, onOpen, onMore }: ListProps) {
  const margins = useMargenes();
  const renderRow = useCallback(({ item: row }: { item: LinkListRow }) => {
    if (row.kind === 'header') return <View className="mx-3"><LinkGroupHeader row={row} onShowAll={onShowAll} /></View>;
    if (columns > 1) return <GridLine row={row} columns={columns} onOpen={onOpen} onMore={onMore} />;
    return (
      <View className={`mx-3 bg-surface ${row.first ? 'rounded-t-[26px]' : ''} ${row.last ? 'mb-2 rounded-b-[26px]' : ''}`}>
        {row.first ? null : <View className={COVER_ROW_LINE_CLASS} />}
        <LinkRow item={row.items[0]!} onOpen={onOpen} onMore={onMore} />
      </View>
    );
  }, [columns, onShowAll, onOpen, onMore]);
  return (
    <FlatList
      testID="lista-de-enlaces"
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={renderRow}
      windowSize={LIST_WINDOW}
      removeClippedSubviews
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      ListHeaderComponentStyle={styles.header}
      ListEmptyComponent={<Text testID="enlaces-sin-resultados" className="px-8 pt-10 text-center text-[14px] text-on-surface-variant">{query.trim() ? `Ningún enlace coincide con «${query.trim()}».` : 'No hay enlaces aquí.'}</Text>}
      contentContainerStyle={{ paddingBottom: FOOT_ROOM + margins.pie }}
    />
  );
}

/** A tablet's grid: each link in its own card. */
function GridLine({ row, columns, onOpen, onMore }: { row: Extract<LinkListRow, { kind: 'links' }>; columns: number; onOpen: (item: LinkNoteItem) => void; onMore: (item: LinkNoteItem) => void }) {
  return (
    <View className="mx-3 flex-row gap-2 pb-2">
      {row.items.map((one) => <View key={one.seq} className="flex-1 rounded-[26px] bg-surface"><LinkRow item={one} onOpen={onOpen} onMore={onMore} /></View>)}
      {Array.from({ length: columns - row.items.length }, (_, index) => <View key={index} className="flex-1" />)}
    </View>
  );
}

const styles = StyleSheet.create({ over: { zIndex: 5, elevation: 5 }, header: { marginBottom: 4 } });

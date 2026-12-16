import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ArrowLeft, EllipsisVertical, Link2, RotateCw, Search, X } from 'lucide-react-native';
import type { CategoryFilter, LinkChip } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { HEADER_ICONS_CLASS, HEADER_ICON_CLASS, HEADER_ICON_RIPPLE } from '../headerIcon';
import type { LinkListRow } from './linkView';

/**
 * The pieces of «Enlaces» (José 16/12, prototype out_o9/v8): its bar, the big title, the chips as the Chats
 * filters, the groups' headers and the loading, empty and error states.
 */
const ICON = 22;
const CHIP_LONG_PRESS_MS = 400;
const SKELETON_ROWS = [0, 1, 2];
/** Three chips of different names while it loads (dp). */
const SKELETON_CHIP_WIDTHS = [72, 124, 108];

type IconButtonProps = { testID: string; label: string; onPress: () => void; children: ReactNode };
function IconButton({ testID, label, onPress, children }: IconButtonProps) {
  const colors = useColores();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} android_ripple={HEADER_ICON_RIPPLE(colors.outline)} className={HEADER_ICON_CLASS}>
      {children}
    </Pressable>
  );
}

type TopBarProps = { /** `null`: not searching. */ query: string | null; onQuery: (query: string | null) => void; onBack: () => void; /** Absent: nothing to change here (a channel's member). */ onMenu?: () => void; /** Nothing to search yet. */ searchable: boolean };

/** Back, search and ⋮; the search takes the bar while it lasts, as the chat's own. */
export function LinksTopBar({ query, onQuery, onBack, onMenu, searchable }: TopBarProps) {
  const colors = useColores();
  const margins = useMargenes();
  const ink = colors['on-surface'];
  return (
    <View style={{ paddingTop: margins.cabecera }}>
      <View className="h-[62px] flex-row items-center px-2">
        <IconButton testID="btn-volver-enlaces" label={query === null ? 'Volver al chat' : 'Cerrar la búsqueda'} onPress={query === null ? onBack : () => onQuery(null)}>
          <ArrowLeft size={ICON} color={ink} />
        </IconButton>
        {query === null ? (
          <View className="flex-1" />
        ) : (
          <TextInput testID="buscar-enlaces" autoFocus value={query} onChangeText={onQuery} placeholder="Buscar por autor o texto" placeholderTextColor={colors['on-surface-variant']} returnKeyType="search" className="min-h-[46px] min-w-0 flex-1 px-1.5 text-[16px] text-on-surface" />
        )}
        <View className={HEADER_ICONS_CLASS}>
          {query ? <IconButton testID="limpiar-busqueda-enlaces" label="Limpiar la búsqueda" onPress={() => onQuery('')}><X size={ICON} color={ink} /></IconButton> : null}
          {query === null && searchable ? <IconButton testID="btn-buscar-enlaces" label="Buscar" onPress={() => onQuery('')}><Search size={ICON} color={ink} /></IconButton> : null}
          {query === null && onMenu ? <IconButton testID="btn-menu-enlaces" label="Más opciones" onPress={onMenu}><EllipsisVertical size={ICON} color={ink} /></IconButton> : null}
        </View>
      </View>
    </View>
  );
}

export function LinksTitle({ line }: { line: string }) {
  return (
    <View className="px-5 pb-4 pt-2">
      <Text accessibilityRole="header" className="text-[30px] font-extrabold leading-[34px] tracking-tight text-on-surface">Enlaces</Text>
      <Text testID="enlaces-guardados" numberOfLines={1} className="mt-[5px] text-[14px] text-on-surface-variant">{line || ' '}</Text>
    </View>
  );
}

const isCategory = (id: string) => !['all', 'none', 'review'].includes(id);

type ChipsProps = { chips: readonly LinkChip[]; only: CategoryFilter; onPick: (id: CategoryFilter) => void; /** Holding a category renames or merges it; absent for who cannot. */ onHold?: (id: string) => void };

/** ONE row of chips that scrolls sideways, drawn as the Chats filters. */
export function LinkChipRow({ chips, only, onPick, onHold }: ChipsProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 6, alignItems: 'center' }}>
      {chips.map((chip) => {
        const active = only === chip.id;
        return (
          <Pressable
            key={chip.id}
            testID={`chip-enlaces-${chip.id}`}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onPick(chip.id)}
            onLongPress={onHold && isCategory(chip.id) ? () => onHold(chip.id) : undefined}
            delayLongPress={CHIP_LONG_PRESS_MS}
            hitSlop={{ top: 5, bottom: 5 }}
            className={`min-h-[38px] flex-row items-center gap-1.5 rounded-full border px-[13px] ${active ? 'border-on-surface bg-on-surface' : 'border-outline/25'}`}
          >
            <Text className={`text-[13px] font-bold ${active ? 'text-background' : 'text-on-surface'}`}>{chip.name}</Text>
            <Text className={`text-[12px] font-extrabold ${active ? 'text-background' : 'text-primary'}`}>{chip.count}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** The categories as a column, where the page is wide (a tablet, a turned phone). */
export function LinkCategoryColumn({ chips, only, onPick, onHold, width }: ChipsProps & { width: number }) {
  return (
    <ScrollView testID="columna-de-categorias" style={{ width, flexGrow: 0 }} contentContainerStyle={{ paddingLeft: 12, paddingBottom: 24, gap: 2 }}>
      {chips.map((chip) => {
        const active = only === chip.id;
        return (
          <Pressable
            key={chip.id}
            testID={`columna-enlaces-${chip.id}`}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onPick(chip.id)}
            onLongPress={onHold && isCategory(chip.id) ? () => onHold(chip.id) : undefined}
            delayLongPress={CHIP_LONG_PRESS_MS}
            className={`min-h-[48px] flex-row items-center gap-2 rounded-full px-4 ${active ? 'bg-on-surface' : ''}`}
          >
            <Text numberOfLines={1} className={`min-w-0 flex-1 text-[14px] font-bold ${active ? 'text-background' : 'text-on-surface'}`}>{chip.name}</Text>
            <Text className={`text-[12px] font-extrabold ${active ? 'text-background' : 'text-primary'}`}>{chip.count}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** «Videos con IA 4» and, in «Todos», «Ver todos» when it has more than what shows (prototype `.gh`). */
export function LinkGroupHeader({ row, onShowAll }: { row: Extract<LinkListRow, { kind: 'header' }>; onShowAll: (id: string) => void }) {
  return (
    <View className="min-h-[44px] flex-row items-center justify-between pl-3 pr-1 pt-1">
      <Text numberOfLines={1} className="min-w-0 flex-1 text-[15px] font-extrabold text-on-surface">
        {row.name}
        <Text className="font-semibold text-on-surface-variant">{`  ${row.count}`}</Text>
      </Text>
      {row.more ? (
        <Pressable testID={`ver-todas-${row.id}`} accessibilityRole="button" onPress={() => onShowAll(row.id)} className="min-h-[44px] justify-center px-2">
          <Text className="text-[14px] font-bold text-primary">Ver todos</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The geometry of what comes: the chips, a header and a card of three rows. */
export function LinksSkeleton() {
  return (
    <View testID="enlaces-cargando" className="px-3 pt-3">
      <View className="flex-row gap-2">
        {SKELETON_CHIP_WIDTHS.map((width) => <View key={width} style={{ width }} className="h-[38px] rounded-full bg-on-surface/[0.06]" />)}
      </View>
      <View className="mb-3 ml-3 mt-6 h-3.5 w-32 rounded bg-on-surface/[0.06]" />
      <View className="rounded-[26px] bg-surface">
        {SKELETON_ROWS.map((row) => (
          <View key={row} className="flex-row items-center gap-3.5 px-3 py-[11px]">
            <View className="h-[62px] w-[62px] rounded-2xl bg-on-surface/[0.06]" />
            <View className="flex-1 gap-2">
              <View className="h-3.5 w-11/12 rounded bg-on-surface/[0.06]" />
              <View className="h-3 w-1/2 rounded bg-on-surface/[0.06]" />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function LinksEmpty() {
  const colors = useColores();
  return (
    <View testID="enlaces-vacio" className="flex-1 items-center justify-center gap-2 px-8 pb-24">
      <View className="mb-2 h-16 w-16 items-center justify-center rounded-full bg-surface">
        <Link2 size={26} color={colors['on-surface-variant']} />
      </View>
      <Text className="text-center text-[17px] font-bold text-on-surface">Todavía no hay enlaces guardados</Text>
      <Text className="text-center text-[14px] text-on-surface-variant">Comparte un reel o pega un enlace en el chat.</Text>
    </View>
  );
}

export function LinksError({ onRetry }: { onRetry: () => void }) {
  const colors = useColores();
  return (
    <View testID="enlaces-error" className="flex-1 items-center justify-center gap-3 px-8 pb-24">
      <Text className="text-center text-[15px] text-on-surface">No se pudieron cargar tus enlaces.</Text>
      <Pressable testID="reintentar-enlaces" accessibilityRole="button" onPress={onRetry} className="min-h-[48px] flex-row items-center gap-2 rounded-full bg-on-surface px-5">
        <RotateCw size={16} color={colors.background} />
        <Text className="text-[15px] font-bold text-background">Reintentar</Text>
      </Pressable>
    </View>
  );
}

import { useMemo, useState } from 'react';
import { FlatList, Keyboard, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Check, ChevronDown, Search, X } from 'lucide-react-native';
import { SEARCHABLE_FROM, filterChoiceOptions, inListOrder, matchSpan, optionDatesLine, showsDates, showsInitials, type ChoiceOption, type FormField } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { useColores } from '../../ui/tema';
import { inicialesDe } from '../../ui/avatarMotor';
import { COMPACT_MIN_SCALE } from '../../ui/SelectorDeCuando';
import { choiceRowHeight } from './choiceRow';

type Choice = Extract<FormField, { kind: 'choice' }>;
/** The sheet leaves this much of the screen to its backdrop. */
const SHEET_MAX_SHARE = '85%';

/**
 * A long list (the company's people to mark attendance, agentes 24/10;
 * design e-35): a field with the one picked, and a sheet with a search that
 * ignores accents and capitals. The web's `SearchableChoice` is its twin.
 * In half a row (`compact`) it keeps one line: «Elige…» with no search icon,
 * and the name shrinks a little before it is cut (José, 28/10: it broke in two).
 */
export function SearchableChoice(props: { field: Choice; value: unknown; onChange: (value: unknown) => void; compact?: boolean }) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const picked = props.field.options.find((option) => option.value === props.value);
  return (
    <>
      <Pressable testID={`campo-${props.field.name}`} accessibilityRole="button" accessibilityLabel={picked ? `${props.field.label}: ${picked.label}${showsDates(props.field.options) ? `, ${optionDatesLine(picked)}` : ''}` : props.field.label} onPress={() => setOpen(true)} className={`min-h-[52px] flex-row items-center gap-3 rounded-xl border px-3 ${picked && showsDates(props.field.options) ? 'py-2' : ''} ${picked ? 'border-primary bg-primary/[0.06]' : 'border-outline/25 bg-background'}`}>
        {picked ? (showsInitials(props.field) ? <Initials label={picked.label} /> : null) : props.compact ? null : <Search size={18} color={colors['on-surface-variant']} />}
        <View className="min-w-0 flex-1">
          <Text numberOfLines={props.compact || picked?.sub ? 1 : 2} adjustsFontSizeToFit={props.compact} minimumFontScale={COMPACT_MIN_SCALE} className={`text-[16px] ${picked ? 'font-semibold text-on-surface' : 'text-on-surface-variant'}`}>{picked ? picked.label : props.compact ? 'Elige…' : 'Elige de la lista'}</Text>
          {picked?.sub ? <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{picked.sub}</Text> : null}
          {picked && showsDates(props.field.options) ? <DatesLine testID={`fechas-${props.field.name}`} option={picked} /> : null}
        </View>
        <ChevronDown size={18} color={colors['on-surface-variant']} />
      </Pressable>
      {open ? <ChoiceSheet field={props.field} value={props.value} onPick={(value) => { Keyboard.dismiss(); props.onChange(value); setOpen(false); }} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ChoiceSheet(props: { field: Choice; value: unknown; onPick: (value: string) => void; onClose: () => void }) {
  const colors = useColores();
  const [query, setQuery] = useState('');
  const dated = showsDates(props.field.options);
  const rowHeight = choiceRowHeight(dated, useWindowDimensions().fontScale);
  const shown = useMemo(() => filterChoiceOptions(inListOrder(props.field.options), query), [props.field.options, query]);
  // A search box over three rows is noise, and the keyboard it raises hides them (José, 24/10: carriers and quarries are dropdowns even when short).
  // Without a search no keyboard may stay open: this sheet sits at the bottom, behind it (E2E 05/11: the partidas, after searching the service).
  const withSearch = props.field.options.length > SEARCHABLE_FROM;
  // Initials beside people and clients, not beside «No» or a mix design (E2E 28/10).
  const initials = showsInitials(props.field);
  // A long list keeps one height while typing; a short one is as tall as its rows.
  return (
    <Sheet visible onClose={props.onClose} testID={`hoja-${props.field.name}`} dragArea="handle" bottomRoom={0} keyboard={withSearch ? 'keep' : 'dismiss'} {...(withSearch ? { height: SHEET_MAX_SHARE } : { maxHeight: SHEET_MAX_SHARE })}>
      <View className="flex-row items-center px-4">
        <Text className="flex-1 text-[20px] font-bold text-on-surface">{props.field.label}</Text>
        <Pressable onPress={props.onClose} accessibilityLabel="Cerrar" className="h-11 w-11 items-center justify-center rounded-full bg-background"><X size={20} color={colors['on-surface-variant']} /></Pressable>
      </View>
      {withSearch ? (
        <>
          <View className="mx-4 mt-3 min-h-[48px] flex-row items-center gap-2 rounded-xl border border-outline/25 bg-background px-3">
            <Search size={18} color={colors['on-surface-variant']} />
            <TextInput testID={`buscar-${props.field.name}`} value={query} onChangeText={setQuery} autoFocus placeholder="Busca por nombre" placeholderTextColor={colors['on-surface-variant']} autoCorrect={false} className="flex-1 text-[16px] text-on-surface" />
            {query ? <Pressable onPress={() => setQuery('')} accessibilityLabel="Borrar la búsqueda" className="h-8 w-8 items-center justify-center"><X size={16} color={colors['on-surface-variant']} /></Pressable> : null}
          </View>
          <Text testID={`cuenta-${props.field.name}`} className="px-4 pb-2 pt-3 text-[13px] text-on-surface-variant">{query.trim() ? `${shown.length} de ${props.field.options.length}` : `${props.field.options.length} opciones`}</Text>
        </>
      ) : <View className="h-3" />}
      <FlatList
        style={{ flexShrink: 1 }}
        data={shown}
        keyExtractor={(option) => option.value}
        keyboardShouldPersistTaps="handled"
        getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
        ListEmptyComponent={<Text className="px-4 py-8 text-center text-[15px] text-on-surface-variant">Nada con ese nombre</Text>}
        renderItem={({ item }) => <OptionRow option={item} query={query} picked={item.value === props.value} onPress={() => props.onPick(item.value)} name={props.field.name} initials={initials} dated={dated} height={rowHeight} />}
      />
    </Sheet>
  );
}

function OptionRow(props: { option: ChoiceOption; query: string; picked: boolean; name: string; initials: boolean; dated: boolean; height: number; onPress: () => void }) {
  const colors = useColores();
  const span = matchSpan(props.option.label, props.query);
  const { label } = props.option;
  return (
    <Pressable testID={`opcion-${props.name}-${props.option.value}`} accessibilityRole="radio" accessibilityState={{ checked: props.picked }} onPress={props.onPress} style={{ height: props.height }} className={`mx-2 flex-row items-center gap-3 rounded-xl px-2 ${props.picked ? 'bg-primary/[0.08]' : ''}`}>
      {props.initials ? <Initials label={label} /> : null}
      <View className="min-w-0 flex-1">
        <Text numberOfLines={props.option.sub ? 1 : 2} className="text-[16px] font-semibold text-on-surface">
          {span ? <>{label.slice(0, span.start)}<Text className="text-primary">{label.slice(span.start, span.end)}</Text>{label.slice(span.end)}</> : label}
        </Text>
        {props.option.sub ? <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{props.option.sub}</Text> : null}
        {props.dated ? <DatesLine option={props.option} /> : null}
      </View>
      {props.picked ? <Check size={20} color={colors.primary} /> : null}
    </Pressable>
  );
}

/** When a service or a project runs, under its name (José 16/12). */
function DatesLine(props: { option: ChoiceOption; testID?: string }) {
  return <Text testID={props.testID} numberOfLines={1} className="text-[14px] text-on-surface-variant">{optionDatesLine(props.option)}</Text>;
}

function Initials(props: { label: string }) {
  return (
    <View className="h-10 w-10 items-center justify-center rounded-full bg-primary/10">
      <Text className="text-[14px] font-semibold text-primary">{inicialesDe(props.label) ?? '·'}</Text>
    </View>
  );
}

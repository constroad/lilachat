import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronDown, MapPinOff } from 'lucide-react-native';
import { stageChipsOf, stageEmptyNoteOf, tramoChoicesOf, workMapStageFilter, workMapTramoFilter, ALL_TRAMOS, type WorkMap, type WorkMapFilter } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { ChoiceSheet } from './WorkMapFilters';
import { MAP_SHADOW } from './MapFloating';

type PickerProps = { map: WorkMap; filter: WorkMapFilter; onFilter: (filter: WorkMapFilter) => void };

const STRIP_PADDING = 12;
const PILL = 'h-10 flex-row items-center gap-1.5 rounded-full border px-3.5';

/** Whether the map has a stage chip or a tramo select to show (Portal: 2 stages, or 2 tramos, or more). */
export const hasStagePickers = (map: WorkMap, filter: WorkMapFilter): boolean => stageChipsOf(map, filter).length > 0 || tramoChoicesOf(map, filter).length > 0;

/** «Todos los tramos ▾»: the tramos of the stage in focus, in a sheet (Portal's `MapTramoSelect`). */
function TramoSelect(props: PickerProps) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const choices = tramoChoicesOf(props.map, props.filter);
  if (!choices.length) return null;
  const picked = choices.find((choice) => choice.selected && choice.id);
  return (
    <>
      <Pressable testID="mapa-tramo" accessibilityRole="button" accessibilityLabel={`Tramo: ${picked?.label ?? ALL_TRAMOS}`} onPress={() => setOpen(true)} className={`${PILL} max-w-[180px] ${picked ? 'border-primary/50 bg-surface' : 'border-outline/15 bg-surface'}`} style={MAP_SHADOW}>
        <Text numberOfLines={1} className={`shrink text-[14px] font-semibold ${picked ? 'text-primary' : 'text-on-surface'}`}>{picked?.label ?? ALL_TRAMOS}</Text>
        <ChevronDown size={16} color={colors['on-surface-variant']} />
      </Pressable>
      <ChoiceSheet title="Tramo" open={open} onClose={() => setOpen(false)} choices={choices.map((choice) => ({
        testID: `mapa-tramo-${choice.id || 'todos'}`, label: choice.label, on: choice.selected,
        pick: () => props.onFilter(workMapTramoFilter(props.filter, choice.id)),
      }))} />
    </>
  );
}

/**
 * The stage chips and the tramo select over the map (José 30/12, as Portal's client link): «Todas» and each
 * stage, the picked one in the brand colour; the strip slides sideways. Nothing with a single stage and tramo.
 */
export function MapStagePickers(props: PickerProps) {
  const chips = stageChipsOf(props.map, props.filter);
  return (
    <ScrollView horizontal style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingLeft: STRIP_PADDING, paddingRight: STRIP_PADDING, alignItems: 'center' }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Etapas" className="flex-row gap-2">
        {chips.map((chip) => (
          <Pressable key={chip.id || 'todas'} testID={`capas-etapa-${chip.id || 'todas'}`} accessibilityRole="radio" accessibilityState={{ selected: chip.selected, checked: chip.selected }} onPress={() => props.onFilter(workMapStageFilter(props.map, props.filter, chip.id))} className={`${PILL} ${chip.selected ? 'border-primary bg-primary' : 'border-outline/15 bg-surface'}`} style={MAP_SHADOW}>
            <Text numberOfLines={1} className={`text-[14px] font-semibold ${chip.selected ? 'text-on-primary' : 'text-on-surface'}`}>{chip.label}</Text>
          </Pressable>
        ))}
      </View>
      <TramoSelect {...props} />
    </ScrollView>
  );
}

/** Portal's `MapStageEmptyNote`: the picked stage has no tramo on the map yet. */
export function MapStageEmptyNote(props: { map: WorkMap; filter: WorkMapFilter }) {
  const colors = useColores();
  const note = stageEmptyNoteOf(props.map, props.filter);
  if (!note) return null;
  return (
    <View testID="mapa-etapa-vacia" className="mx-3 flex-row items-center gap-2 self-start rounded-xl border border-outline/15 bg-surface px-3 py-2" style={MAP_SHADOW}>
      <MapPinOff size={16} color={colors['on-surface-variant']} />
      <Text className="text-[13px] font-medium text-on-surface">{note}</Text>
    </View>
  );
}

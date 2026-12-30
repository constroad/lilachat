import { useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronDown, MapPinOff, Pencil, Plus } from 'lucide-react-native';
import { stageChipsOf, stageEmptyNoteOf, tramoChoicesOf, workMapStageFilter, workMapTramoFilter, ALL_TRAMOS, TRAMO_TEXTS, type WorkMap, type WorkMapFilter } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { ChoiceSheet } from './WorkMapFilters';
import { MAP_SHADOW } from './MapFloating';

type PickerProps = { map: WorkMap; filter: WorkMapFilter; onFilter: (filter: WorkMapFilter) => void };

const STRIP_PADDING = 12;
const PILL = 'h-10 flex-row items-center gap-1.5 rounded-full border px-3.5';

/** Whether the map has stage chips to show (Portal: 2 stages or more). */
export const hasStageChips = (map: WorkMap, filter: WorkMapFilter): boolean => stageChipsOf(map, filter).length > 0;

/** José 30/12: «Editar» the picked tramo beside the select, «+ Nuevo tramo» last in its list. */
type TramoTools = { onEdit?: (streetId: string) => void; onAdd?: () => void };

/** «Todos los tramos ▾»: the tramos of the stage in focus, in a sheet (Portal's `MapTramoSelect`); nothing with fewer than two. */
export function MapTramoSelect(props: PickerProps & TramoTools) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const choices = tramoChoicesOf(props.map, props.filter);
  if (!choices.length) return null;
  const picked = choices.find((choice) => choice.selected && choice.id);
  return (
    <>
      <Pressable testID="mapa-tramo" accessibilityRole="button" accessibilityLabel={`Tramo: ${picked?.label ?? ALL_TRAMOS}`} onPress={() => { Keyboard.dismiss(); setOpen(true); }} className={`${PILL} ml-3 max-w-[180px] ${picked ? 'border-primary/50 bg-surface' : 'border-outline/15 bg-surface'}`} style={MAP_SHADOW}>
        <Text numberOfLines={1} className={`shrink text-[14px] font-semibold ${picked ? 'text-primary' : 'text-on-surface'}`}>{picked?.label ?? ALL_TRAMOS}</Text>
        <ChevronDown size={16} color={colors['on-surface-variant']} />
      </Pressable>
      {picked && props.onEdit ? (
        <Pressable testID="mapa-tramo-editar" accessibilityRole="button" accessibilityLabel={`${TRAMO_TEXTS.edit} ${picked.label}`} onPress={() => props.onEdit?.(picked.id)} className={`${PILL} ml-2 border-outline/15 bg-surface`} style={MAP_SHADOW}>
          <Pencil size={15} color={colors.primary} /><Text className="text-[14px] font-semibold text-on-surface">{TRAMO_TEXTS.edit}</Text>
        </Pressable>
      ) : null}
      <ChoiceSheet title="Tramo" open={open} onClose={() => setOpen(false)} choices={[...choices.map((choice) => ({
        testID: `mapa-tramo-${choice.id || 'todos'}`, label: choice.label, on: choice.selected,
        pick: () => props.onFilter(workMapTramoFilter(props.filter, choice.id)),
      })), ...(props.onAdd ? [{ testID: 'mapa-tramo-nuevo', label: `+ ${TRAMO_TEXTS.add}`, on: false, pick: props.onAdd }] : [])]} />
    </>
  );
}

/**
 * The stage chips over the map (José 30/12, as Portal's client link): «Todas» and each stage, the picked one in the
 * brand colour, in a row of their own that slides sideways. The tramo select opens the next row (`MapTramoSelect`).
 */
export function MapStagePickers(props: PickerProps & { /** «+ Etapa» (José 30/12): the stages' sheet, to create, rename or delete one. */ onAddStage?: () => void }) {
  const colors = useColores();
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
      {props.onAddStage ? (
        <Pressable testID="mapa-etapa-nueva" accessibilityRole="button" accessibilityLabel="Etapas: nueva, renombrar o borrar" onPress={props.onAddStage} className={`${PILL} border-dashed border-primary/50 bg-surface`} style={MAP_SHADOW}>
          <Plus size={16} color={colors.primary} /><Text className="text-[14px] font-semibold text-primary">{TRAMO_TEXTS.addStage}</Text>
        </Pressable>
      ) : null}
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

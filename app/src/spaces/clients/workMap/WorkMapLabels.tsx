import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { basemapOverrides, DARK_MAP_PALETTE, LIGHT_MAP_PALETTE, STREET_LABEL_FILTER, STREET_LABEL_LAYOUT, STREET_LABEL_MIN_ZOOM, STREET_LABEL_PAINT, STREET_LABEL_SOURCE_BUFFER, STREET_NUMBER_CIRCLE_PAINT, STREET_NUMBER_TEXT_LAYOUT, STREET_NUMBER_TEXT_PAINT, mapScaleLabel, stationMarkCollection, streetNameCollection, streetNamesOf, type StationMark, type WorkMapLine } from '@lilachat/shared';
import type { ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import type { NativeSyntheticEvent } from 'react-native';

const NO_MARKS: StationMark[] = [];

/**
 * Design ma02 (José 01/12): the work's street names inside their lines, above them and above the base
 * map's names, and the number of each street being marked at its start. The base map's own name of
 * those streets is filtered out by `BasemapOverrideLayers`.
 */
export function StreetNameLayers(props: { lines: WorkMapLine[]; numbers?: StationMark[] }) {
  const names = useMemo(() => streetNameCollection(props.lines), [props.lines]);
  return (
    <>
      <GeoJSONSource id="work-map-names" data={names} buffer={STREET_LABEL_SOURCE_BUFFER}>
        <Layer id="work-map-street-name" type="symbol" minzoom={STREET_LABEL_MIN_ZOOM} filter={STREET_LABEL_FILTER as never} layout={STREET_LABEL_LAYOUT as never} paint={STREET_LABEL_PAINT as never} />
      </GeoJSONSource>
      <GeoJSONSource id="work-map-numbers" data={stationMarkCollection(props.numbers ?? NO_MARKS)}>
        <Layer id="work-map-number-dot" type="circle" paint={STREET_NUMBER_CIRCLE_PAINT} />
        <Layer id="work-map-number-text" type="symbol" layout={STREET_NUMBER_TEXT_LAYOUT as never} paint={STREET_NUMBER_TEXT_PAINT} />
      </GeoJSONSource>
    </>
  );
}

/**
 * Everything a surface writes over its streets (ma02): the base map's own layers changed in place, our
 * names inside the labeled lines (its base streets, a batch being marked) and the marked numbers.
 */
export function WorkStreetNames(props: { dark: boolean; marking: boolean; bare?: WorkMapLine[]; stretches?: WorkMapLine[]; numbers?: StationMark[] }) {
  const { bare, stretches } = props;
  const named = useMemo(() => streetNamesOf(bare, stretches), [bare, stretches]);
  return (
    <>
      <BasemapOverrideLayers dark={props.dark} quiet={props.marking} names={named.names} />
      <StreetNameLayers lines={named.lines} numbers={props.numbers} />
    </>
  );
}

/** «ESC. 1:N» kept in step with the camera while marking; nothing to listen to otherwise. */
export function useScaleChip(marking: boolean) {
  const [label, setLabel] = useState('');
  const onRegion = marking ? (event: NativeSyntheticEvent<ViewStateChangeEvent>) => setLabel(mapScaleLabel(event.nativeEvent.zoom, event.nativeEvent.center[1])) : undefined;
  return { chip: marking ? <ScaleChip label={label} /> : null, onRegion };
}

/**
 * The base map's own layers, changed in place by reusing their ids (no new style: no reload flash).
 * Always mounted with the same ids: an unmounted one would take the style's layer with it.
 */
export function BasemapOverrideLayers(props: { dark: boolean; quiet: boolean; names: readonly string[] }) {
  const overrides = useMemo(() => basemapOverrides(props.dark ? DARK_MAP_PALETTE : LIGHT_MAP_PALETTE, { quiet: props.quiet, names: props.names }), [props.dark, props.quiet, props.names]);
  return (
    <>
      {overrides.map((override) => <Layer key={override.id} id={override.id} type={override.type as never} layout={override.layout as never} paint={override.paint as never} filter={override.filter as never} />)}
    </>
  );
}

/** «ESC. 1:1500» at the top left of the marking map (design ma02). */
export function ScaleChip(props: { label: string }) {
  if (!props.label) return null;
  return (
    <View pointerEvents="none" className="absolute left-3 top-3 rounded-md border border-outline/25 bg-surface/95 px-2 py-1">
      <Text testID="mapa-escala" className="font-mono text-[9px] text-on-surface-variant">{props.label}</Text>
    </View>
  );
}

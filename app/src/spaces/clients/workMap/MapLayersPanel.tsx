import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalendarRange, Camera, Truck } from 'lucide-react-native';
import { isLayerOn, layerRowsOf, NO_HIDDEN_LAYERS, NO_WORKS_YET, WORK_NOT_ASSIGNED, toggleLayer, type MapLayerGroup, type MapLayers, type ReportPhotoLayerRow, type WorkMap, type WorkMapFilter, type WorkMapView } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { KICKER } from './WorkMapPanel';

/** The layers the map hides; everything starts on (José 19/11, design cc-04). */
export function useMapLayers() {
  const [layers, setLayers] = useState<MapLayers>(NO_HIDDEN_LAYERS);
  return { layers, toggle: (group: MapLayerGroup, key: string) => setLayers((before) => toggleLayer(before, group, key)) };
}

function Section(props: { title: string; aside?: string; children: ReactNode }) {
  return (
    <View className="mt-4">
      <View className="mb-1 flex-row justify-between">
        <Text className={KICKER}>{props.title}</Text>
        {props.aside ? <Text className="text-[12px] text-on-surface-variant">{props.aside}</Text> : null}
      </View>
      {props.children}
    </View>
  );
}

/** One row of the card (Portal's `LayersCard`): the whole row switches; off, its icon goes hollow and the row dims. */
function LayerRow(props: { testID: string; on: boolean; onToggle: () => void; icon: ReactNode; title: string; detail?: string; aside?: string }) {
  return (
    <Pressable testID={props.testID} accessibilityRole="switch" accessibilityLabel={props.title} accessibilityState={{ checked: props.on }} onPress={props.onToggle} className="min-h-[52px] flex-row items-center gap-3 border-b border-outline/10">
      <View className={props.on ? '' : 'opacity-60'}>{props.icon}</View>
      <View className={`min-w-0 flex-1 ${props.on ? '' : 'opacity-60'}`}>
        <Text className="text-[15px] font-semibold text-on-surface" numberOfLines={1}>{props.title}</Text>
        {props.detail ? <Text className="text-[12px] text-on-surface-variant">{props.detail}</Text> : null}
      </View>
      {props.aside ? <Text className={`font-mono text-[13px] text-on-surface-variant ${props.on ? '' : 'opacity-60'}`}>{props.aside}</Text> : null}
    </Pressable>
  );
}

/** The work's swatch in its colour, hollow when it is off. */
const Swatch = (props: { color: string; on: boolean; square?: boolean }) => (
  <View className={`h-4 w-4 border-2 ${props.square ? 'rounded-[4px]' : 'rounded-full'}`} style={{ borderColor: props.color, backgroundColor: props.on ? props.color : 'transparent' }} />
);

/** A drawing type as the map draws it: a ring in its colour with its dot. */
const MarkIcon = (props: { color: string }) => (
  <View className="h-4 w-4 items-center justify-center rounded-full border-2 bg-surface" style={{ borderColor: props.color }}>
    <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: props.color }} />
  </View>
);

/** «Fotos» and its sub-layers, one per report type (José 19/11). */
type PhotoLayersProps = { count: number; shown: boolean; onToggle: () => void; reports: readonly ReportPhotoLayerRow[]; onToggleReport: (type: string) => void };
type PanelProps = { map: WorkMap; view: WorkMapView; filter: WorkMapFilter; layers: MapLayers; onToggle: (group: MapLayerGroup, key: string) => void; photos?: PhotoLayersProps; /** The units of the Control de pista on the map: «Descargas». */ units?: number; /** «Hasta hoy», the work, the days and the legend (José 28/11: off the top of the map). */ controls?: ReactNode };

/** «Fotos de campo» with a sub-row per report type (José 19/11, as Portal); with it off no photo shows. */
function PhotoLayers({ photos }: { photos: PhotoLayersProps }) {
  const colors = useColores();
  return (
    <>
      <LayerRow testID="capa-fotos" on={photos.shown} onToggle={photos.onToggle} icon={<Camera size={18} color={colors.primary} />} title="Fotos de campo" aside={String(photos.count)} />
      <View testID="capa-fotos-informes" className={`ml-3 border-l-2 border-outline/15 pl-3 ${photos.shown ? '' : 'opacity-50'}`}>
        {photos.reports.map((report) => (
          <LayerRow key={report.type} testID={`capa-fotos-${report.type}`} on={report.shown} onToggle={() => photos.onToggleReport(report.type)} icon={<Camera size={14} color={colors['on-surface-variant']} />} title={`${report.label} (${report.count})`} />
        ))}
      </View>
    </>
  );
}

/** «Campo»: Programado, the observations by state, the field photos and the units (Portal's field layers). */
function FieldLayers(props: PanelProps & { rows: ReturnType<typeof layerRowsOf> }) {
  const colors = useColores();
  const on = (group: MapLayerGroup, key: string) => isLayerOn(props.layers, group, key);
  const hasPhotos = Boolean(props.photos && props.photos.count > 0);
  if (!props.map.streets.length && !props.rows.observations.length && !hasPhotos && !props.units) return null;
  return (
    <Section title="Campo">
      {props.map.streets.length ? <LayerRow testID="capa-campo-planned" on={on('field', 'planned')} onToggle={() => props.onToggle('field', 'planned')} icon={<CalendarRange size={18} color={colors.primary} />} title="Programado" detail="Lo que falta ejecutar" /> : null}
      {props.rows.observations.map((one) => (
        <LayerRow key={one.key} testID={`capa-observacion-${one.key}`} on={on('observations', one.key)} onToggle={() => props.onToggle('observations', one.key)} icon={<View className={`h-3.5 w-3.5 rounded-full ${one.key === 'open' ? 'bg-warning' : 'bg-en-linea'}`} />} title={`Observaciones ${one.label.toLowerCase()}`} aside={String(one.count)} />
      ))}
      {props.photos && hasPhotos ? <PhotoLayers photos={props.photos} /> : null}
      {props.units ? <LayerRow testID="capa-campo-units" on={on('field', 'units')} onToggle={() => props.onToggle('field', 'units')} icon={<Truck size={18} color={colors.primary} />} title="Descargas" aside={String(props.units)} /> : null}
    </Section>
  );
}

/**
 * «Capas» (José 30/12, as Portal's client link `LayersCard`): «Trabajos · Metrados» with each work's swatch
 * (hollow when off) and its m² or m, the field layers, and one row per drawing type («Gibas 6»). A row only
 * hides what the map draws; the figures stay those of the filter. The stages are chips over the map.
 */
export function MapLayersPanel(props: PanelProps) {
  const rows = useMemo(() => layerRowsOf(props.view, props.map.marks ?? [], props.map.observations ?? [], props.map, props.filter), [props.view, props.map, props.filter]);
  const on = (group: MapLayerGroup, key: string) => isLayerOn(props.layers, group, key);
  return (
    <View testID="mapa-capas" className="mb-2">
      <Text className="text-[13px] font-bold uppercase tracking-[1.5px] text-primary">Capas</Text>
      <Section title="Trabajos · Metrados" aside="Avance">
        {rows.works.length ? rows.works.map((work) => (
          <LayerRow key={work.id} testID={`capa-trabajo-${work.id}`} on={on('works', work.id)} onToggle={() => props.onToggle('works', work.id)} icon={<Swatch color={work.color} on={on('works', work.id)} />} title={work.name} detail={work.assigned ? work.metrado || undefined : WORK_NOT_ASSIGNED} aside={work.assigned ? `${work.percent} %` : undefined} />
        )) : <Text testID="capas-sin-trabajos" className="py-2 text-[14px] text-on-surface-variant">{NO_WORKS_YET}</Text>}
      </Section>
      <FieldLayers {...props} rows={rows} />
      {rows.marks.length ? (
        <Section title="Dibujos">
          {rows.marks.map((group) => (
            <LayerRow key={group.type} testID={`capa-dibujo-${group.type}`} on={on('marks', group.type)} onToggle={() => props.onToggle('marks', group.type)} icon={<MarkIcon color={group.color} />} title={group.title} />
          ))}
        </Section>
      ) : null}
      {props.controls ? <Section title="Corte y leyenda">{props.controls}</Section> : null}
    </View>
  );
}

import { useMemo, useState, type ReactNode } from 'react';
import { CalendarRange, Camera, Truck } from 'lucide-react';
import { isLayerOn, layerRowsOf, NO_HIDDEN_LAYERS, NO_WORKS_YET, WORK_NOT_ASSIGNED, toggleLayer, type MapLayerGroup, type MapLayers, type ReportPhotoLayerRow, type WorkMap, type WorkMapFilter, type WorkMapView } from '@lilachat/shared';
import { KICKER } from './WorkMapPanel';

/** The layers the map hides; everything starts on (José 19/11, design cc-04). */
export function useMapLayers() {
  const [layers, setLayers] = useState<MapLayers>(NO_HIDDEN_LAYERS);
  // José 28/11: «Capas» stays closed until its button is pressed.
  const [open, setOpen] = useState(false);
  return { layers, toggle: (group: MapLayerGroup, key: string) => setLayers((before) => toggleLayer(before, group, key)), open, setOpen };
}

function Section(props: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="border-b border-outline/15 px-4 py-3 md:px-5">
      <p className={`mb-1.5 flex justify-between ${KICKER}`}>{props.title}{props.aside ? <span className="normal-case tracking-normal">{props.aside}</span> : null}</p>
      <div className="flex flex-col">{props.children}</div>
    </section>
  );
}

/** One row of the card (Portal's `LayersCard`): the whole row switches; off, its icon goes hollow and the row dims. */
function LayerRow(props: { testId: string; on: boolean; onToggle: () => void; icon: ReactNode; title: string; detail?: string; aside?: string }) {
  return (
    <button type="button" role="switch" aria-checked={props.on} aria-label={props.title} data-testid={props.testId} onClick={props.onToggle} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-1.5 py-1.5 text-left hover:bg-background">
      <span className={`grid w-5 shrink-0 place-items-center ${props.on ? '' : 'opacity-60'}`}>{props.icon}</span>
      <span className={`min-w-0 flex-1 ${props.on ? '' : 'opacity-60'}`}>
        <span className="block truncate text-[14px] font-semibold text-on-surface">{props.title}</span>
        {props.detail ? <span className="block text-[12px] text-on-surface-variant">{props.detail}</span> : null}
      </span>
      {props.aside ? <span className={`shrink-0 font-mono text-[13px] tabular-nums text-on-surface-variant ${props.on ? '' : 'opacity-60'}`}>{props.aside}</span> : null}
    </button>
  );
}

/** The work's swatch in its colour, hollow when it is off. */
const Swatch = (props: { color: string; on: boolean }) => <span aria-hidden className="h-3.5 w-3.5 rounded-full border-2" style={{ borderColor: props.color, backgroundColor: props.on ? props.color : 'transparent' }} />;
/** A drawing type as the map draws it: a ring in its colour with its dot. */
const MarkIcon = (props: { color: string }) => <span aria-hidden className="grid h-3.5 w-3.5 place-items-center rounded-full border-2 bg-surface" style={{ borderColor: props.color }}><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: props.color }} /></span>;

/** «Fotos» and its sub-layers, one per report type (José 19/11). */
export type PhotoLayersProps = { count: number; shown: boolean; onToggle: () => void; reports: readonly ReportPhotoLayerRow[]; onToggleReport: (type: string) => void };
type PanelProps = { map: WorkMap; view: WorkMapView; filter: WorkMapFilter; layers: MapLayers; onToggle: (group: MapLayerGroup, key: string) => void; photos?: PhotoLayersProps; /** The units of the Control de pista on the map: «Descargas». */ units?: number; /** «Hasta hoy», the work, the days and the legend (José 28/11: off the top of the map). */ controls?: ReactNode };

/** «Fotos de campo» with a sub-row per report type (José 19/11, as Portal); with it off no photo shows. */
function PhotoLayers({ photos }: { photos: PhotoLayersProps }) {
  return (
    <>
      <LayerRow testId="capa-fotos" on={photos.shown} onToggle={photos.onToggle} icon={<Camera size={16} className="text-primary" />} title="Fotos de campo" aside={String(photos.count)} />
      <div data-testid="capa-fotos-informes" className={`ml-4 flex flex-col border-l-2 border-outline/15 pl-2 ${photos.shown ? '' : 'opacity-50'}`}>
        {photos.reports.map((report) => (
          <LayerRow key={report.type} testId={`capa-fotos-${report.type}`} on={report.shown} onToggle={() => photos.onToggleReport(report.type)} icon={<Camera size={13} className="text-on-surface-variant" />} title={`${report.label} (${report.count})`} />
        ))}
      </div>
    </>
  );
}

/** «Campo»: Programado, the observations by state, the field photos and the units (Portal's field layers). */
function FieldLayers(props: PanelProps & { rows: ReturnType<typeof layerRowsOf> }) {
  const on = (group: MapLayerGroup, key: string) => isLayerOn(props.layers, group, key);
  const hasPhotos = Boolean(props.photos && props.photos.count > 0);
  if (!props.map.streets.length && !props.rows.observations.length && !hasPhotos && !props.units) return null;
  return (
    <Section title="Campo">
      {props.map.streets.length ? <LayerRow testId="capa-campo-planned" on={on('field', 'planned')} onToggle={() => props.onToggle('field', 'planned')} icon={<CalendarRange size={16} className="text-primary" />} title="Programado" detail="Lo que falta ejecutar" /> : null}
      {props.rows.observations.map((one) => (
        <LayerRow key={one.key} testId={`capa-observacion-${one.key}`} on={on('observations', one.key)} onToggle={() => props.onToggle('observations', one.key)} icon={<span aria-hidden className={`h-3 w-3 rounded-full ${one.key === 'open' ? 'bg-warning' : 'bg-en-linea'}`} />} title={`Observaciones ${one.label.toLowerCase()}`} aside={String(one.count)} />
      ))}
      {props.photos && hasPhotos ? <PhotoLayers photos={props.photos} /> : null}
      {props.units ? <LayerRow testId="capa-campo-units" on={on('field', 'units')} onToggle={() => props.onToggle('field', 'units')} icon={<Truck size={16} className="text-primary" />} title="Descargas" aside={String(props.units)} /> : null}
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
    <div data-testid="mapa-capas" className="shrink-0 bg-surface">
      <p className="px-4 pt-4 md:px-5"><span className={`${KICKER} text-primary`}>Capas</span></p>
      <Section title="Trabajos · Metrados" aside="Avance">
        {rows.works.length ? rows.works.map((work) => (
          <LayerRow key={work.id} testId={`capa-trabajo-${work.id}`} on={on('works', work.id)} onToggle={() => props.onToggle('works', work.id)} icon={<Swatch color={work.color} on={on('works', work.id)} />} title={work.name} detail={work.assigned ? work.metrado || undefined : WORK_NOT_ASSIGNED} aside={work.assigned ? `${work.percent} %` : undefined} />
        )) : <p data-testid="capas-sin-trabajos" className="py-2 text-[14px] text-on-surface-variant">{NO_WORKS_YET}</p>}
      </Section>
      <FieldLayers {...props} rows={rows} />
      {rows.marks.length ? (
        <Section title="Dibujos">
          {rows.marks.map((group) => (
            <LayerRow key={group.type} testId={`capa-dibujo-${group.type}`} on={on('marks', group.type)} onToggle={() => props.onToggle('marks', group.type)} icon={<MarkIcon color={group.color} />} title={group.title} />
          ))}
        </Section>
      ) : null}
      {props.controls ? <Section title="Corte y leyenda"><div className="space-y-3 pt-1">{props.controls}</div></Section> : null}
    </div>
  );
}

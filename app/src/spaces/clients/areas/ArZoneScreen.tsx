import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { CheckCircle2, RotateCcw } from 'lucide-react-native';
import { AREA_METHOD_LABELS, areaCreateRequest, arAreaFigures, arPerimeterM, arShotLabels, arShotPanel, arSummaryChips, arMethodOf, arAreaOf, arDiagonalRows, arProblemLine, DEFAULT_LAYER_FLAGS, floorMapOf, isArWarning, layerCornersOf, movedZoneCorner, type ArPoint, type LayerPoint, type AreaDocument, type ZoneLayerFlags, type ZonePhotoLayer, zoneCoordsLine, zoneGeometryField, zoneGeometryWithLayer, zoneLayerOf, zoneSideTexts, zoneStampLayer, zoneSummaryLine } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { ObservationHeader } from '../observations/ObservationParts';
import { ZONE_FIELD_CLASS, ZoneSection, ZoneBottomAction } from './ZoneSection';
import type { ObservationTarget } from '../observations/useObservations';
import type { ArMeasured } from './ArMeasureScreen';
import { ArPlanCard } from './ArPlanCard';
import { useAreaWrite } from './useAreas';
import { PlaceCard, ResultCard, ThicknessCard, usePlaceText, useReadings, useReveal, useZoneShot } from './ZoneParts';
import { ProblemsCard, SidesCard, useSideTapes } from './ZoneSides';
import type { ZonePlace } from './useZonePlace';
import { withZoneLayer, type CapturedEvidence } from '../useDriveUpload';

/**
 * José 23/12 («¿cómo edito los puntos que ya había marcado?»): a corner dragged on the clean AR frame lands
 * on the floor through the frame's own homography (`zoneCornerMove`), and every figure follows.
 */
function useMovableZone(measured: ArMeasured) {
  const shot = measured.shot;
  const [points, setPoints] = useState<ArPoint[]>(measured.points);
  const [corners, setCorners] = useState(shot?.corners);
  const [moving, setMoving] = useState(false);
  const map = useMemo(() => {
    const photo = measured.clean && shot ? layerCornersOf(shot.corners, shot) : null;
    return photo ? floorMapOf(photo, measured.points) : null;
  }, [measured, shot]);
  const move = useCallback((index: number, to: LayerPoint) => {
    if (!map || !shot || !corners) return;
    const fractions = corners.map((c) => ({ x: c.x / shot.width, y: c.y / shot.height }));
    const moved = movedZoneCorner({ map, points, corners: fractions }, index, to);
    if (!moved) return;
    setPoints(moved.points);
    setCorners(moved.corners.map((c, i) => ({ x: c.x * shot.width, y: c.y * shot.height, visible: corners[i]!.visible })));
  }, [map, shot, corners, points]);
  return { points, shot: shot && corners ? { ...shot, corners } : undefined, moving: map ? moving : false, setMoving: map ? setMoving : undefined, move };
}

type Props = { to: ObservationTarget; report: AreaDocument | null; zone: number; measured: ArMeasured; evidence: CapturedEvidence | null; place: ZonePlace; onRemeasure: () => void; onBack: () => void; onSaved: (reportId: string) => void };

/**
 * Design la-03 (José 15/11, «AR + wincha»): the plan the AR drew, each side
 * with its AR length and, when taped, the tape (which wins), the thickness and
 * the result. The save button works only when the engine finds nothing wrong: at
 * least one taped side, every tape within 15 %, the corners neither crossed nor lifted.
 */
export function ArZoneScreen(props: Props) {
  const colors = useColores();
  const [entryId] = useState(() => Crypto.randomUUID());
  const [note, setNote] = useState('');
  const [flags, setFlags] = useState<ZoneLayerFlags>(DEFAULT_LAYER_FLAGS);
  const shot = useZoneShot(props.evidence);
  const placeText = usePlaceText(props.place.place);
  const tape = useSideTapes();
  const thickness = useReadings();
  const zone = useMovableZone(props.measured);
  const { points } = zone;
  const { stable } = props.measured;
  const result = useMemo(() => arAreaOf({ points, tapes: tape.tapes, diagonals: tape.list, readingsCm: thickness.readings, stable }), [points, stable, tape.tapes, tape.list, thickness.readings]);
  const typing = tape.editing !== null || thickness.editing;
  const write = useAreaWrite(props.to);
  const reveal = useReveal();
  // Only a real fault stops the save: no tape and a corner off the floor only warn (José 15/11).
  const fault = result.problems.find((problem) => !isArWarning(problem));
  // The meters show on the AR's own frame only, on this screen: a photo retaken with the camera has no corners (José 15/11).
  const frameShot = shot.shot && shot.shot === props.evidence ? zone.shot : undefined;
  const labels = frameShot ? arShotLabels(frameShot.corners, frameShot, result.sides) : [];
  // The figures go in a corner, never inside the zone (José 15/11, like his reference app).
  const panel = frameShot && result.areaM2 !== null ? arShotPanel({ areaM2: result.areaM2, perimeterM: arPerimeterM(result.sides) }) : [];
  // José 22/12: on a clean AR frame the zone is a layer (outline always, meters outside, coordinates) drawn here; the server burns only its outline (José 28/12).
  const layerCorners = frameShot && props.measured.clean ? layerCornersOf(frameShot.corners, frameShot) : null;
  const gpsPoint = props.place.point ?? shot.point;
  const layer: ZonePhotoLayer | null = layerCorners && result.areaM2 !== null ? { corners: layerCorners, texts: zoneSideTexts(result.sides.map((side) => side.meters)), summary: zoneSummaryLine({ areaM2: result.areaM2, perimeterM: arPerimeterM(result.sides), volumeM3: result.volumeM3, thicknessCm: result.thicknessCm }), coords: zoneCoordsLine(gpsPoint), aspect: frameShot ? frameShot.width / frameShot.height : 1, ...flags } : null;
  const chips = result.areaM2 !== null ? arSummaryChips({ areaM2: result.areaM2, volumeM3: result.volumeM3, perimeterM: arPerimeterM(result.sides), sides: result.sides.length }) : [];
  const blocker = !shot.shot ? 'Toma la foto de la zona.' : fault ? arProblemLine(fault) : null;
  const save = async () => {
    if (typing || blocker || !result.canSave || !shot.shot) return;
    const gps = props.place.point ?? shot.point;
    const point = gps ? { lat: gps.lat, lng: gps.lng, precision: gps.precision } : null;
    const geometry = zoneGeometryWithLayer(zoneGeometryField(result), layer);
    // José 28/12 («solo deja las líneas y vértices»): the photo carries only the outline and its corners; the meters ride the geometry.
    const photo = layer ? withZoneLayer(shot.shot, zoneStampLayer(layer), Boolean(geometry && zoneLayerOf(geometry))) : shot.shot;
    const reportId = await write.save(areaCreateRequest(props.report, entryId, arAreaFigures(result), point, arMethodOf(result), 'apk', geometry), { place: placeText.value.trim(), note }, [photo]);
    if (reportId !== null) props.onSaved(reportId);
  };
  return (
    <View className="flex-1 bg-background">
      <ObservationHeader kicker={`${props.report?.code ?? 'IAA'} · Zona ${props.zone}`} title={placeText.value || `Zona ${props.zone}`} onBack={props.onBack} />
      <ScrollView ref={reveal.scroll} onLayout={reveal.onLayout} scrollEnabled={!zone.moving} testID="zona-ar-pantalla" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        <View ref={reveal.content} collapsable={false} className="gap-3">
          <ZoneSection title="Descripción" aside="Opcional">
            <TextInput testID="area-descripcion" value={note} onChangeText={setNote} placeholder="Bacheo localizado" placeholderTextColor={colors['on-surface-variant']} className={`${ZONE_FIELD_CLASS} text-[15px] text-on-surface`} />
          </ZoneSection>
          <PlaceCard value={placeText.value} asking={props.place.asking} fromGps={Boolean(props.place.place) && !placeText.typed} onChange={placeText.set} />
          <ArPlanCard points={points} sides={result.sides} diagonals={arDiagonalRows(result).filter((row) => row.taped || (tape.editing?.kind === 'diagonal' && tape.editing.to === row.to))} editing={tape.editing?.kind === 'side' ? tape.editing.index : null} photo={shot.shot?.preview.uri ?? null} labels={labels} panel={panel} layer={layer} place={placeText.value || null} photoSize={frameShot ? { width: frameShot.width, height: frameShot.height } : undefined} onFlags={setFlags} moving={zone.moving} onMoving={zone.setMoving} onCornerMove={zone.move} onSideTap={(index) => tape.open({ kind: 'side', index })} taped={result.sides.map((side) => side.source === 'wincha')} onRetake={() => void shot.take()} />
          {/* José 16/11: the thickness for the m³ right under the photo, not after every side. */}
          <ThicknessCard readings={thickness.readings} thicknessCm={result.thicknessCm} editing={thickness.editing} typed={thickness.typed} onAdd={thickness.add} onRemove={thickness.remove} onType={thickness.type} onDone={thickness.done} error={thickness.error} />
          <SidesCard sides={result.sides} rows={arDiagonalRows(result)} tape={tape} onShown={reveal.show} />
          {result.areaM2 !== null ? <ResultCard line={arAreaFigures(result).line} method={AREA_METHOD_LABELS[arMethodOf(result)]} chips={chips} /> : null}
          {result.problems.length ? <ProblemsCard problems={result.problems} /> : null}
          {shot.message ? <Text className="text-[13px] text-error">{shot.message}</Text> : null}
          <Pressable testID="volver-a-medir" onPress={props.onRemeasure} className="h-12 flex-row items-center justify-center gap-2"><RotateCcw size={18} color={colors.primary} /><Text className="text-[15px] font-semibold text-primary">Volver a medir con AR</Text></Pressable>
          {write.line ? <Text testID="area-escritura" className="text-center text-[13px] text-on-surface-variant">{write.line}</Text> : null}
        </View>
      </ScrollView>
      {/* While a measure is typed, its own «Listo» is the only button (José 15/11: two big buttons at once). */}
      {typing ? null : <ZoneBottomAction testID="guardar-zona" label="Guardar zona" Icon={CheckCircle2} busy={write.busy} note={blocker ?? (props.report?.code ? `Se sumará al informe ${props.report.code}` : null)} onPress={() => (blocker ? undefined : void save())} />}
    </View>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { MapPin, Maximize2, Minimize2, Move, Ruler } from 'lucide-react-native';
import { layerCornersOn, layoutZoneLabels, zoneFrameOf, zoneStampLines, type LayerPoint, type LayerRect, type PhotoFrame, type ZoneLayerFlags, type ZonePhotoLayer } from '@lilachat/shared';
import { FormCard, FormHint, FormSwitch } from '../../../ui/form/FormCard';
import { useColores } from '../../../ui/tema';

/** José 22/12 (Aucallama): a wide box opened on the zone, not a narrow portrait strip with the pothole tiny in it. */
const BOX_HEIGHT = 320;
const PILL_FONT = 11;
const ZOOM_MS = 320;
/** The zoom is an icon at the bottom right; the place rides the bottom band beside it. */
const ZOOM_SIZE = 40;
const STAMP_HEIGHT = 30;
/** A finger this close to a corner grabs it (dp). */
const GRAB_DP = 36;
/** The loupe over the finger (José 23/12: «mejora la precisión»): its size and how much it enlarges. */
const LOUPE = 112;
const LOUPE_ZOOM = 3;

/** The zoom eases from the whole photo to the zone and back, a few frames, never a spring. */
function useZoom(start: number) {
  const [zoom, setZoom] = useState(start);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const toggle = () => {
    const from = zoom;
    const to = zoom > 0.5 ? 0 : 1;
    const began = Date.now();
    cancelAnimationFrame(frame.current);
    const step = () => {
      const k = Math.min(1, (Date.now() - began) / ZOOM_MS);
      setZoom(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  return { zoom, toggle };
}

/** The photo's own size, read once it loads (the AR frame is as tall as the phone). */
function usePhotoSize(uri: string, known?: { width: number; height: number }) {
  const [size, setSize] = useState(known ?? null);
  useEffect(() => {
    if (known) return;
    Image.getSize(uri, (width, height) => setSize({ width, height }), () => setSize(null));
  }, [uri, known]);
  return size;
}

type Size = { width: number; height: number };
type Drag = { index: number; start: LayerPoint; finger: LayerPoint; at: LayerPoint };

/**
 * José 23/12 («lo muevo poco y se mueve más»): a corner moves exactly as far as the finger, from where it
 * was grabbed, over a frame that stays still while moving; the loupe shows the floor under it.
 */
function useCornerDrag(corners: readonly LayerPoint[], at: PhotoFrame | null, photo: Size | null, onMove?: (index: number, to: LayerPoint) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const fingerOf = (event: GestureResponderEvent) => ({ x: event.nativeEvent.locationX, y: event.nativeEvent.locationY });
  const grab = (event: GestureResponderEvent) => {
    const finger = fingerOf(event);
    const near = corners.map((corner, index) => ({ index, gap: Math.hypot(corner.x - finger.x, corner.y - finger.y) })).sort((a, b) => a.gap - b.gap)[0];
    if (!near || near.gap > GRAB_DP) return;
    const start = corners[near.index]!;
    setDrag({ index: near.index, start, finger, at: start });
  };
  const move = (event: GestureResponderEvent) => {
    if (!drag || !at || !photo) return;
    const finger = fingerOf(event);
    const screen = { x: drag.start.x + finger.x - drag.finger.x, y: drag.start.y + finger.y - drag.finger.y };
    setDrag({ ...drag, at: screen });
    onMove?.(drag.index, { x: (screen.x - at.ox) / (at.scale * photo.width), y: (screen.y - at.oy) / (at.scale * photo.height) });
  };
  return {
    drag,
    handlers: {
      onStartShouldSetResponder: () => true,
      onMoveShouldSetResponder: () => true,
      onResponderTerminationRequest: () => false,
      onResponderGrant: grab,
      onResponderMove: move,
      onResponderRelease: () => setDrag(null),
      onResponderTerminate: () => setDrag(null),
    },
  };
}

type Props = {
  uri: string;
  layer: ZonePhotoLayer;
  place?: string | null;
  photoSize?: Size;
  testID?: string;
  /** «Mover esquinas» is on: the frame holds still and a corner follows the finger. */
  moving?: boolean;
  onCornerMove?: (index: number, to: LayerPoint) => void;
  /** José 23/12: a pill opens its side's tape. */
  onSideTap?: (index: number) => void;
  taped?: readonly boolean[];
};

/** While corners move the frame holds still: refitting it under the finger made the point run away (José 23/12). */
function useHeldFrame(live: PhotoFrame | null, moving: boolean) {
  const held = useRef<PhotoFrame | null>(null);
  if (!moving) held.current = null;
  else if (!held.current && live) held.current = live;
  return held.current ?? live;
}

/**
 * José 22/12: the clean photo of the zone with its measures as a layer. The outline always shows;
 * each side's meters sit outside the zone with a leader line («Mostrar medidas»); the figures and the
 * coordinates in a panel at the top left, as the server and Portal draw them. A tap opens on the zone or the whole.
 */
export function ZoneLayerPhoto(props: Props) {
  const colors = useColores();
  const accent = colors['primary-brand'];
  const [box, setBox] = useState({ width: 0, height: BOX_HEIGHT });
  const photo = usePhotoSize(props.uri, props.photoSize);
  const zoom = useZoom(1);
  const onLayout = (event: LayoutChangeEvent) => setBox({ width: event.nativeEvent.layout.width, height: BOX_HEIGHT });
  const live = photo && box.width ? zoneFrameOf({ corners: props.layer.corners, photo, box, zoom: zoom.zoom }) : null;
  const at = useHeldFrame(live, Boolean(props.moving));
  const corners = at && photo ? layerCornersOn(props.layer.corners, photo, at) : [];
  const corner = useCornerDrag(corners, at, photo, props.onCornerMove);
  const { lines, labels, setPanel } = useLayerLabels(props.layer, corners, box);
  const moving = Boolean(props.moving);
  return (
    <View testID={props.testID ?? 'foto-zona-capa'} onLayout={onLayout} style={{ height: BOX_HEIGHT }} className="overflow-hidden rounded-[20px] bg-black">
      {at && photo ? <Image source={{ uri: props.uri }} style={{ position: 'absolute', left: at.ox, top: at.oy, width: photo.width * at.scale, height: photo.height * at.scale }} /> : null}
      {corners.length ? <LayerDrawing corners={corners} labels={labels} box={box} accent={accent} moving={moving} taped={props.taped} /> : null}
      {moving ? null : <SideTaps labels={labels} onSideTap={props.onSideTap} />}
      <ZonePanel lines={lines} onBox={setPanel} />
      <ZoneStamp place={props.place} />
      {moving ? <View testID="mover-esquinas-capa" {...corner.handlers} style={{ position: 'absolute', left: 0, top: 0, width: box.width, height: box.height }} /> : null}
      {corner.drag && at && photo ? <Loupe uri={props.uri} photo={photo} at={at} point={corner.drag.at} box={box} accent={accent} /> : null}
      {moving ? null : <ZoomButton near={zoom.zoom > 0.5} onPress={zoom.toggle} />}
    </View>
  );
}

/** José 23/12: the pills never sit on the panel, the stamp or the zoom; the panel's box is measured, since its lines wrap. */
function useLayerLabels(layer: ZonePhotoLayer, corners: readonly LayerPoint[], box: Size) {
  const lines = zoneStampLines(layer);
  const [panel, setPanel] = useState<LayerRect>({ x: 0, y: 0, width: 0, height: 0 });
  const stamp = { x: 0, y: box.height - STAMP_HEIGHT, width: box.width, height: STAMP_HEIGHT };
  const zoomButton = { x: box.width - ZOOM_SIZE - 12, y: box.height - ZOOM_SIZE - 12, width: ZOOM_SIZE + 12, height: ZOOM_SIZE + 12 };
  const avoid = [stamp, zoomButton, ...(lines.length ? [panel] : [])];
  const labels = layer.showMeasures && corners.length ? layoutZoneLabels({ corners, texts: layer.texts, frame: box, fontPx: PILL_FONT, avoid }) : [];
  return { lines, labels, setPanel };
}

/** Each pill is a button: it opens its side's tape (José 23/12). */
function SideTaps({ labels, onSideTap }: { labels: Placed; onSideTap?: (index: number) => void }) {
  if (!onSideTap) return null;
  return labels.map((label, index) => (
    <Pressable key={`t${label.text}`} testID={`pildora-lado-${index + 1}`} accessibilityLabel={`Poner la wincha al lado ${index + 1}`} onPress={() => onSideTap(index)} hitSlop={8} style={{ position: 'absolute', left: label.box.x, top: label.box.y, width: label.box.width, height: label.box.height }} />
  ));
}

function ZoomButton({ near, onPress }: { near: boolean; onPress: () => void }) {
  return (
    <Pressable testID="acercar-zona" onPress={onPress} accessibilityLabel={near ? 'Ver la foto completa' : 'Acercar a la zona'} style={{ width: ZOOM_SIZE, height: ZOOM_SIZE }} className="absolute bottom-2 right-2 items-center justify-center rounded-full bg-black/60">
      {near ? <Maximize2 size={18} color="white" /> : <Minimize2 size={18} color="white" />}
    </Pressable>
  );
}

type Placed = ReturnType<typeof layoutZoneLabels>;

/** The outline in the brand's accent, the corners (bigger to grab while moving), the leaders and the pills. */
function LayerDrawing({ corners, labels, box, accent, moving, taped }: { corners: readonly LayerPoint[]; labels: Placed; box: Size; accent: string; moving: boolean; taped?: readonly boolean[] }) {
  const ring = corners.map((p) => `${p.x},${p.y}`).join(' ');
  return (
    <Svg pointerEvents="none" width={box.width} height={box.height} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Polygon points={ring} fill="none" stroke="black" strokeOpacity={0.5} strokeWidth={4.6} strokeLinejoin="round" />
      <Polygon testID="contorno-zona" points={ring} fill="none" stroke={accent} strokeWidth={2.2} strokeLinejoin="round" />
      {labels.filter((label) => label.leader).map((label) => (
        <Line key={`l${label.text}`} x1={label.anchor.x} y1={label.anchor.y} x2={label.end.x} y2={label.end.y} stroke="white" strokeWidth={1} />
      ))}
      {corners.map((p, index) => (moving
        ? <Circle key={`c${index}`} cx={p.x} cy={p.y} r={8} fill={accent} fillOpacity={0.35} stroke="white" strokeWidth={2} />
        : <Circle key={`c${index}`} cx={p.x} cy={p.y} r={3.3} fill="white" stroke={accent} strokeWidth={1.5} />))}
      {labels.map((label, index) => <Pill key={label.text} text={label.text} box={label.box} taped={Boolean(taped?.[index])} accent={accent} />)}
    </Svg>
  );
}

function Pill({ text, box, taped, accent }: { text: string; box: LayerRect; taped: boolean; accent: string }) {
  return (
    <>
      <Rect x={box.x} y={box.y} width={box.width} height={box.height} rx={box.height / 2} fill="black" fillOpacity={0.78} stroke={taped ? accent : 'white'} strokeOpacity={taped ? 1 : 0.85} strokeWidth={taped ? 1.6 : 0.7} />
      <SvgText x={box.x + box.width / 2} y={box.y + box.height / 2 + PILL_FONT * 0.36} fill="white" fontSize={PILL_FONT} fontWeight="800" textAnchor="middle">{text}</SvgText>
    </>
  );
}

/** The photo under the corner, three times bigger, above the finger (below it near the top). */
function Loupe({ uri, photo, at, point, box, accent }: { uri: string; photo: Size; at: PhotoFrame; point: LayerPoint; box: Size; accent: string }) {
  const half = LOUPE / 2;
  const left = Math.min(Math.max(point.x - half, 4), box.width - LOUPE - 4);
  const top = point.y - LOUPE - 36 > 0 ? point.y - LOUPE - 36 : point.y + 36;
  const scale = at.scale * LOUPE_ZOOM;
  return (
    <View pointerEvents="none" testID="lupa-esquina" style={{ position: 'absolute', left, top, width: LOUPE, height: LOUPE, borderRadius: half, borderColor: 'white', borderWidth: 3 }} className="overflow-hidden bg-black">
      <Image source={{ uri }} style={{ position: 'absolute', width: photo.width * scale, height: photo.height * scale, left: half - (point.x - at.ox) * LOUPE_ZOOM, top: half - (point.y - at.oy) * LOUPE_ZOOM }} />
      <Svg width={LOUPE} height={LOUPE} style={{ position: 'absolute' }}>
        <Line x1={half} y1={half - 26} x2={half} y2={half - 8} stroke="white" strokeWidth={2.5} />
        <Line x1={half} y1={half + 8} x2={half} y2={half + 26} stroke="white" strokeWidth={2.5} />
        <Line x1={half - 26} y1={half} x2={half - 8} y2={half} stroke="white" strokeWidth={2.5} />
        <Line x1={half + 8} y1={half} x2={half + 26} y2={half} stroke="white" strokeWidth={2.5} />
        <Circle cx={half} cy={half} r={3.5} fill={accent} />
      </Svg>
    </View>
  );
}

/**
 * José 23/12 («todo ese resumen debería verse en la misma foto»): the figures at the top left inside the
 * photo, as Portal and the server draw them; the coordinates under them while their switch is on.
 */
function ZonePanel({ lines, onBox }: { lines: readonly string[]; onBox: (box: LayerRect) => void }) {
  if (!lines.length) return null;
  const measured = (event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    onBox({ x: 0, y: 0, width: x + width + 6, height: y + height + 6 });
  };
  return (
    <View pointerEvents="none" testID="resumen-zona" onLayout={measured} className="absolute left-2 top-2 max-w-[78%] gap-0.5 rounded-xl bg-black/70 px-2.5 py-1.5">
      {lines.map((line, index) => (
        <View key={line} className="flex-row items-start gap-1">
          {index > 0 ? <MapPin size={11} color="white" style={{ marginTop: 2 }} /> : null}
          <Text className={`flex-shrink text-[11.5px] text-white ${index === 0 ? 'font-extrabold' : 'font-semibold'}`} style={{ fontVariant: ['tabular-nums'] }}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

/** The bottom band as the stamp will carry it: the place, left of the zoom. */
function ZoneStamp({ place }: { place?: string | null }) {
  if (!place) return null;
  return (
    <View pointerEvents="none" testID="sello-zona" style={{ height: STAMP_HEIGHT }} className="absolute inset-x-0 bottom-0 justify-center bg-black/45 pl-3 pr-14">
      <Text className="text-[12px] font-bold text-white" numberOfLines={1}>{place}</Text>
    </View>
  );
}

/**
 * «Mostrar medidas», «Coordenadas» (José 22/12) and «Mover esquinas» (José 23/12), as One UI rows of
 * one card. Since José 28/12 the two switches are for this screen: the photo carries only the outline.
 */
export function LayerSwitches({ flags, onChange, moving, onMoving }: { flags: ZoneLayerFlags; onChange: (flags: ZoneLayerFlags) => void; moving?: boolean; onMoving?: (moving: boolean) => void }) {
  return (
    <View className="gap-2">
      <FormCard testID="capa-interruptores">
        <FormSwitch testID="mostrar-medidas" Icon={Ruler} title="Mostrar medidas" detail="Los metros de cada lado, fuera de la zona" value={flags.showMeasures} onChange={(value) => onChange({ ...flags, showMeasures: value })} />
        <FormSwitch testID="mostrar-coordenadas" Icon={MapPin} title="Coordenadas" detail="Debajo del resumen, con su precisión" value={flags.showCoords} onChange={(value) => onChange({ ...flags, showCoords: value })} />
        {onMoving ? <FormSwitch testID="mover-esquinas" Icon={Move} title="Mover esquinas" detail={moving ? 'Arrastra una esquina; la lupa muestra dónde cae' : 'Afina un punto que quedó corrido'} value={Boolean(moving)} onChange={onMoving} /> : null}
      </FormCard>
      <FormHint align="left" text="La foto del informe lleva solo el contorno y sus esquinas; las medidas van en las tablas. Estos interruptores son para esta pantalla. Toca una medida para ponerle la wincha." />
    </View>
  );
}

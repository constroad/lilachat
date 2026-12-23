import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { Crosshair, MapPin, Maximize2, Minimize2, Ruler } from 'lucide-react-native';
import { layerCornersOn, layoutZoneLabels, zoneFrameOf, zoneStampLines, type ZoneLayerFlags, type ZonePhotoLayer } from '@lilachat/shared';
import { Interruptor } from '../../../ui/Interruptor';
import { useColores } from '../../../ui/tema';

/** José 22/12 (Aucallama): a wide box opened on the zone, not a narrow portrait strip with the pothole tiny in it. */
const BOX_HEIGHT = 320;
const PILL_FONT = 11;
const LAYER_COLOR = '#c4b3ff';
const PANEL_FIGURES = '#e3d9ff';
const ZOOM_MS = 320;
/** The zoom is an icon at the bottom right; the place rides the bottom band beside it. */
const ZOOM_SIZE = 40;
const STAMP_HEIGHT = 30;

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

type Props = { uri: string; layer: ZonePhotoLayer; place?: string | null; photoSize?: { width: number; height: number }; testID?: string };

/**
 * José 22/12: the clean photo of the zone with its measures as a layer. The outline always shows;
 * each side's meters sit outside the zone with a leader line («Mostrar medidas»); the figures and the
 * coordinates in a panel at the top left, as the server and Portal draw them. A tap opens on the zone or the whole.
 */
export function ZoneLayerPhoto(props: Props) {
  const [box, setBox] = useState({ width: 0, height: BOX_HEIGHT });
  const photo = usePhotoSize(props.uri, props.photoSize);
  const zoom = useZoom(1);
  const onLayout = (event: LayoutChangeEvent) => setBox({ width: event.nativeEvent.layout.width, height: BOX_HEIGHT });
  const at = photo && box.width ? zoneFrameOf({ corners: props.layer.corners, photo, box, zoom: zoom.zoom }) : null;
  const corners = at && photo ? layerCornersOn(props.layer.corners, photo, at) : [];
  const lines = zoneStampLines(props.layer);
  // José 23/12: the pills never sit on the panel; its box is measured, since its lines wrap.
  const [panel, setPanel] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const stamp = { x: 0, y: box.height - STAMP_HEIGHT, width: box.width, height: STAMP_HEIGHT };
  const zoomButton = { x: box.width - ZOOM_SIZE - 12, y: box.height - ZOOM_SIZE - 12, width: ZOOM_SIZE + 12, height: ZOOM_SIZE + 12 };
  const labels = props.layer.showMeasures && corners.length ? layoutZoneLabels({ corners, texts: props.layer.texts, frame: box, fontPx: PILL_FONT, avoid: [stamp, zoomButton, ...(lines.length ? [panel] : [])] }) : [];
  const ring = corners.map((p) => `${p.x},${p.y}`).join(' ');
  const near = zoom.zoom > 0.5;
  return (
    <View testID={props.testID ?? 'foto-zona-capa'} onLayout={onLayout} style={{ height: BOX_HEIGHT }} className="overflow-hidden rounded-xl bg-black">
      {at && photo ? <Image source={{ uri: props.uri }} style={{ position: 'absolute', left: at.ox, top: at.oy, width: photo.width * at.scale, height: photo.height * at.scale }} /> : null}
      {corners.length ? (
        <Svg pointerEvents="none" width={box.width} height={box.height} style={{ position: 'absolute', left: 0, top: 0 }}>
          <Polygon points={ring} fill="none" stroke="black" strokeOpacity={0.5} strokeWidth={4.6} strokeLinejoin="round" />
          <Polygon testID="contorno-zona" points={ring} fill="none" stroke={LAYER_COLOR} strokeWidth={2.2} strokeLinejoin="round" />
          {labels.filter((label) => label.leader).map((label) => (
            <Line key={`l${label.text}`} x1={label.anchor.x} y1={label.anchor.y} x2={label.end.x} y2={label.end.y} stroke="white" strokeWidth={1} />
          ))}
          {corners.map((p, index) => <Circle key={`c${index}`} cx={p.x} cy={p.y} r={3.3} fill="white" stroke={LAYER_COLOR} strokeWidth={1.5} />)}
          {labels.map((label) => <Pill key={label.text} text={label.text} box={label.box} />)}
        </Svg>
      ) : null}
      <ZonePanel lines={lines} onBox={setPanel} />
      <ZoneStamp place={props.place} />
      <Pressable testID="acercar-zona" onPress={zoom.toggle} accessibilityLabel={near ? 'Ver la foto completa' : 'Acercar a la zona'} style={{ width: ZOOM_SIZE, height: ZOOM_SIZE }} className="absolute bottom-2 right-2 items-center justify-center rounded-full bg-black/60">
        {near ? <Maximize2 size={18} color="white" /> : <Minimize2 size={18} color="white" />}
      </Pressable>
    </View>
  );
}

function Pill({ text, box }: { text: string; box: { x: number; y: number; width: number; height: number } }) {
  return (
    <>
      <Rect x={box.x} y={box.y} width={box.width} height={box.height} rx={box.height / 2} fill="#101012" fillOpacity={0.84} stroke="white" strokeOpacity={0.85} strokeWidth={0.7} />
      <SvgText x={box.x + box.width / 2} y={box.y + box.height / 2 + PILL_FONT * 0.36} fill="white" fontSize={PILL_FONT} fontWeight="800" textAnchor="middle">{text}</SvgText>
    </>
  );
}

/**
 * José 23/12 («todo ese resumen debería verse en la misma foto»): the figures at the top left inside the
 * photo, as Portal and the server draw them; the coordinates under them while their switch is on.
 */
function ZonePanel({ lines, onBox }: { lines: readonly string[]; onBox: (box: { x: number; y: number; width: number; height: number }) => void }) {
  if (!lines.length) return null;
  const measured = (event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    onBox({ x: 0, y: 0, width: x + width + 6, height: y + height + 6 });
  };
  return (
    <View pointerEvents="none" testID="resumen-zona" onLayout={measured} className="absolute left-2 top-2 max-w-[78%] gap-0.5 rounded-lg bg-black/70 px-2.5 py-1.5">
      {lines.map((line, index) => (
        <View key={line} className="flex-row items-start gap-1">
          {index > 0 ? <MapPin size={11} color="white" style={{ marginTop: 2 }} /> : null}
          <Text className="flex-shrink text-[11.5px] font-bold" style={{ color: index === 0 ? PANEL_FIGURES : 'white', fontVariant: ['tabular-nums'] }}>{line}</Text>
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

/** «Mostrar medidas» and «Coordenadas» (José 22/12): what the photo, the report and the PDF show. */
export function LayerSwitches({ flags, onChange }: { flags: ZoneLayerFlags; onChange: (flags: ZoneLayerFlags) => void }) {
  const colors = useColores();
  const rows = [
    { key: 'showMeasures' as const, label: 'Mostrar medidas', testID: 'mostrar-medidas', icon: <Ruler size={18} color={colors.primary} /> },
    { key: 'showCoords' as const, label: 'Coordenadas', testID: 'mostrar-coordenadas', icon: <MapPin size={18} color={colors.primary} /> },
  ];
  return (
    <View className="gap-2">
      {rows.map((row) => (
        <View key={row.key} className="min-h-[48px] flex-row items-center gap-2.5 rounded-xl border border-outline/20 px-3">
          {row.icon}
          <Text className="flex-1 text-[14px] font-semibold text-on-surface">{row.label}</Text>
          <Interruptor testID={row.testID} value={flags[row.key]} onValueChange={(value) => onChange({ ...flags, [row.key]: value })} />
        </View>
      ))}
      <View className="flex-row items-center gap-1.5"><Crosshair size={13} color={colors['on-surface-variant']} /><Text className="flex-1 text-[12px] text-on-surface-variant">La foto se guarda limpia. El contorno siempre se ve; los metros y las coordenadas se prenden o apagan aquí, en el informe y en el PDF.</Text></View>
    </View>
  );
}

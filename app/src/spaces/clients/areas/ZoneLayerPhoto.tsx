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
const ZOOM_MS = 320;
const ZOOM_BUTTON = { x: 0, y: 0, width: 150, height: 48 };
/** The stamp's lines at the bottom: what the switches add, kept clear of the pills. */
const STAMP_LINE = 16;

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
 * each side's meters sit outside the zone with a leader line («Mostrar medidas»); the coordinates
 * and the figures go at the bottom, as the server will burn them. A tap opens on the zone or the whole.
 */
export function ZoneLayerPhoto(props: Props) {
  const [box, setBox] = useState({ width: 0, height: BOX_HEIGHT });
  const photo = usePhotoSize(props.uri, props.photoSize);
  const zoom = useZoom(1);
  const onLayout = (event: LayoutChangeEvent) => setBox({ width: event.nativeEvent.layout.width, height: BOX_HEIGHT });
  const at = photo && box.width ? zoneFrameOf({ corners: props.layer.corners, photo, box, zoom: zoom.zoom }) : null;
  const corners = at && photo ? layerCornersOn(props.layer.corners, photo, at) : [];
  const lines = zoneStampLines(props.layer);
  const stamp = { x: 0, y: box.height - (lines.length + (props.place ? 1 : 0)) * STAMP_LINE - 16, width: box.width * 0.9, height: box.height };
  const labels = props.layer.showMeasures && corners.length ? layoutZoneLabels({ corners, texts: props.layer.texts, frame: box, fontPx: PILL_FONT, avoid: [stamp, ZOOM_BUTTON] }) : [];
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
      <ZoneStamp place={props.place} lines={lines} />
      <Pressable testID="acercar-zona" onPress={zoom.toggle} accessibilityLabel={near ? 'Ver la foto completa' : 'Acercar a la zona'} className="absolute left-2 top-2 h-10 flex-row items-center gap-1.5 rounded-full bg-black/60 px-3">
        {near ? <Maximize2 size={16} color="white" /> : <Minimize2 size={16} color="white" />}
        <Text className="text-[12px] font-bold text-white">{near ? 'Ver foto completa' : 'Acercar a la zona'}</Text>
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

/** The bottom lines as the stamp will carry them: the place, then the coordinates and the figures by their switches. */
function ZoneStamp({ place, lines }: { place?: string | null; lines: readonly string[] }) {
  if (!place && !lines.length) return null;
  return (
    <View pointerEvents="none" testID="sello-zona" className="absolute inset-x-0 bottom-0 gap-0.5 bg-black/45 px-3 pb-2 pt-1.5">
      {place ? <Text className="text-[12px] font-bold text-white" numberOfLines={1}>{place}</Text> : null}
      {lines.map((line) => <Text key={line} className="text-[11.5px] font-semibold text-white" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1}>{line}</Text>)}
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

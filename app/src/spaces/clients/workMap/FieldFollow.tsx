import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Pressable, Text, View, type NativeSyntheticEvent } from 'react-native';
import { GeoJSONSource, Layer, type CameraRef, type ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import { accuracyRingCollection, followAfter, followWaitText, headingConeCollection, MY_ACCURACY_FILL_PAINT, MY_HEADING_FILL_PAINT, placeOnPlan, planPlaceText, type FollowMode, type PlanPlace, type WorkMapStreet } from '@lilachat/shared';
import { useFollowMe, type FollowFix } from './useFollowMe';
import { MAP_SHADOW } from './MapFloating';

/** Close enough to see which side of the road she walks on. */
const FOLLOW_ZOOM = 17.5;
const FIRST_MOVE_MS = 600;
const STEP_MOVE_MS = 400;

/** The chip's words: while there is no fix yet (and why, after a while), the phone refused the location, or where she is. */
function chipTextOf(live: { denied: boolean; fix: FollowFix | null; slow: boolean; off: boolean }, place: PlanPlace | null): { title: string; detail: string | null; retry: boolean } {
  const waiting = followWaitText({ denied: live.denied, hasFix: Boolean(live.fix), slow: live.slow, off: live.off });
  if (waiting || !live.fix) return waiting ?? { title: 'Buscando tu ubicación…', detail: null, retry: false };
  return { ...planPlaceText(place ?? { kind: 'none' }, live.fix.accuracyM, live.fix.coarse), retry: false };
}

/**
 * «Seguirme» (José 30/12): the dot follows her walk with its ±N m and her heading, the camera stays on her until she
 * pans the map herself, and a chip says where she is on the plan («Tramo 3 · 1+326 · a 2 m del eje»).
 */
export function useFieldFollow(props: { enabled: boolean; streets?: readonly WorkMapStreet[]; camera: RefObject<CameraRef | null>; /** «Recorrido» opens following her (José 30/12). */ startFollowing?: boolean }) {
  const [mode, setMode] = useState<FollowMode>(props.startFollowing ? 'follow' : 'off');
  const live = useFollowMe(props.enabled && mode !== 'off');
  const named = useRef<string | null>(null);
  const firstMove = useRef(true);
  const place = useMemo(() => (live.fix && props.streets ? placeOnPlan(props.streets, live.fix.point, named.current) : null), [live.fix, props.streets]);
  useEffect(() => {
    named.current = place && place.kind !== 'none' ? place.streetId : null;
  }, [place]);
  const { camera } = props;
  useEffect(() => {
    if (mode !== 'follow' || !live.fix) return;
    const center: [number, number] = [live.fix.point.lng, live.fix.point.lat];
    camera.current?.easeTo(firstMove.current ? { center, zoom: FOLLOW_ZOOM, duration: FIRST_MOVE_MS } : { center, duration: STEP_MOVE_MS });
    firstMove.current = false;
  }, [mode, live.fix, camera]);
  const tap = () => {
    firstMove.current = true;
    setMode((now) => followAfter(now, 'tap'));
  };
  // Only her own finger lets go: the camera's own moves (following, the zoom buttons) keep following.
  const onRegionWillChange = (event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    if (event.nativeEvent.userInteraction) setMode((now) => followAfter(now, 'pan'));
  };
  const on = props.enabled && mode !== 'off';
  const text = chipTextOf(live, place);
  const chip = on ? <WhereChip title={text.title} detail={text.detail} far={place?.kind === 'far'} onRetry={text.retry ? live.retry : undefined} /> : null;
  return { mode, denied: live.denied, fix: on ? live.fix : null, tap, onRegionWillChange: props.enabled ? onRegionWillChange : undefined, chip };
}

/** The ±N m ring and the heading beam under the blue dot; always mounted with the same ids, empty when off. */
export function FollowLayers(props: { fix: FollowFix | null }) {
  const point = props.fix?.point ?? null;
  return (
    <>
      <GeoJSONSource id="work-map-me-accuracy" data={accuracyRingCollection(point, props.fix?.accuracyM)}>
        <Layer id="work-map-me-accuracy-fill" type="fill" paint={MY_ACCURACY_FILL_PAINT as never} />
      </GeoJSONSource>
      <GeoJSONSource id="work-map-me-heading" data={headingConeCollection(point, props.fix?.headingDeg)}>
        <Layer id="work-map-me-heading-fill" type="fill" paint={MY_HEADING_FILL_PAINT as never} />
      </GeoJSONSource>
    </>
  );
}

/** Over the foot of the map, left of the zoom: where she is in plan terms. */
function WhereChip(props: { title: string; detail: string | null; far: boolean; onRetry?: () => void }) {
  return (
    <View pointerEvents={props.onRetry ? 'box-none' : 'none'} testID="mapa-donde-estoy" className={`max-w-full rounded-xl border bg-surface px-3 py-2 ${props.far || props.onRetry ? 'border-error/40' : 'border-primary/30'}`} style={MAP_SHADOW}>
      <Text testID="mapa-donde-titulo" className="text-[15px] font-bold text-on-surface" numberOfLines={2}>{props.title}</Text>
      {props.detail ? <Text testID="mapa-donde-detalle" className="mt-0.5 text-[12px] text-on-surface-variant" numberOfLines={3}>{props.detail}</Text> : null}
      {props.onRetry ? <Pressable testID="mapa-gps-reintentar" accessibilityRole="button" onPress={props.onRetry} className="mt-2 min-h-[44px] items-center justify-center self-start rounded-full bg-primary px-5"><Text className="text-[14px] font-bold text-on-primary">Reintentar</Text></Pressable> : null}
    </View>
  );
}

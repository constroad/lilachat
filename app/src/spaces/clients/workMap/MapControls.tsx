import { useEffect, useState, type RefObject } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LocateFixed, LocateOff, Minus, Plus } from 'lucide-react-native';
import * as Location from 'expo-location';
import type { CameraRef, MapRef } from '@maplibre/maplibre-react-native';
import { useCurrentLocation } from '../../../chat/location/useCurrentLocation';
import { useColores } from '../../../ui/tema';
import { locateIconFor, type FollowMode, type LocatedPoint, type LocatePermission } from '@lilachat/shared';

/** Street level is enough to tell one side of the road from the other; past it the tiles run out. */
const ZOOM_MIN = 3;
const ZOOM_MAX = 19;
const ZOOM_STEP_MS = 200;
const LOCATE_ZOOM = 17;
const CONTROLS_BOTTOM = 16;
const BUTTON = 'h-11 w-11 items-center justify-center bg-surface';
/** Without `bg-surface`: following paints it `bg-primary`, and both classes left it white with a white icon (APK E2E 30/12). */
const FOLLOW_BUTTON = 'h-11 w-11 items-center justify-center';
/** Design ma02: «Mi ubicación» alone on a white card at the top right of the marking map. */
const LOCATE_CARD = 'absolute right-3 top-3 h-12 w-12 items-center justify-center rounded-xl border border-outline/25 bg-surface shadow-sm';

const zoomWithin = (zoom: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));

/** The location permission as the phone has it, read without asking; then what the last tap found (José 01/12). */
function useLocatePermission(current: ReturnType<typeof useCurrentLocation>['current'], locating: boolean): LocatePermission {
  const [permission, setPermission] = useState<LocatePermission>('unknown');
  useEffect(() => {
    let alive = true;
    void Location.getForegroundPermissionsAsync().then((answer) => {
      if (alive) setPermission(answer.status === 'granted' ? 'granted' : answer.status === 'denied' ? 'denied' : 'prompt');
    }).catch((failure: Error) => console.warn('work map: location permission unread', failure.name));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!locating) return;
    if (current.state === 'denied') setPermission('denied');
    if (current.state === 'ready') setPermission('granted');
  }, [locating, current]);
  return permission;
}

/**
 * Design o-01 and o-02: zoom in, zoom out and «mi ubicación» over the map (side-by-side audit 07/11:
 * the APK had none). The location is asked only when the person taps it, and only while in use.
 */
/** `bottomInset` lifts the buttons over the system bar on a full-screen map (APK brush map, 08/11). */
/** «Seguirme» (José 30/12): the same button follows her walk instead of taking one reading. */
export type FollowControl = { mode: FollowMode; denied: boolean; onTap: () => void };

function FollowButton(props: { follow: FollowControl }) {
  const colors = useColores();
  const { mode, denied } = props.follow;
  const following = mode === 'follow';
  const label = following ? 'Dejar de seguirme' : 'Seguirme';
  return (
    <Pressable testID="mapa-seguirme" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: mode !== 'off' }} onPress={props.follow.onTap} className={`${FOLLOW_BUTTON} rounded-xl border ${following ? 'border-primary bg-primary' : mode === 'loose' ? 'border-primary/60 bg-surface' : 'border-outline/20 bg-surface'}`}>
      {denied ? <LocateOff size={18} color={colors.error} /> : following ? <LocateFixed size={18} color={colors['on-primary']} /> : <LocateFixed size={18} color={colors.primary} />}
    </Pressable>
  );
}

export function MapControls(props: { map: RefObject<MapRef | null>; camera: RefObject<CameraRef | null>; bottomInset?: number; /** The surface draws the dot where the phone is. */ onLocated?: (point: LocatedPoint) => void; /** ma02: «Mi ubicación» on its card at the top right, the zoom stays at the foot. */ locateTop?: boolean; /** The work map in the field: «Seguirme» in place of the one reading. */ follow?: FollowControl }) {
  const colors = useColores();
  const [locating, setLocating] = useState(false);
  const { current } = useCurrentLocation(locating);
  const crossed = locateIconFor(useLocatePermission(current, locating)) === 'crossed';
  useEffect(() => {
    if (!locating || current.state === 'locating') return;
    if (current.state === 'ready') {
      props.camera.current?.easeTo({ center: [current.location.lng, current.location.lat], zoom: LOCATE_ZOOM, duration: ZOOM_STEP_MS });
      props.onLocated?.({ lat: current.location.lat, lng: current.location.lng });
    }
    setLocating(false);
  }, [locating, current, props.camera, props.onLocated]);
  const zoomBy = async (step: number) => {
    const map = props.map.current;
    if (!map) return;
    const view = await Promise.all([map.getCenter(), map.getZoom()]).catch((failure: Error) => {
      console.warn('work map: zoom unread', failure.name);
      return null;
    });
    if (view) props.camera.current?.easeTo({ center: view[0], zoom: zoomWithin(view[1] + step), duration: ZOOM_STEP_MS });
  };
  const locate = (
    <Pressable testID="mapa-ubicarme" accessibilityLabel="Mi ubicación" onPress={() => setLocating(true)} className={props.locateTop ? LOCATE_CARD : `${BUTTON} rounded-xl border border-outline/20`}>
      {locating ? <Text className="text-[11px] text-on-surface-variant">…</Text> : crossed ? <LocateOff size={props.locateTop ? 22 : 18} color={colors.error} /> : <LocateFixed size={props.locateTop ? 22 : 18} color={props.locateTop ? colors['on-surface'] : colors.primary} />}
    </Pressable>
  );
  return (
    <>
      <View pointerEvents="box-none" className="absolute right-3 gap-2" style={{ bottom: CONTROLS_BOTTOM + (props.bottomInset ?? 0) }}>
        <View className="overflow-hidden rounded-xl border border-outline/20">
          <Pressable testID="mapa-acercar" accessibilityLabel="Acercar" onPress={() => void zoomBy(1)} className={`${BUTTON} border-b border-outline/15`}><Plus size={18} color={colors['on-surface']} /></Pressable>
          <Pressable testID="mapa-alejar" accessibilityLabel="Alejar" onPress={() => void zoomBy(-1)} className={BUTTON}><Minus size={18} color={colors['on-surface']} /></Pressable>
        </View>
        {props.follow ? <FollowButton follow={props.follow} /> : props.locateTop ? null : locate}
      </View>
      {props.locateTop && !props.follow ? locate : null}
    </>
  );
}

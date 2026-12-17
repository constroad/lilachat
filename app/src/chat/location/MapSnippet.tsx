import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Path } from 'react-native-svg';
import { DARK_MAP, MAP_PIN, mapTilesFor, type SharedLocation } from '@lilachat/shared';
import { useColores, useTema } from '../../ui/tema';

/** OpenStreetMap asks every app to say who it is; a generic client gets blocked. */
const TILE_HEADERS = { 'User-Agent': 'Obrix (https://obrix.constroad.com)' };
const DARK_TILES = [{ invert: DARK_MAP.invert }, { hueRotate: `${DARK_MAP.hueRotateDeg}deg` }, { brightness: DARK_MAP.brightness }, { contrast: DARK_MAP.contrast }, { saturate: DARK_MAP.saturate }];

/**
 * A small still map of a point (pending 11): the OpenStreetMap tiles around
 * it, the prototype's red pin on the point and, when known, the accuracy circle. Dark in dark mode. No map SDK
 * and no paid service; the attribution OpenStreetMap asks for goes in a corner.
 */
export function MapSnippet(props: { location: SharedLocation; width: number; height: number; zoom?: number; testID?: string }) {
  const colors = useColores();
  const { oscuro } = useTema();
  const map = mapTilesFor(props.location, { width: props.width, height: props.height }, props.zoom);
  const radius = Math.min(map.accuracyRadius, Math.max(props.width, props.height));
  return (
    <View testID={props.testID} className="overflow-hidden bg-surface-variant" style={{ width: props.width, height: props.height }}>
      <View style={[StyleSheet.absoluteFill, oscuro ? { filter: DARK_TILES } : null]}>
        {map.tiles.map((tile) => (
          <Image key={tile.url} source={{ uri: tile.url, headers: TILE_HEADERS }} recyclingKey={tile.url} transition={120} style={{ position: 'absolute', left: tile.left, top: tile.top, width: 256, height: 256 }} />
        ))}
      </View>
      {radius > 6 ? (
        <View pointerEvents="none" className="absolute rounded-full border border-primary/60 bg-primary/15" style={{ left: map.pin.left - radius, top: map.pin.top - radius, width: radius * 2, height: radius * 2 }} />
      ) : null}
      <View pointerEvents="none" className="absolute" style={{ left: map.pin.left - MAP_PIN.width / 2, top: map.pin.top - MAP_PIN.height }}>
        <Svg width={MAP_PIN.width} height={MAP_PIN.height} viewBox={MAP_PIN.viewBox}>
          <Path d={MAP_PIN.path} fill={colors['call-end']} />
          <Circle {...MAP_PIN.dot} fill="white" />
        </Svg>
      </View>
      <Text className="absolute bottom-0 right-0 bg-surface/80 px-1 text-[9px] text-on-surface-variant">© OpenStreetMap</Text>
    </View>
  );
}

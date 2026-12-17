import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { WifiOff } from 'lucide-react-native';
import { LIVE_KEEPALIVE_MS, LOCATION_CARD, formatClock, liveStaleCaption, liveState, locationCardWords, locationMapLink, locationWazeLink, type LiveLocation } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { MapSnippet } from './MapSnippet';
import { LiveMapScreen } from './LiveMapScreen';
import { stopLiveSharing } from './liveLocationTask';

/**
 * «Now» while a live location lasts: once a keep-alive, so «Sin señal desde»
 * shows when the points stop (pending 12), and the card turns to «Ya no
 * comparte» by itself when the time runs out.
 */
function useNowUntil(liveUntil: string | undefined): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!liveUntil || new Date(liveUntil).getTime() <= Date.now()) return undefined;
    const timer = setInterval(() => setNow(new Date()), LIVE_KEEPALIVE_MS);
    return () => clearInterval(timer);
  }, [liveUntil]);
  return now;
}

/** `mine` = I sent it, so I can stop it. */
type Props = {
  location: LiveLocation;
  mine: boolean;
  live?: { jwt: string; chatId: string; seq: number };
  /** The time and ticks, at the right of the row: the card has no bubble to carry them. */
  time?: ReactNode;
  /** The row's selection: a long press selects (E2E 28/10: it opened Maps), and while selecting a tap does too. */
  selecting?: boolean;
  onSelect?: () => void;
};

/**
 * A location shared in the chat (José 17/12, prototype `out_o9/v5`): a card of its own, mine or the
 * other's, with the map from edge to edge, what it is beside the time, and «Maps» and «Waze» in one
 * row. A live one says until when it follows the phone, and its author can stop it.
 */
export function LocationCard(props: Props) {
  const now = useNowUntil(props.location.endedAt ? undefined : props.location.liveUntil);
  const [mapOpen, setMapOpen] = useState(false);
  const selects = props.selecting && props.onSelect;
  const words = locationCardWords(props.location, now, formatClock);
  const onPress = (action: () => void) => () => (selects ? props.onSelect!() : action());
  const canStop = props.mine && props.live && liveState(props.location, now) === 'live';
  return (
    <View testID="tarjeta-ubicacion" className="overflow-hidden bg-surface" style={{ width: LOCATION_CARD.width, borderRadius: LOCATION_CARD.radius }}>
      <LiveMapScreen visible={mapOpen} location={props.location} now={now} clock={formatClock} onClose={() => setMapOpen(false)} />
      {/* Pending 12: the map itself opens inside the app; «Abrir en Maps» hands over to Maps. */}
      <Pressable testID="btn-ver-mapa" onPress={onPress(() => setMapOpen(true))} onLongPress={props.onSelect} delayLongPress={350} accessibilityLabel="Ver la ubicación en el mapa">
        <MapSnippet location={props.location} width={LOCATION_CARD.width} height={LOCATION_CARD.mapHeight} testID="mapa-ubicacion" />
      </Pressable>
      <View className="px-3 pt-[9px]">
        <Text className="text-[14px] font-bold text-on-surface" numberOfLines={2}>{words.title}</Text>
      </View>
      {/* The time beside the second line: at its side, «Ubicación en tiempo real» broke in two. */}
      <View className="flex-row items-end gap-2.5 px-3 pb-[9px]">
        <View className="min-w-0 flex-1">
          {words.line ? <Text testID="detalle-ubicacion" className="text-[12px] text-on-surface-variant" numberOfLines={2}>{words.line}</Text> : null}
          <SignalLost location={props.location} now={now} />
        </View>
        {props.time}
      </View>
      <View className="flex-row gap-1.5 px-3 pb-2.5">
        <OpenWith testID="btn-abrir-mapa" label="Abrir en Maps" onPress={onPress(() => void Linking.openURL(locationMapLink(props.location)))} onLongPress={props.onSelect} />
        <OpenWith testID="btn-abrir-waze" label="Abrir en Waze" onPress={onPress(() => void Linking.openURL(locationWazeLink(props.location)))} onLongPress={props.onSelect} />
      </View>
      {canStop ? <StopSharing {...props.live!} /> : null}
    </View>
  );
}

/** «Sin señal desde 9:00»: the phone that shares stopped sending its place. */
function SignalLost({ location, now }: { location: LiveLocation; now: Date }) {
  const colors = useColores();
  const stale = liveStaleCaption(location, now, formatClock);
  if (!stale) return null;
  return (
    <View className="flex-row items-center gap-1">
      <WifiOff size={13} color={colors.error} />
      <Text testID="sin-senal" className="text-[12px] text-error">{stale}</Text>
    </View>
  );
}

/** The prototype's `.fc` pill: 34 high, its touch area grown to 46. */
function OpenWith(props: { testID: string; label: string; onPress: () => void; onLongPress?: () => void }) {
  return (
    <Pressable testID={props.testID} accessibilityRole="button" onPress={props.onPress} onLongPress={props.onLongPress} delayLongPress={350} hitSlop={{ top: 6, bottom: 6 }} className="h-[34px] flex-1 items-center justify-center rounded-full border border-outline/20 active:bg-background">
      <Text className="text-[13px] font-bold text-on-surface" numberOfLines={1}>{props.label}</Text>
    </Pressable>
  );
}

function StopSharing({ jwt, chatId, seq }: { jwt: string; chatId: string; seq: number }) {
  const colors = useColores();
  const [stopping, setStopping] = useState(false);
  const stop = async () => {
    setStopping(true);
    await stopLiveSharing(jwt, chatId, seq);
    setStopping(false);
  };
  return (
    <Pressable testID="btn-dejar-de-compartir" accessibilityRole="button" disabled={stopping} onPress={() => void stop()} className="h-11 flex-row items-center justify-center gap-2 pb-1">
      {stopping ? <ActivityIndicator size="small" color={colors.primary} /> : null}
      <Text className="text-[14px] font-bold text-primary">Dejar de compartir</Text>
    </Pressable>
  );
}

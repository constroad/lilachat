import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { accuracyLabel, LIVE_LOCATION_MINUTES, type LiveLocationMinutes, type SharedLocation } from '@lilachat/shared';
import { Sheet, sheetWidthIn } from '../../ui/Sheet';
import { ChoicePills, Cta, type Choice } from '../../ui/form/FormActions';
import { useColores } from '../../ui/tema';
import { MapSnippet } from './MapSnippet';
import { useCurrentLocation } from './useCurrentLocation';

const SHEET_PADDING = 12;
const MAP_HEIGHT = 180;
const LIVE_LABELS: Record<LiveLocationMinutes, string> = { 15: '15 min', 60: '1 hora', 480: '8 horas' };
const LIVE_CHOICES: Choice<LiveLocationMinutes>[] = LIVE_LOCATION_MINUTES.map((minutes) => ({ key: minutes, label: LIVE_LABELS[minutes], testID: `btn-tiempo-real-${minutes}`, accessibilityLabel: `Compartir en tiempo real por ${LIVE_LABELS[minutes]}` }));
const WAITING = {
  locating: 'Buscando tu ubicación…',
  denied: 'Permite la ubicación para compartirla en el chat.',
  error: 'No se pudo obtener tu ubicación. Revisa que la ubicación del teléfono esté encendida.',
} as const;

/**
 * «Ubicación» in the clip (pending 11, design `r152-ubicacion`): the phone's
 * current location on a small map with its accuracy, and «Enviar ubicación».
 * «En tiempo real» for 15 min, 1 h or 8 h: the card follows the phone. In One UI's pieces since 17/12.
 */
export function ShareLocationSheet(props: { visible: boolean; onClose: () => void; onSend: (location: SharedLocation, liveMinutes?: LiveLocationMinutes) => Promise<boolean> }) {
  const { width } = useWindowDimensions();
  const { current, retry } = useCurrentLocation(props.visible);
  const [sending, setSending] = useState(false);
  const mapWidth = sheetWidthIn(width) - SHEET_PADDING * 2;
  const send = async (location: SharedLocation, liveMinutes?: LiveLocationMinutes) => {
    setSending(true);
    const sent = await props.onSend(location, liveMinutes);
    setSending(false);
    if (sent) props.onClose();
  };
  const off = current.state !== 'ready' || sending;
  return (
    <Sheet visible={props.visible} onClose={props.onClose} testID="hoja-ubicacion" tone="background" className="px-3" bottomRoom={14}>
      <Text className="mb-3 mt-2 px-2 text-[18px] font-extrabold text-on-surface">Enviar ubicación</Text>
      <View className="overflow-hidden rounded-[22px] bg-surface" style={{ width: mapWidth }}>
        {current.state === 'ready' ? (
          <>
            <MapSnippet location={current.location} width={mapWidth} height={MAP_HEIGHT} testID="mapa-ubicacion-actual" />
            <View className="px-4 py-3">
              <Text className="text-[14px] font-bold text-on-surface">Tu ubicación actual</Text>
              {current.location.accuracy !== undefined ? <Text className="text-[12px] text-on-surface-variant">{accuracyLabel(current.location.accuracy)}</Text> : null}
            </View>
          </>
        ) : (
          <Waiting state={current.state} onRetry={retry} />
        )}
      </View>
      <Text className="mb-2 mt-4 px-2 text-[14px] font-bold text-on-surface">Compartir en tiempo real</Text>
      <ChoicePills grows on="ground" disabled={off} choices={LIVE_CHOICES} selected={[]} onPress={(minutes) => current.state === 'ready' && void send(current.location, minutes)} />
      <Cta testID="btn-enviar-ubicacion" label="Enviar ubicación" className="mt-4" disabled={current.state !== 'ready'} busy={sending} onPress={() => current.state === 'ready' && void send(current.location)} />
    </Sheet>
  );
}

/** Each state says what is going on: looking, no permission, no fix. */
function Waiting({ state, onRetry }: { state: 'locating' | 'denied' | 'error'; onRetry: () => void }) {
  const colors = useColores();
  const denied = state === 'denied';
  return (
    <View className="items-center justify-center gap-3 px-6" style={{ height: MAP_HEIGHT }}>
      {state === 'locating' ? <ActivityIndicator color={colors.primary} /> : null}
      <Text testID="estado-ubicacion" className="text-center text-[14px] text-on-surface">{WAITING[state]}</Text>
      {state === 'locating' ? null : (
        <Pressable testID={denied ? 'btn-ajustes-ubicacion' : 'btn-reintentar-ubicacion'} accessibilityRole="button" onPress={denied ? () => void Linking.openSettings() : onRetry} className="h-11 items-center justify-center rounded-full bg-background px-5">
          <Text className="text-[14px] font-bold text-on-surface">{denied ? 'Abrir ajustes' : 'Reintentar'}</Text>
        </Pressable>
      )}
    </View>
  );
}

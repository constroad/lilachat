import { Pressable, Text, View } from 'react-native';
import { offlineAreaLabel, offlinePackText, type OfflineBounds, type OfflinePackState } from '@lilachat/shared';
import { Sheet } from '../../../ui/Sheet';
import { SheetTitle } from '../../../ui/SheetMenu';

const BUTTON = 'min-h-[52px] items-center justify-center rounded-xl px-4';

/**
 * «Bajar mapa para usar sin señal» (José 30/12): the base map of the work's zone kept on the phone, with its progress
 * and size, ready or not, and «Borrar». The tramos, stations and drawings are kept on their own each time the map opens.
 */
export function OfflineMapSheet(props: { open: boolean; onClose: () => void; area: OfflineBounds | null; state: OfflinePackState; onDownload: () => void; onRemove: () => void }) {
  const { state, area } = props;
  const text = offlinePackText(state);
  const percent = state.kind === 'downloading' ? Math.max(2, Math.min(100, state.percent)) : 0;
  return (
    <Sheet visible={props.open} onClose={props.onClose} testID="mapa-sin-senal-hoja" className="px-4 pb-2 pt-2">
      <SheetTitle onClose={props.onClose} closeTestID="mapa-sin-senal-cerrar">Mapa sin señal</SheetTitle>
      <View className="gap-3">
        <View className="gap-1">
          <Text testID="mapa-sin-senal-estado" className="text-[17px] font-bold text-on-surface">{text.title}</Text>
          <Text testID="mapa-sin-senal-detalle" className="text-[14px] text-on-surface-variant">{text.detail}</Text>
        </View>
        {state.kind === 'downloading' ? (
          <View className="h-2 overflow-hidden rounded-full bg-surface-variant">
            <View className="h-2 rounded-full bg-primary" style={{ width: `${percent}%` }} />
          </View>
        ) : null}
        <Text className="text-[13px] text-on-surface-variant">
          {area ? `Zona de ${offlineAreaLabel(area)} alrededor de la obra. Los tramos, las progresivas y los dibujos se guardan solos cada vez que abres el mapa.` : 'Primero dibuja los tramos de la obra: el mapa se baja alrededor de ellos.'}
        </Text>
        {area && (state.kind === 'none' || state.kind === 'failed') ? (
          <Pressable testID="mapa-sin-senal-bajar" accessibilityRole="button" onPress={props.onDownload} className={`${BUTTON} bg-primary`}>
            <Text className="text-[16px] font-semibold text-on-primary">{state.kind === 'failed' ? 'Reintentar' : 'Bajar mapa'}</Text>
          </Pressable>
        ) : null}
        {state.kind === 'ready' ? (
          <Pressable testID="mapa-sin-senal-borrar" accessibilityRole="button" onPress={props.onRemove} className={`${BUTTON} border border-error/40`}>
            <Text className="text-[16px] font-semibold text-error">Borrar mapa guardado</Text>
          </Pressable>
        ) : null}
      </View>
    </Sheet>
  );
}

import { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Modal } from '../ui/Modal';
import { sheetWidthIn } from '../ui/Sheet';
import { useColores } from '../ui/tema';
import { useMargenes } from '../ui/useMargenes';
import { fileOpening, OPENING_SHOW_AFTER_MS } from './fileOpening';

const PERCENT = 100;

/**
 * The file «Abrir» or «Compartir» is bringing (José 25/12: «demora una vida hasta que sale abrir con alguna app»):
 * its name, how much came and «Cancelar», over any screen or viewer. A copy already on the phone opens before
 * `OPENING_SHOW_AFTER_MS`, and then nothing flashes.
 */
export function FileOpeningHost() {
  const opening = useSyncExternalStore(fileOpening.subscribe, fileOpening.current);
  const [shownId, setShownId] = useState<number | null>(null);
  const colors = useColores();
  const margins = useMargenes();
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (!opening) return setShownId(null);
    const timer = setTimeout(() => setShownId(opening.id), OPENING_SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [opening?.id]);
  const visible = Boolean(opening && shownId === opening.id);
  const percent = opening?.fraction === null || opening?.fraction === undefined ? null : Math.round(opening.fraction * PERCENT);
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => fileOpening.cancelCurrent()}>
      <View className="flex-1 justify-end bg-black/30" style={{ paddingBottom: margins.pie + 16 }}>
        <View testID="abriendo-archivo" className="self-center rounded-[24px] bg-surface px-5 pb-3 pt-4" style={{ width: sheetWidthIn(width) }}>
          <View className="flex-row items-center gap-3">
            <ActivityIndicator color={colors.primary} />
            <View className="min-w-0 flex-1">
              <Text numberOfLines={1} className="text-[15px] font-semibold text-on-surface">{opening?.name ?? ''}</Text>
              <Text testID="abriendo-archivo-avance" className="mt-0.5 text-[13px] text-on-surface-variant">{percent === null ? 'Descargando…' : `Descargando… ${percent} %`}</Text>
            </View>
          </View>
          <View className="mt-3 h-1.5 overflow-hidden rounded-full bg-on-surface/10">
            <View className="h-full rounded-full bg-primary" style={{ width: `${percent ?? 0}%` }} />
          </View>
          <Pressable testID="btn-cancelar-apertura" onPress={() => fileOpening.cancelCurrent()} hitSlop={6} className="mt-2 min-h-[44px] items-center justify-center self-end px-3 active:opacity-60">
            <Text className="text-[14px] font-semibold text-primary">Cancelar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

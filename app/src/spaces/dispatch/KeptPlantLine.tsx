import { Pressable, Text, View } from 'react-native';
import { CloudOff } from 'lucide-react-native';
import { editTitle, keptPlantLine, type DeskState, type DispatchDesk } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

/** Over the day and over a unit: since when the data is, what waits, and what Portal did not take, with its reason (José 17/12). */
export function KeptPlantLine({ desk, state }: { desk: DispatchDesk; state: DeskState }) {
  const colors = useColores();
  const line = keptPlantLine(state.kept);
  const refused = state.kept.edits.filter((one) => one.refused);
  if (!line && !refused.length) return null;
  return (
    <View className="gap-2 px-4 pb-2">
      {line ? (
        <View testID="despachos-sin-senal" accessibilityLiveRegion="polite" className="flex-row items-center gap-2 rounded-[20px] bg-primary/10 px-4 py-2.5">
          <CloudOff size={17} color={colors.primary} />
          <Text className="min-w-0 flex-1 text-[14px] font-semibold text-primary">{line}</Text>
        </View>
      ) : null}
      {refused.map((edit) => (
        <View key={edit.id} testID="cambio-rechazado" className="flex-row items-center gap-3 rounded-[20px] bg-error/10 px-4 py-2">
          <Text className="min-w-0 flex-1 text-[14px] text-error"><Text className="font-bold">{editTitle(edit)}:</Text> no se guardó. {edit.refused}</Text>
          <Pressable testID="descartar-cambio" accessibilityRole="button" onPress={() => void desk.discardEdit(edit.id)} className="min-h-[44px] justify-center"><Text className="text-[14px] font-bold text-error">Entendido</Text></Pressable>
        </View>
      ))}
    </View>
  );
}

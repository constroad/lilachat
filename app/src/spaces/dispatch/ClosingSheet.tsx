import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { closePlantReport, closingFor, closingIsReady, type DispatchDesk, type PlantDispatch } from '@lilachat/shared';
import { loadCredential } from '../../auth/credentialStore';
import { useColores } from '../../ui/tema';
import { CARD, MainButton, MUTED } from './dispatchPieces';
import { DispatchSheet } from './UnitSheets';

const NOTES_MAX = 1000;
const NAME_MAX = 80;
const UNNAMED = 'Tú';
const INPUT = 'min-h-[60px] rounded-[26px] bg-surface px-5 text-[17px] font-semibold text-on-surface';

/** The order's last unit left: its plant report closes (prototype `ipp`). Responsible: who is dispatching, and it can be changed (José 16/12). */
export function ClosingSheet({ desk, dispatch, onClose }: { desk: DispatchDesk; dispatch: PlantDispatch; onClose: () => void }) {
  const colors = useColores();
  const [operator, setOperator] = useState(UNNAMED);
  const [draft, setDraft] = useState(() => closingFor(UNNAMED));
  const [changing, setChanging] = useState(false);
  useEffect(() => {
    void loadCredential().then((credential) => {
      const name = credential?.name?.trim();
      if (!name) return;
      setOperator(name);
      setDraft((before) => (before.responsible === UNNAMED ? { ...before, responsible: name } : before));
    });
  }, []);
  const chip = (label: string, hadNotes: boolean) => {
    const on = draft.hadNotes === hadNotes;
    return <Pressable testID={hadNotes ? 'hubo-observaciones' : 'sin-observaciones'} accessibilityState={{ selected: on }} onPress={() => setDraft({ ...draft, hadNotes })} className={`min-h-[56px] flex-1 items-center justify-center rounded-full px-3 ${on ? 'bg-primary' : 'bg-surface'}`}><Text className={`text-[15px] font-bold ${on ? 'text-on-primary' : 'text-on-surface'}`}>{label}</Text></Pressable>;
  };
  return (
    <DispatchSheet title="Cierre de planta" testID="hoja-cierre" typing onClose={onClose}>
      <View className="gap-3">
        <Text className={`px-2 text-[15px] ${MUTED}`}>Todos los viajes del pedido quedaron completados.</Text>
        {changing
          ? <TextInput testID="responsable" autoFocus accessibilityLabel="Responsable" placeholder="Responsable" placeholderTextColor={colors['on-surface-variant']} autoCapitalize="words" maxLength={NAME_MAX} value={draft.responsible} onChangeText={(responsible) => setDraft({ ...draft, responsible })} className={INPUT} />
          : (
            <View className={`${CARD} min-h-[66px] flex-row items-center px-[18px]`}>
              <View className="min-w-0 flex-1"><Text numberOfLines={1} className="text-[17px] font-bold text-on-surface">{draft.responsible}</Text><Text className={`text-[14px] ${MUTED}`}>Responsable, quien despacha</Text></View>
              <Pressable testID="cambiar-responsable" onPress={() => { setChanging(true); setDraft({ ...draft, responsible: '' }); }} className="min-h-[48px] justify-center"><Text className="text-[15px] font-bold text-primary">Cambiar</Text></Pressable>
            </View>
          )}
        <Text className="px-2 pt-1 text-[15px] font-bold text-on-surface">¿Hubo observaciones?</Text>
        <View className="flex-row gap-2">{chip('Sin observaciones', false)}{chip('Sí hubo', true)}</View>
        {draft.hadNotes ? <TextInput testID="observaciones" autoFocus multiline accessibilityLabel="Observaciones" placeholder="Escribe qué pasó" placeholderTextColor={colors['on-surface-variant']} maxLength={NOTES_MAX} value={draft.notes} onChangeText={(notes) => setDraft({ ...draft, notes })} className={`${INPUT} max-h-[120px] py-4`} /> : null}
        <View className="flex-row"><MainButton testID="guardar-cierre" label="Guardar cierre" disabled={!closingIsReady(draft) || Boolean(desk.state.busy)} onPress={() => void closePlantReport(desk, dispatch.id, draft, operator).then((done) => done && onClose())} /></View>
        <Pressable testID="omitir-cierre" onPress={onClose} className="min-h-[52px] items-center justify-center"><Text className="text-[16px] font-bold text-on-surface">Omitir</Text></Pressable>
      </View>
    </DispatchSheet>
  );
}

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { figureIsLong, temperatureDraft, temperatureRead, temperatureStepped, temperatureTyped, temperatureWords, watchReading, type ThermometerShot } from '@lilachat/shared';
import type { CameraLayout, Insets } from './cameraLayout';
import { CameraPanel, DoneMark, PanelButton } from './CameraPanel';
import type { CameraMeasure } from './cameraTypes';
import { ScanBand } from './ScanBand';
import { FONT_GROWTH, GLASS } from './glass';

const KEYBOARD_AIR = 8;
const ROUND = 'h-14 w-14 items-center justify-center rounded-full bg-white/15';
const FIGURE = { fontVariant: ['tabular-nums' as const], includeFontPadding: false, color: 'white' };

type Props = {
  layout: CameraLayout;
  insets: Insets;
  measure: Pick<CameraMeasure<never>, 'saved' | 'save'>;
  /** The photo just taken, being read; null by hand or over the one Portal already has. */
  shot: ThermometerShot | null;
  backLabel: string;
  onBack: () => void;
  onSaved: () => void;
};

/**
 * The number over its own photo, without leaving the camera (José 17/12). What was read is a proposal: only the person's button saves it.
 */
export function MeasurePanel({ layout, insets, measure, shot, backLabel, onBack, onSaved }: Props) {
  const [draft, setDraft] = useState(() => temperatureDraft(measure.saved, shot ? 'photo' : 'nothing'));
  const [hint, setHint] = useState('');
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const keyboard = useKeyboardState();
  useEffect(() => {
    if (!shot) return;
    return watchReading(shot, { hint: setHint, busy: setReading, read: (value) => setDraft((before) => temperatureRead(before, value)) });
  }, [shot]);
  const { title, button, save } = temperatureWords(draft);
  const keep = async () => {
    setSaving(true);
    const problem = await measure.save(draft, shot).catch(() => 'No se guardó. Inténtalo de nuevo.');
    if (problem === null) return onSaved();
    setHint(problem);
    setSaving(false);
  };
  const raised = keyboard.isVisible ? { ...insets, bottom: Math.max(insets.bottom, keyboard.height + KEYBOARD_AIR) } : insets;
  return (
    <>
      {reading ? <ScanBand /> : null}
      <CameraPanel testID="medida-en-camara" layout={layout} insets={raised}>
        <View className={`gap-2 rounded-[32px] p-3 ${GLASS}`}>
          <View className="flex-row items-center justify-center gap-2">
            {reading ? <ActivityIndicator testID="leyendo-foto" color="white" /> : null}
            <Text testID="aviso-lectura" accessibilityLiveRegion="polite" maxFontSizeMultiplier={FONT_GROWTH} className="shrink text-center text-[15px] font-semibold" style={{ color: 'white' }}>{reading ? 'Leyendo el número…' : hint || title}</Text>
          </View>
          <View className="flex-row items-center justify-between">
            <Pressable testID="temperatura-menos" accessibilityLabel="Bajar un grado" onPress={() => setDraft(temperatureStepped(draft, -1))} className={ROUND}><Minus size={28} color="white" /></Pressable>
            <View className="flex-row items-baseline"><TextInput testID="temperatura" accessibilityLabel="Temperatura en grados" keyboardType="decimal-pad" selectTextOnFocus maxFontSizeMultiplier={1} placeholder={reading ? '···' : '—'} placeholderTextColor="rgba(255, 255, 255, 0.6)" value={draft.typed} onChangeText={(text) => setDraft(temperatureTyped(draft, text))} style={FIGURE} className={`min-w-[96px] p-0 text-center font-extrabold ${layout.landscape || figureIsLong(draft.typed) ? 'text-[38px]' : 'text-[54px]'}`} /><Text maxFontSizeMultiplier={1} className="text-[20px] font-bold" style={{ color: 'white' }}>°C</Text></View>
            <Pressable testID="temperatura-mas" accessibilityLabel="Subir un grado" onPress={() => setDraft(temperatureStepped(draft, 1))} className={ROUND}><Plus size={28} color="white" /></Pressable>
          </View>
        </View>
        <View className={layout.landscape ? 'gap-2' : 'flex-row gap-3'}>
          <PanelButton testID="volver-a-tomar" className={layout.landscape ? '' : 'flex-1'} filled={false} label={backLabel} onPress={onBack} />
          <PanelButton testID="guardar-temperatura" className={layout.landscape ? '' : 'flex-[1.5]'} filled icon={save ? <DoneMark /> : undefined} label={save ? button : reading ? 'Espera o escribe' : 'De 80 a 200 °C'} disabled={!save} busy={saving} onPress={() => void keep()} />
        </View>
      </CameraPanel>
    </>
  );
}

import { Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useColores } from '../../../ui/tema';
import { StepPage } from './StepPage';
import { StepButton, TextLink } from './stepPieces';

/** «Asistencia firmada»: what was saved, in the app's words when it says more, and the next one a tap away. */
export function DonePage(props: { title: string; lines: readonly string[]; /** The app's own line. */ said?: string; /** The big button: another one (a signing), or done. */ main: { label: string; onPress: () => void; busy?: boolean }; other?: { label: string; onPress: () => void; busy?: boolean }; onClose: () => void }) {
  const colors = useColores();
  return (
    <StepPage testID="formulario-listo" title={props.title} bare onBack={props.onClose} onClose={props.onClose} footer={
      <View>
        <StepButton testID="btn-listo-principal" label={props.main.label} busy={props.main.busy} onPress={props.main.onPress} />
        {props.other ? <TextLink testID="btn-listo-otro" label={props.other.label} disabled={props.other.busy} onPress={props.other.onPress} /> : null}
      </View>
    }>
      <View accessibilityLiveRegion="polite" className="flex-1 items-center justify-center gap-3 py-6">
        <View className="h-[76px] w-[76px] items-center justify-center rounded-full bg-burbuja-propia"><Check size={42} color={colors['on-burbuja-propia']} /></View>
        <Text accessibilityRole="header" className="text-center text-[28px] font-extrabold text-on-surface" style={{ letterSpacing: -0.5 }}>{props.title}</Text>
        {props.lines.map((line) => <Text key={line} className="text-center text-[19px] text-on-surface">{line}</Text>)}
        {props.said ? <Text testID="respuesta-de-la-app" className="px-3 text-center text-[16px] text-on-surface-variant">{props.said}</Text> : null}
      </View>
    </StepPage>
  );
}

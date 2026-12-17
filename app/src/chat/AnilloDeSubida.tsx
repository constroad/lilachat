import { useEffect } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { CircleAlert, RotateCw, X } from 'lucide-react-native';
import { MOTION_CURVES, canCallOff, motionDuration, uploadVisual } from '@lilachat/shared';
import { anilloDeSubida } from './progresoDeSubida';

/** The ring and its disc (dp): readable from afar. */
const DIAMETRO = 48;
const GROSOR = 3;
const RADIO = (DIAMETRO - GROSOR) / 2;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

/** Over a picture that failed, so the white words read on any photo. */
const FAILED_SCRIM = 'rgba(0,0,0,0.35)';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const standard = Easing.bezier(...MOTION_CURVES.standard);

/**
 * The ring's arc follows the progress on the UI thread: the upload reports in
 * steps of 4 % (`PASO_VISIBLE`) and the arc glides between them instead of
 * jumping (CHAT-MOTION d).
 */
function ArcoDeProgreso({ fraccion }: { fraccion: number }) {
  const reduced = useReducedMotion();
  const shown = useSharedValue(fraccion);
  useEffect(() => {
    shown.value = withTiming(fraccion, { duration: motionDuration('resize', reduced), easing: standard });
  }, [fraccion, reduced, shown]);
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: CIRCUNFERENCIA * (1 - shown.value) }));
  return (
    <Svg width={DIAMETRO} height={DIAMETRO} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={DIAMETRO / 2} cy={DIAMETRO / 2} r={RADIO} stroke="rgba(255,255,255,0.35)" strokeWidth={GROSOR} fill="none" />
      <AnimatedCircle
        cx={DIAMETRO / 2}
        cy={DIAMETRO / 2}
        r={RADIO}
        stroke="white"
        strokeWidth={GROSOR}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${CIRCUNFERENCIA} ${CIRCUNFERENCIA}`}
        animatedProps={arcProps}
      />
    </Svg>
  );
}

/**
 * What sits over a picture while it uploads (audit 19/10), like WhatsApp: a
 * ring says how much is left, with no percentage written twice. It spins while
 * there is no measure or the server is processing, and says so if it failed.
 * White in both themes, since it sits over a photo.
 *
 * CHAT-MOTION d: the picture under it is half there until it is sent
 * (`UploadedPicture`); a failure adds a dark layer so the white words read and,
 * with `onRetry`, the retry button.
 */
type RingProps = {
  razon: number;
  fallido: boolean;
  textoDelFallo: string;
  onRetry?: () => void;
  /** The × in the middle (17/12), like WhatsApp: only while something is left to send. */
  onCancel?: () => void;
};

export function AnilloDeSubida({ razon, fallido, textoDelFallo, onRetry, onCancel }: RingProps) {
  const { fraccion, girando } = anilloDeSubida(razon);
  const visual = uploadVisual(fallido ? 'failed' : 'sending', fraccion);
  return (
    <View className="absolute inset-0 items-center justify-center" style={fallido ? { backgroundColor: FAILED_SCRIM } : undefined}>
      <View className="items-center justify-center rounded-full" style={{ width: DIAMETRO, height: DIAMETRO, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        {fallido ? <CircleAlert size={26} color="white" /> : girando ? <ActivityIndicator color="white" /> : <ArcoDeProgreso fraccion={fraccion} />}
        {!fallido && onCancel && canCallOff(razon) ? (
          <Pressable testID="cancelar-subida" accessibilityRole="button" accessibilityLabel="Cancelar el envío" onPress={onCancel} hitSlop={8} className="absolute inset-0 items-center justify-center">
            <X size={18} color="white" />
          </Pressable>
        ) : null}
      </View>
      {fallido ? (
        <Text className="mt-1 text-[11px] font-semibold" style={{ color: 'white' }}>
          {textoDelFallo}
        </Text>
      ) : null}
      {fallido && onRetry && visual.retry ? (
        <Pressable testID="reintentar-subida" accessibilityLabel="Reintentar el envío" onPress={onRetry} hitSlop={8} className="mt-2 min-h-[36px] flex-row items-center gap-1.5 rounded-full px-3" style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <RotateCw size={14} color="white" />
          <Text className="text-[12px] font-bold" style={{ color: 'white' }}>
            Reintentar
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

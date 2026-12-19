import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Sparkles, X } from 'lucide-react-native';
import {
  CATCH_UP_FAILED,
  CATCH_UP_FOLD,
  CATCH_UP_OFFLINE,
  CATCH_UP_ONLY_YOU,
  CATCH_UP_TIMEOUT_MS,
  CATCH_UP_WAIT_TEXT,
  MOTION_CURVES,
  MOTION_MS,
  catchUpLine,
  catchUpNext,
  catchUpSeconds,
  catchUpShows,
  type CatchUpEvent,
  type CatchUpPhase,
} from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { useColores } from '../ui/tema';
import { TypingOrbit, useTypingClock } from './typing/TypingOrbit';

/**
 * «Ponme al día» (F8; redesigned with José's approved prototype, 18/12).
 *
 * One floating line over the conversation: how many unread, «Ponme al día» and a ×. Asked, Lila reads with the
 * orbit and the real seconds, and her summary opens under the line, only for whoever asked. Closing, «Listo» or
 * reading to the end folds it from its top edge and it leaves: it floats, so the list never moves.
 */
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://obrix.constroad.com';
const leave = MOTION_CURVES.accelerate;

async function askLila(chatId: string, jwt: string, sinceSeq: number | undefined): Promise<string> {
  try {
    const response = await fetch(`${BASE_URL}/api/assistant/catch-up`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ chatId, sinceSeq }),
      signal: AbortSignal.timeout(CATCH_UP_TIMEOUT_MS),
    });
    const payload = (await response.json().catch(() => ({}))) as { text?: string; message?: string };
    return response.ok ? (payload.text ?? '') : (payload.message ?? CATCH_UP_FAILED);
  } catch {
    return CATCH_UP_OFFLINE;
  }
}

/** The real seconds while Lila reads: one tick a second, and none once she answered. */
function useSeconds(running: boolean): string {
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    setNow(started);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [running]);
  return running ? catchUpSeconds(since, now) : '';
}

function Reading({ color, muted }: { color: string; muted: string }) {
  const clock = useTypingClock();
  const seconds = useSeconds(true);
  return (
    <View className="flex-row items-center gap-2.5 px-4 pb-4 pt-0.5" testID="ponme-al-dia-leyendo">
      <TypingOrbit color={color} clock={clock} />
      <Text className="text-[15px] text-primary">{CATCH_UP_WAIT_TEXT}</Text>
      <Text className="text-[13px]" style={{ color: muted }}>{seconds}</Text>
    </View>
  );
}

export function CatchUpBanner({
  chatId,
  credential,
  unread,
  leido,
  sinceSeq,
}: {
  chatId: string;
  credential: Credential;
  unread: number;
  /** Bajó hasta el final: ya leyó todo. Un resumen pedido sí se queda. */
  leido: boolean;
  /** What I had read when the chat opened: opening marks it read before the summary is asked for. */
  sinceSeq?: number;
}) {
  const colores = useColores();
  const [phase, setPhase] = useState<CatchUpPhase>('offered');
  const [texto, setTexto] = useState('');
  // Opening marks the chat read and the count drops to 0: the offer keeps what was unread when it was made.
  const count = useRef(0);
  if (phase === 'offered' && unread > count.current) count.current = unread;
  const send = (event: CatchUpEvent) => setPhase((now) => catchUpNext(now, event, count.current));
  useEffect(() => {
    if (leido) send('readToEnd');
  }, [leido]);

  const reduced = useReducedMotion();
  const fold = useSharedValue(0);
  useEffect(() => {
    if (phase !== 'folding') return;
    const done = () => send('folded');
    fold.value = withTiming(1, { duration: reduced ? 0 : MOTION_MS.catchUpFold, easing: Easing.bezier(leave[0], leave[1], leave[2], leave[3]) }, (finished) => {
      if (finished) runOnJS(done)();
    });
  }, [phase, fold, reduced]);
  const foldStyle = useAnimatedStyle(() => ({
    opacity: 1 - fold.value,
    transform: [{ scaleX: 1 - (1 - CATCH_UP_FOLD.scaleX) * fold.value }, { scaleY: 1 - (1 - CATCH_UP_FOLD.scaleY) * fold.value }],
  }));

  if (!catchUpShows(count.current, phase)) return null;
  const line = catchUpLine(count.current, phase);
  const open = phase === 'loading' || phase === 'summary';

  const pedir = async () => {
    send('ask');
    setTexto(await askLila(chatId, credential.jwt, sinceSeq));
    send('answer');
  };

  return (
    // Over the messages (José 12/12), folding from its top edge (prototype 18/12).
    <Animated.View
      pointerEvents={phase === 'folding' ? 'none' : 'auto'}
      className="mx-3 mt-2 overflow-hidden bg-surface"
      style={[{ borderRadius: open ? 20 : 24, transformOrigin: 'top', elevation: 6, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }, foldStyle]}
      testID="banda-ponme-al-dia"
    >
      <View className="min-h-[48px] flex-row items-center gap-2.5 pl-2.5 pr-1">
        <View className="h-7 w-7 items-center justify-center rounded-full bg-primary">
          <Sparkles size={15} color={colores['on-primary']} />
        </View>
        <Text className="min-w-0 flex-1 text-[14px] text-on-surface" numberOfLines={1}>
          <Text className="font-bold">{line.title}</Text>
          <Text className="text-on-surface-variant">{line.detail}</Text>
        </Text>
        {phase === 'offered' || (phase === 'folding' && !texto) ? (
          <Pressable testID="btn-ponme-al-dia" onPress={() => void pedir()} className="min-h-[44px] justify-center px-2.5">
            <Text className="text-[14px] font-bold text-primary">Ponme al día</Text>
          </Pressable>
        ) : null}
        <Pressable testID="btn-cerrar-ponme-al-dia" accessibilityLabel="Cerrar" onPress={() => send('close')} className="h-11 w-11 items-center justify-center">
          <X size={18} color={colores['on-surface-variant']} />
        </Pressable>
      </View>
      {phase === 'loading' ? <Reading color={colores.primary} muted={colores['on-surface-variant']} /> : null}
      {phase === 'summary' || (phase === 'folding' && texto) ? (
        <View className="px-4 pb-3.5">
          <Text className="text-[15px] leading-[22px] text-on-surface" testID="resumen-lila">{texto}</Text>
          <View className="mt-2.5 flex-row items-center justify-between">
            <Text className="text-[12px] text-on-surface-variant">{CATCH_UP_ONLY_YOU}</Text>
            <Pressable testID="btn-listo-ponme-al-dia" onPress={() => send('close')} className="min-h-[40px] justify-center rounded-full bg-surface-variant px-4">
              <Text className="text-[14px] font-bold text-on-surface">Listo</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </Animated.View>
  );
}

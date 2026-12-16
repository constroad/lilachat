import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { BellRing, MapPin, Minus, Plus, type LucideIcon } from 'lucide-react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { CallBackdrop } from '../calls/CallStage';
import { useMargenes } from '../ui/useMargenes';
import { useColores } from '../ui/tema';
import { alarmCountdown, alarmKicker, alarmWhen, nextSnooze, noteWithoutAdvance, SNOOZE_DEFAULT } from './alarmView';

const COUNTDOWN_TICK_MS = 30_000;
/** The snooze of the builds before 0.1.175. */
const FIXED_SNOOZE = 10;
/** Lower than this, the screen is a turned phone: what rings at the left, the buttons at the right. */
const TURNED_MAX_HEIGHT = 500;
/** On a tablet the buttons do not go from side to side. */
const COLUMN = 480;

/** The bell swings these degrees, three times, and stays still (prototype `@keyframes ring`). */
const SWING = [-10, 9, -6, 4, 0] as const;
const SWINGS = 3;
const SWING_STEP_MS = 240;
const SWING_DELAY_MS = 300;

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), COUNTDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

type Props = {
  title: string;
  note: string;
  chat: string;
  startsAt?: string;
  place?: string;
  canRead: boolean;
  /** Builds before 0.1.175 only snooze 10 minutes: no − and + there. */
  canChooseSnooze: boolean;
  onPlace: () => void;
  onRead: () => void;
  onDismiss: () => void;
  onSnooze: (minutes: number) => void;
};

/**
 * Full screen over the lock screen (prototype `palarma`, José 16/12): always dark, on the calls'
 * gradient, with the bell, what rings, when and where, and «Posponer» or «Descartar».
 */
export function AlarmScreen(props: Props) {
  const margins = useMargenes();
  const { height, width } = useWindowDimensions();
  const turned = height < TURNED_MAX_HEIGHT && width > height;
  return (
    <View testID="recordatorio-pantalla-completa" className="flex-1 bg-call-bottom">
      <StatusBar style="light" />
      <CallBackdrop />
      <View className={`flex-1 px-6 ${turned ? 'flex-row items-center gap-6' : 'items-center'}`} style={{ paddingTop: margins.cabecera, paddingBottom: margins.pie + 12 }}>
        <ScrollView className="w-full flex-1" contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: turned ? 'center' : 'flex-start', paddingTop: turned ? 0 : 56, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
          <WhatRings {...props} />
        </ScrollView>
        <View className={turned ? 'flex-1' : 'w-full'} style={{ maxWidth: COLUMN }}>
          <Actions {...props} />
        </View>
      </View>
    </View>
  );
}

function WhatRings(props: Props) {
  const colors = useColores();
  const now = useNow();
  const countdown = alarmCountdown(props.startsAt, now);
  const note = noteWithoutAdvance(props.note);
  return (
    <>
      <Bell label={alarmKicker({ startsAt: props.startsAt, hasPlace: Boolean(props.place), now })} />
      <Text testID="recordatorio-titulo" className="mt-6 text-center text-[32px] font-extrabold leading-[37px] tracking-tight text-on-call" numberOfLines={4}>{props.title}</Text>
      <Text className="mt-2 text-center text-[17px] leading-6 text-on-call/85">{[alarmWhen(props.startsAt, now), props.chat].filter(Boolean).join(' · ')}</Text>
      {countdown ? <Text testID="recordatorio-cuenta" className="mt-1 text-center text-[16px] font-bold text-on-call">{countdown}</Text> : null}
      {props.place ? (
        <Pressable testID="btn-recordatorio-ubicacion" accessibilityRole="button" accessibilityLabel={`Cómo llegar a ${props.place}`} onPress={props.onPlace} className="mt-4 min-h-[44px] max-w-full flex-row items-center gap-2 rounded-full bg-on-call/[0.12] px-4 py-2">
          <MapPin size={20} color={colors['on-call']} />
          <Text className="shrink text-[15px] font-bold text-on-call" numberOfLines={2}>{props.place}</Text>
        </Pressable>
      ) : null}
      {note ? <Text className="mt-4 text-center text-[15px] leading-[22px] text-on-call/75" numberOfLines={4}>{note}</Text> : null}
    </>
  );
}

function Bell({ label }: { label: string }) {
  const colors = useColores();
  const still = useReducedMotion();
  const degrees = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    const [first, ...rest] = SWING.map((angle) => withTiming(angle, { duration: SWING_STEP_MS, easing: Easing.inOut(Easing.ease) }));
    degrees.value = withDelay(SWING_DELAY_MS, withRepeat(withSequence(first!, ...rest), SWINGS, false));
  }, [degrees, still]);
  const swinging = useAnimatedStyle(() => ({ transform: [{ rotate: `${degrees.value}deg` }] }));
  return (
    <Animated.View accessible accessibilityLabel={label} style={swinging} className="h-[84px] w-[84px] items-center justify-center rounded-full bg-on-call/[0.12]">
      <BellRing size={38} color={colors['on-call']} />
    </Animated.View>
  );
}

function Actions(props: Props) {
  const [snooze, setSnooze] = useState(props.canChooseSnooze ? SNOOZE_DEFAULT : FIXED_SNOOZE);
  const step = (direction: 1 | -1) => setSnooze((minutes) => nextSnooze(minutes, direction));
  return (
    <View className="gap-2.5">
      {props.canRead ? (
        <Pressable testID="btn-recordatorio-ver" accessibilityRole="button" onPress={props.onRead} className="min-h-[44px] items-center justify-center px-3">
          <Text className="text-[15px] font-bold text-on-call">Ver recordatorio</Text>
        </Pressable>
      ) : null}
      <View className="flex-row gap-2">
        {props.canChooseSnooze ? <RoundGlass testID="btn-posponer-menos" label="Menos minutos" onPress={() => step(-1)} Icon={Minus} /> : null}
        <Pressable testID="btn-recordatorio-posponer" accessibilityRole="button" onPress={() => props.onSnooze(snooze)} className="min-h-[54px] flex-1 items-center justify-center rounded-full bg-on-call/[0.16] px-4">
          <Text className="text-center text-[16px] font-extrabold text-on-call">Posponer {snooze} min</Text>
        </Pressable>
        {props.canChooseSnooze ? <RoundGlass testID="btn-posponer-mas" label="Más minutos" onPress={() => step(1)} Icon={Plus} /> : null}
      </View>
      <Pressable testID="btn-recordatorio-listo" accessibilityRole="button" onPress={props.onDismiss} className="min-h-[54px] items-center justify-center rounded-full bg-on-call px-4">
        <Text className="text-[16px] font-extrabold text-call-bottom">Descartar</Text>
      </Pressable>
    </View>
  );
}

function RoundGlass(props: { testID: string; label: string; onPress: () => void; Icon: LucideIcon }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={props.label} onPress={props.onPress} className="h-[54px] w-[54px] items-center justify-center rounded-full bg-on-call/[0.16]">
      <props.Icon size={24} color={colors['on-call']} />
    </Pressable>
  );
}

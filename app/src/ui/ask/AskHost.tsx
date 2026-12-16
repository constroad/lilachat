import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type AlertButton } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Modal } from '../Modal';
import { useColores } from '../tema';
import { sheetWidthIn } from '../Sheet';
import { useMargenes } from '../useMargenes';
import { answerOutside, buttonsOf, layoutOf, questions, type AskedQuestion } from './questions';

const RISE_PX = 48;
const RISE_MS = 220;
const FLOAT_GAP = 10;
const CARD_RADIUS = 30;
const CARD_PADDING = { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 16 };
/** A long message (a pinned text read whole) scrolls instead of pushing the buttons out. */
const MESSAGE_MAX_SHARE = 0.45;

/**
 * Draws the app's questions and notices (`Alert`) in the prototype's floating
 * card (José 16/12). In a window of its own: one can come up over the camera or
 * the sticker editor, which are windows too. Through the app's `Modal`: React
 * Native's own moved the chat's list behind it when it closed (emulator, 16/12).
 */
export function AskHost() {
  const question = useSyncExternalStore(questions.subscribe, questions.current);
  const outside = () => {
    if (!question) return;
    const { closes, button } = answerOutside(question);
    if (closes) questions.answer(question.id, button);
  };
  return (
    <Modal visible={question !== null} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={outside}>
      {question ? <AskCard key={question.id} question={question} onOutside={outside} /> : null}
    </Modal>
  );
}

function AskCard(props: { question: AskedQuestion; onOutside: () => void }) {
  const { question } = props;
  const margins = useMargenes();
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const rise = useSharedValue(reducedMotion ? 0 : RISE_PX);
  useEffect(() => {
    rise.value = withTiming(0, { duration: RISE_MS, easing: Easing.out(Easing.cubic) });
  }, [rise]);
  const riseStyle = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value }] }));
  const { stacked, buttons } = layoutOf(buttonsOf(question.buttons));
  const choices = buttons.filter((button) => button.style !== 'cancel').length;
  return (
    <View className="flex-1 justify-end">
      <Pressable testID="ask-backdrop" accessibilityLabel="Cerrar" onPress={props.onOutside} style={StyleSheet.absoluteFill} className="bg-black/50" />
      <Animated.View testID="ask-card" accessibilityViewIsModal className="self-center overflow-hidden bg-surface" style={[riseStyle, { width: sheetWidthIn(width), maxHeight: height - margins.cabecera - margins.pie - FLOAT_GAP * 2, marginBottom: margins.pie + FLOAT_GAP, borderRadius: CARD_RADIUS }]}>
        {/* Turned, a phone does not fit a title and five options: the card scrolls instead of losing its first ones. */}
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={CARD_PADDING} bounces={false}>
          <Text testID="ask-title" accessibilityRole="header" className="text-[18px] font-extrabold text-on-surface">
            {question.title}
          </Text>
          {question.message ? (
            <ScrollView nestedScrollEnabled className="mt-2" style={{ maxHeight: height * MESSAGE_MAX_SHARE, flexGrow: 0 }}>
              <Text testID="ask-message" className="text-[15px] leading-[21px] text-on-surface-variant">
                {question.message}
              </Text>
            </ScrollView>
          ) : null}
          <View className={`mt-5 gap-2 ${stacked ? '' : 'flex-row'}`}>
            {buttons.map((button, index) => (
              <AskButton key={index} button={button} filled={button.style !== 'cancel' && choices === 1} grows={!stacked} onPress={() => questions.answer(question.id, button)} />
            ))}
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

/** The one action is filled (red if it destroys); among several, each is grey and only its words are red. */
function AskButton(props: { button: AlertButton; filled: boolean; grows: boolean; onPress: () => void }) {
  const colors = useColores();
  const destructive = props.button.style === 'destructive';
  const surface = props.filled ? (destructive ? 'bg-error' : 'bg-primary') : 'bg-surface-variant';
  const ink = props.filled ? (destructive ? 'text-background' : 'text-on-primary') : destructive ? 'text-error' : 'text-on-surface';
  return (
    <Pressable accessibilityRole="button" onPress={props.onPress} android_ripple={{ color: colors.outline }} className={`min-h-[50px] items-center justify-center overflow-hidden rounded-full px-4 ${surface} ${props.grows ? 'flex-1' : ''}`}>
      <Text className={`text-center text-[15px] font-bold ${ink}`}>{props.button.text}</Text>
    </Pressable>
  );
}

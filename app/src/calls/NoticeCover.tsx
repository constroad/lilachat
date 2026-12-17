import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Modal } from '../ui/Modal';
import { CallBackdrop, CallPerson } from './CallStage';

/** As long as `useCall` and `useGroupRinging` wait for the call the notice named. */
const COVER_MAX_MS = 8_000;

/**
 * A call notice opened the app, maybe over the lock: until its call is on screen, this and not the chat list
 * (17/12: anyone holding the locked phone saw the chats while the call loaded). `settled`: the call is here, or it is known to be over.
 */
export function useNoticeCover(settled: boolean) {
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    if (!covered) return;
    if (settled) return setCovered(false);
    const timer = setTimeout(() => setCovered(false), COVER_MAX_MS);
    return () => clearTimeout(timer);
  }, [covered, settled]);
  return { covered, cover: useCallback(() => setCovered(true), []), uncover: useCallback(() => setCovered(false), []) };
}

export function NoticeCover() {
  return (
    <Modal visible animationType="none" statusBarTranslucent>
      <StatusBar style="light" />
      <View testID="llamada-cargando" className="flex-1 justify-center bg-call-bottom">
        <CallBackdrop />
        <CallPerson name="Llamada" caption="Cargando la llamada…" faceless />
      </View>
    </Modal>
  );
}

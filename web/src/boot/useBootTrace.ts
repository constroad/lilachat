import { useEffect } from 'react';
import { esDispositivoVinculado } from '@lilachat/shared';
import { loadPerfil } from '../api';
import { GIVE_UP_BOOT_MS, markBoot, sendBootTrace } from './bootTrace';

const linkedHere = () => esDispositivoVinculado(loadPerfil()?.deviceId ?? '');

/** The chats are on screen: the opening's trace goes if it was slow. */
export function useBootTrace(painted: boolean): void {
  useEffect(() => {
    if (!painted) return;
    markBoot('rows');
    sendBootTrace(linkedHere());
  }, [painted]);
}

/** From the app's root, session or not: without chats by then, what there is goes. */
export function useBootTraceGiveUp(): void {
  useEffect(() => {
    const timer = setTimeout(() => sendBootTrace(linkedHere()), Math.max(0, GIVE_UP_BOOT_MS - performance.now()) + 100);
    return () => clearTimeout(timer);
  }, []);
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Vibration } from 'react-native';
import { CALL_TIMEOUT_MS, groupCallNoticeId, groupCallNoticeName, type GroupCallRoom } from '@lilachat/shared';
import type { CallNoticeTap } from '../../../modules/llamada-entrante/src';
import { llamadaNativa } from '../../../modules/llamada-entrante/src';
import { connectSocket } from '../../chat/socketClient';
import { Alert } from '../../ui/ask/alert';
import { comoSuena } from '../llamadaNativa';
import { groupNoticeStep, type GroupRing } from './groupCallView';

const RING_VIBRATION = [0, 600, 1400];
/** The server answers at once; without network the app does not stay open over the lock. */
const ROOM_WAIT_MS = 8_000;

type RoomAnswer = { room?: GroupCallRoom | null; chatName?: string | null; names?: Record<string, string> };

const askRoom = (jwt: string, chatId: string): Promise<RoomAnswer> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve({}), ROOM_WAIT_MS);
    connectSocket(jwt).emit('groupcall.get', { chatId }, (answer: RoomAnswer | undefined) => {
      clearTimeout(timer);
      resolve(answer ?? {});
    });
  });

/**
 * A group call that rings like a 1:1 one (José 17/12): the phone's tone with the app in front, the native full
 * screen behind, and what was tapped on that notice. It gives up at 30 s, as the server's push does.
 */
export function useGroupRinging(params: {
  jwt: string;
  me: string;
  ring: GroupRing | null;
  setRing: (ring: GroupRing | null) => void;
  /** I am in the group call, or on my way in. */
  engaged: boolean;
  /** A 1:1 call is on: nothing sounds over it. */
  otherCall: boolean;
  join: (chatId: string, chatName: string, video: boolean) => Promise<void>;
  leave: () => void;
}) {
  const { jwt, me, ring, setRing } = params;
  const [inFront, setInFront] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => setInFront(next === 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!ring) return;
    const timer = setTimeout(() => setRing(null), CALL_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [ring, setRing]);

  const sounds = comoSuena({ sonandoEntrante: ring !== null && !params.engaged && !params.otherCall, appActiva: inFront });
  useEffect(() => {
    if (sounds === 'nada' || !ring) return;
    if (sounds === 'tono') {
      llamadaNativa.iniciarTono();
      Vibration.vibrate(RING_VIBRATION, true);
      return () => {
        llamadaNativa.detenerTono();
        Vibration.cancel();
      };
    }
    const noticeId = groupCallNoticeId(ring.chatId);
    llamadaNativa.mostrar(noticeId, groupCallNoticeName(ring.chatName, ring.fromName), ring.video);
    return () => llamadaNativa.quitar(noticeId);
  }, [sounds, ring]);

  // The notice opened the app over the lock: once nothing rings nor is going on, it goes back behind it.
  const [opening, setOpening] = useState(false);
  const busy = ring !== null || params.engaged || opening;
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy && !params.otherCall) llamadaNativa.soltarBloqueo();
    wasBusy.current = busy;
  }, [busy, params.otherCall]);

  const latest = useRef(params);
  latest.current = params;

  const open = useCallback(
    async (chatId: string, answer: boolean) => {
      setOpening(true);
      try {
        const { room, chatName, names } = await askRoom(jwt, chatId);
        if (!room || room.participants.length === 0) {
          latest.current.setRing(null);
          return Alert.alert('Llamada grupal', 'Esa llamada ya terminó.');
        }
        if (room.participants.includes(me)) return;
        if (answer) await latest.current.join(chatId, chatName ?? 'Grupo', room.video);
        else latest.current.setRing({ chatId, chatName, from: room.startedBy, fromName: names?.[room.startedBy] ?? null, video: room.video });
      } finally {
        setOpening(false);
      }
    },
    [jwt, me]
  );

  /** What was tapped on a call notice; `false` when it is of a 1:1 call. */
  const applyNotice = useCallback(
    (tap: CallNoticeTap): boolean => {
      const step = groupNoticeStep(tap);
      if (!step) return false;
      if (step.action === 'answer' || step.action === 'show') void open(step.chatId, step.action === 'answer');
      else if (step.action === 'ignore') latest.current.setRing(null);
      else if (step.action === 'leave') latest.current.leave();
      return true;
    },
    [open]
  );

  return { applyNotice };
}

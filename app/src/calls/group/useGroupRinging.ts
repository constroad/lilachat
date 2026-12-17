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

type Ringing = {
  jwt: string;
  me: string;
  ring: GroupRing | null;
  setRing: (ring: GroupRing | null) => void;
  inCall: boolean;
  /** A 1:1 call is on: nothing sounds over it. */
  otherCall: boolean;
  /** Camera, microphone and the server: the group call itself. */
  enter: (chatId: string, chatName: string, video: boolean) => Promise<void>;
  leave: () => void;
};

/** The phone's tone with the app in front, the native full screen behind; it gives up at 30 s, as the server's push does. */
function useRingSound({ ring, setRing, quiet }: { ring: GroupRing | null; setRing: Ringing['setRing']; quiet: boolean }) {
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

  const sounds = comoSuena({ sonandoEntrante: ring !== null && !quiet, appActiva: inFront });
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
}

/** The notice opened the app over the lock: once nothing rings nor is going on, it goes back behind it. */
function useLockRelease(busy: boolean, otherCall: boolean) {
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy && !otherCall) llamadaNativa.soltarBloqueo();
    wasBusy.current = busy;
  }, [busy, otherCall]);
}

/** A group call that rings like a 1:1 one (José 17/12), and what was tapped on its notice. */
export function useGroupRinging(params: Ringing) {
  const { jwt, me, ring, setRing, enter } = params;
  /** On my way in (permissions, camera, the server's answer), or asking for the room the notice named. */
  const [pending, setPending] = useState(false);
  useRingSound({ ring, setRing, quiet: params.inCall || pending || params.otherCall });
  useLockRelease(ring !== null || params.inCall || pending, params.otherCall);
  const leaveRef = useRef(params.leave);
  leaveRef.current = params.leave;

  /** Start or join the group's call. */
  const join = useCallback(
    async (chatId: string, chatName: string, video: boolean) => {
      setPending(true);
      setRing(null);
      await enter(chatId, chatName, video).finally(() => setPending(false));
    },
    [enter, setRing]
  );

  const open = useCallback(
    async (chatId: string, answer: boolean) => {
      setPending(true);
      const { room, chatName, names } = await askRoom(jwt, chatId);
      if (room && !room.participants.includes(me)) {
        if (answer) return join(chatId, chatName ?? 'Grupo', room.video);
        setRing({ chatId, chatName, from: room.startedBy, fromName: names?.[room.startedBy] ?? null, video: room.video });
      } else if (!room) {
        setRing(null);
        Alert.alert('Llamada grupal', 'Esa llamada ya terminó.');
      }
      setPending(false);
    },
    [jwt, me, join, setRing]
  );

  /** What was tapped on a call notice; `false` when it is of a 1:1 call. */
  const applyNotice = useCallback(
    (tap: CallNoticeTap): boolean => {
      const step = groupNoticeStep(tap);
      if (!step) return false;
      if (step.action === 'answer' || step.action === 'show') void open(step.chatId, step.action === 'answer');
      else if (step.action === 'ignore') setRing(null);
      else if (step.action === 'leave') leaveRef.current();
      return true;
    },
    [open, setRing]
  );

  return { join, applyNotice };
}

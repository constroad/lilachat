import { useCallback, useEffect, useState } from 'react';
import { mutedUntilFor, mutedUntilShort, type MuteFor, type NotificationLevel } from '@lilachat/shared';
import { cambiarAjustesDeChat } from '../api/client';
import { askMuteDuration } from './askMuteDuration';

/** MY notices of one chat: the info's quick action and its settings row read and change the same thing. */
export type MuteSetting = { level: NotificationLevel; silenced: boolean; /** «hasta las 8:00», or nothing. */ endText: string; choose: (next: NotificationLevel) => void };

/** From the chat's detail, saved on the server (FL8); a refusal goes back and says so. Muting asks for how long (R31/10). */
export function useMuteSetting(params: { chatId: string; jwt: string; detail: { avisos?: NotificationLevel; muted?: boolean; mutedUntil?: string } | null; onNotice: (text: string) => void }): MuteSetting {
  const { chatId, jwt, detail, onNotice } = params;
  const [level, setLevel] = useState<NotificationLevel>('todo');
  const [until, setUntil] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!detail) return;
    setLevel(detail.avisos ?? (detail.muted === true ? 'menciones' : 'todo'));
    setUntil(detail.mutedUntil);
  }, [detail]);

  const save = useCallback((next: NotificationLevel, muteFor?: MuteFor) => {
    const before = { level, until };
    setLevel(next);
    setUntil(muteFor ? mutedUntilFor(muteFor, new Date())?.toISOString() : undefined);
    void cambiarAjustesDeChat(chatId, jwt, { avisos: next, muteFor }).then((ok) => {
      if (ok) return;
      setLevel(before.level);
      setUntil(before.until);
      onNotice('No se pudo cambiar. Revisa la conexión.');
    });
  }, [chatId, jwt, level, until, onNotice]);
  const choose = useCallback((next: NotificationLevel) => (next === 'todo' ? save('todo') : askMuteDuration((muteFor) => save(next, muteFor))), [save]);

  const silenced = level !== 'todo';
  return { level, silenced, endText: silenced ? mutedUntilShort(until, new Date()) : '', choose };
}

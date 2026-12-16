import { useEffect, useState } from 'react';
import { Cake } from 'lucide-react';
import { SettingsSwitchRow } from '../../ui/SettingsRow';

/**
 * «Cumpleaños» in the chat info (pending 17): on, the day of each member's
 * birthday the chat says so at 8:00 and everyone sees the card once. A group's
 * admins decide; in a 1:1, either of the two. The server checks it too.
 */
export function BirthdaysRow(props: { chatId: string; jwt: string; on: boolean; canChange: boolean; isGroup?: boolean; onAviso: (text: string) => void }) {
  const [on, setOn] = useState(props.on);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setOn(props.on);
  }, [props.on]);
  const change = async (next: boolean) => {
    setOn(next);
    setSaving(true);
    try {
      const response = await fetch(`/api/chats/${props.chatId}/birthdays`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${props.jwt}` }, body: JSON.stringify({ on: next }) });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        setOn(!next);
        props.onAviso(body?.message ?? 'No se pudo cambiar.');
      }
    } catch {
      setOn(!next);
      props.onAviso('Sin conexión. Prueba de nuevo.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <SettingsSwitchRow
      testId="fila-cumpleanos"
      switchId="interruptor-cumpleanos"
      Icon={Cake}
      title="Avisar los cumpleaños"
      detail={props.canChange ? (props.isGroup ? 'El día de cada uno, el chat lo dice a las 8:00. Un día antes, avisa a los admins.' : 'El día de cada uno, el chat lo dice a las 8:00.') : 'Solo los admins pueden cambiarlo.'}
      checked={on}
      disabled={!props.canChange || saving}
      onChange={() => void change(!on)}
    />
  );
}

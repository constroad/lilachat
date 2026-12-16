import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { SettingsSwitchRow } from '../../ui/SettingsRow';

/**
 * «Canal privado» in a channel's settings (pending 93; José, 23/10: a public
 * channel could not be made private). Only its admins move it; #general is the
 * whole space's and stays public. The server checks it too and tells the channel.
 */
export function ChannelVisibilityRow(props: { chatId: string; jwt: string; isPrivate: boolean; isAdmin: boolean; isGeneral: boolean; onNotice: (text: string) => void }) {
  const [isPrivate, setPrivate] = useState(props.isPrivate);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setPrivate(props.isPrivate);
  }, [props.isPrivate]);
  const canChange = props.isAdmin && !props.isGeneral;
  const change = async (next: boolean) => {
    setPrivate(next);
    setSaving(true);
    try {
      const response = await fetch(`/api/chats/${props.chatId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${props.jwt}` }, body: JSON.stringify({ visibility: next ? 'private' : 'public' }) });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        setPrivate(!next);
        props.onNotice(body?.message ?? 'No se pudo cambiar.');
      }
    } catch {
      setPrivate(!next);
      props.onNotice('Sin conexión. Prueba de nuevo.');
    } finally {
      setSaving(false);
    }
  };
  const hint = props.isGeneral ? '#general es de todo el espacio: siempre es público.' : isPrivate ? 'Solo lo ven sus miembros; nadie más lo encuentra en «Canales».' : 'Cualquiera del espacio lo encuentra en «Canales» y se une.';
  return (
    <SettingsSwitchRow testId="fila-canal-privado" switchId="interruptor-canal-privado" Icon={Lock} title="Canal privado" detail={canChange || props.isGeneral ? hint : `${hint} Solo los admins del canal pueden cambiarlo.`} checked={isPrivate} disabled={!canChange || saving} onChange={() => void change(!isPrivate)} />
  );
}

import { useEffect, useState } from 'react';
import { Smile } from 'lucide-react';
import { SettingsSwitchRow } from '../../ui/SettingsRow';

/**
 * «Zumbidos y guiños» in the group info (design `m-05-ajustes-diversion`; José,
 * 21/10): on or off for everyone, only an admin moves it, and the server checks
 * it too (`PATCH /api/chats/:id/fun`).
 */
export function GroupFunRow(props: { chatId: string; jwt: string; allowed: boolean; isAdmin: boolean; onAviso: (text: string) => void }) {
  const [allowed, setAllowed] = useState(props.allowed);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setAllowed(props.allowed);
  }, [props.allowed]);
  const change = async (next: boolean) => {
    setAllowed(next);
    setSaving(true);
    try {
      const response = await fetch(`/api/chats/${props.chatId}/fun`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${props.jwt}` }, body: JSON.stringify({ allowed: next }) });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        setAllowed(!next);
        props.onAviso(body?.message ?? 'No se pudo cambiar.');
      }
    } catch {
      setAllowed(!next);
      props.onAviso('Sin conexión. Prueba de nuevo.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <SettingsSwitchRow testId="fila-diversion" switchId="interruptor-diversion" Icon={Smile} title="Zumbidos y guiños" detail={props.isAdmin ? 'Apagado, nadie del grupo puede mandarlos.' : 'Solo los admins pueden cambiarlo.'} checked={allowed} disabled={!props.isAdmin || saving} onChange={() => void change(!allowed)} />
  );
}

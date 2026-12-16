import { useEffect, useState } from 'react';
import { MEMBER_PERMISSION_ROWS, memberPermissionsOf, type MemberPermission } from '@lilachat/shared';
import { ListCard, SectionLabel } from '../../ui/ListCard';
import { SettingsSwitchRow } from '../../ui/SettingsRow';

/**
 * «Permisos del grupo» in the group info (pending 8, design `permisos-admin`):
 * what the members may do; admins always can. Everyone sees it, only admins
 * move it, and the server checks each one (`PATCH /api/chats/:id/permissions`).
 */
export function GroupPermissionsRow(props: { chatId: string; jwt: string; permissions: unknown; isAdmin: boolean; onAviso: (text: string) => void }) {
  const [value, setValue] = useState(() => memberPermissionsOf(props.permissions));
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setValue(memberPermissionsOf(props.permissions));
  }, [props.permissions]);
  const change = async (key: MemberPermission, next: boolean) => {
    setValue((current) => ({ ...current, [key]: next }));
    setSaving(true);
    const undo = () => setValue((current) => ({ ...current, [key]: !next }));
    try {
      const response = await fetch(`/api/chats/${props.chatId}/permissions`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${props.jwt}` }, body: JSON.stringify({ [key]: next }) });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        undo();
        props.onAviso(body?.message ?? 'No se pudo cambiar.');
      }
    } catch {
      undo();
      props.onAviso('Sin conexión. Prueba de nuevo.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <section data-testid="permisos-del-grupo">
      <SectionLabel>Permisos</SectionLabel>
      <p className="-mt-1.5 px-2.5 pb-2 text-[13px] text-on-surface-variant">{props.isAdmin ? 'Qué pueden hacer los miembros. Los admins siempre pueden todo.' : 'Qué pueden hacer los miembros. Solo los admins pueden cambiarlo.'}</p>
      <ListCard kind="plain">
        {MEMBER_PERMISSION_ROWS.map((row) => (
          <SettingsSwitchRow key={row.key} switchId={`interruptor-permiso-${row.key}`} title={row.title} detail={row.detail} checked={value[row.key]} disabled={!props.isAdmin || saving} onChange={() => void change(row.key, !value[row.key])} />
        ))}
      </ListCard>
    </section>
  );
}

import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { MessageSquare, Pencil, Pin, UserPlus, type LucideIcon } from 'lucide-react-native';
import { MEMBER_PERMISSION_ROWS, memberPermissionsOf, type MemberPermission, type MemberPermissions } from '@lilachat/shared';
import { FilaDeAjuste, GrupoDeAjustes } from '../ui/FilaDeAjuste';
import { Interruptor } from '../ui/Interruptor';
import { SectionLabel } from '../ui/SectionLabel';
import { BASE_URL } from '../api/client';

const SAVE_TIMEOUT_MS = 10_000;
const ICON: Record<MemberPermission, LucideIcon> = { editInfo: Pencil, sendMessages: MessageSquare, addMembers: UserPlus, pinMessages: Pin };

/**
 * «Permisos del grupo» in the group info (pending 8, design `permisos-admin`):
 * what the members may do; admins always can. Everyone sees it, only admins
 * move it, and the server checks each one (`PATCH /api/chats/:id/permissions`).
 * The design's «Cambiar admins» has no backend switch: it is not drawn.
 */
export function GroupPermissionsCard(props: { chatId: string; jwt: string; permissions: Partial<MemberPermissions> | undefined; isAdmin: boolean }) {
  const [value, setValue] = useState(() => memberPermissionsOf(props.permissions));
  const [saving, setSaving] = useState<MemberPermission | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setValue(memberPermissionsOf(props.permissions));
  }, [props.permissions]);

  const change = async (key: MemberPermission, next: boolean) => {
    setValue((current) => ({ ...current, [key]: next }));
    setSaving(key);
    setError('');
    const undo = () => setValue((current) => ({ ...current, [key]: !next }));
    try {
      const response = await fetch(`${BASE_URL}/api/chats/${props.chatId}/permissions`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${props.jwt}` },
        body: JSON.stringify({ [key]: next }),
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
      });
      if (!response.ok) {
        const reply = (await response.json().catch(() => null)) as { message?: string } | null;
        undo();
        setError(reply?.message ?? 'No se pudo cambiar.');
      }
    } catch {
      undo();
      setError('Sin conexión. Prueba de nuevo.');
    } finally {
      setSaving(null);
    }
  };

  return (
    <View testID="tarjeta-permisos">
      <SectionLabel title="Qué pueden hacer los miembros" />
      <View className="mx-3">
        <GrupoDeAjustes>
          {MEMBER_PERMISSION_ROWS.map((row) => (
            <FilaDeAjuste
              key={row.key}
              icono={ICON[row.key]}
              titulo={row.title}
              detalle={row.detail}
              derecha={<Interruptor testID={`switch-permiso-${row.key}`} value={value[row.key]} onValueChange={(next) => void change(row.key, next)} disabled={!props.isAdmin || saving !== null} />}
            />
          ))}
        </GrupoDeAjustes>
      </View>
      <Text className="mx-6 mt-2 text-[13px] text-on-surface-variant">{props.isAdmin ? 'Los admins siempre pueden todo. Los cambios se guardan solos.' : 'Solo los admins pueden cambiarlo.'}</Text>
      {error ? <Text className="mx-6 mt-1 text-[13px] text-error">{error}</Text> : null}
    </View>
  );
}

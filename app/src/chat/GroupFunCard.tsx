import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Cake, Lock, PartyPopper, Tags, type LucideIcon } from 'lucide-react-native';
import { categoriesSettingHint, categoryActionAllowed, type CategoriesChat } from '@lilachat/shared';
import { FilaDeAjuste } from '../ui/FilaDeAjuste';
import { Interruptor } from '../ui/Interruptor';
import { BASE_URL } from '../api/client';

const SAVE_TIMEOUT_MS = 10_000;

/**
 * «Diversión» in the group info (design `m-05-ajustes-diversion`; José, 21/10):
 * nudges and winks in a group, switched on or off by an admin for everyone.
 * Everyone sees it; only admins can move it. The server checks it too
 * (`PATCH /api/chats/:id/fun`). The design's «Quién puede mandarlos» has no
 * backend: it is not drawn.
 */
export function GroupFunRow(props: { chatId: string; jwt: string; allowed: boolean; isAdmin: boolean }) {
  return (
    <ChatToggleRow
      testID="tarjeta-diversion"
      switchTestID="switch-diversion"
      icon={PartyPopper}
      title="Zumbidos y guiños"
      hint={props.isAdmin ? 'Solo los admins pueden cambiarlo. Apagado, nadie del grupo puede mandarlos.' : 'Solo los admins pueden cambiarlo.'}
      url={`${BASE_URL}/api/chats/${props.chatId}/fun`}
      body={(next) => ({ allowed: next })}
      jwt={props.jwt}
      value={props.allowed}
      canChange={props.isAdmin}
    />
  );
}

/**
 * «Cumpleaños» in the chat info (pending 17): on, the day of each member's
 * birthday the chat says so at 8:00 and everyone sees the card once. In a group
 * the admins decide; in a 1:1, either of the two. Off by default.
 */
/** Since 0.1.150 the chat decides (pending 71), and the day before the group's admins get a heads-up (pending 72). */
const birthdaysHint = (isGroup: boolean) =>
  isGroup ? 'El día de cada uno, el chat lo dice a las 8:00 y todos ven su tarjeta. Un día antes, avisa a los admins.' : 'El día de cada uno, el chat lo dice a las 8:00 y los dos ven su tarjeta.';

export function BirthdaysRow(props: { chatId: string; jwt: string; on: boolean; isGroup: boolean; isAdmin: boolean }) {
  const canChange = !props.isGroup || props.isAdmin;
  return (
    <ChatToggleRow
      testID="tarjeta-cumpleanos"
      switchTestID="switch-cumpleanos"
      icon={Cake}
      title="Avisar los cumpleaños"
      hint={canChange ? birthdaysHint(props.isGroup) : 'Solo los admins pueden cambiarlo.'}
      url={`${BASE_URL}/api/chats/${props.chatId}/birthdays`}
      body={(next) => ({ on: next })}
      jwt={props.jwt}
      value={props.on}
      canChange={canChange}
    />
  );
}

/**
 * «Categorías» in the chat info (José 30/11): IA Links' sorted links in any
 * notes chat, 1:1 or channel. Off by default; in a channel only its admins
 * switch it, everyone moves links. The server checks it too (`PUT …/link-sorting`).
 */
export function CategoriesRow(props: { chatId: string; jwt: string; on: boolean; chat: CategoriesChat; isAdmin: boolean }) {
  const canChange = categoryActionAllowed({ chat: props.chat, role: props.isAdmin ? 'admin' : 'member', action: 'toggle' });
  return (
    <ChatToggleRow
      testID="tarjeta-categorias"
      switchTestID="switch-categorias"
      icon={Tags}
      title="Ordenar enlaces por categoría"
      hint={categoriesSettingHint({ canChange, justTurnedOn: false })}
      url={`${BASE_URL}/api/chats/${props.chatId}/link-sorting`}
      method="PUT"
      body={(next) => ({ enabled: next })}
      jwt={props.jwt}
      value={props.on}
      canChange={canChange}
    />
  );
}

/**
 * «Canal privado» in a channel's info (pending 93; José, 23/10: a public channel
 * could not be made private). Only its admins move it; #general stays public.
 */
export function ChannelVisibilityRow(props: { chatId: string; jwt: string; isPrivate: boolean; isAdmin: boolean; isGeneral: boolean }) {
  const canChange = props.isAdmin && !props.isGeneral;
  const hint = props.isGeneral ? '#general es de todo el espacio: siempre es público.' : `Privado, solo lo ven sus miembros; público, cualquiera del espacio lo encuentra en «Canales».${canChange ? '' : ' Solo los admins del canal pueden cambiarlo.'}`;
  return (
    <ChatToggleRow
      testID="tarjeta-canal-privado"
      switchTestID="switch-canal-privado"
      icon={Lock}
      title="Canal privado"
      hint={hint}
      url={`${BASE_URL}/api/chats/${props.chatId}`}
      body={(next) => ({ visibility: next ? 'private' : 'public' })}
      jwt={props.jwt}
      value={props.isPrivate}
      canChange={canChange}
    />
  );
}

/** A chat-wide switch saved on the server, with its own reason when it is refused. */
function ChatToggleRow(props: { testID: string; switchTestID: string; icon: LucideIcon; title: string; hint: string; url: string; method?: 'PATCH' | 'PUT'; body: (next: boolean) => object; jwt: string; value: boolean; canChange: boolean }) {
  const [value, setValue] = useState(props.value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setValue(props.value);
  }, [props.value]);

  const change = async (next: boolean) => {
    setValue(next);
    setSaving(true);
    setError('');
    try {
      const response = await fetch(props.url, {
        method: props.method ?? 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${props.jwt}` },
        body: JSON.stringify(props.body(next)),
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
      });
      if (!response.ok) {
        const reply = (await response.json().catch(() => null)) as { message?: string } | null;
        setValue(!next);
        setError(reply?.message ?? 'No se pudo cambiar.');
      }
    } catch {
      setValue(!next);
      setError('Sin conexión. Prueba de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FilaDeAjuste
      testID={props.testID}
      icono={props.icon}
      titulo={props.title}
      detalle={props.hint}
      derecha={<Interruptor testID={props.switchTestID} value={value} onValueChange={(next) => void change(next)} disabled={!props.canChange || saving} />}
    >
      {error ? <Text className="mt-1 text-[13px] text-error">{error}</Text> : null}
    </FilaDeAjuste>
  );
}

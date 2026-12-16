import { Pressable, Text, View } from 'react-native';
import { CalendarClock } from 'lucide-react-native';
import { formatEventWhen, nombreDeContacto, type AgendaEvent } from '@lilachat/shared';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { useCallJoinState } from '../chat/scheduledCall/ScheduledCallJoin';
import { IconTile } from '../ui/IconTile';
import { useColores } from '../ui/tema';
import { useLlamadas } from './ProveedorDeLlamadas';

/** A scheduled call in «Llamadas»: when and with whom, and «Unirme» while it can be joined; a tap opens its chat. */
export function ScheduledCallRow({ event, onOpen }: { event: AgendaEvent; onOpen: (chatId: string) => void }) {
  const colors = useColores();
  const { llamar, hayLlamada } = useLlamadas();
  const state = useCallJoinState(event);
  const name = nombreDeContacto({ delServidor: event.chat?.name, telefono: event.chat?.phone, agenda: agendaPorTelefono() }) || event.title;
  return (
    <Pressable testID={`llamada-programada-${event.id}`} onPress={() => onOpen(event.chatId)} android_ripple={{ color: colors.outline }} className="min-h-[66px] flex-row items-center gap-3 px-4 py-2.5">
      <IconTile Icon={CalendarClock} kind="call" />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={2} className="text-[16px] font-bold text-on-surface">{event.title}</Text>
        <Text numberOfLines={1} className="mt-0.5 text-[14px] text-on-surface-variant">{`${formatEventWhen(new Date(event.startsAt))} · ${name}`}</Text>
      </View>
      {state === 'open' ? (
        <Pressable testID={`unirme-${event.id}`} accessibilityRole="button" accessibilityLabel={`Unirme a ${event.title}`} disabled={hayLlamada} onPress={() => llamar(event.chatId, name, event.call?.video ?? false)} className={`min-h-[44px] justify-center rounded-full border border-outline/25 px-4 ${hayLlamada ? 'opacity-40' : ''}`}>
          <Text className="text-[13px] font-bold text-on-surface">Unirme</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

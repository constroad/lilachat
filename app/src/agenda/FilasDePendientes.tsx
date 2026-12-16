import { Pressable, Text, View } from 'react-native';
import { AlarmClock, CalendarDays, ChevronRight } from 'lucide-react-native';
import { ETIQUETA_DE_REPETICION, cuandoDelEvento, estadoDelEvento, formatEventWhen, origenDelRecordatorio, type TonoDelEstado } from '@lilachat/shared';
import type { AgendaEvent, AgendaReminder } from './agendaApi';
import { IconTile } from '../ui/IconTile';
import { Interruptor } from '../ui/Interruptor';
import { useColores } from '../ui/tema';
import { repeatLabel } from '@lilachat/shared';

/** A row of the One UI card: 16 of side and 12 between, as the chats list. Literal, so NativeWind sees it. */
const ROW_CLASS = 'min-h-[66px] flex-row items-center gap-3 px-4 py-2.5';
/** My answer to an event, said in words in the second line. */
const TONE_TEXT: Record<TonoDelEstado, string> = { propio: 'text-primary', pendiente: 'text-tertiary', ok: 'text-primary', neutro: 'text-on-surface-variant' };

/** An event in «Pendientes»: what, when, my answer and where. */
export function FilaDeEvento({ evento, onAbrir }: { evento: AgendaEvent; onAbrir: () => void }) {
  const colores = useColores();
  const estado = estadoDelEvento(evento);
  return (
    <Pressable testID={`pendiente-evento-${evento.id}`} onPress={onAbrir} android_ripple={{ color: colores.outline }} className={ROW_CLASS}>
      <IconTile Icon={CalendarDays} kind="event" />
      <View className="min-w-0 flex-1">
        <Text className="text-[16px] font-bold text-on-surface" numberOfLines={1}>{evento.title}</Text>
        <Text className="text-[14px] text-on-surface-variant" numberOfLines={1}>{cuandoDelEvento(evento.startsAt, evento.endsAt)}</Text>
        <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>
          <Text className={`font-bold ${TONE_TEXT[estado.tono]}`}>{estado.texto}</Text>
          {evento.location ? ` · ${evento.location}` : ''}
        </Text>
      </View>
      <ChevronRight size={20} color={colores['on-surface-variant']} />
    </Pressable>
  );
}

/**
 * Un recordatorio en «Pendientes»: qué, cuándo suena y de dónde viene. Si ya
 * sonó (Vencidos), «Posponer» lo abre para elegir otra hora; los apagados
 * llevan su interruptor.
 */
export function FilaDeRecordatorio(props: { recordatorio: AgendaReminder; cuando: Date; agenda: ReadonlyMap<string, string>; vencido?: boolean; onEditar: () => void; onPrender?: (activo: boolean) => void }) {
  const colores = useColores();
  const { recordatorio } = props;
  const repetido = recordatorio.recurrence !== 'once';
  return (
    <Pressable testID={`pendiente-recordatorio-${recordatorio._id}`} onPress={props.onEditar} android_ripple={{ color: colores.outline }} className={`${ROW_CLASS} ${props.onPrender && !recordatorio.active ? 'opacity-70' : ''}`}>
      <IconTile Icon={AlarmClock} kind="reminder" />
      <View className="min-w-0 flex-1">
        <Text className="text-[16px] font-bold text-on-surface" numberOfLines={1}>{recordatorio.title}</Text>
        <Text className="text-[14px] text-on-surface-variant" numberOfLines={1}>
          {props.vencido ? `Sonó ${formatEventWhen(props.cuando).toLowerCase()}` : `${repetido ? `${repeatLabel(recordatorio.recurrence, recordatorio.repeat, ETIQUETA_DE_REPETICION[recordatorio.recurrence])} · ` : ''}${formatEventWhen(props.cuando)}`}
        </Text>
        <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{origenDelRecordatorio({ chat: recordatorio.chat, agenda: props.agenda })}</Text>
      </View>
      {props.vencido ? (
        <Pressable testID={`posponer-${recordatorio._id}`} onPress={props.onEditar} className="min-h-[44px] justify-center rounded-full bg-primary/10 px-4">
          <Text className="text-[13px] font-bold text-primary">Posponer</Text>
        </Pressable>
      ) : props.onPrender ? (
        <Interruptor testID={`switch-${recordatorio._id}`} value={recordatorio.active} onValueChange={props.onPrender} />
      ) : (
        <ChevronRight size={20} color={colores['on-surface-variant']} />
      )}
    </Pressable>
  );
}

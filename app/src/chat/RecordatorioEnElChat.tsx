import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { Image } from 'expo-image';
import { AlarmClock, MapPin } from 'lucide-react-native';
import { advanceSummary, primerEnlace, reminderCardLine } from '@lilachat/shared';
import type { AgendaReminder } from '../agenda/agendaApi';
import { askMapsOrWaze } from '../agenda/openPlace';
import { ReminderDetailScreen } from '../agenda/ReminderDetailScreen';
import { useColores } from '../ui/tema';
import { useAccionesDeTarjeta } from './accionesDeTarjeta';
import { ChatCard, ChatCardGone, ChatCardPending } from './cards/ChatCard';
import { useChatCard } from './cards/useChatCard';
import { LinkPreviewCard } from './LinkPreviewCard';
import { TextoConEnlaces } from './TextoConEnlaces';

type Props = { reminderId: string; jwt: string; onLongPress?: () => void };

/**
 * The chat's reminder inside it (José, 19/10): it rings for everyone in the chat. A tap opens it to read
 * it (pending 76); editing is a button there, for whoever may. Its place and the links of its note are
 * touched right here, and the first link brings its card (José, 20/10).
 */
export function RecordatorioEnElChat({ reminderId, jwt, onLongPress }: Props) {
  const { value: reminder, failed, load } = useChatCard<AgendaReminder>({ type: 'recordatorio', id: reminderId, route: `/reminders/${reminderId}`, field: 'reminder', jwt });
  const { editarRecordatorio } = useAccionesDeTarjeta();
  const [detailOpen, setDetailOpen] = useState(false);

  if (reminder === null) return <ChatCardGone text="Este recordatorio ya no está." />;
  if (reminder === undefined) return <ChatCardPending failed={failed} failedText="No se pudo cargar el recordatorio." testID={`recordatorio-reintentar-${reminderId}`} onRetry={() => void load()} />;
  const link = reminder.note ? primerEnlace(reminder.note) : null;
  const photo = reminder.imageUrl;
  return (
    <>
      <ChatCard
        testID={`recordatorio-en-chat-${reminderId}`}
        Icon={AlarmClock}
        label="Recordatorio"
        title={reminder.title}
        lines={[{ text: reminderCardLine(reminder) }, { text: advanceSummary(reminder.advance), testID: `recordatorio-avisos-${reminderId}` }]}
        media={photo ? <Image recyclingKey={photo} source={{ uri: photo }} style={{ width: '100%', aspectRatio: 16 / 9 }} contentFit="cover" transition={120} /> : null}
        accessibilityLabel={`Abrir el recordatorio ${reminder.title}`}
        onPress={() => setDetailOpen(true)}
        onLongPress={onLongPress}
      >
        {reminder.location ? <PlaceLine reminderId={reminderId} place={reminder.location} /> : null}
        {reminder.note ? (
          <Text className="mt-1.5 text-[14px] leading-5 text-on-surface">
            <TextoConEnlaces texto={reminder.note} />
          </Text>
        ) : null}
        {link ? <LinkPreviewCard url={link} jwt={jwt} mine={false} /> : null}
      </ChatCard>
      {detailOpen ? (
        <ReminderDetailScreen
          reminderId={reminderId}
          jwt={jwt}
          onClose={() => setDetailOpen(false)}
          onEdit={editarRecordatorio ? (edited) => (setDetailOpen(false), editarRecordatorio(edited)) : undefined}
        />
      ) : null}
    </>
  );
}

function PlaceLine({ reminderId, place }: { reminderId: string; place: string }) {
  const colors = useColores();
  return (
    <Pressable testID={`recordatorio-ubicacion-${reminderId}`} accessibilityRole="button" accessibilityLabel={`Cómo llegar a ${place}`} onPress={() => askMapsOrWaze(place)} className="min-h-[44px] flex-row items-center gap-2">
      <MapPin size={18} color={colors.primary} />
      <Text className="min-w-0 flex-1 text-[14px] font-bold text-primary" numberOfLines={2}>{place}</Text>
    </Pressable>
  );
}

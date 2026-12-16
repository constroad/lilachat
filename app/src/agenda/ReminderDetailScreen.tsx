import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Bell, MapPin, MessagesSquare, Navigation, Pencil, Play } from 'lucide-react-native';
import { advanceSummary, nextOccurrence, origenDelRecordatorio, primerEnlace, whenItRings, whoHearsIt } from '@lilachat/shared';
import { LinkPreviewCard } from '../chat/LinkPreviewCard';
import { TextoConEnlaces } from '../chat/TextoConEnlaces';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { Cta } from '../ui/form/FormActions';
import { FormCard, FormError, FormRow } from '../ui/form/FormCard';
import { FormPage, HeaderAction, PageHeading } from '../ui/form/FormPage';
import { Modal } from '../ui/Modal';
import { useColores } from '../ui/tema';
import { AlarmScreen } from './AlarmScreen';
import { agendaGet, type AgendaReminder } from './agendaApi';
import { openPlace, placeHint } from './openPlace';

/** `undefined`: on its way; `null`: it is not there any more. */
function useReminder(reminderId: string | null, jwt: string): { reminder: AgendaReminder | null | undefined; error: string } {
  const [reminder, setReminder] = useState<AgendaReminder | null | undefined>(undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    setReminder(undefined);
    setError('');
    if (!reminderId) return undefined;
    let current = true;
    void agendaGet<{ reminder: AgendaReminder }>(`/reminders/${reminderId}`, jwt).then((response) => {
      if (!current) return;
      if (response.ok) setReminder(response.data.reminder);
      else if (response.status === 404) setReminder(null);
      else setError(response.message ?? 'No se pudo abrir el recordatorio. Revisa la conexión.');
    });
    return () => {
      current = false;
    };
  }, [reminderId, jwt]);
  return { reminder, error };
}

/**
 * A reminder opened to read it (pending 76, José 23/10; prototype `prdet`, 16/12): from its row in
 * «Pendientes», its card, the notice that rang in the chat or the full-screen alarm. The note's links
 * are tapped right here, and «Ver cómo suena» shows the alarm without ringing.
 */
export function ReminderDetailScreen(props: { reminderId: string | null; jwt: string; onClose: () => void; onEdit?: (reminder: AgendaReminder) => void }) {
  const { reminder, error } = useReminder(props.reminderId, props.jwt);
  const [trying, setTrying] = useState(false);
  return (
    <Modal visible={props.reminderId !== null} animationType="slide" onRequestClose={props.onClose}>
      <FormPage
        testID="detalle-recordatorio"
        onBack={props.onClose}
        actions={reminder && props.onEdit ? <HeaderAction testID="detalle-recordatorio-editar" label="Editar" Icon={Pencil} onPress={() => props.onEdit?.(reminder)} /> : null}
        footer={reminder ? <Cta testID="btn-ver-como-suena" tone="card" label="Ver cómo suena" Icon={Play} onPress={() => setTrying(true)} /> : null}
      >
        <FormError text={error} centered />
        {reminder === undefined && !error ? <Loading /> : null}
        {reminder === null ? <Text className="mt-8 text-center text-[15px] text-on-surface-variant">Este recordatorio ya no está.</Text> : null}
        {reminder ? <ReminderBody reminder={reminder} jwt={props.jwt} /> : null}
      </FormPage>
      {reminder ? <AlarmTrial reminder={reminder} visible={trying} onClose={() => setTrying(false)} /> : null}
    </Modal>
  );
}

const chatNameOf = (reminder: AgendaReminder) => origenDelRecordatorio({ chat: reminder.chat, agenda: agendaPorTelefono() });

function ReminderBody({ reminder, jwt }: { reminder: AgendaReminder; jwt: string }) {
  const colors = useColores();
  const { location, note } = reminder;
  const link = note ? primerEnlace(note) : null;
  return (
    <>
      <View testID="detalle-recordatorio-titulo">
        <PageHeading title={reminder.title} subtitle={whenItRings(reminder)} />
      </View>
      {reminder.imageUrl ? (
        <View className="overflow-hidden rounded-[26px]">
          <Image source={{ uri: reminder.imageUrl }} style={{ width: '100%', aspectRatio: 4 / 3 }} contentFit="cover" transition={120} />
        </View>
      ) : null}
      <FormCard>
        <FormRow Icon={MessagesSquare} title={chatNameOf(reminder)} detail={reminder.chat ? whoHearsIt(reminder.chat.kind) : undefined} />
        {reminder.advance?.length ? <FormRow testID="detalle-recordatorio-avisos" Icon={Bell} title={advanceSummary(reminder.advance)} /> : null}
      </FormCard>
      {location ? (
        <FormCard>
          <FormRow testID="detalle-recordatorio-ubicacion" Icon={MapPin} title={location} detail={placeHint(location)} accessibilityLabel={`${placeHint(location)}: ${location}`} right={<Navigation size={22} color={colors.primary} />} onPress={() => openPlace(location)} />
        </FormCard>
      ) : null}
      {note ? (
        <FormCard>
          <View className="gap-3 px-5 py-4">
            <Text testID="detalle-recordatorio-nota" selectable className="text-[16px] leading-6 text-on-surface">
              <TextoConEnlaces texto={note} />
            </Text>
            {link ? <LinkPreviewCard url={link} jwt={jwt} mine={false} /> : null}
          </View>
        </FormCard>
      ) : null}
    </>
  );
}

/** The alarm as it will look; from here its buttons only close it. */
function AlarmTrial({ reminder, visible, onClose }: { reminder: AgendaReminder; visible: boolean; onClose: () => void }) {
  // One that repeats says the next time, not the day it began.
  const next = nextOccurrence({ startsAt: new Date(reminder.startsAt), recurrence: reminder.recurrence, rule: reminder.repeat, from: new Date() });
  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <AlarmScreen
        title={reminder.title}
        note={reminder.note ?? ''}
        chat={reminder.chat ? chatNameOf(reminder) : ''}
        startsAt={next?.toISOString() ?? reminder.startsAt}
        place={reminder.location}
        canRead
        canChooseSnooze
        onPlace={() => openPlace(reminder.location)}
        onRead={onClose}
        onDismiss={onClose}
        onSnooze={onClose}
      />
    </Modal>
  );
}

/** The title and two cards, in their place. */
function Loading() {
  return (
    <View testID="detalle-recordatorio-cargando" accessibilityLabel="Cargando" className="gap-3">
      <View className="mx-2 mb-4 mt-2 h-8 w-3/4 rounded-full bg-surface-variant" />
      <View className="h-32 rounded-[26px] bg-surface" />
      <View className="h-16 rounded-[26px] bg-surface" />
    </View>
  );
}

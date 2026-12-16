import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { ListTodo } from 'lucide-react-native';
import type { PendingSection } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import type { AgendaEvent, AgendaReminder } from './agendaApi';
import { DetalleDeEvento } from './DetalleDeEvento';
import { EventRow, ReminderRow } from './FilasDePendientes';
import { EmptyList, ListLoading, RetryBand, SectionsList, usePullToRefresh } from './listStates';
import { ReminderDetailScreen } from './ReminderDetailScreen';
import { usePendientes } from './usePendientes';
import { FormCard, FormLabel } from '../ui/form/FormCard';

type Props = { credential: Credential; recarga: number; onEditarEvento: (evento: AgendaEvent) => void; onEditarRecordatorio: (recordatorio: AgendaReminder) => void; onCambio?: () => void };

/**
 * The line of «Pendientes» (José 20/10; prototype `plista`, 16/12): events and reminders of all my
 * chats by when they are due —Vencidos, Hoy, Mañana, Esta semana, Más adelante— and, at the end, mine
 * that are turned off. An event opens in a sheet, a reminder in its page.
 */
export function PendientesScreen(props: Props) {
  const pending = usePendientes(props.credential.jwt, props.recarga, props.onCambio);
  const { secciones, apagados, fallo, cargar } = pending;
  const [openEvent, setOpenEvent] = useState<string | null>(null);
  const [openReminder, setOpenReminder] = useState<string | null>(null);
  const event = pending.eventos.find((one) => one.id === openEvent) ?? null;
  const refresh = usePullToRefresh(cargar);
  const agenda = agendaPorTelefono();
  const reminderRow = { agenda, onAbrir: setOpenReminder, onEditar: props.onEditarRecordatorio, onPrender: pending.prender };

  return (
    <View className="flex-1 bg-background" testID="pantalla-pendientes">
      {fallo ? <RetryBand testID="pendientes-error" text="No se pudo actualizar. Toca para reintentar." onPress={() => void cargar()} /> : null}
      {secciones === null ? (
        fallo ? null : <ListLoading testID="pendientes-cargando" />
      ) : secciones.length === 0 && apagados.length === 0 ? (
        <EmptyList testID="pendientes-vacio" Icon={ListTodo} title="Nada pendiente" text="Los eventos y recordatorios de tus chats aparecen aquí, por cuándo tocan." refresh={refresh} />
      ) : (
        <SectionsList refresh={refresh}>
          {secciones.map(({ clave, titulo, items }) => (
            <Section key={clave} name={clave} title={titulo} count={items.length}>
              {items.map((item) =>
                item.tipo === 'evento' ? (
                  <EventRow key={`e-${item.id}`} evento={item.evento} section={clave} onAbrir={() => setOpenEvent(item.id)} />
                ) : (
                  <ReminderItem key={`r-${item.id}`} {...reminderRow} reminder={item.recordatorio} when={item.cuando} section={clave} />
                )
              )}
            </Section>
          ))}
          {apagados.length > 0 ? (
            <Section name="apagados" title="Apagados" count={apagados.length}>
              {apagados.map((reminder) => <ReminderItem key={reminder._id} {...reminderRow} reminder={reminder} when={new Date(reminder.startsAt)} section="apagados" />)}
            </Section>
          ) : null}
        </SectionsList>
      )}
      <DetalleDeEvento
        evento={event}
        credential={props.credential}
        onCerrar={() => setOpenEvent(null)}
        onResponder={(rsvp) => event && void pending.responder(event.id, rsvp)}
        onEditar={(one) => {
          setOpenEvent(null);
          props.onEditarEvento(one);
        }}
        onInvitados={() => void cargar()}
      />
      {openReminder ? (
        <ReminderDetailScreen
          reminderId={openReminder}
          jwt={props.credential.jwt}
          onClose={() => setOpenReminder(null)}
          onEdit={(one) => {
            setOpenReminder(null);
            props.onEditarRecordatorio(one);
          }}
        />
      ) : null}
    </View>
  );
}

function Section(props: { name: string; title: string; count: number; children: ReactNode }) {
  return (
    <View testID={`seccion-${props.name}`} className="gap-2">
      <FormLabel title={props.title} count={props.count} />
      <FormCard>{props.children}</FormCard>
    </View>
  );
}

type ReminderItemProps = {
  reminder: AgendaReminder;
  when: Date;
  section: PendingSection;
  agenda: ReadonlyMap<string, string>;
  onAbrir: (id: string) => void;
  onEditar: (reminder: AgendaReminder) => void;
  onPrender: (reminder: AgendaReminder, active: boolean) => Promise<void>;
};

function ReminderItem({ reminder, when, section, agenda, onAbrir, onEditar, onPrender }: ReminderItemProps) {
  return <ReminderRow recordatorio={reminder} cuando={when} section={section} agenda={agenda} onAbrir={() => onAbrir(reminder._id)} onPosponer={() => onEditar(reminder)} onPrender={(active) => void onPrender(reminder, active)} />;
}

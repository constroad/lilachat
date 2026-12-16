import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { MapPin, MessagesSquare, Navigation, Pencil, UserPlus } from 'lucide-react-native';
import { asistentesPorRespuesta, attendeesView, eventHours, eventOrigin, invitedText, type Rsvp } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { ContactPicker } from '../contacts/ContactPicker';
import { Avatar } from '../ui/Avatar';
import { Cta } from '../ui/form/FormActions';
import { FormCard, FormError, FormLabel, FormRow } from '../ui/form/FormCard';
import { Sheet } from '../ui/Sheet';
import { SheetTitle } from '../ui/SheetMenu';
import { useColores } from '../ui/tema';
import { agendaPost, type AgendaEvent } from './agendaApi';
import { BotonesDeRsvp } from './BotonesDeRsvp';
import { openPlace, placeHint } from './openPlace';

const FACE = 36;

type Props = {
  evento: AgendaEvent | null;
  credential: Pick<Credential, 'jwt' | 'userId'>;
  onCerrar: () => void;
  /** Without it «Editar» is not offered. */
  onEditar?: (evento: AgendaEvent) => void;
  onResponder: (rsvp: Rsvp) => void;
  enviando?: Rsvp | null;
  /** Someone was added: the list is asked for again. */
  onInvitados: () => void;
};

/**
 * An event, for EVERYONE in it (prototype `SHEETS.evento`, José 16/12): my answer first, where it is,
 * who goes, and the rest of the answers one tap away. Whoever made it edits it; with «Pueden invitar a
 * otros», any guest adds people.
 */
export function DetalleDeEvento(props: Props) {
  const { evento } = props;
  const [inviting, setInviting] = useState(false);
  // The sheet stays mounted: another event starts from its detail.
  useEffect(() => {
    setInviting(false);
  }, [evento?.id]);
  if (!evento) return null;
  const back = () => setInviting(false);
  return (
    <Sheet visible onClose={props.onCerrar} onBack={inviting ? back : props.onCerrar} testID="hoja-detalle-evento" className="max-h-[85%] px-3" dragArea="handle" tone="background" bottomRoom={12} keyboard={inviting ? 'keep' : 'dismiss'}>
      <SheetTitle onClose={inviting ? back : props.onCerrar} closeTestID="btn-cerrar-detalle-evento">
        <Text className="text-[22px] leading-7 tracking-tight">{inviting ? 'Invitar a alguien' : evento.title}</Text>
      </SheetTitle>
      {inviting ? (
        <InviteMore event={evento} credential={props.credential} onDone={() => (back(), props.onInvitados())} />
      ) : (
        <EventBody {...props} evento={evento} onInvite={() => setInviting(true)} />
      )}
    </Sheet>
  );
}

function EventBody(props: Props & { evento: AgendaEvent; onInvite: () => void }) {
  const { evento } = props;
  const editable = evento.mio && props.onEditar;
  return (
    <ScrollView contentContainerStyle={{ gap: 12 }} style={{ flexShrink: 1 }}>
      <Text testID="cuando-evento" className="-mt-1.5 px-2 text-[15px] text-on-surface-variant">{eventHours(evento, { now: new Date() })}</Text>
      {/* Whoever made it goes: it is not asked. */}
      {evento.mio ? null : <BotonesDeRsvp on="ground" eventId={evento.id} elegido={evento.myRsvp} enviando={props.enviando} onResponder={props.onResponder} />}
      <PlaceAndChat event={evento} me={props.credential.userId} />
      {evento.description ? (
        <FormCard>
          <Text selectable className="px-5 py-4 text-[16px] leading-6 text-on-surface">{evento.description}</Text>
        </FormCard>
      ) : null}
      <Attendees key={evento.id} event={evento} me={props.credential.userId} />
      {evento.puedoInvitar || editable ? (
        <View className="flex-row gap-2.5">
          {evento.puedoInvitar ? <Cta testID="btn-invitar-evento" tone="card" className="flex-1" label="Invitar" Icon={UserPlus} onPress={props.onInvite} /> : null}
          {editable ? <Cta testID="btn-editar-evento" tone="card" className="flex-1" label="Editar" Icon={Pencil} onPress={() => props.onEditar?.(evento)} /> : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

function PlaceAndChat({ event, me }: { event: AgendaEvent; me: string }) {
  const colors = useColores();
  const { location } = event;
  const origin = eventOrigin({
    chat: event.chat,
    creatorId: event.createdBy ?? '',
    invitedBy: event.attendees?.find((one) => one.userId === me)?.invitedBy,
    people: event.personas ?? {},
    me,
    agenda: agendaPorTelefono(),
  });
  if (!location && !origin.chat && !origin.by) return null;
  return (
    <FormCard>
      {location ? <FormRow testID="ubicacion-evento" Icon={MapPin} title={location} detail={placeHint(location)} accessibilityLabel={`${placeHint(location)}: ${location}`} right={<Navigation size={22} color={colors.primary} />} onPress={() => openPlace(location)} /> : null}
      {origin.chat || origin.by ? <FormRow testID="origen-evento" Icon={MessagesSquare} title={origin.chat || origin.by} detail={origin.chat ? origin.by : undefined} /> : null}
    </FormCard>
  );
}

/** «Van 8» with the first ones; all the answers, by answer, behind one tap. */
function Attendees({ event, me }: { event: AgendaEvent; me: string }) {
  const [all, setAll] = useState(false);
  const groups = asistentesPorRespuesta({ asistentes: event.attendees ?? [], personas: event.personas ?? {}, yo: me, agenda: agendaPorTelefono() });
  const view = attendeesView(groups);
  if (view.invited === 0) return null;
  if (all) {
    return groups.map((group) => (
      <View key={group.clave} testID={`asistentes-${group.clave}`} className="gap-2">
        <FormLabel title={group.titulo} count={group.nombres.length} />
        <FormCard>{group.nombres.map((name, index) => <Person key={`${name}-${index}`} name={name} />)}</FormCard>
      </View>
    ));
  }
  return (
    <View testID="asistentes-yes" className="gap-2">
      <FormLabel title="Van" count={view.going} />
      <FormCard>
        {view.shown.map((name, index) => <Person key={`${name}-${index}`} name={name} />)}
        {view.hasMore ? <FormRow flush testID="btn-ver-respuestas" title="Ver todas las respuestas" value={invitedText(view.invited)} valueTone="muted" onPress={() => setAll(true)} /> : null}
      </FormCard>
    </View>
  );
}

const Person = ({ name }: { name: string }) => <FormRow leading={<Avatar nombre={name} tamano={FACE} />} title={name} titleLines={1} />;

/** My contacts who are not invited yet. */
function InviteMore({ event, credential, onDone }: { event: AgendaEvent; credential: Props['credential']; onDone: () => void }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const invite = async () => {
    if (chosen.length === 0 || sending) return;
    setSending(true);
    const response = await agendaPost<{ agregados: number }>(`/events/${event.id}/invitar`, credential.jwt, { userIds: chosen });
    setSending(false);
    if (!response.ok) return setError(response.message ?? 'No se pudo invitar. Inténtalo de nuevo.');
    onDone();
  };
  return (
    <View className="gap-3">
      <View className="h-80 overflow-hidden rounded-[26px] bg-surface pt-3">
        <ContactPicker
          credential={credential}
          multiple
          selected={chosen}
          excluidos={(event.attendees ?? []).map((one) => one.userId)}
          vacio="Todos tus contactos ya están invitados."
          onToggle={(contact) => setChosen((before) => (before.includes(contact.id) ? before.filter((id) => id !== contact.id) : [...before, contact.id]))}
        />
      </View>
      <FormError text={error} centered />
      <Cta testID="btn-confirmar-invitar" disabled={chosen.length === 0} busy={sending} label={sending ? 'Invitando…' : chosen.length > 0 ? `Invitar (${chosen.length})` : 'Elige a quién'} onPress={() => void invite()} />
    </View>
  );
}

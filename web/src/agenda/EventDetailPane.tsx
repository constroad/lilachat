import { useState } from 'react';
import { ArrowLeft, MapPin, MessagesSquare, Navigation, Pencil, UserPlus } from 'lucide-react';
import { asistentesPorRespuesta, attendeesView, callLinkOf, eventHours, eventOrigin, invitedText, placeLinks, type AgendaEvent, type Contact, type Rsvp } from '@lilachat/shared';
import { api } from '../api';
import { ContactPicker } from '../contacts/ContactPicker';
import { Avatar } from '../ui/Avatar';
import { ChoicePills, Cta } from '../ui/form/FormActions';
import { FormCard, FormError, FormLabel, FormRow, FormStack } from '../ui/form/FormCard';
import { Overlay } from '../ui/Overlay';
import { useContacts } from './targetChat';
import { usePhoneNames } from './usePhoneNames';
import { useTopEscape } from './useTopEscape';

const ANSWERS: { key: Rsvp; label: string }[] = [
  { key: 'yes', label: 'Voy' },
  { key: 'maybe', label: 'Tal vez' },
  { key: 'no', label: 'No voy' },
];
const EMPTY_GROUP: Record<Rsvp | 'pending', string> = {
  yes: 'Nadie confirmó todavía.',
  maybe: 'Nadie respondió «tal vez».',
  no: 'Ningún participante rechazó la invitación.',
  pending: '',
};
const FACE = 36;

type PaneProps = { event: AgendaEvent; me: string; onAnswer: (rsvp: Rsvp) => void; /** Beside a list, the way back to it on a phone. */ onBack?: () => void };
type SheetProps = Omit<PaneProps, 'onBack'> & { jwt: string; onClose: () => void; /** Someone was added. */ onInvited?: () => void; /** Without it «Editar» is not offered. */ onEdit?: () => void };

/** An event in its own window, as the app's sheet (prototype `SHEETS.evento`, José 16/12). */
export function EventDetailSheet(props: SheetProps) {
  const { event } = props;
  const [inviting, setInviting] = useState(false);
  const close = () => (inviting ? setInviting(false) : props.onClose());
  useTopEscape(close);
  const editable = event.mio && props.onEdit;
  return (
    <Overlay
      look="sheet"
      title={event.title}
      header={
        <div className="pb-2 pt-1.5">
          <h2 className="break-words text-[22px] font-extrabold leading-tight tracking-[-0.01em]">{inviting ? 'Invitar a alguien' : event.title}</h2>
          {inviting ? null : <EventWhen event={event} />}
        </div>
      }
      onClose={close}
    >
      {inviting ? (
        <InviteMore event={event} jwt={props.jwt} onDone={() => (setInviting(false), props.onInvited?.())} />
      ) : (
        <FormStack>
          <EventBody event={event} me={props.me} onAnswer={props.onAnswer} />
          {event.puedoInvitar || editable ? (
            <div className="flex gap-2.5">
              {event.puedoInvitar ? <Cta testId="btn-invitar-evento" tone="card" Icon={UserPlus} onClick={() => setInviting(true)}>Invitar</Cta> : null}
              {editable ? <Cta testId="btn-editar-evento" tone="card" Icon={Pencil} onClick={() => props.onEdit?.()}>Editar</Cta> : null}
            </div>
          ) : null}
        </FormStack>
      )}
    </Overlay>
  );
}

/** The detail with its title, to put beside something else. */
export function EventDetailPane({ event, me, onAnswer, onBack }: PaneProps) {
  return (
    <FormStack>
      {onBack ? (
        <button type="button" data-testid="volver-a-pendientes" onClick={onBack} className="flex min-h-[44px] items-center gap-1 self-start text-sm text-on-surface-variant">
          <ArrowLeft size={16} /> Pendientes
        </button>
      ) : null}
      <div className="px-2">
        <h3 className="break-words text-[22px] font-extrabold leading-tight tracking-[-0.01em]">{event.title}</h3>
        <EventWhen event={event} />
      </div>
      <EventBody event={event} me={me} onAnswer={onAnswer} />
    </FormStack>
  );
}

const EventWhen = ({ event }: { event: AgendaEvent }) => <p className="mt-1 text-[15px] text-on-surface-variant">{eventHours(event, { now: new Date() })}</p>;

/** My answer, where it is, what it is about and who goes. */
function EventBody({ event, me, onAnswer }: Pick<PaneProps, 'event' | 'me' | 'onAnswer'>) {
  const agenda = usePhoneNames();
  const origin = eventOrigin({ chat: event.chat, creatorId: event.createdBy ?? '', invitedBy: event.attendees?.find((one) => one.userId === me)?.invitedBy, people: event.personas ?? {}, me, agenda });
  return (
    <div data-testid={`detalle-evento-${event.id}`} className="flex min-w-0 flex-col gap-3">
      {/* Whoever made it goes: it is not asked. */}
      {event.mio ? null : <ChoicePills grows on="ground" label="Tu respuesta" choices={ANSWERS.map((one) => ({ ...one, testId: `rsvp-${event.id}-${one.key}` }))} selected={event.myRsvp ? [event.myRsvp] : []} onPress={onAnswer} />}
      <FormCard>
        {event.location ? <PlaceRow location={event.location} /> : null}
        {origin.chat || origin.by ? <FormRow testId="origen-evento" Icon={MessagesSquare} title={origin.chat || origin.by} detail={origin.chat ? origin.by : undefined} /> : null}
      </FormCard>
      {event.description ? (
        <FormCard>
          <p className="whitespace-pre-wrap break-words px-5 py-4 text-base leading-normal">{event.description}</p>
        </FormCard>
      ) : null}
      <Attendees key={event.id} event={event} me={me} agenda={agenda} />
    </div>
  );
}

const WAY = 'grid min-h-[44px] place-items-center rounded-full px-3 text-sm font-bold text-primary hover:bg-primary/10';

/** Where it is and how to get there: the two maps, or the link of a video call. */
function PlaceRow({ location }: { location: string }) {
  const link = callLinkOf(location);
  const ways = placeLinks(location);
  return (
    <FormRow
      testId="ubicacion-evento"
      Icon={MapPin}
      title={location}
      detail={link ? 'Videollamada' : 'Cómo llegar'}
      right={
        link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className={WAY}>Abrir</a>
        ) : ways ? (
          <span className="-mr-2 flex shrink-0 items-center">
            <Navigation size={18} aria-hidden className="text-primary" />
            <a href={ways.maps} target="_blank" rel="noopener noreferrer" aria-label="Abrir en Google Maps" className={WAY}>Maps</a>
            <a href={ways.waze} target="_blank" rel="noopener noreferrer" aria-label="Abrir en Waze" className={WAY}>Waze</a>
          </span>
        ) : undefined
      }
    />
  );
}

/** «Van 8» with the first ones; all the answers, by answer, behind one click. */
function Attendees({ event, me, agenda }: { event: AgendaEvent; me: string; agenda: ReadonlyMap<string, string> }) {
  const [all, setAll] = useState(false);
  const groups = asistentesPorRespuesta({ asistentes: event.attendees ?? [], personas: event.personas ?? {}, yo: me, agenda, includeEmpty: true });
  const view = attendeesView(groups);
  if (view.invited === 0) return null;
  if (all) {
    return groups.map((group) => (
      <section key={group.clave} data-testid={`asistentes-${group.clave}`} className="flex flex-col gap-2">
        <FormLabel count={group.nombres.length}>{group.titulo}</FormLabel>
        {group.nombres.length === 0 ? <p className="px-2 text-sm text-on-surface-variant">{EMPTY_GROUP[group.clave]}</p> : <FormCard>{group.nombres.map((name, index) => <Person key={`${name}-${index}`} name={name} />)}</FormCard>}
      </section>
    ));
  }
  return (
    <section data-testid="asistentes-yes" className="flex flex-col gap-2">
      <FormLabel count={view.going}>Van</FormLabel>
      <FormCard>
        {view.shown.map((name, index) => <Person key={`${name}-${index}`} name={name} />)}
        {view.hasMore ? <FormRow flush testId="btn-ver-respuestas" title="Ver todas las respuestas" value={invitedText(view.invited)} valueTone="muted" onClick={() => setAll(true)} /> : null}
      </FormCard>
    </section>
  );
}

const Person = ({ name }: { name: string }) => <FormRow leading={<Avatar name={name} size={FACE} />} title={name} />;

/** My contacts who are not invited yet. */
function InviteMore({ event, jwt, onDone }: { event: AgendaEvent; jwt: string; onDone: () => void }) {
  const contacts = useContacts(jwt, true);
  const [chosen, setChosen] = useState<Contact[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const invited = new Set((event.attendees ?? []).map((one) => one.userId));
  const groups = (contacts ?? []).map((group) => ({ ...group, contacts: group.contacts.filter((one) => !invited.has(one.id)) })).filter((group) => group.contacts.length > 0);
  const toggle = (contact: Contact) => setChosen((before) => (before.some((one) => one.id === contact.id) ? before.filter((one) => one.id !== contact.id) : [...before, contact]));
  const invite = async () => {
    if (chosen.length === 0 || sending) return;
    setSending(true);
    const response = await api<{ agregados: number }>(`/agenda/events/${event.id}/invitar`, { jwt, body: { userIds: chosen.map((one) => one.id) } });
    setSending(false);
    if (!response.ok) return setError(response.message);
    onDone();
  };
  return (
    <FormStack>
      <div className="rounded-[26px] bg-surface p-4">
        <ContactPicker groups={groups} selected={chosen} onToggle={toggle} loading={contacts === null} multiple emptyText="Todos tus contactos ya están invitados." />
      </div>
      <FormError text={error} centered />
      <div className="sticky bottom-0">
        <Cta testId="btn-confirmar-invitar" disabled={chosen.length === 0} busy={sending} onClick={() => void invite()}>{sending ? 'Invitando…' : chosen.length > 0 ? `Invitar (${chosen.length})` : 'Elige a quién'}</Cta>
      </div>
    </FormStack>
  );
}

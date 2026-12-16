import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlarmClock, ChevronRight, MapPin } from 'lucide-react';
import {
  cuandoDelEvento,
  estadoDelEvento,
  ETIQUETA_DE_REPETICION,
  repeatLabel,
  formatEventWhen,
  lineaDePendientes,
  origenDelRecordatorio,
  type AgendaEvent,
  type AgendaReminder,
  type Rsvp,
  type TonoDelEstado,
} from '@lilachat/shared';
import { api } from '../api';
import { EmptyLine, LIST_ROW, ListCard, ListSkeleton, ROW_LINE, ROW_TITLE, RowTile, SectionLabel } from '../ui/ListCard';
import { SETTINGS_SWITCH } from '../ui/SettingsRow';
import { EventDetailPane } from './EventDetailPane';

type Linea = { recordatorios: AgendaReminder[]; vencidos: AgendaReminder[]; apagados: AgendaReminder[] };

const TONO: Record<TonoDelEstado, string> = {
  propio: 'font-semibold text-primary',
  pendiente: 'font-semibold text-warning',
  ok: 'font-semibold text-primary',
  neutro: '',
};
/** La web no tiene la agenda del teléfono: los nombres vienen del server. */
const SIN_AGENDA: ReadonlyMap<string, string> = new Map();
const DIA = new Intl.DateTimeFormat('es-PE', { weekday: 'short' });

/**
 * «Pendientes» en la web (José aprobó el 20/10), como la app: eventos y
 * recordatorios en UNA línea —Vencidos, Hoy, Mañana, Esta semana, Más
 * adelante— y al final los míos apagados, para prenderlos.
 */
export function LineaDePendientes({ jwt, me, onEditarRecordatorio }: { jwt: string; me: string; onEditarRecordatorio: (recordatorio: AgendaReminder) => void }) {
  const [eventos, setEventos] = useState<AgendaEvent[] | null>(null);
  // Pending 10 (design w3c-web-agenda): the event opened at the right; on a phone it takes the whole panel.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = eventos?.find((evento) => evento.id === selectedId) ?? null;
  const [linea, setLinea] = useState<Linea | null>(null);
  const [fallo, setFallo] = useState('');

  const cargar = useCallback(async () => {
    const [conEventos, conLinea] = await Promise.all([api<{ events: AgendaEvent[] }>('/agenda/events', { jwt }), api<Partial<Linea>>('/agenda/linea', { jwt })]);
    if (conEventos.ok) setEventos(conEventos.data.events);
    if (conLinea.ok) setLinea({ recordatorios: conLinea.data.recordatorios ?? [], vencidos: conLinea.data.vencidos ?? [], apagados: conLinea.data.apagados ?? [] });
    setFallo(!conEventos.ok ? conEventos.message : !conLinea.ok ? conLinea.message : '');
  }, [jwt]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const secciones = useMemo(() => (eventos && linea ? lineaDePendientes({ eventos, recordatorios: linea.recordatorios, vencidos: linea.vencidos, ahora: new Date() }) : null), [eventos, linea]);

  const responder = async (evento: AgendaEvent, rsvp: Rsvp) => {
    setEventos((antes) => antes?.map((uno) => (uno.id === evento.id ? { ...uno, myRsvp: rsvp } : uno)) ?? antes);
    const respuesta = await api(`/agenda/events/${evento.id}/rsvp`, { jwt, body: { rsvp } });
    if (!respuesta.ok) setFallo(respuesta.message);
    void cargar();
  };
  const prender = async (recordatorio: AgendaReminder) => {
    const respuesta = await api(`/agenda/reminders/${recordatorio._id}/toggle`, { jwt, body: { active: !recordatorio.active } });
    if (!respuesta.ok) setFallo(respuesta.message);
    void cargar();
  };

  if (secciones === null) {
    return fallo ? <p role="alert" className="py-4 text-center text-sm text-error">{fallo}</p> : <ListSkeleton testId="pendientes-cargando" />;
  }
  if (secciones.length === 0 && !linea?.apagados.length) {
    return <EmptyLine testId="pendientes-vacio">Nada pendiente. Los eventos y recordatorios de tus chats aparecen aquí, por cuándo tocan.</EmptyLine>;
  }
  return (
    <div className={selected ? 'md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:gap-3' : ''}>
    <div className={`space-y-3 ${selected ? 'hidden md:block' : ''}`}>
      {fallo ? <p role="alert" className="px-2.5 text-[13px] text-error">{fallo}</p> : null}
      {secciones.map((seccion) => (
        <section key={seccion.clave} data-testid={`seccion-${seccion.clave}`}>
          <SectionLabel>{seccion.titulo} · {seccion.items.length}</SectionLabel>
          <ListCard>
            {seccion.items.map((item) =>
              item.tipo === 'evento' ? (
                <EventRow key={`e-${item.id}`} evento={item.evento} selected={item.evento.id === selectedId} onOpen={() => setSelectedId(item.evento.id)} />
              ) : (
                <FilaDeRecordatorio key={`r-${item.id}`} recordatorio={item.recordatorio} cuando={item.cuando} vencido={seccion.clave === 'vencidos'} onEditar={() => onEditarRecordatorio(item.recordatorio)} />
              )
            )}
          </ListCard>
        </section>
      ))}
      {linea?.apagados.length ? (
        <section data-testid="seccion-apagados">
          <SectionLabel>Apagados · {linea.apagados.length}</SectionLabel>
          <ListCard>
            {linea.apagados.map((recordatorio) => (
              <FilaDeRecordatorio key={recordatorio._id} recordatorio={recordatorio} cuando={new Date(recordatorio.startsAt)} onEditar={() => onEditarRecordatorio(recordatorio)} onPrender={() => void prender(recordatorio)} />
            ))}
          </ListCard>
        </section>
      ) : null}
    </div>
    {selected ? (
      <div className="self-start rounded-[26px] bg-surface p-4">
        <EventDetailPane event={selected} me={me} onAnswer={(rsvp) => void responder(selected, rsvp)} onBack={() => setSelectedId(null)} />
      </div>
    ) : null}
    </div>
  );
}

function EventRow({ evento, selected, onOpen }: { evento: AgendaEvent; selected: boolean; onOpen: () => void }) {
  const inicio = new Date(evento.startsAt);
  const estado = estadoDelEvento(evento);
  return (
    <button type="button" data-testid={`pendiente-evento-${evento.id}`} aria-pressed={selected} onClick={onOpen} className={`${LIST_ROW} ${selected ? 'bg-primary/10' : 'hover:bg-background'}`}>
      <RowTile tone="event">
        <span className="grid place-items-center leading-none">
          <span className="text-[10px] font-bold">{DIA.format(inicio).replace('.', '')}</span>
          <span className="mt-0.5 text-base font-extrabold tabular-nums">{inicio.getDate()}</span>
        </span>
      </RowTile>
      <span className="min-w-0 flex-1">
        <span className={`block truncate ${ROW_TITLE}`}>{evento.title}</span>
        <span className={`block ${ROW_LINE}`}>{cuandoDelEvento(evento.startsAt, evento.endsAt)} · <span className={TONO[estado.tono]}>{estado.texto}</span></span>
        {evento.location ? <span className={`flex items-center gap-1 ${ROW_LINE}`}><MapPin size={13} className="shrink-0" /> <span className="truncate">{evento.location}</span></span> : null}
      </span>
      <ChevronRight size={20} className="shrink-0" />
    </button>
  );
}

/** When it rings (or rang), with how often it repeats. */
function cuandoSuena(recordatorio: AgendaReminder, cuando: Date, vencido?: boolean): string {
  const moment = formatEventWhen(cuando);
  if (vencido) return `Sonó ${moment.toLowerCase()}`;
  return recordatorio.recurrence === 'once' ? moment : `${repeatLabel(recordatorio.recurrence, recordatorio.repeat, ETIQUETA_DE_REPETICION[recordatorio.recurrence])} · ${moment}`;
}

function FilaDeRecordatorio(props: { recordatorio: AgendaReminder; cuando: Date; vencido?: boolean; onEditar: () => void; onPrender?: () => void }) {
  const { recordatorio } = props;
  return (
    <div data-testid={`pendiente-recordatorio-${recordatorio._id}`} className={`flex items-center gap-2 pr-4 hover:bg-background ${props.onPrender && !recordatorio.active ? 'opacity-70' : ''}`}>
      <button type="button" onClick={props.onEditar} className="flex min-h-[66px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
        <RowTile tone="reminder" Icon={AlarmClock} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate ${ROW_TITLE}`}>{recordatorio.title}</span>
          <span className={`block ${ROW_LINE}`}>
            <span>{cuandoSuena(recordatorio, props.cuando, props.vencido)}</span> · <span>{origenDelRecordatorio({ chat: recordatorio.chat, agenda: SIN_AGENDA })}</span>
          </span>
        </span>
        {props.vencido || props.onPrender ? null : <ChevronRight size={20} className="shrink-0" />}
      </button>
      {props.vencido ? (
        <button type="button" data-testid={`posponer-${recordatorio._id}`} onClick={props.onEditar} className="h-11 shrink-0 rounded-full bg-primary/10 px-4 text-[13px] font-bold text-primary">Posponer</button>
      ) : props.onPrender ? (
        <label className="grid h-11 shrink-0 cursor-pointer place-items-center">
          <input type="checkbox" role="switch" aria-label={`Prender «${recordatorio.title}»`} data-testid={`prender-${recordatorio._id}`} checked={recordatorio.active} onChange={props.onPrender} className={SETTINGS_SWITCH} />
        </label>
      ) : null}
    </div>
  );
}

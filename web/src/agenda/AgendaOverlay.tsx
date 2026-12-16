import { useCallback, useEffect, useState } from 'react';
import { AlarmClockPlus, BarChart3, CalendarPlus, ListPlus } from 'lucide-react';
import { tallyPoll, type AgendaPoll, type AgendaReminder } from '@lilachat/shared';
import { api } from '../api';
import { EmptyLine, ListSkeleton, ROW_TITLE, RowTile } from '../ui/ListCard';
import { Overlay, PageTitle } from '../ui/Overlay';
import { SegmentedTabs } from '../ui/SegmentedTabs';
import { LineaDePendientes } from './LineaDePendientes';
import { MisTareas } from './MisTareas';

type Pestana = 'pendientes' | 'tareas' | 'encuestas';
const TAB_LABEL: Record<Pestana, string> = { pendientes: 'Pendientes', tareas: 'Mis tareas', encuestas: 'Encuestas' };

/**
 * «Pendientes» en la web (José aprobó el 20/10; antes «Agenda»): la línea de
 * eventos y recordatorios por cuándo tocan, y las encuestas en su pestaña,
 * como la app. Arriba, crear un evento, una encuesta o un recordatorio propio.
 */
export function AgendaOverlay({
  jwt,
  myUserId,
  onClose,
  onCreateEvent,
  onCreatePoll,
  onCreateReminder,
  onEditarRecordatorio,
  chatNameOf,
  onOpenTask,
  pestanaInicial = 'pendientes',
}: {
  jwt: string;
  myUserId: string;
  onClose: () => void;
  onCreateEvent: () => void;
  onCreatePoll: () => void;
  onCreateReminder: () => void;
  onEditarRecordatorio: (recordatorio: AgendaReminder) => void;
  /** «Mis tareas» (backlog 30): the chat's name as the list shows it, and opening it on the checklist. */
  chatNameOf: (chatId: string) => string;
  onOpenTask: (chatId: string, seq?: number) => void;
  /** The phone's bar opens «Encuestas» straight away. */
  pestanaInicial?: Pestana;
}) {
  const [pestana, setPestana] = useState<Pestana>(pestanaInicial);
  const crear = [
    { id: 'btn-nuevo-evento', etiqueta: 'Evento', Icono: CalendarPlus, accion: onCreateEvent },
    { id: 'btn-nueva-encuesta', etiqueta: 'Encuesta', Icono: ListPlus, accion: onCreatePoll },
    { id: 'btn-nuevo-recordatorio', etiqueta: 'Recordatorio', Icono: AlarmClockPlus, accion: onCreateReminder },
  ];

  return (
    <Overlay look="page" tab title="Pendientes" header={<PageTitle title={pestana === 'encuestas' ? 'Encuestas' : 'Pendientes'} line="De todos tus chats" />} onClose={onClose} wide>
      <div className="mb-3 grid grid-cols-3 rounded-[26px] bg-surface py-1.5">
        {crear.map(({ id, etiqueta, Icono, accion }) => (
          <button key={id} type="button" data-testid={id} onClick={accion} className="flex min-h-[56px] flex-col items-center justify-center gap-1.5 rounded-[20px] px-1 text-xs font-bold hover:bg-background">
            <Icono size={22} className="text-primary" /> {etiqueta}
          </button>
        ))}
      </div>
      <div className="mb-3">
        <SegmentedTabs segments={(['pendientes', 'tareas', 'encuestas'] as const).map((clave) => ({ key: clave, label: TAB_LABEL[clave], testId: `pestana-${clave}` }))} active={pestana} onChange={setPestana} />
      </div>
      {pestana === 'pendientes' ? <LineaDePendientes jwt={jwt} me={myUserId} onEditarRecordatorio={onEditarRecordatorio} /> : pestana === 'tareas' ? <MisTareas jwt={jwt} me={myUserId} chatNameOf={chatNameOf} onOpen={onOpenTask} /> : <EncuestasAbiertas jwt={jwt} myUserId={myUserId} />}
    </Overlay>
  );
}

/** Las encuestas de mis chats, para votar sin entrar a cada uno. */
function EncuestasAbiertas({ jwt, myUserId }: { jwt: string; myUserId: string }) {
  const [polls, setPolls] = useState<AgendaPoll[] | null>(null);
  const cargar = useCallback(async () => {
    const respuesta = await api<{ polls: AgendaPoll[] }>('/agenda/polls', { jwt });
    setPolls(respuesta.ok ? respuesta.data.polls : []);
  }, [jwt]);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const votar = async (poll: AgendaPoll, indice: number) => {
    // El voto lo resuelve el server (una opción o varias, quitar el propio): se recarga.
    const resultado = await api(`/agenda/polls/${poll.id}/vote`, { jwt, body: { optionIndex: indice } });
    if (resultado.ok) void cargar();
  };

  if (polls === null) return <ListSkeleton testId="agenda-cargando" rows={2} />;
  if (polls.length === 0) return <EmptyLine>No hay encuestas abiertas. Crea una para decidir entre todos.</EmptyLine>;
  return (
    <section className="space-y-3">
      {polls.map((poll) => {
        // `closedAt` viaja como texto en JSON y el motor lo tipa como fecha.
        const conteo = tallyPoll({ ...poll, closedAt: poll.closedAt ? new Date(poll.closedAt) : null }, myUserId);
        return (
          <article key={poll.id} data-testid={`encuesta-${poll.id}`} className="rounded-[26px] bg-surface p-4">
            <div className="flex items-center gap-3">
              <RowTile tone="accent" Icon={BarChart3} />
              <h4 className={`min-w-0 flex-1 ${ROW_TITLE}`}>{poll.question}</h4>
            </div>
            <div className="mt-3">
              {conteo.map((opcion, indice) => (
                <button key={indice} type="button" data-testid={`votar-${poll.id}-${indice}`} aria-pressed={opcion.votedByMe} onClick={() => void votar(poll, indice)} className="relative mb-1.5 block min-h-[44px] w-full overflow-hidden rounded-[14px] bg-background px-3.5 py-2 text-left">
                  <span aria-hidden className={`absolute inset-y-0 left-0 ${opcion.votedByMe ? 'bg-primary/25' : 'bg-primary/10'}`} style={{ width: `${opcion.percent}%` }} />
                  <span className="relative flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{opcion.text}</span>
                    <span className="shrink-0 text-[12px] font-semibold text-on-surface-variant">{opcion.percent}%</span>
                  </span>
                </button>
              ))}
            </div>
          </article>
        );
      })}
    </section>
  );
}

import { BarChart3, Bell, CalendarPlus, Images, ListChecks, MapPin, type LucideIcon } from 'lucide-react';
import { TILE_TONE } from '../ui/ListCard';

type Option = { key: string; label: string; hint: string; Icon: LucideIcon; tone: keyof typeof TILE_TONE; testId: string; action: () => void };

/**
 * The «+» menu of the web chat, dressed as the prototype's «Adjuntar» sheet: a
 * floating panel with one solid tile per thing to add; what each does shows on
 * hover. The nudge and the winks live in the emoji panel (José, 21/10), not
 * here; the apps' actions live in the ⚡ (pending 111, José 28/10).
 */
export function AttachMenu(props: {
  onClose: () => void;
  onPickFile: () => void;
  onCreateEvent: () => void;
  onCreatePoll: () => void;
  onShareLocation?: () => void;
  onCreateChecklist?: () => void;
  onCreateReminder?: () => void;
}) {
  const options: Option[] = [
    { key: 'file', label: 'Foto o archivo', hint: 'Fotos, videos o documentos', Icon: Images, tone: 'accent', testId: 'btn-archivo-chat', action: props.onPickFile },
    ...(props.onShareLocation ? [{ key: 'location', label: 'Ubicación', hint: 'Dónde estás ahora', Icon: MapPin, tone: 'location' as const, testId: 'btn-ubicacion-chat', action: props.onShareLocation }] : []),
    { key: 'event', label: 'Evento', hint: 'Una reunión o una visita con fecha', Icon: CalendarPlus, tone: 'event', testId: 'btn-evento-chat', action: props.onCreateEvent },
    { key: 'poll', label: 'Encuesta', hint: 'Pregúntale al chat y vean los votos', Icon: BarChart3, tone: 'poll', testId: 'btn-encuesta-chat', action: props.onCreatePoll },
    ...(props.onCreateChecklist ? [{ key: 'checklist', label: 'Checklist', hint: 'Tareas que el chat va marcando', Icon: ListChecks, tone: 'checklist' as const, testId: 'btn-checklist-chat', action: props.onCreateChecklist }] : []),
    ...(props.onCreateReminder ? [{ key: 'reminder', label: 'Recordatorio', hint: 'Un aviso que suena en este chat', Icon: Bell, tone: 'reminder' as const, testId: 'btn-recordatorio-chat', action: props.onCreateReminder }] : []),
  ];
  return (
    <div data-testid="menu-adjuntar" role="group" aria-label="Adjuntar al chat" className="absolute bottom-[58px] left-0 z-20 max-h-[60dvh] w-[370px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-[30px] bg-sheet p-3 text-on-surface shadow-2xl ring-1 ring-outline/10">
      <div className="grid grid-cols-4 gap-x-1.5 gap-y-3.5 rounded-[22px] bg-surface px-1.5 py-4">
        {options.map(({ key, label, hint, Icon, tone, testId, action }) => (
          <button
            key={key}
            type="button"
            data-testid={testId}
            title={hint}
            onClick={() => {
              props.onClose();
              action();
            }}
            className="group flex min-w-0 flex-col items-center gap-1.5 text-center text-xs font-bold leading-4"
          >
            <span className={`grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[18px] transition-transform group-active:scale-95 ${TILE_TONE[tone]}`}>
              <Icon size={22} />
            </span>
            <span className="w-full break-words">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

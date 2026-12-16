import { useState } from 'react';
import { api } from '../api';
import { ContactPicker } from '../contacts/ContactPicker';
import { FieldError, Overlay, PrimaryButton } from '../ui/Overlay';
import { resolveTargetChat, useContacts, usePickedContacts, type TargetChat } from './targetChat';

/** Cuándo es el evento, en pasos que la gente usa de verdad. */
const CUANDO = [
  { label: 'En 1 hora', horas: 1 },
  { label: 'Esta tarde', horas: 6 },
  { label: 'Mañana', horas: 24 },
  { label: 'El fin de semana', horas: 72 },
];

export function CreateEventOverlay({
  jwt,
  chat,
  onClose,
  onCreated,
}: {
  jwt: string;
  /** Si viene, el evento cuelga de ESE chat y no se piden invitados. */
  chat?: TargetChat | null;
  onClose: () => void;
  onCreated: (chatId: string) => void;
}) {
  const groups = useContacts(jwt, !chat);
  const { selected, toggle } = usePickedContacts(true);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [horas, setHoras] = useState(24);
  const [cuandoExacto, setCuandoExacto] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const crear = async () => {
    if (guardando) return;
    if (!title.trim()) return setError('Ponle un nombre al evento.');

    setGuardando(true);
    setError('');
    const destino = await resolveTargetChat({
      jwt,
      fixedChatId: chat?.id,
      guests: selected,
      groupName: title,
    });
    if (!destino.ok) {
      setGuardando(false);
      return setError(destino.message);
    }

    // La fecha exacta gana sobre el atajo: quien se tomó el trabajo de escribir
    // el día y la hora no quiere «en 24 horas».
    const startsAt = cuandoExacto
      ? new Date(cuandoExacto)
      : new Date(Date.now() + horas * 3_600_000);

    const resultado = await api<{ id: string }>('/agenda/events', {
      jwt,
      body: {
        chatId: destino.chatId,
        title: title.trim(),
        location: location.trim() || undefined,
        startsAt: startsAt.toISOString(),
      },
    });
    setGuardando(false);

    if (!resultado.ok) return setError(resultado.message);
    onCreated(destino.chatId);
  };

  return (
    <Overlay
      title="Nuevo evento"
      onClose={onClose}
      footer={
        <>
          <PrimaryButton testId="btn-crear-evento" onClick={() => void crear()} disabled={guardando}>
            Crear evento
          </PrimaryButton>
          <FieldError>{error}</FieldError>
        </>
      }
    >
      <label className="block">
        <span className="text-[12px] font-semibold text-on-surface-variant">
          ¿Qué es? <span className="text-error">*</span>
        </span>
        <input
          data-testid="titulo-evento"
          value={title}
          onChange={(evento) => {
            setTitle(evento.target.value);
            setError('');
          }}
          placeholder="Almuerzo del domingo"
          aria-invalid={Boolean(error) && !title.trim()}
          className="mt-1 h-11 w-full rounded-xl border border-outline/25 bg-background px-3 text-sm outline-none focus:border-primary aria-[invalid=true]:border-error"
        />
      </label>

      <label className="mt-3 block">
        <span className="text-[12px] font-semibold text-on-surface-variant">¿Dónde?</span>
        <input
          data-testid="lugar-evento"
          value={location}
          onChange={(evento) => setLocation(evento.target.value)}
          placeholder="Casa de la abuela"
          className="mt-1 h-11 w-full rounded-xl border border-outline/25 bg-background px-3 text-sm outline-none focus:border-primary"
        />
      </label>

      <fieldset className="mt-4">
        <legend className="text-[12px] font-semibold text-on-surface-variant">¿Cuándo?</legend>
        {/* Rejilla y no una fila: en una sola línea «El fin de semana» se elide,
            y un atajo que no se lee entero no es un atajo. */}
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          {CUANDO.map((opcion) => (
            <button
              key={opcion.horas}
              type="button"
              aria-pressed={!cuandoExacto && horas === opcion.horas}
              onClick={() => {
                setHoras(opcion.horas);
                setCuandoExacto('');
              }}
              className={`min-h-[44px] min-w-0 rounded-xl px-2 text-[12px] font-medium transition-colors ${
                !cuandoExacto && horas === opcion.horas
                  ? 'bg-primary text-on-primary'
                  : 'bg-background text-on-surface-variant hover:bg-primary/10'
              }`}
            >
              <span className="block truncate">{opcion.label}</span>
            </button>
          ))}
        </div>
        <input
          type="datetime-local"
          data-testid="fecha-evento"
          value={cuandoExacto}
          onChange={(evento) => setCuandoExacto(evento.target.value)}
          className="mt-2 h-11 w-full rounded-xl border border-outline/25 bg-background px-3 text-sm outline-none focus:border-primary"
        />
      </fieldset>

      {chat ? (
        <p className="mt-4 rounded-xl bg-background px-3 py-2.5 text-[12px] leading-4 text-on-surface-variant">
          Se avisa en <strong className="font-semibold">{chat.name ?? 'esta conversación'}</strong>.
        </p>
      ) : (
        <div className="mt-4">
          <p className="text-[12px] font-semibold text-on-surface-variant">
            ¿A quién invitas? <span className="text-error">*</span>
          </p>
          <div className="mt-1">
            <ContactPicker
              groups={groups ?? []}
              selected={selected}
              onToggle={(contacto) => {
                toggle(contacto);
                setError('');
              }}
              loading={groups === null}
              multiple
            />
          </div>
        </div>
      )}
    </Overlay>
  );
}

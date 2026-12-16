import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { validatePoll } from '@lilachat/shared';
import { api } from '../api';
import { ContactPicker } from '../contacts/ContactPicker';
import { FieldError, Overlay, PrimaryButton } from '../ui/Overlay';
import { resolveTargetChat, useContacts, usePickedContacts, type TargetChat } from './targetChat';

export function CreatePollOverlay({
  jwt,
  chat,
  onClose,
  onCreated,
}: {
  jwt: string;
  chat?: TargetChat | null;
  onClose: () => void;
  onCreated: (chatId: string) => void;
}) {
  const groups = useContacts(jwt, !chat);
  const { selected, toggle } = usePickedContacts(true);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cambiarOpcion = (indice: number, valor: string) => {
    setOptions((actual) => actual.map((texto, i) => (i === indice ? valor : texto)));
    setError('');
  };

  const crear = async () => {
    if (guardando) return;
    // La MISMA validación que corre el server: si acá pasara algo que allá se
    // rechaza, el formulario se llena para morir al enviar.
    const invalido = validatePoll({ question, options });
    if (invalido) return setError(invalido);

    setGuardando(true);
    setError('');
    const destino = await resolveTargetChat({
      jwt,
      fixedChatId: chat?.id,
      guests: selected,
      groupName: question,
    });
    if (!destino.ok) {
      setGuardando(false);
      return setError(destino.message);
    }

    const resultado = await api<{ id: string }>('/agenda/polls', {
      jwt,
      body: {
        chatId: destino.chatId,
        question: question.trim(),
        options: options.map((texto) => texto.trim()).filter(Boolean),
        allowMultiple,
      },
    });
    setGuardando(false);

    if (!resultado.ok) return setError(resultado.message);
    onCreated(destino.chatId);
  };

  return (
    <Overlay
      title="Nueva encuesta"
      onClose={onClose}
      footer={
        <>
          <PrimaryButton
            testId="btn-crear-encuesta"
            onClick={() => void crear()}
            disabled={guardando}
          >
            Crear encuesta
          </PrimaryButton>
          <FieldError>{error}</FieldError>
        </>
      }
    >
      <label className="block">
        <span className="text-[12px] font-semibold text-on-surface-variant">
          Pregunta <span className="text-error">*</span>
        </span>
        <input
          data-testid="pregunta-encuesta"
          value={question}
          onChange={(evento) => {
            setQuestion(evento.target.value);
            setError('');
          }}
          placeholder="¿Dónde almorzamos el domingo?"
          aria-invalid={Boolean(error) && !question.trim()}
          className="mt-1 h-11 w-full rounded-xl border border-outline/25 bg-background px-3 text-sm outline-none focus:border-primary aria-[invalid=true]:border-error"
        />
      </label>

      <fieldset className="mt-4">
        <legend className="text-[12px] font-semibold text-on-surface-variant">
          Opciones <span className="text-error">*</span>
        </legend>
        {options.map((texto, indice) => (
          <div key={indice} className="mt-1.5 flex items-center gap-2">
            <input
              data-testid={`opcion-${indice}`}
              value={texto}
              onChange={(evento) => cambiarOpcion(indice, evento.target.value)}
              placeholder={`Opción ${indice + 1}`}
              className="h-11 min-w-0 flex-1 rounded-xl border border-outline/25 bg-background px-3 text-sm outline-none focus:border-primary"
            />
            {options.length > 2 ? (
              <button
                type="button"
                aria-label={`Quitar opción ${indice + 1}`}
                onClick={() => setOptions((actual) => actual.filter((_, i) => i !== indice))}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-background"
              >
                <Trash2 size={16} />
              </button>
            ) : null}
          </div>
        ))}
        {options.length < 10 ? (
          <button
            type="button"
            data-testid="agregar-opcion"
            onClick={() => setOptions((actual) => [...actual, ''])}
            className="mt-2 text-[13px] font-semibold text-primary"
          >
            + Agregar opción
          </button>
        ) : null}
      </fieldset>

      <label className="mt-4 flex items-center gap-3">
        <input
          type="checkbox"
          data-testid="varias-respuestas"
          checked={allowMultiple}
          onChange={(evento) => setAllowMultiple(evento.target.checked)}
          className="h-4 w-4 accent-[currentColor] text-primary"
        />
        <span className="text-sm">Se puede votar por varias</span>
      </label>

      {chat ? (
        <p className="mt-4 rounded-xl bg-background px-3 py-2.5 text-[12px] leading-4 text-on-surface-variant">
          Se pregunta en{' '}
          <strong className="font-semibold">{chat.name ?? 'esta conversación'}</strong>.
        </p>
      ) : (
        <div className="mt-4">
          <p className="text-[12px] font-semibold text-on-surface-variant">
            ¿A quién le preguntas? <span className="text-error">*</span>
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

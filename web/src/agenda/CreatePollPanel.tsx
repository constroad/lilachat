import { useCallback, useRef } from 'react';
import { CheckCheck, EyeOff, MessagesSquare, Plus, X } from 'lucide-react';
import { MIN_POLL_OPTIONS, pollPeopleLabel } from '@lilachat/shared';
import { ContactPicker } from '../contacts/ContactPicker';
import { Cta } from '../ui/form/FormActions';
import { FormCard, FormError, FormLabel, FormRow, FormStack, FormSwitch, FormText, RowCircle } from '../ui/form/FormCard';
import { Overlay } from '../ui/Overlay';
import { useHeldForm } from '../ui/useAskToClose';
import { useConfirm } from '../ui/useConfirm';
import { useContacts, type TargetChat } from './targetChat';
import { useNewPoll, type NewPoll } from './useNewPoll';

const MAX_OPTIONS = 10;

type Props = {
  jwt: string;
  /** Opened from a chat: that is where it goes, and it is not asked. */
  chat?: TargetChat | null;
  onClose: () => void;
  onCreated: (chatId: string) => void;
};

/** «Nueva encuesta» on the web (José 16/12, prototype `enueva`): the question, its options and who it goes to. */
export function CreatePollOverlay({ jwt, chat, onClose, onCreated }: Props) {
  const poll = useNewPoll({ jwt, fixedChatId: chat?.id, onCreated });
  const { draft } = poll;
  const { askToClose, dialog } = useAskToClose(poll, onClose);
  const footer = (
    <div className="flex flex-col gap-2">
      <FormError testId="error-formulario" text={poll.error} centered />
      <Cta testId="btn-crear-encuesta" disabled={!poll.ready} busy={poll.saving} onClick={() => void poll.submit()}>{poll.saving ? 'Creando…' : 'Crear encuesta'}</Cta>
    </div>
  );
  return (
    <Overlay look="page" title="Nueva encuesta" heading="" onClose={askToClose} footer={footer}>
      <FormStack>
        <h2 className="text-balance px-2 pb-1 text-[30px] font-extrabold leading-[1.12] tracking-[-0.02em]">Nueva encuesta</h2>
        <FormCard>
          <FormText big testId="pregunta-encuesta" placeholder="¿Qué quieres preguntar?" value={draft.question} onChange={(event) => poll.change({ set: 'question', text: event.target.value })} />
        </FormCard>
        <FormLabel>Opciones</FormLabel>
        <OptionsCard poll={poll} />
        <FormCard>
          <FormSwitch testId="varias-respuestas" Icon={CheckCheck} title="Permitir varias respuestas" detail="Cada persona puede elegir más de una" value={draft.allowMultiple} onChange={(on) => poll.change({ set: 'allowMultiple', on })} />
          <FormSwitch testId="resultados-anonimos" Icon={EyeOff} title="Resultados anónimos" detail="No se muestra quién votó" value={draft.anonymous} onChange={(on) => poll.change({ set: 'anonymous', on })} />
        </FormCard>
        {chat ? (
          <FormCard>
            <FormRow testId="encuesta-destino" Icon={MessagesSquare} title="Se envía a" value={chat.name ?? 'Esta conversación'} valueTone="muted" />
          </FormCard>
        ) : (
          <PeopleCard jwt={jwt} poll={poll} />
        )}
      </FormStack>
      {dialog}
    </Overlay>
  );
}

/** Leaving with something written asks first. Stable: `Overlay` listens to Escape with it. */
function useAskToClose(poll: NewPoll, onClose: () => void) {
  const { ask, dialog } = useConfirm();
  useHeldForm(poll.started);
  const now = useRef({ poll, onClose });
  now.current = { poll, onClose };
  const askToClose = useCallback(() => {
    if (now.current.poll.saving) return;
    if (!now.current.poll.started) return now.current.onClose();
    void ask({ title: '¿Descartar la encuesta?', text: 'Lo que escribiste se pierde.', confirmLabel: 'Descartar' }).then((sure) => sure && now.current.onClose());
  }, [ask]);
  return { askToClose, dialog };
}

function OptionsCard({ poll }: { poll: NewPoll }) {
  const { options } = poll.draft;
  const canRemove = options.length > MIN_POLL_OPTIONS;
  return (
    <FormCard>
      {options.map((option, index) => (
        <FormText
          key={option.key}
          testId={`opcion-${index}`}
          autoFocus={option.key >= MIN_POLL_OPTIONS}
          leading={<RowCircle>{index + 1}</RowCircle>}
          placeholder={`Opción ${index + 1}`}
          value={option.text}
          onChange={(event) => poll.change({ set: 'option', key: option.key, text: event.target.value })}
          right={
            canRemove ? (
              <button type="button" aria-label={`Quitar opción ${index + 1}`} onClick={() => poll.change({ remove: 'option', key: option.key })} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-background">
                <X size={20} />
              </button>
            ) : undefined
          }
        />
      ))}
      {options.length < MAX_OPTIONS ? <FormRow testId="agregar-opcion" Icon={Plus} title="Agregar opción" titleTone="accent" onClick={() => poll.change({ add: 'option' })} /> : null}
    </FormCard>
  );
}

/** One person is their chat; several are a group named after the question. */
function PeopleCard({ jwt, poll }: { jwt: string; poll: NewPoll }) {
  const groups = useContacts(jwt, true);
  const { people } = poll.draft;
  const names = pollPeopleLabel(people);
  return (
    <FormCard>
      <FormRow testId="encuesta-destino" Icon={MessagesSquare} title="Se envía a" value={names || 'Elige a quién'} valueTone={names ? 'accent' : 'muted'} />
      <div data-flush="" className="p-4">
        <ContactPicker groups={groups ?? []} selected={[...people]} onToggle={(person) => poll.change({ toggle: person })} loading={groups === null} multiple />
      </div>
    </FormCard>
  );
}

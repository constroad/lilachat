import { pollOptionDetail, resumenDeEncuesta, tallyPoll, type AgendaPoll, type PollTally } from '@lilachat/shared';
import { ChatCardError } from '../chat/tarjetas/ChatCard';
import { RoundCheck } from '../chat/tarjetas/RoundCheck';
import { TextLink } from '../ui/form/FormActions';
import { useConfirm } from '../ui/useConfirm';
import type { PollActions } from './usePollActions';

type OptionProps = { pollId: string; option: PollTally; detail: string; disabled: boolean; onVote: () => void };

/** One option (prototype `.op`): all of it is the vote; the bar behind the text moves once when a vote changes it. */
function PollOption({ pollId, option, detail, disabled, onVote }: OptionProps) {
  return (
    <button type="button" data-testid={`votar-${pollId}-${option.optionIndex}`} aria-pressed={option.votedByMe} disabled={disabled} onClick={onVote} className="relative mt-2 block min-h-[46px] w-full overflow-hidden rounded-[18px] bg-background px-3.5 py-3 text-left outline-none ring-inset ring-primary/60 focus-visible:ring-2 enabled:hover:ring-1 disabled:cursor-default">
      <span aria-hidden data-testid={`barra-${pollId}-${option.optionIndex}`} className="absolute inset-0 origin-left bg-primary/[0.24] transition-transform duration-[350ms] ease-[cubic-bezier(.2,.9,.25,1)] motion-reduce:transition-none" style={{ transform: `scaleX(${option.percent / 100})` }} />
      <span className="relative flex items-center gap-2.5 text-[15px] font-bold leading-5">
        <RoundCheck on={option.votedByMe} />
        <span className="min-w-0 flex-1 break-words">{option.text}</span>
        <span className="shrink-0 tabular-nums">{option.percent} %</span>
      </span>
      {detail ? <span className="relative ml-8 mt-0.5 block text-[13px] leading-[18px] text-on-surface-variant">{detail}</span> : null}
    </button>
  );
}

/** «Resultados anónimos», «Varias respuestas»: under the question, in the list and in the chat. */
export const pollModes = (poll: AgendaPoll): string => [poll.allowMultiple ? 'Varias respuestas' : '', poll.anonymous ? 'Resultados anónimos' : ''].filter(Boolean).join(' · ');

/** The options of a poll and its foot, the same in «Encuestas» and in the chat. Whoever asked closes it or deletes it, confirmed first. */
export function PollBallot(props: { poll: AgendaPoll; me: string; agenda: ReadonlyMap<string, string>; actions: PollActions }) {
  const { poll, me, actions } = props;
  const confirm = useConfirm();
  const closed = Boolean(poll.closedAt);
  const busy = actions.busy === poll.id;
  const tally = tallyPoll({ ...poll, closedAt: poll.closedAt ? new Date(poll.closedAt) : null }, me);
  const askToClose = async () => {
    if (await confirm.ask({ title: '¿Cerrar la encuesta?', text: 'Ya nadie podrá votar. Los resultados quedan a la vista.', confirmLabel: 'Cerrar' })) void actions.close(poll);
  };
  const askToDelete = async () => {
    if (await confirm.ask({ title: '¿Eliminar la encuesta?', text: 'Se borra para todos los del chat.', confirmLabel: 'Eliminar' })) void actions.remove(poll);
  };
  return (
    <div>
      {tally.map((option) => (
        <PollOption
          key={option.optionIndex}
          pollId={poll.id}
          option={option}
          detail={pollOptionDetail({ votes: poll.options[option.optionIndex]?.votes ?? [], people: poll.personas ?? {}, me, agenda: props.agenda, anonymous: poll.anonymous })}
          disabled={closed}
          onVote={() => void actions.vote(poll, option.optionIndex)}
        />
      ))}
      <ChatCardError text={actions.errors[poll.id]} />
      <div className="mt-1 flex min-h-[44px] items-center">
        <p data-testid={`resumen-${poll.id}`} className="min-w-0 flex-1 text-[13px] text-on-surface-variant">{resumenDeEncuesta({ opciones: poll.options, cerrada: closed })}</p>
        {poll.esMia ? (
          <span className="-mr-2 flex shrink-0">
            {closed ? null : <TextLink testId={`cerrar-encuesta-${poll.id}`} label="Cerrar la encuesta" tone="accent" disabled={busy} className="px-2" onClick={() => void askToClose()}>Cerrar</TextLink>}
            <TextLink testId={`eliminar-encuesta-${poll.id}`} label="Eliminar la encuesta" tone="danger" disabled={busy} className="px-2" onClick={() => void askToDelete()}>Eliminar</TextLink>
          </span>
        ) : null}
      </div>
      {confirm.dialog}
    </div>
  );
}

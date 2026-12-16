import { useCallback, useEffect, useState } from 'react';
import { Plus, RotateCw } from 'lucide-react';
import { origenDeEncuesta, type AgendaPoll } from '@lilachat/shared';
import { api } from '../api';
import { EmptyLine } from '../ui/ListCard';
import { Overlay, PageTitle } from '../ui/Overlay';
import { PollBallot, pollModes } from './PollBallot';
import { usePhoneNames } from './usePhoneNames';
import { usePollActions, type PollActions } from './usePollActions';

/** «Encuestas» on the web (José 16/12, prototype `elista`): a page of the bar, with its «+» at the top right. */
export function PollsPage(props: { jwt: string; me: string; onCreate: () => void; onClose: () => void }) {
  const create = (
    <button type="button" data-testid="btn-nueva-encuesta" aria-label="Nueva encuesta" title="Nueva encuesta" onClick={props.onCreate} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface">
      <Plus size={24} />
    </button>
  );
  return (
    <Overlay look="page" tab wide title="Encuestas" header={<PageTitle title="Encuestas" line="De todos tus chats" action={create} />} onClose={props.onClose}>
      <PollList jwt={props.jwt} me={props.me} />
    </Overlay>
  );
}

/** The polls of my chats, to vote without going into each one. */
export function PollList({ jwt, me }: { jwt: string; me: string }) {
  const [polls, setPolls] = useState<AgendaPoll[] | null>(null);
  const [failed, setFailed] = useState(false);
  const agenda = usePhoneNames();
  const load = useCallback(async () => {
    const response = await api<{ polls: AgendaPoll[] }>('/agenda/polls', { jwt });
    // Without a connection it is NOT «no polls»: what there was stays, and it says so.
    setFailed(!response.ok);
    if (response.ok) setPolls(response.data.polls);
  }, [jwt]);
  useEffect(() => {
    void load();
  }, [load]);
  const replace = (id: string, next: AgendaPoll | null) => setPolls((before) => (before ?? []).flatMap((poll) => (poll.id !== id ? [poll] : next ? [next] : [])));
  const actions = usePollActions({ jwt, me, replace, reload: () => void load() });

  return (
    <section className="space-y-3">
      {failed ? (
        <button type="button" data-testid="encuestas-error" onClick={() => void load()} className="flex min-h-[44px] w-full items-center gap-2 rounded-2xl bg-error/10 px-4 py-3 text-left text-[13px] text-error">
          <RotateCw size={16} className="shrink-0" aria-hidden /> No se pudo actualizar. Clic para reintentar.
        </button>
      ) : null}
      {polls === null ? (
        failed ? null : <LoadingCards />
      ) : polls.length === 0 ? (
        <EmptyLine testId="encuestas-vacio">No hay encuestas. Crea una para decidir entre todos.</EmptyLine>
      ) : (
        polls.map((poll) => <PollCard key={poll.id} poll={poll} me={me} agenda={agenda} actions={actions} />)
      )}
    </section>
  );
}

/** One poll of the list: which chat and who asked over the question (prototype `.pc`). */
function PollCard(props: { poll: AgendaPoll; me: string; agenda: ReadonlyMap<string, string>; actions: PollActions }) {
  const { poll } = props;
  const source = origenDeEncuesta({ chat: poll.chat, autor: poll.autor, yo: props.me, agenda: props.agenda });
  const modes = pollModes(poll);
  return (
    <article data-testid={`encuesta-${poll.id}`} className="rounded-[26px] bg-surface px-4 pb-2 pt-4">
      {source ? <p data-testid={`origen-${poll.id}`} className="truncate text-[13px] text-on-surface-variant">{source}</p> : null}
      <h3 className="break-words text-[17px] font-extrabold leading-[22px]">{poll.question}</h3>
      {modes ? <p className="mt-0.5 text-[13px] text-on-surface-variant">{modes}</p> : null}
      <PollBallot {...props} />
    </article>
  );
}

const LoadingCards = () => (
  <div data-testid="agenda-cargando" className="space-y-3">
    {[0, 1].map((index) => <div key={index} className="h-48 animate-pulse rounded-[26px] bg-surface motion-reduce:animate-none" />)}
  </div>
);

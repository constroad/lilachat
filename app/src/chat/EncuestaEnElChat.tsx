import { ChartNoAxesColumn } from 'lucide-react-native';
import { pollCardLabel, type CardAuthor } from '@lilachat/shared';
import type { AgendaPoll } from '../agenda/agendaApi';
import { PollBallot, pollModes } from '../agenda/PollBallot';
import { useAccionesDeEncuesta } from '../agenda/useAccionesDeEncuesta';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { ChatCard, ChatCardGone, ChatCardPending } from './cards/ChatCard';
import { useChatCard } from './cards/useChatCard';

type Props = {
  pollId: string;
  jwt: string;
  yo: string;
  /** «Encuesta de Ana Torres»: where nothing around the card says who asked. */
  author?: CardAuthor;
  onLongPress?: () => void;
};

/** The poll INSIDE the chat (José, 18/10): voted right here, with the options and actions of «Encuestas». */
export function EncuestaEnElChat({ pollId, jwt, yo, author, onLongPress }: Props) {
  const { value: poll, failed, load, put } = useChatCard<AgendaPoll>({ type: 'encuesta', id: pollId, route: `/polls/${pollId}`, field: 'poll', jwt });
  const actions = useAccionesDeEncuesta({ jwt, yo, reemplazar: (_id, next) => put(next), recargar: () => void load() });

  if (poll === null) return <ChatCardGone text="Esta encuesta ya no está disponible." />;
  if (poll === undefined) return <ChatCardPending failed={failed} failedText="No se pudo cargar la encuesta." testID={`encuesta-reintentar-${pollId}`} onRetry={() => void load()} />;
  return (
    <ChatCard testID={`encuesta-${poll.id}`} Icon={ChartNoAxesColumn} label={pollCardLabel(author)} title={poll.question} lines={[{ text: pollModes(poll) }]}>
      <PollBallot
        poll={poll}
        me={yo}
        agenda={agendaPorTelefono()}
        busy={actions.ocupada === poll.id}
        error={actions.errores[poll.id]}
        onVote={(index) => void actions.votar(poll, index)}
        onClose={() => void actions.cerrar(poll)}
        onDelete={() => void actions.eliminar(poll)}
        onLongPress={onLongPress}
      />
    </ChatCard>
  );
}

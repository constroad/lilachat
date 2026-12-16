import { ChartNoAxesColumn } from 'lucide-react';
import { pollCardLabel, type AgendaPoll, type CardAuthor } from '@lilachat/shared';
import { PollBallot, pollModes } from '../../agenda/PollBallot';
import { usePhoneNames } from '../../agenda/usePhoneNames';
import { usePollActions } from '../../agenda/usePollActions';
import { useConversacion } from '../contextoDeLaConversacion';
import { ChatCard } from './ChatCard';
import { TarjetaCargando, TarjetaConFallo, TarjetaQueNoEsta } from './EstadosDeTarjeta';
import { useTarjeta } from './useTarjeta';

/**
 * The poll INSIDE the chat (W3c, 20/10): voted right here, optimistic and with a way back, as the app.
 * `author`: nothing around the card says who asked, so its label does.
 */
export function EncuestaEnElChat({ id, author }: { id: string; author?: CardAuthor }) {
  const { jwt, yo } = useConversacion();
  const agenda = usePhoneNames();
  const { valor: poll, fallo, cargar, reemplazar } = useTarjeta<AgendaPoll>({ tipo: 'encuesta', id, ruta: `/agenda/polls/${id}`, campo: 'poll', jwt });
  const actions = usePollActions({ jwt, me: yo, replace: (_id, next) => reemplazar(next), reload: () => void cargar() });
  if (poll === null) return <TarjetaQueNoEsta texto="Esta encuesta ya no está disponible." />;
  if (poll === undefined) return fallo ? <TarjetaConFallo texto="No se pudo cargar la encuesta." onReintentar={() => void cargar()} /> : <TarjetaCargando />;
  return (
    <ChatCard testId={`encuesta-en-chat-${id}`} Icon={ChartNoAxesColumn} label={pollCardLabel(author)} title={poll.question} lines={[pollModes(poll)]}>
      <PollBallot poll={poll} me={yo} agenda={agenda} actions={actions} />
    </ChatCard>
  );
}

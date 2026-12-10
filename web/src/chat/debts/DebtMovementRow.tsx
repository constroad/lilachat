import { BotonDeHilo } from '../BotonDeHilo';
import { useConversacion } from '../contextoDeLaConversacion';
import { ChipDeHilo } from '../hilos/ChipDeHilo';
import { MenuDelMensaje } from '../MenuDelMensaje';
import { BotonDeReaccionar } from '../reacciones/BotonDeReaccionar';
import { PastillaDeReacciones } from '../reacciones/PastillaDeReacciones';
import type { MensajeEnPantalla } from '../types';
import { DebtMovementCard, isOnMySide, movementOfMessage } from './DebtMovementCard';
import { useDebt } from './debtStore';

/**
 * A movement in the conversation: every card is mine, but the side says which
 * way the money went (design du-03: «Luis te prestó» on the left, «Pagaste» on
 * the right; on a computer they all read down the left). It keeps the actions
 * of any message.
 */
export function DebtMovementRow({ message, grouped }: { message: MensajeEnPantalla; grouped: boolean }) {
  const { jwt, nombres, photos, onAbrirHilo, hiloConNuevas } = useConversacion();
  const { debt } = useDebt(jwt, message.ref?.id).state;
  const movement = movementOfMessage(debt, message.seq);
  const right = debt && movement ? isOnMySide(debt, movement) : true;
  return (
    <div data-testid={`mensaje-${message.clientKey}`} className={`group flex items-start gap-1 ${grouped ? 'mt-1.5' : 'mt-2'} ${right ? 'flex-row-reverse lg:flex-row' : ''}`}>
      <div className={`flex min-w-0 flex-col ${right ? 'items-end lg:items-start' : 'items-start'}`}>
        <DebtMovementCard message={message} />
        {message.reacciones?.length ? <PastillaDeReacciones mensaje={message} mio={right} /> : null}
        {message.hilo && message.hilo.respuestas > 0 && onAbrirHilo ? <ChipDeHilo seq={message.seq} hilo={message.hilo} nombres={nombres} photos={photos} nuevas={hiloConNuevas?.(message.seq) ?? false} onAbrir={onAbrirHilo} /> : null}
      </div>
      {/* Stacked: in one line they would take the card's width on a phone. */}
      <div className="flex shrink-0 flex-col items-center gap-1 self-center">
        <BotonDeReaccionar mensaje={message} mio={right} />
        <BotonDeHilo mensaje={message} />
        <MenuDelMensaje mensaje={message} mio />
      </div>
    </div>
  );
}

import { AlarmClock, Pencil } from 'lucide-react';
import { advanceSummary, primerEnlace, reminderCardLine, type AgendaReminder } from '@lilachat/shared';
import { PlaceLinksWeb } from '../../agenda/PlaceLinksWeb';
import { useConversacion } from '../contextoDeLaConversacion';
import { TarjetaDeEnlace } from '../TarjetaDeEnlace';
import { TextoDelMensaje } from '../TextoDelMensaje';
import { useVistaPrevia } from '../useVistaPrevia';
import { CardButton, ChatCard } from './ChatCard';
import { TarjetaCargando, TarjetaConFallo, TarjetaQueNoEsta } from './EstadosDeTarjeta';
import { useTarjeta } from './useTarjeta';

/**
 * The reminder INSIDE the chat (W3c, 20/10): what, when it rings, its place, the note with its links (the
 * first with its card) and the photo. All of it is already here, so it opens nothing; whoever may (in a
 * group, its admins; in a 1:1 or a draft, anyone) edits it.
 */
export function RecordatorioEnElChat({ id }: { id: string }) {
  const { jwt, nombres, yo, onEditarRecordatorio } = useConversacion();
  const { valor: reminder, fallo, cargar } = useTarjeta<AgendaReminder>({ tipo: 'recordatorio', id, ruta: `/agenda/reminders/${id}`, campo: 'reminder', jwt });
  const preview = useVistaPrevia(reminder?.note ? primerEnlace(reminder.note) : null, jwt);
  if (reminder === null) return <TarjetaQueNoEsta texto="Este recordatorio ya no está." />;
  if (reminder === undefined) return fallo ? <TarjetaConFallo texto="No se pudo cargar el recordatorio." onReintentar={() => void cargar()} /> : <TarjetaCargando />;

  return (
    <ChatCard
      testId={`recordatorio-en-chat-${id}`}
      Icon={AlarmClock}
      label="Recordatorio"
      title={reminder.title}
      lines={[reminderCardLine(reminder), advanceSummary(reminder.advance)]}
      photo={reminder.imageUrl}
      aside={onEditarRecordatorio ? <CardButton testId={`editar-recordatorio-${id}`} label="Editar el recordatorio" Icon={Pencil} onClick={() => onEditarRecordatorio(reminder)} /> : null}
    >
      <PlaceLinksWeb location={reminder.location} />
      {reminder.note ? (
        <div className="mt-2 text-sm">
          <TextoDelMensaje clave={`recordatorio-${id}`} texto={reminder.note} nombres={nombres} yo={yo} mio={false} />
        </div>
      ) : null}
      {preview ? <div className="mt-2"><TarjetaDeEnlace vista={preview} mio={false} /></div> : null}
    </ChatCard>
  );
}

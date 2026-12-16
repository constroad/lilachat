import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { GUESTS_IN_SIGHT, type Contact } from '@lilachat/shared';
import { ContactPicker } from '../contacts/ContactPicker';
import { Avatar } from '../ui/Avatar';
import { FormCard, FormRow } from '../ui/form/FormCard';
import { useContacts } from './targetChat';

const FACE = 32;

/** Who is invited, with their faces; a click opens the contacts under the row. */
export function GuestsCard({ jwt, guests, onToggle }: { jwt: string; guests: Contact[]; onToggle: (contact: Contact) => void }) {
  const groups = useContacts(jwt, true);
  const [open, setOpen] = useState(false);
  const rest = guests.length - GUESTS_IN_SIGHT;
  const faces = (
    <span className="flex shrink-0">
      {guests.slice(0, GUESTS_IN_SIGHT).map((guest, index) => (
        <span key={guest.id} className={`rounded-full ring-2 ring-surface ${index > 0 ? '-ml-1.5' : ''}`}>
          <Avatar name={guest.name ?? guest.phone} size={FACE} />
        </span>
      ))}
      {rest > 0 ? <span className="-ml-1.5 grid h-8 min-w-8 place-items-center rounded-full bg-surface-variant px-1.5 text-xs font-bold text-on-surface-variant ring-2 ring-surface">+{rest}</span> : null}
    </span>
  );
  return (
    <FormCard>
      <FormRow
        testId="fila-invitados"
        Icon={UserPlus}
        title="Invitados"
        label={guests.length > 0 ? `Invitados: ${guests.length} elegidos` : 'Invitados: elegir'}
        value={guests.length === 0 ? 'Elegir' : undefined}
        right={guests.length > 0 ? faces : undefined}
        expanded={open}
        onClick={() => setOpen((before) => !before)}
      >
        {open ? (
          <div className="px-4 pb-4">
            <ContactPicker groups={groups ?? []} selected={guests} onToggle={onToggle} loading={groups === null} multiple />
          </div>
        ) : null}
      </FormRow>
    </FormCard>
  );
}

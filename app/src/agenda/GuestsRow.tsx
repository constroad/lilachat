import { useState } from 'react';
import { Text, View } from 'react-native';
import { UserPlus } from 'lucide-react-native';
import { GUESTS_IN_SIGHT, type Contact } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { ContactPicker } from '../contacts/ContactPicker';
import { Avatar } from '../ui/Avatar';
import { Cta } from '../ui/form/FormActions';
import { FormRow } from '../ui/form/FormCard';
import { Sheet } from '../ui/Sheet';
import { SheetTitle } from '../ui/SheetMenu';

const FACE = 32;

export const toggledGuest = (guests: Contact[], contact: Contact): Contact[] =>
  guests.some((one) => one.id === contact.id) ? guests.filter((one) => one.id !== contact.id) : [...guests, contact];

/** Who is invited, with their faces; a tap opens the contacts (prototype, 16/12). */
export function GuestsRow(props: { credential: Credential; guests: Contact[]; onChange: (guests: Contact[]) => void }) {
  const { guests } = props;
  const [picking, setPicking] = useState(false);
  return (
    <>
      <FormRow
        testID="fila-invitados"
        Icon={UserPlus}
        title="Invitados"
        value={guests.length === 0 ? 'Elegir' : undefined}
        right={guests.length > 0 ? <Faces guests={guests} /> : undefined}
        accessibilityLabel={guests.length === 0 ? 'Invitados: elegir' : `Invitados: ${guests.length} elegidos`}
        onPress={() => setPicking(true)}
      />
      <Sheet visible={picking} onClose={() => setPicking(false)} testID="hoja-invitados" className="px-2" dragArea="handle" height="85%" keyboard="keep">
        <SheetTitle onClose={() => setPicking(false)}>Invitados</SheetTitle>
        <View className="min-h-0 flex-1">
          <ContactPicker credential={props.credential} multiple selected={guests.map((one) => one.id)} onToggle={(contact) => props.onChange(toggledGuest(guests, contact))} />
        </View>
        <View className="px-2 pt-2">
          <Cta testID="btn-listo-invitados" label={guests.length > 0 ? `Listo (${guests.length})` : 'Listo'} onPress={() => setPicking(false)} />
        </View>
      </Sheet>
    </>
  );
}

/** The first faces, one over the other, and how many more. */
function Faces({ guests }: { guests: readonly Contact[] }) {
  const rest = guests.length - GUESTS_IN_SIGHT;
  return (
    <View className="flex-row">
      {guests.slice(0, GUESTS_IN_SIGHT).map((guest, index) => (
        <View key={guest.id} className={`rounded-full border-2 border-surface ${index > 0 ? '-ml-2' : ''}`}>
          <Avatar nombre={guest.name ?? guest.phone} tamano={FACE} />
        </View>
      ))}
      {rest > 0 ? <FacesLeft count={rest} /> : null}
    </View>
  );
}

function FacesLeft({ count }: { count: number }) {
  return (
    <View className="-ml-2 h-9 min-w-[36px] items-center justify-center rounded-full border-2 border-surface bg-surface-variant px-1.5">
      <Text className="text-[12px] font-bold text-on-surface-variant" allowFontScaling={false}>{`+${count}`}</Text>
    </View>
  );
}

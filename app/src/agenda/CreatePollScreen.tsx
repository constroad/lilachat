import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Alert } from '../ui/ask/alert';
import { CheckCheck, EyeOff, MessagesSquare, Plus, X } from 'lucide-react-native';
import { MIN_POLL_OPTIONS, pollPeopleLabel } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { ContactPicker } from '../contacts/ContactPicker';
import { Cta } from '../ui/form/FormActions';
import { FormCard, FormError, FormLabel, FormRow, FormSwitch, FormText, RowCircle } from '../ui/form/FormCard';
import { FormPage } from '../ui/form/FormPage';
import { Modal } from '../ui/Modal';
import { Sheet } from '../ui/Sheet';
import { SheetTitle } from '../ui/SheetMenu';
import { useColores } from '../ui/tema';
import { useNewPoll, type NewPoll } from './useNewPoll';

type Props = {
  visible: boolean;
  credential: Credential;
  /** Opened from a conversation: that is where it goes, and it is not asked. */
  fixedChat?: { id: string; name: string };
  onClose: () => void;
  onCreated: () => void;
};

/** «Nueva encuesta» (José 16/12, prototype `enueva`): the question, its options and who it goes to. */
export function CreatePollScreen({ visible, credential, fixedChat, onClose, onCreated }: Props) {
  const poll = useNewPoll({ jwt: credential.jwt, fixedChatId: fixedChat?.id, onCreated: () => (onCreated(), onClose()) });
  const { draft } = poll;
  const [picking, setPicking] = useState(false);
  /** The arrow and Android's back, which also comes when the keyboard is put away: nothing written is thrown away without asking. */
  const askToClose = () => {
    if (poll.saving) return;
    if (!poll.started) return onClose();
    Alert.alert('¿Descartar la encuesta?', 'Lo que escribiste se pierde.', [{ text: 'Seguir', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: onClose }]);
  };
  const footer = (
    <>
      <FormError testID="error-crear" text={poll.error} centered />
      <Cta testID="btn-guardar" label={poll.saving ? 'Creando…' : 'Crear encuesta'} busy={poll.saving} disabled={!poll.ready} onPress={() => void poll.submit()} />
    </>
  );
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={askToClose}>
      <FormPage testID="crear-poll" backTestID="btn-cerrar-crear" title="Nueva encuesta" onBack={askToClose} footer={footer}>
        <FormCard>
          <FormText big multiline submitBehavior="blurAndSubmit" testID="input-titulo" placeholder="¿Qué quieres preguntar?" value={draft.question} onChangeText={(text) => poll.change({ set: 'question', text })} />
        </FormCard>
        <FormLabel title="Opciones" />
        <OptionsCard poll={poll} />
        <FormCard>
          <FormSwitch testID="switch-multiple" Icon={CheckCheck} title="Permitir varias respuestas" detail="Cada persona puede elegir más de una" value={draft.allowMultiple} onChange={(on) => poll.change({ set: 'allowMultiple', on })} />
          <FormSwitch testID="switch-anonimo" Icon={EyeOff} title="Resultados anónimos" detail="No se muestra quién votó" value={draft.anonymous} onChange={(on) => poll.change({ set: 'anonymous', on })} />
        </FormCard>
        <FormCard>
          {fixedChat ? (
            <FormRow testID="encuesta-destino" Icon={MessagesSquare} title="Se envía a" value={fixedChat.name} valueTone="muted" />
          ) : (
            <FormRow testID="encuesta-destino" Icon={MessagesSquare} title="Se envía a" value={pollPeopleLabel(draft.people) || 'Elegir'} chevron onPress={() => setPicking(true)} />
          )}
        </FormCard>
      </FormPage>
      <PeopleSheet visible={picking} credential={credential} poll={poll} onClose={() => setPicking(false)} />
    </Modal>
  );
}

function OptionsCard({ poll }: { poll: NewPoll }) {
  const { options } = poll.draft;
  return (
    <FormCard>
      {options.map((option, index) => (
        <OptionRow key={option.key} index={index} text={option.text} focus={option.key >= MIN_POLL_OPTIONS} onChange={(text) => poll.change({ set: 'option', key: option.key, text })} onRemove={options.length > MIN_POLL_OPTIONS ? () => poll.change({ remove: 'option', key: option.key }) : undefined} />
      ))}
      <FormRow testID="btn-agregar-opcion" Icon={Plus} title="Agregar opción" titleTone="accent" onPress={() => poll.change({ add: 'option' })} />
    </FormCard>
  );
}

type OptionRowProps = { index: number; text: string; /** One that was added: it is written next. */ focus: boolean; onChange: (text: string) => void; onRemove?: () => void };

function OptionRow({ index, text, focus, onChange, onRemove }: OptionRowProps) {
  const colors = useColores();
  const remove = onRemove ? (
    <Pressable testID={`btn-quitar-opcion-${index}`} accessibilityRole="button" accessibilityLabel={`Quitar la opción ${index + 1}`} onPress={onRemove} className="-mr-2 h-11 w-11 items-center justify-center rounded-full">
      <X size={20} color={colors['on-surface-variant']} />
    </Pressable>
  ) : undefined;
  return <FormText testID={`input-opcion-${index}`} leading={<RowCircle><Text className="text-[15px] font-bold text-primary">{index + 1}</Text></RowCircle>} placeholder={`Opción ${index + 1}`} value={text} autoFocus={focus} onChangeText={onChange} right={remove} />;
}

/** Who it goes to: one person is their chat, several are a group named after the question. */
function PeopleSheet({ visible, credential, poll, onClose }: { visible: boolean; credential: Credential; poll: NewPoll; onClose: () => void }) {
  const { people } = poll.draft;
  return (
    <Sheet visible={visible} onClose={onClose} testID="hoja-destino-encuesta" className="px-2" height="85%" dragArea="handle" keyboard="keep">
      <SheetTitle onClose={onClose}>¿A quién le preguntas?</SheetTitle>
      <View className="min-h-0 flex-1">
        <ContactPicker credential={credential} selected={people.map((person) => person.id)} multiple onToggle={(person) => poll.change({ toggle: person })} />
      </View>
      <View className="px-2 pt-2">
        <Cta testID="btn-destino-listo" label={people.length > 0 ? `Listo (${people.length})` : 'Elige a quién'} disabled={people.length === 0} onPress={onClose} />
      </View>
    </Sheet>
  );
}

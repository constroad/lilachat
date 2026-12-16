import { Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { CircleCheck, ClipboardPaste, Clock, Lock, ShieldCheck, Zap } from 'lucide-react-native';
import { formatClock, spaceSubtitle, type WorkspacePreview } from '@lilachat/shared';
import { EntryHero } from '../onboarding/EntryHero';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormHint, FormRow } from '../ui/form/FormCard';
import { FormPage, PageHeading } from '../ui/form/FormPage';
import { FormCodeField } from '../ui/form/FormCodeField';
import { Modal } from '../ui/Modal';
import { useColores } from '../ui/tema';
import { SpaceLogo } from './SpaceSwitcherSheet';
import { SpacePair } from './SpacePair';
import { useJoinSpace, type JoinForm, type JoinRequest } from './useJoinSpace';

const MARK = 72;
const REQUEST_LOGO = 92;

/** «Únete con un código» (José 16/12, prototype `unirse` and `enviada`). Personal chats are never shared. */
export function JoinSpaceScreen(props: { visible: boolean; jwt: string; onJoined: (spaceId: string) => void; onClose: () => void; /** From a join link (pending 47): already written. */ initialCode?: string | null }) {
  const form = useJoinSpace(props);
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      {form.requested ? <RequestSent request={form.requested} error={form.error} onWithdraw={() => void form.withdraw()} onClose={props.onClose} /> : <CodeForm form={form} onClose={props.onClose} />}
    </Modal>
  );
}

function CodeForm({ form, onClose }: { form: JoinForm; onClose: () => void }) {
  const { preview } = form;
  const enters = preview?.joinPolicy === 'open';
  const footer = <Cta testID="btn-unirse" label={enters ? 'Entrar' : 'Pedir acceso'} disabled={!preview} busy={form.busy} spinner={false} onPress={() => void form.join()} />;
  return (
    <FormPage testID="pantalla-unirse" backTestID="unirse-volver" onBack={onClose} footer={footer}>
      <EntryHero
        size={MARK}
        mark={<SpacePair space={preview} answer={{ busy: form.checking || form.busy, failed: Boolean(form.error) }} />}
        title={preview ? 'Encontramos tu empresa' : 'Únete con un código'}
        text={preview ? `Revisa que sea la correcta antes de ${enters ? 'entrar' : 'pedir acceso'}.` : 'Te lo manda un admin por WhatsApp. También sirve pegar el enlace.'}
      />
      <FormCodeField testID="input-codigo-espacio" value={form.text} placeholder="Código o enlace" valid={Boolean(preview)} refused={Boolean(form.error)} right={<CodeState form={form} />} onChange={form.write} />
      <FormError testID="error-codigo" centered text={form.error} />
      {preview ? <Found space={preview} /> : null}
      <FormHint Icon={Lock} text="Tus chats personales no se comparten con la empresa" />
    </FormPage>
  );
}

/** At the end of the field: the check of a good code, or the way to paste it. */
function CodeState({ form }: { form: JoinForm }) {
  const colors = useColores();
  if (form.preview) return <CircleCheck accessibilityLabel="Código válido" size={26} color={colors.surface} fill={colors.primary} />;
  if (form.text) return null;
  const paste = async () => {
    const copied = await Clipboard.getStringAsync();
    if (copied.trim()) form.write(copied.trim());
  };
  return (
    <Pressable testID="btn-pegar-codigo" accessibilityRole="button" accessibilityLabel="Pegar" onPress={() => void paste()} className="-mr-2 h-12 w-12 items-center justify-center">
      <ClipboardPaste size={22} color={colors.primary} />
    </Pressable>
  );
}

function Found({ space }: { space: WorkspacePreview }) {
  return (
    <FormCard testID="vista-previa-espacio">
      <View className="min-h-[76px] justify-center px-5 py-3">
        <Text numberOfLines={2} className="text-[19px] font-bold text-on-surface">{space.name}</Text>
        <Text className="text-[14px] text-on-surface-variant">{spaceSubtitle(space)}</Text>
      </View>
      {space.joinPolicy === 'approval' ? <FormRow Icon={ShieldCheck} title="Un admin aprueba tu ingreso" /> : <FormRow Icon={Zap} title="Entras de inmediato" />}
    </FormCard>
  );
}

function RequestSent(props: { request: JoinRequest; error: string; onWithdraw: () => void; onClose: () => void }) {
  const colors = useColores();
  const { space, at } = props.request;
  const footer = (
    <>
      <Cta testID="solicitud-ir-a-chats" label="Ir a mis chats" onPress={props.onClose} />
      <TextLink testID="solicitud-cancelar" tone="danger" label="Cancelar solicitud" onPress={props.onWithdraw} />
    </>
  );
  return (
    <FormPage testID="pantalla-unirse" footer={footer}>
      <View testID="solicitud-enviada" className="flex-1 items-center justify-center px-3">
        <View>
          <SpaceLogo space={space} size={REQUEST_LOGO} />
          <View className="absolute -bottom-2 -right-2 h-11 w-11 items-center justify-center rounded-full border-4 border-background bg-badge">
            <Clock size={20} color={colors['on-badge']} />
          </View>
        </View>
        <View className="mt-5"><PageHeading centered title={`Pediste entrar a ${space.name}`} subtitle="Te avisamos cuando un admin apruebe tu ingreso. Mientras tanto puedes usar tus chats personales." /></View>
        <Text className="mt-3 text-[14px] text-on-surface-variant">{`Enviada hoy, ${formatClock(at)}`}</Text>
        <FormError centered text={props.error} />
      </View>
    </FormPage>
  );
}

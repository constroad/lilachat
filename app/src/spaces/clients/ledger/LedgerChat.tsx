import { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, Text, View } from 'react-native';
import { Lock, Sparkles, X } from 'lucide-react-native';
import { formKeyOf, hasLedgerAction, type CollectionRow, type LedgerRows } from '@lilachat/shared';
import { AppForm } from '../../../chat/commands/AppForm';
import { pickFromGallery } from '../../../chat/commands/galleryPick';
import { openCamera } from '../../../chat/camara/cameraRequests';
import { CAMERA_DENIED } from '../../../chat/camara/FormCamera';
import { useLilaChat, useTalks } from '../../../chat/voice/dictate';
import { Logo } from '../../../ui/Logo';
import { Sheet } from '../../../ui/Sheet';
import { useColores } from '../../../ui/tema';
import type { ServiceAskTarget } from '../useServiceAsk';
import { LedgerBar, Suggestions, TalkPanel } from './LedgerBar';
import { Line, Welcome } from './LedgerThread';
import { useLedgerChat, useSeconds, type LedgerPhoto } from './useLedgerChat';
import { useLedgerTalk } from './useLedgerTalk';

type ChatProps = { target: ServiceAskTarget; chatId?: string; service: CollectionRow; rows: LedgerRows | null; onSaved: () => void };

/** Who may see the button: the people who can run the payment or the expense in this space. */
export const canUseObrixLedger = (rows: LedgerRows | null): boolean => hasLedgerAction(rows);

/** The way to Obrix from a service's page (prototype `.fab`): a pill over the bottom of the page. */
export function LedgerButton({ onPress }: { onPress: () => void }) {
  const colors = useColores();
  return (
    <View pointerEvents="box-none" className="absolute bottom-3 left-0 right-0 items-center">
      <Pressable testID="registrar-con-obrix" accessibilityRole="button" onPress={onPress} className="min-h-[54px] flex-row items-center gap-2.5 rounded-[27px] bg-badge px-[22px] shadow-lg">
        <Sparkles size={20} color={colors['on-badge']} />
        <Text className="text-[16px] font-extrabold text-on-badge">Registrar con Obrix</Text>
      </Pressable>
    </View>
  );
}

/** The sheet's top: Obrix's mark, whose chat this is, and the way out. */
function SheetHeader(props: { service: string; onClose: () => void }) {
  const colors = useColores();
  return (
    <View className="flex-row items-center gap-2.5 border-b border-outline/10 pb-2">
      <Logo tamano={38} />
      <View className="min-w-0 flex-1">
        <Text className="text-[16px] font-bold text-on-surface">Obrix</Text>
        <Text className="text-[12.5px] text-on-surface-variant" numberOfLines={1}>{`Solo tú lo ves · ${props.service}`}</Text>
      </View>
      <Pressable testID="obrix-cuenta-cerrar" accessibilityRole="button" accessibilityLabel="Cerrar el chat" onPress={props.onClose} className="h-11 w-11 items-center justify-center rounded-full bg-surface">
        <X size={20} color={colors['on-surface']} />
      </Pressable>
    </View>
  );
}

function Notice() {
  const colors = useColores();
  return (
    <View className="flex-row items-center gap-2 self-center rounded-[14px] bg-surface px-3 py-1.5">
      <Lock size={14} color={colors['on-surface-variant']} />
      <Text className="flex-shrink text-[12.5px] font-semibold text-on-surface-variant">Solo tú ves esta conversación. El equipo ve el movimiento en Pagos y Gastos.</Text>
    </View>
  );
}

/** The conversation, as it is mounted when the sheet opens and dropped when it closes: the forms it opened go with it. */
function LedgerSheet(props: ChatProps & { onClose: () => void }) {
  const { jwt, spaceId } = props.target;
  const chat = useLedgerChat({ jwt, spaceId, serviceId: props.service.id, rows: props.rows, onSaved: props.onSaved });
  // The voice costs: only where the space turned its assistant on, and where agentes can hear and speak.
  const ownLila = useLilaChat(jwt, spaceId);
  const canHear = useTalks(jwt);
  const talkOn = Boolean(ownLila) && canHear && Boolean(props.chatId);
  const talk = useLedgerTalk({ jwt, spaceId, chatId: props.chatId ?? '', desk: chat.desk });
  const [text, setText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const { view } = chat;
  const seconds = useSeconds(view.busy);

  const send = async () => {
    const said = text.trim();
    if (!said) return;
    setText('');
    await talk.announce(await chat.desk.hear(said));
  };
  const attach = async (photo: LedgerPhoto) => {
    setNotice(null);
    await talk.announce(await chat.desk.attach(photo, photo.mime.startsWith('image/') ? photo.uri : undefined));
  };
  const fromCamera = async () => {
    const shot = await openCamera({ title: 'Voucher' });
    if (shot === 'denied') setNotice(CAMERA_DENIED);
    else if (shot) await attach({ uri: shot.uri, mime: shot.mime });
  };
  const fromGallery = async () => {
    // A transfer's receipt is a screenshot, so it goes unstamped.
    const picked = await pickFromGallery(true);
    if (picked) await attach(picked.shot);
  };
  const open = chat.answers.openForm;
  const quiet = !view.lines.some((line) => line.who === 'me');
  return (
    <View testID="chat-obrix-cuenta" className="flex-1 gap-2 px-1">
      <SheetHeader service={props.service.name} onClose={props.onClose} />
      <Notice />
      <ScrollView ref={scroll} testID="obrix-cuenta-lineas" className="flex-1" keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingVertical: 4 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {view.lines.length === 0 ? <Welcome /> : null}
        {view.lines.map((line) => <Line key={line.key} line={line} />)}
        {view.busy ? (
          <View testID="obrix-cuenta-trabajando" className="flex-row items-center gap-2 px-2">
            <ActivityIndicator size="small" />
            <Text className="text-[13px] text-on-surface-variant">{`Obrix está trabajando… ${Math.max(1, seconds)} s`}</Text>
          </View>
        ) : null}
      </ScrollView>
      {notice ? <Text className="px-2 text-[13px] text-error">{notice}</Text> : null}
      {talk.talking ? <TalkPanel talk={talk} /> : (
        <>
          {quiet ? <Suggestions onPick={setText} /> : null}
          <LedgerBar text={text} onText={setText} onSend={() => void send()} onGallery={() => void fromGallery()} onCamera={() => void fromCamera()} onTalk={talk.start} canTalk={talkOn} />
        </>
      )}
      {open ? (
        <AppForm key={formKeyOf(open)} answer={open} onReadPhoto={(fileId) => chat.answers.readPhoto(open.commandId, fileId)} onSubmit={(values) => chat.answers.submitForm(open, values)} onUpload={(photo, stamp) => chat.answers.uploadPhoto(open.commandId, photo, stamp)} onRefresh={(draft) => chat.answers.refreshForm(open, draft)} onPreview={(draft) => chat.answers.previewForm(open, draft)} onClose={() => chat.answers.dismiss(open.commandId)} />
      ) : null}
    </View>
  );
}

/**
 * Obrix in a service's «Cuenta» in the app and the tablet (José 18/12), the twin of the web's: a button over the page opens his
 * chat as a sheet (a dialog on a tablet). An advance of the client or an expense of the work, said or written and with the
 * voucher's photo; Obrix understands and asks, and writes only after a yes, with Portal's own form. The conversation is private
 * (only the person sees it): the team sees the movement in Pagos or Gastos. Not drawn for who may run neither of them.
 */
export function LedgerChat(props: ChatProps) {
  const [open, setOpen] = useState(false);
  if (!canUseObrixLedger(props.rows)) return null;
  // Closing the chat also closes its keyboard: the page behind it has no field to write in.
  const close = () => {
    Keyboard.dismiss();
    setOpen(false);
  };
  return (
    <>
      <LedgerButton onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={close} testID="hoja-obrix-cuenta" dragArea="handle" keyboard="avoid" tone="background" height="91%" className="px-2">
        <LedgerSheet {...props} onClose={close} />
      </Sheet>
    </>
  );
}

import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Camera, Image as ImageIcon, Mic, Paperclip, SendHorizontal, Sparkles, Volume2, VolumeX, X } from 'lucide-react-native';
import { formKeyOf, hasLedgerAction, TALK_TEXT, type CollectionRow, type LedgerLineView } from '@lilachat/shared';
import { AppForm } from '../../../chat/commands/AppForm';
import { EphemeralAnswers } from '../../../chat/commands/EphemeralAnswers';
import { pickFromGallery } from '../../../chat/commands/galleryPick';
import { OwnedTextInput } from '../../../chat/commands/steps/OwnedTextInput';
import { useTellFocus } from '../../../ui/form/useFocusedField';
import { openCamera } from '../../../chat/camara/cameraRequests';
import { CAMERA_DENIED } from '../../../chat/camara/FormCamera';
import { useLilaChat, useTalks } from '../../../chat/voice/dictate';
import { VoiceHalo } from '../../../chat/voice/VoiceLight';
import { useColores } from '../../../ui/tema';
import { TAB_CARD } from '../ClientTabParts';
import type { ServiceAskTarget } from '../useServiceAsk';
import { useLedgerChat, useSeconds, type LedgerPhoto } from './useLedgerChat';
import { useLedgerTalk } from './useLedgerTalk';

const EXAMPLES = ['Adelanto del cliente', 'Gasto reembolsable: ', 'Compra de insumos: '];
const THUMB = 160;
/** The conversation is a window of its own: it never pushes the input out of the screen, and follows the last line. */
const LINES_MAX_HEIGHT = 340;

/** One line of the conversation: what I said (right, my bubble), what Obrix said (left), or a note. */
function Line({ line }: { line: LedgerLineView }) {
  if (line.who === 'note') return <Text testID="obrix-cuenta-nota" className="px-2 text-center text-[13px] text-on-surface-variant">{line.text}</Text>;
  const mine = line.who === 'me';
  return (
    <View className={mine ? 'items-end' : 'items-start'}>
      <View testID={mine ? 'obrix-cuenta-mio' : 'obrix-cuenta-obrix'} className={`max-w-[85%] rounded-[20px] px-3 py-2 ${mine ? 'bg-burbuja-propia' : 'bg-background'}`}>
        {line.thumb ? <Image source={{ uri: line.thumb }} accessibilityLabel="Voucher" className="mb-1 rounded-[14px]" style={{ width: THUMB, height: THUMB }} resizeMode="cover" /> : null}
        {line.thumb && line.text === 'Voucher' ? null : <Text className={`text-[15px] leading-[20px] ${mine ? 'text-on-burbuja-propia' : 'text-on-surface'}`}>{line.text}</Text>}
      </View>
    </View>
  );
}

/** The microphone is open: what I said, her voice, and the way out (prototype «Hablar con Lila»). */
function TalkPanel({ talk }: { talk: ReturnType<typeof useLedgerTalk> }) {
  const colors = useColores();
  const { view, recording, denied } = talk;
  const said = [...view.lines].reverse().find((line) => line.who === 'me');
  const status = denied ? 'Permite el micrófono para hablar con Obrix.' : view.phase === 'listening' ? TALK_TEXT.listening : view.phase === 'speaking' ? 'Obrix te responde…' : TALK_TEXT.thinking;
  return (
    <View testID="obrix-cuenta-hablando" className="items-center gap-2 pb-1 pt-2">
      <Text accessibilityLiveRegion="polite" className="min-h-[24px] max-w-[320px] text-center text-[15px] italic text-on-surface-variant">{view.phase === 'listening' || !said ? status : said.text}</Text>
      <View className="w-full flex-row items-center justify-between">
        <Pressable testID="obrix-cuenta-voz" accessibilityRole="button" accessibilityLabel={view.voiceOff ? 'Encender la voz de Obrix' : 'Silenciar la voz de Obrix'} onPress={() => talk.mute(!view.voiceOff)} className={`h-11 w-11 items-center justify-center rounded-full bg-background ${view.voiceOff ? 'opacity-50' : ''}`}>
          {view.voiceOff ? <VolumeX size={20} color={colors['on-surface']} /> : <Volume2 size={20} color={colors['on-surface']} />}
        </Pressable>
        <View className="h-16 w-16 items-center justify-center rounded-full bg-background">
          {recording ? <VoiceHalo /> : null}
          <Mic size={26} color={colors['on-surface']} />
        </View>
        <Pressable testID="obrix-cuenta-terminar" accessibilityRole="button" accessibilityLabel="Terminar la conversación" onPress={talk.end} className="h-11 w-11 items-center justify-center rounded-full bg-on-surface">
          <X size={20} color={colors.surface} />
        </Pressable>
      </View>
      <Text className="text-[12px] text-on-surface-variant">{TALK_TEXT.onlyYou}</Text>
    </View>
  );
}

/** Where the voucher comes from: the camera or the gallery (a transfer's receipt is a screenshot, so it goes unstamped). */
function AttachChoice({ onPick }: { onPick: (photo: LedgerPhoto) => void }) {
  const colors = useColores();
  const [notice, setNotice] = useState<string | null>(null);
  const fromCamera = async () => {
    const shot = await openCamera({ title: 'Voucher' });
    if (shot === 'denied') setNotice(CAMERA_DENIED);
    else if (shot) onPick({ uri: shot.uri, mime: shot.mime });
  };
  const fromGallery = async () => {
    const picked = await pickFromGallery(true);
    if (picked) onPick(picked.shot);
  };
  return (
    <View className="gap-1">
      <View className="flex-row gap-2">
        <Pressable testID="obrix-cuenta-camara" accessibilityRole="button" onPress={() => void fromCamera()} className="min-h-[44px] flex-1 flex-row items-center justify-center gap-2 rounded-full bg-background">
          <Camera size={18} color={colors.primary} />
          <Text className="text-[14px] font-bold text-primary">Cámara</Text>
        </Pressable>
        <Pressable testID="obrix-cuenta-galeria" accessibilityRole="button" onPress={() => void fromGallery()} className="min-h-[44px] flex-1 flex-row items-center justify-center gap-2 rounded-full bg-background">
          <ImageIcon size={18} color={colors.primary} />
          <Text className="text-[14px] font-bold text-primary">Galería</Text>
        </Pressable>
      </View>
      {notice ? <Text className="px-2 text-[13px] text-error">{notice}</Text> : null}
    </View>
  );
}

type Chat = ReturnType<typeof useLedgerChat>;

/** The box to write in, the voucher's button and the microphone (or send when there is text). */
function Entry(props: { chat: Chat; talk: ReturnType<typeof useLedgerTalk>; talkOn: boolean; text: string; setText: (text: string) => void }) {
  const colors = useColores();
  const tellFocus = useTellFocus();
  const { chat, talk, text, setText } = props;
  const [choosing, setChoosing] = useState(false);
  const send = async () => {
    const said = text.trim();
    if (!said) return;
    setText('');
    await talk.announce(await chat.desk.hear(said));
  };
  const attach = async (photo: LedgerPhoto) => {
    setChoosing(false);
    await talk.announce(await chat.desk.attach(photo, photo.mime.startsWith('image/') ? photo.uri : undefined));
  };
  const sending = Boolean(text.trim()) || !props.talkOn || talk.talking;
  return (
    <View className="gap-2">
      {choosing ? <AttachChoice onPick={(photo) => void attach(photo)} /> : null}
      <View className="flex-row items-center gap-2">
        <Pressable testID="obrix-cuenta-adjuntar" accessibilityRole="button" accessibilityLabel="Adjuntar el voucher" onPress={() => setChoosing((open) => !open)} className="h-11 w-11 items-center justify-center rounded-full bg-background">
          <Paperclip size={20} color={colors['on-surface']} />
        </Pressable>
        <OwnedTextInput inset testID="obrix-cuenta-entrada" value={text} onChangeText={setText} onFocus={tellFocus} placeholder="Adelanto o gasto…" placeholderTextColor={colors['on-surface-variant']} accessibilityLabel="Escríbele a Obrix" returnKeyType="send" blurOnSubmit={false} onSubmitEditing={() => void send()} className="h-11 min-w-0 flex-1 rounded-full bg-background px-4 text-[15px] text-on-surface" />
        {sending ? (
          <Pressable testID="obrix-cuenta-enviar" accessibilityRole="button" accessibilityLabel="Enviar" disabled={!text.trim()} onPress={() => void send()} className={`h-11 w-11 items-center justify-center rounded-full bg-badge ${text.trim() ? '' : 'opacity-40'}`}>
            <SendHorizontal size={20} color={colors['on-badge']} />
          </Pressable>
        ) : (
          <Pressable testID="obrix-cuenta-hablar" accessibilityRole="button" accessibilityLabel="Hablar con Obrix" onPress={talk.start} className="h-11 w-11 items-center justify-center rounded-full bg-badge">
            <Mic size={20} color={colors['on-badge']} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

/**
 * Obrix inside a service's «Cuenta» in the app and the tablet (José 18/12), the twin of the web's `LedgerChatWeb`: an advance
 * of the client or an expense of the work, said or written and with the voucher's photo. Obrix understands and asks, and
 * writes only after a yes, with Portal's own form. What it answers is private: only the person sees it. Not drawn for who
 * may run neither the payment nor the expense.
 */
export function LedgerChat(props: { target: ServiceAskTarget; chatId?: string; service: CollectionRow; onSaved: () => void }) {
  const colors = useColores();
  const { jwt, spaceId } = props.target;
  const chat = useLedgerChat({ jwt, spaceId, serviceId: props.service.id, onSaved: props.onSaved });
  // The voice costs: only where the space turned its assistant on, and where agentes can hear and speak.
  const ownLila = useLilaChat(jwt, spaceId);
  const canHear = useTalks(jwt);
  const talkOn = Boolean(ownLila) && canHear && Boolean(props.chatId);
  const talk = useLedgerTalk({ jwt, spaceId, chatId: props.chatId ?? '', desk: chat.desk });
  const [text, setText] = useState('');
  const { view } = chat;
  const scroll = useRef<ScrollView>(null);
  const seconds = useSeconds(view.busy);
  if (!hasLedgerAction(chat.rows)) return null;
  const open = chat.answers.openForm;
  return (
    <View testID="chat-obrix-cuenta" className={`${TAB_CARD} gap-2 p-3`}>
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-[14px] bg-on-surface"><Sparkles size={20} color={colors.background} /></View>
        <View className="min-w-0 flex-1">
          <Text className="text-[16px] font-bold text-on-surface">Obrix</Text>
          <Text className="text-[13px] text-on-surface-variant">Solo tú lo ves · adelantos y gastos de este servicio</Text>
        </View>
      </View>
      {view.lines.length === 0 ? <Text className="px-1 text-[14px] text-on-surface-variant">Dime si es un adelanto del cliente o un gasto, y manda la foto del voucher. Lo leo y te pregunto antes de registrarlo.</Text> : null}
      {view.lines.length ? (
        <ScrollView ref={scroll} testID="obrix-cuenta-lineas" nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: LINES_MAX_HEIGHT }} contentContainerStyle={{ gap: 8 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          {view.lines.map((line) => <Line key={line.key} line={line} />)}
          {view.busy ? (
            <View testID="obrix-cuenta-trabajando" className="flex-row items-center gap-2 px-2">
              <ActivityIndicator size="small" />
              <Text className="text-[13px] text-on-surface-variant">{`Obrix está trabajando… ${Math.max(1, seconds)} s`}</Text>
            </View>
          ) : null}
        </ScrollView>
      ) : null}
      <EphemeralAnswers answers={chat.cards} onDismiss={chat.answers.dismiss} onOpenForm={chat.answers.showForm} chatId="" jwt={jwt} embedded />
      {talk.talking ? <TalkPanel talk={talk} /> : null}
      {view.lines.length === 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <Pressable key={example} accessibilityRole="button" onPress={() => setText(example)} className="min-h-[40px] justify-center rounded-full bg-background px-3.5">
              <Text className="text-[13px] font-bold text-on-surface">{example.trim().replace(/:$/, '')}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Entry chat={chat} talk={talk} talkOn={talkOn} text={text} setText={setText} />
      {open ? (
        <AppForm key={formKeyOf(open)} answer={open} onReadPhoto={(fileId) => chat.answers.readPhoto(open.commandId, fileId)} onSubmit={(values) => chat.answers.submitForm(open, values)} onUpload={(photo, stamp) => chat.answers.uploadPhoto(open.commandId, photo, stamp)} onRefresh={(draft) => chat.answers.refreshForm(open, draft)} onPreview={(draft) => chat.answers.previewForm(open, draft)} onClose={() => chat.answers.dismiss(open.commandId)} />
      ) : null}
    </View>
  );
}

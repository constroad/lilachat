import { memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { Pressable, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { beginInteraction, SEND_FRAME_WINDOW_MS, timed, useRenderCost } from '../diagnostico/frameMonitor';
import { Camera } from 'lucide-react-native';
import { ownLilaLine, talkButtonShows, withDictated, type MencionEnMensaje, type RecordingKind } from '@lilachat/shared';
import type { MencionElegida } from '@lilachat/shared';
import { draftToRestore, formKeyOf } from '@lilachat/shared';
import { precalentarPermisoDeVoz, useGrabadorDeVoz, type NotaGrabada } from './useGrabadorDeVoz';
import { guardarBorrador, leerBorrador } from './borradores';
import { useClipboardImage } from './useClipboardImage';
import { PasteImageChip } from './PasteImageChip';
import { useReducedMotion } from 'react-native-reanimated';
import { StagedStrip, type StagedPhotos } from './StagedStrip';
import { useHeldWork } from '../updates/heldWork';
import { launchText } from './SendFlightLayer';
import { TalkWithObrixButton } from './TalkWithObrixButton';
import { GlassButton, PillButton, SendButton, StatusPill, WritingBar, WritingPill } from './writingBar/WritingBar';
import { WritingField } from './writingBar/WritingField';
import { useWritingField } from './writingBar/useWritingField';
import type { FotoElegida } from './envioDeFotos';
import { BotonDeVoz } from './BotonDeVoz';
import { dictations, useDictation, useRecordingKinds, useTalks, writeNote } from './voice/dictate';
import { turnVoiceLight } from './voice/liveVoice';
import { TalkBar } from './voice/TalkBar';
import { DictationPill, KindSwitch, RecordingClock, RecordingPill, SendVoice } from './voice/RecordingBar';
import type { DecisionDeVoz, mientrasSostiene } from './gestoDeVoz';
import { useMenciones, type MentionableMember } from './useMenciones';
import { SugerenciasDeMencion } from './SugerenciasDeMencion';
import { useEmojiShortcode } from './emojiShortcode/useEmojiShortcode';
import { EmojiSuggestions } from './emojiShortcode/EmojiSuggestions';
import { EmojiToggle } from './EmojiToggle';
import { LinkPreviewWhileTyping } from './LinkPreviewWhileTyping';
import type { ChatCommands } from './commands/useChatCommands';
import { CommandPanel } from './commands/CommandPanel';
import { CommandPromptCard } from './commands/CommandPromptCard';
import { EphemeralAnswers } from './commands/EphemeralAnswers';
import { AppForm } from './commands/AppForm';
import { ChatQuickActions } from './commands/ChatQuickActions';
import { ComposerContextBar } from './ComposerContextBar';


/** Cuánto se espera tras la última tecla para guardar el borrador. */
const ESPERA_PARA_GUARDAR_MS = 500;
/** «Responder» from the message menu: the field takes the focus once the menu has closed (a closing modal swallows the keyboard on Android). */
const REPLY_FOCUS_DELAY_MS = 250;
/** Solo un texto con algo así lleva tarjeta: sin esto, cada tecla redibujaría la barra. */
const PARECE_UN_LINK = /https?:\/\/|www\./i;

export type Respondiendo = { seq: number; texto: string; mio: boolean };

/** Lo que la pantalla le puede pedir al composer sin conocer su borrador. */
/** `insertEmoji` and `backspace` come from the emoji panel, which lives under the bar (`ChatBottom`). */
export type ComposerHandle = {
  limpiar: () => void;
  insertEmoji: (emoji: string) => void;
  backspace: () => void;
  /** The message being replied to, for a sticker from the panel (20/10). */
  replyingTo: () => number | undefined;
  /** A sticker answered it: the reply strip closes. */
  replyDone: () => void;
  /** The keyboard up on the field: the «+» of a notes chat's «Por categoría» (José 18/11). */
  focus: () => void;
};

/**
 * La barra de escribir, APARTE de la pantalla (FL2, spec §45).
 *
 * El borrador vivía en `ChatScreen`: cada tecla re-renderizaba la pantalla
 * entera —la lista con todas sus burbujas incluida—, que es lo que se sentía
 * como un teclado que se arrastra. Acá el borrador y el contador de la nota de
 * voz son estado propio: tipear solo dibuja esta barra.
 *
 * La composición es la de WhatsApp (José, 19/10): UNA píldora con el emoji a
 * la izquierda y el clip y la cámara a la derecha, y afuera UN botón que es
 * micrófono con el campo vacío y enviar apenas hay texto.
 */
export const Composer = memo(function Composer(props: {
  ref?: Ref<ComposerHandle>;
  /** De qué chat es el borrador que se guarda y se restaura (FL9). */
  chatId: string;
  /** One's own chat with Lila (José 17/12): her app; a plain line goes to her as `/lila`, and the mic talks with her. */
  ownLila?: string;
  /** The space turned the assistant on (José 18/12: it costs): only then «Hablar con…» in the ⚡. */
  talkOn?: boolean;
  respondiendoA: Respondiendo | null;
  onCancelarRespuesta: () => void;
  /** Editando un mensaje propio (José, 17/10/2026): el campo trae su texto. */
  editando: { seq: number; texto: string } | null;
  onCancelarEdicion: () => void;
  /** Guarda la edición; `false` si el server no la aceptó (el texto vuelve). */
  onEditar: (seq: number, texto: string) => Promise<boolean>;
  subiendo: boolean;
  margenPie: number;
  onAdjuntar: () => void;
  /** La cámara, directo desde la píldora (diseño «Conversación 1:1»). */
  onCamara: () => void;
  onEscribiendo: () => void;
  /** Manda el texto; `false` si no salió (p. ej. no se pudo cifrar). */
  onEnviar: (texto: string, respondeA?: number, menciones?: (texto: string) => MencionEnMensaje[]) => Promise<boolean>;
  /** Para la tarjeta del link que se está escribiendo (18/10). */
  jwt?: string;
  /** The text sent flies to its bubble (CHAT-MOTION e); not in the list look of a space, which has no bubbles. */
  flies?: boolean;
  /** Apagado en los chats secretos: el server no tiene que ver sus links. */
  conVistaPrevia?: boolean;
  /** Solo en grupos: a quiénes se puede mencionar con «@» (sin mí). */
  miembros?: MentionableMember[];
  /** Mentioned people who are not in the chat, once the message left: the screen offers to add them. */
  onOutsideMentions?: (people: MencionElegida[]) => void;
  /** A line over the field (the offer to add them). */
  notice?: ReactNode;
  /** The «/» of a space's chat (§c-bis): the apps' commands and what they answered only to me. */
  commands?: ChatCommands;
  /** The ⚡ «Visita técnica»: the visit's screen (José 14/11). */
  onStartVisit?: () => void;
  /** On an app's form, who is registering (design e-28). */
  myName?: string;
  /** «#flujo-caja»: the channel, for the header of the app's forms; none in a person's chat. */
  where?: string;
  /** Long-press en enviar: programarlo para más tarde (F11). */
  onProgramar: (texto: string) => void;
  /** The copied image, pasted from the chip over the bar (21/10): it goes to the usual photo preview. */
  onPasteImage?: (photo: FotoElegida) => void;
  /** José 13/11: photos waiting inside the field; a tap previews them, send takes the text as caption. */
  staged?: StagedPhotos;
  onNotaDeVoz: (nota: NotaGrabada) => Promise<void>;
  /**
   * Chat secreto (auditoría 17/10/2026). `bloqueado`: la clave todavía no está
   * and NOTHING can be sent (it used to go out in clear).
   * `sealed`: the key is ready; text, photos and videos travel encrypted
   * (pending 67, 29/10), voice notes and scheduled messages not yet, so they
   * are not offered.
   */
  modoSecreto?: 'bloqueado' | 'sealed';
}) {
  useRenderCost('compositor');
  const [focused, setFocused] = useState(false);
  const clipboard = useClipboardImage(focused, props.modoSecreto !== 'bloqueado' && Boolean(props.onPasteImage));
  /** What was written changed, typed or edited by the app (an emoji, a mention): the draft and the link card follow it. */
  const onWritten = (texto: string) => {
    programarBorrador();
    setTextoConLink(PARECE_UN_LINK.test(texto) ? texto : '');
  };
  // The one writing field of the app (`writingBar/`): the same in a thread and in a photo's caption.
  const field = useWritingField((texto) => onWritten(texto));
  const { input: inputRef, shape: forma } = field;
  const limpiarCampo = () => {
    field.clear();
    setTextoConLink('');
  };
  const writeCommand = (texto: string) => {
    field.complete(texto, texto.length);
    props.commands?.onType(texto);
  };
  /** El texto, solo si parece tener un link: es lo único que mira la tarjeta. */
  const [textoConLink, setTextoConLink] = useState('');
  const menciones = useMenciones(props.miembros);
  const emojis = useEmojiShortcode();
  // The panel's state lives in `EmojiToggle`: here it re-rendered the whole bar on every open and close.
  const focusInput = useCallback(() => inputRef.current?.focus(), []);
  /** What the emoji panel types, always with this render's text and cursor. */
  const typeFromPanel = useRef({ insert: (_emoji: string) => {}, back: () => {} });
  typeFromPanel.current = {
    insert: field.insert,
    back: field.backspace,
  };
  const voz = useGrabadorDeVoz();
  // Sin diálogo: si el micrófono ya está permitido, la primera nota no espera.
  useEffect(() => {
    precalentarPermisoDeVoz();
  }, []);

  const latestReply = useRef({ seq: props.respondiendoA?.seq, cancel: props.onCancelarRespuesta });
  latestReply.current = { seq: props.respondiendoA?.seq, cancel: props.onCancelarRespuesta };
  // Like WhatsApp (José, 21/10): «Responder» opens the keyboard with the cursor in the field, ready to type.
  const replyingSeq = props.respondiendoA?.seq;
  useEffect(() => {
    if (replyingSeq === undefined) return;
    const focus = setTimeout(() => inputRef.current?.focus(), REPLY_FOCUS_DELAY_MS);
    return () => clearTimeout(focus);
  }, [replyingSeq]);
  useImperativeHandle(
    props.ref,
    () => ({
      limpiar: limpiarCampo,
      insertEmoji: (emoji: string) => typeFromPanel.current.insert(emoji),
      backspace: () => typeFromPanel.current.back(),
      replyingTo: () => latestReply.current.seq,
      replyDone: () => latestReply.current.cancel(),
      focus: () => inputRef.current?.focus(),
    }),
    []
  );

  // Al empezar a editar, el texto del mensaje va al campo; al terminar o
  // cancelar vuelve el borrador del chat, como WhatsApp. Lo mismo al abrir.
  const editandoSeq = props.editando?.seq ?? null;
  const textoAEditar = props.editando?.texto ?? '';
  const { chatId } = props;
  const restaurado = useRef(false);
  useEffect(() => {
    if (editandoSeq !== null) {
      restaurado.current = false;
      return field.write(textoAEditar);
    }
    let vigente = true;
    field.typed.current = false;
    void leerBorrador(chatId).then((guardado) => {
      if (!vigente) return;
      // Read from the disk, it may arrive after the first keys: what was typed stays (José 30/11).
      const restore = draftToRestore(guardado, field.typed.current);
      if (restore !== null) field.write(restore);
      restaurado.current = true;
    });
    return () => {
      vigente = false;
    };
  }, [editandoSeq, textoAEditar, chatId]);

  // El borrador se guarda al dejar de tipear, y al salir del chat sin esperar.
  // Nunca antes de restaurarlo (pisaría el guardado con el campo vacío) ni lo
  // que se está editando, que es otro mensaje.
  const editandoAhora = editandoSeq !== null;
  const guardable = useRef(false);
  guardable.current = restaurado.current && !editandoAhora;
  const esperaDelBorrador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const programarBorrador = () => {
    if (esperaDelBorrador.current) clearTimeout(esperaDelBorrador.current);
    if (!guardable.current) return;
    esperaDelBorrador.current = setTimeout(() => guardarBorrador(chatId, field.latest()), ESPERA_PARA_GUARDAR_MS);
  };
  useEffect(
    () => () => {
      if (esperaDelBorrador.current) clearTimeout(esperaDelBorrador.current);
      if (guardable.current) guardarBorrador(chatId, field.latest());
    },
    [chatId],
  );

  // A secret chat has no «Texto»: the voice would leave the encryption.
  const { jwt } = props;
  const kinds = useRecordingKinds(props.modoSecreto ? undefined : jwt);
  const talks = useTalks(props.modoSecreto ? undefined : jwt);
  const [picked, setKind] = useState<RecordingKind>('audio');
  const kind = kinds.includes(picked) ? picked : 'audio';
  const sendVoice = async (cancelar = false, as: RecordingKind = 'audio') => {
    const nota = await voz.terminar({ cancelar });
    if (!nota) return;
    if (as === 'text' && jwt) await dictations.write(chatId, nota, (note) => writeNote(jwt, chatId, note));
    else await props.onNotaDeVoz(nota);
  };
  // After the draft of a chat just opened is back in its field: the words go behind it.
  const dictation = useDictation(chatId, (said) => void leerBorrador(chatId).then(() => {
    const written = withDictated(field.latest(), said);
    field.complete(written, written.length);
  }));
  const sendDictatedAudio = () => {
    const note = dictations.takeNote(chatId);
    if (note) void props.onNotaDeVoz(note);
  };

  // El micrófono sostenido (FL9, `gestoDeVoz`): mientras el dedo está apoyado,
  // la barra avisa qué pasaría al soltar; al soltar se manda, se cancela o
  // queda grabando sin el dedo («bloqueada»), que es lo que hacía el toque.
  const [sosteniendo, setSosteniendo] = useState<ReturnType<typeof mientrasSostiene> | null>(null);
  const inicioDeVoz = useRef<Promise<void> | null>(null);
  const modoVoz = sosteniendo !== null ? 'sosteniendo' : voz.estado.fase === 'grabando' ? 'bloqueada' : 'normal';
  useHeldWork(modoVoz !== 'normal' || dictation !== null);
  const recording = voz.estado.fase === 'grabando';
  /** Talking with Lila: the app that answers; and the line it leaves once over. */
  const [talkingWith, setTalkingWith] = useState<string | null>(null);
  const [talkLine, setTalkLine] = useState('');
  const recordedMs = voz.estado.fase === 'grabando' ? voz.estado.ms : 0;
  useEffect(() => {
    if (!recording) return undefined;
    turnVoiceLight(true);
    return () => turnVoiceLight(false);
  }, [recording]);
  const alEmpezarVoz = () => {
    setSosteniendo('normal');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    inicioDeVoz.current = voz.empezar();
  };
  const alSoltarVoz = async (decision: DecisionDeVoz) => {
    setSosteniendo(null);
    await inicioDeVoz.current;
    if (decision === 'cancelar') await sendVoice(true);
    else if (decision === 'enviar') await sendVoice();
  };

  const sealedMode = props.modoSecreto === 'sealed';
  const hasStaged = Boolean(props.staged?.items.length);
  const reducedMotion = useReducedMotion();

  const enviar = () => {
    const written = field.latest();
    // The text becomes its bubble right where it is and climbs to its place (CHAT-MOTION e).
    const toLila = props.ownLila ? ownLilaLine(written) : null;
    const isCommand = Boolean(props.commands) && (written.trimStart().startsWith('/') || Boolean(toLila));
    if (props.flies && !props.editando && !hasStaged && !isCommand) launchText(inputRef.current, { text: written, quoting: Boolean(props.respondiendoA), reducedMotion });
    limpiarCampo();
    programarBorrador();
    if (props.staged?.items.length && !props.editando) {
      props.staged.send(written);
      return;
    }
    if (props.editando) {
      const { seq } = props.editando;
      void props.onEditar(seq, written).then((ok) => {
        if (!ok) field.write(written);
      });
      return;
    }
    const rangos = menciones.rangos();
    const outside = menciones.outside(written);
    menciones.limpiar();
    const respondiendoA = props.respondiendoA?.seq;
    // Plan 1, F0: the frames after the tap on send (pending bubble, scroll, the field emptying).
    beginInteraction('enviar', SEND_FRAME_WINDOW_MS);
    const sendAsText = () =>
      void props.onEnviar(written, respondiendoA, rangos).then((ok) => {
        // Not sent: the text goes back to the field; losing it would be worse than the notice.
        if (!ok) field.write(written);
        else if (outside.length > 0) props.onOutsideMentions?.(outside);
      });
    if (!props.commands) return sendAsText();
    // One's own chat with Lila: only the /lila goes; the server keeps my line there, so she is asked once.
    if (toLila) {
      return void props.commands.runIfCommand(toLila).then((outcome) => {
        if (outcome !== true) field.write(written);
      });
    }
    // A «/» line waits for the space's commands before deciding (23/10: a fast «/clima» went to the channel as text).
    void props.commands.runIfCommand(written).then((outcome) => {
      if (outcome === 'not-command') sendAsText();
      else if (!outcome) field.write(written);
    });
  };
  // The tap itself, labeled: a text drops 30 JS frames with only ~35 ms of named work (§5.8).
  const sendTimed = () => timed('tocar-enviar', enviar);

  // One UI (José 15/12, prototype `.comp`): the round «+» of glass on the left opens what can be attached,
  // and the pill holds the emoji (and stickers) on its left, the field, and the camera while it is empty.
  const campoDeTexto = (
    <>
      <GlassButton testID="btn-clip" label="Adjuntar" onPress={props.onAdjuntar} disabled={props.subiendo} />
      <WritingPill
        // Mounted while the chat can stage, at height 0 when empty: the last removal closes smoothly (CHAT-MOTION c).
        strip={props.staged ? <StagedStrip staged={props.staged} /> : null}
        lead={<EmojiToggle onKeyboard={focusInput} />}
        trail={
          forma.vacio ? (
            <>
              {/* The ⚡ of a channel or the chat with an app: its actions and its commands, one button (José 06/11). It steps aside while typing (José 16/12). */}
              {props.commands ? <ChatQuickActions commands={props.commands} onWriteCommand={writeCommand} onStartVisit={props.onStartVisit} onTalk={talks && props.talkOn ? setTalkingWith : undefined} talkIsButton={Boolean(props.ownLila)} /> : null}
              <PillButton testID="btn-camara" label="Tomar una foto" Icon={Camera} onPress={props.onCamara} disabled={props.subiendo} />
            </>
          ) : null
        }
      >
        <WritingField
          field={field}
          testID="input-mensaje"
          // One word, like WhatsApp: with the emoji inside, a longer one broke in two lines.
          placeholder="Mensaje"
          autoFocus={editandoAhora}
          onFocusChange={setFocused}
          onCaret={(texto, cursor) => {
            menciones.alCambiar(texto, cursor);
            emojis.onChange(texto, cursor);
          }}
          onTyped={(texto) => {
            props.commands?.onType(texto);
            // Only adding text tells the others I am typing; emptying the field does not.
            if (texto.length > 0) props.onEscribiendo();
          }}
        />
      </WritingPill>
    </>
  );

  return (
    <>
      {clipboard.offer && props.onPasteImage ? (
        <PasteImageChip
          onDismiss={clipboard.dismiss}
          onPaste={() => {
            void clipboard.paste().then((photo) => photo && props.onPasteImage?.(photo));
          }}
        />
      ) : null}
      {props.commands ? <EphemeralAnswers answers={props.commands.answers} hidden={props.commands.suggestions.length > 0} onDismiss={props.commands.dismiss} onShare={props.commands.share} onOpenForm={props.commands.appAnswers.showForm} onRunLine={props.commands.runCardLine} onRunAnswerLine={(commandId, line) => void props.commands!.runAnswerLine(commandId, line)} chatId={props.chatId} jwt={props.jwt ?? ''} /> : null}
      {props.commands?.appAnswers.openForm ? (
        <AppForm key={formKeyOf(props.commands.appAnswers.openForm)} answer={props.commands.appAnswers.openForm} personName={props.myName} where={props.where} onReadPhoto={(fileId) => props.commands!.appAnswers.readPhoto(props.commands!.appAnswers.openForm!.commandId, fileId)} {...(props.commands!.appAnswers.openForm.row ? { onRepeat: () => props.commands!.appAnswers.runAction(props.commands!.appAnswers.openForm!.row!) } : {})} onSubmit={(values) => props.commands!.appAnswers.submitForm(props.commands!.appAnswers.openForm!, values)} onUpload={(photo, stamp) => props.commands!.appAnswers.uploadPhoto(props.commands!.appAnswers.openForm!.commandId, photo, stamp)} onPlace={(point) => props.commands!.appAnswers.placeOf(props.commands!.appAnswers.openForm!.commandId, point)} onRefresh={(draft) => props.commands!.appAnswers.refreshForm(props.commands!.appAnswers.openForm!, draft)} onPreview={(draft) => props.commands!.appAnswers.previewForm(props.commands!.appAnswers.openForm!, draft)} onClose={() => props.commands!.appAnswers.dismiss(props.commands!.appAnswers.openForm!.commandId)} />
      ) : null}
      {props.commands ? (
        <CommandPanel
          groups={props.commands.suggestions}
          onPick={(command) => writeCommand(`/${command} `)}
        />
      ) : null}
      {props.commands ? <CommandPromptCard prompt={props.commands.prompt} onWrite={writeCommand} /> : null}
      {props.notice}
      <EmojiSuggestions options={emojis.options} onPick={(emoji) => {
        const done = emojis.pick(field.latest(), emoji);
        if (done) field.complete(done.text, done.caret);
      }} />
      <SugerenciasDeMencion
        sugerencias={menciones.sugerencias}
        onElegir={(miembro) => {
          const completado = menciones.choose(field.latest(), miembro);
          if (completado) field.complete(completado.texto, completado.cursor);
        }}
      />
      {props.conVistaPrevia && textoConLink ? <LinkPreviewWhileTyping text={textoConLink} jwt={props.jwt} chatId={props.chatId} /> : null}
      {props.editando ? (
        <ComposerContextBar testID="barra-edicion" title="Editando mensaje" text={props.editando.texto} cancelTestID="btn-cancelar-edicion" cancelLabel="Cancelar la edición" onCancel={props.onCancelarEdicion} />
      ) : null}
      {props.respondiendoA ? (
        <ComposerContextBar testID="barra-respuesta" title={props.respondiendoA.mio ? 'Respondiendo a tu mensaje' : 'Respondiendo'} text={props.respondiendoA.texto || 'Mensaje'} cancelTestID="btn-cancelar-respuesta" cancelLabel="Cancelar la respuesta" onCancel={props.onCancelarRespuesta} />
      ) : null}

      {/* One UI (15/12, prototype `.comp`): the «+», the pill and the round button float over the chat's background. */}
      {talkLine && forma.vacio ? <Text testID="fin-de-conversacion" className="px-4 py-1 text-center text-[13px] text-on-surface-variant">{talkLine}</Text> : null}
      {talkingWith && props.commands ? <TalkBar commands={props.commands} appId={talkingWith} bottom={props.margenPie} onEnd={(line) => { setTalkingWith(null); setTalkLine(line); }} /> : null}
      {talkButtonShows({ ownChat: Boolean(props.ownLila), talks, hasCommands: Boolean(props.commands), empty: forma.vacio && !hasStaged && !props.editando, busy: talkingWith !== null || modoVoz !== 'normal' || dictation !== null }) ? <TalkWithObrixButton onPress={() => setTalkingWith(props.ownLila ?? null)} /> : null}
      {modoVoz === 'bloqueada' ? <KindSwitch kinds={kinds} kind={kind} onKind={setKind} /> : null}
      {talkingWith ? null : <WritingBar bottom={props.margenPie}>
        {props.modoSecreto === 'bloqueado' ? (
          <StatusPill testID="composer-bloqueado" centered>
            <Text className="text-center text-[13px] text-on-surface-variant">Esperando la clave del chat secreto…</Text>
          </StatusPill>
        ) : (
          <>
            {modoVoz === 'bloqueada' ? (
              <RecordingPill ms={recordedMs} onCancel={() => void sendVoice(true)} />
            ) : modoVoz === 'sosteniendo' ? (
              <StatusPill testID="barra-sosteniendo-voz">
                <RecordingClock ms={recordedMs} />
                <Text
                  testID="aviso-deslizar-voz"
                  className={`min-w-0 flex-1 text-right text-[12px] ${sosteniendo === 'cancelaria' ? 'font-semibold text-error' : 'text-on-surface-variant'}`}
                  numberOfLines={1}
                >
                  {sosteniendo === 'cancelaria'
                    ? 'Suelta para cancelar'
                    : sosteniendo === 'bloquearia'
                      ? 'Suelta para seguir sin el dedo'
                      : '‹ Desliza para cancelar · ↑ sin el dedo'}
                </Text>
              </StatusPill>
            ) : dictation ? (
              <DictationPill failed={dictation.phase === 'failed' ? dictation.message : undefined} onDiscard={() => dictations.discard(chatId)} onSendAudio={sendDictatedAudio} />
            ) : (
              campoDeTexto
            )}
            {/* A la derecha, UN botón. El micrófono queda en el mismo lugar del
                árbol mientras se sostiene: si se reemplazara, el gesto se cortaría. */}
            {modoVoz === 'bloqueada' ? (
              <SendVoice kind={kind} onPress={() => void sendVoice(false, kind)} />
            ) : modoVoz === 'normal' && dictation ? null : modoVoz === 'normal' && (forma.conTexto || sealedMode || hasStaged) ? (
              <SendButton testID="btn-enviar" label="Enviar" idle={!forma.conTexto && !hasStaged} onPress={sendTimed} onLongPress={sealedMode ? undefined : () => props.onProgramar(field.latest().trim())} />
            ) : props.ownLila && talks && props.commands ? (
              <SendButton testID="btn-hablar-con-lila" label="Hablar con Obrix" mic onPress={() => setTalkingWith(props.ownLila ?? null)} />
            ) : (
              <BotonDeVoz
                deshabilitado={props.subiendo}
                onEmpezar={alEmpezarVoz}
                onMover={setSosteniendo}
                onSoltar={(decision) => void alSoltarVoz(decision)}
              />
            )}
          </>
        )}
      </WritingBar>}

      {voz.estado.fase === 'sin-permiso' || voz.estado.fase === 'error' ? (
        <Pressable onPress={voz.limpiarAviso} className="px-4 pb-2">
          <Text testID="aviso-voz" className="text-sm text-error">
            {voz.estado.fase === 'sin-permiso' ? 'Permite el micrófono para mandar notas de voz.' : voz.estado.motivo}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
});

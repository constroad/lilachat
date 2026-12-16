import { memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { beginInteraction, SEND_FRAME_WINDOW_MS, timed, useRenderCost } from '../diagnostico/frameMonitor';
import { Camera, Plus, Send, X } from 'lucide-react-native';
import { duracionDeVoz, insertarEnTexto, type MencionEnMensaje, type Seleccion } from '@lilachat/shared';
import { MOTION_MS } from '@lilachat/shared';
import type { MencionElegida } from '@lilachat/shared';
import { deleteBeforeCursor, draftToRestore, fieldAfterChange, fieldAfterSelection, fieldAfterWrite, formKeyOf, selectionOfChange } from '@lilachat/shared';
import { useColores } from '../ui/tema';
import { useChatFont } from '../ui/chatFont';
import { precalentarPermisoDeVoz, useGrabadorDeVoz, type NotaGrabada } from './useGrabadorDeVoz';
import { guardarBorrador, leerBorrador } from './borradores';
import { useClipboardImage } from './useClipboardImage';
import { PasteImageChip } from './PasteImageChip';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { StagedStrip, type StagedPhotos } from './StagedStrip';
import { launchText } from './SendFlightLayer';
import { emptyFieldHeight, useFieldCollapse } from './useFieldCollapse';
import type { FotoElegida } from './envioDeFotos';
import { BotonDeVoz } from './BotonDeVoz';
import { formaDelTexto, type FormaDelTexto } from './campoDeTexto';
import type { DecisionDeVoz, mientrasSostiene } from './gestoDeVoz';
import { useMenciones, type MentionableMember } from './useMenciones';
import { SugerenciasDeMencion } from './SugerenciasDeMencion';
import { useEmojiShortcode } from './emojiShortcode/useEmojiShortcode';
import { EmojiSuggestions } from './emojiShortcode/EmojiSuggestions';
import { EmojiToggle } from './EmojiToggle';
import { LinkPreviewWhileTyping } from './LinkPreviewWhileTyping';
import type { ChatCommands } from './commands/useChatCommands';
import { CommandPanel } from './commands/CommandPanel';
import { EphemeralAnswers } from './commands/EphemeralAnswers';
import { AppFormSheet } from './commands/AppFormSheet';
import { ChatQuickActions } from './commands/ChatQuickActions';
import { ComposerContextBar } from './ComposerContextBar';


/** Cuánto se espera tras la última tecla para guardar el borrador. */
const ESPERA_PARA_GUARDAR_MS = 500;
/** «Responder» from the message menu: the field takes the focus once the menu has closed (a closing modal swallows the keyboard on Android). */
const REPLY_FOCUS_DELAY_MS = 250;
/** Solo un texto con algo así lleva tarjeta: sin esto, cada tecla redibujaría la barra. */
const PARECE_UN_LINK = /https?:\/\/|www\./i;
/** José 13/11: how much of the screen a long text may take before the field scrolls. */
const COMPOSER_MAX_SHARE = 0.3;
/** One UI (15/12, prototype `.pill`/`.cb`): the 50 dp pill and round buttons. Literal, so NativeWind sees them. */
const PILL = 'min-h-[50px] min-w-0 flex-1 rounded-[25px] bg-surface shadow-sm';
const ROUND = 'h-[50px] w-[50px] items-center justify-center rounded-full';
/** The arrow grows in when the first letter or photo turns the microphone into «send» (CHAT-MOTION e). */
const SEND_ICON_IN = ZoomIn.duration(MOTION_MS.thumbOut);
/** The «+» is glass: the surface a little see-through over the chat, with the pill's soft shadow. */
const GLASS = 'bg-surface/85 shadow-sm';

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
  const colores = useColores();
  // The bar is one point above the bubble (16 at Mediana, as it was).
  const font = useChatFont();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  /**
   * El campo NO es controlado (FL12, §49 #15): con `value` cada tecla iba y
   * volvía entre JS y el nativo y redibujaba la barra, y con el hilo JS ocupado
   * se veían letras que tardaban. El texto vive en un ref; el estado solo
   * guarda su FORMA, que cambia al cruzar vacío ↔ con texto.
   */
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const clipboard = useClipboardImage(focused, props.modoSecreto !== 'bloqueado' && Boolean(props.onPasteImage));
  const textoRef = useRef('');
  const [forma, setForma] = useState<FormaDelTexto>(() => formaDelTexto(''));
  /**
   * Poner un texto desde la app (borrador, edición, devolverlo, un emoji, una
   * mención) remonta el campo con ese valor. `enfocar` lo deja con el teclado
   * abierto si lo tenía; `cursor`, dónde queda el cursor.
   */
  const [inicial, setInicial] = useState<{ texto: string; version: number; enfocar?: boolean; cursor?: number }>({ texto: '', version: 0 });
  const reflejar = (texto: string) => {
    textoRef.current = texto;
    const nueva = formaDelTexto(texto);
    setForma((antes) => (antes.vacio === nueva.vacio && antes.conTexto === nueva.conTexto ? antes : nueva));
  };
  /**
   * The caret the app splices at (emoji, the panel's backspace, mentions),
   * always measured on `textoRef`'s text: every write from the app moves it
   * where the write left it (José 30/11: a caret left over from the text
   * before deleted a range of the new one).
   */
  const seleccion = useRef<Seleccion | null>(null);
  /** Something was typed since the field got its text from the app: a late draft must not replace it. */
  const typedSinceWrite = useRef(false);
  const fieldNow = () => ({ text: textoRef.current, selection: seleccion.current ?? fieldAfterWrite(textoRef.current).selection });
  const ponerTexto = (texto: string) => {
    reflejar(texto);
    seleccion.current = fieldAfterWrite(texto).selection;
    typedSinceWrite.current = false;
    setInicial((antes) => ({ texto, version: antes.version + 1 }));
  };
  /**
   * Emptying after sending. A field born from a text the app put in it (a
   * restored draft) ignored `clear()` and kept the text it had just sent
   * (emulator, 19/10). Only then, and with nothing typed since, it is mounted
   * again empty, with its keyboard. Doing it always often closed and opened the
   * keyboard on a send: the whole screen went down and up (José 16/12).
   */
  const limpiarCampo = () => {
    const enfocar = inputRef.current?.isFocused() ?? false;
    inputRef.current?.clear();
    reflejar('');
    seleccion.current = fieldAfterWrite('').selection;
    const typed = typedSinceWrite.current;
    typedSinceWrite.current = false;
    setTextoConLink('');
    if (inicial.texto !== '' && !typed) setInicial((antes) => ({ texto: '', version: antes.version + 1, enfocar }));
  };
  /**
   * Escribir DESDE la app (un emoji, completar una mención). Se probó dejar el
   * campo controlado un solo render (`value` + `selection`) y después de un
   * borrador restaurado el `clear()` de enviar quedaba ignorado por el nativo:
   * el texto seguía en el campo (emulador, 19/10). Remontar alinea los
   * contadores del nativo y del JS; con el panel de emojis abierto el campo no
   * tiene el foco, y con el teclado abierto el campo nuevo lo retoma.
   */
  const escribir = (texto: string, cursor: number) => {
    reflejar(texto);
    programarBorrador();
    setTextoConLink(PARECE_UN_LINK.test(texto) ? texto : '');
    seleccion.current = fieldAfterWrite(texto, cursor).selection;
    const enfocar = inputRef.current?.isFocused() ?? false;
    setInicial((antes) => ({ texto, version: antes.version + 1, enfocar, cursor }));
  };
  const writeCommand = (texto: string) => {
    escribir(texto, texto.length);
    props.commands?.onType(texto);
  };
  // El cursor va donde quedó lo insertado, apenas el campo nuevo existe.
  useEffect(() => {
    const { cursor } = inicial;
    if (cursor === undefined) return;
    const ubicar = setTimeout(() => inputRef.current?.setSelection(cursor, cursor), 0);
    return () => clearTimeout(ubicar);
  }, [inicial]);
  /** El texto, solo si parece tener un link: es lo único que mira la tarjeta. */
  const [textoConLink, setTextoConLink] = useState('');
  const menciones = useMenciones(props.miembros);
  const emojis = useEmojiShortcode();
  // The panel's state lives in `EmojiToggle`: here it re-rendered the whole bar on every open and close.
  const focusInput = useCallback(() => inputRef.current?.focus(), []);
  /** What the emoji panel types, always with this render's text and cursor. */
  const typeFromPanel = useRef({ insert: (_emoji: string) => {}, back: () => {} });
  typeFromPanel.current = {
    insert: (emoji) => {
      const inserted = insertarEnTexto(textoRef.current, seleccion.current, emoji);
      escribir(inserted.texto, inserted.cursor);
    },
    back: () => {
      const remaining = deleteBeforeCursor(textoRef.current, seleccion.current);
      escribir(remaining.texto, remaining.cursor);
    },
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
      return ponerTexto(textoAEditar);
    }
    let vigente = true;
    typedSinceWrite.current = false;
    void leerBorrador(chatId).then((guardado) => {
      if (!vigente) return;
      // Read from the disk, it may arrive after the first keys: what was typed stays (José 30/11).
      const restore = draftToRestore(guardado, typedSinceWrite.current);
      if (restore !== null) ponerTexto(restore);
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
    esperaDelBorrador.current = setTimeout(() => guardarBorrador(chatId, textoRef.current), ESPERA_PARA_GUARDAR_MS);
  };
  useEffect(
    () => () => {
      if (esperaDelBorrador.current) clearTimeout(esperaDelBorrador.current);
      if (guardable.current) guardarBorrador(chatId, textoRef.current);
    },
    [chatId],
  );

  const mandarVoz = async (cancelar = false) => {
    const nota = await voz.terminar({ cancelar });
    if (nota) await props.onNotaDeVoz(nota);
  };

  // El micrófono sostenido (FL9, `gestoDeVoz`): mientras el dedo está apoyado,
  // la barra avisa qué pasaría al soltar; al soltar se manda, se cancela o
  // queda grabando sin el dedo («bloqueada»), que es lo que hacía el toque.
  const [sosteniendo, setSosteniendo] = useState<ReturnType<typeof mientrasSostiene> | null>(null);
  const inicioDeVoz = useRef<Promise<void> | null>(null);
  const modoVoz = sosteniendo !== null ? 'sosteniendo' : voz.estado.fase === 'grabando' ? 'bloqueada' : 'normal';
  const alEmpezarVoz = () => {
    setSosteniendo('normal');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    inicioDeVoz.current = voz.empezar();
  };
  const alSoltarVoz = async (decision: DecisionDeVoz) => {
    setSosteniendo(null);
    await inicioDeVoz.current;
    if (decision === 'cancelar') await mandarVoz(true);
    else if (decision === 'enviar') await mandarVoz();
  };

  const sealedMode = props.modoSecreto === 'sealed';
  const hasStaged = Boolean(props.staged?.items.length);
  const reducedMotion = useReducedMotion();
  const { collapseFrom, collapseStyle, pinned } = useFieldCollapse(reducedMotion);

  const enviar = () => {
    const texto = textoRef.current;
    collapseFrom(inputRef.current);
    // The text becomes its bubble right where it is and climbs to its place (CHAT-MOTION e).
    const isCommand = Boolean(props.commands) && texto.trimStart().startsWith('/');
    if (props.flies && !props.editando && !hasStaged && !isCommand) launchText(inputRef.current, { text: texto, quoting: Boolean(props.respondiendoA), reducedMotion });
    limpiarCampo();
    programarBorrador();
    if (props.staged?.items.length && !props.editando) {
      props.staged.send(texto);
      return;
    }
    if (props.editando) {
      const { seq } = props.editando;
      void props.onEditar(seq, texto).then((ok) => {
        if (!ok) ponerTexto(texto);
      });
      return;
    }
    const rangos = menciones.rangos();
    const outside = menciones.outside(texto);
    menciones.limpiar();
    const respondiendoA = props.respondiendoA?.seq;
    // Plan 1, F0: the frames after the tap on send (pending bubble, scroll, the field emptying).
    beginInteraction('enviar', SEND_FRAME_WINDOW_MS);
    const sendAsText = () =>
      void props.onEnviar(texto, respondiendoA, rangos).then((ok) => {
        // Not sent: the text goes back to the field; losing it would be worse than the notice.
        if (!ok) ponerTexto(texto);
        else if (outside.length > 0) props.onOutsideMentions?.(outside);
      });
    if (!props.commands) return sendAsText();
    // A «/» line waits for the space's commands before deciding (23/10: a fast «/clima» went to the channel as text).
    void props.commands.runIfCommand(texto).then((outcome) => {
      if (outcome === 'not-command') sendAsText();
      else if (!outcome) ponerTexto(texto);
    });
  };
  // The tap itself, labeled: a text drops 30 JS frames with only ~35 ms of named work (§5.8).
  const sendTimed = () => timed('tocar-enviar', enviar);

  // One UI (José 15/12, prototype `.comp`): the round «+» of glass on the left opens what can be attached,
  // and the pill holds the emoji (and stickers) on its left, the field, and the camera while it is empty.
  const campoDeTexto = (
    <>
    <Pressable
      testID="btn-clip"
      accessibilityLabel="Adjuntar"
      onPress={props.onAdjuntar}
      disabled={props.subiendo}
      android_ripple={{ color: colores.outline, borderless: true, radius: 25 }}
      className={`${ROUND} ${GLASS}`}
    >
      <Plus size={24} color={colores['on-surface']} />
    </Pressable>
    <View className={PILL}>
      {/* Mounted while the chat can stage, at height 0 when empty: the last removal closes smoothly (CHAT-MOTION c). */}
      {props.staged ? <StagedStrip staged={props.staged} /> : null}
      <View className="flex-row items-end pr-1">
      <EmojiToggle onKeyboard={focusInput} />
      <Animated.View className="min-w-0 flex-1 justify-end" style={collapseStyle}>
      <TextInput
        key={inicial.version}
        ref={inputRef}
        defaultValue={inicial.texto}
        onSelectionChange={(evento) => {
          seleccion.current = fieldAfterSelection(fieldNow(), evento.nativeEvent.selection).selection;
          menciones.alCambiar(textoRef.current, evento.nativeEvent.selection.end);
          emojis.onChange(textoRef.current, evento.nativeEvent.selection.end);
        }}
        // Al entrar a editar, o al completar una mención con el teclado abierto,
        // el campo se remonta con el texto: que siga con el foco.
        autoFocus={editandoAhora || inicial.enfocar === true}
        testID="input-mensaje"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // 50, the height of the round buttons beside it (One UI, 15/12; FL13: with less, Android's multiline grew and they misaligned).
        className="min-h-[50px] min-w-0 py-3 pr-2 text-on-surface"
        // José 13/11: it grows with a long text, like Claude's input, up to a third of the screen.
        // Empty is one line, said: emptied by the app, the native field kept the height of the text it had.
        style={{ fontSize: font.size + 1, ...(pinned ? { minHeight: pinned } : {}), maxHeight: forma.vacio ? (pinned ?? emptyFieldHeight(font.line, fontScale)) : Math.round(windowHeight * COMPOSER_MAX_SHARE) }}
        // «Mensaje», como WhatsApp: con el emoji adentro, «Escribe un mensaje» se partía en dos líneas.
        placeholder="Mensaje"
        placeholderTextColor={colores.outline}
        multiline
        // Android sends the caret with the text of the same keystroke: the two always describe one text.
        // It runs right before `onChangeText`.
        onChange={(event) => {
          seleccion.current = fieldAfterChange(fieldNow(), event.nativeEvent.text, selectionOfChange(event.nativeEvent)).selection;
          typedSinceWrite.current = true;
        }}
        onChangeText={(texto) => {
          reflejar(texto);
          programarBorrador();
          setTextoConLink(PARECE_UN_LINK.test(texto) ? texto : '');
          props.commands?.onType(texto);
          // «Escribiendo» solo al agregar texto: vaciar el campo no lo es.
          if (texto.length > 0) props.onEscribiendo();
        }}
      />
      </Animated.View>
      {/* The ⚡ of a channel or the chat with an app: its actions and its commands, one button (José 06/11). */}
      {props.commands && forma.vacio ? <ChatQuickActions commands={props.commands} onWriteCommand={writeCommand} onStartVisit={props.onStartVisit} /> : null}
      {forma.vacio ? (
      <Pressable
        testID="btn-camara"
        accessibilityLabel="Tomar una foto"
        onPress={props.onCamara}
        disabled={props.subiendo}
        android_ripple={{ color: colores.outline, borderless: true, radius: 20 }}
        className="h-[50px] w-11 items-center justify-center"
      >
        <Camera size={21} color={colores['on-surface-variant']} />
      </Pressable>
      ) : null}
      </View>
    </View>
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
        <AppFormSheet key={formKeyOf(props.commands.appAnswers.openForm)} answer={props.commands.appAnswers.openForm} personName={props.myName} where={props.where} onSubmit={(values) => props.commands!.appAnswers.submitForm(props.commands!.appAnswers.openForm!, values)} onUpload={(photo, stamp) => props.commands!.appAnswers.uploadPhoto(props.commands!.appAnswers.openForm!.commandId, photo, stamp)} onPlace={(point) => props.commands!.appAnswers.placeOf(props.commands!.appAnswers.openForm!.commandId, point)} onRefresh={(draft) => props.commands!.appAnswers.refreshForm(props.commands!.appAnswers.openForm!, draft)} onPreview={(draft) => props.commands!.appAnswers.previewForm(props.commands!.appAnswers.openForm!, draft)} onClose={() => props.commands!.appAnswers.dismiss(props.commands!.appAnswers.openForm!.commandId)} />
      ) : null}
      {props.commands ? (
        <CommandPanel
          groups={props.commands.suggestions}
          onPick={(command) => writeCommand(`/${command} `)}
        />
      ) : null}
      {props.notice}
      <EmojiSuggestions options={emojis.options} onPick={(emoji) => {
        const done = emojis.pick(textoRef.current, emoji);
        if (done) escribir(done.text, done.caret);
      }} />
      <SugerenciasDeMencion
        sugerencias={menciones.sugerencias}
        onElegir={(miembro) => {
          const completado = menciones.choose(textoRef.current, miembro);
          if (completado) escribir(completado.texto, completado.cursor);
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
      <View className="flex-row items-end gap-2 px-2.5 pt-1.5" style={{ paddingBottom: props.margenPie }}>
        {props.modoSecreto === 'bloqueado' ? (
          <View testID="composer-bloqueado" className={`${PILL} items-center justify-center px-4`}>
            <Text className="text-center text-[13px] text-on-surface-variant">Esperando la clave del chat secreto…</Text>
          </View>
        ) : (
          <>
            {modoVoz === 'bloqueada' ? (
              // Grabando sin el dedo: la barra ES la grabación —cancelar, el
              // tiempo y mandar—. Un campo al lado invita a escribir mientras se habla.
              <>
                <Pressable
                  testID="btn-cancelar-voz"
                  accessibilityLabel="Cancelar la nota de voz"
                  onPress={() => void mandarVoz(true)}
                  className={`${ROUND} ${GLASS}`}
                >
                  <X size={22} color={colores.error} />
                </Pressable>
                <View className={`${PILL} flex-row items-center gap-2 px-4`}>
                  <View className="h-2.5 w-2.5 rounded-full bg-error" />
                  <Text testID="tiempo-voz" className="text-base font-semibold text-on-surface">
                    {duracionDeVoz(voz.estado.fase === 'grabando' ? voz.estado.ms : 0)}
                  </Text>
                  <Text className="text-[12px] text-on-surface-variant">Grabando…</Text>
                </View>
              </>
            ) : modoVoz === 'sosteniendo' ? (
              <View
                testID="barra-sosteniendo-voz"
                className={`${PILL} flex-row items-center gap-2 px-4`}
              >
                <View className="h-2.5 w-2.5 rounded-full bg-error" />
                <Text testID="tiempo-voz" className="text-base font-semibold text-on-surface">
                  {duracionDeVoz(voz.estado.fase === 'grabando' ? voz.estado.ms : 0)}
                </Text>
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
              </View>
            ) : (
              campoDeTexto
            )}
            {/* A la derecha, UN botón. El micrófono queda en el mismo lugar del
                árbol mientras se sostiene: si se reemplazara, el gesto se cortaría. */}
            {modoVoz === 'bloqueada' ? (
              <Pressable
                testID="btn-enviar-voz"
                accessibilityLabel="Enviar la nota de voz"
                onPress={() => void mandarVoz()}
                className={`${ROUND} bg-badge`}
              >
                <Send size={21} color={colores['on-badge']} />
              </Pressable>
            ) : modoVoz === 'normal' && (forma.conTexto || sealedMode || hasStaged) ? (
              <Pressable
                testID="btn-enviar"
                accessibilityLabel="Enviar"
                disabled={!forma.conTexto && !hasStaged}
                onLongPress={sealedMode ? undefined : () => props.onProgramar(textoRef.current.trim())}
                onPress={sendTimed}
                className={`${ROUND} bg-badge ${forma.conTexto || hasStaged ? '' : 'opacity-40'}`}
              >
                <Animated.View entering={reducedMotion ? undefined : SEND_ICON_IN}>
                  <Send size={21} color={colores['on-badge']} />
                </Animated.View>
              </Pressable>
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
      </View>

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

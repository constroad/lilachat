import { scrollFlatListTo } from './scrollSafely';
import { useThreadReveal } from './threadReveal';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccionesDeTarjetaContext, type AccionesDeTarjeta } from './accionesDeTarjeta';
import { FlatList, Keyboard, Pressable, Text, View } from 'react-native';
import { StickerArt, useStickerPlayback } from './stickers/StickerMessage';
import { StickerSoundOverlay, useStickerSound } from './stickers/stickerSound';
import { Modal } from '../ui/Modal';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useScrollConTeclado } from './useScrollConTeclado';
import { ChatKeyboardArea } from './ChatBottom';
import { ArrowLeft, Camera, ClipboardCheck, Smile, Square, SquareCheck } from 'lucide-react-native';
import { botMessageParts, checklistMembers, formatClock, memberBadge, drawsAsList, miReaccion, primerEnlace, puedeEditar, puedeReaccionar, resolveDeliveryState, type DeliveryState, type MemberPill } from '@lilachat/shared';
import type { MencionElegida, MencionEnMensaje } from '@lilachat/shared';
import { useMenciones, type MentionableMember } from './useMenciones';
import { SugerenciasDeMencion } from './SugerenciasDeMencion';
import { useEmojiShortcode } from './emojiShortcode/useEmojiShortcode';
import { EmojiSuggestions } from './emojiShortcode/EmojiSuggestions';
import { ThreadPicker } from './ThreadPicker';
import { ChecklistEnElChat } from './ChecklistEnElChat';
import { CreateChecklistScreen } from '../agenda/CreateChecklistScreen';
import { FLAT_INDENT, FlatMessageRow } from './FlatMessageRow';
import { useGroupsAsList } from '../ui/groupsAsList';
import { Avatar } from '../ui/Avatar';
import { useMargenes } from '../ui/useMargenes';
import { useColores } from '../ui/tema';
import { colorDeAutor } from './burbuja';
import { ThreadMediaReply } from './ThreadMediaReply';
import { TextoConHora } from './TextoConHora';
import { TarjetaDelChat } from './TarjetaDelChat';
import { MessageMedia } from './MessageMedia';
import { useThreadPhotoViewer } from './useThreadPhotoViewer';
import { TextoConEnlaces } from './TextoConEnlaces';
import { LinkPreviewCard } from './LinkPreviewCard';
import type { ChatMessage, PendingMessage } from './useChat';
import type { RespuestaDeReaccion } from './useCambiosDeMensajes';
import { BarraDeReacciones } from './reacciones/BarraDeReacciones';
import { PastillaDeReacciones } from './reacciones/PastillaDeReacciones';
import { useReaccionesEnPantalla } from './reacciones/useReaccionesEnPantalla';
import { failedReplyOf, isThreadMediaReply, replyRowOf, threadBotContentOf, threadCanPaste } from './threadReply';
import { FailedSendNotice } from './FailedSendNotice';
import { BotCardView } from './BotCardView';
import { BotFilesAlbum } from './BotFilesAlbum';
import { useThreadAttachments } from './useThreadAttachments';
import { GlassButton, PillButton, SendButton, WritingBar, WritingPill } from './writingBar/WritingBar';
import { WritingField } from './writingBar/WritingField';
import { useWritingField } from './writingBar/useWritingField';
import { ComposerContextBar } from './ComposerContextBar';
import { useThreadListEnd } from './useThreadListEnd';
import { Alert } from '../ui/ask/alert';
import { threadViewOf, type ThreadLane } from './threadLane';

/** Side of a sticker reply in the thread (dp). */
const STICKER_IN_THREAD = 120;
/** Lo escrito y no mandado en cada hilo, mientras la app está abierta. */
const borradores = new Map<string, string>();
/** How long the reply reached from a notice stays highlighted. */
const HIGHLIGHT_MS = 1500;
/** The second `scrollToIndex`, once the heights are measured (as in the chat). */
const SECOND_PASS_MS = 400;

type Respuesta = ChatMessage | PendingMessage;
const esPendiente = (mensaje: Respuesta): mensaje is PendingMessage => mensaje.pending === true;

/**
 * Un hilo (E3, 20/10; diseño `e3-app-hilo`): la raíz arriba, sus respuestas
 * como un chat y un campo para responder, con «También enviar al chat». Es un
 * modal dentro de la conversación: funciona igual en el teléfono y en el panel
 * de la tablet. Atrás lo cierra; lo escrito queda como borrador.
 */
/** The modal's slide-in; focusing earlier does not raise the keyboard. */
const FOCUS_AFTER_OPEN_MS = 350;

export function HiloScreen(props: {
  raiz: ChatMessage | null;
  /** The reply to bring into view and highlight: the one a tapped notice was about. */
  highlightReply?: number;
  /** Opened by «Responder» (pending 110): the reply field takes the keyboard. */
  focusInput?: boolean;
  chatId: string;
  chatName: string;
  yo: string;
  /** Para la tarjeta de los enlaces (20/10: en el hilo un link quedaba como texto). */
  jwt: string;
  esGrupo: boolean;
  nombres: ReadonlyMap<string, string>;
  fotos: ReadonlyMap<string, string>;
  /** Each member's role: the pill next to the name in the Slack format (design `s-02`). */
  roles: ReadonlyMap<string, MemberPill>;
  /** A chat of a company space: always the Slack format. */
  workspaceId?: string;
  respuestas: readonly ChatMessage[];
  /** The server answered with this thread's replies: until then (capped) the list stays hidden (`threadReveal`). */
  repliesReady?: boolean;
  pendientes: readonly PendingMessage[];
  leidoHasta: number;
  entregadoHasta: number;
  onEnviar: (texto: string, enElChat: boolean, menciones?: (texto: string) => MencionEnMensaje[]) => Promise<{ ok: boolean }>;
  /** Who `@` offers in the reply field (José 25/10: tagging did not work in threads). */
  mencionables?: MentionableMember[];
  /** Mentioned people who are not in the channel, once the reply left: the screen offers to add them. */
  onOutsideMentions?: (people: MencionElegida[]) => void;
  /** A line over the field (the offer to add them). */
  notice?: ReactNode;
  /** Reacciones (20/10): mantener presionada una respuesta muestra la barra. */
  reaccionar: (seq: number, emoji: string | null) => Promise<RespuestaDeReaccion>;
  /** Edit an own reply (José, 20/10: «in a thread I can't edit my message»); the same rule as the chat. */
  editar: (seq: number, texto: string) => Promise<{ ok: boolean; motivo?: string }>;
  /** Deletes for everyone, like «Eliminar para todos» in the chat. */
  onDelete?: (seq: number) => void;
  onCerrar: () => void;
  /** A row or a button of a card in the thread runs its line (José, 05/11: the card of a voucher lives here). */
  runLine?: AccionesDeTarjeta['runLine'];
  /** A reply refused for good (José 06/12): the chat's own «No se envió» choice, retry or discard. */
  onFailed?: (clientKey: string, reason: string) => void;
  /** One lane of a card's thread (José 23/12): only its replies, under the row's title, and no composer. */
  lane?: ThreadLane;
  /** Opens a thread, in a lane or whole: a lane row of the root switches the lane, «Ver todo el hilo» drops it. */
  onOpenThread?: (root: number, lane?: ThreadLane) => void;
}) {
  const tarjetas = useMemo(() => ({ runLine: props.runLine, openThread: props.onOpenThread }), [props.runLine, props.onOpenThread]);
  const view = threadViewOf(props.respuestas, props.lane);
  const photoViewer = useThreadPhotoViewer({ root: props.raiz, replies: view.replies, me: props.yo, isGroup: props.esGrupo, names: props.nombres, chatName: props.chatName, onDelete: props.onDelete, forward: { chatId: props.chatId, jwt: props.jwt } });
  const colores = useColores();
  const margenes = useMargenes();
  // El teclado tapa el margen de la barra de navegación: la barra de escribir sube eso menos (20/10:
  // la franja vacía bajo «También enviar al chat»), y la lista sigue al teclado como el chat.
  const ScrollConTeclado = useScrollConTeclado(margenes.pie);
  const clave = `${props.chatId}:${props.raiz?.seq ?? ''}`;
  const [enElChat, setEnElChat] = useState(false);
  const lista = useRef<FlatList<Respuesta>>(null);
  const listEnd = useThreadListEnd(lista);
  const reveal = useThreadReveal(props.raiz ? `${props.chatId}:${props.raiz.seq}` : null, props.repliesReady !== false);
  const [barraEn, setBarraEn] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ seq: number; original: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [notice, setNotice] = useState('');
  /** A checklist inside the thread (backlog 30): its card stays among the replies. */
  const [creatingChecklist, setCreatingChecklist] = useState(false);
  // While editing, the draft of a new reply is kept as it was (it comes back after saving).
  const field = useWritingField((value) => { if (!editing) borradores.set(clave, value); });
  const { input } = field;
  const [focused, setFocused] = useState(false);
  // Photos, videos and files into the thread (José 06/12), with the chat's own clip, camera, paste and queue.
  const attach = useThreadAttachments({ chatId: props.chatId, chatName: props.chatName, root: props.raiz?.seq ?? null, alsoInChat: enElChat, canPaste: threadCanPaste({ focused, editing: Boolean(editing), open: props.raiz !== null && view.composer }), onSpent: () => setEnElChat(false), onError: setNotice });
  const mentions = useMenciones(props.mencionables);
  // «:hug» offers the emojis by name, as in the chat composer (José 17/11).
  const emojis = useEmojiShortcode();
  useEffect(() => {
    mentions.limpiar();
    // Never with focus: a field left focused behind Back reopened the keyboard, and the text went to the chat's composer (10/12).
    field.write(borradores.get(clave) ?? '', false);
    listEnd.stick();
    setEnElChat(false);
    setBarraEn(null);
    setEditing(null);
    setPicking(false);
    setNotice('');
    setCreatingChecklist(false);
  }, [clave]);
  const wantsKeyboard = Boolean(props.raiz && props.focusInput && view.composer);
  useEffect(() => {
    if (!wantsKeyboard) return;
    // After the modal slides in: a focus during the animation is dropped on Android.
    const timer = setTimeout(() => input.current?.focus(), FOCUS_AFTER_OPEN_MS);
    return () => clearTimeout(timer);
  }, [wantsKeyboard, clave]);
  // Las hojas viven DENTRO del modal del hilo: las del chat quedarían detrás.
  const reacciones = useReaccionesEnPantalla({ mensajes: view.replies, reaccionar: props.reaccionar, yo: props.yo, nombres: props.nombres, fotos: props.fotos, alReaccionar: () => setBarraEn(null) });
  // A lane shows what the app sent there; what I am sending goes to the whole thread.
  const rows: Respuesta[] = view.composer ? [...view.replies, ...props.pendientes] : [...view.replies];
  // From a notice: the tapped reply comes into view and is highlighted for a moment, like a quote in the chat.
  const [highlighted, setHighlighted] = useState<number | null>(null);
  /** Which opening already jumped, so a reply arriving later does not pull the list back. */
  const jumpedKey = useRef<string | null>(null);
  const replyIndex = replyRowOf(rows, props.highlightReply);
  // The second pass runs later: the rows may have shrunk by then (`scrollToIndex out of range`, 06/11).
  const latestRows = useRef(rows);
  latestRows.current = rows;
  useEffect(() => {
    if (props.raiz === null) jumpedKey.current = null;
    const key = `${clave}:${props.highlightReply}`;
    if (props.raiz === null || replyIndex < 0 || jumpedKey.current === key) return;
    jumpedKey.current = key;
    const scrollToReply = () => {
      const index = replyRowOf(latestRows.current, props.highlightReply);
      scrollFlatListTo(lista.current, { index, animated: false, viewPosition: 0.4 });
    };
    scrollToReply();
    setTimeout(scrollToReply, SECOND_PASS_MS);
    setHighlighted(props.highlightReply ?? null);
  }, [props.raiz, replyIndex, props.highlightReply, clave]);
  useEffect(() => {
    if (highlighted === null) return;
    const clearTimer = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS);
    return () => clearTimeout(clearTimer);
  }, [highlighted]);
  const nombreDe = (id: string) => (id === props.yo ? 'Tú' : (props.nombres.get(id) ?? 'Alguien'));
  // The thread follows its chat: as a list in the Slack format (design `s-02`).
  // Drawn as Slack rows only when the person asked for the list (José 25/11: bubbles, like WhatsApp and Telegram).
  const flat = drawsAsList({ kind: props.esGrupo ? 'group' : 'direct' }, { groupsAsList: useGroupsAsList() });
  const badgeOf = (id: string) => memberBadge({ ...props.roles.get(id), isMe: id === props.yo });

  const startEditing = (seq: number) => {
    const reply = props.respuestas.find((one) => one.seq === seq);
    if (!reply?.body) return;
    setBarraEn(null);
    setEditing({ seq, original: reply.body });
    field.write(reply.body, true);
    setNotice('');
  };
  const stopEditing = () => {
    setEditing(null);
    field.write(borradores.get(clave) ?? '');
  };
  const saveEdit = async (edit: { seq: number; original: string }) => {
    const limpio = field.latest().trim();
    if (!limpio || limpio === edit.original) return stopEditing();
    const result = await props.editar(edit.seq, limpio);
    if (!result.ok) return setNotice(result.motivo ?? 'No se pudo editar.');
    stopEditing();
  };
  const confirmDelete = (seq: number) => {
    setBarraEn(null);
    Alert.alert('¿Eliminar el mensaje?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar para todos', style: 'destructive', onPress: () => props.onDelete?.(seq) },
    ]);
  };
  const canDelete = (reply: ChatMessage) => Boolean(props.onDelete) && String(reply.senderId) === props.yo && !reply.deletedAt;
  const canEdit = (reply: ChatMessage) =>
    !reply.ref && puedeEditar({ yo: props.yo, autor: String(reply.senderId), kind: reply.kind, eliminado: Boolean(reply.deletedAt), secreto: false, enviadoEn: reply.at, ahora: Date.now() }).permitido;

  const enviar = async () => {
    if (editing) return saveEdit(editing);
    const limpio = field.latest().trim();
    if (!limpio && !attach.hasStaged) return;
    field.clear();
    listEnd.stick();
    borradores.delete(clave);
    // The waiting photos go with what was typed as their caption, as in the chat.
    if (attach.hasStaged) return void attach.sendStaged(limpio);
    // Como en Slack: «También enviar al chat» vale para una respuesta, no para las que siguen.
    setEnElChat(false);
    const ranges = mentions.rangos();
    const outside = mentions.outside(limpio);
    mentions.limpiar();
    const r = await props.onEnviar(limpio, enElChat, ranges);
    if (!r.ok) {
      field.write(limpio);
      setEnElChat(enElChat);
    } else if (outside.length > 0) props.onOutsideMentions?.(outside);
    listEnd.goToEnd(100);
  };

  return (
    <AccionesDeTarjetaContext.Provider value={tarjetas}>
    <Modal visible={props.raiz !== null} animationType="slide" onRequestClose={props.onCerrar}>
      <ChatKeyboardArea style={{ flex: 1 }}>
      <View className="flex-1 bg-background" testID="pantalla-hilo">
        <View className="flex-row items-center gap-2 border-b border-outline/10 bg-surface px-2 pb-2" style={{ paddingTop: margenes.cabecera }}>
          <Pressable testID="btn-cerrar-hilo" accessibilityLabel="Volver al chat" onPress={props.onCerrar} className="h-11 w-11 items-center justify-center">
            <ArrowLeft size={22} color={colores['on-surface']} />
          </Pressable>
          <View className="min-w-0 flex-1">
            <Text testID="titulo-hilo" className="text-[17px] font-semibold text-on-surface" numberOfLines={1}>{view.title}</Text>
            <Text className="text-[12px] text-on-surface-variant" numberOfLines={1}>
              {props.chatName}
            </Text>
          </View>
          {view.composer ? (
            <Pressable testID="btn-checklist-hilo" accessibilityLabel="Crear un checklist en el hilo" onPress={() => { Keyboard.dismiss(); setCreatingChecklist(true); }} className="h-11 w-11 items-center justify-center">
              <ClipboardCheck size={21} color={colores['on-surface-variant']} />
            </Pressable>
          ) : null}
        </View>
        {props.raiz ? (
          <FlatList
            ref={lista}
            renderScrollComponent={(propsDelScroll) => <ScrollConTeclado {...propsDelScroll} />}
            data={rows}
            keyExtractor={(fila) => fila.clientKey}
            contentContainerStyle={{ padding: 12, gap: 8 }}
            // Shown once, already at the end, with the server's replies in (José 12/12).
            style={{ opacity: reveal.revealed ? 1 : 0 }}
            onContentSizeChange={(_width, height) => {
              if (jumpedKey.current === null) listEnd.follow();
              reveal.onContentSize(height);
            }}
            {...listEnd.gestures}
            onScrollToIndexFailed={(fallo) => setTimeout(() => lista.current?.scrollToOffset({ offset: fallo.averageItemLength * fallo.index, animated: false }), 100)}
            ListHeaderComponent={flat ? (
              <FlatThreadRoot root={props.raiz} name={props.nombres.get(String(props.raiz.senderId)) ?? nombreDe(String(props.raiz.senderId))} photo={props.fotos.get(String(props.raiz.senderId))} badge={badgeOf(String(props.raiz.senderId))} count={view.replies.length} myUserId={props.yo} names={props.nombres} jwt={props.jwt} onOpenPhoto={photoViewer.open} />
            ) : (
              <ThreadHeader root={props.raiz} name={nombreDe(String(props.raiz.senderId))} photo={props.fotos.get(String(props.raiz.senderId))} count={view.replies.length} jwt={props.jwt} me={props.yo} names={props.nombres} onOpenPhoto={photoViewer.open} />
            )}
            ListEmptyComponent={view.empty ? <Text testID="carril-vacio" className="py-6 text-center text-[13px] text-on-surface-variant">{view.empty}</Text> : null}
            renderItem={({ item, index }) => {
              const mia = esPendiente(item) || String(item.senderId) === props.yo;
              const confirmada = esPendiente(item) ? null : item;
              if (flat) {
                const senderId = esPendiente(item) ? props.yo : String(item.senderId);
                const toggleBar = confirmada && puedeReaccionar({ seq: confirmada.seq, deletedAt: confirmada.deletedAt, kind: confirmada.kind }) ? () => setBarraEn((antes) => (antes === confirmada.seq ? null : confirmada.seq)) : undefined;
                return (
                  <View className={confirmada && highlighted === confirmada.seq ? 'rounded-lg bg-primary/15' : undefined}>
                    {confirmada && barraEn === confirmada.seq ? (
                      <BarraDeReacciones seq={confirmada.seq} mia={mia} conAvatar={false} indent={FLAT_INDENT} miEmoji={miReaccion(confirmada.reacciones, props.yo)} onElegir={reacciones.elegir} onMas={reacciones.masEmojis} onEditar={canEdit(confirmada) ? startEditing : undefined} onDelete={canDelete(confirmada) ? confirmDelete : undefined} />
                    ) : null}
                    <FlatMessageRow
                      item={item}
                      previous={rows[index - 1]}
                      myUserId={props.yo}
                      jwt={props.jwt}
                      linkPreview
                      names={props.nombres}
                      everyName={props.nombres}
                      delivery={resolveDeliveryState({ seq: confirmada ? confirmada.seq : null, otherReadSeq: props.leidoHasta, otherDeliveredSeq: props.entregadoHasta })}
                      authorName={props.nombres.get(senderId)}
                      authorPhoto={props.fotos.get(senderId)}
                      badge={badgeOf(senderId)}
                      onSelect={toggleBar}
                      onOpenMedia={photoViewer.open} onFailed={props.onFailed}
                    />
                    {confirmada?.reacciones?.length && !confirmada.deletedAt ? (
                      <PastillaDeReacciones id={`hilo-${confirmada.seq}`} reacciones={confirmada.reacciones} yo={props.yo} mia={mia} conAvatar={false} indent={FLAT_INDENT} seq={confirmada.seq} onTocar={reacciones.verReacciones} />
                    ) : null}
                  </View>
                );
              }
              const mediaReply = isThreadMediaReply(item) ? (
                <ThreadMediaReply
                  message={item}
                  mine={mia}
                  author={nombreDe(String(item.senderId))}
                  withAuthor={props.esGrupo}
                  me={props.yo}
                  names={props.nombres}
                  delivery={resolveDeliveryState({ seq: item.seq, otherReadSeq: props.leidoHasta, otherDeliveredSeq: props.entregadoHasta })}
                  onLongPress={puedeReaccionar({ seq: item.seq, deletedAt: item.deletedAt, kind: item.kind }) ? () => setBarraEn((was) => (was === item.seq ? null : item.seq)) : undefined}
                  onOpenPhoto={photoViewer.open}
                />
              ) : null;
              return (
                <View className={confirmada && highlighted === confirmada.seq ? 'rounded-lg bg-primary/15' : undefined}>
                  {confirmada && barraEn === confirmada.seq ? (
                    <BarraDeReacciones seq={confirmada.seq} mia={mia} conAvatar={false} miEmoji={miReaccion(confirmada.reacciones, props.yo)} onElegir={reacciones.elegir} onMas={reacciones.masEmojis} onEditar={canEdit(confirmada) ? startEditing : undefined} onDelete={canDelete(confirmada) ? confirmDelete : undefined} />
                  ) : null}
                  {mediaReply ?? (
                  <BurbujaDelHilo
                    mensaje={item}
                    mia={mia}
                    autor={esPendiente(item) ? 'Tú' : nombreDe(String(item.senderId))}
                    conAutor={props.esGrupo}
                    yo={props.yo}
                    jwt={props.jwt}
                    nombres={props.nombres}
                    entrega={resolveDeliveryState({ seq: confirmada ? confirmada.seq : null, otherReadSeq: props.leidoHasta, otherDeliveredSeq: props.entregadoHasta })}
                    onLongPress={confirmada && puedeReaccionar({ seq: confirmada.seq, deletedAt: confirmada.deletedAt, kind: confirmada.kind }) ? () => setBarraEn((antes) => (antes === confirmada.seq ? null : confirmada.seq)) : undefined}
                  />
                  )}
                  {failedReplyOf(item) ? <FailedSendNotice testID={`fallo-${item.clientKey}`} className="self-end" onPress={() => props.onFailed?.(item.clientKey, failedReplyOf(item)!.reason)} /> : null}
                  {confirmada?.reacciones?.length && !confirmada.deletedAt ? (
                    <PastillaDeReacciones id={`hilo-${confirmada.seq}`} reacciones={confirmada.reacciones} yo={props.yo} mia={mia} conAvatar={false} seq={confirmada.seq} onTocar={reacciones.verReacciones} />
                  ) : null}
                </View>
              );
            }}
          />
        ) : null}
        {view.composer ? null : (
          // A lane is the app's reel: nothing is written here, the whole thread is one tap away.
          <View className="items-center border-t border-outline/10 bg-background px-4 pt-1" style={{ paddingBottom: margenes.pie }}>
            <Pressable testID="btn-ver-todo-el-hilo" accessibilityRole="button" onPress={() => props.raiz && props.onOpenThread?.(props.raiz.seq)} className="min-h-[44px] justify-center rounded-full px-4">
              <Text className="text-[14px] font-semibold text-primary">Ver todo el hilo</Text>
            </Pressable>
          </View>
        )}
        {view.composer ? (
        <KeyboardStickyView offset={{ closed: 0, opened: margenes.pie }}>
        {/* Lifted by the keyboard, the bar rides over the replies: the thread's background keeps them from showing between its buttons (18/12). */}
        <View pointerEvents="none" className="absolute inset-0 bg-background" />
        {attach.pasteChip}
        {props.notice}
        <SugerenciasDeMencion
          sugerencias={editing ? [] : mentions.sugerencias}
          onElegir={(member) => {
            const completed = mentions.choose(field.latest(), member);
            if (completed) field.complete(completed.texto, completed.cursor);
          }}
        />
        <EmojiSuggestions options={emojis.options} onPick={(emoji) => {
          const done = emojis.pick(field.latest(), emoji);
          if (done) field.complete(done.text, done.caret);
        }} />
        {editing ? <ComposerContextBar testID="barra-edicion-hilo" title="Editando tu mensaje" text={editing.original} cancelTestID="btn-cancelar-edicion-hilo" cancelLabel="Cancelar la edición" onCancel={stopEditing} /> : null}
        {notice ? <Text testID="aviso-hilo" className="mx-4 mb-1 text-[12px] text-error">{notice}</Text> : null}
        {/* The chat's own bar (José 16/12, `writingBar/`); under it, what only a thread has. */}
        <WritingBar bottom={0}>
          {editing ? null : <GlassButton testID="btn-clip-hilo" label="Adjuntar al hilo" onPress={attach.openSheet} />}
          <WritingPill
            strip={editing ? null : attach.strip}
            lead={<PillButton testID="btn-emojis-hilo" label="Emojis y stickers" Icon={Smile} onPress={() => { Keyboard.dismiss(); setPicking(true); }} />}
            trail={!editing && field.shape.vacio && !attach.hasStaged ? <PillButton testID="btn-camara-hilo" label="Tomar una foto para el hilo" Icon={Camera} onPress={attach.openCamera} /> : null}
          >
            <WritingField
              field={field}
              testID="input-hilo"
              placeholder="Responder…"
              onFocusChange={setFocused}
              onCaret={(written, caret) => {
                mentions.alCambiar(written, caret);
                emojis.onChange(written, caret);
              }}
            />
          </WritingPill>
          <SendButton testID="btn-enviar-hilo" label={editing ? 'Guardar la edición' : 'Enviar al hilo'} saves={Boolean(editing)} idle={!field.shape.conTexto && !attach.hasStaged} onPress={() => void enviar()} />
        </WritingBar>
        <Pressable testID="casilla-tambien-al-chat" accessibilityRole="checkbox" accessibilityState={{ checked: enElChat }} onPress={() => setEnElChat((antes) => !antes)} className="min-h-[40px] flex-row items-center gap-2 px-5" style={{ marginBottom: margenes.pie }}>
          {enElChat ? <SquareCheck size={18} color={colores.primary} /> : <Square size={18} color={colores['on-surface-variant']} />}
          <Text className="text-[13px] text-on-surface-variant">También enviar al chat</Text>
        </Pressable>
        </KeyboardStickyView>
        ) : null}
      </View>
      </ChatKeyboardArea>
      {reacciones.hojas}
      {props.raiz ? (
        <CreateChecklistScreen visible={creatingChecklist} jwt={props.jwt} chat={{ id: props.chatId, name: props.chatName }} threadOf={props.raiz.seq} onClose={() => {
          setCreatingChecklist(false);
          listEnd.goToEnd(300);
        }} />
      ) : null}
      {props.raiz ? (
        <ThreadPicker
          visible={picking}
          jwt={props.jwt}
          chatId={props.chatId}
          chatName={props.chatName}
          root={props.raiz.seq}
          alsoInChat={enElChat}
          onEmoji={(emoji) => {
            field.insert(emoji);
            setPicking(false);
          }}
          onBackspace={field.backspace}
          onStickerSent={() => {
            setPicking(false);
            // Like a text reply: «También enviar al chat» counts for one.
            setEnElChat(false);
            listEnd.goToEnd(300);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
      {photoViewer.viewer}
      {attach.overlays}
    </Modal>
    </AccionesDeTarjetaContext.Provider>
  );
}

/**
 * The root of a thread in the Slack format (design `s-02-hilo-abierto`): the
 * message in a flat row with its role, and «N RESPUESTAS» with a line below.
 */
/** A reminder, poll, event or checklist opens its thread as its card (Wilson, 30/10: it read as plain text). */
const isCardRoot = (root: ChatMessage, jwt: string) => Boolean(root.ref && !root.deletedAt && jwt);

/** What the root says (José 13/11: a voucher's thread read «Archivo»): its card, its photo or file with the caption, or its text. */
function ThreadRootBody(props: { root: ChatMessage; jwt: string; me: string; names: ReadonlyMap<string, string>; textClass: string; onOpenPhoto?: (seq: number) => void }) {
  const { root } = props;
  if (isCardRoot(root, props.jwt)) return <TarjetaDelChat item={root} mia={false} jwt={props.jwt} yo={props.me} everyName={props.names} />;
  if (root.deletedAt) return <Text className={props.textClass}>Se eliminó este mensaje</Text>;
  // An app's card, so its lane rows switch the lane here (José 23/12: the order's plant and site threads).
  const bot = botMessageParts(root);
  if (bot?.card) return <><BotCardView card={bot.card} chatId={root.chatId} seq={root.seq} jwt={props.jwt} visitId={root.clientRef?.visitId} clientRef={root.clientRef} />{bot.files ? <BotFilesAlbum seq={root.seq} files={bot.files} /> : null}</>;
  return (
    <>
      {root.media ? <MessageMedia item={root} mine={false} flat onOpen={props.onOpenPhoto} /> : null}
      {root.body ? <Text className={props.textClass}><TextoConEnlaces texto={root.body} /></Text> : null}
    </>
  );
}

function FlatThreadRoot(props: { root: ChatMessage; name: string; photo?: string; badge: string | null; count: number; myUserId: string; names: ReadonlyMap<string, string>; jwt: string; onOpenPhoto?: (seq: number) => void }) {
  const { root } = props;
  return (
    <View className="-mx-3 mb-1">
      <View testID="raiz-del-hilo" className="flex-row gap-3 border-b border-outline/15 bg-surface px-3 pb-3 pt-1">
        <Avatar nombre={props.name} foto={props.photo} tamano={40} />
        <View className="min-w-0 flex-1">
          <View className="flex-row flex-wrap items-center gap-x-2">
            <Text className="text-[15px] font-bold text-on-surface">{props.name}</Text>
            {props.badge ? (
              <View className="rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5">
                <Text className="text-[11px] font-bold uppercase tracking-wide text-primary">{props.badge}</Text>
              </View>
            ) : null}
            <Text className="ml-auto text-[12px] text-on-surface-variant">{formatClock(root.at)}</Text>
          </View>
          <ThreadRootBody root={root} jwt={props.jwt} me={props.myUserId} names={props.names} textClass="mt-1 text-[15px] leading-[22px] text-on-surface" onOpenPhoto={props.onOpenPhoto} />
        </View>
      </View>
      <View className="flex-row items-center gap-3 px-3 pt-3">
        <Text className="text-[12px] font-bold uppercase tracking-wider text-on-surface-variant">{props.count === 1 ? '1 respuesta' : `${props.count} respuestas`}</Text>
        <View className="h-px flex-1 bg-outline/15" />
      </View>
    </View>
  );
}

function ThreadHeader(props: { root: ChatMessage; name: string; photo?: string; count: number; jwt: string; me: string; names: ReadonlyMap<string, string>; onOpenPhoto?: (seq: number) => void }) {
  return (
    <View className="mb-1 gap-2">
      <View testID="raiz-del-hilo" className="flex-row gap-3 rounded-xl border border-outline/10 bg-surface p-3">
        <Avatar nombre={props.name} foto={props.photo} tamano={36} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between">
            <Text className="text-[14px] font-semibold text-on-surface">{props.name}</Text>
            <Text className="text-[11px] text-on-surface-variant">{formatClock(props.root.at)}</Text>
          </View>
          <ThreadRootBody root={props.root} jwt={props.jwt} me={props.me} names={props.names} textClass="mt-0.5 text-[15px] text-on-surface" onOpenPhoto={props.onOpenPhoto} />
        </View>
      </View>
      <View className="flex-row items-center gap-3">
        <View className="h-px flex-1 bg-outline/15" />
        <Text className="text-[12px] text-on-surface-variant">{props.count === 1 ? '1 respuesta' : `${props.count} respuestas`}</Text>
        <View className="h-px flex-1 bg-outline/15" />
      </View>
    </View>
  );
}

/**
 * Una respuesta del hilo con la MISMA burbuja del chat (20/10): sus colores
 * (en modo oscuro la propia era clara y la hora no se veía), la hora dentro de
 * la última línea (antes iba en un renglón aparte y dejaba un hueco bajo el
 * check), los links tocables con su tarjeta y las @menciones.
 */
function BurbujaDelHilo(props: { mensaje: Respuesta; mia: boolean; autor: string; conAutor: boolean; yo: string; jwt: string; nombres: ReadonlyMap<string, string>; entrega: DeliveryState; onLongPress?: () => void }) {
  const colores = useColores();
  const { mensaje, mia } = props;
  const pendiente = esPendiente(mensaje);
  const eliminado = !pendiente && Boolean(mensaje.deletedAt);
  const hora = formatClock(pendiente ? mensaje.queuedAt : mensaje.at);
  const colorAutor = !pendiente ? (colores[`autor-${colorDeAutor(String(mensaje.senderId))}` as keyof typeof colores] as string) : undefined;
  const enlace = !pendiente && !eliminado && mensaje.body ? primerEnlace(mensaje.body) : null;
  const meta = { hora, mia, entrega: pendiente ? ('pending' as const) : props.entrega, id: mensaje.clientKey, fallido: pendiente && Boolean(mensaje.fallo), editado: !pendiente && Boolean(mensaje.editedAt) && !eliminado };
  // Same player as the chat: the animated pack as Lottie, and it stops after a while (11/11).
  const stickerMedia = !pendiente && !eliminado && mensaje.kind === 'sticker' ? mensaje.media : null;
  // A sticker with sound (José 26/11): muted until its speaker is tapped, as in the chat.
  const stickerSound = useStickerSound(pendiente ? null : mensaje, stickerMedia);
  const stickerPlayback = useStickerPlayback(stickerMedia, stickerSound.playing);
  // A checklist made in the thread: its live card, as in the chat.
  if (!pendiente && !eliminado && mensaje.ref?.tipo === 'checklist') {
    return (
      <Pressable testID={`respuesta-${mensaje.clientKey}`} onLongPress={props.onLongPress} delayLongPress={350} className={`w-[92%] ${mia ? 'self-end' : 'self-start'}`}>
        {!mia && props.conAutor ? <Text className="pb-0.5 text-[13px] font-semibold" style={{ color: colorAutor }}>{props.autor}</Text> : null}
        <ChecklistEnElChat checklistId={mensaje.ref.id} jwt={props.jwt} yo={props.yo} nameOf={(userId) => props.nombres.get(userId) ?? 'Alguien'} members={checklistMembers(props.nombres, props.yo)} />
        <Text className={`pt-0.5 text-[11px] text-on-surface-variant ${mia ? 'self-end' : ''}`}>{hora}</Text>
      </Pressable>
    );
  }
  // A bot's card, album, or both (José 28/11, 25/12): never the summary its `body` keeps for the list.
  const botContent = threadBotContentOf(mensaje);
  if (botContent && !pendiente) {
    return (
      <Pressable testID={`respuesta-${mensaje.clientKey}`} onLongPress={props.onLongPress} delayLongPress={350} className={`max-w-[92%] overflow-hidden rounded-2xl ${mia ? 'self-end bg-burbuja-propia' : 'self-start bg-burbuja-ajena'}`}>
        {!mia && props.conAutor ? <Text className="px-3 pt-1.5 text-[13px] font-semibold" style={{ color: colorAutor }}>{props.autor}</Text> : null}
        {botContent.card ? <BotCardView still card={botContent.card} chatId={mensaje.chatId} seq={mensaje.seq} jwt={props.jwt} visitId={mensaje.clientRef?.visitId} clientRef={mensaje.clientRef} /> : null}
        {botContent.files ? <BotFilesAlbum seq={mensaje.seq} files={botContent.files} /> : null}
        <Text className={`px-3 pb-1 text-[11px] text-on-surface-variant ${mia ? 'self-end' : 'self-start'}`}>{hora}</Text>
      </Pressable>
    );
  }
  // A sticker reply (20/10): no bubble, like in the chat.
  if (!pendiente && !eliminado && mensaje.kind === 'sticker' && mensaje.media?.url) {
    return (
      <Pressable testID={`respuesta-${mensaje.clientKey}`} onPress={stickerPlayback.stopped ? stickerPlayback.replay : undefined} onLongPress={props.onLongPress} delayLongPress={350} className={mia ? 'items-end self-end' : 'items-start self-start'}>
        {!mia && props.conAutor ? <Text className="pb-0.5 text-[13px] font-semibold" style={{ color: colorAutor }}>{props.autor}</Text> : null}
        <View>
          <StickerArt playback={stickerPlayback} url={mensaje.media.url} side={STICKER_IN_THREAD} recyclingKey={mensaje.clientKey} />
          <StickerSoundOverlay sound={stickerSound} />
        </View>
        <Text className="text-[11px] text-on-surface-variant">{hora}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable testID={`respuesta-${mensaje.clientKey}`} onLongPress={props.onLongPress} delayLongPress={350} className={`max-w-[85%] overflow-hidden rounded-2xl ${mia ? 'self-end bg-burbuja-propia' : 'self-start bg-burbuja-ajena'}`}>
      {!mia && props.conAutor ? <Text className="px-3 pt-1.5 text-[13px] font-semibold" style={{ color: colorAutor }}>{props.autor}</Text> : null}
      {enlace ? <LinkPreviewCard url={enlace} jwt={props.jwt} mine={mia} chatId={esPendiente(props.mensaje) ? undefined : props.mensaje.chatId} /> : null}
      {pendiente && mensaje.mediaUri && !mensaje.sticker ? <MessageMedia item={mensaje} mine /> : null}
      {eliminado ? (
        <Text className={`px-3 py-1.5 text-[15px] italic ${mia ? 'text-on-burbuja-propia-suave' : 'text-on-surface-variant'}`}>Se eliminó este mensaje</Text>
      ) : (
        <TextoConHora texto={mensaje.body ?? ''} menciones={pendiente ? undefined : mensaje.menciones} nombres={props.nombres} yo={props.yo} id={mensaje.clientKey} meta={meta} />
      )}
    </Pressable>
  );
}

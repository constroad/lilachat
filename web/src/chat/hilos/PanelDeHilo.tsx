import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ClipboardCheck, Plus, Send, X } from 'lucide-react';
import { formatClock } from '@lilachat/shared';
import type { MencionElegida, MencionEnMensaje } from '@lilachat/shared';
import { ConversacionContext, useConversacion, type ContextoDeLaConversacion } from '../contextoDeLaConversacion';
import type { StickerChat } from '../stickers/EmojiStickerPanel';
import { Avatar } from '../../ui/Avatar';
import { BurbujaDeMensaje, MessageContent } from '../BurbujaDeMensaje';
import { TarjetaDelMensaje } from '../tarjetas/TarjetaDelMensaje';
import { TextoDelMensaje } from '../TextoDelMensaje';
import { CreateChecklistOverlay } from '../../agenda/CreateChecklistOverlay';
import type { ChatSummary, MensajeEnPantalla } from '../types';
import type { Mencionable } from '../SugerenciasDeMencion';
import { useWritingField } from '../writingBar/useWritingField';
import { ContextStrip, EmojiButton, GlassButton, OverTheBar, SendButton, WritingBar, WritingField, WritingPill } from '../writingBar/WritingBar';
import { hasTouchKeyboard } from '../../ui/touchKeyboard';
import { EmojiPanel, useEmojiPanel } from '../writingBar/EmojiPanel';
import { ComposerCameraButton } from '../camera/ComposerCameraButton';
import type { TypedCaption } from '../EnviarArchivos';
import { useBackCloses } from '../../pwa/useBackCloses';
import { threadViewOf, type ThreadLane } from './threadLane';
import { useWhatsappMarks } from '../../spaces/clients/whatsapp/WhatsappMarkChipWeb';
import { WhatsappIcon } from '../../spaces/clients/whatsapp/WhatsappIcon';

/** Lo escrito y no mandado en cada hilo, mientras la pestaña está abierta. */
const borradores = new Map<string, string>();

/**
 * El hilo a la derecha (E3, 20/10; diseño `e3-web-hilo`), como el panel de
 * «Info.»: tercera columna desde 1024 px y pantalla completa debajo. La raíz
 * arriba, las respuestas con las mismas burbujas del chat (menú, checks,
 * reintentar) y un campo para responder con «También enviar al chat».
 */
export function PanelDeHilo(props: {
  chat: ChatSummary;
  raiz: MensajeEnPantalla;
  respuestas: MensajeEnPantalla[];
  /** One lane of a card's thread (José 23/12): only its replies, under the row's title, and no composer. */
  lane?: ThreadLane;
  /** «Ver todo el hilo» from a lane: the same thread, whole, with its composer. */
  onWholeThread?: () => void;
  yo: string;
  nombres: ReadonlyMap<string, string>;
  photos?: ReadonlyMap<string, string>;
  onEnviar: (texto: string, enElChat: boolean, menciones?: MencionEnMensaje[]) => void;
  /** Who `@` offers in the reply field (José 25/10: tagging did not work in threads). */
  mencionables?: Mencionable[];
  /** Mentioned people who are not in the channel, once the reply left: the screen offers to add them. */
  onOutsideMentions?: (people: MencionElegida[]) => void;
  /** The offer to add them, over the field. */
  avisoDeMencion?: ReactNode;
  onReintentar: (clientKey: string) => void;
  onDescartar: (clientKey: string) => void;
  /** Edit an own reply here (José, 20/10: «in a thread I can't edit my message»). */
  onEdit: (seq: number, text: string) => Promise<{ ok: boolean; motivo?: string }>;
  /** Emojis and stickers in the thread (20/10); without it (a secret chat), emojis only. */
  stickers?: Omit<StickerChat, 'thread' | 'onSent'>;
  onCerrar: () => void;
  /** Photos, videos and files into the thread (José 10/11: pasting a screenshot did nothing). The chat's preview opens. */
  onFiles?: (files: File[], alsoInChat: boolean, typed?: TypedCaption) => void;
}) {
  const clave = `${props.chat.id}:${props.raiz.seq}`;
  const view = threadViewOf(props.respuestas, props.lane);
  useBackCloses(true, props.onCerrar);
  const [enElChat, setEnElChat] = useState(false);
  const [editing, setEditing] = useState<MensajeEnPantalla | null>(null);
  const [notice, setNotice] = useState('');
  /** A checklist inside the thread (backlog 30): its card stays among the replies. */
  const [creatingChecklist, setCreatingChecklist] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const field = useWritingField({
    initial: borradores.get(clave) ?? '',
    people: props.mencionables,
    // While editing, the draft of a new reply is kept as it was (it comes back after saving).
    onText: (text) => {
      if (!editing) borradores.set(clave, text);
    },
  });
  const emojiPanel = useEmojiPanel(field, props.stickers);
  // The bubbles here: «Editar» edits in THIS input, and they do not repeat «Respondió en un hilo».
  const parent = useConversacion();
  const threadContext = useMemo<ContextoDeLaConversacion>(
    () => ({
      ...parent,
      inThread: true,
      // Choosing several is the main conversation's: a reply here is never checkable.
      selection: undefined,
      onAccion: (mensaje: MensajeEnPantalla, accion: Parameters<ContextoDeLaConversacion['onAccion']>[1]) => {
        // «Responder» here answers in THIS thread, never in the main chat (pending 110).
        if (accion === 'responder') return field.focus();
        if (accion !== 'editar') return parent.onAccion(mensaje, accion);
        setEditing(mensaje);
        field.write(mensaje.body ?? '');
        setNotice('');
        field.focus();
      },
    }),
    [parent]
  );
  useEffect(() => {
    field.mentions.limpiar();
    field.write(borradores.get(clave) ?? '');
    setEnElChat(false);
    setEditing(null);
    emojiPanel.close();
    // Opening a thread puts the cursor in its reply field, as in Slack: typing never lands in the main chat (pending 110).
    // On a phone it would raise the keyboard over the thread just opened (José 16/12).
    if (!hasTouchKeyboard()) field.focus();
  }, [clave, props.lane?.lane]);
  // Braces on purpose: recent Chrome returns a Promise from scrollIntoView, and a returned value is taken as the cleanup.
  useEffect(() => {
    fin.current?.scrollIntoView?.({ block: 'end' });
  }, [view.replies.length]);
  const nombreDe = (id: string) => (id === props.yo ? 'Tú' : (props.nombres.get(id) ?? 'Alguien'));
  const canAttach = Boolean(props.onFiles) && !editing;
  const cuantas = view.replies.filter((uno) => !uno.estado).length;

  const stopEditing = () => {
    setEditing(null);
    field.write(borradores.get(clave) ?? '');
  };
  useBackCloses(editing !== null, stopEditing);
  const saveEdit = async (original: MensajeEnPantalla) => {
    const limpio = field.text.trim();
    if (!limpio || limpio === original.body) return stopEditing();
    const result = await props.onEdit(original.seq, limpio);
    if (!result.ok) return setNotice(result.motivo ?? 'No se pudo editar.');
    stopEditing();
  };

  const enviar = () => {
    if (editing) return void saveEdit(editing);
    const limpio = field.text.trim();
    if (!limpio) return;
    const { ranges, outside } = field.takeMentions(limpio);
    props.onEnviar(limpio, enElChat, ranges);
    if (outside.length > 0) props.onOutsideMentions?.(outside);
    field.write('');
    // Como en Slack: «También enviar al chat» vale para una respuesta, no para las que siguen.
    setEnElChat(false);
    borradores.delete(clave);
  };

  return (
    <aside data-testid="panel-hilo" className="fixed inset-0 z-30 flex flex-col bg-background lg:static lg:z-auto lg:w-[400px] lg:shrink-0 lg:border-l lg:border-outline/15">
      <header className="flex items-center gap-3 border-b border-outline/15 bg-surface px-3 py-3">
        <div className="min-w-0 flex-1 pl-1">
          <h2 data-testid="titulo-hilo" className="truncate text-base font-semibold">{view.title}</h2>
          <p className="truncate text-[12px] text-on-surface-variant">{props.chat.name ?? props.chat.phone ?? 'Conversación'}</p>
        </div>
        {props.chat.encrypted || !view.composer ? null : (
          <button type="button" data-testid="btn-checklist-hilo" aria-label="Crear un checklist en el hilo" title="Checklist en el hilo" onClick={() => setCreatingChecklist(true)} className="grid h-11 w-11 place-items-center rounded-full text-on-surface-variant hover:bg-background">
            <ClipboardCheck size={19} />
          </button>
        )}
        <button type="button" data-testid="btn-cerrar-hilo" aria-label="Cerrar el hilo" onClick={props.onCerrar} className="grid h-11 w-11 place-items-center rounded-full text-on-surface-variant hover:bg-background">
          <X size={20} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div data-testid="raiz-del-hilo" className="rounded-xl border border-outline/15 bg-surface p-3">
          <div className="flex items-center gap-2">
            <Avatar name={nombreDe(props.raiz.senderId)} foto={props.photos?.get(props.raiz.senderId)} size={28} />
            <span className="text-sm font-semibold">{nombreDe(props.raiz.senderId)}</span>
            <span className="text-[12px] text-on-surface-variant">{formatClock(props.raiz.at)}</span>
          </div>
          {/* Con sus links y menciones, como en la app (20/10). */}
          <div className="mt-2 text-sm">
            {props.raiz.deletedAt ? 'Se eliminó este mensaje' : props.raiz.ref ? (
              // A reminder, poll, event or checklist opens its thread as its card (Wilson, 30/10: it read as plain text).
              <ConversacionContext.Provider value={threadContext}><TarjetaDelMensaje mensaje={props.raiz} mio={false} conAutor={false} /></ConversacionContext.Provider>
            ) : props.raiz.media || props.raiz.card ? (
              // A photo or a file is what the chat shows, with its caption (José 13/11: the voucher's thread read «Archivo»);
              // an app's card too, so its lane rows switch the lane here (José 23/12).
              <ConversacionContext.Provider value={threadContext}><MessageContent mensaje={props.raiz} mio={false} /></ConversacionContext.Provider>
            ) : props.raiz.body ? <TextoDelMensaje clave={`raiz-${props.raiz.clientKey}`} texto={props.raiz.body} menciones={props.raiz.menciones} nombres={props.nombres} yo={props.yo} mio={false} /> : ''}
          </div>
          <SendRootToGroup raiz={props.raiz} />
        </div>
        <div className="my-3 flex items-center gap-3 text-[12px] text-on-surface-variant">
          <span className="h-px flex-1 bg-outline/15" />
          {cuantas === 1 ? '1 respuesta' : `${cuantas} respuestas`}
          <span className="h-px flex-1 bg-outline/15" />
        </div>
        <ConversacionContext.Provider value={threadContext}>
        {view.empty ? <p data-testid="carril-vacio" className="py-6 text-center text-[13px] text-on-surface-variant">{view.empty}</p> : null}
        {view.replies.map((mensaje, indice) => {
          const previousReply = view.replies[indice - 1];
          const mio = mensaje.senderId === props.yo;
          return (
            <BurbujaDeMensaje
              key={mensaje.clientKey}
              mensaje={mensaje}
              mio={mio}
              agrupado={previousReply?.senderId === mensaje.senderId}
              ultimoDelGrupo
              conAutor={props.chat.kind === 'group' && !mio && previousReply?.senderId !== mensaje.senderId}
              chat={props.chat}
              flat={threadContext.flat}
              onReintentar={props.onReintentar}
              onDescartar={props.onDescartar}
            />
          );
        })}
        </ConversacionContext.Provider>
        <div ref={fin} />
        {creatingChecklist ? <CreateChecklistOverlay jwt={parent.jwt} chatId={props.chat.id} threadOf={props.raiz.seq} onClose={() => setCreatingChecklist(false)} /> : null}
      </div>
      {view.composer ? (
      <footer className="flex flex-col px-2.5 pb-3 pt-1.5">
        <EmojiPanel
          open={emojiPanel.open}
          onClose={emojiPanel.close}
          testId="selector-hilo"
          keepOpen='[data-testid="btn-emojis-hilo"], [data-testid="input-hilo"]'
          onPickEmoji={field.insert}
          onBackspace={field.backspace}
          chat={props.stickers ? { ...props.stickers, thread: { hiloDe: props.raiz.seq, enElChat }, onSent: () => { emojiPanel.close(); setEnElChat(false); } } : undefined}
        />
        <OverTheBar>
          {props.avisoDeMencion}
          {editing ? <ContextStrip kind="edicion" title="Editando tu mensaje" text={editing.body ?? ''} testId="barra-edicion-hilo" cancelTestId="btn-cancelar-edicion-hilo" onCancel={stopEditing} /> : null}
          {notice ? <p role="alert" data-testid="aviso-hilo" className="px-1 text-[12px] text-error">{notice}</p> : null}
        </OverTheBar>
        <input ref={picker} data-testid="archivo-hilo" type="file" multiple className="hidden" onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ''; if (files.length) props.onFiles?.(files, enElChat); }} />
        <WritingBar>
          {canAttach ? (
            <GlassButton data-testid="btn-adjuntar-hilo" aria-label="Adjuntar al hilo" title="Adjuntar" onClick={() => picker.current?.click()}>
              <Plus size={22} />
            </GlassButton>
          ) : null}
          <WritingPill
            lead={<EmojiButton testId="btn-emojis-hilo" open={emojiPanel.open} onToggle={emojiPanel.toggle} />}
            trail={canAttach ? <ComposerCameraButton onShot={(file) => props.onFiles?.([file], enElChat)} /> : null}
          >
            <WritingField
              field={field}
              testId="input-hilo"
              placeholder="Responder…"
              mentions={!editing}
              onEnter={enviar}
              onEscape={editing ? stopEditing : undefined}
              onFiles={canAttach ? (files, typed) => props.onFiles?.(files, enElChat, typed) : undefined}
              onCaptionSent={() => borradores.delete(clave)}
            />
          </WritingPill>
          <SendButton data-testid="btn-enviar-hilo" aria-label={editing ? 'Guardar la edición' : 'Enviar al hilo'} onClick={enviar} disabled={!field.text.trim()}>
            {editing ? <Check size={20} /> : <Send size={20} />}
          </SendButton>
        </WritingBar>
        <label className="mt-2 flex min-h-[32px] cursor-pointer items-center gap-2 text-[13px] text-on-surface-variant">
          <input data-testid="casilla-tambien-al-chat" type="checkbox" checked={enElChat} onChange={(evento) => setEnElChat(evento.target.checked)} className="h-4 w-4 accent-primary" />
          También enviar al chat
        </label>
      </footer>
      ) : (
        // A lane is the app's reel: nothing is written here, the whole thread is one tap away.
        <footer className="flex justify-center border-t border-outline/15 px-3 py-2">
          <button type="button" data-testid="btn-ver-todo-el-hilo" onClick={props.onWholeThread} className="min-h-[44px] rounded-full px-4 text-[13px] font-semibold text-primary hover:bg-surface">
            Ver todo el hilo
          </button>
        </footer>
      )}
    </aside>
  );
}

/**
 * «Enviar al grupo de WhatsApp» under the root's photo, video or document (José 25/12), as the chat's message menu:
 * only an admin's client channel with a group provides it, and only while some of it is not there yet.
 */
function SendRootToGroup({ raiz }: { raiz: MensajeEnPantalla }) {
  const send = useWhatsappMarks()?.offerFor([raiz]);
  if (!send) return null;
  return (
    <button type="button" data-testid="btn-enviar-al-grupo-raiz" onClick={send} className="mt-2 flex min-h-[40px] items-center gap-2 rounded-xl bg-en-linea/10 px-3 text-[13px] font-bold text-en-linea transition-colors hover:bg-en-linea/20">
      <WhatsappIcon size={16} /> Enviar al grupo de WhatsApp
    </button>
  );
}

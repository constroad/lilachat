import { StagedFilesWeb, type StagedFilesProps } from './StagedFilesWeb';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import type { MencionElegida, MencionEnMensaje } from '@lilachat/shared';
import { formKeyOf, ownLilaLine, talkButtonShows, withDictated, type RecordingKind } from '@lilachat/shared';
import type { SharedLocation, WinkId } from '@lilachat/shared';

import type { Mencionable } from './SugerenciasDeMencion';
import { useWritingField } from './writingBar/useWritingField';
import { ContextStrip, EmojiButton, GlassButton, OverTheBar, SendButton, WritingBar, WritingField, WritingPill } from './writingBar/WritingBar';
import { EmojiPanel, useEmojiPanel } from './writingBar/EmojiPanel';
import { launchText } from './motion/sendFlight';
import { readDraft, saveDraft } from './chatDrafts';
import { VistaPreviaAlEscribir } from './VistaPreviaAlEscribir';
import { Mic, Plus, Send, X } from 'lucide-react';
import { BarraDeGrabacion, DictationBar } from './BarraDeGrabacion';
import { dictations, useDictation, useRecordingKinds, useTalks, writeNote } from './voice/dictate';
import { turnVoiceLight } from './voice/liveVoice';
import { TalkBar } from './voice/TalkBar';
import { TalkWithObrixButton } from './TalkWithObrixButton';
import { useGrabadoraDeVoz, type NotaDeVozGrabada } from './useGrabadoraDeVoz';
import type { StickerChat } from './stickers/EmojiStickerPanel';
import { AttachMenu } from './AttachMenu';
import { ShareLocationDialog } from './ShareLocationDialog';
import { ComposerCameraButton } from './camera/ComposerCameraButton';
import { subscribeComposerInserts } from './composerInsert';
import type { ChatCommands } from './commands/useChatCommands';
import { CommandPanel } from './commands/CommandPanel';
import { CommandPromptCard } from './commands/CommandPromptCard';
import { EphemeralAnswers } from './commands/EphemeralAnswers';
import { AppForm } from './commands/AppForm';
import { ChatQuickActions } from './commands/ChatQuickActions';
import { loadPerfil } from '../api';
import type { TypedCaption } from './EnviarArchivos';
import { useBackCloses } from '../pwa/useBackCloses';
import { useHeldForm } from '../ui/useAskToClose';

/**
 * The chat's writing bar, floating on its wallpaper. The bar, the field and the
 * buttons are `writingBar/`, the same for a thread and for the files (José 16/12).
 *
 * Enter envía y Shift+Enter hace salto de línea, que es lo que espera cualquiera
 * que venga de WhatsApp Web o Telegram Web.
 */
/** Responder o editar (W2): la franja de arriba del campo, como WhatsApp Web. */
export type ContextoDelComposer = { tipo: 'respuesta' | 'edicion'; titulo: string; texto: string; clave: string };

/**
 * One field per chat (José, 25/10): a new chat remounts it, so the text, the open
 * panels and the chosen mentions never travel; each chat's draft comes back instead.
 */
export function Composer(props: ComponentProps<typeof ComposerField>) {
  return <ComposerField key={props.chatId} {...props} />;
}

function ComposerField({
  chatId,
  onSend,
  onShareLocation,
  onCreateEvent,
  onCreatePoll,
  onNudge,
  onWink,
  recipient,
  where,
  onCreateReminder,
  onCreateChecklist,
  onElegirArchivos,
  staged,
  contexto,
  onCancelarContexto,
  mencionables,
  onOutsideMentions,
  avisoDeMencion,
  jwtParaEnlaces,
  onNotaDeVoz,
  onEscribiendo,
  stickers,
  commands,
  ownLila,
  talkOn,
}: {
  /** One's own chat with Lila (José 17/12): her app; a plain line goes to her as `/lila`, and the mic talks with her. */
  ownLila?: string;
  /** The space turned the assistant on (José 18/12: it costs): only then «Hablar con…» in the ⚡. */
  talkOn?: boolean;
  /** Whose draft the field holds and saves. */
  chatId: string;
  /** The «/» of a space's chat (§c-bis): the apps' commands and what they answered only to me. */
  commands?: ChatCommands;
  /** For the Stickers tab (20/10); without it (secret chat), emojis only. */
  stickers?: StickerChat;
  contexto?: ContextoDelComposer | null;
  onCancelarContexto?: () => void;
  /** En grupos (W2): a quién se puede @mencionar. */
  mencionables?: Mencionable[];
  /** Mentioned people who are not in the chat, once the message left: the screen offers to add them. */
  onOutsideMentions?: (people: MencionElegida[]) => void;
  /** The offer to add them, over the field. */
  avisoDeMencion?: ReactNode;
  /** Para la tarjeta del enlace al escribir; sin él (chat secreto), no se pide. */
  jwtParaEnlaces?: string;
  /** Con esto, el campo vacío ofrece el micrófono (W2). */
  onNotaDeVoz?: (nota: NotaDeVozGrabada) => void;
  /** Cada tecla: los demás ven «escribiendo». */
  onEscribiendo?: () => void;
  onSend: (text: string, menciones?: MencionEnMensaje[]) => void;
  /** «Enviar ubicación» into the queue (José 18/12): without signal it waits with its clock. */
  onShareLocation?: (location: SharedLocation) => Promise<void>;
  onCreateEvent: () => void;
  onCreatePoll: () => void;
  /** The MSN nudge and winks (backlog 3): in a 1:1, or in a group whose admin allows them. */
  onNudge?: () => void;
  onWink?: (wink: WinkId) => void;
  /** Who the winks go to: «Una animación a pantalla completa para Ana». */
  recipient?: string;
  /** «#flujo-caja»: the channel, for the header of the app's forms; none in a person's chat. */
  where?: string;
  /** W3c: solo cuando se puede (en un grupo, sus admins; nunca en un secreto). */
  onCreateReminder?: () => void;
  onCreateChecklist?: () => void;
  /** Las fotos o archivos elegidos (o pegados). Quien recibe esto muestra la vista previa y sube. */
  onElegirArchivos: (files: File[], typed?: TypedCaption) => void;
  /** José 13/11: files waiting inside the field; send takes the text as caption. */
  staged?: StagedFilesProps & { onSend: (caption: string) => void };
}) {
  const [locating, setLocating] = useState(false);
  const [draft] = useState(() => readDraft(chatId));
  const field = useWritingField({ initial: draft, people: mencionables });
  const { text } = field;
  // Saved as it is typed, since a reload runs no cleanup. The text of a message being edited is not a draft.
  useEffect(() => {
    if (contexto?.tipo !== 'edicion') saveDraft(chatId, text);
  }, [chatId, text, contexto?.tipo]);
  const [menuAbierto, setMenuAbierto] = useState(false);
  /**
   * El `<input type="file">` va oculto y lo dispara el menú.
   *
   * Es la única forma de que el botón se vea como el resto: un input de archivo
   * sin estilar es un control del navegador que no se puede alinear con nada.
   */
  const archivoRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Opening a chat on a computer leaves the cursor in the field (José 30/10); on a phone it would raise the keyboard.
  useEffect(() => {
    if (window.matchMedia?.('(pointer: fine)').matches) field.focus({ preventScroll: true });
  }, []);
  const voz = useGrabadoraDeVoz();
  const recording = voz.estado.fase === 'grabando';
  /** Talking with Lila: the app that answers; and the line it leaves once over. */
  const [talkingWith, setTalkingWith] = useState<string | null>(null);
  const [talkLine, setTalkLine] = useState('');
  const [kind, setKind] = useState<RecordingKind>('audio');
  const kinds = useRecordingKinds(jwtParaEnlaces);
  const talks = useTalks(jwtParaEnlaces);
  const chosen = kinds.includes(kind) ? kind : 'audio';
  const dictation = useDictation(chatId, (said) => {
    const written = withDictated(text, said);
    field.edit(written, written.length);
  });
  useHeldForm(recording || dictation !== null);
  useEffect(() => {
    if (!recording) return undefined;
    turnVoiceLight(true);
    return () => turnVoiceLight(false);
  }, [recording]);
  const emojiPanel = useEmojiPanel(field, stickers);
  // The birthday card's «Saludar» (pending 17) writes here.
  const insertRef = useRef(field.insert);
  insertRef.current = field.insert;
  useEffect(() => subscribeComposerInserts((inserted) => insertRef.current(inserted)), []);
  const terminarNota = async (cancelar: boolean) => {
    const nota = await voz.terminar(cancelar);
    if (!nota) return;
    if (chosen === 'text' && jwtParaEnlaces) void dictations.write(chatId, { ...nota, bytes: nota.file.size }, (note) => writeNote(jwtParaEnlaces, chatId, note));
    else onNotaDeVoz?.(nota);
  };
  // A photo waiting in the field sends, like a text (José 13/11): the mic only with nothing to send.
  const showsMic = Boolean(onNotaDeVoz) && !text.trim() && !staged?.files.length && contexto?.tipo !== 'edicion';

  // Responder o editar enfoca el campo; editar además trae el texto a editar.
  useEffect(() => {
    if (!contexto) return;
    if (contexto.tipo === 'edicion') field.write(contexto.texto);
    field.focus();
  }, [contexto?.clave, contexto?.tipo]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelarContexto = () => {
    // Salir de editar vacía el campo: lo que había era el texto viejo.
    if (contexto?.tipo === 'edicion') field.write('');
    onCancelarContexto?.();
  };

  useBackCloses(menuAbierto, () => setMenuAbierto(false));
  useEffect(() => {
    if (!menuAbierto) return;
    const alTocarAfuera = (evento: MouseEvent) => {
      if (!menuRef.current?.contains(evento.target as Node)) setMenuAbierto(false);
    };
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') setMenuAbierto(false);
    };
    window.addEventListener('mousedown', alTocarAfuera);
    window.addEventListener('keydown', alTeclear);
    return () => {
      window.removeEventListener('mousedown', alTocarAfuera);
      window.removeEventListener('keydown', alTeclear);
    };
  }, [menuAbierto]);

  const writeCommand = (written: string) => {
    field.edit(written, written.length);
    commands?.onType(written);
    field.focus();
  };
  const pickCommand = (command: string) => writeCommand(`/${command} `);

  const submit = () => {
    const value = text.trim();
    if (staged?.files.length) {
      field.write('');
      staged.onSend(value);
      return;
    }
    if (!value) return;
    // The text becomes its bubble right where it is and climbs to its place (CHAT-MOTION e).
    const toLila = ownLila ? ownLilaLine(value) : null;
    if (!contexto && !toLila && !(commands && value.startsWith('/'))) launchText(field.input.current, { text: value, quoting: false, withPhotos: false });
    field.write('');
    const { ranges, outside } = field.takeMentions(value);
    const sendAsText = () => {
      onSend(value, ranges);
      if (outside.length > 0) onOutsideMentions?.(outside);
    };
    if (!commands) return sendAsText();
    // One's own chat with Lila: only the /lila goes; the server keeps my line there, so she is asked once.
    if (toLila) {
      return void commands.runIfCommand(toLila).then((outcome) => {
        if (outcome !== true) field.write(value);
      });
    }
    void commands.runIfCommand(value).then((outcome) => {
      if (outcome === 'not-command') sendAsText();
      else if (!outcome) field.write(value);
    });
  };

  return (
    <div className="flex flex-col px-2.5 pb-3 pt-1.5">
      <EmojiPanel
        open={emojiPanel.open}
        onClose={emojiPanel.close}
        testId="panel-emojis"
        keepOpen='[data-testid="btn-emojis"], [data-testid="input-mensaje"]'
        onPickEmoji={field.insert}
        onBackspace={field.backspace}
        // Sending a sticker closes the panel, like WhatsApp (José, 21/10).
        chat={stickers ? { ...stickers, onSent: () => { stickers.onSent?.(); emojiPanel.close(); } } : undefined}
        winks={onWink ? { recipient: recipient ?? 'el chat', onNudge, onSend: (wink) => { onWink(wink); emojiPanel.close(); } } : undefined}
      />
      {/* Cards of their own (prototype `comandos`), so they stay out of the bar's shared card. */}
      {commands ? <EphemeralAnswers answers={commands.answers} onDismiss={commands.dismiss} onShare={commands.share} onOpenForm={commands.appAnswers.showForm} onRunAnswerLine={(commandId, line) => void commands.runAnswerLine(commandId, line)} chatId={commands.chatId} jwt={commands.jwt} /> : null}
      {commands ? <CommandPanel groups={commands.suggestions} active={commands.activeCommand} onPick={pickCommand} /> : null}
      {commands ? <CommandPromptCard prompt={commands.prompt} onWrite={writeCommand} /> : null}
      <OverTheBar>
      {avisoDeMencion}
      {contexto ? <ContextStrip kind={contexto.tipo} title={contexto.titulo} text={contexto.texto} testId={`franja-${contexto.tipo}`} cancelTestId="btn-cancelar-franja" onCancel={cancelarContexto} /> : null}
      {talkLine && !text ? <p data-testid="fin-de-conversacion" className="px-2 py-1 text-center text-[13px] text-on-surface-variant">{talkLine}</p> : null}
      {jwtParaEnlaces && contexto?.tipo !== 'edicion' ? <VistaPreviaAlEscribir texto={text} jwt={jwtParaEnlaces} /> : null}
      {voz.estado.fase === 'error' ? (
        <p role="alert" className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-error/5 px-3 py-2 text-[13px] text-error">
          {voz.estado.motivo}
          <button type="button" aria-label="Cerrar el aviso" onClick={voz.limpiarError} className="grid h-8 w-8 place-items-center rounded-full">
            <X size={14} />
          </button>
        </p>
      ) : null}
      </OverTheBar>
      {talkButtonShows({ ownChat: Boolean(ownLila), talks, hasCommands: Boolean(commands), empty: !text && !staged?.files.length && contexto?.tipo !== 'edicion', busy: talkingWith !== null || recording || dictation !== null }) ? <TalkWithObrixButton onPress={() => setTalkingWith(ownLila ?? null)} /> : null}
      {commands?.appAnswers.openForm ? (
        <AppForm
          key={formKeyOf(commands.appAnswers.openForm)}
          answer={commands.appAnswers.openForm}
          personName={loadPerfil()?.name}
          where={where}
          onReadPhoto={(fileId) => commands.appAnswers.readPhoto(commands.appAnswers.openForm!.commandId, fileId)} {...(commands.appAnswers.openForm.row ? { onRepeat: () => commands.appAnswers.runAction(commands.appAnswers.openForm!.row!) } : {})} onSubmit={(values) => commands.appAnswers.submitForm(commands.appAnswers.openForm!, values)}
          onUpload={(file, stamp) => commands.appAnswers.uploadPhoto(commands.appAnswers.openForm!.commandId, file, stamp)}
          onPlace={(point) => commands.appAnswers.placeOf(commands.appAnswers.openForm!.commandId, point)}
          onRefresh={(draft) => commands.appAnswers.refreshForm(commands.appAnswers.openForm!, draft)}
          onPreview={(draft) => commands.appAnswers.previewForm(commands.appAnswers.openForm!, draft)}
          onClose={() => commands.appAnswers.dismiss(commands.appAnswers.openForm!.commandId)}
        />
      ) : null}
      <input
        ref={archivoRef}
        type="file"
        multiple
        data-testid="input-archivo"
        className="hidden"
        onChange={(evento) => {
          const elegidos = [...(evento.target.files ?? [])];
          // Se limpia el valor: sin esto, elegir el MISMO archivo dos veces
          // seguidas no dispara `change` y parece que el botón dejó de andar.
          evento.target.value = '';
          if (elegidos.length) onElegirArchivos(elegidos);
        }}
      />
      {talkingWith && commands ? (
        <TalkBar commands={commands} appId={talkingWith} onEnd={(line) => { setTalkingWith(null); setTalkLine(line); }} />
      ) : voz.estado.fase === 'grabando' ? (
        <BarraDeGrabacion ms={voz.estado.ms} kinds={kinds} kind={chosen} onKind={setKind} onCancelar={() => void terminarNota(true)} onEnviar={() => void terminarNota(false)} />
      ) : dictation ? (
        <DictationBar
          failed={dictation.phase === 'failed' ? dictation.message : undefined}
          onDiscard={() => dictations.discard(chatId)}
          onSendAudio={() => {
            const note = dictations.takeNote(chatId);
            if (note) onNotaDeVoz?.(note);
          }}
        />
      ) : (
      <WritingBar>
        {/* El «+» de WhatsApp: desde adentro del chat se arma un evento o una
            encuesta para ESA conversación, sin volver a elegir a nadie. */}
        <div className="relative shrink-0" ref={menuRef}>
          <GlassButton data-testid="btn-mas" aria-label="Crear" aria-expanded={menuAbierto} onClick={() => setMenuAbierto((abierto) => !abierto)}>
            <Plus size={22} />
          </GlassButton>

          {menuAbierto ? (
            <AttachMenu
              onClose={() => setMenuAbierto(false)}
              onPickFile={() => archivoRef.current?.click()}
              onShareLocation={jwtParaEnlaces ? () => setLocating(true) : undefined}
              onCreateEvent={onCreateEvent}
              onCreatePoll={onCreatePoll}
              onCreateReminder={onCreateReminder}
              onCreateChecklist={onCreateChecklist}
            />
          ) : null}
          {locating && onShareLocation ? <ShareLocationDialog onSend={onShareLocation} onClose={() => setLocating(false)} /> : null}
        </div>

        {/* The pill (One UI): the photos waiting AND the text, as in the APK (José 13/11), with the emoji inside on the left and the camera on the right. */}
        <WritingPill
          strip={staged?.files.length ? <StagedFilesWeb files={staged.files} onRemove={staged.onRemove} onPreview={staged.onPreview} onEdit={staged.onEdit} /> : null}
          lead={<EmojiButton testId="btn-emojis" open={emojiPanel.open} onToggle={emojiPanel.toggle} />}
          trail={
            <>
              {/* The ⚡ of a channel or the chat with an app: its actions and its commands, one button (José 06/11). It steps aside while something is written, as in the app (16/12). */}
              {commands && !text ? <ChatQuickActions commands={commands} onWriteCommand={writeCommand} onTalk={talks && talkOn ? setTalkingWith : undefined} talkIsButton={Boolean(ownLila)} /> : null}
              <ComposerCameraButton onShot={(file) => onElegirArchivos([file])} />
            </>
          }
        >
          <WritingField
            field={field}
            testId="input-mensaje"
            placeholder={commands?.enabled ? 'Escribe un mensaje o / para comandos' : 'Escribe un mensaje...'}
            onEnter={submit}
            onEscape={contexto ? cancelarContexto : undefined}
            onFiles={onElegirArchivos}
            onKeyFirst={(event) => commands?.onKey(event, pickCommand) ?? false}
            onTyped={(typed) => {
              if (typed) onEscribiendo?.();
              commands?.onType(typed);
            }}
          />
        </WritingPill>

        {showsMic ? (
          <SendButton data-testid="btn-microfono" aria-label={ownLila && talks ? 'Hablar con Obrix' : 'Grabar una nota de voz'} onClick={() => (ownLila && talks && commands ? setTalkingWith(ownLila) : void voz.empezar())}>
            <Mic size={22} />
          </SendButton>
        ) : (
          <SendButton data-testid="btn-enviar" aria-label={contexto?.tipo === 'edicion' ? 'Guardar' : 'Enviar'} onClick={submit} disabled={!text.trim() && !staged?.files.length}>
            <Send size={20} />
          </SendButton>
        )}
      </WritingBar>
      )}
    </div>
  );
}

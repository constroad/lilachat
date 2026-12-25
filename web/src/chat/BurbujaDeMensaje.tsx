import { PdfCardWeb } from './PdfCardWeb';
import { BotFilesAlbum } from './BotFilesAlbum';
import { LineaDeLlamada } from './LineaDeLlamada';
import { memo, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, BellRing, CalendarDays, Check, CheckCheck, ChevronRight, Clock, CornerDownRight, Download, FileText, Forward, Lock } from 'lucide-react';
import { Overlay } from '../ui/Overlay';
import { RecordatorioEnElChat } from './tarjetas/RecordatorioEnElChat';
import { type LinkCard, wordsBesideLink, avatarToneOf, colorDeAutor, esAvisoDestacado, type DeliveryState, formatClock, primerEnlace, resolveDeliveryState, textoDeAviso } from '@lilachat/shared';
import { botFileCaption, botMessageParts, contactBadge, downloadUrlOf, isAnimatedImage, isHiddenNotice, isPdfMedia, readableFileName, sharedByLine, threadQuoteLine } from '@lilachat/shared';
import { GifInBubble } from './gifs/GifInBubble';
import { TarjetaDeEnlace } from './TarjetaDeEnlace';
import { NotaDeVoz } from './NotaDeVoz';
import { useVistaPrevia } from './useVistaPrevia';
import { ChipDeHilo } from './hilos/ChipDeHilo';
import { MenuDelMensaje } from './MenuDelMensaje';
import { useLongPressMessage } from './messagePress';
import { BotCardView } from './BotCardView';
import { BotonDeReaccionar } from './reacciones/BotonDeReaccionar';
import { BotonDeHilo } from './BotonDeHilo';
import { PastillaDeReacciones } from './reacciones/PastillaDeReacciones';
import { TextoDelMensaje } from './TextoDelMensaje';
import { ContactCardWeb } from './ContactCardWeb';
import { LocationCardWeb } from './LocationCardWeb';
import { TarjetaDelMensaje } from './tarjetas/TarjetaDelMensaje';
import { DebtMovementRow } from './debts/DebtMovementRow';
import { NudgeLine, WinkLine } from './nudge';
import { StickerMessage } from './stickers/StickerMessage';
import { ConversacionContext, useConversacion } from './contextoDeLaConversacion';
import { DriveChipWeb } from './driveSave/DriveChipWeb';
import { ReportChipWeb } from './reportPhotoSave/ReportChipWeb';
import { WhatsappMarkChip } from '../spaces/clients/whatsapp/WhatsappMarkChipWeb';
import type { ChatSummary, MensajeEnPantalla } from './types';
import { Avatar } from '../ui/Avatar';
import { AlbumGridWeb } from './AlbumGridWeb';
import { CancelUpload, FileGoingUp } from './CancelUpload';
import { MediaTimeOverlay, PictureInBubble } from './PictureInBubble';
import { storedLinkOf, StoredLinkInBubble } from './links/StoredLinkInBubble';

/** Las clases de color de autor, escritas enteras para que Tailwind las genere. */
const COLOR_DE_AUTOR = ['', 'text-autor-1', 'text-autor-2', 'text-autor-3', 'text-autor-4', 'text-autor-5', 'text-autor-6'];

type Props = {
  mensaje: MensajeEnPantalla;
  mio: boolean;
  /** Primero de su grupo (mismo autor, pocos minutos): más aire arriba. */
  agrupado: boolean;
  /** Último de su grupo: lleva la hora y los checks. */
  ultimoDelGrupo: boolean;
  /** En un grupo, el primero del bloque de otra persona lleva su nombre. */
  conAutor: boolean;
  chat: Pick<ChatSummary, 'othersReadSeq' | 'othersDeliveredSeq' | 'kind' | 'linksSorted' | 'channel' | 'encrypted'>;
  onReintentar: (clientKey: string) => void;
  onDescartar: (clientKey: string) => void;
  /** The Slack format (design `s-01`): a flat row instead of the bubble. */
  flat?: boolean;
  /** The first photo of an album (pending 12): it draws the card with all of them. */
  album?: readonly MensajeEnPantalla[];
};

const STACKED_ACTIONS = 'flex shrink-0 flex-col items-center gap-1 self-center';

/**
 * Una burbuja (W1). `memo`: la lista virtualizada vuelve a pintar las filas
 * visibles en cada scroll, y una burbuja que no cambió no tiene por qué.
 */
export const BurbujaDeMensaje = memo(function BurbujaDeMensaje(props: Props) {
  const { mensaje, mio, agrupado, ultimoDelGrupo } = props;
  // The reminder that rang or an event coming up: answered like a message (José, 21/10).
  // A notice deleted for everyone is not drawn (22/10).
  if (isHiddenNotice(mensaje)) return null;
  if (mensaje.kind === 'system' && esAvisoDestacado(mensaje.system?.evento)) return <HighlightedNotice message={mensaje} />;
  if (mensaje.kind === 'system' && mensaje.system?.evento === 'llamada') return <LineaDeLlamada mensaje={mensaje} />;
  if (mensaje.kind === 'system') return <LineaDeSistema mensaje={mensaje} />;
  // Deleted for everyone, a nudge or a wink is a deleted message, not its line (22/10).
  // Their menu deletes them like in the app (José, 02/11).
  if (mensaje.kind === 'zumbido' && !mensaje.deletedAt) return <NudgeFromContext seq={mensaje.seq} mine={mio} senderId={mensaje.senderId} at={mensaje.at} menu={<MenuDelMensaje mensaje={mensaje} mio={mio} />} />;
  if (mensaje.kind === 'guino' && !mensaje.deletedAt) return <WinkFromContext seq={mensaje.seq} wink={mensaje.wink} mine={mio} senderId={mensaje.senderId} at={mensaje.at} menu={<MenuDelMensaje mensaje={mensaje} mio={mio} />} />;
  if (mensaje.ref?.tipo === 'deuda' && !mensaje.deletedAt) return <DebtMovementRow message={mensaje} grouped={agrupado} />;
  if (props.flat) return <FlatMessage {...props} />;
  const link = storedLinkOf(mensaje, props.chat);
  const wideLink = link !== null;
  // A photo, video or album fills its bubble and, without a caption, carries the time over it (José 26/11).
  const edge = fillsBubble(mensaje, props.album);
  /** Nothing but the picture: no bubble behind it, as the APK (José 17/12: mine is white in dark, and it drew a white border). */
  const pictureAlone = edge && !mensaje.body && !props.conAutor && !(mensaje.hiloDe !== undefined && mensaje.enElChat) && !mensaje.replyToSeq && !mensaje.forwarded && !mensaje.sharedBy && mensaje.estado !== 'fallido';
  const timeOver = edge && !mensaje.body && mensaje.estado !== 'fallido';
  const author = props.conAutor ? <AuthorName senderId={mensaje.senderId} clientKey={mensaje.clientKey} prospectName={mensaje.prospect?.name} /> : null;
  const threadQuote = mensaje.hiloDe !== undefined && mensaje.enElChat && !mensaje.deletedAt ? <ThreadQuote root={mensaje.hiloDe} mine={mio && !link} /> : null;
  const replyQuote = mensaje.replyToSeq && !mensaje.deletedAt ? <CitaDelMensaje seq={mensaje.replyToSeq} mio={mio && !link} /> : null;
  const footer = mensaje.estado === 'fallido' || timeOver || (mensaje.kind === 'location' && !mensaje.deletedAt) ? null : <MessageFooter mensaje={mensaje} mio={mio} chat={props.chat} inBubble />;
  // One UI (José 15/12, prototype `.gi`): in a group the other's first message carries their 28 photo, the rest its room.
  const withAvatar = props.chat.kind === 'group' && !mio;
  // The tail (radius 6) on the last bubble of a run, on the sender's side; a picture filling its bubble has none.
  const tail = !ultimoDelGrupo || edge ? '' : mio ? 'rounded-br-[6px]' : 'rounded-bl-[6px]';
  // A bot's card goes bare beside the avatar (prototype `.gi` + `botCard()`, José 15/12); deleted or quoting, it keeps a bubble.
  // On a phone a card takes the row up to one button: beside three hidden ones it was 219 px of 384 (José 16/12).
  const place = mensaje.kind === 'location' && mensaje.location && !mensaje.deletedAt;
  const phoneWide = Boolean((mensaje.card || mensaje.ref || place) && !mensaje.deletedAt);
  // A shared location too, with the time in its own row (José 17/12); «Reenviado» over it needs the bubble.
  const bareCard = Boolean(mensaje.card || (place && !mensaje.forwarded && !mensaje.sharedBy)) && !mensaje.deletedAt && !threadQuote && !replyQuote;
  const placeTime = place ? <MessageFooter mensaje={mensaje} mio={mio} chat={props.chat} onCard /> : undefined;
  return (
    // The prototype's `.gi` puts the avatar at the foot of a bare card.
    <HeldRow clientKey={mensaje.clientKey} enabled={!mensaje.estado} className={`group flex ${bareCard ? 'items-end' : 'items-start'} gap-1 ${agrupado ? 'mt-0.5' : 'mt-2'} ${mio ? 'flex-row-reverse' : ''}`}>
      {withAvatar ? agrupado ? <span aria-hidden className="w-7 shrink-0" /> : <BubbleAvatar message={mensaje} /> : null}
      {/* A saved link of a notes chat takes the whole row, as in design nl-02 (review 18/11: its pill was cut at 68 %). One UI: 80 %. */}
      <div className={`flex ${wideLink ? 'flex-1' : phoneWide ? 'max-sm:flex-1 sm:max-w-[80%]' : 'max-w-[80%]'} min-w-0 flex-col ${mio ? 'items-end' : 'items-start'}`}>
        {/* Una encuesta, un evento o un recordatorio: su tarjeta en vez de la burbuja (W3c). */}
        {mensaje.ref && !mensaje.deletedAt ? (
          <TarjetaDelMensaje mensaje={mensaje} mio={mio} conAutor={props.conAutor} />
        ) : link ? (
          <LinkMessage mensaje={mensaje} link={link} mio={mio} tail={tail} heading={<>{author}{threadQuote}{replyQuote}<SharedLines mensaje={mensaje} edge={false} /></>} footer={footer} />
        ) : bareCard ? (
          // A bot's card goes bare beside the avatar, as the prototype's `.gi` + `botCard()` (José 15/12): no bubble, no name, no clock.
          <div data-testid={`tarjeta-suelta-${mensaje.clientKey}`} className={place ? 'max-w-full' : 'w-screen max-w-full'}>
            <MessageContent mensaje={mensaje} mio={mio} album={props.album} edge={false} overlay={placeTime} />
          </div>
        ) : mensaje.kind === 'sticker' && mensaje.media?.url && !mensaje.deletedAt ? (
          <StickerMessage
            message={mensaje}
            url={mensaje.media.url}
            author={props.conAutor ? <AuthorName senderId={mensaje.senderId} clientKey={mensaje.clientKey} prospectName={mensaje.prospect?.name} /> : null}
            quote={mensaje.hiloDe !== undefined && mensaje.enElChat ? <ThreadQuote root={mensaje.hiloDe} mine={false} /> : mensaje.replyToSeq ? <CitaDelMensaje seq={mensaje.replyToSeq} mio={false} /> : null}
          />
        ) : (
        <div
          data-bubble
          // One UI (prototype `.b`): radius 20 with its tail, padding 8/12/6; `flow-root` holds the time floating at the end of the text.
          className={`flow-root max-w-full ${tail} ${edge ? 'overflow-hidden rounded-[18px] [&_.picture-frame]:rounded-none' + (timeOver ? '' : ' pb-2') : 'rounded-[20px] px-3 pb-1.5 pt-2'} text-[length:var(--chat-font,14px)] leading-[var(--chat-line,20px)] shadow-sm ${
            pictureAlone ? '' : mio ? 'bg-burbuja-propia text-on-burbuja-propia' : 'bg-burbuja-ajena text-on-burbuja-ajena'
          } ${mensaje.estado === 'fallido' ? 'opacity-70' : ''}`}
        >
          {/* Borrado: solo la lápida, sin la cita (como WhatsApp). Over a picture they keep the text's inset. */}
          {author || threadQuote || replyQuote ? <div className={edge ? 'px-3 pb-1.5 pt-2' : undefined}>{author}{threadQuote}{replyQuote}</div> : null}
          <MessageContent mensaje={mensaje} mio={mio} album={props.album} edge={edge} overlay={timeOver ? <MessageFooter mensaje={mensaje} mio={mio} chat={props.chat} overMedia /> : placeTime} />
          {/* The time and ticks inside the bubble, like WhatsApp (José 25/11: outside it doubled every gap); it floats onto the text's last line when it fits. */}
          {footer && edge ? <div className="px-3">{footer}</div> : footer}
        </div>
        )}
        {mensaje.reacciones?.length ? <PastillaDeReacciones mensaje={mensaje} mio={mio} /> : null}
        {mensaje.hilo && mensaje.hilo.respuestas > 0 && !mensaje.deletedAt ? <ChipDeLaRaiz seq={mensaje.seq} hilo={mensaje.hilo} /> : null}
        {mensaje.estado === 'fallido' ? (
          <FalloDelEnvio mensaje={mensaje} onReintentar={props.onReintentar} onDescartar={props.onDescartar} />
        ) : ultimoDelGrupo && !mensaje.ref && mensaje.kind === 'sticker' && mensaje.media?.url && !mensaje.deletedAt ? (
          // A sticker has no bubble: its time stays under it.
          <MessageFooter mensaje={mensaje} mio={mio} chat={props.chat} />
        ) : null}
      </div>
      {/* Beside a wide link bubble the hover actions stack, so on a phone they take one button's width, not three. */}
      <div className={wideLink ? STACKED_ACTIONS : phoneWide ? `${STACKED_ACTIONS} sm:contents` : 'contents'}>
        <BotonDeReaccionar mensaje={mensaje} mio={mio} />
        <BotonDeHilo mensaje={mensaje} />
        <MenuDelMensaje mensaje={mensaje} mio={mio} />
      </div>
    </HeldRow>
  );
});

/** A message's row: held with a finger, its menu opens (`messagePress`); on a touch screen its text is not selected. */
function HeldRow({ clientKey, enabled, className, children }: { clientKey: string; enabled: boolean; className: string; children: ReactNode }) {
  const press = useLongPressMessage(clientKey, enabled);
  return (
    <div data-testid={`mensaje-${clientKey}`} className={`${className} [-webkit-touch-callout:none] [@media(pointer:coarse)]:select-none`} {...press}>
      {children}
    </div>
  );
}

/**
 * A saved link in a chat with categories (José 16/12, prototype out_o9/v8): its card, with no bubble behind. The
 * words that came with it keep their own bubble, under the card, and the time with them.
 */
function LinkMessage({ mensaje, link, mio, tail, heading, footer, flat = false }: { mensaje: MensajeEnPantalla; link: LinkCard; mio: boolean; tail: string; heading?: ReactNode; footer: ReactNode; /** A flat row: the time is already beside the name. */ flat?: boolean }) {
  const { jwt, chat, nombres, yo } = useConversacion();
  const words = wordsBesideLink(mensaje.body, mensaje.menciones);
  const linkOnly = !words.text;
  return (
    <div className={`flex max-w-full flex-col gap-1 ${mio ? 'items-end' : 'items-start'}`}>
      <StoredLinkInBubble jwt={jwt} chatId={chat.id} seq={mensaje.seq} at={mensaje.at} link={link} heading={heading} time={linkOnly && !flat ? <MessageFooter mensaje={mensaje} mio={mio} chat={chat} onCard /> : null} />
      {linkOnly ? null : (
        <div className={`flow-root max-w-full rounded-[20px] ${tail} px-3 pb-1.5 pt-2 text-[length:var(--chat-font,14px)] leading-[var(--chat-line,20px)] shadow-sm sm:max-w-md ${mio ? 'bg-burbuja-propia text-on-burbuja-propia' : 'bg-burbuja-ajena text-on-burbuja-ajena'}`}>
          <TextoDelMensaje clave={mensaje.clientKey} texto={words.text} menciones={words.mentions} nombres={nombres} yo={yo} mio={mio} />
          {footer}
        </div>
      )}
    </div>
  );
}

/**
 * A message as a flat row, like Slack (José, 21/10; design
 * `s-01-grupo-formato-slack`): the avatar, then the name, its role and the
 * time, and the text without a bubble. Mine go on the left too, with my name in
 * the accent; messages in a row from the same person go under it. The same
 * actions as the bubble on hover.
 */
function FlatMessage(props: Props) {
  const { mensaje, agrupado } = props;
  const { nombres, photos, yo, badgeOf, isAppOf, onViewPerson } = useConversacion();
  const mine = mensaje.senderId === yo;
  // A Dali prospect (16/11) is not the bot that delivered their words: their name, the WhatsApp pill, no card to open.
  const prospect = mensaje.prospect;
  const openCard = !mine && !prospect && onViewPerson ? () => onViewPerson(mensaje.senderId) : undefined;
  const name = prospect?.name ?? nombres.get(mensaje.senderId) ?? (mine ? 'Tú' : 'Alguien');
  // «Tú» next to «Tú» says nothing: the pill only when it adds something.
  const fullBadge = prospect ? null : (badgeOf?.(mensaje.senderId) ?? null);
  const badge = fullBadge === name ? null : fullBadge;
  const link = storedLinkOf(mensaje, props.chat);
  const plainRow = !link && !(mensaje.ref && !mensaje.deletedAt) && !(mensaje.kind === 'sticker' && mensaje.media?.url && !mensaje.deletedAt);
  return (
    <HeldRow clientKey={mensaje.clientKey} enabled={!mensaje.estado} className={`group relative flex items-start gap-3 rounded-lg px-1 hover:bg-background/60 ${agrupado ? 'mt-0.5' : 'mt-3'}`}>
      {agrupado ? (
        <span className="w-9 shrink-0 pt-1 text-right text-[10px] text-on-surface-variant opacity-0 group-hover:opacity-100">{formatClock(mensaje.at)}</span>
      ) : (
        <AuthorTap onTap={openCard} testId={`avatar-${mensaje.clientKey}`} label={`Ver a ${name}`} bare>
          <Avatar name={name} foto={prospect ? undefined : photos?.get(mensaje.senderId)} size={36} bot={!prospect && isAppOf?.(mensaje.senderId)} />
        </AuthorTap>
      )}
      <div className="min-w-0 flex-1">
        {/* José 25/11: the Slack rows get a bubble too (WhatsApp and Telegram in dark mode); a card or a sticker stays bare. */}
        <div className={plainRow ? `w-fit max-w-full rounded-2xl px-3 py-1.5 shadow-sm sm:max-w-2xl ${mine ? 'bg-primary/15' : 'bg-burbuja-ajena text-on-burbuja-ajena'} ${agrupado ? '' : 'rounded-tl-md'}` : undefined}>
          {agrupado ? null : (
            <p className="flex flex-wrap items-baseline gap-x-2">
              <AuthorTap onTap={openCard} testId={`autor-${mensaje.clientKey}`} label={`Ver a ${name}`} className={`truncate text-[15px] font-bold ${mine ? 'text-primary' : ''}`}>{name}</AuthorTap>
              {badge ? <span className={`rounded-md px-1.5 py-px text-[11px] font-semibold ${mine ? 'bg-primary/10 text-primary' : 'bg-background text-on-surface-variant'}`}>{badge}</span> : null}
              {prospect ? <span data-testid={`prospecto-${mensaje.clientKey}`} className="rounded-md bg-en-linea/10 px-1.5 py-px text-[11px] font-semibold text-en-linea">{contactBadge}</span> : null}
              <MessageFooter mensaje={mensaje} mio={mine} chat={props.chat} inline />
            </p>
          )}
          {mensaje.ref && !mensaje.deletedAt ? (
            <div className="w-[calc(100%-0.5rem)] max-w-sm"><TarjetaDelMensaje mensaje={mensaje} mio={false} conAutor={false} /></div>
          ) : mensaje.kind === 'sticker' && mensaje.media?.url && !mensaje.deletedAt ? (
            <StickerMessage message={mensaje} url={mensaje.media.url} author={null} quote={mensaje.replyToSeq ? <CitaDelMensaje seq={mensaje.replyToSeq} mio={false} /> : null} />
          ) : link ? (
            <LinkMessage mensaje={mensaje} link={link} mio={false} tail="" heading={<><SharedLines mensaje={mensaje} edge={false} />{mensaje.replyToSeq ? <CitaDelMensaje seq={mensaje.replyToSeq} mio={false} /> : null}</>} footer={null} flat />
          ) : (
            <div className={`max-w-2xl text-[length:var(--chat-font,14px)] leading-[var(--chat-line,20px)] ${mensaje.estado === 'fallido' ? 'opacity-70' : ''}`}>
              {mensaje.hiloDe !== undefined && mensaje.enElChat && !mensaje.deletedAt ? <ThreadQuote root={mensaje.hiloDe} mine={false} compact /> : null}
              {mensaje.replyToSeq && !mensaje.deletedAt ? <CitaDelMensaje seq={mensaje.replyToSeq} mio={false} /> : null}
              <MessageContent mensaje={mensaje} mio={false} />
            </div>
          )}
        </div>
        {mensaje.reacciones?.length ? <PastillaDeReacciones mensaje={mensaje} mio={false} /> : null}
        {mensaje.hilo && mensaje.hilo.respuestas > 0 && !mensaje.deletedAt ? <ChipDeLaRaiz seq={mensaje.seq} hilo={mensaje.hilo} /> : null}
        {mensaje.estado === 'fallido' ? <FalloDelEnvio mensaje={mensaje} onReintentar={props.onReintentar} onDescartar={props.onDescartar} /> : null}
      </div>
      {/* Hidden with opacity, never `display: none` (José, 21/10): the menus hang from these buttons; when the mouse went into a menu
          the bar vanished, the menu lost its anchor and jumped to the top left, in a loop. While one is open the bar stays. */}
      <div className="pointer-events-none absolute -top-3 right-2 flex items-center gap-0.5 rounded-lg border border-outline/15 bg-surface px-0.5 opacity-0 shadow-sm group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100">
        <BotonDeReaccionar mensaje={mensaje} mio={false} />
        <BotonDeHilo mensaje={mensaje} />
        <MenuDelMensaje mensaje={mensaje} mio={mine} />
      </div>
    </HeldRow>
  );
}

/** The nudge line with the author's name as this person knows them. */
function NudgeFromContext({ seq, mine, senderId, at, menu }: { seq: number; mine: boolean; senderId: string; at: string; menu: ReactNode }) {
  const { nombres } = useConversacion();
  return <NudgeLine seq={seq} mine={mine} author={nombres.get(senderId)} at={at} menu={menu} />;
}

/** The wink line, the same way (José, 21/10). */
function WinkFromContext({ seq, wink, mine, senderId, at, menu }: { seq: number; wink?: string; mine: boolean; senderId: string; at: string; menu: ReactNode }) {
  const { nombres, onReturnWink } = useConversacion();
  return <WinkLine seq={seq} wink={wink} mine={mine} author={nombres.get(senderId)} at={at} onReturn={onReturnWink} menu={menu} />;
}

/** The other's 28 photo beside their first bubble in a group (One UI, prototype `.gi .sm`): it opens their card like the name. */
function BubbleAvatar({ message }: { message: MensajeEnPantalla }) {
  const { nombres, photos, onViewPerson, isAppOf, yo } = useConversacion();
  const prospect = message.prospect;
  const name = prospect?.name ?? nombres.get(message.senderId) ?? 'Alguien';
  const openCard = message.senderId !== yo && !prospect && onViewPerson ? () => onViewPerson(message.senderId) : undefined;
  return (
    <span className="mt-0.5 shrink-0">
      <AuthorTap onTap={openCard} testId={`avatar-${message.clientKey}`} label={`Ver a ${name}`} bare>
        <Avatar name={name} foto={prospect ? undefined : photos?.get(message.senderId)} size={28} bot={!prospect && isAppOf?.(message.senderId)} tone={avatarToneOf(name)} />
      </AuthorTap>
    </span>
  );
}

function AuthorName({ senderId, clientKey, prospectName }: { senderId: string; clientKey: string; /** A Dali prospect's words. */ prospectName?: string }) {
  const { nombres, onViewPerson, yo } = useConversacion();
  const name = prospectName ?? nombres.get(senderId) ?? 'Alguien';
  const openCard = senderId !== yo && !prospectName && onViewPerson ? () => onViewPerson(senderId) : undefined;
  return (
    <p className={`mb-px flex min-w-0 items-center gap-1.5 text-[13px] font-extrabold ${COLOR_DE_AUTOR[colorDeAutor(senderId)]}`}>
      <span className="truncate"><AuthorTap onTap={openCard} testId={`autor-${clientKey}`} label={`Ver a ${name}`}>{name}</AuthorTap></span>
      {/* A Dali prospect keeps the flat row's pill in a bubble (José 25/11). */}
      {prospectName ? <span data-testid={`prospecto-${clientKey}`} className="shrink-0 rounded-md bg-en-linea/15 px-1.5 py-px text-[11px] text-en-linea">{contactBadge}</span> : null}
    </p>
  );
}

/**
 * The name or the photo of an author (José, 25/10/2026): a button that opens their card when
 * there is one to open, and the plain thing when not (mine, a thread panel, a secret chat).
 */
function AuthorTap(props: { onTap?: () => void; testId: string; label: string; className?: string; /** Nothing around it when it is not tappable (the photo). */ bare?: boolean; children: ReactNode }) {
  if (!props.onTap) return props.bare ? <>{props.children}</> : <span data-testid={props.testId} className={props.className}>{props.children}</span>;
  return (
    <button type="button" data-testid={props.testId} aria-label={props.label} onClick={props.onTap} className={`${props.className ?? ''} cursor-pointer text-left hover:underline focus-visible:underline`}>
      {props.children}
    </button>
  );
}

/**
 * A thread reply also sent to the chat says so, like Slack (José, 20/10: «it
 * reaches the chat without saying which was the original message»): the root,
 * and a click opens the thread. Inside the thread panel it does not show.
 */
function ThreadQuote({ root, mine, compact = false }: { root: number; mine: boolean; /** Slack format: one line, «↳ Respondió en un hilo», not a block that grows the row (José 25/10). */ compact?: boolean }) {
  const { citado, nombres, onAbrirHilo, inThread, yo } = useConversacion();
  if (inThread) return null;
  const rootMessage = citado(root);
  const preview = rootMessage?.deletedAt ? 'Se eliminó este mensaje' : rootMessage?.body ?? (rootMessage?.media ? 'Archivo' : 'Mensaje anterior');
  if (compact) {
    // One line, now with the message it answered (José 11/11).
    const line = threadQuoteLine(rootMessage ? { author: nombres.get(rootMessage.senderId), preview, mine: rootMessage.senderId === yo, deleted: Boolean(rootMessage.deletedAt) } : {});
    return (
      <button type="button" data-testid={`cita-hilo-${root}`} onClick={() => onAbrirHilo?.(root)} className="mb-0.5 flex max-w-full items-center gap-1 truncate text-left text-[12px] text-on-surface-variant hover:underline">
        <CornerDownRight size={13} className="shrink-0" />
        <span className="truncate">{line}</span>
      </button>
    );
  }
  return (
    <button type="button" data-testid={`cita-hilo-${root}`} onClick={() => onAbrirHilo?.(root)} className={`mb-1 block w-full rounded-lg border-l-4 px-2 py-1 text-left text-[13px] ${mine ? 'border-on-burbuja-propia/60 bg-on-burbuja-propia/15' : 'border-primary bg-background'}`}>
      <span className="block text-[11px] opacity-80">Respondió en un hilo</span>
      {rootMessage ? <span className={`block font-semibold ${mine ? '' : COLOR_DE_AUTOR[colorDeAutor(rootMessage.senderId)]}`}>{nombres.get(rootMessage.senderId) ?? 'Alguien'}</span> : null}
      <span className="line-clamp-2 block opacity-90">{preview}</span>
    </button>
  );
}

/** La cita de una respuesta: quién y qué, recortado. Si no está cargado, lo dice. */
function CitaDelMensaje({ seq, mio }: { seq: number; mio: boolean }) {
  const { citado, nombres } = useConversacion();
  const original = citado(seq);
  const texto = original?.deletedAt ? 'Se eliminó este mensaje' : original?.body ?? (original?.media ? 'Archivo' : 'Mensaje anterior');
  return (
    <div data-testid={`cita-${seq}`} className={`mb-1 rounded-lg border-l-4 px-2 py-1 text-[13px] ${mio ? 'border-on-burbuja-propia/60 bg-on-burbuja-propia/15' : 'border-primary bg-background'}`}>
      {original ? <p className={`font-semibold ${mio ? '' : COLOR_DE_AUTOR[colorDeAutor(original.senderId)]}`}>{nombres.get(original.senderId) ?? 'Alguien'}</p> : null}
      <p className="line-clamp-2 opacity-90">{texto}</p>
    </div>
  );
}

/** A photo, video, GIF or album fills its bubble edge to edge, like WhatsApp (José 26/11). */
function fillsBubble(message: MensajeEnPantalla, album?: readonly MensajeEnPantalla[]): boolean {
  if (message.deletedAt || message.envelope || message.card || message.files?.length) return false;
  if (album) return true;
  const media = message.media;
  if (!media?.url || isPdfMedia(media) || media.mime?.startsWith('audio/')) return false;
  return Boolean(media.mime?.startsWith('image/') || media.mime?.startsWith('video/') || media.thumbUrl);
}

type ContentProps = { mensaje: MensajeEnPantalla; mio: boolean; album?: readonly MensajeEnPantalla[]; /** The picture fills the bubble: the text keeps its own inset. */ edge?: boolean; /** The time over a captionless picture, or in a location's row. */ overlay?: ReactNode };

function MessageContent({ mensaje, mio, album, edge = false, overlay }: ContentProps) {
  const { nombres, jwt, chat } = useConversacion();
  // Inline, like the text: the bubble's time floats onto its line.
  if (mensaje.deletedAt) return <p className="inline italic opacity-80">Se eliminó este mensaje</p>;
  if (mensaje.envelope) {
    // Chat secreto: la web todavía no tiene un sobre propio (§54.4).
    return (
      <p className="flex items-center gap-1.5 italic opacity-80">
        <Lock size={14} /> Mensaje cifrado: léelo en tu teléfono
      </p>
    );
  }
  const shared = <SharedLines mensaje={mensaje} edge={edge} />;
  // A bot's card, album, or the card and then its album (José 25/12): never the summary `body` keeps for the list.
  const bot = botMessageParts(mensaje);
  if (bot) return <>{shared}{bot.card ? <BotCardView still={mensaje.hiloDe !== undefined} card={bot.card} chatId={chat.id} seq={mensaje.seq} jwt={jwt} {...(mensaje.clientRef?.visitId ? { visitId: mensaje.clientRef.visitId } : {})} clientRef={mensaje.clientRef} {...(chat.workspaceId ? { workspaceId: chat.workspaceId } : {})} /> : null}{bot.files ? <BotFilesAlbum seq={mensaje.seq} files={bot.files} caption={botFileCaption(bot.card)} /> : null}</>;
  const media = mensaje.media;
  if (media?.url && media.mime?.startsWith('audio/')) {
    return <>{shared}<NotaDeVoz id={`${chat.id}:${mensaje.seq}`} chatId={chat.id} authorName={mio ? 'Tú' : (nombres.get(mensaje.senderId) ?? chat.name ?? 'Nota de voz')} url={media.url} durationMs={media.durationMs} onda={media.onda} mio={mio} /></>;
  }
  return (
    <>
      {shared}
      <MessageMedia mensaje={mensaje} album={album} edge={edge} overlay={overlay} />
      <DriveChipWeb mensaje={mensaje} album={album} mio={mio} edge={edge} />
      <ReportChipWeb mensaje={mensaje} album={album} mio={mio} edge={edge} />
      <WhatsappMarkChip mensaje={mensaje} album={album} mio={mio} edge={edge} />
      <MessageTail mensaje={mensaje} mio={mio} edge={edge} time={overlay} />
    </>
  );
}

/** José 13/11: a forwarded copy says so, like WhatsApp; a shared one names who shared it. */
function SharedLines({ mensaje, edge }: { mensaje: MensajeEnPantalla; edge: boolean }) {
  if (!mensaje.forwarded && !mensaje.sharedBy) return null;
  return (
    <div className={edge ? 'px-3 pt-2' : undefined}>
      {mensaje.forwarded ? <p data-testid={`reenviado-${mensaje.seq}`} className="mb-1 flex items-center gap-1 text-[12px] italic text-on-surface-variant"><Forward size={12} aria-hidden />Reenviado</p> : null}
      {mensaje.sharedBy ? <p data-testid={`compartido-por-${mensaje.seq}`} className="mb-1 text-[12px] text-on-surface-variant">{sharedByLine(mensaje.sharedBy)}</p> : null}
    </div>
  );
}

/** The album, GIF, photo or video, PDF or file of a message. */
function MessageMedia({ mensaje, album, edge = false, overlay }: Omit<ContentProps, 'mio'>) {
  const { onVerFoto, onVerPdf, onCancelUpload } = useConversacion();
  const media = mensaje.media;
  const beside = edge ? '' : 'mb-1';
  const time = overlay ? <MediaTimeOverlay>{overlay}</MediaTimeOverlay> : null;
  if (album) return <div className={`relative ${beside}`}><AlbumGridWeb items={album} onOpen={onVerFoto} />{time}</div>;
  if (!media) return null;
  const goingUp = mensaje.estado === 'enviando';
  const isVideo = Boolean(media.mime?.startsWith('video/'));
  // What goes up without a picture to show had an empty bubble for as long as it took (17/12).
  if (!media.url && goingUp && !isVideo && !media.mime?.startsWith('audio/')) return <FileGoingUp message={mensaje} onCancel={onCancelUpload} />;
  if (!media.url && !(goingUp && isVideo)) return null;
  const url = media.url ?? '';
  if (isAnimatedImage(media.mime) && !mensaje.estado) {
    return <div className={`relative ${beside}`}><GifInBubble testId={`gif-${mensaje.clientKey}`} url={url} alt={mensaje.body ?? 'GIF'} width={media.width} height={media.height} onOpen={() => onVerFoto(mensaje)} />{time}</div>;
  }
  if (isPdfMedia(media)) return <PdfCardWeb media={{ ...media, url }} testId={`pdf-${mensaje.clientKey}`} {...(onVerPdf && !mensaje.estado ? { onOpen: () => onVerPdf(mensaje) } : {})} />;
  if (media.mime?.startsWith('image/') || media.mime?.startsWith('video/') || media.thumbUrl) {
    // A video looked like a photo (José, 21/10): the play over its frame; a video lila made no thumbnail for (22/10): a dark frame.
    return <div className={`relative ${beside}`}><PictureInBubble testId={`foto-${mensaje.clientKey}`} media={{ ...media, url }} alt={mensaje.body ?? 'Foto'} uploading={goingUp} progress={mensaje.progreso} onOpen={() => !mensaje.estado && onVerFoto(mensaje)} overlay={overlay} />{goingUp ? <CancelUpload clientKey={mensaje.clientKey} progress={mensaje.progreso} onCancel={onCancelUpload} /> : null}</div>;
  }
  // José 17/11: a KML opened as text in another tab. `download` keeps it a download with its own name; a file on another host still opens in a new tab.
  return (
    <a data-testid={`archivo-${mensaje.clientKey}`} href={downloadUrlOf(url, media.fileName)} download={readableFileName(media.fileName)} target="_blank" rel="noreferrer" className="mb-1 flex items-center gap-2 underline-offset-2 hover:underline">
      <FileText size={18} /> <span className="truncate">{readableFileName(media.fileName)}</span> <Download size={16} className="shrink-0 opacity-70" />
    </a>
  );
}

/** The link card, a shared contact or location, or the text (a picture's caption keeps its inset). */
function MessageTail({ mensaje, mio, edge, time }: { mensaje: MensajeEnPantalla; mio: boolean; edge: boolean; time?: ReactNode }) {
  const { nombres, yo, jwt, chat } = useConversacion();
  // José 18/11: a notes chat with its links sorted draws the card the server stored, not the generic preview.
  const stored = storedLinkOf(mensaje, chat);
  const words = stored ? wordsBesideLink(mensaje.body, mensaje.menciones) : { text: mensaje.body ?? '', mentions: mensaje.menciones };
  // The first link's card; secret chats do not ask for it.
  const vista = useVistaPrevia(chat.encrypted || mensaje.media || stored ? null : primerEnlace(mensaje.body), jwt);
  return (
    <div className={edge && mensaje.body ? 'px-3 pt-1.5' : 'contents'}>
      {stored ? <StoredLinkInBubble jwt={jwt} chatId={chat.id} seq={mensaje.seq} at={mensaje.at} link={stored} /> : vista ? <TarjetaDeEnlace vista={vista} mio={mio} /> : null}
      {mensaje.kind === 'contact' && mensaje.contact ? (
        // A shared contact (pending 9): the card; its `body` is only the summary for the list and the search.
        <ContactCardWeb contact={mensaje.contact} mio={mio} jwt={jwt} yo={yo} />
      ) : mensaje.kind === 'location' && mensaje.location ? (
        // A shared location (pending 11): the map card; its `body` is only «Ubicación».
        <LocationCardWeb location={mensaje.location} mio={mio} time={time} live={{ jwt, chatId: chat.id, seq: mensaje.seq }} />
      ) : words.text ? (
        <TextoDelMensaje clave={mensaje.clientKey} texto={words.text} menciones={words.mentions} nombres={nombres} yo={yo} mio={mio} />
      ) : null}
    </div>
  );
}

const FOOTER_ROW = 'flex items-center gap-0.5 text-[11px] leading-4';

function footerClass(at: { mio: boolean; inline: boolean; inBubble: boolean; overMedia: boolean; onCard: boolean }): string {
  if (at.onCard) return `${FOOTER_ROW} shrink-0 text-on-surface-variant`;
  if (at.overMedia) return `${FOOTER_ROW} shrink-0 text-white`;
  // In a bubble (One UI, prototype `.tm`): 11 px at 70 % of the bubble's ink, floating right at the end of the text.
  if (at.inBubble) return `${FOOTER_ROW} float-right -mb-0.5 ml-2.5 mt-1.5 ${at.mio ? 'text-on-burbuja-propia/70' : 'text-on-burbuja-ajena/70'}`;
  return `${at.inline ? 'text-[12px]' : 'mt-1 block text-[11px]'} text-on-surface-variant`;
}

function MessageFooter({ mensaje, mio, chat, inline = false, inBubble = false, overMedia = false, onCard = false }: { mensaje: MensajeEnPantalla; mio: boolean; chat: Props['chat']; /** Next to the name in a flat row, not under the bubble. */ inline?: boolean; /** Its own right-aligned line at the bottom of the bubble. */ inBubble?: boolean; /** White, over a captionless photo or video. */ overMedia?: boolean; /** At the foot of a saved link's card. */ onCard?: boolean }) {
  const destacado = useContext(ConversacionContext)?.destacados?.has(mensaje.seq) ?? false;
  const estado = resolveDeliveryState({
    seq: mensaje.estado === 'enviando' ? null : mensaje.seq,
    otherReadSeq: chat.othersReadSeq,
    otherDeliveredSeq: chat.othersDeliveredSeq,
  });
  return (
    <span className={footerClass({ mio, inline, inBubble, overMedia, onCard })}>
      {/* Lo destaqué (20/10): la estrella antes de la hora, como WhatsApp. */}
      {destacado ? <span data-testid={`destacado-${mensaje.clientKey}`} className={`mr-1 ${mio && inBubble && !overMedia ? '' : 'text-primary'}`}>★</span> : null}
      {mensaje.editedAt && !mensaje.deletedAt ? 'Editado · ' : ''}
      {formatClock(mensaje.at)}
      {/* The app's icons, right next to the time (José, 22/10: the «✓✓» text sat apart, and read was not visible in dark mode). */}
      {mio ? <DeliveryIcon estado={estado} onBubble={Boolean(inBubble) && !overMedia} /> : null}
    </span>
  );
}

const DELIVERY_LABEL: Record<DeliveryState, string> = { pending: 'Enviando', sent: 'Enviado', delivered: 'Entregado', read: 'Leído' };

function DeliveryIcon({ estado, onBubble }: { estado: DeliveryState; onBubble: boolean }) {
  const Icon = estado === 'pending' ? Clock : estado === 'sent' ? Check : CheckCheck;
  return (
    <span data-testid={`entrega-${estado}`} role="img" aria-label={DELIVERY_LABEL[estado]} title={DELIVERY_LABEL[estado]} className={`ml-0.5 inline-flex align-[-2px] ${estado === 'read' ? (onBubble ? 'text-check-leido-propio' : 'text-check-leido') : ''}`}>
      <Icon size={14} strokeWidth={2.4} />
    </span>
  );
}

/** «No se envió»: el motivo y las dos salidas, como WhatsApp. Nunca desaparece solo. */
function FalloDelEnvio({ mensaje, onReintentar, onDescartar }: Pick<Props, 'mensaje' | 'onReintentar' | 'onDescartar'>) {
  return (
    <p role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-error">
      <AlertCircle size={14} />
      <span>No se envió{mensaje.motivoDelFallo ? `: ${mensaje.motivoDelFallo}` : ''}</span>
      <button type="button" data-testid={`reintentar-${mensaje.clientKey}`} onClick={() => onReintentar(mensaje.clientKey)} className="min-h-[32px] font-semibold underline">
        Reintentar
      </button>
      <button type="button" data-testid={`descartar-${mensaje.clientKey}`} onClick={() => onDescartar(mensaje.clientKey)} className="min-h-[32px] underline">
        Borrar
      </button>
    </p>
  );
}

/**
 * Una línea de aviso («Fijaste un mensaje», «Ana agregó a Beto»): la frase se
 * arma con el MISMO motor que la app, con los nombres de quien mira y en
 * segunda persona si lo hizo uno. El texto del server es solo el respaldo
 * (decía «902049935 fijó un mensaje»).
 */
function LineaDeSistema({ mensaje }: { mensaje: MensajeEnPantalla }) {
  const text = useNoticeText(mensaje);
  const context = useContext(ConversacionContext);
  if (!text) return null;
  // «Aracely se unió a Lilachat»: who invited her greets her with one click, like Telegram (José, 21/10).
  const greet = mensaje.system?.evento === 'se-unio' && mensaje.senderId !== context?.yo && context?.canGreet?.(mensaje.seq) ? context.onGreet : undefined;
  return (
    <div className="my-3 flex flex-col items-center gap-2">
      <p className="text-center text-[12px] text-on-surface-variant">{text}</p>
      {greet ? <button type="button" data-testid="saludar-al-unirse" onClick={greet} className="h-9 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary">Saludar 👋</button> : null}
    </div>
  );
}

/** The notice's sentence with the names this person knows; the server's `body` if it cannot be built. */
function useNoticeText(message: MensajeEnPantalla): string | undefined {
  const context = useContext(ConversacionContext);
  const notice = message.system;
  if (!notice || !context) return message.body;
  const nameOf = (id: string | undefined, person?: { phone?: string; name?: string }) => (id ? context.nombres.get(id) : undefined) ?? person?.name ?? person?.phone;
  return (
    textoDeAviso({
      quien: nameOf(message.senderId, notice.quien) ?? 'Alguien',
      esMio: message.senderId === context.yo,
      evento: notice.evento,
      aQuien: nameOf(notice.targetId, notice.aQuien),
      aMi: notice.targetId === context.yo,
      valor: notice.valor,
    }) || message.body
  );
}

/**
 * The reminder that rang or the event coming up (20/10), a card in the middle
 * with the hover actions of any message (21/10): react, reply in a thread and
 * the menu (reply, copy, pin, star). Nobody wrote it, so it is never «mine».
 */
function HighlightedNotice({ message }: { message: MensajeEnPantalla }) {
  const text = useNoticeText(message);
  // Pending 76: the reminder that rang opens to read its note and click its links.
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const Icon = message.system?.evento === 'evento-pronto' ? CalendarDays : BellRing;
  const reminderId = message.ref?.tipo === 'recordatorio' ? message.ref.id : null;
  return (
    <div data-testid={`aviso-destacado-${message.seq}`} className="group my-3 flex items-center justify-center gap-1">
      <div className="flex max-w-[80%] min-w-0 flex-col items-center">
        <button type="button" data-testid={`abrir-aviso-${message.seq}`} disabled={!reminderId} onClick={() => setOpen(true)} className={`flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/10 px-4 py-2.5 text-left ${reminderId ? 'hover:bg-primary/15' : 'cursor-default'}`}>
          <Icon size={18} className="shrink-0 text-primary" />
          <span className="text-sm font-semibold">{text.replace(/^(⏰|📅)\s*/u, '')}</span>
          <span className="text-[11px] text-on-surface-variant">{formatClock(message.at)}</span>
          {reminderId ? <ChevronRight size={16} className="text-primary" /> : null}
        </button>
        {/* To the body: inside the virtualized row (a transform) the fixed overlay was clipped to the row. */}
        {open && reminderId ? createPortal(
          <Overlay title="Recordatorio" onClose={() => setOpen(false)}>
            <div data-testid="detalle-recordatorio" className="rounded-xl border border-outline/15 bg-surface p-4">
              <RecordatorioEnElChat id={reminderId} />
            </div>
          </Overlay>,
          document.body
        ) : null}
        {message.reacciones?.length ? <PastillaDeReacciones mensaje={message} mio={false} /> : null}
        {message.hilo && message.hilo.respuestas > 0 ? <ChipDeLaRaiz seq={message.seq} hilo={message.hilo} /> : null}
      </div>
      <BotonDeReaccionar mensaje={message} mio={false} />
      <BotonDeHilo mensaje={message} />
      <MenuDelMensaje mensaje={message} mio={false} />
    </div>
  );
}

/** E3: el chip del hilo, solo donde se puede abrir (en el panel del hilo no se repite). */
function ChipDeLaRaiz({ seq, hilo }: { seq: number; hilo: NonNullable<MensajeEnPantalla['hilo']> }) {
  const contexto = useContext(ConversacionContext);
  if (!contexto?.onAbrirHilo) return null;
  return <ChipDeHilo seq={seq} hilo={hilo} nombres={contexto.nombres} photos={contexto.photos} nuevas={contexto.hiloConNuevas?.(seq) ?? false} onAbrir={contexto.onAbrirHilo} />;
}

/** What a message holds, as the bubble and the thread's root draw it: its photo, file, card or text. */
export { MessageContent };

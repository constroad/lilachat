import { BotFilesAlbum } from './BotFilesAlbum';
import { Pressable, Text, View } from 'react-native';
import { memo } from 'react';
import Animated from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { PRESS_DELAY_MS, useBubblePress } from './bubblePress';
import { anchorKey, useAnchorRef } from './messageAnchors';
import { FailedSendNotice } from './FailedSendNotice';
import { ForwardedLabel } from './ForwardedLabel';
import { AVATAR_DE_AUTOR, cardGoesBare, colorDeAutor, dondeVaLaHora, mostrarAutor, radiosDeBurbuja } from './burbuja';
import { DeslizarParaResponder } from './DeslizarParaResponder';
import { HighlightedNotice } from './HighlightedNotice';
import { LineaDeLlamada } from './LineaDeLlamada';
import { CitaDeRespuesta } from './CitaDeRespuesta';
import { TextoConHora } from './TextoConHora';
import { MetaDeMensaje } from './MetaDeMensaje';
import { BubbleColumn, LinkAwareBody, useStoredNoteLink } from './links/NoteLinkBubble';
import {
  TEXTO_ELIMINADO,
  botFileCaption,
  botMessageParts,
  esAvisoDestacado,
  nombreDeContacto,
  sharedByLine,
  textoDeAviso,
  wordsBesideLink,
} from '@lilachat/shared';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { nombreLimpio } from './archivoDescargado';
import { anchoDeBurbujaConFoto, miniaturaDe, pendingStickerItem, type Citado } from './filasDelChat';
import {
  formatClock,
  authorKeyOf,
  groupsWithPrevious,
  type DeliveryState,
  LOCATION_CARD,
} from '@lilachat/shared';

export { MetaDeMensaje } from './MetaDeMensaje';

import type { ChatMessage } from './useChat';
import { useColores } from '../ui/tema';
import { useRenderCount } from '../diagnostico/frameMonitor';
import { TarjetaDelChat } from './TarjetaDelChat';
import { NudgeLine, SelectableFunLine, WinkLine } from './nudge';
import { StickerMessage } from './stickers/StickerMessage';
import { Avatar } from '../ui/Avatar';
import { MessageMedia } from './MessageMedia';
import { CadCardTimeContext, useDrawsCadCard } from './cad/CadInChat';
import { AlbumGrid } from './AlbumGrid';
import { DriveChipRow, useHasDriveChip } from './driveSave/DriveChip';
import { ReportChipRow, useHasReportChip } from './reportPhotoSave/ReportChip';
import { WhatsappMarkRow, useHasWhatsappMark } from '../spaces/clients/whatsapp/WhatsappMark';
import { BotCardView } from './BotCardView';
import { BotMarkPills } from './botMarks/BotMarkPills';
import { drawsAsCard, drawsAsFunLine, hasBotCard, isFileMime, isPending, sharedContactOf, sharedLocationOf, type Row } from './rowKinds';
import { showGifOptions } from './gifs/gifOptions';
import { ContactCard } from './contactCard/ContactCard';

/** The prototype's `botCard()` radius: a bare card keeps it on every corner. */
const BARE_CARD_RADIUS = 20;
import { LocationCard } from './location/LocationCard';

/**
 * Una fila de la conversación, según el diseño «Chat Detail» de Stitch.
 *
 * Lo que la primera versión NO tenía y el diseño sí dibujaba —y que este
 * componente existe para arreglar—: la **hora bajo cada mensaje**, el **check
 * de entrega** en los propios (los acuses ya estaban en el server desde F2 y no
 * se veían), el **avatar del otro** junto a su burbuja, y el agrupado por
 * emisor (solo el último del bloque lleva la cola).
 */

export { isPending, type Row } from './rowKinds';

function FilaDeMensaje({
  item,
  previous,
  next,
  myUserId,
  jwt,
  conVistaPrevia = false,
  nombres,
  everyName,
  entrega,
  esGrupo = false,
  nombreAutor,
  insignia,
  fotoAutor,
  onGreet,
  onVerImagen,
  onSeleccionar,
  onResponder,
  citado,
  seleccionado,
  enSeleccion = false,
  onFallido,
  onTocarCita,
  onAbrirHilo,
  destacado = false,
  album,
  onShowPerson,
}: {
  item: Row;
  previous?: Row;
  next?: Row;
  myUserId: string;
  /** Para las tarjetas de encuesta y evento, que leen y votan por su cuenta. */
  jwt?: string;
  /** La tarjeta de los enlaces (FL13d). Apagada en los chats secretos: el server no ve sus links. */
  conVistaPrevia?: boolean;
  /** Los nombres del grupo, para dibujar cada @mención con el tuyo (18/10). */
  nombres?: ReadonlyMap<string, string>;
  /** Everyone's name, also in a 1:1: a checklist says who ticked each task. */
  everyName?: ReadonlyMap<string, string>;
  /**
   * El check, ya resuelto y SOLO en las propias (FL12, §49 #3). Antes llegaban
   * los cursores a todas las filas: cada acuse cambiaba una prop en todas y el
   * `memo` no frenaba nada, ni siquiera en las ajenas, que no dibujan check.
   */
  entrega?: DeliveryState;
  /** En un grupo se muestran nombre y avatar de cada autor; en un 1:1, no. */
  esGrupo?: boolean;
  /** El nombre de quien escribió (resuelto con la agenda), en un grupo. */
  nombreAutor?: string;
  /** «WhatsApp» beside a Dali prospect's name (José 25/11: bubbles in a space keep the flat row's pill). */
  insignia?: string | null;
  /** Su foto de perfil, si tiene (FL13d). */
  fotoAutor?: string;
  /** «Saludar 👋» on «X se unió a Lilachat». */
  onGreet?: () => void;
  /** Abre el visor a pantalla completa. */
  /** Abre el visor en esta foto (por su `seq`: la URL no la identifica). */
  onVerImagen?: (seq: number) => void;
  /** Pulsación larga: entra en modo selección; en él, cada toque suma o saca (FL9). */
  onSeleccionar?: (seq: number) => void;
  /** Hay mensajes elegidos: un toque elige en vez de abrir. */
  enSeleccion?: boolean;
  /** Deslizar sobre el mensaje: responderlo (como WhatsApp). */
  onResponder?: (seq: number, textoPreview: string, mio: boolean) => void;
  /** El mensaje al que ESTE responde, ya resuelto, para pintar la cita. */
  citado?: Citado | null;
  seleccionado?: boolean;
  /** Tocar un mensaje que NO se envió: reintentar o borrar (FL8). */
  onFallido?: (clientKey: string, motivo: string) => void;
  /** Tocar la cita lleva al mensaje original (FL9). */
  onTocarCita?: (seq: number) => void;
  /** A thread reply sent to the chat: its quote opens the thread (20/10). */
  onAbrirHilo?: (seq: number) => void;
  /** Lo destaqué (20/10): estrella junto a la hora. */
  destacado?: boolean;
  /** The first photo of an album (pending 12): it draws the card with all of them. */
  album?: readonly ChatMessage[];
  /** Tapping someone else's photo or name in a group opens their card (José, 25/10/2026). */
  onShowPerson?: (userId: string) => void;
}) {
  useRenderCount('fila');
  const colores = useColores();
  // The long-press menu floats over this bubble (`MessageMenuOverlay`); a touch dims it (José 14/12).
  const press = useBubblePress();
  const noteLink = useStoredNoteLink(item) !== null;
  // Beside a saved link's card, the words without that link (José 16/12).
  const mentions = isPending(item) ? undefined : item.menciones;
  const words = noteLink ? wordsBesideLink(item.body, mentions) : { text: item.body ?? '', mentions };
  const bubbleRef = useAnchorRef('bubble', isPending(item) ? null : anchorKey(item.chatId, item.seq));
  // José 22/12: a photo kept in a service's Drive says where under it; the time then takes its own row.
  const driveItems = isPending(item) ? null : (album ?? [item]);
  const withDriveChip = useHasDriveChip(driveItems);
  // José 23/12: for a space admin, whether it went to the client's WhatsApp group (or waits), under the Drive's.
  const withWhatsappMark = useHasWhatsappMark(driveItems);
  // José 23/12: the draft report its photo went to, under the Drive's.
  const withReportChip = useHasReportChip(driveItems);
  // Design A (José 30/12): a plan's card carries the time and ticks in its own row.
  const cadCard = useDrawsCadCard(isPending(item) || item.deletedAt ? undefined : item.media);
  // Which photo of an album is showing: on the first one, swiping right replies (pending 70).

  // Los avisos del grupo no son burbujas de nadie: van centrados, chiquitos y
  // sin cola. Se resuelve ANTES que todo lo demás porque nada de lo de abajo
  // —agrupado, checks, avatar— aplica.
  // The reminder that rang or an event coming up: answered like a message (José, 21/10).
  if (!isPending(item) && item.kind === 'system' && esAvisoDestacado(item.system?.evento)) {
    return <HighlightedNotice item={item} text={noticeText(item, myUserId)} mine={item.senderId === myUserId} selecting={Boolean(enSeleccion)} selected={Boolean(seleccionado)} onSelect={onSeleccionar} onReply={onResponder} jwt={jwt} />;
  }
  if (!isPending(item) && item.kind === 'system') {
    return <GroupNotice item={item} myUserId={myUserId} onGreet={onGreet} />;
  }
  // The MSN nudge (backlog 3): a line, not a bubble.
  if (drawsAsFunLine(item) && !isPending(item)) {
    const mine = item.senderId === myUserId;
    return (
      <SelectableFunLine seq={item.seq} selecting={enSeleccion} selected={Boolean(seleccionado)} onSelect={onSeleccionar}>
        {item.kind === 'zumbido' ? <NudgeLine seq={item.seq} mine={mine} author={nombreAutor} at={item.at} /> : <WinkLine seq={item.seq} wink={item.wink} mine={mine} author={nombreAutor} at={item.at} chatId={item.chatId} />}
      </SelectableFunLine>
    );
  }
  // La encuesta o el evento publicados en el chat (18/10): una tarjeta para
  // votar o confirmar, no una burbuja de texto.
  // Deleted for everyone, it is a deleted message (22/10).
  if (drawsAsCard(item) && !isPending(item) && jwt) {
    return (
      <TarjetaDelChat
        item={item}
        mia={item.senderId === myUserId}
        jwt={jwt}
        yo={myUserId}
        autor={esGrupo ? { nombre: nombreAutor ?? '', foto: fotoAutor } : undefined}
        everyName={everyName}
        onSeleccionar={onSeleccionar}
        enSeleccion={enSeleccion}
        seleccionado={seleccionado}
        onResponder={onResponder}
      />
    );
  }

  // A sticker on its way (02/11) is already a sticker; `selecting`: a tap does nothing until it has a seq.
  const waitingSticker = isPending(item) && jwt ? pendingStickerItem(item, myUserId, '') : null;
  if (waitingSticker && jwt) return <StickerMessage item={waitingSticker} mine jwt={jwt} delivery="pending" starred={false} selecting selected={false} />;

  // A sticker (20/10): no bubble, the time on top; as a reply, the quote above it.
  if (!isPending(item) && item.kind === 'sticker' && item.media?.url && !item.deletedAt && jwt) {
    const isMine = item.senderId === myUserId;
    const quotePress = enSeleccion ? () => onSeleccionar?.(item.seq) : quoteAction(citado, item.replyToSeq, onAbrirHilo, onTocarCita);
    return (
      <StickerMessage item={item} mine={isMine} jwt={jwt} delivery={entrega ?? 'sent'} starred={destacado} author={esGrupo && !isMine ? { name: nombreAutor ?? '', photo: fotoAutor } : undefined}
        onSelect={onSeleccionar} selecting={enSeleccion} selected={Boolean(seleccionado)} onReply={onResponder}
        quote={citado ? <CitaDeRespuesta citado={citado} enBurbujaPropia={false} testID={`cita-${item.seq}`} onPress={quotePress} /> : undefined} />
    );
  }

  const mine = isPending(item) || item.senderId === myUserId;
  const at = isPending(item) ? item.queuedAt : item.at;
  const senderId = isPending(item) ? myUserId : item.senderId;

  const grouped = groupsWithPrevious({
    senderId: isPending(item) ? senderId : authorKeyOf(item),
    at,
    previousSenderId: previous ? (isPending(previous) ? myUserId : authorKeyOf(previous)) : undefined,
    previousAt: previous ? (isPending(previous) ? previous.queuedAt : previous.at) : undefined,
    isCard: hasBotCard(item),
    previousIsCard: previous ? hasBotCard(previous) : false,
  });
  // Solo el ÚLTIMO del bloque lleva la cola, como en el diseño.
  const nextGrouped = next
    ? groupsWithPrevious({
        senderId: isPending(next) ? myUserId : authorKeyOf(next),
        at: isPending(next) ? next.queuedAt : next.at,
        previousSenderId: isPending(item) ? senderId : authorKeyOf(item),
        previousAt: at,
        isCard: hasBotCard(next),
        previousIsCard: hasBotCard(item),
      })
    : false;

  const delivery: DeliveryState = entrega ?? (isPending(item) ? 'pending' : 'sent');

  const conAutor = mostrarAutor({ esGrupo, mia: mine, conAnterior: grouped });
  const colorAutor = colores[`autor-${colorDeAutor(senderId)}` as keyof typeof colores] as string;
  const hora = formatClock(at);
  const idDeFila = isPending(item) ? item.clientKey : String(item.seq);
  const fallo = isPending(item) ? item.fallo : undefined;
  const editado = !isPending(item) && Boolean(item.editedAt) && !item.deletedAt;
  const meta = { hora, mia: mine, entrega: delivery, id: idDeFila, fallido: Boolean(fallo), editado, destacado };
  // A bot's card: drawn whole, with the time on its own line (its `body` is only the summary).
  const botCard = !isPending(item) && jwt ? item.card : undefined;
  // The photos and videos a field observation carries under its card (José 25/12).
  const cardAlbum = botCard && !isPending(item) ? botMessageParts(item)?.files : undefined;
  // A shared contact (pending 9): drawn as a card, its `body` is only the summary; the time on its own line.
  const contacto = jwt ? sharedContactOf(item) : undefined;
  // A shared location (pending 11): the map card; its `body` is only «Ubicación».
  const sharedLocation = sharedLocationOf(item);
  // A bot's card goes bare beside the avatar, as the prototype's `.gi` + `botCard()` (José 15/12): no bubble, no name, no clock.
  const deleted = !isPending(item) && Boolean(item.deletedAt);
  // So does a shared location, mine or the other's, with the time in its own row (José 17/12).
  const barePlace = cardGoesBare({ hasCard: Boolean(sharedLocation), deleted, quotes: Boolean(citado), hasLineAbove: !isPending(item) && Boolean(item.forwarded || item.sharedBy) });
  const bareCard = barePlace || cardGoesBare({ hasCard: Boolean(botCard), deleted, quotes: Boolean(citado) });
  const lugarDeLaHora = dondeVaLaHora({
    conTexto: Boolean(item.body) && !botCard && !contacto && !sharedLocation,
    eliminado: !isPending(item) && Boolean(item.deletedAt),
    fotoVisible: esFotoVisible(item) && !withDriveChip && !withWhatsappMark && !withReportChip,
  });
  // A photo or video alone draws as the prototype's `.media` (radius 18, no tail); with a name or a quote, a bubble.
  const cadTime = cadCard && lugarDeLaHora === 'renglon-propio' && !bareCard ? <MetaDeMensaje {...meta} /> : undefined;
  const radios = radiosDeBurbuja({ mia: mine, conAnterior: grouped, conSiguiente: nextGrouped, soloMedia: lugarDeLaHora === 'sobre-la-foto' && !conAutor && !citado });
  const corners = { borderTopLeftRadius: radios.arribaIzq, borderTopRightRadius: radios.arribaDer, borderBottomLeftRadius: radios.abajoIzq, borderBottomRightRadius: radios.abajoDer };
  // The text right under the author's name: no extra air between them (prototype `.who`).
  const textUnderName = conAutor && !citado && !(!isPending(item) && item.forwarded) && !esFotoVisible(item) && !album;

  const preview = previewDeMensaje(item);
  // Over the bubble's text; a saved link draws no bubble, so its card carries them (16/12).
  const heading = (
    <>
      {conAutor && nombreAutor && !bareCard ? (
        <Pressable
          disabled={!onShowPerson || isPending(item)}
          onPress={() => {
            if (isPending(item)) return;
            if (enSeleccion) onSeleccionar?.(item.seq);
            else onShowPerson?.(senderId);
          }}
          onLongPress={() => !isPending(item) && onSeleccionar?.(item.seq)}
          delayLongPress={350}
          testID={`persona-${idDeFila}`}
          accessibilityLabel={`Ver a ${nombreAutor}`}
        >
          <View className="flex-row items-center gap-1.5 px-3 pt-2">
            <Text testID={`autor-${idDeFila}`} className="shrink text-[13px] font-extrabold" style={{ color: colorAutor }} numberOfLines={1}>
              {nombreAutor}
            </Text>
            {insignia ? (
              <View className="rounded-md bg-en-linea/15 px-1.5 py-px">
                <Text className="text-[11px] font-semibold text-en-linea">{insignia}</Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      ) : null}
      {/* La cita llega resuelta desde la pantalla, que tiene todos los mensajes. A deleted message quotes nothing (E2E 11/11). */}
      {citado && (isPending(item) || !item.deletedAt) ? (
        <CitaDeRespuesta
          citado={citado}
          enBurbujaPropia={mine && !noteLink}
          testID={`cita-${isPending(item) ? item.clientKey : item.seq}`}
          onPress={
            isPending(item)
              ? undefined
              : enSeleccion
                ? () => onSeleccionar?.(item.seq)
                : quoteAction(citado, item.replyToSeq, onAbrirHilo, onTocarCita)
          }
        />
      ) : null}

      {!isPending(item) && item.forwarded && !item.deletedAt ? <ForwardedLabel testID={`reenviado-${item.seq}`} className="px-3 pt-1 " /> : null}
    </>
  );
  const sharedLine = !isPending(item) && item.sharedBy && !item.deletedAt ? (
    <Text testID={`compartido-por-${item.seq}`} className="px-3 pt-1 text-[12px] text-on-surface-variant">{sharedByLine(item.sharedBy)}</Text>
  ) : null;

  return (
    <DeslizarParaResponder
      // An album's sideways swipes move its photos; on the first photo (nothing before it) swiping right replies (José, 22/10, pending 70).
      habilitado={!isPending(item) && !enSeleccion}
      onResponder={() => !isPending(item) && onResponder?.(item.seq, preview, mine)}
    >
    <View
      className={`-mx-3 flex-row items-end gap-2 px-3 ${grouped ? 'pt-0.5' : 'pt-3'} ${mine ? 'justify-end' : ''} ${seleccionado ? 'bg-primary/15' : ''}`}
    >
      {/* El avatar va SOLO en grupos (en un 1:1 se sabe quién es, como
          WhatsApp) y solo junto al ÚLTIMO del bloque ajeno, con la inicial de
          quien escribió — antes salía la del NOMBRE DEL GRUPO en todos. */}
      {!mine && esGrupo ? (
        nextGrouped ? (
          <View style={{ width: AVATAR_DE_AUTOR }} />
        ) : onShowPerson && !isPending(item) ? (
          <Pressable testID={`avatar-${idDeFila}`} accessibilityLabel={`Ver a ${nombreAutor ?? ''}`} onPress={() => (enSeleccion ? onSeleccionar?.(item.seq) : onShowPerson(senderId))} onLongPress={() => onSeleccionar?.(item.seq)} delayLongPress={350}>
            <Avatar nombre={nombreAutor ?? ''} foto={fotoAutor} tamano={AVATAR_DE_AUTOR} />
          </Pressable>
        ) : (
          <Avatar nombre={nombreAutor ?? ''} foto={fotoAutor} tamano={AVATAR_DE_AUTOR} />
        )
      ) : null}

      <BubbleColumn item={item} mine={mine}>
        {/* La pulsación LARGA selecciona, como en WhatsApp. Un toque corto no
            hace nada acá: se reserva para abrir la foto. */}
        <Animated.View ref={bubbleRef} collapsable={false} style={press.style}>
        <Pressable
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          // A flick that starts on a bubble scrolls: it must not flash it.
          unstable_pressDelay={PRESS_DELAY_MS}
          // Un mensaje que no se envió se toca para decidir qué hacer con él;
          // con mensajes elegidos, el toque suma o saca este (FL9).
          onPress={
            isPending(item)
              ? item.fallo
                ? () => onFallido?.(item.clientKey, item.fallo!)
                : undefined
              : enSeleccion
                ? () => onSeleccionar?.(item.seq)
                : undefined
          }
          onLongPress={() => {
            if (isPending(item)) return;
            // Opening the menu is a medium knock (José 14/12); adding to a selection, the light tick.
            void (enSeleccion ? Haptics.selectionAsync() : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
            onSeleccionar?.(item.seq);
          }}
          delayLongPress={350}
          testID={!isPending(item) ? `burbuja-${item.seq}` : undefined}
          className={`overflow-hidden ${bareCard || noteLink ? '' : mine ? 'bg-burbuja-propia' : 'bg-burbuja-ajena'}`}
          style={{
            // A bare card keeps its own radius 20 all around: a bubble's tail (6) would square one corner.
            // A saved link has no bubble either: its card and the text under it bring theirs.
            ...(noteLink ? {} : bareCard ? { borderRadius: barePlace ? LOCATION_CARD.radius : BARE_CARD_RADIUS } : corners),
            // Con foto, el pie se ajusta a su ancho (FL11): no queda hueco a la derecha.
            // An album sets its own width (3/4 of the screen, pending 70); a photo, the photo's.
            ...(!album && esFotoVisible(item) ? { maxWidth: anchoDeBurbujaConFoto(isPending(item) ? { width: item.mediaAncho, height: item.mediaAlto } : (item.media ?? {})) } : {}),
          }}
        >
          {noteLink ? null : heading}
          {album ? <AlbumGrid items={album} selecting={enSeleccion} onSelect={onSeleccionar} onOpen={onVerImagen} /> : <CadCardTimeContext.Provider value={cadTime}><MessageMedia item={item} mine={mine} selecting={enSeleccion} onSelect={onSeleccionar} onOpen={onVerImagen} onGifTap={jwt && !isPending(item) ? (seq) => showGifOptions({ jwt, chatId: item.chatId, seq, url: item.media?.url ?? '', onOpen: () => onVerImagen?.(seq) }) : undefined} author={{ name: mine ? 'Tú' : (nombreAutor ?? ''), photo: fotoAutor }} /></CadCardTimeContext.Provider>}

          {withDriveChip ? <DriveChipRow items={driveItems} mine={mine} /> : null}
          {withReportChip ? <ReportChipRow items={driveItems} mine={mine} /> : null}
          {withWhatsappMark ? <WhatsappMarkRow items={driveItems} mine={mine} /> : null}
          {noteLink ? null : sharedLine}
          {!isPending(item) && item.deletedAt ? (
            /**
             * La lápida. NO es un hueco: si el mensaje desapareciera sin rastro,
             * la conversación del otro cambiaría de sentido —respuestas colgando
             * de algo que ya no está— sin que se entere. En cursiva y apagado
             * para que se lea distinto de un mensaje de verdad.
             */
            <Text
              testID={`eliminado-${item.seq}`}
              className={`px-3 py-1.5 text-[15px] italic ${mine ? 'text-on-burbuja-propia-suave' : 'text-on-surface-variant'}`}
            >
              {TEXTO_ELIMINADO}
            </Text>
          ) : botCard && jwt && !isPending(item) ? (
            <>
              <BotCardView card={botCard} chatId={item.chatId} seq={item.seq} jwt={jwt} visitId={item.clientRef?.visitId} clientRef={item.clientRef} bare={bareCard} />
              {cardAlbum ? <BotFilesAlbum seq={item.seq} files={cardAlbum} caption={botFileCaption(botCard)} /> : null}
            </>
          ) : !isPending(item) && item.files?.length ? (
            <BotFilesAlbum seq={item.seq} files={item.files} />
          ) : contacto && jwt ? (
            <ContactCard contact={contacto} mine={mine} jwt={jwt} myUserId={myUserId} />
          ) : sharedLocation ? (
            <LocationCard location={sharedLocation} mine={mine} time={<MetaDeMensaje {...meta} onCard />} live={jwt && !isPending(item) ? { jwt, chatId: item.chatId, seq: item.seq } : undefined} selecting={Boolean(enSeleccion)} onSelect={() => !isPending(item) && onSeleccionar?.(item.seq)} />
          ) : item.body ? (
            // A notes chat with sorted links draws the stored card and its category (José 18/11); elsewhere, the preview.
            <LinkAwareBody item={item} jwt={jwt} mine={mine} withPreview={conVistaPrevia} meta={meta} heading={<>{heading}{sharedLine}</>} corners={corners}>
            {/* Hora y checks DENTRO, alineados a la última línea (como WhatsApp). */}
            <TextoConHora texto={words.text} menciones={words.mentions} nombres={nombres} yo={myUserId} id={isPending(item) ? item.clientKey : `${item.chatId}:${item.seq}`} meta={meta} underName={textUnderName} />
            </LinkAwareBody>
          ) : null}

          {/* Lo que no es texto (foto, voz, archivo, borrado) lleva la hora en
              su propio renglón dentro de la burbuja; sobre una foto, encima. */}
          {lugarDeLaHora === 'sobre-la-foto' ? (
            <View className="absolute bottom-2 right-2 rounded-[10px] bg-black/45 px-[7px] py-0.5">
              <MetaDeMensaje {...meta} sobreFoto />
            </View>
          ) : lugarDeLaHora === 'renglon-propio' && !bareCard && !sharedLocation && !cadTime ? (
            <View className="flex-row justify-end px-2.5 pb-1.5">
              <MetaDeMensaje {...meta} />
            </View>
          ) : null}
        </Pressable>
        </Animated.View>
        {/* José 25/12: a bot's status marks, under the bubble («Registrado en Portal»). */}
        {isPending(item) || item.deletedAt ? null : <BotMarkPills seq={item.seq} marks={item.botMarks} mine={mine} />}

        {fallo ? (
          <FailedSendNotice testID={`fallo-${idDeFila}`} onPress={() => isPending(item) && onFallido?.(item.clientKey, fallo)} />
        ) : null}
      </BubbleColumn>
    </View>
    </DeslizarParaResponder>
  );
}

/** Una foto o un video que se ve en la burbuja: la hora va ENCIMA de la imagen. */
function esFotoVisible(item: Row): boolean {
  if (isPending(item)) return Boolean(item.mediaUri) && !isFileMime(item.mediaMime);
  return Boolean(item.media && miniaturaDe(item.media)) && !isFileMime(item.media?.mime) && !item.deletedAt;
}

/** El chip centrado que separa los días («Hoy», «Ayer», «2 ago»). */
/**
 * Memoizada (FL2): la lista solo vuelve a dibujar una burbuja si cambió algo
 * suyo. Las props que llegan son primitivos o referencias estables (citas por
 * `seq`, callbacks con `useCallback`); un objeto armado en cada render la
 * desactivaría en silencio.
 */
/** Tapping a quote: a thread reference opens the thread; a reply goes to the quoted message. */
export function quoteAction(quote: Citado | null | undefined, replyToSeq: number | undefined, openThread?: (seq: number) => void, goToQuote?: (seq: number) => void): (() => void) | undefined {
  if (quote?.enHilo && openThread) return () => openThread(quote.enHilo!);
  if (replyToSeq && goToQuote) return () => goToQuote(replyToSeq);
  return undefined;
}

export const MessageRow = memo(FilaDeMensaje);

export function DaySeparator({ label }: { label: string }) {
  return (
    <View className="my-2.5 items-center">
      {/* The prototype's `.pill2` (One UI, 15/12): a surface pill over the chat's background, 12 bold muted. */}
      <View className="rounded-full bg-surface px-3 py-1">
        <Text className="text-[12px] font-bold text-on-surface-variant">{label}</Text>
      </View>
    </View>
  );
}

/**
 * «Wilson agregó a Ana», «Cambiaste la foto del grupo».
 *
 * El nombre sale de TU agenda, igual que en la lista de chats: el server solo
 * conoce el que cada uno se puso, y leer «960397018 agregó a…» fue exactamente
 * la queja que arregló `nombreDeContacto`. Si el aviso llegara sin los datos
 * para resolverlo, se cae al texto que armó el server (`body`) — y si tampoco
 * hay, no se dibuja nada: un renglón vacío en medio de la conversación es peor
 * que la ausencia del aviso.
 */
function GroupNotice({ item, myUserId, onGreet }: { item: ChatMessage; myUserId: string; onGreet?: () => void }) {
  if (item.system?.evento === 'llamada') return <LineaDeLlamada item={item} myUserId={myUserId} />;
  const text = noticeText(item, myUserId);
  if (!text) return null;
  // «Aracely se unió a Lilachat»: who invited her can greet her with one tap, like Telegram (José, 21/10).
  const greet = item.system?.evento === 'se-unio' && item.senderId !== myUserId && onGreet;
  return (
    <View className="items-center gap-2 py-1.5" testID={`aviso-${item.seq}`}>
      <Text className="rounded-full bg-surface-variant/60 px-3 py-1 text-center text-[11px] text-on-surface-variant">
        {text}
      </Text>
      {greet ? (
        <Pressable testID="saludar-al-unirse" onPress={onGreet} className="min-h-[40px] flex-row items-center justify-center rounded-full bg-primary px-5">
          <Text className="text-[14px] font-semibold text-on-primary">Saludar 👋</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The notice's sentence, with the names from YOUR contacts; the server's `body` if it cannot be built. */
function noticeText(item: ChatMessage, myUserId: string): string {
  const notice = item.system;
  if (!notice) return item.body ?? '';
  const contacts = agendaPorTelefono();
  const nameOf = (person?: { phone?: string; name?: string }) =>
    person ? nombreDeContacto({ delServidor: person.name ?? null, telefono: person.phone ?? null, agenda: contacts }) : '';
  return (
    textoDeAviso({
      quien: nameOf(notice.quien) || 'Alguien',
      esMio: item.senderId === myUserId,
      evento: notice.evento,
      aQuien: nameOf(notice.aQuien) || undefined,
      aMi: notice.targetId === myUserId,
      valor: notice.valor,
    }) ||
    item.body ||
    ''
  );
}

/**
 * Un resumen corto de un mensaje, para la cita de una respuesta y para la barra
 * de «respondiendo a». Un texto se muestra tal cual; la media, con su etiqueta.
 */
export function previewDeMensaje(item: Row): string {
  if (isPending(item)) return item.body ?? 'Mensaje';
  if (item.deletedAt) return TEXTO_ELIMINADO;
  if (item.kind === 'sticker') return 'Sticker';
  if (item.body) return item.body;
  const mime = item.media?.mime ?? '';
  if (mime.startsWith('image/')) return '📷 Foto';
  if (mime.startsWith('video/')) return '🎬 Video';
  if (mime.startsWith('audio/')) return '🎤 Nota de voz';
  if (item.media) return '📎 ' + (item.media.fileName ? nombreLimpio(item.media.fileName) : 'Archivo');
  return 'Mensaje';
}

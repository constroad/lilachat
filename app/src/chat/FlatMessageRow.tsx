import { BotFilesAlbum } from './BotFilesAlbum';
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CircleAlert } from 'lucide-react-native';
import { ForwardedLabel } from './ForwardedLabel';
import { TEXTO_ELIMINADO, authorKeyOf, botFileCaption, botMessageParts, formatClock, groupsWithPrevious, primerEnlace, sharedByLine, type DeliveryState } from '@lilachat/shared';
import { Avatar } from '../ui/Avatar';
import { useColores } from '../ui/tema';
import { useChatFont } from '../ui/chatFont';
import { useRenderCount } from '../diagnostico/frameMonitor';
import { DeslizarParaResponder } from './DeslizarParaResponder';
import { cardWidthOf } from './cardWidth';
import { CitaDeRespuesta } from './CitaDeRespuesta';
import { MetaDeMensaje } from './MetaDeMensaje';
import { MessageMedia } from './MessageMedia';
import { BotCardView } from './BotCardView';
import { BotMarkPills } from './botMarks/BotMarkPills';
import { TextoDelMensaje } from './TextoDelMensaje';
import { LinkPreviewCard } from './LinkPreviewCard';
import { previewDeMensaje, quoteAction } from './MessageRow';
import { drawsAsCard, hasBotCard, isPending, sharedContactOf, sharedLocationOf, type Row } from './rowKinds';
import { LocationCard } from './location/LocationCard';
import { ContactCard } from './contactCard/ContactCard';
import { pendingStickerItem, type Citado } from './filasDelChat';
import { CardBody } from './TarjetaDelChat';
import { showStickerOptions, StickerArt, useStickerPlayback } from './stickers/StickerMessage';
import { StickerSoundOverlay, useStickerSound } from './stickers/stickerSound';
import { showGifOptions } from './gifs/gifOptions';
import { useAvailableWidth } from '../ui/availableWidth';

/** The avatar of a flat row and the gap to its text (design `s-01`): the reactions and the thread chip line up after them. */
export const FLAT_AVATAR = 40;
export const FLAT_GAP = 12;
export const FLAT_INDENT = FLAT_AVATAR + FLAT_GAP;
/** A card keeps its width; a sticker is a bit smaller than in a 1:1. */
const FLAT_STICKER = 120;

const atOf = (row: Row) => (isPending(row) ? row.queuedAt : row.at);

/**
 * A message as a flat row, like Slack (José, 21/10: «Lilachat se ve muy
 * desordenado»; design `s-01-grupo-formato-slack`): the avatar on the left,
 * then the name, its role and the time, and the text below without a bubble.
 * Mine go on the left too, with my name in the accent. Messages in a row from
 * the same person within 5 minutes go under it without repeating the header.
 * Same gestures as the bubble: swipe to reply, long press to select.
 */
function FlatRow(props: {
  item: Row;
  previous?: Row;
  myUserId: string;
  jwt?: string;
  linkPreview: boolean;
  names?: ReadonlyMap<string, string>;
  /** Everyone's name, also for a checklist (who ticked, who is in charge). */
  everyName?: ReadonlyMap<string, string>;
  delivery?: DeliveryState;
  authorName?: string;
  authorPhoto?: string;
  /** «Residente de obra», «Admin», «Tú»… (`memberBadge`). */
  badge: string | null;
  /** The author is an installed app (Lila): robot avatar. */
  authorIsApp?: boolean;
  quoted?: Citado | null;
  selected?: boolean;
  selecting?: boolean;
  starred?: boolean;
  onOpenMedia?: (seq: number) => void;
  onSelect?: (seq: number) => void;
  onReply?: (seq: number, previewText: string, mine: boolean) => void;
  onFailed?: (clientKey: string, reason: string) => void;
  /** A quote goes to the quoted message; a thread reply sent to the chat opens its thread. */
  onGoToQuote?: (seq: number) => void;
  onOpenThread?: (seq: number) => void;
  /** Tapping someone else's photo or name opens their card (José, 25/10/2026). */
  onShowPerson?: (userId: string) => void;
}) {
  useRenderCount('fila');
  const cardWidth = cardWidthOf(useAvailableWidth());
  const colors = useColores();
  const font = useChatFont();
  const { item, previous } = props;
  const mine = isPending(item) || item.senderId === props.myUserId;
  const senderId = isPending(item) ? props.myUserId : item.senderId;
  const grouped = Boolean(previous) && groupsWithPrevious({ senderId: isPending(item) ? senderId : authorKeyOf(item), at: atOf(item), previousSenderId: previous && (isPending(previous) ? props.myUserId : authorKeyOf(previous)), previousAt: previous && atOf(previous), isCard: hasBotCard(item), previousIsCard: previous ? hasBotCard(previous) : false });
  const id = isPending(item) ? item.clientKey : String(item.seq);
  const failed = isPending(item) ? item.fallo : undefined;
  const deleted = !isPending(item) && Boolean(item.deletedAt);
  // The photos and videos a field observation carries under its card (José 25/12).
  const cardAlbum = !isPending(item) && item.card ? botMessageParts(item)?.files : undefined;
  const name = mine ? (props.authorName ?? 'Tú') : (props.authorName ?? 'Alguien');
  const meta = { hora: formatClock(atOf(item)), mia: mine, entrega: props.delivery ?? (isPending(item) ? ('pending' as const) : ('sent' as const)), id, fallido: Boolean(failed), editado: !isPending(item) && Boolean(item.editedAt) && !deleted, destacado: Boolean(props.starred), flat: true };
  // Deleted for everyone it reads as a deleted message, like in the bubble layout (found in the QA cleanup of 25/10).
  const card = drawsAsCard(item) && !isPending(item) && props.jwt ? item : null;
  // A sticker on its way is already a sticker (02/11): the real one takes its place without a jump.
  const sticker = deleted || !props.jwt ? null : isPending(item) ? pendingStickerItem(item, props.myUserId, '') : item.kind === 'sticker' && item.media?.url ? item : null;
  // A sticker with sound (José 26/11): muted until its speaker is tapped, as in the chat; one on its way has none yet.
  const stickerSound = useStickerSound(sticker && !isPending(item) ? sticker : null, sticker?.media);
  const playback = useStickerPlayback(sticker?.media, stickerSound.playing);
  const press = isPending(item) ? (failed ? () => props.onFailed?.(item.clientKey, failed) : undefined) : props.selecting ? () => props.onSelect?.(item.seq) : undefined;
  const select = () => {
    if (isPending(item)) return;
    void Haptics.selectionAsync();
    props.onSelect?.(item.seq);
  };
  // While selecting, a tap on the photo or the name selects like anywhere else on the row.
  const showPerson = !mine && !isPending(item) && props.onShowPerson ? () => (props.selecting ? props.onSelect?.(item.seq) : props.onShowPerson?.(senderId)) : undefined;

  return (
    <DeslizarParaResponder habilitado={!isPending(item) && !props.selecting} onResponder={() => !isPending(item) && props.onReply?.(item.seq, previewDeMensaje(item), mine)}>
      <Pressable
        testID={!isPending(item) ? `fila-${item.seq}` : undefined}
        onPress={press}
        onLongPress={select}
        delayLongPress={350}
        className={`-mx-3 flex-row px-3 ${grouped ? 'pt-0.5' : 'pt-3'} ${props.selected ? 'bg-primary/15' : ''}`}
        style={{ gap: FLAT_GAP }}
      >
        {grouped ? (
          <View style={{ width: FLAT_AVATAR }} />
        ) : showPerson ? (
          <Pressable testID={`avatar-${id}`} accessibilityLabel={`Ver a ${name}`} onPress={showPerson} onLongPress={select} delayLongPress={350}>
            <Avatar nombre={name} foto={props.authorPhoto} tamano={FLAT_AVATAR} bot={props.authorIsApp} />
          </Pressable>
        ) : (
          <Avatar nombre={name} foto={props.authorPhoto} tamano={FLAT_AVATAR} bot={props.authorIsApp} />
        )}
        <View className="min-w-0 flex-1">
          {/* José 25/11: the Slack rows get a bubble too (WhatsApp and Telegram in dark mode); a card or a sticker stays bare. */}
          <View className={card || sticker ? undefined : `max-w-full self-start rounded-[20px] px-3 pb-1.5 pt-2 ${mine ? 'bg-primary/15' : 'bg-burbuja-ajena'} ${grouped ? '' : 'rounded-tl-[6px]'}`}>
          {grouped ? null : (
            <View className="mb-0.5 flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
              {showPerson ? (
                <Pressable testID={`persona-${id}`} accessibilityLabel={`Ver a ${name}`} onPress={showPerson} onLongPress={select} delayLongPress={350} className="shrink">
                  <Text testID={`autor-${id}`} numberOfLines={1} className="text-[15px] font-bold text-on-surface">{name}</Text>
                </Pressable>
              ) : (
                <Text testID={`autor-${id}`} numberOfLines={1} className={`shrink text-[15px] font-bold ${mine ? 'text-primary' : 'text-on-surface'}`}>{name}</Text>
              )}
              {props.badge && props.badge !== name ? (
                <View className={`rounded-md px-1.5 py-0.5 ${mine ? 'bg-primary/10' : 'bg-surface-variant'}`}>
                  <Text className={`text-[11px] font-semibold ${mine ? 'text-primary' : 'text-on-surface-variant'}`}>{props.badge}</Text>
                </View>
              ) : null}
              <MetaDeMensaje {...meta} />
            </View>
          )}
          {!isPending(item) && item.forwarded && !deleted ? <ForwardedLabel testID={`reenviado-${item.seq}`} className="" /> : null}
          {!isPending(item) && item.sharedBy && !deleted ? <Text testID={`compartido-por-${item.seq}`} className="text-[12px] text-on-surface-variant">{sharedByLine(item.sharedBy)}</Text> : null}
          {props.quoted && !deleted ? <CitaDeRespuesta citado={props.quoted} enBurbujaPropia={false} compact testID={`cita-${id}`} onPress={isPending(item) ? undefined : props.selecting ? () => props.onSelect?.(item.seq) : quoteAction(props.quoted, item.replyToSeq, props.onOpenThread, props.onGoToQuote)} /> : null}
          {card ? (
            <View style={{ maxWidth: cardWidth }}>
              <CardBody item={card} jwt={props.jwt!} yo={props.myUserId} everyName={props.everyName} selecting={props.selecting} onSelect={props.onSelect} />
            </View>
          ) : sticker ? (
            <Pressable testID={`sticker-${sticker.seq}`} onPress={isPending(item) ? undefined : () => (props.selecting ? props.onSelect?.(sticker.seq) : playback.stopped ? playback.replay() : showStickerOptions(props.jwt!, sticker, mine))} className="self-start">
              <StickerArt playback={playback} url={sticker.media!.url!} side={FLAT_STICKER} recyclingKey={sticker.clientKey} />
              <StickerSoundOverlay sound={stickerSound} hidden={props.selecting} />
            </Pressable>
          ) : (
            <MessageMedia item={item} mine={false} flat selecting={props.selecting} onSelect={props.onSelect} onOpen={props.onOpenMedia} onGifTap={props.jwt && !isPending(item) ? (seq) => showGifOptions({ jwt: props.jwt!, chatId: item.chatId, seq, url: item.media?.url ?? '', onOpen: () => props.onOpenMedia?.(seq) }) : undefined} />
          )}
          {card || sticker ? null : deleted ? (
            <Text testID={`eliminado-${id}`} className="text-[15px] italic text-on-surface-variant">{TEXTO_ELIMINADO}</Text>
          ) : !isPending(item) && item.card && props.jwt ? (
            <>
              <BotCardView card={item.card} chatId={item.chatId} seq={item.seq} jwt={props.jwt} visitId={item.clientRef?.visitId} clientRef={item.clientRef} />
              {cardAlbum ? <BotFilesAlbum seq={item.seq} files={cardAlbum} caption={botFileCaption(isPending(item) ? undefined : item.card)} /> : null}
            </>
          ) : !isPending(item) && item.files?.length ? (
            <BotFilesAlbum seq={item.seq} files={item.files} />
          ) : sharedLocationOf(item) ? (
            <LocationCard location={sharedLocationOf(item)!} mine={mine} live={props.jwt && !isPending(item) ? { jwt: props.jwt, chatId: item.chatId, seq: item.seq } : undefined} selecting={props.selecting} onSelect={select} />
          ) : sharedContactOf(item) && props.jwt ? (
            <ContactCard contact={sharedContactOf(item)!} mine={false} jwt={props.jwt} myUserId={props.myUserId} />
          ) : item.body ? (
            <>
              {props.linkPreview && props.jwt && !isPending(item) && !item.media && primerEnlace(item.body) ? <LinkPreviewCard url={primerEnlace(item.body)!} jwt={props.jwt} mine={false} chatId={item.chatId} /> : null}
              <Text className="text-on-surface" style={{ fontSize: font.size, lineHeight: font.line }}>
                <TextoDelMensaje texto={item.body} menciones={isPending(item) ? undefined : item.menciones} nombres={props.names} yo={props.myUserId} enBurbujaPropia={false} id={isPending(item) ? item.clientKey : `${item.chatId}:${item.seq}`} />
              </Text>
            </>
          ) : null}
          {/* Under a header the time is up there; a grouped one only shows what changed (edited, still going, failed). */}
          {grouped && (meta.editado || meta.entrega === 'pending' || meta.destacado) ? (
            <View className="mt-0.5 flex-row">
              <MetaDeMensaje {...meta} />
            </View>
          ) : null}
          </View>
          {isPending(item) || deleted ? null : <BotMarkPills seq={item.seq} marks={item.botMarks} mine={false} />}
          {failed ? (
            <View testID={`fallo-${id}`} className="mt-1 min-h-[28px] flex-row items-center gap-1">
              <CircleAlert size={13} color={colors.error} />
              <Text className="text-[11px] text-error">No se envió · Toca para reintentar</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    </DeslizarParaResponder>
  );
}

export const FlatMessageRow = memo(FlatRow);

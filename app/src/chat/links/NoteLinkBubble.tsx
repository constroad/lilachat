import { createContext, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Folder, FolderX, RotateCw } from 'lucide-react-native';
import { linkMetaOf, linkTitleOf, primerEnlace, wordsBesideLink, type LinkCard } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { useAvailableWidth } from '../../ui/availableWidth';
import { MetaDeMensaje } from '../MetaDeMensaje';
import { hasBotCard, isPending, type Row } from '../rowKinds';
import { bubbleTakesWholeRow } from '../burbuja';
import { LinkPreviewCard } from '../LinkPreviewCard';
import { LinkCover } from './LinkCardParts';

/** What a bubble of a notes chat with sorted links needs from the chat (José 18/11). `null`: any other chat. */
export type NoteLinksBubble = {
  categoryName: (categoryId: string | null | undefined) => string;
  onMove: (seq: number) => void;
  onRetry: (seq: number) => void;
  onOpen: (url: string) => void;
};
export const NoteLinksContext = createContext<NoteLinksBubble | null>(null);

/** The card in the chat (prototype `.lc`, dp): as wide as the prototype's, less where the chat is narrower. */
const CARD_WIDTH = 272;
const COVER_HEIGHT = 150;
const CENTER_PLAY = { size: 52, centered: true };
/** The chat list's side gutter (`ListaDeMensajes` contentContainerStyle), both sides. */
const LIST_GUTTERS = 24;
/** The text that came with a link keeps a bubble's width (`BubbleColumn`). */
const TEXT_SHARE = 0.8;
const FOLDER = 18;

/** The stored card of a message that reads as one: the chat has categories and the server saw a link in it. */
export function useStoredNoteLink(item: Row): LinkCard | null {
  const notes = useContext(NoteLinksContext);
  return notes && !isPending(item) && !item.media && !item.deletedAt && item.body ? item.link ?? null : null;
}

/** The column that holds a bubble: up to 80 % of the row, or all of it for a stored link or a bot's card (QA 15/12). */
export function BubbleColumn({ item, mine, children }: { item: Row; mine: boolean; children: ReactNode }) {
  const wide = bubbleTakesWholeRow({ storedNoteLink: useStoredNoteLink(item) !== null, botCard: hasBotCard(item) });
  return <View className={`${wide ? 'max-w-full' : 'max-w-[80%]'} ${mine ? 'items-end' : 'items-start'}`}>{children}</View>;
}

type Props = {
  item: Row;
  jwt?: string;
  mine: boolean;
  /** The generic card of a link (off in a secret chat). */
  withPreview: boolean;
  meta: ComponentProps<typeof MetaDeMensaje>;
  /** Who wrote it in a group, what it answers, «Reenviado»: over the card, as over any bubble's text. */
  heading: ReactNode;
  /** The corners of this message's bubble, for the text that came with the link. */
  corners: ComponentProps<typeof View>['style'];
  /** The text with its time, as every bubble draws it. */
  children: ReactNode;
};

/**
 * The text part of a bubble. In a chat with sorted links a link is its stored card, with no bubble behind (José
 * 16/12, prototype out_o9/v8), and a bare shared URL is not repeated under it; words that came with the link
 * go in their own bubble below. Elsewhere, the usual preview fetched by URL.
 */
export function LinkAwareBody({ item, jwt, mine, withPreview, meta, heading, corners, children }: Props) {
  const notes = useContext(NoteLinksContext);
  const link = useStoredNoteLink(item);
  const room = useAvailableWidth();
  if (notes && link && !isPending(item)) {
    const linkOnly = !wordsBesideLink(item.body).text;
    return (
      <View className={`gap-1 ${mine ? 'items-end' : 'items-start'}`}>
        <StoredLinkCard seq={item.seq} link={link} notes={notes} heading={heading} width={Math.min(CARD_WIDTH, room - LIST_GUTTERS)} meta={linkOnly ? meta : undefined} />
        {linkOnly ? null : <View style={[corners, { maxWidth: Math.round((room - LIST_GUTTERS) * TEXT_SHARE) }]} className={`overflow-hidden ${mine ? 'bg-burbuja-propia' : 'bg-burbuja-ajena'}`}>{children}</View>}
      </View>
    );
  }
  const url = withPreview && jwt && !isPending(item) && !item.media ? primerEnlace(item.body) : null;
  return (
    <>
      {url && jwt ? <LinkPreviewCard url={url} jwt={jwt} mine={mine} chatId={isPending(item) ? undefined : item.chatId} /> : null}
      {children}
    </>
  );
}

type CardProps = { seq: number; link: LinkCard; notes: NoteLinksBubble; heading: ReactNode; width: number; /** The time, when the message is only its link. */ meta?: Props['meta'] };

/** Cover, what the post says, network and author; under it, its category (it opens «Mover a») and the time. */
function StoredLinkCard({ seq, link, notes, heading, width, meta }: CardProps) {
  const colors = useColores();
  const Icon = link.categoryId ? Folder : FolderX;
  return (
    <View style={{ width }} className="overflow-hidden rounded-[22px] bg-surface">
      {heading}
      <Pressable testID={`tarjeta-enlace-${seq}`} accessibilityRole="link" onPress={() => notes.onOpen(link.url)}>
        <LinkCover link={link} width="100%" height={COVER_HEIGHT} play={CENTER_PLAY} />
        <View className="px-3.5 pb-0.5 pt-[11px]">
          <Text numberOfLines={2} className="text-[15px] font-bold leading-5 text-on-surface">{linkTitleOf(link)}</Text>
          <Text numberOfLines={1} className="mt-[3px] text-[13px] text-on-surface-variant">{linkMetaOf(link)}</Text>
        </View>
      </Pressable>
      <View className="min-h-[44px] flex-row items-center justify-between gap-2 pl-2 pr-3.5">
        <Pressable testID={`categoria-enlace-${seq}`} accessibilityRole="button" accessibilityLabel={`Categoría: ${notes.categoryName(link.categoryId)}. Mover a otra`} onPress={() => notes.onMove(seq)} className="min-h-[44px] min-w-0 shrink flex-row items-center gap-1.5 px-1.5">
          <Icon size={FOLDER} color={colors.primary} />
          <Text numberOfLines={1} className="shrink text-[13px] font-bold text-primary">{notes.categoryName(link.categoryId)}</Text>
        </Pressable>
        {link.status === 'unreadable' ? <RetryButton seq={seq} notes={notes} /> : null}
        {meta ? <MetaDeMensaje {...meta} onCard /> : null}
      </View>
    </View>
  );
}

/** The server reads the link again and the new card arrives by socket. */
function RetryButton({ seq, notes }: { seq: number; notes: NoteLinksBubble }) {
  const colors = useColores();
  const [asked, setAsked] = useState(false);
  return (
    <Pressable
      testID={`reintentar-enlace-${seq}`}
      accessibilityRole="button"
      disabled={asked}
      onPress={() => {
        setAsked(true);
        notes.onRetry(seq);
      }}
      className={`min-h-[44px] flex-row items-center gap-1 ${asked ? 'opacity-50' : ''}`}
    >
      <RotateCw size={14} color={colors['on-surface-variant']} />
      <Text className="text-[13px] font-semibold text-on-surface-variant">{asked ? 'Leyendo…' : 'Reintentar'}</Text>
    </Pressable>
  );
}

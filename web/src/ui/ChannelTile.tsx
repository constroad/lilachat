import { Building2, Hash, Lock } from 'lucide-react';
import { channelToneOf } from '@lilachat/shared';
import { AVATAR_TONE_BACKGROUND } from './Avatar';

/** The list's 44 tile, the chat header's 40 (One UI batch 2, prototype `chatHeader`: radius 14), or the 92 of the info's head: the same glyph in all, as drawn. */
const TILE = { list: 'grid h-11 w-11 shrink-0 place-items-center rounded-[15px]', header: 'grid h-10 w-10 shrink-0 place-items-center rounded-[14px]', info: 'grid h-[92px] w-[92px] shrink-0 place-items-center rounded-[30px]' } as const;
type TileSize = keyof typeof TILE;
const GLYPH_PX = 20;

/**
 * A channel's picture (One UI redesign, José 15/12, prototype `chatPic`): a
 * rounded square with # (or the lock of a private one) on a tone fixed by its
 * name, the solid avatar tones people wear, with white on them (José 16/12).
 */
export function ChannelTile(props: { name: string | null | undefined; isPrivate?: boolean; size?: TileSize }) {
  const tone = channelToneOf(props.name);
  const Icon = props.isPrivate ? Lock : Hash;
  return (
    <span data-testid="tile-canal" data-tone={tone} aria-hidden className={`${TILE[props.size ?? 'list']} ${AVATAR_TONE_BACKGROUND[tone]} text-on-avatar`}>
      <Icon size={GLYPH_PX} strokeWidth={2.2} />
    </span>
  );
}

/** A client's channel: the same tile in ink, the building in the surface's color (black in light, light in dark). */
export function ClientTile(props: { size?: TileSize } = {}) {
  return (
    <span data-testid="tile-cliente" aria-hidden className={`${TILE[props.size ?? 'list']} bg-on-surface text-surface`}>
      <Building2 size={GLYPH_PX} />
    </span>
  );
}

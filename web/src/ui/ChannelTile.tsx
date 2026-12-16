import { Building2, Hash, Lock } from 'lucide-react';
import { channelToneOf, type AvatarTone } from '@lilachat/shared';

/** Tailwind only sees literal classes: one per tone. */
const TONE_BACKGROUND: Record<AvatarTone, string> = {
  'avatar-1': 'bg-avatar-1',
  'avatar-2': 'bg-avatar-2',
  'avatar-3': 'bg-avatar-3',
  'avatar-4': 'bg-avatar-4',
  'avatar-5': 'bg-avatar-5',
};
/** The list's 44 tile, or the chat header's 40 (One UI batch 2, prototype `chatHeader`: radius 14). */
const TILE = { list: 'grid h-11 w-11 shrink-0 place-items-center rounded-[15px]', header: 'grid h-10 w-10 shrink-0 place-items-center rounded-[14px]' } as const;
type TileSize = keyof typeof TILE;
const GLYPH_PX = 20;

/**
 * A channel's picture (One UI redesign, José 15/12, prototype `chatPic`): a
 * rounded square with # (or the lock of a private one) on a tone fixed by its
 * name, the APK's avatar tones with the same ink people wear on them.
 */
export function ChannelTile(props: { name: string | null | undefined; isPrivate?: boolean; size?: TileSize }) {
  const tone = channelToneOf(props.name);
  const Icon = props.isPrivate ? Lock : Hash;
  return (
    <span data-testid="tile-canal" data-tone={tone} aria-hidden className={`${TILE[props.size ?? 'list']} ${TONE_BACKGROUND[tone]} text-primary`}>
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

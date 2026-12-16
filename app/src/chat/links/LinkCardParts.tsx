import { memo, useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { GalleryHorizontal, Link2, LockKeyhole, Play } from 'lucide-react-native';
import { linkPlays, type LinkCard } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { placeholderKindOf } from './linkView';

const COVER_ICON = 22;
const PLACEHOLDER = { play: Play, post: GalleryHorizontal, page: Link2, locked: LockKeyhole } as const;

type CoverProps = { link: LinkCard; width: number | '100%'; height: number; radius?: number; /** The play's circle (dp), at the corner of a row or in the middle of a card; none on a small one. */ play?: { size: number; centered?: boolean } };

/**
 * The cover of a saved link (prototype `.cv`): its image, cached on disk and recycled by URL, or a flat square
 * with what it is when it has none or it does not load.
 */
export const LinkCover = memo(function LinkCover({ link, width, height, radius = 0, play }: CoverProps) {
  const colors = useColores();
  const [broken, setBroken] = useState(false);
  const kind = placeholderKindOf(link);
  const image = !broken && kind !== 'locked' ? link.imageUrl : undefined;
  const Icon = PLACEHOLDER[kind];
  return (
    <View style={{ width, height, borderRadius: radius }} className="items-center justify-center overflow-hidden bg-outline/15">
      {image ? (
        <Image recyclingKey={image} source={{ uri: image }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" transition={120} onError={() => setBroken(true)} />
      ) : (
        <Icon size={COVER_ICON} color={colors['on-surface-variant']} />
      )}
      {image && play && linkPlays(link) ? (
        <View pointerEvents="none" style={{ width: play.size, height: play.size, ...(play.centered ? {} : { right: 5, bottom: 5 }) }} className="absolute items-center justify-center rounded-full bg-black/50">
          <Play size={play.size / 2} color="white" fill="white" />
        </View>
      ) : null}
    </View>
  );
});

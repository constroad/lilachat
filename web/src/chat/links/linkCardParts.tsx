import { GalleryHorizontal, Link2, LockKeyhole, Play } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { linkPlays, videoEmbedFor, type LinkCard, type VideoEmbed } from '@lilachat/shared';
import { VideoEmbedOverlay } from '../VideoEmbedOverlay';

const COVER_ICON = 22;

function placeholderIconOf(link: LinkCard) {
  if (link.status === 'unreadable') return LockKeyhole;
  if (linkPlays(link)) return Play;
  return link.format === 'post' ? GalleryHorizontal : Link2;
}

/**
 * The cover of a saved link (José 16/12, prototype out_o9/v8 `.cv`): its image, or a flat square with what it is
 * when it has none or it breaks. `play`: where a video says it is one.
 */
export function LinkCover({ link, className, play }: { link: LinkCard; className: string; play?: 'corner' | 'center' }) {
  const [broken, setBroken] = useState(false);
  const image = broken || link.status === 'unreadable' ? undefined : link.imageUrl;
  const Icon = placeholderIconOf(link);
  return (
    <span data-testid="miniatura-enlace" className={`relative grid shrink-0 place-items-center overflow-hidden bg-outline/15 text-on-surface-variant ${className}`}>
      {image ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" /> : <Icon size={COVER_ICON} aria-hidden />}
      {image && play && linkPlays(link) ? (
        <span data-testid="enlace-con-video" className={`absolute grid place-items-center rounded-full bg-black/50 text-white ${play === 'corner' ? 'bottom-[5px] right-[5px] h-[22px] w-[22px]' : 'h-[52px] w-[52px]'}`}>
          <Play size={play === 'corner' ? 11 : 26} fill="currentColor" aria-hidden />
        </span>
      ) : null}
    </span>
  );
}

/** Opening a link: a supported video plays over the chat (pending 6); anything else, a new tab. */
export function useLinkPlayer(): { open: (url: string) => void; overlay: ReactNode } {
  const [playing, setPlaying] = useState<{ video: VideoEmbed; url: string } | null>(null);
  const open = useCallback((url: string) => {
    const video = videoEmbedFor(url);
    if (video) setPlaying({ video, url });
    else window.open(url, '_blank', 'noopener,noreferrer');
  }, []);
  const overlay = playing ? <VideoEmbedOverlay video={playing.video} link={playing.url} onClose={() => setPlaying(null)} /> : null;
  return { open, overlay };
}

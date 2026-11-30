import { useRef } from 'react';
import { Play, Video } from 'lucide-react';
import { ADD_UNIT_VIDEO, REMOVE_UNIT_VIDEO, UNIT_VIDEO_CAMERA_TITLE, UNIT_VIDEO_SECONDS, unitVideosOf, unitVideosTitle, type RepeatItem, type UnitVideo, type UnitVideoHandlers } from '@lilachat/shared';
import type { PickerHandle } from '../../../chat/camera/cameraRequests';
import { EvidenceInput } from '../ServiceDriveWeb';

export type WebUnitVideos = UnitVideoHandlers<File>;

/** A video's frame with a play badge; without Portal's thumbnail, the badge alone on a dark tile. */
function VideoThumbWeb({ video, onView, onRemove }: { video: UnitVideo; onView: () => void; onRemove?: () => void }) {
  return (
    <li className="flex w-14 shrink-0 flex-col items-center gap-0.5">
      <button type="button" data-testid={`video-${video.id}`} onClick={onView} aria-label={[video.caption, video.hour].filter(Boolean).join(' · ') || 'Video'} className="relative grid h-14 w-14 place-items-center overflow-hidden rounded-lg bg-black/80">
        {video.thumbUrl ? <img src={video.thumbUrl} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
        <span className="relative grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"><Play size={12} fill="currentColor" /></span>
      </button>
      {onRemove ? <button type="button" data-testid={`quitar-video-${video.id}`} onClick={onRemove} className="text-[11px] font-semibold text-error">{REMOVE_UNIT_VIDEO}</button> : null}
    </li>
  );
}

/**
 * José 30/11: the unit's optional videos under its extra photos, at most five. Lilachat's camera on a
 * device that has one, the file picker otherwise (both by `EvidenceInput`, the house door).
 */
export function UnitVideoStripWeb({ item, videos }: { item: RepeatItem; videos: WebUnitVideos }) {
  const picker = useRef<PickerHandle>(null);
  const found = unitVideosOf(item);
  if (!found) return null;
  const note = videos.noteOf(item.id);
  const busy = Boolean(note && !note.failed);
  return (
    <div data-testid={`videos-${item.id}`} className="flex flex-col gap-1.5 rounded-xl border border-outline/10 bg-background px-2 py-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-[11px] font-bold uppercase tracking-[0.14em] text-on-surface-variant">{unitVideosTitle(found.videos.length)}</p>
        {videos.canAdd && !found.full ? (
          <button type="button" data-testid={`agregar-video-${item.id}`} disabled={busy} onClick={() => picker.current?.click()} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-primary/30 px-2 text-[13px] font-bold text-primary disabled:opacity-50">
            <Video size={14} /> {ADD_UNIT_VIDEO}
          </button>
        ) : null}
      </div>
      {found.videos.length ? (
        <ul className="flex flex-wrap gap-2">
          {found.videos.map((video) => <VideoThumbWeb key={video.id || video.url} video={video} onView={() => videos.view(item, video)} onRemove={videos.canRemove ? () => videos.remove(item, video) : undefined} />)}
        </ul>
      ) : null}
      {note ? <p data-testid={`videos-nota-${item.id}`} role={note.failed ? 'alert' : 'status'} className={`text-xs ${note.failed ? 'text-error' : 'text-on-surface-variant'}`}>{note.text}</p> : null}
      <EvidenceInput ref={picker} testId={`entrada-video-${item.id}`} kind="video" title={UNIT_VIDEO_CAMERA_TITLE} maxSeconds={UNIT_VIDEO_SECONDS} onFile={(file) => (file ? videos.add(item, file) : undefined)} />
    </div>
  );
}

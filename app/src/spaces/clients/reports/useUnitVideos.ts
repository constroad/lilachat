import { useEffect, useRef, useState } from 'react';
import { removableVideoId, REMOVE_UNIT_VIDEO, REMOVE_VIDEO_QUESTION, unitVideosOf, unitVideosWaitingLine, unitVideoViewOf, UNIT_VIDEO_FAILED, type FieldDocument, type PhotoRemoval, type RepeatItem, type UnitVideo, type ViewableFile } from '@lilachat/shared';
import { onFieldJobDone } from '../fieldQueueStore';
import { captureUnitVideo } from '../useDriveUpload';
import { enqueueUnitVideo, useUnitVideosWaiting, type UnitVideoScope } from './unitVideoJobs';
import type { ApkUnitVideos, UnitVideoSource } from './UnitVideoStrip';
import { Alert } from '../../../ui/ask/alert';

type Deps = { scope: UnitVideoScope; report: FieldDocument | null; removePhoto: (photoId: string) => Promise<PhotoRemoval>; reload: () => void; openFile: (file: ViewableFile, siblings: readonly ViewableFile[]) => void };
type Note = { text: string; failed: boolean };
const REMOVAL_REFUSED = 'No se quitó el video';

/** Taking a video out asks first: it goes from the report for everyone. */
function askRemoval(video: UnitVideo, photoId: string, removePhoto: Deps['removePhoto']): void {
  const removeNow = () => void removePhoto(photoId).then((removal) => (removal.ok ? undefined : Alert.alert(REMOVAL_REFUSED, removal.message)));
  Alert.alert(REMOVE_VIDEO_QUESTION, [video.caption, video.hour].filter(Boolean).join(' · '), [{ text: 'Cancelar', style: 'cancel' }, { text: REMOVE_UNIT_VIDEO, style: 'destructive', onPress: removeNow }]);
}

/**
 * The unit videos on the phone (José 30/11): the camera or the gallery, then the field queue (Drive
 * first, then the tie). The document is asked again each time one of this service landed.
 */
export function useUnitVideos({ scope, report, removePhoto, reload, openFile }: Deps): ApkUnitVideos {
  const waiting = useUnitVideosWaiting();
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const reloadNow = useRef(reload);
  reloadNow.current = reload;
  useEffect(() => {
    const stop = onFieldJobDone((job) => {
      if (job.kind === 'unit_video' && job.scope.serviceId === scope.serviceId) reloadNow.current();
    });
    return () => void stop();
  }, [scope.serviceId]);
  const tell = (itemId: string, note: Note | null) => setNotes(({ [itemId]: _gone, ...rest }) => (note ? { ...rest, [itemId]: note } : rest));
  const add = async (item: RepeatItem, from: UnitVideoSource) => {
    const reportId = report?.id;
    if (!reportId) return;
    tell(item.id, null);
    const captured = await captureUnitVideo(from);
    if (!captured) return;
    if ('message' in captured) return tell(item.id, { text: captured.message, failed: true });
    await enqueueUnitVideo(scope, { reportId, unitId: item.id }, captured).catch((error: unknown) => {
      console.warn('unit video: keep', error instanceof Error ? error.name : 'unknown');
      tell(item.id, { text: UNIT_VIDEO_FAILED, failed: true });
    });
  };
  return {
    canAdd: Boolean(report?.id),
    canRemove: report?.status === 'draft',
    add: (item, from) => void add(item, from),
    remove: (_item, video) => {
      const photoId = report ? removableVideoId(report, video) : null;
      if (photoId) askRemoval(video, photoId, removePhoto);
    },
    view: (item, video) => {
      const view = unitVideoViewOf(unitVideosOf(item)?.videos ?? [], video.url);
      if (view) openFile(view.file, view.siblings);
    },
    noteOf: (itemId) => {
      const count = waiting(itemId);
      return count ? { text: unitVideosWaitingLine(count), failed: false } : notes[itemId] ?? null;
    },
  };
}

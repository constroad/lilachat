import { useState } from 'react';
import { removableVideoId, REMOVE_UNIT_VIDEO, REMOVE_VIDEO_QUESTION, unitVideosOf, unitVideoViewOf, UNIT_VIDEO_UPLOADING, type FieldDocument, type PhotoRemoval, type RepeatItem, type ViewableFile } from '@lilachat/shared';
import type { ConfirmRequest } from '../../../ui/useConfirm';
import { addUnitVideo } from '../useDriveUpload';
import type { ServiceAskTarget } from '../useServiceAsk';
import type { WebUnitVideos } from './UnitVideoStripWeb';
import { showNotice } from '../../../ui/showNotice';

/** Where a unit's video goes up: the client's channel and its service. */
export type UnitVideoTarget = { target: ServiceAskTarget; chatId: string; serviceId: string };
type Note = { text: string; failed: boolean };
type Deps = { report: FieldDocument | null; to?: UnitVideoTarget; removePhoto: (photoId: string) => Promise<PhotoRemoval>; reload: () => void; ask: (request: ConfirmRequest) => Promise<boolean>; openFile: (file: ViewableFile, siblings: ViewableFile[]) => void };

/**
 * The unit videos in the browser (José 30/11): one file at a time per unit, «Subiendo video…» until
 * Portal tied it, then the document again. A failure stays under the strip with its words.
 */
export function useUnitVideosWeb({ report, to, removePhoto, reload, ask, openFile }: Deps): WebUnitVideos {
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const tell = (itemId: string, note: Note | null) => setNotes(({ [itemId]: _gone, ...rest }) => (note ? { ...rest, [itemId]: note } : rest));
  const add = async (item: RepeatItem, file: File) => {
    const reportId = report?.id;
    if (!reportId || !to) return;
    tell(item.id, { text: UNIT_VIDEO_UPLOADING, failed: false });
    const added = await addUnitVideo(to, file, { reportId, unitId: item.id });
    tell(item.id, added.ok ? null : { text: added.message, failed: true });
    if (added.ok) reload();
  };
  const remove = async (video: Parameters<WebUnitVideos['remove']>[1]) => {
    const photoId = report ? removableVideoId(report, video) : null;
    if (!photoId || !(await ask({ title: REMOVE_VIDEO_QUESTION, text: [video.caption, video.hour].filter(Boolean).join(' · '), confirmLabel: REMOVE_UNIT_VIDEO }))) return;
    const removal = await removePhoto(photoId);
    if (!removal.ok) showNotice(removal.message);
  };
  return {
    canAdd: Boolean(report?.id && to),
    canRemove: report?.status === 'draft',
    add: (item, file) => void add(item, file),
    remove: (_item, video) => void remove(video),
    view: (item, video) => {
      const view = unitVideoViewOf(unitVideosOf(item)?.videos ?? [], video.url);
      if (view) openFile(view.file, view.siblings);
    },
    noteOf: (itemId) => notes[itemId] ?? null,
  };
}

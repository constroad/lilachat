import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { albumViewOf, finishBlockOf, formKeyOf, photoViewOf, TAKE_ANOTHER_PHOTO, unitAlbumOf, unloadQueueOf, wantsWorkStreets, type ChannelLinks, type DocumentSection, type FieldDocument, type GeoPoint, type PhotoToView, type RepeatItem, type RepeatSection } from '@lilachat/shared';
import { readFieldConditions } from '../../../chat/commands/commandsApi';
import { AppFormDialog } from '../../../chat/commands/AppFormDialog';
import { loadPerfil } from '../../../api';
import { FloatingNotice, useFloatingNotice } from '../../../ui/FloatingNotice';
import { useConfirm } from '../../../ui/useConfirm';
import { usePortalFileViewer } from '../PortalFileViewer';
import type { ServiceAskTarget } from '../useServiceAsk';
import { photoRemovalOf } from './photoRemoval';
import { PlaceStatusWeb } from './PlaceStatusWeb';
import { ReportUnitsWeb } from './ReportUnitsWeb';
import { UnitAlbumDialog } from './UnitAlbumDialog';
import type { useFieldDocument } from './useFieldDocument';
import { useWorkStreets } from './useWorkStreets';
import { useUnitVideosWeb, type UnitVideoTarget } from './useUnitVideosWeb';

/**
 * What the report's page and the units panel beside Portal's editor (José 30/11) share: the unit
 * under review and its send to the group, the unloading order, and the photos opened full size.
 */
export type FieldDocumentState = ReturnType<typeof useFieldDocument>;
type Actions = FieldDocumentState['actions'];

/** José 20/11: the unit on the card and the unloading order; a failed save says so in the notice. */
type UnitsQueue = { selectedId: string | null; select: (itemId: string) => void; reorder: (order: string[]) => void };
function useUnitsQueue(setOrder: Actions['setUnloadOrder'], tell: (message: string) => void): UnitsQueue {
  const [selectedId, select] = useState<string | null>(null);
  const reorder = (order: string[]) => void setOrder(order).then((saved) => (saved.ok ? undefined : tell(saved.message)));
  return { selectedId, select, reorder };
}

/** The unit under review, read from the newest document; and Portal's words once its photos went. */
function useUnitAlbum(items: DocumentSection | undefined) {
  const [itemId, setItemId] = useState<string | null>(null);
  const [notice, setNotice] = useFloatingNotice();
  const item = itemId && items?.kind === 'repeat' ? items.items.find((one) => one.id === itemId) ?? null : null;
  return {
    item,
    notice,
    open: (unit: RepeatItem) => setItemId(unit.id),
    close: () => setItemId(null),
    sent: (message: string) => {
      setItemId(null);
      setNotice(message);
    },
    tell: setNotice,
  };
}

/** The open section (`items`), the review of a unit over it, and the viewer above both. `sendUnitAlbum` reloads the document. */
export function useUnitsFlow(report: FieldDocument | null, items: DocumentSection | undefined, actions: Actions, to?: UnitVideoTarget) {
  const files = usePortalFileViewer();
  const confirm = useConfirm();
  const videos = useUnitVideosWeb({ report, to, removePhoto: actions.removePhoto, reload: actions.reload, ask: confirm.ask, openFile: files.open });
  const album = useUnitAlbum(items);
  const queue = useUnitsQueue(actions.setUnloadOrder, album.tell);
  const block = album.item && items?.kind === 'repeat' ? finishBlockOf(unloadQueueOf(items, report?.unloadOrder), album.item.id) : null;
  const goTo = (itemId: string) => {
    album.close();
    queue.select(itemId);
  };
  const viewAlbumPhoto = (item: RepeatItem, url: string) => {
    const view = albumViewOf(unitAlbumOf(item), url);
    if (view) files.open(view.file, view.siblings);
  };
  const viewPhoto = ({ section, url, path }: PhotoToView) => {
    const view = photoViewOf(section, url);
    if (view) files.open(view.file, view.siblings, { label: TAKE_ANOTHER_PHOTO, onPress: () => actions.openSection(path) }, photoRemovalOf(report, section, actions.removePhoto, confirm.ask));
  };
  const reviewed = album.item;
  const layer = (
    <>
      {reviewed ? <UnitAlbumDialog key={reviewed.id} item={reviewed} onSend={(urls, message) => actions.sendUnitAlbum(reviewed.id, urls, message)} onSent={album.sent} onClose={album.close} onView={(url) => viewAlbumPhoto(reviewed, url)} block={block} onGo={goTo} /> : null}
      {/* Over the review, the viewer goes to the end of the body like the Overlay, or it could sit under it. */}
      {reviewed ? createPortal(files.viewer, window.document.body) : files.viewer}
      {confirm.dialog}
      <FloatingNotice text={album.notice} done testId="aviso-album" />
    </>
  );
  return { viewPhoto, onAlbum: album.open, queue, layer, videos };
}

type UnitsFlow = ReturnType<typeof useUnitsFlow>;

/** The units as the unloading queue; published or not yet saved, the order is not changed. */
export function ReportUnitsLive({ section, report, flow, onOpen }: { section: RepeatSection; report: FieldDocument; flow: UnitsFlow; onOpen: Actions['openSection'] }) {
  const { queue } = flow;
  const onReorder = report.status === 'published' || !report.id ? undefined : queue.reorder;
  return <ReportUnitsWeb section={section} onOpen={onOpen} onView={flow.viewPhoto} onAlbum={flow.onAlbum} order={report.unloadOrder} onReorder={onReorder} selectedId={queue.selectedId} onSelect={queue.select} videos={flow.videos} />;
}

/** A section's form of Portal's app, with the work map's streets and the place's conditions when it asks for them. */
export function ReportSectionFormWeb({ document, target, serviceId, links }: { document: FieldDocumentState; target: ServiceAskTarget; serviceId: string; links?: ChannelLinks }) {
  const { form, actions } = document;
  const streets = useWorkStreets(target.jwt, links, target.clientId, serviceId, wantsWorkStreets(form?.response?.form));
  const conditionsOf = useCallback((point: GeoPoint) => readFieldConditions(target.jwt, point), [target.jwt]);
  if (!form) return null;
  return <AppFormDialog key={formKeyOf(form)} answer={form} personName={loadPerfil()?.name} workStreets={streets} onConditions={conditionsOf} status={<PlaceStatusWeb reading={document.place} />} onSubmit={actions.submit} onUpload={actions.upload} onClose={actions.closeForm} />;
}

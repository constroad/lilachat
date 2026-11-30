import { useCallback, useEffect, useState } from 'react';
import { useOverlayLevel } from '../../../ui/Modal';
import { coveredAbove } from '../../../ui/overlays';
import { readFieldConditions } from '../../../chat/commands/commandsApi';
import { BackHandler, Linking, Pressable, ScrollView, Text, ToastAndroid, View } from 'react-native';
import { AlertTriangle, ChevronLeft, ExternalLink } from 'lucide-react-native';
import { wantsWorkStreets, type ChannelLinks, formKeyOf, isUnitsRepeat, PREVIEW_LABEL, itemsLine, pendingOf, photoViewOf, publishBlockers, publishFooterLine, reportTypeLabel, reportViewOf, sectionBadge, STATUS_BADGE, TAKE_ANOTHER_PHOTO, albumViewOf, finishBlockOf, unitAlbumOf, unloadQueueOf, type RepeatItem, type PhotoToView, type DocumentSection, type FieldDocument, type ReportDraftResult, type SectionPath, type SpaceClientService, type GeoPoint } from '@lilachat/shared';
import { AppFormSheet } from '../../../chat/commands/AppFormSheet';
import { useWorkStreets } from './useWorkStreets';
import { EphemeralAnswers } from '../../../chat/commands/EphemeralAnswers';
import { useColores } from '../../../ui/tema';
import { useFileViewer } from '../useFileViewer';
import { PdfLabel } from '../RecordSheet';
import { useReportPdf } from '../useReportPdf';
import type { ServiceAskTarget } from '../useServiceAsk';
import { ExampleBanner } from './ExampleBanner';
import { PublishSheet } from './PublishSheet';
import { ReportItemsView } from './ReportItemsView';
import { photoRemovalOf } from './photoRemoval';
import { ReportUnitsView } from './ReportUnitsView';
import { Pill, ProgressCard, QueueCard, SectionCard } from './ReportSections';
import { useFieldDocument } from './useFieldDocument';
import { useReportForms } from './useReportForms';
import { PlaceStatus } from './PlaceStatus';
import { UnitAlbumSheet } from './UnitAlbumSheet';
import { FieldQueueStrip } from '../FieldQueueStrip';
import { useUnitVideos } from './useUnitVideos';
import type { ApkUnitVideos } from './UnitVideoStrip';

type Props = { /** Who the person named before creating it (José 06/11). */ responsible?: string; target: ServiceAskTarget; chatId: string; service: SpaceClientService; type: string; /** The draft a row asked to continue. */ reportId?: string; portalUrl?: string; /** The channel's links: the work map's streets for a form that picks one. */ links?: ChannelLinks; onClose: (changed: boolean) => void };

/** Kicker, title and state (design j-02): the type over the service, the pill at the right. */
function ReportHeader({ kicker, title, report, onBack }: { kicker: string; title: string; report: FieldDocument | null; onBack: () => void }) {
  const colors = useColores();
  return (
    <View className="flex-row items-start gap-2">
      <Pressable testID="volver-al-servicio" onPress={onBack} accessibilityLabel="Volver" className="-ml-2 h-11 w-11 items-center justify-center rounded-full">
        <ChevronLeft size={22} color={colors.primary} />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text className="text-[11px] font-bold uppercase tracking-[1.5px] text-primary" numberOfLines={1}>{kicker}</Text>
        <Text className="mt-0.5 text-[20px] font-bold text-on-surface" numberOfLines={2}>{title}</Text>
      </View>
      {report ? <Pill badge={STATUS_BADGE[report.status]} testID="estado-informe" /> : null}
    </View>
  );
}

function DraftFailure({ message, portalUrl, onRetry }: { message: string; portalUrl?: string; onRetry: () => void }) {
  const colors = useColores();
  return (
    <View testID="informe-fallo" className="rounded-2xl border border-outline/15 bg-surface p-4">
      <Text className="text-[15px] font-semibold text-on-surface">{message}</Text>
      <Pressable testID="informe-reintentar" onPress={onRetry} className="mt-3 min-h-[48px] items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
        <Text className="text-[15px] font-semibold text-primary">Reintentar</Text>
      </Pressable>
      {portalUrl ? (
        <Pressable testID="informe-fallo-portal" onPress={() => void Linking.openURL(portalUrl)} className="mt-2 min-h-[44px] flex-row items-center gap-1.5">
          <ExternalLink size={15} color={colors.primary} />
          <Text className="text-[14px] font-semibold text-primary">Abrir el servicio en el Portal</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One card per section; a repeat (the tramos) opens its own list. Published, nothing opens. */
function HubCards({ report, onOpen, onOpenItems }: { report: FieldDocument; onOpen: (path: SectionPath) => void; onOpenItems: (sectionId: string) => void }) {
  const locked = report.status === 'published';
  const cardOf = (section: DocumentSection) => {
    const badge = sectionBadge(section.state, section.required, pendingOf(section));
    const open = section.enabled && !locked;
    if (section.kind === 'repeat') {
      const first = section.items[0];
      return <SectionCard key={section.id} testID={`seccion-${section.id}`} title={section.title} badge={badge} state={section.state} summary={[itemsLine(section), ...(first?.summary ?? [])]} results={section.results.length ? section.results : first?.results ?? []} onPress={open ? () => onOpenItems(section.id) : undefined} />;
    }
    return <SectionCard key={section.id} testID={`seccion-${section.id}`} title={section.title} badge={badge} state={section.state} summary={section.summary} results={section.results} onPress={open ? () => onOpen({ sectionId: section.id, itemId: null, key: section.id }) : undefined} />;
  };
  return <>{report.sections.map(cardOf)}</>;
}

/** Under the cards: what still blocks «Publicar» and the button, or the PDF once published (design j-04). */
function ReportFooter({ report, blocker, asking, onPublish, onPdf, onPreview, onDone }: { report: FieldDocument; blocker?: string; asking: boolean; onPublish: () => void; onPdf: () => void; onPreview: () => void; onDone: () => void }) {
  const colors = useColores();
  if (report.status === 'published') {
    return (
      <View testID="informe-publicado" className="gap-2 border-t border-outline/10 px-4 pb-4 pt-3">
        <Text className="text-center text-[11px] font-bold uppercase tracking-[1.5px] text-primary">Informe publicado</Text>
        <Text className="text-center text-[14px] text-on-surface-variant">El PDF se genera y llega al canal del cliente.</Text>
        <Pressable testID="ver-pdf-informe" onPress={onPdf} disabled={asking} className={`min-h-[52px] flex-row items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3 ${asking ? 'opacity-60' : ''}`}>
          <PdfLabel asking={asking} label={PREVIEW_LABEL} tone="primary" textClassName="text-[16px] font-semibold text-primary" />
        </Pressable>
        <Pressable testID="volver-informe-listo" onPress={onDone} className="min-h-[52px] items-center justify-center rounded-2xl bg-primary">
          <Text className="text-[16px] font-bold text-on-primary">Volver al servicio</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View className="gap-2 border-t border-outline/10 px-4 pb-4 pt-3">
      {blocker ? (
        <View testID="falta-informe" className="flex-row items-center justify-center gap-2">
          <AlertTriangle size={15} color={colors.primary} />
          <Text className="text-[13px] font-semibold text-on-surface-variant">{blocker}</Text>
        </View>
      ) : null}
      {/* José 07/11: «Ver PDF» beside «Publicar», on one line; José 20/11: a fixed width, so it never overflows. */}
      <View className="flex-row gap-2">
        <Pressable testID="ver-vista-previa" onPress={onPreview} disabled={asking || !report.id} className={`min-h-[52px] w-36 flex-row items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-2 ${asking ? 'opacity-60' : ''}`}>
          <PdfLabel asking={asking} label={PREVIEW_LABEL} tone="primary" textClassName="text-[15px] font-semibold text-primary" />
        </Pressable>
        <Pressable testID="abrir-publicar" onPress={onPublish} className="min-h-[52px] flex-1 items-center justify-center rounded-2xl bg-primary px-3">
          <Text className="text-[16px] font-bold text-on-primary" numberOfLines={1}>{report.publish.label}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** What the screen shows under the header: the loading block, the failure, the tramos or the hub. */
function ReportBody({ draft, report, items, portalUrl, onOpen, onOpenItems, onRetry, onView, onAlbum, queue, videos }: { /** «Terminar unidad» for every member of the channel (José 19/11, again 28/11): no admin flag reaches it. */ onAlbum: (item: RepeatItem) => void; queue: UnitsQueue; videos: ApkUnitVideos; onRetry: () => void; onView: (photo: PhotoToView) => void; draft: ReportDraftResult | null; report: FieldDocument | null; items: DocumentSection | undefined; portalUrl?: string; onOpen: (path: SectionPath) => void; onOpenItems: (sectionId: string) => void }) {
  if (draft === null) return <View testID="informe-cargando" className="h-40 rounded-2xl bg-surface-variant" />;
  if (!draft.ok || !report) return <DraftFailure message={draft.ok ? 'No se pudo abrir el informe' : draft.message} portalUrl={portalUrl} onRetry={onRetry} />;
  if (items?.kind === 'repeat') return isUnitsRepeat(items) ? <ReportUnitsView section={items} onOpen={onOpen} onView={onView} onAlbum={onAlbum} order={report.unloadOrder} onReorder={report.status === 'published' || !report.id ? undefined : queue.reorder} selectedId={queue.selectedId} onSelect={queue.select} videos={videos} /> : <ReportItemsView section={items} onOpen={onOpen} onView={onView} />;
  return (
    <>
      <ProgressCard document={report} />
      <HubCards report={report} onOpen={onOpen} onOpenItems={onOpenItems} />
    </>
  );
}

/** José 20/11: the unit on the card and the unloading order; a failed save says so in a toast. */
type UnitsQueue = { selectedId: string | null; select: (itemId: string) => void; reorder: (order: string[]) => void };
function useUnitsQueue(setOrder: (order: string[]) => Promise<{ ok: true } | { ok: false; message: string }>): UnitsQueue {
  const [selectedId, select] = useState<string | null>(null);
  const reorder = (order: string[]) => void setOrder(order).then((saved) => (saved.ok ? undefined : ToastAndroid.show(saved.message, ToastAndroid.LONG)));
  return { selectedId, select, reorder };
}

/** The state of the screen: the document, the open tramos list, «Publicar» and Android's back. */
function useReportScreen(props: Props) {
  const { target, chatId, service, type, reportId, responsible, onClose } = props;
  const document = useFieldDocument({ spaceId: target.spaceId, clientId: target.clientId, chatId, serviceId: service.id, type, ...(reportId ? { reportId } : {}), ...(responsible ? { responsible } : {}) });
  const forms = useReportForms(target, chatId, service.id, document.actions.reload);
  const [itemsOf, setItemsOf] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const { changed } = document;
  // Inside the tramos, back goes to the hub; in the hub, back closes and the detail asks again if something was saved.
  const back = useCallback(() => (itemsOf ? setItemsOf(null) : onClose(changed)), [itemsOf, onClose, changed]);
  const level = useOverlayLevel();
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      // The preview or the PDF viewer above closes first (audit 15/11).
      if (coveredAbove(level)) return false;
      back();
      return true;
    });
    return () => subscription.remove();
  }, [back, level]);
  return { document, ...reportViewOf(document.draft, itemsOf), forms, publishing, setPublishing, setItemsOf, back };
}

/**
 * A field report filled from the client's channel (José 05/11, designs
 * j-02…j-04): the sections as cards with their state, the tramos in their
 * own list, each section a form of Portal's app, and «Publicar» at the
 * bottom. It takes the detail's place and goes back to it when closed.
 */
export function ReportDocumentScreen(props: Props) {
  const screen = useReportScreen(props);
  const { document, report, items, forms } = screen;
  const { actions, saves, offline } = document;
  const files = useFileViewer();
  const pdf = useReportPdf(props.target, props.service.id, files.open);
  const streets = useWorkStreets(props.target.jwt, props.links, props.target.clientId, props.service.id, wantsWorkStreets(document.form?.response?.form));
  const conditionsOf = useCallback((point: GeoPoint) => readFieldConditions(props.target.jwt, point), [props.target.jwt]);
  const kicker = report ? report.title : reportTypeLabel(props.type);
  const notice = files.notice ?? pdf.message;
  const blockers = report ? publishBlockers(report, saves, offline) : [];
  const publish = () => {
    screen.setPublishing(false);
    if (report) void forms.openPublish(report);
  };
  // The unit under review is read from the newest document: a reload while it is open keeps it current.
  const [albumId, setAlbumId] = useState<string | null>(null);
  const albumItem = albumId && items?.kind === 'repeat' ? items.items.find((one) => one.id === albumId) ?? null : null;
  const queue = useUnitsQueue(actions.setUnloadOrder);
  const block = albumItem && items?.kind === 'repeat' ? finishBlockOf(unloadQueueOf(items, report?.unloadOrder), albumItem.id) : null;
  const goTo = (itemId: string) => {
    setAlbumId(null);
    queue.select(itemId);
  };
  const viewAlbumPhoto = (item: RepeatItem, url: string) => {
    const view = albumViewOf(unitAlbumOf(item), url);
    if (view) files.open(view.file, view.siblings);
  };
  const albumSent = (message: string) => {
    setAlbumId(null);
    ToastAndroid.show(message, ToastAndroid.LONG);
  };
  const viewPhoto = ({ section, url, path }: PhotoToView) => {
    const view = photoViewOf(section, url);
    if (view) files.open(view.file, view.siblings, { label: TAKE_ANOTHER_PHOTO, onPress: () => actions.openSection(path) }, photoRemovalOf(report, section, actions.removePhoto));
  };
  const videos = useUnitVideos({ scope: { spaceId: props.target.spaceId, clientId: props.target.clientId, serviceId: props.service.id, chatId: props.chatId }, report, removePhoto: actions.removePhoto, reload: actions.reload, openFile: files.open });
  return (
    <View className="flex-1">
      <ScrollView keyboardShouldPersistTaps="handled" testID="informe-documento" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }}>
        <ReportHeader kicker={items ? `${kicker} · ${items.title}` : kicker} title={props.service.name} report={report} onBack={screen.back} />
        <QueueCard saves={saves} offline={offline} onFix={(save) => actions.openSection(save.path)} onDiscard={(save) => void actions.discard(save.clientKey)} />
        <EphemeralAnswers answers={forms.answers.answers} onDismiss={forms.answers.dismiss} onOpenForm={forms.answers.showForm} chatId={props.chatId} jwt={props.target.jwt} embedded />
        {report && !items ? <ExampleBanner report={report} serviceId={props.service.id} type={props.type} onFill={actions.fillExamples} /> : null}
        <ReportBody draft={document.draft} report={report} items={items} portalUrl={props.portalUrl} onOpen={actions.openSection} onOpenItems={screen.setItemsOf} onRetry={actions.refresh} onView={viewPhoto} onAlbum={(item) => setAlbumId(item.id)} queue={queue} videos={videos} />
        {items?.kind === 'repeat' && isUnitsRepeat(items) ? <FieldQueueStrip serviceId={props.service.id} /> : null}
        {notice ? <Text className="text-center text-[13px] text-error">{notice}</Text> : null}
      </ScrollView>
      {report && (!items || (items.kind === 'repeat' && isUnitsRepeat(items))) ? <ReportFooter report={report} blocker={publishFooterLine(report, blockers)} asking={pdf.asking} onPublish={() => screen.setPublishing(true)} onPdf={() => void pdf.ask(report.id ?? '', `${report.title} · PDF`)} onPreview={() => void pdf.ask(report.id ?? '', `${report.title} · vista previa`, true)} onDone={() => props.onClose(true)} /> : null}
      <UnitAlbumSheet item={albumItem} onSend={(item, urls, message) => actions.sendUnitAlbum(item.id, urls, message)} onSent={albumSent} onClose={() => setAlbumId(null)} onView={viewAlbumPhoto} block={block} onGo={goTo} />
      {files.viewer}
      {pdf.viewer}
      {report ? <PublishSheet document={report} blockers={blockers} visible={screen.publishing} onClose={() => screen.setPublishing(false)} onPublish={publish} onOpen={(path) => { screen.setPublishing(false); actions.openSection(path); }} /> : null}
      {document.form ? <AppFormSheet key={formKeyOf(document.form)} cameraFirst workStreets={streets} onConditions={conditionsOf} status={<PlaceStatus reading={document.place} />} answer={document.form} onSubmit={actions.submit} onUpload={actions.upload} onClose={actions.closeForm} /> : null}
      {forms.answers.openForm ? (
        <AppFormSheet key={formKeyOf(forms.answers.openForm)} answer={forms.answers.openForm} onSubmit={(values) => forms.answers.submitForm(forms.answers.openForm!, values)} onUpload={(photo, stamp) => forms.answers.uploadPhoto(forms.answers.openForm!.commandId, photo, stamp)} onRefresh={(values) => forms.answers.refreshForm(forms.answers.openForm!, values)} onPreview={(values) => forms.answers.previewForm(forms.answers.openForm!, values)} onClose={() => forms.answers.dismiss(forms.answers.openForm!.commandId)} />
      ) : null}
    </View>
  );
}

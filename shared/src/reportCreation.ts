import type { ServiceDetail } from './serviceDetail.js';
import type { PhotoPhaseRequest } from './photoPhase.js';
import type { WorkProgressRequest } from './workProgressSend.js';
import type { WorkStreetRequest } from './workStreetDraft.js';
import type { WorkStreetEditRequest } from './streetEdit.js';
import type { WorkStreetDeleteRequest } from './workStreetDelete.js';
import type { WorkDeletedRequest, WorkRestoreRequest } from './workDeleted.js';
import type { WorkPendingRequest, WorkResolveRequest } from './workPending.js';
import type { WorkByApproveRequest, WorkUndoRequest } from './workByApprove.js';
import type { WorkProgressPhotoRequest } from './workProgressPhoto.js';
import type { WorkStageEndsRequest, WorkStageProgressRequest, WorkStagesRequest } from './stageEnds.js';
import type { WorkMarkDeleteRequest, WorkMarkMoveRequest, WorkMarkRequest } from './fieldMarks.js';
import type { LayerDeleteRequest, LayerEditRequest } from './workLayerEdit.js';
import type { WorkManualProgressRequest } from './workManualProgress.js';
import type { WorkProgressLinkRequest } from './workProgressLink.js';
import type { WorkImportRequest } from './workImport.js';
import type { WorkProgressPdfRequest } from './workProgressPdf.js';
import type { WorkMapInReportRequest } from './workMapInReport.js';
import type { WorkScopeDeleteRequest, WorkScopeRequest, WorkStageRequest, WorkTagRequest } from './workScopeDraft.js';
import type { ServiceLinkRequest } from './serviceMap.js';
import type { ServiceCroquisRequest } from './serviceCroquis.js';
import type { UnitVideoRequest } from './unitVideos.js';
import { FORMS_LEVEL } from './appForms.js';
import type { EphemeralAnswer } from './botCommands.js';
import type { DriveUploadRequest } from './driveUpload.js';
import { fieldDocumentOf, type DocumentSection, type DocumentStatus, type FieldDocument, type RepeatItem, type RepeatSection, type SectionPath, type SectionResult, type SectionState } from './fieldDocument.js';
import { clientServicePath } from './serviceAsk.js';
import { isObservationType, OBSERVATIONS_OPEN_HERE, observationDocumentOf, type ObservationDocument } from './observations.js';
import type { ObservationLiftRequest, ObservationRegisterRequest } from './observationWrite.js';
import { AREA_TYPE, AREAS_OPEN_HERE, areaDocumentOf, type AreaCreateRequest, type AreaDocument, type AreaEditRequest, type AreaRemoveRequest } from './additionalArea.js';
import { locationMapLink } from './sharedLocation.js';
import { isDraftStatus, type DetailTone } from './serviceDetail.js';
import { isFieldReport } from './clientAccess.js';

/**
 * Creating a field report from the client's channel (José 05/11/2026, spec
 * INFORMES-DESDE-LILACHAT §4.3): the types the picker offers, what the phone
 * asks the server and what the cards say. The APK and the web draw from
 * here. PURE.
 */
export type ReportTypeOption = { code: string; label: string; caption: string; /** Created here; the rest open Portal's public page. */ opensHere: boolean; /** It carries amounts (Portal's `MONEY_REPORT_TYPES`): offered only to whoever sees money. */ money?: true };

/** What the APK fills itself (IAA too since 15/11: photo + tape); the rest open Portal from the APK. */
export const opensInApp = (option: ReportTypeOption): boolean => option.opensHere;

/**
 * The types of Portal's public page (`isFieldReport`), all filled here since 18/11 (José: the old public page's reports
 * in the APK and the phone PWA; Portal ce8591df gave SOL-IMP and APR-ADI their tools). APR-ADI carries amounts: only
 * whoever sees money gets it (`offersReportType`).
 */
export const REPORT_TYPE_OPTIONS: readonly ReportTypeOption[] = [
  { code: 'CTL-IMP', label: 'Control de imprimación', caption: 'Tasa de riego por tramo, con bandejas y fotos', opensHere: true },
  { code: 'IAA', label: 'Área adicional', caption: 'Zonas medidas en obra, siempre con la wincha', opensHere: AREAS_OPEN_HERE },
  { code: 'CTL-PIS', label: 'Control de pista', caption: 'Llegada, temperaturas, escantillón y 4 fotos por volquete', opensHere: true },
  { code: 'CON-CAP', label: 'Conformación de capa', caption: 'Densidad por punto, con GPS y calle solos', opensHere: true },
  { code: 'RCP-CAM', label: 'Recepción de campo', caption: 'Conformidad por calle, con fotos y firma de supervisión', opensHere: true },
  { code: 'REG-OBS', label: 'Registro de observaciones', caption: 'Lo encontrado en obra, con foto, video y ubicación', opensHere: OBSERVATIONS_OPEN_HERE },
  { code: 'LEV-OBS', label: 'Levantamiento de observaciones', caption: 'Correcciones validadas en campo', opensHere: OBSERVATIONS_OPEN_HERE },
  { code: 'FRE-PAV', label: 'Fresado de pavimento', caption: 'Tramos fresados con progresivas, profundidad y fotos', opensHere: true },
  { code: 'SOL-IMP', label: 'Solicitud de imprimación', caption: 'Pedido previo al riego, con firma', opensHere: true },
  { code: 'APR-ADI', label: 'Aprobación de adicional', caption: 'La aprobación del cliente para un trabajo adicional', opensHere: true, money: true },
];

/**
 * Portal's block sheets (José 16/11, Portal 82f9a231): the APK keeps creating only the public page's types; the wide web
 * also creates these, always in Portal's editor (`EMBED_CREATE_TYPES`). Never in the APK's picker nor in a form here.
 * Each label is the one Portal's service list sends (`reportTypeLabel` of its `clientNotices`).
 */
export const EDITOR_REPORT_TYPE_OPTIONS: readonly ReportTypeOption[] = [
  { code: 'ACT-CNF', label: 'Acta de conformidad', caption: 'La conformidad del cliente con lo ejecutado', opensHere: false, money: true },
  { code: 'REC-EXC', label: 'Informe Tecnico Reclamo Excedente', caption: 'Sustento técnico de un reclamo por excedente', opensHere: false, money: true },
  { code: 'MET-RES', label: 'Cuadro Resumen de Metrado', caption: 'Resumen de los metrados del servicio', opensHere: false, money: true },
  { code: 'CAL-PROT', label: 'Protocolo de Control de Calidad', caption: 'Ensayos y controles de calidad de la obra', opensHere: false },
  { code: 'TOP-CMP', label: 'Protocolo topográfico completo', caption: 'Control topográfico completo de la obra', opensHere: false },
  { code: 'INF-ACT', label: 'Actividades realizadas', caption: 'Las actividades del periodo, con sus fotos', opensHere: false },
  { code: 'PNL-FOT', label: 'Panel fotográfico de obra', caption: 'Las fotos de la obra del periodo', opensHere: false },
  { code: 'CONT-SRV', label: 'Contrato de servicio', caption: 'El contrato del servicio con el cliente', opensHere: false, money: true },
  { code: 'DOS-OBR', label: 'Dossier de obra', caption: 'Los entregables de la obra en un solo documento', opensHere: false, money: true },
  // Portal 17/11 (José: «sumarlos al embed»); without billing Portal answers `no_billing` before creating.
  { code: 'VAL-SRV', label: 'Valorización de servicios', caption: 'Lo ejecutado en el periodo, valorizado', opensHere: false, money: true },
  { code: 'LIQ-SRV', label: 'Liquidación final del servicio', caption: 'El cierre de cuentas del servicio', opensHere: false, money: true },
];

const ALL_REPORT_TYPE_OPTIONS: readonly ReportTypeOption[] = [...REPORT_TYPE_OPTIONS, ...EDITOR_REPORT_TYPE_OPTIONS];
const optionOf = (code: string): ReportTypeOption | undefined => ALL_REPORT_TYPE_OPTIONS.find((option) => option.code === code);

/**
 * Whether a type is offered to someone (José 07/11: money only for admins). A money type only to whoever sees money; any
 * other only to whoever lists it in the service, which without money is Portal's public page (`isFieldReport`, as the
 * server's `withoutMoney` filters the reports).
 */
export const offersReportType = (option: ReportTypeOption, seesMoney: boolean): boolean => seesMoney || (!option.money && isFieldReport({ typeLabel: option.label }));

/** The web's picker: the public page's types and, where Portal's editor opens (`inEditor`), its block sheets; each only if offered. */
export const pickerReportTypes = (seesMoney: boolean, inEditor: (code: string) => boolean): ReportTypeOption[] =>
  [...REPORT_TYPE_OPTIONS, ...EDITOR_REPORT_TYPE_OPTIONS.filter((option) => inEditor(option.code))].filter((option) => offersReportType(option, seesMoney));

/** The channel's own picker (the APK, the phone-width web): the public page's types, the approval only with money. */
export const fieldPickerReportTypes = (seesMoney: boolean): ReportTypeOption[] => REPORT_TYPE_OPTIONS.filter((option) => offersReportType(option, seesMoney));

/** The server's lock on creating: a type the picker never offers without money needs money; an unknown one too (it fails closed). */
export const needsMoneyToCreate = (code: string): boolean => {
  const option = optionOf(code);
  return !option || !offersReportType(option, false);
};

/** A draft of a type filled here reopens its document; its row used to offer only the PDF (José 06/11). Anything else keeps its sheet. */
export function draftToContinue(detail: Pick<ServiceDetail, 'reports'>, id: string): { type: string; reportId: string } | null {
  const report = detail.reports.find((one) => one.id === id);
  if (!report || !isDraftStatus(report.status)) return null;
  const option = REPORT_TYPE_OPTIONS.find((one) => one.opensHere && (report.typeLabel === one.label || report.title.startsWith(one.label)));
  return option ? { type: option.code, reportId: report.id } : null;
}

/** Who keeps the report: the «está trabajando…» card names it before Portal answers. */
export const REPORT_KEEPER = 'Portal';
const PERCENT = 100;

/** The type's name for the screen's kicker before Portal answers the document. */
/** Observations and areas have no responsible in Portal's contract: the picker goes straight to the report (§5-ter rule 1). */
export const asksResponsible = (code: string): boolean => !isObservationType(code) && code !== AREA_TYPE;

export const reportTypeLabel = (code: string): string => optionOf(code)?.label ?? code;
export const DRAFT_FAILED = 'No se pudo abrir el informe';

export const reportDraftPath = (spaceId: string, clientId: string, serviceId: string): string => `${clientServicePath(spaceId, clientId, serviceId)}/reports/draft`;
export const reportFormsPath = (spaceId: string, clientId: string, serviceId: string): string => `${clientServicePath(spaceId, clientId, serviceId)}/reports/forms`;
/** CTL-PIS (José 20/11): `PUT { order }`, the unloading order the channel shares. */
export const reportUnloadOrderPath = (spaceId: string, clientId: string, serviceId: string, reportId: string): string => `${clientServicePath(spaceId, clientId, serviceId)}/reports/${reportId}/unload-order`;

export type ReportDraftRequest = { type: string; report_id?: string; /** A window of items past the first (50 units a page): the first goes without it. */ page?: number };
/** Without the id Portal answers the person's own draft of that type, so a lost id is never a second report. */
export const reportDraftRequest = (type: string, reportId: string | null, page = 1): ReportDraftRequest => ({ type, ...(reportId ? { report_id: reportId } : {}), ...(page > 1 ? { page } : {}) });

export type ReportDraftBody = { document?: unknown; error?: string; message?: string };
export type ReportDraftResult = { ok: true; document: FieldDocument } | { ok: false; message: string };

/** `null` body = no network or a refusal without a message. */
export function readReportDraft(body: ReportDraftBody | null): ReportDraftResult {
  const document = body?.document !== undefined ? fieldDocumentOf(body.document) : null;
  return document ? { ok: true, document } : { ok: false, message: body?.message ?? DRAFT_FAILED };
}

export type ObservationDraftResult = { ok: true; document: ObservationDocument } | { ok: false; message: string };

/** The same door for an observation report: Portal's `informe_de_observaciones` answers it (agentes 275fb32). */
export function readObservationDraft(body: ReportDraftBody | null): ObservationDraftResult {
  const document = body?.document !== undefined ? observationDocumentOf(body.document) : null;
  return document ? { ok: true, document } : { ok: false, message: body?.message ?? DRAFT_FAILED };
}

export type AreaDraftResult = { ok: true; document: AreaDocument } | { ok: false; message: string };

/** The additional-area report: Portal's `informe_area_adicional` answers it (José 12/11, option B). */
export function readAreaDraft(body: ReportDraftBody | null): AreaDraftResult {
  const document = body?.document !== undefined ? areaDocumentOf(body.document) : null;
  return document ? { ok: true, document } : { ok: false, message: body?.message ?? DRAFT_FAILED };
}

/** Where and when a photo was taken; the place may be missing, the hour may not (server `placeOf`). */
export type DevicePlace = { lat?: number; lng?: number; /** The GPS accuracy in whole meters, with the point (lilachat 22/12). */ precisionM?: number; at: string };
/** The button under a place field (José, 06/11). */
export const PLACE_BUTTON = { take: 'Usar mi ubicación', taking: 'Buscando tu ubicación…', failed: 'No se pudo leer tu ubicación. Revisa el permiso y el GPS.' };
/** What a place field holds: the same link to the map the service's own place has. */
export const placeFieldValue = ({ lat, lng }: DevicePlace): string | null => (lat === undefined || lng === undefined ? null : locationMapLink({ lat, lng }));
export type SectionFormRequest = { kind: 'section'; type: string; section_id: string; item_id: string | null; key: string; report_id?: string; forms: number; /** The save's own key: Portal tells a photo sent twice from a second one. */ client_key?: string; /** The photo carries Lilachat's stamp: Portal neither stamps nor re-encodes it. */ sello_lilachat?: true } & Partial<DevicePlace>;
export type PublishFormRequest = { kind: 'publish'; report_id: string; forms: number };
export type RemovePhotoRequest = { kind: 'remove_photo'; report_id: string; photo_id: string; forms: number };
/** «Terminar unidad» (José 19/11): the reviewed photos of a unit to the client's group, by Portal's `enviar_fotos_de_unidad`. */
export type UnitAlbumRequest = { kind: 'unit_album'; report_id: string; tramo_id: string; fotos: string[]; /** The group's header; absent when empty, so Portal writes its own. */ mensaje?: string; forms: number };
export type ReportFormRequest = SectionFormRequest | PublishFormRequest | RemovePhotoRequest | UnitAlbumRequest | UnitVideoRequest | DriveUploadRequest | WorkProgressRequest | WorkStreetRequest | WorkStreetEditRequest | WorkStreetDeleteRequest | ServiceLinkRequest | ServiceCroquisRequest | WorkScopeRequest | WorkScopeDeleteRequest | WorkStageRequest | WorkTagRequest | WorkRestoreRequest | WorkDeletedRequest | WorkManualProgressRequest | WorkProgressLinkRequest | WorkImportRequest | WorkProgressPdfRequest | WorkMapInReportRequest | PhotoPhaseRequest | LayerEditRequest | LayerDeleteRequest | WorkPendingRequest | WorkResolveRequest | WorkByApproveRequest | WorkUndoRequest | WorkProgressPhotoRequest | ObservationRegisterRequest | ObservationLiftRequest | AreaCreateRequest | AreaEditRequest | AreaRemoveRequest | WorkStagesRequest | WorkStageEndsRequest | WorkStageProgressRequest | WorkMarkRequest | WorkMarkMoveRequest | WorkMarkDeleteRequest;

/** What `POST …/reports/forms` takes to open a section: its path, the report once it exists, and what this app can draw. */
export function sectionFormRequest(document: FieldDocument, path: SectionPath, place?: DevicePlace | null, clientKey?: string, sealed?: boolean): SectionFormRequest {
  return { kind: 'section', type: document.type, section_id: path.sectionId, item_id: path.itemId, key: path.key, ...(document.id ? { report_id: document.id } : {}), forms: FORMS_LEVEL, ...(place ?? {}), ...(clientKey ? { client_key: clientKey } : {}), ...(sealed ? { sello_lilachat: true as const } : {}) };
}

export const removePhotoRequest = (reportId: string, photoId: string): RemovePhotoRequest => ({ kind: 'remove_photo', report_id: reportId, photo_id: photoId, forms: FORMS_LEVEL });

/** All the reviewed photos in ONE send (Portal 8f5f021d: the card says «N fotos»), with the edited message when it has text. */
export function unitAlbumRequest(reportId: string, tramoId: string, urls: readonly string[], message = ''): UnitAlbumRequest {
  const header = message.trim();
  return { kind: 'unit_album', report_id: reportId, tramo_id: tramoId, fotos: [...urls], ...(header ? { mensaje: header } : {}), forms: FORMS_LEVEL };
}

export const publishFormRequest = (document: FieldDocument): PublishFormRequest | null => (document.id ? { kind: 'publish', report_id: document.id, forms: FORMS_LEVEL } : null);

export type StateBadge = { label: string; tone: DetailTone };
const PENDING_BADGE: StateBadge = { label: 'Pendiente de enviar', tone: 'warn' };
const STATE_BADGES: Record<SectionState, StateBadge> = { done: { label: 'Lista', tone: 'ok' }, partial: { label: 'A medias', tone: 'warn' }, error: { label: 'Error', tone: 'error' }, empty: { label: 'Falta', tone: 'error' } };
const OPTIONAL_BADGE: StateBadge = { label: 'Opcional', tone: 'neutral' };
export const STATUS_BADGE: Record<DocumentStatus, StateBadge> = { draft: { label: 'Borrador', tone: 'warn' }, published: { label: 'Publicado', tone: 'ok' } };

/** The pill of a section card (design j-02): an empty section nobody owes is «Opcional», not «Falta»; one waiting in the queue says so. */
export function sectionBadge(state: SectionState, required: boolean, pending?: string): StateBadge {
  if (pending && state !== 'error') return PENDING_BADGE;
  return state === 'empty' && !required ? OPTIONAL_BADGE : STATE_BADGES[state];
}

export const progressLine = ({ done, total }: { done: number; total: number }): string => `${done} de ${total} ${total === 1 ? 'sección lista' : 'secciones listas'}`;
export const progressPercent = ({ done, total }: { done: number; total: number }): number => (total ? Math.round((done / total) * PERCENT) : 0);

/** «1 tramo», «2 tramos» or none yet, in the repeat's own word. */
export function itemsLine(section: RepeatSection): string {
  const unit = section.itemTitle.toLowerCase();
  const count = section.items.length;
  if (count === 0) return `Sin ${pluralOf(unit)} todavía`;
  return `${count} ${count === 1 ? unit : pluralOf(unit)}`;
}

const TONE_WEIGHT: Record<SectionResult['tone'], number> = { neutral: 0, ok: 1, warn: 2, error: 3 };
const WARN_WEIGHT = TONE_WEIGHT.warn;
const weightOf = (item: RepeatItem): number => Math.max(-1, ...item.results.map((one) => TONE_WEIGHT[one.tone]));
/** Portal's lines of a tramo: «0+000 a 0+100» and «0.45 lt/m² · Dentro de rango». */
const verdictOf = (item: RepeatItem): string | undefined => item.summary.find((line) => line.includes(' · '));
/** «0,18 lt/m² · Riego escaso (mín. 0.7)» → 0.74: how far past its limit, so the worst of one tone is told apart. */
function distanceOf(item: RepeatItem): number {
  const line = verdictOf(item) ?? '';
  const limit = /\((mín|máx)\.\s*(-?\d+(?:[.,]\d+)?)\)/.exec(line);
  const value = /-?\d+(?:[.,]\d+)?/.exec(line);
  if (!limit || !value) return 0;
  const [bound, measured] = [Number(limit[2]!.replace(',', '.')), Number(value[0].replace(',', '.'))];
  if (!bound) return 0;
  return (limit[1] === 'mín' ? bound - measured : measured - bound) / Math.abs(bound);
}
const worseThan = (item: RepeatItem, pick: RepeatItem): boolean => weightOf(item) > weightOf(pick) || (weightOf(item) === weightOf(pick) && distanceOf(item) > distanceOf(pick));
function rangeOf(item: RepeatItem): { from: string; to: string } | null {
  const values = item.sections.find((one) => one.id === 'ubicacion')?.values ?? {};
  const [from, to] = [String(values.progresivaDesde ?? '').trim(), String(values.progresivaHasta ?? '').trim()];
  if (from || to) return { from, to };
  const written = item.summary.find((line) => !line.includes(' · ') && line.includes(' a '))?.split(' a ');
  return written?.length === 2 ? { from: written[0]!.trim(), to: written[1]!.trim() } : null;
}

/**
 * The hub's card of a repeat: how many, the whole range (first «de» to last «hasta») and the worst verdict, with its
 * tramo when there are more (Portal E2E 22/12: the card said only the first tramo, «Dentro de rango», over a
 * «Riego pasado»). What Portal says of all the items wins over any one of them.
 */
export function repeatCardOf(section: RepeatSection): { summary: string[]; results: SectionResult[] } {
  const ranges = section.items.map(rangeOf).filter((one): one is { from: string; to: string } => one !== null);
  const range = ranges.length ? `${ranges[0]!.from} a ${ranges[ranges.length - 1]!.to}`.trim() : null;
  const judged = section.items.filter((item) => verdictOf(item));
  const worst = judged.reduce<RepeatItem | undefined>((pick, item) => (!pick || worseThan(item, pick) ? item : pick), undefined);
  // Two tramos of one street: the number tells them apart.
  const shared = worst ? section.items.filter((item) => item.title === worst.title).length > 1 : false;
  const label = worst && shared ? `${section.itemTitle} ${section.items.indexOf(worst) + 1}` : worst?.title;
  const named = worst && section.items.length > 1 && weightOf(worst) >= WARN_WEIGHT ? `${label}: ` : '';
  const summary = [itemsLine(section), ...(range ? [range] : []), ...(worst ? [`${named}${verdictOf(worst)}`] : [])];
  return { summary, results: section.results.length ? section.results : (worst ?? section.items[0])?.results ?? [] };
}

/**
 * The line under an empty repeat. It names the add button instead of the row
 * («el primer zona» read wrong: the row's word may be feminine). None once a
 * row exists, or when the repeat has nothing to add.
 */
export function emptyItemsHint(section: RepeatSection): string | null {
  if (section.items.length > 0 || section.template.length === 0) return null;
  return `Toca «${section.addLabel}» para empezar.`;
}

/** «tramo» → «tramos», «unidad» → «unidades». */
const pluralOf = (word: string): string => (/[aeiouáéíóú]$/i.test(word) ? `${word}s` : `${word}es`);

/** «Página 2 de 3» over a paged repeat (design j-05); nothing while all the items fit. */
export const pageLine = ({ page }: Pick<RepeatSection, 'page'>): string | null => (page && page.total > 1 ? `Página ${page.current} de ${page.total}` : null);

export const PUBLISH_LABEL = 'Publicar informe';
export type TrackStart = { appName: string; command: string; action: string };
/** What each platform lends: its `track` of app answers and its HTTP call to `reports/forms`. */
export type ReportFormDeps<T> = { track: (start: TrackStart, call: () => Promise<T>) => Promise<boolean>; open: (request: ReportFormRequest) => Promise<T> };

/** «Publicar» as a form of the app, the same on the phone and the web. The sections go through the queue (`reportQueue`). */
export function openPublishForm<T>(deps: ReportFormDeps<T>, report: FieldDocument): Promise<boolean> {
  const request = publishFormRequest(report);
  return request ? deps.track({ appName: REPORT_KEEPER, command: '', action: PUBLISH_LABEL }, () => deps.open(request)) : Promise.resolve(false);
}

/** What the screen draws: the document once it came, and the repeat whose items are open, if any. */
export function reportViewOf(draft: ReportDraftResult | null, itemsOf: string | null): { report: FieldDocument | null; items: DocumentSection | undefined } {
  const report = draft?.ok ? draft.document : null;
  return { report, items: report?.sections.find((section) => section.id === itemsOf) };
}

/** What a report no longer needs on screen: every answered form but the newest. One still running or refused stays. */
export function staleAnswerIds(answers: readonly Pick<EphemeralAnswer, 'commandId' | 'state'>[]): string[] {
  return answers.slice(0, -1).filter((answer) => answer.state === 'answered').map((answer) => answer.commandId);
}

/** The service's liquidation in the same picker (José 28/11: «solamente debería ir un Crear»): a picker-only code, never sent. */
export const SERVICE_REPORT_PICK = 'INF-SERV';
export const SERVICE_REPORT_OPTION: ReportTypeOption = { code: SERVICE_REPORT_PICK, label: 'Informe de servicio', caption: 'La liquidación del servicio, con sus montos', opensHere: true, money: true };

/** «Informe de servicio» first when the space offers it to this person (it carries amounts), then the field types. */
export const withServiceReport = (options: ReportTypeOption[], offered: boolean): ReportTypeOption[] => (offered ? [SERVICE_REPORT_OPTION, ...options] : options);

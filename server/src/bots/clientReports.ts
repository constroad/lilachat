import mongoose, { Types, type Model } from 'mongoose';
import { AREA_TYPE, areaDocumentOf, AREAS_OPEN_HERE, isObservationType, needsMoneyToCreate, observationDocumentOf, OBSERVATIONS_OPEN_HERE, type AreaDocument, type ObservationDocument } from '@lilachat/shared';
import { channelValuesOf, CLIENT_ID, SERVICE_LINK_ACTION, fieldDocumentOf, withoutGroupSend, formLevelOf, photoKindOf, requiresLocation, SECTION_TOOL, sectionAt, sectionFormOf, type AppForm, type CommandOutcome, type FieldDocument, type FormSchema, type SectionPath } from '@lilachat/shared';
import { OUTDATED_FORM_MESSAGE, type CommandError } from './botCommands.js';
import { askAboutService, findAskedService, notFound, type AskOutcome, type AskedService, type NotFound, type ServiceAsk } from './clientFiles.js';
import { BotAppModel, BotCommandRunModel, BotInstallationModel } from './botModels.js';
import { ClientChannelModel } from './botClients.js';
import { workProgressInputOf, workProgressPrepared, type WorkProgressInput } from './workProgressForm.js';
import { photoPhaseInputOf, photoPhasePrepared, type PhotoPhaseContext, type PhotoPhaseInput } from './photoPhaseForm.js';
import { unitAlbumInputOf, unitAlbumPrepared, type UnitAlbumContext, type UnitAlbumInput } from './unitAlbumForm.js';
import { unitVideoInputOf, unitVideoPrepared, type UnitVideoInput } from './unitVideoForm.js';
import { workStreetDeleteInputOf, workStreetDeletePrepared, workStreetInputOf, workStreetPrepared, type StreetContext, type WorkStreetDeleteInput, type WorkStreetInput } from './workStreetForm.js';
import { workManualProgressInputOf, workManualProgressPrepared, type WorkManualProgressInput } from './workManualProgressForm.js';
import { isObservationFormKind, observationFormInputOf, observationFormPrepared, type ObservationFormInput } from './observationForms.js';
import { AREA_FORM_KINDS, areaFormInputOf, areaFormPrepared, isAreaFormKind, type AreaFormInput } from './areaForms.js';
import { withUnloadOrder } from './unloadOrder.js';
import { isWorkMapFormInput, isWorkMapFormKind, workMapFormInputOf, workMapFormPrepared, type WorkMapFormContext, type WorkMapFormInput } from './workMapForms.js';
import { isSiteStageFormInput, isSiteStageFormKind, siteStageFormInputOf, siteStageFormPrepared, type SiteStageFormContext, type SiteStageFormInput } from './siteStageForms.js';
import { isSiteMarkFormInput, isSiteMarkFormKind, siteMarkFormInputOf, siteMarkFormPrepared, type SiteMarkFormContext, type SiteMarkFormInput } from './siteMarkForms.js';

/**
 * A field report filled from the client's channel (José 05/11/2026, spec
 * INFORMES-DESDE-LILACHAT §4.2). Portal answers the document; every section,
 * photo and «Publicar» is then a real form of the app, opened here as a run
 * and sent through the form routes like any other. The door is the same as
 * the Detalle's (`findAskedService`), and the checked service rides beside
 * the answers so agentes holds the border between clients.
 */
export const PUBLISH_TOOL = 'publicar_informe';
/** The report types that open from Lilachat today; Portal's `tipo` enum says the same (SOL-IMP and APR-ADI since 18/11, Portal 638e666f). */
export const OPEN_REPORT_TYPES = ['CTL-IMP', 'CTL-PIS', 'CON-CAP', 'FRE-PAV', 'RCP-CAM', 'SOL-IMP', 'APR-ADI'] as const;
const DRAFT_FAILED = 'No se pudo abrir el informe';
const DRAFT_KEPT_S = 24 * 60 * 60;
const COMMAND_TTL_MS = 15 * 60_000;
const DEFAULT_FORMS_LEVEL = 3;
const TEXT_MAX = 200;

/** Portal's `publicar_informe`: the report is context; the note is the person's confirmation with something to say. */
const PUBLISH_FORM: FormSchema = { type: 'object', properties: { nota: { type: 'string', title: 'Nota para el canal', maxLength: TEXT_MAX } } };

/** Portal's `quitar_foto_de_informe`: everything is context, and the person already confirmed on the phone. */
const REMOVE_PHOTO_TOOL = 'quitar_foto_de_informe';
/** The photo tool that takes the photo's kind (`tipoFoto`). */
const KINDED_PHOTO_TOOL = 'agregar_foto_de_informe';
/** CTL-PIS extra photos: the same keys minus `tipoFoto` (Portal `EXTRA_PHOTO_PROPERTIES`). */
const EXTRA_PHOTO_TOOL = 'agregar_foto_adicional';
/**
 * FRE-PAV and RCP-CAM save through their own tools (Portal 1af15e55): the shared one is near its
 * size cap. They take the section and the row, never `tipo`; their photo tool takes the tramo's moment.
 */
const SITE_PART_SAVE_TOOLS: readonly string[] = ['guardar_seccion_de_fresado', 'guardar_seccion_de_recepcion'];
/** The client's papers (SOL-IMP, APR-ADI) save through their own tool, which also takes the type: its first save creates the report. */
const TYPED_SAVE_TOOLS: readonly string[] = [SECTION_TOOL, 'guardar_seccion_de_acta'];
const PART_PHOTO_TOOL = 'agregar_foto_de_parte';
const STAMPED_PHOTO_TOOLS: readonly string[] = [KINDED_PHOTO_TOOL, EXTRA_PHOTO_TOOL, PART_PHOTO_TOOL];
/** Portal's `subir_al_drive`: its answer is the ticket the phone sends the file with. */
const DRIVE_UPLOAD_TOOL = 'subir_al_drive';
const NOTHING_TO_FILL: FormSchema = { type: 'object', properties: {} };
/** Portal's `crear_enlace_de_servicio` without its service list: the service is the channel's (José 07/11). */
const SERVICE_LINK_FORM: FormSchema = {
  type: 'object',
  properties: {
    dias: { type: 'number', title: 'Días', exclusiveMinimum: 0, maximum: 60, description: 'Cuántos días dura el enlace. Sin esto, 7; como máximo 60.' },
    noExpira: { type: 'boolean', title: 'No expira', default: false, description: 'El enlace queda abierto hasta que lo revoquen en Portal. Ignora los días.' },
  },
};

/** The last document Portal answered, per person and service: the section forms are built from it, never from the phone. */
type ReportDraft = { _id: Types.ObjectId; workspaceId: Types.ObjectId; userId: Types.ObjectId; serviceId: string; type: string; document: FieldDocument; updatedAt: Date };
const draftSchema = new mongoose.Schema<ReportDraft>(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    serviceId: { type: String, required: true },
    type: { type: String, required: true },
    document: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);
draftSchema.index({ workspaceId: 1, userId: 1, serviceId: 1, type: 1 }, { unique: true });
draftSchema.index({ updatedAt: 1 }, { expireAfterSeconds: DRAFT_KEPT_S });
export const ReportDraftModel: Model<ReportDraft> = (mongoose.models.ReportDraft as Model<ReportDraft>) ?? mongoose.model<ReportDraft>('ReportDraft', draftSchema);

/** A member's copy comes without «Enviar al grupo» (José 12/11: WhatsApp only for admins); the kept copy is that one, so its forms lack it too. */
const DRAFT: ServiceAsk<FieldDocument> = { event: 'client.report.draft.requested', parse: fieldDocumentOf, failed: DRAFT_FAILED, gone: 'Este informe ya no está en el Portal.', label: 'Borrador del informe', need: 'services', scrub: withoutGroupSend };
/** The same event for an observation report: agentes sends it to `informe_de_observaciones` (275fb32). Nothing is kept: no section form is built from it. */
/** A type with amounts (APR-ADI) opens only for whoever sees money: a member gets the 404 of `/billing`. */
const DRAFT_WITH_MONEY: ServiceAsk<FieldDocument> = { ...DRAFT, need: 'money' };
const OBSERVATIONS: ServiceAsk<ObservationDocument> = { event: DRAFT.event, parse: observationDocumentOf, failed: DRAFT_FAILED, gone: DRAFT.gone, label: 'Informe de observaciones', need: 'services' };
const opensObservations = (type: unknown): boolean => OBSERVATIONS_OPEN_HERE && isObservationType(type);
/** The additional-area report (José 12/11): agentes sends IAA to `informe_area_adicional`. Nothing is kept either. */
const AREAS: ServiceAsk<AreaDocument> = { event: DRAFT.event, parse: areaDocumentOf, failed: DRAFT_FAILED, gone: DRAFT.gone, label: 'Informe de área adicional', need: 'services' };
const opensAreas = (type: unknown): boolean => AREAS_OPEN_HERE && type === AREA_TYPE;
const fail = (status: CommandError['status'], error: string, message: string): CommandError => ({ status, error, message });
const text = (value: unknown, max = TEXT_MAX): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const isOpenType = (value: unknown): value is (typeof OPEN_REPORT_TYPES)[number] => OPEN_REPORT_TYPES.includes(value as (typeof OPEN_REPORT_TYPES)[number]);

/** The document of a report, or the empty one for a new report of that type; kept for the forms that follow. */
export async function clientReportDraft(workspaceId: string, clientId: string, serviceId: string, userId: Types.ObjectId, input: unknown): Promise<AskOutcome<FieldDocument | ObservationDocument | AreaDocument> | NotFound | CommandError> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const reportId = text(body.report_id, 64);
  if (reportId && !CLIENT_ID.test(reportId)) return fail(400, 'invalid_request', 'Ese tipo de informe no se crea desde Obrix.');
  if (opensObservations(body.type)) return askAboutService(OBSERVATIONS, workspaceId, clientId, serviceId, userId, { type: String(body.type), ...(reportId ? { report_id: reportId } : {}) });
  if (opensAreas(body.type)) return askAboutService(AREAS, workspaceId, clientId, serviceId, userId, { type: AREA_TYPE, ...(reportId ? { report_id: reportId } : {}) });
  if (!isOpenType(body.type)) return fail(400, 'invalid_request', 'Ese tipo de informe no se crea desde Obrix.');
  const page = pageOf(body.page);
  if (page === 'invalid') return fail(400, 'invalid_request', 'La página de unidades empieza en 1.');
  const asked = await askAboutService(needsMoneyToCreate(body.type) ? DRAFT_WITH_MONEY : DRAFT, workspaceId, clientId, serviceId, userId, { type: body.type, ...(reportId ? { report_id: reportId } : {}), ...(page ? { page } : {}) });
  if (!('ok' in asked) || !asked.ok) return asked;
  await ReportDraftModel.updateOne({ workspaceId: new Types.ObjectId(workspaceId), userId, serviceId, type: body.type }, { $set: { document: asked.value } }, { upsert: true });
  // José 20/11: a control de pista comes with the unloading order the channel set (`unloadOrder.ts`).
  return { ok: true, value: await withUnloadOrder(workspaceId, serviceId, asked.value) };
}

/**
 * A draft's document as Portal answers it, kept nowhere (José 23/12, «Agregar al informe»): the sheet lists every draft
 * and the server checks the tramo and the room before each add, without touching the copy a report screen works from.
 */
export async function readReportDocument(workspaceId: string, clientId: string, serviceId: string, userId: Types.ObjectId, type: string, reportId: string): Promise<FieldDocument | { message: string }> {
  if (!isOpenType(type) || !CLIENT_ID.test(reportId)) return { message: 'Ese tipo de informe todavía no se llena desde aquí.' };
  const asked = await askAboutService(needsMoneyToCreate(type) ? DRAFT_WITH_MONEY : DRAFT, workspaceId, clientId, serviceId, userId, { type, report_id: reportId });
  if ('error' in asked) return { message: asked.message };
  return asked.ok ? asked.value : { message: asked.message };
}

/** A window of units (50 a page, agentes maps it to `pagina` from the second on): an integer from 1, nothing, or a refusal. */
function pageOf(raw: unknown): number | null | 'invalid' {
  if (raw === undefined || raw === null) return null;
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 ? raw : 'invalid';
}

type Place = { lat?: number; lng?: number; /** The GPS accuracy in whole meters: Portal draws the margin on the pin (lilachat 22/12). */ precisionM?: number; at: string };
type OpenInput =
  | { kind: 'section'; type: string; path: SectionPath; reportId: string | null; tramoId: string | null; place: Place | null; /** The save's own key: Portal tells a photo sent twice from a second one. */ clientKey: string | null; /** The photo carries Lilachat's stamp: Portal neither stamps nor re-encodes it (José 12/11). */ sealed: boolean }
  | { kind: 'publish'; reportId: string }
  | { kind: 'remove_photo'; reportId: string; photoId: string }
  | UnitAlbumInput
  | UnitVideoInput
  | { kind: 'drive_upload' }
  | { kind: 'service_link' }
  | WorkProgressInput
  | WorkManualProgressInput
  | WorkStreetInput
  | WorkStreetDeleteInput
  | PhotoPhaseInput
  | WorkMapFormInput
  | SiteStageFormInput
  | SiteMarkFormInput
  | ObservationFormInput
  | AreaFormInput;

const pathOf = (raw: Record<string, unknown>): SectionPath | null => {
  const sectionId = text(raw.section_id, 64);
  const key = text(raw.key, 64);
  const itemId = raw.item_id === null || raw.item_id === undefined ? null : text(raw.item_id, 64);
  return sectionId && key && itemId !== '' ? { sectionId, itemId, key } : null;
};

/** Where and when a photo was taken; the place may be missing, the hour may not. Off the map is a refusal, not a guess. */
function placeOf(raw: Record<string, unknown>): Place | null | 'invalid' {
  const at = text(raw.at, 40);
  if (!at && raw.lat === undefined && raw.lng === undefined) return null;
  if (!at || Number.isNaN(Date.parse(at))) return 'invalid';
  if (raw.lat === undefined && raw.lng === undefined) return { at };
  const [lat, lng] = [Number(raw.lat), Number(raw.lng)];
  const placed = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const precision = raw.precisionM === undefined ? undefined : Number(raw.precisionM);
  if (precision !== undefined && !(Number.isFinite(precision) && precision >= 0)) return 'invalid';
  return placed ? { lat, lng, at, ...(precision !== undefined ? { precisionM: Math.round(precision) } : {}) } : 'invalid';
}

const removalOf = (reportId: string, photoId: string): OpenInput | null => (reportId && photoId ? { kind: 'remove_photo', reportId, photoId } : null);

/** What the phone asked to open; anything off the contract is a 400 before touching the door. */
function openInputOf(input: unknown): OpenInput | null {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  if (raw.kind === 'drive_upload') return { kind: 'drive_upload' };
  if (raw.kind === 'service_link') return { kind: 'service_link' };
  if (raw.kind === 'work_progress') return workProgressInputOf(raw);
  if (raw.kind === 'work_manual_progress') return workManualProgressInputOf(raw);
  if (raw.kind === 'work_street') return workStreetInputOf(raw);
  if (raw.kind === 'work_street_delete') return workStreetDeleteInputOf(raw);
  if (raw.kind === 'photo_phase') return photoPhaseInputOf(raw);
  if (raw.kind === 'unit_album') return unitAlbumInputOf(raw);
  if (raw.kind === 'unit_video') return unitVideoInputOf(raw);
  if (isWorkMapFormKind(raw.kind)) return workMapFormInputOf(raw);
  if (isSiteStageFormKind(raw.kind)) return siteStageFormInputOf(raw);
  if (isSiteMarkFormKind(raw.kind)) return siteMarkFormInputOf(raw);
  if (isObservationFormKind(raw.kind)) return observationFormInputOf(raw);
  if (isAreaFormKind(raw.kind)) return areaFormInputOf(raw);
  const reportId = text(raw.report_id, 64);
  if (raw.kind === 'publish') return reportId ? { kind: 'publish', reportId } : null;
  if (raw.kind === 'remove_photo') return removalOf(reportId, text(raw.photo_id, 64));
  const path = raw.kind === 'section' ? pathOf(raw) : null;
  const place = placeOf(raw);
  if (!path || !isOpenType(raw.type) || place === 'invalid') return null;
  const tramoId = text(raw.tramo_id, 64);
  const clientKey = text(raw.client_key, 64);
  return { kind: 'section', type: raw.type, path, reportId: reportId || null, tramoId: tramoId || null, place, clientKey: clientKey || null, sealed: raw.sello_lilachat === true };
}

type Prepared = { form: AppForm; context: Record<string, string | number | boolean | string[]> | StreetContext | WorkMapFormContext | SiteStageFormContext | SiteMarkFormContext | PhotoPhaseContext | UnitAlbumContext };

type PhotoTerms = { reportId: string | null; tramoId: string | null; /** Portal's `seccion` is the form the person filled, not the template entry (`datos` → `unidad` in CTL-PIS; equal in CTL-IMP). */ sectionForm: string; /** The section's `tipoFoto` (CTL-PIS) and whether it refuses a capture without a fix. */ photoKind?: string; requireLocation: boolean };

/** Each tool takes only the keys it declares (agentes refuses the rest): the photo one wants the report, the tramo, the hour, its kind and its key. */
function contextFor(form: AppForm, serviceId: string, input: Extract<OpenInput, { kind: 'section' }>, terms: PhotoTerms): { context: Record<string, string | number | boolean> } | CommandError {
  const { reportId, tramoId, photoKind } = terms;
  const row = { ...(reportId ? { informeId: reportId } : {}), ...(tramoId ? { tramoId } : {}) };
  if (TYPED_SAVE_TOOLS.includes(form.id)) return { context: { servicioId: serviceId, tipo: input.type, seccion: terms.sectionForm, ...row } };
  if (SITE_PART_SAVE_TOOLS.includes(form.id)) return { context: { servicioId: serviceId, seccion: terms.sectionForm, ...row } };
  if (!reportId || !tramoId || !input.place) return fail(400, 'invalid_request', 'Una foto necesita el informe, el tramo y la hora de la captura.');
  const { lat, lng, precisionM, at } = input.place;
  const placed = lat !== undefined && lng !== undefined;
  if (terms.requireLocation && !placed) return fail(400, 'invalid_request', 'Esta foto necesita la ubicación del teléfono.');
  return { context: { servicioId: serviceId, informeId: reportId, tramoId, at, ...(placed ? { lat, lng, ...(precisionM !== undefined ? { precisionM } : {}) } : {}), ...kindedPhotoKeys(form, input, photoKind), ...(input.clientKey ? { clientKey: input.clientKey } : {}) } };
}

/**
 * Keys only some photo tools declare, and agentes refuses unknown ones: `tipoFoto` only the fixed-photo
 * tool (José 07/11); `selloLilachat` both photo tools (José 12/11, Portal 448d0c04).
 */
function kindedPhotoKeys(form: AppForm, input: Extract<OpenInput, { kind: 'section' }>, photoKind: string | undefined): Record<string, string | boolean> {
  const sealed: Record<string, boolean> = input.sealed && STAMPED_PHOTO_TOOLS.includes(form.id) ? { selloLilachat: true } : {};
  const kinded = form.id === KINDED_PHOTO_TOOL || form.id === PART_PHOTO_TOOL;
  return { ...(photoKind && kinded ? { tipoFoto: photoKind } : {}), ...sealed };
}

/** The section's form comes from the document Portal answered to THIS person; the report, section and tramo ride as context. */
async function sectionPrepared(workspaceId: string, serviceId: string, userId: Types.ObjectId, input: Extract<OpenInput, { kind: 'section' }>): Promise<Prepared | CommandError> {
  const draft = await ReportDraftModel.findOne({ workspaceId: new Types.ObjectId(workspaceId), userId, serviceId, type: input.type }).lean();
  const form = draft ? sectionFormOf(draft.document, input.path) : null;
  if (!draft || !form) return fail(409, 'draft_not_open', 'Abre el informe de nuevo para seguir llenándolo.');
  const built = contextFor(form, serviceId, input, { reportId: input.reportId ?? draft.document.id, tramoId: input.tramoId ?? input.path.itemId, sectionForm: sectionAt(draft.document, input.path)?.form ?? input.path.key, photoKind: photoKindOf(draft.document, input.path), requireLocation: requiresLocation(draft.document, input.path) });
  return 'error' in built ? built : { form, context: { ...built.context, ...channelValuesOf(draft.document, input.path) } };
}

const isAreaInput = (input: OpenInput): input is Extract<OpenInput, AreaFormInput> => (AREA_FORM_KINDS as readonly string[]).includes(input.kind);

function prepared(workspaceId: string, clientId: string, serviceId: string, userId: Types.ObjectId, input: OpenInput): Promise<Prepared | CommandError> | Prepared {
  if (input.kind === 'section') return sectionPrepared(workspaceId, serviceId, userId, input);
  if (input.kind === 'work_progress') return workProgressPrepared(workspaceId, clientId, serviceId, userId, input);
  if (input.kind === 'work_manual_progress') return workManualProgressPrepared(serviceId, input);
  if (input.kind === 'work_street') return workStreetPrepared(serviceId, input);
  if (input.kind === 'work_street_delete') return workStreetDeletePrepared(serviceId, input);
  if (input.kind === 'photo_phase') return photoPhasePrepared(serviceId, input);
  if (input.kind === 'unit_album') return unitAlbumPrepared(serviceId, input);
  if (input.kind === 'unit_video') return unitVideoPrepared(serviceId, input);
  if (isWorkMapFormInput(input)) return workMapFormPrepared(serviceId, input);
  if (isSiteStageFormInput(input)) return siteStageFormPrepared(serviceId, input);
  if (isSiteMarkFormInput(input)) return siteMarkFormPrepared(serviceId, input);
  if (input.kind === 'observation_register' || input.kind === 'observation_lift') return observationFormPrepared(serviceId, input);
  if (isAreaInput(input)) return areaFormPrepared(serviceId, input);
  if (input.kind === 'service_link') return { form: { id: SERVICE_LINK_ACTION, title: 'Enlace del servicio', submitLabel: 'Crear enlace', schema: SERVICE_LINK_FORM }, context: { servicioId: serviceId } };
  if (input.kind === 'drive_upload') return { form: { id: DRIVE_UPLOAD_TOOL, title: 'Subir al Drive', submitLabel: 'Subir', schema: NOTHING_TO_FILL }, context: { servicioId: serviceId } };
  if (input.kind === 'remove_photo') return { form: { id: REMOVE_PHOTO_TOOL, title: 'Quitar foto', submitLabel: 'Quitar', schema: NOTHING_TO_FILL }, context: { servicioId: serviceId, informeId: input.reportId, fotoId: input.photoId } };
  return { form: { id: PUBLISH_TOOL, title: 'Publicar informe', submitLabel: 'Publicar', schema: PUBLISH_FORM }, context: { servicioId: serviceId, informeId: input.reportId } };
}

/**
 * Opens one of the report's forms as a run of the client's app: the phone then
 * uploads its photo and sends it through `/commands/:id/files` and `/form`
 * like any form. `formsLevel` says what the asker's Lilachat can draw.
 */
export async function openReportForm(workspaceId: string, clientId: string, serviceId: string, userId: Types.ObjectId, input: unknown): Promise<CommandOutcome | CommandError> {
  const open = openInputOf(input);
  if (!open) return fail(400, 'invalid_request', 'Falta qué parte del informe abrir.');
  // José 12/11: WhatsApp to the client's group only for admins; a member gets the 404 of any door it may not open.
  const asked = await findAskedService(workspaceId, clientId, serviceId, userId, 'services');
  if (!asked) return notFound();
  const ready = await prepared(workspaceId, clientId, serviceId, userId, open);
  if ('error' in ready) return ready;
  const formsLevel = typeof (input as { forms?: unknown }).forms === 'number' ? Number((input as { forms: number }).forms) : DEFAULT_FORMS_LEVEL;
  if (formLevelOf(ready.form) > formsLevel) return fail(409, 'outdated_app', OUTDATED_FORM_MESSAGE);
  return createServiceRun(asked, { workspaceId, clientId, serviceId, userId, formsLevel }, ready);
}

type RunWhere = { workspaceId: string; clientId: string; serviceId: string; userId: Types.ObjectId; formsLevel: number };

/** A run of the client's app for one of its services, ready to be sent: the phone's forms, or the server's own («Guardar en el Drive», 22/12). */
export async function createServiceRun(asked: AskedService, where: RunWhere, ready: Pick<Prepared, 'form' | 'context'>): Promise<CommandOutcome | CommandError> {
  const { workspaceId, clientId, serviceId, userId, formsLevel } = where;
  const [installation, app] = await Promise.all([
    BotInstallationModel.findOne({ appId: asked.client.appId, workspaceId: new Types.ObjectId(workspaceId), revokedAt: { $exists: false } }).select('_id').lean(),
    BotAppModel.findById(asked.client.appId).select('name').lean(),
  ]);
  if (!installation || !app) return fail(410, 'app_uninstalled', 'La app ya no está instalada en este espacio.');
  const run = await BotCommandRunModel.create({
    installationId: installation._id, chatId: asked.client.chatId, workspaceId: new Types.ObjectId(workspaceId), userId,
    command: ready.form.id, formsLevel, trigger: 'shortcut', form: ready.form, context: ready.context,
    service: { clientId, serviceId }, expiresAt: new Date(Date.now() + COMMAND_TTL_MS),
  });
  return { commandId: String(run._id), appId: String(app._id), appName: app.name, outcome: 'form', response: { responseType: 'form', form: ready.form } };
}

/**
 * José 07/11, «solo el servicio del canal»: in a client's channel the service link opens here with its
 * service fixed. Agentes used to fill its list by asking Portal for every service of the company as the
 * person, and a field engineer without a Portal account got «Conecta tu cuenta». Elsewhere, null: the app answers.
 */
export async function openChannelServiceLink(userId: Types.ObjectId, chatId: string | undefined, input: { appId: unknown; shortcut: unknown; values?: unknown; forms?: unknown }): Promise<CommandOutcome | CommandError | null> {
  const serviceId = (input.values as { servicioId?: unknown } | undefined)?.servicioId;
  if (input.shortcut !== SERVICE_LINK_ACTION || typeof serviceId !== 'string' || !chatId || !Types.ObjectId.isValid(chatId)) return null;
  const client = await ClientChannelModel.findOne({ chatId: new Types.ObjectId(chatId) }).select('workspaceId appId clientId').lean();
  if (!client || String(client.appId) !== String(input.appId)) return null;
  return openReportForm(String(client.workspaceId), client.clientId, serviceId, userId, { kind: 'service_link', forms: input.forms });
}

export { SECTION_TOOL };

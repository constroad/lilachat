import { CLIENT_ID, UNIT_VIDEO_TOOL, type AppForm, type FormSchema } from '@lilachat/shared';

/**
 * A unit's optional video (José 30/11, Portal 44525ae4): the phone uploaded it to the service's
 * Drive with `subir_al_drive`; `agregar_video_adicional` ties that file to the unit. Nothing to
 * fill: the report, the unit, the video and the capture's hour ride as context, exactly as the
 * tool takes them (Portal's args are strict).
 */
const ID_MAX = 64;
/** Portal's `TEXT_MAX` for the description. */
const DESCRIPTION_MAX = 280;
const MEDIA_ID = /^[\w-]{1,64}$/;
const CONFIRM_ONLY: FormSchema = { type: 'object', properties: {} };

export type UnitVideoInput = { kind: 'unit_video'; reportId: string; tramoId: string; videoId: string; /** The device's hour of the capture; null leaves it to Portal. */ at: string | null; description: string };

const idOf = (raw: unknown): string => (typeof raw === 'string' ? raw.trim() : '');

/** The capture's hour: absent is fine, a word that is not a date is a refusal. */
function atOf(raw: unknown): string | null | 'invalid' {
  if (raw === undefined || raw === null || raw === '') return null;
  return typeof raw === 'string' && !Number.isNaN(Date.parse(raw)) ? raw : 'invalid';
}

function descriptionOf(raw: unknown): string | null {
  if (raw === undefined) return '';
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  return text.length > DESCRIPTION_MAX ? null : text;
}

/** What the phone sends; anything off the contract is a 400 before the door. */
export function unitVideoInputOf(raw: Record<string, unknown>): UnitVideoInput | null {
  const [reportId, tramoId, videoId] = [idOf(raw.report_id), idOf(raw.tramo_id), idOf(raw.video_id)];
  const at = atOf(raw.at);
  const description = descriptionOf(raw.descripcion);
  if (!CLIENT_ID.test(reportId) || reportId.length > ID_MAX || !tramoId || tramoId.length > ID_MAX || !MEDIA_ID.test(videoId)) return null;
  if (at === 'invalid' || description === null) return null;
  return { kind: 'unit_video', reportId, tramoId, videoId, at, description };
}

export const unitVideoPrepared = (serviceId: string, input: UnitVideoInput): { form: AppForm; context: Record<string, string> } => ({
  form: { id: UNIT_VIDEO_TOOL, title: 'Agregar video', submitLabel: 'Agregar', schema: CONFIRM_ONLY },
  context: { servicioId: serviceId, informeId: input.reportId, tramoId: input.tramoId, videoId: input.videoId, ...(input.at ? { at: input.at } : {}), ...(input.description ? { descripcion: input.description } : {}) },
});

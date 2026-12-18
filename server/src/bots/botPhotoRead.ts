import { Types } from 'mongoose';
import { tapeReadingOf, formFields, readingKindOf, stepFormOf, stepsOf, voucherReadingOf, type AppForm, type CommandScope, type PhotoReadKind, type ReadingKind, type VoucherReading } from '@lilachat/shared';
import { callBotWebhook } from './botEvents.js';
import { signedFormFileUrl } from './botFiles.js';
import { FormFileModel, formParty, openRun } from './botForms.js';
import type { CommandError } from './botCommands.js';

/**
 * What the photo of a form says (`photo.read.requested`, agreed with agentes 16/12): a voucher's amount, a tape's
 * centimeters. agentes holds the model and may have it off; anything but a clean reading is `null`, and the person
 * types it as always. Nothing is kept here, nor sent to the product.
 */
export const PHOTO_READ_TIMEOUT_MS = 8000;
const EXPENSE_FORM = 'registrar_gasto';
export type PhotoReading = { reading: { kind: 'voucher'; voucher: VoucherReading } | { kind: 'tape'; levelCm: number } | null };
type Refused = { status: CommandError['status'] | 422; error: string; message: string };

/** What this form's photo can be read as: only the steps that ask for it, so no other form spends a reading. */
function kindFor(form: AppForm): { kind: ReadingKind; limits: { min?: number; max?: number } } | null {
  // The comprobante of an expense said in «Cuenta» (José 18/12) is a voucher, though its form is not by steps.
  if (form.id === EXPENSE_FORM) return formFields(form).some((field) => field.kind === 'photo') ? { kind: 'voucher', limits: {} } : null;
  const preset = stepFormOf(form);
  const step = preset ? stepsOf(preset, formFields(form)).find((one) => readingKindOf(one.look)) : undefined;
  const kind = readingKindOf(step?.look);
  const level = step?.fields.find((field) => field.kind === 'number');
  return kind ? { kind, limits: level?.kind === 'number' ? { min: level.min, max: level.max } : {} } : null;
}

const cleanReading = (asked: NonNullable<ReturnType<typeof kindFor>>, body: unknown): PhotoReading['reading'] => {
  if (asked.kind === 'voucher') {
    const voucher = voucherReadingOf(body);
    return voucher && { kind: 'voucher', voucher };
  }
  const levelCm = tapeReadingOf(body, asked.limits);
  return levelCm === null ? null : { kind: 'tape', levelCm };
};

type Asked = { kind: PhotoReadKind; file: { url: string; mime: string }; user: { id: string } };
/** Asks agentes what a photo says, of a form or of any other screen; `null` when it did not answer in time. */
export async function askPhotoRead(installation: Parameters<typeof callBotWebhook>[0], asked: Asked): Promise<unknown> {
  const { kind, file, user } = asked;
  const reply = await callBotWebhook(installation, 'photo.read.requested', { kind, file, user: { id: user.id } }, PHOTO_READ_TIMEOUT_MS);
  return reply.status !== null && reply.status < 400 ? reply.body : null;
}
/** Only for the log: agentes' own word for it (`unavailable`, `unreadable`…). */
const reasonOf = (body: unknown): string => {
  const reason = (body as { reason?: unknown } | null)?.reason;
  return typeof reason === 'string' ? reason.slice(0, 40) : 'sin respuesta';
};

export async function readFormPhoto(userId: Types.ObjectId, scope: CommandScope, commandId: string, fileId: unknown): Promise<PhotoReading | Refused> {
  const run = await openRun(userId, scope, commandId);
  if ('error' in run) return run;
  const asked = kindFor(run.form!);
  if (!asked) return { status: 409, error: 'nothing_to_read', message: 'La foto de este formulario no se lee.' };
  const file = typeof fileId === 'string' && Types.ObjectId.isValid(fileId) ? await FormFileModel.findOne({ _id: fileId, runId: run._id }).select('_id mime').lean() : null;
  if (!file) return { status: 404, error: 'file_not_found', message: 'Esa foto no es de este formulario.' };
  const party = await formParty(run, commandId);
  if ('error' in party) return party;
  const { installation, user, app } = party;
  const body = await askPhotoRead({ ...installation, webhookUrl: app.webhookUrl }, { kind: asked.kind, file: { url: signedFormFileUrl(String(file._id)), mime: file.mime }, user });
  const reading = cleanReading(asked, body);
  // Never the values: an amount is not for the log.
  console.log(`[forms] foto leída (${asked.kind}): ${reading ? 'sí' : `no (${reasonOf(body)})`}`);
  return { reading };
}

import { Types } from 'mongoose';
import { dipstickReadingOf, formFields, readingKindOf, stepFormOf, stepsOf, voucherReadingOf, type AppForm, type CommandScope, type ReadingKind, type VoucherReading } from '@lilachat/shared';
import { callBotWebhook } from './botEvents.js';
import { signedFormFileUrl } from './botFiles.js';
import { FormFileModel, formParty, openRun } from './botForms.js';
import type { CommandError } from './botCommands.js';

/**
 * What the photo of a form says (`photo.read.requested`, agreed with agentes 16/12): a voucher's amount, a dipstick's
 * centimeters. agentes holds the model and may have it off; anything but a clean reading is `null`, and the person
 * types it as always. Nothing is kept here, nor sent to the product.
 */
export const PHOTO_READ_TIMEOUT_MS = 8000;
export type PhotoReading = { reading: { kind: 'voucher'; voucher: VoucherReading } | { kind: 'dipstick'; levelCm: number } | null };
type Refused = { status: CommandError['status'] | 422; error: string; message: string };

/** What this form's photo can be read as: only the steps that ask for it, so no other form spends a reading. */
function kindFor(form: AppForm): { kind: ReadingKind; limits: { min?: number; max?: number } } | null {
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
  const levelCm = dipstickReadingOf(body, asked.limits);
  return levelCm === null ? null : { kind: 'dipstick', levelCm };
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
  const data = { kind: asked.kind, command_id: commandId, file: { url: signedFormFileUrl(String(file._id)), mime: file.mime }, user };
  const reply = await callBotWebhook({ ...installation, webhookUrl: app.webhookUrl }, 'photo.read.requested', data, PHOTO_READ_TIMEOUT_MS);
  const reading = reply.status !== null && reply.status < 400 ? cleanReading(asked, reply.body) : null;
  // Never the values: an amount is not for the log.
  console.log(`[forms] foto leída (${asked.kind}): ${reading ? 'sí' : `no (${reply.error ?? reply.status})`}`);
  return { reading };
}

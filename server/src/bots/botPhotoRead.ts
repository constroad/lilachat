import { Types } from 'mongoose';
import { expenseReadingOf, mergeReadings, tapeReadingOf, formFields, readingKindOf, stepFormOf, stepsOf, voucherReadingOf, type AppForm, type CommandScope, type PhotoReadKind, type VoucherReading } from '@lilachat/shared';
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
/** A receipt is a phone original or a PDF: agentes gives it 4 s to download and 7.5 to read, and cuts at 12 (agreed 18/12). */
export const EXPENSE_READ_TIMEOUT_MS = 13_000;
/** The expense of a project and the expense of a service (its own Finanzas): both carry a receipt. */
const EXPENSE_FORMS: ReadonlySet<string> = new Set(['registrar_gasto', 'registrar_gasto_de_servicio']);
export type PhotoReading = { reading: { kind: 'voucher'; voucher: VoucherReading } | { kind: 'tape'; levelCm: number } | null };
/** What this form's photo can be read as; an expense's receipt is `expense`, and a transfer slip may come in its place. */
type Asking = { kind: PhotoReadKind; limits: { min?: number; max?: number } };
type Refused = { status: CommandError['status'] | 422; error: string; message: string };

/** What this form's photo can be read as: only the steps that ask for it, so no other form spends a reading. */
function kindFor(form: AppForm): Asking | null {
  // The comprobante of an expense said in «Cuenta» (José 18/12) is an invoice, a boleta or a transfer slip, though its form is not by steps.
  if (EXPENSE_FORMS.has(form.id)) return formFields(form).some((field) => field.kind === 'photo') ? { kind: 'expense', limits: {} } : null;
  const preset = stepFormOf(form);
  const step = preset ? stepsOf(preset, formFields(form)).find((one) => readingKindOf(one.look)) : undefined;
  const kind = readingKindOf(step?.look);
  const level = step?.fields.find((field) => field.kind === 'number');
  return kind ? { kind, limits: level?.kind === 'number' ? { min: level.min, max: level.max } : {} } : null;
}

const cleanReading = (asked: Asking, body: unknown): PhotoReading['reading'] => {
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
  const reply = await callBotWebhook(installation, 'photo.read.requested', { kind, file, user: { id: user.id } }, kind === 'expense' ? EXPENSE_READ_TIMEOUT_MS : PHOTO_READ_TIMEOUT_MS);
  return reply.status !== null && reply.status < 400 ? reply.body : null;
}
/** Only for the log: agentes' own word for it (`unavailable`, `unreadable`…). */
const reasonOf = (body: unknown): string => {
  const reason = (body as { reason?: unknown } | null)?.reason;
  return typeof reason === 'string' ? reason.slice(0, 40) : 'sin respuesta';
};

/**
 * The photo of an expense, asked as a receipt and as a payment voucher at once: an invoice or a boleta is only read by the
 * first (the voucher reader says it is no payment), a transfer slip or a Yape capture only by the second. The receipt wins
 * in what it read; the slip fills the rest (method, operation).
 */
async function readReceipt(door: Parameters<typeof callBotWebhook>[0], asked: Omit<Asked, 'kind'>): Promise<PhotoReading['reading']> {
  const [receipt, slip] = await Promise.all([askPhotoRead(door, { ...asked, kind: 'expense' }), askPhotoRead(door, { ...asked, kind: 'voucher' })]);
  const voucher = mergeReadings(expenseReadingOf(receipt), voucherReadingOf(slip));
  // Never the values: an amount is not for the log.
  console.log(`[forms] comprobante leído: ${voucher ? 'sí' : `no (${reasonOf(receipt)} / ${reasonOf(slip)})`}`);
  return voucher && { kind: 'voucher', voucher };
}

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
  const door = { ...installation, webhookUrl: app.webhookUrl };
  const photo = { file: { url: signedFormFileUrl(String(file._id)), mime: file.mime }, user };
  if (asked.kind === 'expense') return { reading: await readReceipt(door, photo) };
  const body = await askPhotoRead(door, { ...photo, kind: asked.kind });
  const reading = cleanReading(asked, body);
  // Never the values: an amount is not for the log.
  console.log(`[forms] foto leída (${asked.kind}): ${reading ? 'sí' : `no (${reasonOf(body)})`}`);
  return { reading };
}

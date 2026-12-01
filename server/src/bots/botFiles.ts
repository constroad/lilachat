import { createHmac, timingSafeEqual } from 'node:crypto';
import { Types } from 'mongoose';
import { ownMediaBase } from '../mediaDisk.js';
import { resolveJwtSecret } from '../sessions.js';

/**
 * The signed addresses an app reads files by: `https://<host>/api/bots/files/<token>`,
 * valid 15 minutes and on one fixed host (Inframaq allows only that one, against
 * SSRF). Three kinds: a form's photo (its record's id, R160), a chat file sent
 * to the app (`m-` + the message id, pending 90: vouchers, receipts, invoices)
 * and the page 1 of a chat PDF as a JPEG (`t-` + the message id, José 01/12:
 * Portal takes only images as a voucher's photo).
 */
const SIGNED_TTL_MS = 15 * 60_000;
const MESSAGE_PREFIX = 'm-';
const THUMBNAIL_PREFIX = 't-';

export type SignedFile = { kind: 'form' | 'message' | 'thumbnail'; id: string };

const signingKey = () => createHmac('sha256', resolveJwtSecret()).update('lilachat:bot-files').digest();
const signatureOf = (payload: string) => createHmac('sha256', signingKey()).update(payload).digest('base64url');

function signedAddress(ref: string, now: number): string {
  const payload = Buffer.from(`${ref}:${now + SIGNED_TTL_MS}`).toString('base64url');
  return `${ownMediaBase()}/api/bots/files/${payload}.${signatureOf(payload)}`;
}

export const signedFormFileUrl = (fileId: Types.ObjectId | string, now = Date.now()) => signedAddress(String(fileId), now);
export const signedMessageFileUrl = (messageId: Types.ObjectId | string, now = Date.now()) => signedAddress(`${MESSAGE_PREFIX}${messageId}`, now);
export const signedMessageThumbnailUrl = (messageId: Types.ObjectId | string, now = Date.now()) => signedAddress(`${THUMBNAIL_PREFIX}${messageId}`, now);

/** The kind and id a signed ref names; a form's ref is a bare ObjectId, so it never starts with a prefix. */
function refOf(ref: string): SignedFile {
  if (ref.startsWith(MESSAGE_PREFIX)) return { kind: 'message', id: ref.slice(MESSAGE_PREFIX.length) };
  if (ref.startsWith(THUMBNAIL_PREFIX)) return { kind: 'thumbnail', id: ref.slice(THUMBNAIL_PREFIX.length) };
  return { kind: 'form', id: ref };
}

/** What a token points to: 404 for a forged or odd one, 410 once it expired. */
export function verifyFileToken(token: string, now = Date.now()): SignedFile | { status: 404 | 410 } {
  const [payload = '', signature = ''] = token.split('.');
  const expected = signatureOf(payload);
  if (!signature || signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return { status: 404 };
  const [ref = '', expires] = Buffer.from(payload, 'base64url').toString('utf8').split(':');
  const signed = refOf(ref);
  if (!Types.ObjectId.isValid(signed.id)) return { status: 404 };
  if (Number(expires) < now) return { status: 410 };
  return signed;
}

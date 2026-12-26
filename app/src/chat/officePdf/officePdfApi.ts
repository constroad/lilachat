import { officePdfPath } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { jsonCall } from '../../api/jsonCall';

/** The conversion may wait behind others on the server (one at a time): more than a normal request. */
const CONVERT_TIMEOUT_MS = 120_000;
const FAILED = 'No se pudo convertir el documento. Inténtalo de nuevo.';

export type ConvertOutcome = { ok: true } | { ok: false; message: string };

/** `POST /api/chats/:chatId/files/:seq/pdf` (José 25/12): the PDF comes back to the chat as a message, by the socket. */
export async function convertToPdf(params: { jwt: string; chatId: string; seq: number; clientKey: string }): Promise<ConvertOutcome> {
  const result = await jsonCall<{ message?: unknown }>(`${BASE_URL}${officePdfPath(params.chatId, params.seq)}`, params.jwt, { method: 'POST', body: JSON.stringify({ clientKey: params.clientKey }) }, CONVERT_TIMEOUT_MS);
  return result.ok ? { ok: true } : { ok: false, message: result.message ?? FAILED };
}

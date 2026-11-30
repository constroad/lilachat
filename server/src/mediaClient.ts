import { openAsBlob } from 'node:fs';
import jwt from 'jsonwebtoken';
import { buildMediaPath, buildStorageName, UPLOAD_TIMEOUT_MS, type MediaKind } from '@lilachat/shared';
import { MEDIA_PREFIX, ownMediaBase, readOwnMedia } from './mediaDisk.js';

/**
 * Subida al storage de lila. Contrato copiado del código VIVO
 * (`lila-app/src/api/controllers/drive.controller.ts` y sus rutas), no
 * inventado:
 *
 *   POST {LILA}/api/drive/files   multipart: `file` + `path`
 *   Authorization: Bearer <JWT con {companyId}>
 *   201 → { success, data: { url, urlAbsolute, size, thumbnailUrl?, thumbnailStatus, streamUrl? } }
 *
 * **El teléfono nunca sube directo a lila**: subiría con una credencial que
 * viajaría dentro del APK. Sube a Lilachat, y Lilachat —que corre en un
 * servidor— habla con lila. Mismo principio que con constroad-auth.
 */

const COMPANY_ID = 'constroad';

export type UploadedMedia = {
  /** Ruta relativa servida por lila: `/files/companies/…`. */
  url: string;
  thumbnailUrl?: string;
  thumbnailStatus?: string;
  streamUrl?: string;
  sizeBytes: number;
  storageName: string;
  /** A PDF's page count, read when its first page is drawn (José 17/11). */
  pages?: number;
  /** The photo's or video's own shape, read from its thumbnail frame (José via agentes 20/11): without it the chat bubble cropped every bot upload into a square. */
  width?: number;
  height?: number;
};

export type UploadOutcome =
  | { ok: true; media: UploadedMedia }
  | { ok: false; codigo: 'sin_configurar' | 'sin_respuesta' | 'rechazado'; message?: string };

function credentials(): { base: string; secret: string } | null {
  const base = process.env.LILA_SERVER_URL || '';
  const secret = process.env.LILA_APP_JWT_SECRET || '';
  // Fail-closed: sin config, el síntoma del otro lado sería un 401 sin
  // explicación y el paseo para descubrirlo es largo.
  return base && secret ? { base, secret } : null;
}

export type UploadTarget = { chatId: string; fileName: string; mimeType: string; kind: MediaKind };
export type FileUpload = UploadTarget & { filePath: string; sizeBytes: number };

export interface MediaUploader {
  upload(params: UploadTarget & { bytes: Buffer }): Promise<UploadOutcome>;
  /** A file already on disk (a finished resumable upload), streamed: never read whole into memory. */
  uploadFile?(params: FileUpload): Promise<UploadOutcome>;
}

/** lila keeps at most this per file outside its `drive` root (`tus-upload.service.ts`, MAX_ORDERS_BYTES). */
const LILA_CHAT_MAX_BYTES = 100 * 1024 * 1024;

async function sendToLila(params: UploadTarget, file: Blob): Promise<UploadOutcome> {
  const creds = credentials();
  if (!creds) return { ok: false, codigo: 'sin_configurar' };
  const token = jwt.sign({ companyId: COMPANY_ID, userId: 'lilachat', role: 'admin' }, creds.secret, { expiresIn: '10m' });
  const storageName = buildStorageName(params.fileName, params.kind, new Date());
  const form = new FormData();
  form.append('path', buildMediaPath(params.chatId));
  form.append('file', file, storageName);
  try {
    const response = await fetch(`${creds.base}/api/drive/files`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) });
    const payload = (await response.json().catch(() => null)) as { data?: Record<string, unknown>; message?: string } | null;
    if (!response.ok || !payload?.data) return { ok: false, codigo: 'rechazado', message: payload?.message };
    return { ok: true, media: lilaMedia(payload.data, file.size, storageName) };
  } catch {
    // A timeout or the network is NOT a refusal of the file: the caller has to
    // tell them apart, to retry instead of dropping the photo.
    return { ok: false, codigo: 'sin_respuesta' };
  }
}

function lilaMedia(data: Record<string, unknown>, sizeBytes: number, storageName: string): UploadedMedia {
  return {
    url: String(data.url ?? ''),
    thumbnailUrl: typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : undefined,
    thumbnailStatus: typeof data.thumbnailStatus === 'string' ? data.thumbnailStatus : undefined,
    streamUrl: typeof data.streamUrl === 'string' ? data.streamUrl : undefined,
    sizeBytes: Number(data.size ?? sizeBytes),
    storageName,
  };
}

export function buildLilaUploader(): MediaUploader {
  return {
    upload: (params) => sendToLila(params, new Blob([new Uint8Array(params.bytes)], { type: params.mimeType })),
    async uploadFile(params) {
      // Only while our own disk is missing: lila refuses more than this, so it is said here and not after the trip.
      if (params.sizeBytes > LILA_CHAT_MAX_BYTES) return { ok: false, codigo: 'rechazado', message: 'El almacenamiento de respaldo no recibe archivos tan grandes.' };
      return sendToLila(params, await openAsBlob(params.filePath, { type: params.mimeType }));
    },
  };
}

/**
 * URL absoluta para el cliente. lila devuelve la ruta relativa y el host lo
 * pone el server: si se persistiera absoluta, un cambio de hosting dejaría
 * enlaces rotos en todos los mensajes viejos (ya pasó en Portal).
 */
let missingBaseWarned = false;

export function toAbsoluteMediaUrl(relativeUrl: string): string {
  const base = (process.env.LILA_PUBLIC_URL || process.env.LILA_SERVER_URL || '').replace(/\/$/, '');
  if (!relativeUrl) return '';
  if (relativeUrl.startsWith('http')) return relativeUrl;
  // Our own files (pending 82) carry our host; lila's keep lila's, so old messages still load.
  if (relativeUrl.startsWith(MEDIA_PREFIX)) return `${ownMediaBase()}${relativeUrl}`;
  if (!base && !missingBaseWarned) {
    // Sin base, el cliente recibe `/files/…` y NINGUNA imagen carga — un fallo
    // mudo que en el E2E de F3 costó buscar del lado equivocado. Se avisa una
    // vez: no se lanza, porque una miniatura rota no justifica tumbar el chat.
    missingBaseWarned = true;
    console.error('[media] falta LILA_PUBLIC_URL: las imágenes no van a cargar en el cliente');
  }
  return `${base}${relativeUrl}`;
}

const READ_TIMEOUT_MS = 30_000;

/** A chat file's bytes: ours from the disk (pending 82), lila's through the internet; null when it cannot be read. */
export async function readMediaBytes(url: string): Promise<Buffer | null> {
  const own = await readOwnMedia(url);
  if (own) return own;
  const upstream = await fetch(toAbsoluteMediaUrl(url), { signal: AbortSignal.timeout(READ_TIMEOUT_MS) }).catch(() => null);
  return upstream?.ok ? Buffer.from(await upstream.arrayBuffer()) : null;
}

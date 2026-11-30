/**
 * Reglas de los archivos que se mandan por chat. Motor PURO.
 *
 * Vive en `shared/` porque el server y el cliente tienen que decidir LO MISMO:
 * si el cliente aceptara algo que el server rechaza, el usuario ve una subida
 * que avanza y muere al final — el peor momento para enterarse.
 */

export type MediaKind = 'image' | 'video' | 'audio' | 'file';

/**
 * The one ceiling per file a person sends in a chat — photo, video, voice note
 * or document, in an individual chat, a group or a channel alike. App, web and
 * server read THIS number (José 30/11: Aracely's 90 MB video was refused by the
 * old per-kind ceilings, 90 MB for a video, while a picked file should go).
 *
 * The bytes travel in resumable pieces (`resumableUpload.ts`, tus 1.0.0 against
 * `@tus/server`), so no single request comes near Cloudflare's 100 MB body limit;
 * the ceiling is set by the phone's copy and the server's disk, not by HTTP.
 */
export const MAX_UPLOAD_BYTES = 1024 * 1024 * 1024;

/**
 * Upload timeout ceiling (web, app, and the server→lila hop): one shared
 * number instead of three copies. José 20/11: a ~50 MB video showed neither
 * progress nor an error because web had no ceiling at all (hung forever),
 * and the app/server one, 120 s, was too short for a large file on a slow
 * network.
 */
export const UPLOAD_TIMEOUT_MS = 300_000;

/**
 * An upload refused with one of these comes back later, it is not this file's fault: storage down
 * (503), a proxy while the server restarts (502, 504), a slow link (408), a rate limit (429) or a
 * session being renewed (401: a revoked one empties the queue anyway). José 26/11: a cut at the
 * site turned files into «No se envió» for good. Anything else (413, 403, 400) is this file.
 */
const RETRYABLE_UPLOAD_STATUSES: ReadonlySet<number> = new Set([401, 408, 429, 502, 503, 504]);
export const isRetryableUploadStatus = (status: number): boolean => RETRYABLE_UPLOAD_STATUSES.has(status);

export function resolveMediaKind(mimeType: string): MediaKind {
  const mime = String(mimeType ?? '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'file';
}

export type MediaValidation = { ok: true; kind: MediaKind } | { ok: false; reason: string };

/** Whether a file of this size may go up at all; the reason names both sizes. */
export function uploadSizeProblem(sizeBytes: number, maxBytes: number = MAX_UPLOAD_BYTES): string | null {
  const size = Number(sizeBytes);
  if (!Number.isFinite(size) || size <= 0) return 'El archivo está vacío.';
  if (size > maxBytes) return `Ese archivo pesa ${formatBytes(size)} y el máximo por archivo es ${formatBytes(maxBytes)}.`;
  return null;
}

export function validateMedia(params: { mimeType: string; sizeBytes: number }): MediaValidation {
  const problem = uploadSizeProblem(params.sizeBytes);
  return problem ? { ok: false, reason: problem } : { ok: true, kind: resolveMediaKind(params.mimeType) };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unitIndex]}`;
}

/**
 * Dónde vive el archivo dentro del storage de la empresa.
 *
 * **Fuera de la raíz `drive`** a propósito: bajo `drive/` los archivos
 * aparecerían en el explorador del Portal, y el chat privado de alguien no
 * tiene por qué mezclarse con los documentos de la empresa.
 *
 * Una carpeta por chat: hace barato borrar una conversación entera y evita un
 * directorio con decenas de miles de archivos.
 */
export function buildMediaPath(chatId: string): string {
  const safeChatId = String(chatId).replace(/[^a-zA-Z0-9-]/g, '');
  if (!safeChatId) throw new Error('chatId inválido para la ruta de media');
  return `apps/lilachat/${safeChatId}`;
}

/**
 * Nombre con el que se guarda. Se conserva la extensión —es lo que decide con
 * qué app se abre en el teléfono— y se limpia el resto: el nombre lo pone
 * quien sube, así que es input del usuario y no puede llevar rutas.
 */
export function buildStorageName(originalName: string, kind: MediaKind, at: Date): string {
  const clean = String(originalName ?? '')
    .split(/[\\/]/)
    .pop()!
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(-80);
  const extension = clean.includes('.') ? clean.slice(clean.lastIndexOf('.')) : '';
  const stamp = at.toISOString().replace(/[:.]/g, '-');
  return `${kind}-${stamp}${extension || defaultExtension(kind)}`;
}

const defaultExtension = (kind: MediaKind): string =>
  kind === 'image' ? '.jpg' : kind === 'video' ? '.mp4' : '.bin';

/** Lo que se muestra en la lista de chats cuando el último mensaje es media. */
export function mediaPreviewLabel(kind: MediaKind): string {
  return kind === 'image' ? '📷 Foto' : kind === 'video' ? '🎬 Video' : '📎 Archivo';
}

/** Más que esto no es una foto de teléfono: es un dato roto. */
const DIMENSION_MAXIMA = 20_000;

/** Un ancho o alto de foto, o `undefined` si no es un entero razonable (FL9). */
export function dimensionValida(valor: unknown): number | undefined {
  const numero = Math.round(Number(valor));
  return Number.isFinite(numero) && numero > 0 && numero <= DIMENSION_MAXIMA ? numero : undefined;
}

const BURBUJA = { anchoMaximo: 240, altoMaximo: 320, minimo: 120, cuadrado: 220, anchoMinimoNatural: 200 } as const;

/**
 * Where a cropped bubble keeps its picture: a shot from Lilachat's camera carries its stamp at the
 * bottom, and a tall one cropped from the middle lost it (José 13/11: «en el chat no se ve el sello»).
 */
export function bubbleCropAnchor(media: { stamped?: boolean }): 'bottom' | 'center' {
  return media.stamped ? 'bottom' : 'center';
}

/**
 * El tamaño de la burbuja de una foto o un video (FL9): su forma real dentro
 * de 240×320, como WhatsApp, y nunca menos de 120 de lado (una tira de 4000×200
 * sería una línea). Sin dimensiones —los mensajes viejos— el cuadrado de 220.
 *
 * A phone's portrait photo (1080×2340) used to come out 148 wide, a sliver
 * (25/10): when its own shape leaves it under 200, it takes the full 240×320
 * portrait frame and the image is cropped (`contentFit="cover"`), like WhatsApp.
 */
export function tamanoDeBurbuja(media: { width?: number; height?: number }): { ancho: number; alto: number } {
  const { width, height } = media;
  if (!width || !height) return { ancho: BURBUJA.cuadrado, alto: BURBUJA.cuadrado };
  const escala = Math.min(BURBUJA.anchoMaximo / width, BURBUJA.altoMaximo / height);
  const ancho = Math.round(width * escala);
  if (ancho < BURBUJA.anchoMinimoNatural) return { ancho: BURBUJA.anchoMaximo, alto: BURBUJA.altoMaximo };
  return { ancho: Math.max(BURBUJA.minimo, ancho), alto: Math.max(BURBUJA.minimo, Math.round(height * escala)) };
}

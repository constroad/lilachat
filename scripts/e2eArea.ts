/**
 * IAA (José 28/12, «solo deja las líneas y vértices»): Portal's additional-area upload ticket, made up. The zone
 * photo our server stamps and forwards lands WHOLE in `<E2E_OUT_DIR>/iaa/`, with its form fields beside it, so the
 * E2E can look at what Portal would print. Nothing goes to the real Portal (`e2eDispatchFetch.mjs`).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const AREA_UPLOAD_PATH = '/api/public/additional-area-upload/';

let landed = 0;

/** The multipart as Portal reads it: the `file` saved byte for byte, the other fields in a JSON next to it. */
export async function receiveAreaUpload(body: Buffer, contentType: string, outDir: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const form = await new Response(new Uint8Array(body), { headers: { 'content-type': contentType } }).formData().catch(() => null);
  const file = form?.get('file');
  if (!form || !(file instanceof Blob)) return { status: 400, body: { message: 'Sin archivo' } };
  const folder = path.join(outDir, 'iaa');
  mkdirSync(folder, { recursive: true });
  const name = `${++landed}-${file instanceof File ? file.name : 'foto.jpg'}`;
  writeFileSync(path.join(folder, name), Buffer.from(await file.arrayBuffer()));
  const fields = Object.fromEntries([...form.entries()].filter(([key]) => key !== 'file').map(([key, value]) => [key, String(value)]));
  writeFileSync(path.join(folder, `${name}.json`), JSON.stringify({ mime: file.type, bytes: file.size, fields }, null, 2));
  return { status: 201, body: { mediaId: `iaa-${landed}` } };
}

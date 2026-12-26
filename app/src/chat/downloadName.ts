import { nombreDeArchivo, nombreLimpio } from './archivoDescargado';

/**
 * The name a file keeps in the phone's Downloads (José 25/12: «Descargar» must leave
 * `Informe_rendimiento_Aucallama.docx` there, not a storage id). PURE.
 */

/** What a shared folder of Android refuses in a name, on top of what `nombreLimpio` already takes out. */
const REFUSED = /[:*?"<>|]+/g;

/** The extension a type is saved with when the name came without one. */
const EXTENSION_BY_TYPE: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/zip': 'zip',
  'text/csv': 'csv',
  'text/plain': 'txt',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
};

/** The file's own readable name, safe for Downloads, with an extension whenever its type gives one. */
export function downloadNameOf(file: { nombre?: string; mime?: string; cuando: Date; seq: number }): string {
  if (!file.nombre) return nombreDeArchivo({ cuando: file.cuando, mime: file.mime, seq: file.seq });
  const name = nombreLimpio(file.nombre).replace(REFUSED, ' ').replace(/ {2,}/g, ' ').trim() || 'archivo';
  if (/\.[A-Za-z0-9]{1,6}$/.test(name)) return name;
  const extension = EXTENSION_BY_TYPE[(file.mime ?? '').toLowerCase()];
  return extension ? `${name}.${extension}` : name;
}

/** «Informe.docx» taken: «Informe (1).docx», then «(2)»… A second download never writes over the first. */
export function freeNameIn(taken: ReadonlySet<string>, name: string): string {
  if (!taken.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  for (let n = 1; ; n += 1) {
    const candidate = `${stem} (${n})${extension}`;
    if (!taken.has(candidate)) return candidate;
  }
}

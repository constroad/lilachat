import { FORM_PHOTO_MAX_BYTES } from './photoStamp.js';

/** Extras of a form's fields, read apart from `appForms.ts`. PURE. */
export const takesPdf = (accept: unknown): boolean => Array.isArray(accept) && accept.includes('pdf');

/** Why a PDF cannot be picked, said before it goes up; Portal takes the same 10 MB. `size` unknown: the server decides. */
export const pdfProblem = (file: { mime: string; size?: number }): string | null =>
  file.mime === 'application/pdf' && (file.size ?? 0) > FORM_PHOTO_MAX_BYTES ? 'El PDF pesa más de 10 MB. Elige uno más liviano.' : null;

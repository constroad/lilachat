import { FORM_PHOTO_MAX_BYTES } from './photoStamp.js';

/** Extras of a form's fields, read apart from `appForms.ts`. PURE. */
export const takesPdf = (accept: unknown): boolean => Array.isArray(accept) && accept.includes('pdf');

const PDF = 'application/pdf';
/** What a file of a form over the limit is told; Portal takes the same 10 MB. */
export const tooHeavyText = (mime: string): string => (mime === PDF ? 'El PDF pesa más de 10 MB. Elige uno más liviano.' : 'La foto pesa más de 10 MB. Elige una más liviana.');

/** Why a PDF cannot be picked, said before it goes up. `size` unknown: the server says it. */
export const pdfProblem = (file: { mime: string; size?: number }): string | null => (file.mime === PDF && (file.size ?? 0) > FORM_PHOTO_MAX_BYTES ? tooHeavyText(PDF) : null);

/** An answer the place brought: not asked, but the person sees it (where a payment goes). `sub`: whose it is. */
export type KnownAnswer = { name: string; label: string; text: string; sub?: string };

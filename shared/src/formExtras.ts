/** Extras of a form's fields, read apart from `appForms.ts`. PURE. */
export const takesPdf = (accept: unknown): boolean => Array.isArray(accept) && accept.includes('pdf');

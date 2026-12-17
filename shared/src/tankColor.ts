/**
 * The color a company gave one of its tanks (José 17/12: every tank was drawn in Obrix's purple). It is data, like a photo:
 * the product sends it and Obrix only checks it. Without one the drawing keeps the theme's color. PURE.
 */
const HEX = /^#[0-9a-f]{6}$/;

export function tankColorOf(raw: unknown): string | null {
  const written = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return HEX.test(written) ? written : null;
}

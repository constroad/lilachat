/** What is written on the way in, web and APK (José 16/12/2026, prototype `out_o9/v9`). Pure. */

export const SIGN_IN_CODE_LENGTH = 6;
const PHONE_LENGTH = 9;
const PHONE_MASK = '000 000 000';
/** A whole Peruvian number with its prefix. */
const WITH_PREFIX = /^51(\d{9})$/;

const digitsOf = (text: string): string => text.replace(/\D/g, '');

/**
 * The code after a key. A refused one stays in sight, in red, until the next key: a digit starts the new
 * code, erasing clears it, and a whole code (pasted, or from the message) takes its place.
 */
export function typedCode(input: { previous: string; typed: string; refused: boolean }): string {
  const digits = digitsOf(input.typed);
  if (!input.refused || digits === input.previous) return digits.slice(0, SIGN_IN_CODE_LENGTH);
  if (digits.length < input.previous.length) return '';
  const fresh = digits.startsWith(input.previous) ? digits.slice(input.previous.length) : digits;
  return fresh.slice(0, SIGN_IN_CODE_LENGTH);
}

/** The local digits of the number being written or pasted, without the prefix the field already shows. */
export function typedPeruPhone(text: string): string {
  const digits = digitsOf(text).replace(/^0+/, '');
  return (WITH_PREFIX.exec(digits)?.[1] ?? digits).slice(0, PHONE_LENGTH);
}

/** «902 049 935», also half written. */
export const groupedPhone = (digits: string): string => digits.replace(/(\d{3})(?=\d)/g, '$1 ');

/** The zeros that complete what is written, drawn after it. */
export const phoneGhost = (digits: string): string => PHONE_MASK.slice(groupedPhone(digits).length);

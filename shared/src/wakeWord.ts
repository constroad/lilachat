/**
 * The wake word «Hey Obrix» (José 18/12), told from what a speech recognizer writes. Pure: the browser listens, this decides.
 * It is a greeting followed by the name, or the name opening a phrase; the name inside a sentence or inside a longer word is not.
 */

const GREETINGS = new Set(['hey', 'ey', 'oye', 'hola', 'jey', 'ei', 'hei']);
/** The name as it is said and as recognizers misspell it (they hear «Obrix» as obrics, orbix, obrick…). */
const NAMES = new Set(['obrix', 'obrics', 'orbix', 'orbics', 'obrick', 'obriks', 'obrisk', 'obrik']);

/** Lower case, no accents, words only. */
function wordsOf(phrase: string): string[] {
  return phrase
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function phraseHears(words: string[]): boolean {
  const at = words.findIndex((word) => NAMES.has(word));
  if (at < 0) return false;
  return at === 0 || GREETINGS.has(words[at - 1] ?? '');
}

/** True when the transcript holds «hey/oye/ey/hola Obrix», or Obrix at the start of a phrase (a phrase ends at . ! ? ;). */
export function heardWakeWord(transcript: string): boolean {
  return transcript.split(/[.!?¿¡;]+/).some((phrase) => phraseHears(wordsOf(phrase)));
}

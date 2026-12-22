/**
 * The words of «Cuenta» that are not the concept, and the figures said in words (José 22/12, «audita lo torpe»: a voice
 * note says «ciento veinte soles», «pagado por transferencia», «del servicio de COPSAC», and none of it is what was bought).
 * PURE: `ledgerTalk` reads the draft with these.
 */

/** The text as the folded one lines up with it: without accents and in lowercase, the same length. */
export const folded = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** A pattern, or a pattern whose match is erased only when `when` says so. */
export type Eraser = RegExp | { pattern: RegExp; when: (match: RegExpMatchArray) => boolean };

/** `text` without what the erasers find in its folded form: what is left is as it was written (accents, capitals). */
export function erased(text: string, erasers: readonly Eraser[]): string {
  let kept = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  for (const eraser of erasers) {
    const { pattern, when } = eraser instanceof RegExp ? { pattern: eraser, when: undefined } : eraser;
    const lower = folded(kept);
    // A letter that changes length when folded: what is left would not line up.
    if (lower.length !== kept.length) return kept;
    let out = '';
    let from = 0;
    for (const match of lower.matchAll(pattern)) {
      if (when && !when(match)) continue;
      out += kept.slice(from, match.index);
      from = match.index + match[0].length;
    }
    kept = `${out}${kept.slice(from)}`.replace(/\s+/g, ' ').trim();
  }
  return kept;
}

/** The same pattern, global: `erased` walks every match. */
export const everywhere = (pattern: RegExp): RegExp => new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);

/* ---- figures said in words ---- */
const NUMBER_WORDS: Readonly<Record<string, number>> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13,
  catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21,
  veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30,
  cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200,
  trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};
const FIRST_WORD = `(?:${Object.keys(NUMBER_WORDS).join('|')})`;
const NUMBER_WORD = `(?:${FIRST_WORD}|mil|millon|millones|y)`;
/** «ciento veinte soles», «dos mil quinientos soles»: on the folded words. «3 mil soles» is a figure, not «mil» said alone. */
export const SPOKEN_SOLES = new RegExp(`(?<![\\d.,] ?)\\b(${FIRST_WORD}(?: ${NUMBER_WORD})*) (?:nuevos )?soles?\\b`, 'g');

/** «dos mil quinientos» → 2500; `undefined` for anything else. */
export function spokenNumber(phrase: string): number | undefined {
  let total = 0;
  let group = 0;
  let any = false;
  for (const word of phrase.split(' ')) {
    if (word === 'y') continue;
    const scale = word === 'mil' ? 1000 : word === 'millon' || word === 'millones' ? 1_000_000 : 0;
    if (scale) total += (group || 1) * scale;
    else if (NUMBER_WORDS[word] === undefined) return undefined;
    group = scale ? 0 : group + NUMBER_WORDS[word]!;
    any = true;
  }
  return any && total + group > 0 ? total + group : undefined;
}

/** The folded words with the figures said in words as digits: «ciento veinte soles» → «120 soles». */
export const withSpokenFigures = (words: string): string =>
  words.replace(SPOKEN_SOLES, (said: string, phrase: string) => {
    const value = spokenNumber(phrase);
    return value === undefined ? said : `${value} soles`;
  });

/* ---- a figure without «soles» ---- */
/** What a number counts when it is not money: «20 bolsas», «3 viajes». */
const UNIT = '(?:bolsas?|sacos?|galones?|gl|litros?|lt|m3|m2|metros?|cubos?|kilos?|kg|toneladas?|tn|unidades?|und|viajes?|horas?|hrs?|dias?|volquetes?|volquetadas?|cilindros?|planchas?|varillas?|piezas?|cajas?|rollos?|tubos?|camiones?|km|personas?|trabajadores?|obreros?|%)';
const BARE = new RegExp(`(?<![\\w/-])(\\d[\\d.,]*)(?![\\d.,]*[\\w/-])(?: (mil)\\b)?(?! ${UNIT}\\b)`, 'g');

/** The one number said without «soles» that is not a count (`moneyNumber` reads it); none or several: `undefined`. */
export function bareFigures(words: string): { raw: string; thousands: boolean }[] {
  return [...words.matchAll(BARE)].map((match) => ({ raw: match[1]!, thousands: match[2] === 'mil' }));
}
/** The same numbers, to be erased from the concept when one of them was the amount. */
export const BARE_FIGURE = BARE;

/* ---- how it was paid ---- */
const METHOD_NAMES: Readonly<Record<string, string>> = { tarjeta: 'Tarjeta', 'tarjeta de credito': 'Tarjeta de crédito', 'tarjeta de debito': 'Tarjeta de débito', transferencia: 'Transferencia', yape: 'Yape', plin: 'Plin', efectivo: 'Efectivo', deposito: 'Depósito', cheque: 'Cheque' };
const BANK_NAMES: Readonly<Record<string, string>> = { bcp: 'BCP', bbva: 'BBVA', interbank: 'Interbank', scotiabank: 'Scotiabank', 'banco de la nacion': 'Banco de la Nación', bn: 'Banco de la Nación' };
const PAID_VERB = '(?:(?:lo |la )?(?:pagad[oa]|pague|pago|pagamos|abonad[oa]|depositad[oa]|enviad[oa]) )?';
const WAY = '(?:tarjeta(?: de (?:credito|debito))?|transferencia|yape|plin|efectivo|cheque)';
const BANK = `(?: (?:del? |el )?(${Object.keys(BANK_NAMES).join('|')}))?`;
/** «pagado por transferencia BCP», «con mi tarjeta», «con yape», «por depósito»: on the folded words. */
export const METHOD = new RegExp(`\\b${PAID_VERB}(?:(?:con|por|en|via|mediante) (?:(?:mi|la|una|un|el) )?(${WAY}|deposito)|(${WAY}))${BANK}\\b`, 'g');

/** How it was paid, as the form writes it; `undefined` when it was not said. */
export function methodOf(words: string): string | undefined {
  const match = new RegExp(METHOD.source).exec(words);
  if (!match) return undefined;
  const way = METHOD_NAMES[match[1] ?? match[2] ?? ''];
  const bank = match[3] ? BANK_NAMES[match[3]] : undefined;
  return way ? `${way}${bank ? ` ${bank}` : ''}` : undefined;
}

/* ---- the edges of a concept ---- */
/** Words that start or end a phrase and say nothing of what it was: «el peaje», «gasté en almuerzo», «son de gasolina». */
const EDGE_WORDS = new Set(['de', 'del', 'en', 'por', 'para', 'la', 'el', 'los', 'las', 'lo', 'es', 'son', 'yo', 'mi', 'me', 'nos', 'un', 'una', 'y', 'con', 'que', 'fue', 'fueron', 'gaste', 'gastamos', 'gastado', 'pague', 'pagamos', 'compre', 'compramos', 'a']);
export function withoutEdgeWords(text: string): string {
  const words = text.split(' ').filter(Boolean);
  const edge = (word: string | undefined) => word !== undefined && EDGE_WORDS.has(folded(word).replace(/[^a-z0-9]/g, ''));
  while (edge(words[0])) words.shift();
  while (edge(words.at(-1))) words.pop();
  return words.join(' ').replace(/^[\s,;.:¿?¡!]+|[\s,;.:¿?¡!]+$/g, '');
}

/** «del servicio de COPSAC», «para la obra»: the service is this screen's, not the concept. */
export const SERVICE_REF = /\b(?:del|de la|de|para el|para la|para|en el|en la|en) (?:servicio|obra|proyecto)\b(?: (?:de|del|de la) (?!(?:lo|la|me|con|por|y)\b)[a-z0-9]+(?: (?!(?:lo|la|me|con|por|y)\b)[a-z0-9]+)?)?/g;
/** «el cliente nos depositó»: who paid an advance, not what it was. */
export const CLIENT_PAID = /\b(?:el )?cliente (?:nos |me )?(?:deposito|pago|transfirio|yapeo|abono|dio|adelanto)\b/g;

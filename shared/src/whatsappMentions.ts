import type { WhatsappGroupMessage, WhatsappGroupPerson, WhatsappGroupView } from './clientWhatsapp.js';

/**
 * A WhatsApp mention reaches the mirror as «@+51940288742» (José 28/12, CORPORACION COPSAC · OBRA AUCALLAMA). When Obrix
 * knows that phone, the «WhatsApp» tab shows «@Name» instead. Match on digits only and exactly: a wrong name is worse
 * than the number, so an unknown or partial one stays as it came. Display only: the echo merging
 * (`whatsappEchoes.ts`) reads the raw text, so the server applies this after merging. PURE: server, app, web.
 */

/** «@», then the number, with or without «+», and single spaces between its groups of digits; never inside a word. */
const MENTION = /(^|[^\w@])@(\+?\d+(?:[ \u00a0\u202f]\d+)*)/g;
const DIGIT_GROUP_GAP = /[ \u00a0\u202f]/;

const digitsOf = (text: string): string => text.replace(/\D/g, '');

type Reading = { digits: string; span: number };

/** What a mention may say, longest first: all its groups of digits, then one group fewer, down to the first. */
function readingsOf(run: string): Reading[] {
  const groups = run.split(DIGIT_GROUP_GAP);
  const readings: Reading[] = [];
  for (let count = groups.length; count > 0; count -= 1) {
    const taken = groups.slice(0, count);
    readings.push({ digits: digitsOf(taken.join('')), span: taken.join(' ').length });
  }
  return readings;
}

/** The digits of each way the text's mentions may read, once each: what to look the names up by. */
export function whatsappMentionedPhones(text: string): string[] {
  const phones = new Set<string>();
  for (const match of text.matchAll(MENTION)) for (const reading of readingsOf(match[2]!)) phones.add(reading.digits);
  return [...phones];
}

/** «@+51 940 288 742» of a known phone reads «@Name»; the longest reading that is a known phone wins, none leaves it. */
export function whatsappMentionNames(text: string, phoneToName: ReadonlyMap<string, string>): string {
  if (!text || !phoneToName.size) return text;
  return text.replace(MENTION, (whole: string, lead: string, run: string) => {
    const known = readingsOf(run).find((reading) => phoneToName.has(reading.digits));
    return known ? `${lead}@${phoneToName.get(known.digits)}${run.slice(known.span)}` : whole;
  });
}

/** Phone digits → name, from the first source that names it (the group's own people, then the space's members). */
export function whatsappPhoneNames(sources: readonly (readonly WhatsappGroupPerson[])[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const person of sources.flat()) {
    const phone = digitsOf(person.phone ?? '');
    const name = person.name.trim();
    if (phone && name && !names.has(phone)) names.set(phone, name);
  }
  return names;
}

/** The group as the tab shows it: each text with its known mentions named; nothing else of it changes. */
export function whatsappGroupWithMentionNames(group: WhatsappGroupView, phoneToName: ReadonlyMap<string, string>): WhatsappGroupView {
  const messages = group.messages.map((one): WhatsappGroupMessage => {
    const shown = one.text ? whatsappMentionNames(one.text, phoneToName) : one.text;
    return shown === one.text ? one : { ...one, text: shown };
  });
  return { ...group, messages };
}

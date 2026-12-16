/** What the field typed and has not seen come back yet. Typing fast, the answer to «1» arrives with «18» already written. */
export type OwnedText = { text: string; onTheirWay: readonly string[] };

export const ownedText = (text: string): OwnedText => ({ text, onTheirWay: [] });
export const typedText = (owned: OwnedText, text: string): OwnedText => ({ text, onTheirWay: [...owned.onTheirWay, text] });

/** The value drawn now: the field's own (late or not), or one from outside (a reading, «+»), which mounts it again. */
export function receivedText(owned: OwnedText, value: string): { owned: OwnedText; outside: boolean } {
  if (value === owned.text) return { owned: ownedText(value), outside: false };
  return owned.onTheirWay.includes(value) ? { owned, outside: false } : { owned: ownedText(value), outside: true };
}

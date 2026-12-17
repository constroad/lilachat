/** What the field typed and has not seen come back yet. Typing fast, the answer to «1» arrives with «18» already written. */
export type OwnedText = { text: string; onTheirWay: readonly string[]; /** What the field was mounted with: the only text ever handed to it. A new one on each key erased what was being typed (17/12). */ mountedWith: string };

export const ownedText = (text: string): OwnedText => ({ text, onTheirWay: [], mountedWith: text });
export const typedText = (owned: OwnedText, text: string): OwnedText => ({ ...owned, text, onTheirWay: [...owned.onTheirWay, text] });

/** The value drawn now: the field's own (late or not), or one from outside (a reading, «+»), which mounts it again. */
export function receivedText(owned: OwnedText, value: string): { owned: OwnedText; outside: boolean } {
  if (value === owned.text) return { owned: { ...owned, onTheirWay: [] }, outside: false };
  return owned.onTheirWay.includes(value) ? { owned, outside: false } : { owned: ownedText(value), outside: true };
}

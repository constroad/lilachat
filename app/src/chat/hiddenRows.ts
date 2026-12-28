/** The pure part of «Eliminar para mí» (FL9; synced across my devices since 13/11): no React Native here, so it tests in node. */
export function withoutHidden<T extends { seq?: number }>(rows: T[], hidden: ReadonlySet<number>): T[] {
  if (hidden.size === 0) return rows;
  return rows.filter((row) => typeof row.seq !== 'number' || !hidden.has(row.seq));
}

/**
 * `current` plus `incoming`; the SAME set when nothing is new, so React does not render again.
 * `incoming` comes off the network: an answer without `seqs` crashed the chat on 0.1.195 («Cannot read
 * property 'every' of undefined», 27/12/2026), so anything that is not a list of numbers adds nothing.
 */
export function mergeHidden(current: ReadonlySet<number>, incoming: unknown): ReadonlySet<number> {
  const seqs = Array.isArray(incoming) ? incoming.filter((seq): seq is number => typeof seq === 'number') : [];
  if (seqs.every((seq) => current.has(seq))) return current;
  return new Set([...current, ...seqs]);
}

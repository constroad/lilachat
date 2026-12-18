/**
 * Dónde va «N mensajes no leídos» al abrir un chat (FL9; auditoría §46.2: no
 * había divisor y el chat siempre abría abajo). Motor PURO.
 *
 * Se cuentan desde el final los mensajes AJENOS que no son avisos: el número
 * de no leídos que trae la lista dice cuántos son, y el divisor va arriba del
 * primero de ellos.
 */
export function seqDelDivisor(
  filas: readonly { seq?: number; senderId?: string; kind?: string }[],
  yo: string,
  noLeidos: number
): number | null {
  if (noLeidos <= 0) return null;
  let contados = 0;
  let primero: number | null = null;
  for (let indice = filas.length - 1; indice >= 0; indice--) {
    const fila = filas[indice];
    if (!fila || typeof fila.seq !== 'number' || fila.senderId === yo || fila.kind === 'system') continue;
    primero = fila.seq;
    contados++;
    if (contados === noLeidos) break;
  }
  return primero;
}

/**
 * Con el `readSeq` del server (auditoría 19/10): el divisor va arriba del
 * primer mensaje AJENO (no aviso) después de lo leído, y dice cuántos ajenos
 * hay. El contador de la lista cuenta también lo propio y los avisos, y el
 * divisor quedaba más arriba de lo nuevo.
 */
export function divisorDesdeLeido(
  filas: readonly { seq?: number; senderId?: string; kind?: string }[],
  yo: string,
  readSeq: number
): { seq: number; cantidad: number } | null {
  const nuevos = filas.filter((fila) => typeof fila.seq === 'number' && fila.seq > readSeq && fila.senderId !== yo && fila.kind !== 'system');
  const primero = nuevos[0]?.seq;
  return typeof primero === 'number' ? { seq: primero, cantidad: nuevos.length } : null;
}

/**
 * The rows a row groups with. The «N mensajes no leídos» divider cuts a block in two: the first unread
 * row has no previous (it carries its header) and the one above has no next (its bubble closes the block).
 * José, 24/10: the first unread came without avatar or name and he took it for another sender.
 */
export function neighboursForGrouping<Row extends object>(
  rows: readonly Row[],
  index: number,
  dividerSeq: number | null
): { previous: Row | undefined; next: Row | undefined } {
  // A pending row has no `seq`: it is never the divider.
  const startsAfterDivider = (row: Row | undefined) => dividerSeq !== null && row !== undefined && 'seq' in row && row.seq === dividerSeq;
  const previous = rows[index - 1];
  const next = rows[index + 1];
  return {
    previous: startsAfterDivider(rows[index]) ? undefined : previous,
    next: startsAfterDivider(next) ? undefined : next,
  };
}

/** Room between the bands floating over the list and the divider placed under them. */
export const DIVIDER_GAP_DP = 16;
/** Without floating bands, the divider sits this far from the top. */
const DIVIDER_TOP_DP = 96;

/**
 * Where the divider goes: just under what floats over the top of the list («Ponme al día», threads). At 15 % of the
 * screen, the first unread sat under the band and was never seen (José 18/12, video of #planta).
 */
export function dividerPlacement(index: number, coverDp: number): { index: number; animated: false; viewPosition: 0; viewOffset: number } {
  return { index, animated: false, viewPosition: 0, viewOffset: -(coverDp > 0 ? coverDp + DIVIDER_GAP_DP : DIVIDER_TOP_DP) };
}

/**
 * Whether the divider found on the rows loaded is the real one: they reach back to what was read. With more unread
 * than a page (José 18/12), the first loaded row is not the first unread; the older page comes a moment later.
 */
export function dividerIsFinal(firstLoadedSeq: number, readSeq: number): boolean {
  return firstLoadedSeq <= readSeq + 1;
}

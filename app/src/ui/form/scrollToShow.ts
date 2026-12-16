/** Where a form has to scroll so the field being written is in sight; `null` when it already is. Pure. */
export function scrollToShow(field: { top: number; height: number; offset: number; viewport: number; room: number }): number | null {
  const { top, height, offset, viewport, room } = field;
  if (viewport <= 0) return null;
  const start = Math.max(0, top - room);
  const end = top + height + room;
  if (end - start > viewport || start < offset) return start === offset ? null : start;
  return end > offset + viewport ? end - viewport : null;
}

import { groupChatOfNotice } from '@lilachat/shared';

/**
 * What the group call screen shows (pending 56). PURE: the hook keeps the
 * streams, this decides the order of the tiles and the words.
 */
export type GroupRing = { chatId: string; chatName?: string | null; from: string; fromName: string | null; video: boolean };

/** What a tap on a call notice asks of the group's call; `null` when the notice is of a 1:1 call. */
export function groupNoticeStep(tap: { chatId: string; accion: string }): { chatId: string; action: 'answer' | 'show' | 'ignore' | 'leave' | 'none' } | null {
  const chatId = groupChatOfNotice(tap.chatId);
  if (!chatId) return null;
  const actions = { contestar: 'answer', abrir: 'show', rechazar: 'ignore', colgar: 'leave' } as const;
  return { chatId, action: actions[tap.accion as keyof typeof actions] ?? 'none' };
}

/** «Ana te invita a una videollamada» over «Obra km 12». */
export function ringText(ring: GroupRing, chatName: string): { title: string; subtitle: string } {
  const who = ring.fromName?.trim() || 'Alguien';
  return { title: chatName || 'Grupo', subtitle: `${who} inició una ${ring.video ? 'videollamada' : 'llamada'} grupal` };
}

export type Tile<S> = { key: string; name: string; stream: S | null; mine: boolean };

/** Me first, then the others in the order they joined; who has not sent media yet shows their name. */
export function tilesOf<S>(params: { me: string; myStream: S | null; participants: readonly string[]; streams: ReadonlyMap<string, S>; nameOf: (userId: string) => string }): Tile<S>[] {
  const others = params.participants.filter((userId) => userId !== params.me);
  return [
    { key: params.me, name: 'Tú', stream: params.myStream, mine: true },
    ...others.map((userId) => ({ key: userId, name: params.nameOf(userId), stream: params.streams.get(userId) ?? null, mine: false })),
  ];
}

/** The others fill the screen and I go small over them; alone in the room, I am the one on screen. */
export function callStageOf<S>(tiles: Tile<S>[]): { grid: Tile<S>[]; self: Tile<S> | null } {
  const others = tiles.filter((tile) => !tile.mine);
  return others.length ? { grid: others, self: tiles.find((tile) => tile.mine) ?? null } : { grid: tiles, self: null };
}

export const peopleCount = (count: number): string => `${count} ${count === 1 ? 'persona' : 'personas'}`;

/** «04:12», or that it is still connecting. */
export function groupCallClock(seconds: number | null): string {
  if (seconds === null) return 'Conectando…';
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

/** «2 personas · 04:12» in the pill of a minimized call. */
export const groupCallCaption = (count: number, seconds: number | null): string => `${peopleCount(count)} · ${groupCallClock(seconds)}`;

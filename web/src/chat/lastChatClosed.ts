/**
 * When the open chat last closed (One UI, José 15/12): the phone's list reads it as it mounts to know whether it is
 * coming back from a chat (`listEntersBack`) or loading. One number in memory, nothing saved.
 */
let closedAt: number | null = null;

export function noteChatClosed(at: number): void {
  closedAt = at;
}

export function lastChatClosedAt(): number | null {
  return closedAt;
}

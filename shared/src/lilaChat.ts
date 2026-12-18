/**
 * Each person's own chat with Lila (José 17/12): the 1:1 with the Agentes app of the open space, pinned
 * on top and seen only by that person. It changes with the space, and a space without that Lila has
 * none: it never falls back to Obrix's Lila. Each line is one `/lila`, the same single call. PURE.
 */
export type LilaChat = { chatId: string; appId: string };

export const lilaChatPath = (spaceId: string) => `/api/workspaces/${encodeURIComponent(spaceId)}/lila-chat`;

/** What is written there goes to her as `/lila`; a «/» line is a command of its own. */
export function ownLilaLine(text: string): string | null {
  const line = text.trim();
  return line && !line.startsWith('/') ? `/obrix ${line}` : null;
}

/** How that chat shows in «Apps» and in its header: as Obrix, not as the app behind it (José 18/12). */
export const OWN_OBRIX = { name: 'Obrix', subtitle: 'Tu asistente · solo tú lo ves' } as const;

/** This chat is the person's own Obrix chat of its space. */
export const isOwnObrixChat = (chatId: string | undefined, lila: LilaChat | null | undefined): boolean =>
  Boolean(chatId && lila && lila.chatId === chatId);

const isLilaChat = (said: unknown): said is LilaChat =>
  Boolean(said) && typeof (said as LilaChat).chatId === 'string' && typeof (said as LilaChat).appId === 'string';

/** Which chat it is per space: `undefined` not known yet, `null` the space has no Lila. */
export class LilaChats {
  private readonly known = new Map<string, LilaChat | null>();
  private readonly asking = new Map<string, Promise<void>>();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => (this.listeners.add(listener), () => void this.listeners.delete(listener));
  of = (spaceId: string): LilaChat | null | undefined => this.known.get(spaceId);

  /** `ask` answers null for «no Lila here»; a failure is asked again next time. */
  load(spaceId: string, ask: (spaceId: string) => Promise<unknown>): Promise<void> {
    if (this.known.has(spaceId)) return Promise.resolve();
    const running = this.asking.get(spaceId) ?? ask(spaceId).then(
      (said) => {
        this.known.set(spaceId, isLilaChat(said) ? { chatId: said.chatId, appId: said.appId } : null);
        this.listeners.forEach((listener) => listener());
      },
      () => undefined
    ).finally(() => this.asking.delete(spaceId));
    this.asking.set(spaceId, running);
    return running;
  }

  /** Signed out: the next person asks again. */
  forget(): void {
    this.known.clear();
  }
}

type Hooks = {
  useEffect: (effect: () => void | (() => void), deps: readonly unknown[]) => void;
  useSyncExternalStore: <T>(subscribe: (listener: () => void) => () => void, snapshot: () => T) => T;
};

/** The same hook in the app and the web: this space's own chat with Lila, or null. */
export function lilaChatHooks(react: Hooks, chats: LilaChats, ask: (jwt: string, spaceId: string) => Promise<unknown>) {
  return {
    useLilaChat(jwt: string | undefined, spaceId: string | undefined): LilaChat | null {
      const known = react.useSyncExternalStore(chats.subscribe, () => (spaceId ? chats.of(spaceId) : null));
      react.useEffect(() => {
        if (jwt && spaceId) void chats.load(spaceId, (id) => ask(jwt, id));
      }, [jwt, spaceId]);
      return known ?? null;
    },
  };
}

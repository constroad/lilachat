/**
 * Cuántos paneles caben, y cuál se ve cuando cabe uno solo (F6).
 *
 * El diseño web es de DOS paneles —lista a la izquierda, conversación a la
 * derecha—, pero eso solo funciona con ancho. Debajo del límite se muestra uno
 * y la navegación pasa a ser «entrar y volver», como en el teléfono.
 */
export const BREAKPOINT_TWO_PANELS = 900;

export type VisiblePanel = 'both' | 'list' | 'conversation';

export function resolveVisiblePanel(params: {
  width: number;
  selectedChatId: string | null;
}): VisiblePanel {
  if (params.width >= BREAKPOINT_TWO_PANELS) return 'both';
  return params.selectedChatId ? 'conversation' : 'list';
}

/** The chat list's width, dragged by its handle (José, 21/10), in px. */
export const LIST_MIN_WIDTH = 280;
export const LIST_MAX_WIDTH = 560;
export const LIST_DEFAULT_WIDTH = 370;
/** The conversation never gets narrower than this. */
export const CONVERSATION_MIN_WIDTH = 420;

export function clampListWidth(width: number, windowWidth: number): number {
  if (!Number.isFinite(width)) return LIST_DEFAULT_WIDTH;
  const max = Math.max(LIST_MIN_WIDTH, Math.min(LIST_MAX_WIDTH, windowWidth - DESK_RAIL_WIDTH - CONVERSATION_MIN_WIDTH));
  return Math.round(Math.min(max, Math.max(LIST_MIN_WIDTH, width)));
}

/**
 * The desk (One UI batch 3, prototype `out_o9/v5` › Escritorio): rail, list and
 * chat across the whole window, however wide (José 16/12: zoomed out to 60 %, a
 * maximum left the app centered with empty sides); the list is 370 wide by
 * default, as the prototype.
 */
export const DESK_RAIL_WIDTH = 72;

/** What the breadcrumb over the chat needs to know of it. */
export type CrumbChat = {
  kind: 'direct' | 'group' | 'notas';
  name?: string | null;
  phone?: string | null;
  propio?: boolean;
  channel?: unknown;
  appId?: string;
  prospect?: true;
};

/** The section a chat lists under, as the prototype's breadcrumb says it. */
function crumbSection(chat: CrumbChat, isClient: boolean): string {
  if (isClient) return 'Clientes';
  if (chat.prospect) return 'Prospectos';
  if (chat.appId) return 'Apps';
  if (chat.channel) return 'Canales';
  if (chat.kind === 'group') return 'Grupos';
  if (chat.kind === 'notas') return 'Notas';
  return 'Directos';
}

/** «CONSTROAD › Canales › obra-miraflores» over the chat on the desk; personal starts at «Obrix». */
export function breadcrumbOf(params: { spaceName?: string | null; chat: CrumbChat; isClient?: boolean }): string[] {
  const { chat } = params;
  const name = chat.propio ? 'Tú' : (chat.name?.trim() || chat.phone || 'Conversación');
  return [params.spaceName?.trim() || 'Obrix', crumbSection(chat, Boolean(params.isClient)), name];
}

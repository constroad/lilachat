/**
 * Categories in a chat (José 30/11): the «Por categoría» that IA Links has
 * had since 18/11 (`linkNotes.ts`), now for any notes chat, any 1:1 and any
 * channel of a space. The chat's switch is off unless someone turns it on;
 * a chat that already sorted its links (IA Links) keeps it on, because the
 * stored switch is the same field. Who may do what follows the chat's other
 * switches (birthdays, fun): in a 1:1 or a notes chat the person decides; in
 * a channel its admins configure and every member uses them. PURE.
 */
export type CategoriesChat = { kind: 'direct' | 'group' | 'notas'; channel?: unknown; encrypted?: boolean };
/** `toggle` the switch, `edit` create / rename / merge, `assign` move a link to a category. */
export type CategoryAction = 'toggle' | 'edit' | 'assign';

export const CATEGORIES_SETTING_TITLE = 'Categorías';

export const CATEGORY_ACTION_DENIED: Record<CategoryAction, string> = {
  toggle: 'Solo los admins del canal encienden o apagan las categorías.',
  edit: 'Solo los admins del canal crean, renombran o unen categorías.',
  assign: 'Este chat no tiene categorías.',
};

/** Where categories exist: never in a secret chat (the server cannot read its links) nor in a plain group. */
export function categoriesAllowedIn(chat: CategoriesChat): boolean {
  if (chat.encrypted === true) return false;
  return chat.kind === 'notas' || chat.kind === 'direct' || (chat.kind === 'group' && Boolean(chat.channel));
}

/** The chat's stored switch: off by default. */
export function categoriesOn(stored: { enabled?: unknown } | null | undefined): boolean {
  return stored?.enabled === true;
}

/** May this member do it here? In a channel only `assign` is for every member. */
export function categoryActionAllowed(input: { chat: CategoriesChat; role: 'admin' | 'member' | undefined; action: CategoryAction }): boolean {
  if (!categoriesAllowedIn(input.chat)) return false;
  if (input.chat.kind !== 'group') return true;
  return input.action === 'assign' || input.role === 'admin';
}

/** The line under «Categorías» in the chat's settings (web and APK). */
export function categoriesSettingHint(input: { canChange: boolean; justTurnedOn: boolean }): string {
  if (!input.canChange) return 'Solo los admins del canal pueden cambiarlo. Todos pueden mover un enlace de categoría.';
  if (input.justTurnedOn) return 'Lila lee los enlaces del chat y los ordena. Tarda uno o dos minutos.';
  return 'Lila ordena los enlaces del chat por categoría. Tú la puedes cambiar.';
}

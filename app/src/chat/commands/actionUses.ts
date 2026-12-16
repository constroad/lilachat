import { countActionUse, parseActionUses, type ActionUses, type ShortcutRow } from '@lilachat/shared';
import { createPrefStore } from '../../ui/prefStore';

/** What was used most from the ⚡ on this phone. */
const actionUses = createPrefStore<ActionUses>('lilachat:action-uses', parseActionUses, {}, JSON.stringify);

export const useActionUses = actionUses.use;
export const rememberActionUse = (row: ShortcutRow): void => actionUses.set(countActionUse(actionUses.get(), row));

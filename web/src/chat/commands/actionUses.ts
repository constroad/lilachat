import { countActionUse, parseActionUses, type ActionUses, type ShortcutRow } from '@lilachat/shared';

const ACTION_USES_KEY = 'lilachat:action-uses';

/** What was used most from the ⚡ in this browser; without storage nothing is counted and the app's order stays. */
export function readActionUses(): ActionUses {
  try {
    return parseActionUses(window.localStorage.getItem(ACTION_USES_KEY));
  } catch (error) {
    console.warn('[quick actions] could not read the uses:', error);
    return {};
  }
}

export function rememberActionUse(row: ShortcutRow): void {
  try {
    window.localStorage.setItem(ACTION_USES_KEY, JSON.stringify(countActionUse(readActionUses(), row)));
  } catch (error) {
    console.warn('[quick actions] could not keep the use:', error);
  }
}

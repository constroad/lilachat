import type { PreparedPage } from '@lilachat/shared';

/**
 * A page of an app, in its own tab. It is asked after the server answered, so a
 * browser may refuse it: false, and its link stays to be tapped. `noopener` would
 * answer null even when it opened, so the opener is cut by hand.
 */
export function openPage(url: string): boolean {
  const tab = window.open('', '_blank');
  if (!tab) return false;
  tab.opener = null;
  tab.location.href = url;
  return true;
}

/** For an action that answers a page: its tab, taken while the browser still allows it (Safari refuses it after a wait). Null when refused. */
export function preparePage(): PreparedPage | null {
  const tab = window.open('', '_blank');
  if (!tab) return null;
  tab.opener = null;
  tab.document.title = 'Abriendo…';
  return {
    go(url) {
      if (tab.closed) return false;
      tab.location.href = url;
      return true;
    },
    close: () => tab.close(),
  };
}

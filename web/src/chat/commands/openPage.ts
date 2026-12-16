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

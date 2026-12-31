/**
 * The stack of in-window overlays (plan 1, F1), pure. The host keeps it in
 * React state, so returning the SAME array when nothing changes is what lets
 * React skip a render.
 */
type WithId = { id: number };

/** A new layer goes on top; an existing one is replaced where it is. */
export function replaceOrAppend<T extends WithId>(layers: T[], layer: T): T[] {
  const present = layers.some((existing) => existing.id === layer.id);
  return present ? layers.map((existing) => (existing.id === layer.id ? layer : existing)) : [...layers, layer];
}

/** Without that layer; the same array when it was not there. */
/**
 * What a modal's effect does on each render (OTA acf971bc, 31/12: «Maximum update depth exceeded» opening
 * «Recorrido» on a phone). A hidden modal used to tell the host «remove me» on EVERY render; inside another overlay
 * that re-renders with the host, those writes chained without end. Now a hidden modal that is not on the host
 * writes nothing; one that closes leaves once; a visible one hands its fresh content on each render.
 */
export function overlayStep(visible: boolean, mounted: boolean): 'mount' | 'unmount' | 'none' {
  if (visible) return 'mount';
  return mounted ? 'unmount' : 'none';
}

export function removeLayer<T extends WithId>(layers: T[], id: number): T[] {
  return layers.some((layer) => layer.id === id) ? layers.filter((layer) => layer.id !== id) : layers;
}

type Insets = { top: number; right: number; bottom: number; left: number };

/**
 * The insets a sheet drawn at the root gets. José 13/11: the chat lives inside the tabs, which hand
 * their screens a bottom inset of 0 (the tab bar takes it), and the sheet, drawn in the window's
 * host, inherited that 0: «Fotos recientes» sat under Android's three buttons. PURE.
 */
export function overlayInsets(local: Insets | null, root: Insets | null): Insets | null {
  if (!local || !root) return local ?? root;
  return { ...local, bottom: Math.max(local.bottom, root.bottom) };
}

import { createContext, useContext, type ReactNode } from 'react';

/**
 * The field's «Fijar inicio y fin con GPS» of the open service (José 23/12): it lives inside the
 * map's «Etapas», never in a tab of its own. The service fills it; the map's «Etapas» shows it.
 */
export const StageEndsSlot = createContext<ReactNode>(null);
export const useStageEnds = (): ReactNode => useContext(StageEndsSlot);

/** The way back to the map's «Etapas» cards: the stage list shows it, so only one «volver» is on screen. */
export const StageEndsExit = createContext<(() => void) | null>(null);
export const useStageEndsExit = (): (() => void) | null => useContext(StageEndsExit);

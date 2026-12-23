import { createContext, useContext, type ReactNode } from 'react';

/**
 * The field's «Fijar inicio y fin con GPS» of the open service (José 23/12): it lives inside the
 * map's «Etapas», never in a tab of its own. The service fills it; the map's «Etapas» shows it.
 */
export const StageEndsSlot = createContext<ReactNode>(null);
export const useStageEnds = (): ReactNode => useContext(StageEndsSlot);

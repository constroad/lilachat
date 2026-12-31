import { useContext, type ReactNode } from 'react';
import { ServiceScopeContext, type ServiceScope } from '../serviceScope';
import { MapTramosContext } from './TramoLayers';

/**
 * `ui/Modal` is an overlay drawn by the chat's `OverlayHost`, above the screen that opens it: a context the screen
 * provides does not reach it (APK E2E 30/12: «Guardar aquí» in «Recorrido» did nothing, with no service scope).
 * `useMapContexts` reads them where the overlay is asked for; `MapContexts`, inside the overlay, gives them again.
 */
export type KeptMapContexts = { scope: ServiceScope | null; tramos: React.ContextType<typeof MapTramosContext> };

export const useMapContexts = (): KeptMapContexts => ({ scope: useContext(ServiceScopeContext), tramos: useContext(MapTramosContext) });

export function MapContexts(props: { kept: KeptMapContexts; children: ReactNode }) {
  return (
    <ServiceScopeContext.Provider value={props.kept.scope}>
      <MapTramosContext.Provider value={props.kept.tramos}>{props.children}</MapTramosContext.Provider>
    </ServiceScopeContext.Provider>
  );
}

import { ObrixMark } from './ObrixMark';

/** The moment before knowing what to show: the mark drawing itself, never a blank page. */
export function BootSplash() {
  return (
    <div role="status" aria-label="Cargando Obrix" data-testid="pantalla-cargando" className="grid min-h-dvh place-items-center bg-background">
      <ObrixMark size={64} draw pulse />
    </div>
  );
}

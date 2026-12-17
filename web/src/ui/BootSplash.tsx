import { useState } from 'react';
import { BOOT_MARK_PX } from '@lilachat/shared';
import { bootMarkAge } from './bootMarkAge';
import { ObrixMark } from './ObrixMark';

/** The moment before knowing what to show: the mark the page was already moving (`vite.config.ts`), from where it was. */
export function BootSplash() {
  const [startedMs] = useState(bootMarkAge);
  return (
    <div role="status" aria-label="Cargando Obrix" data-testid="pantalla-cargando" className="grid min-h-dvh place-items-center bg-background">
      <ObrixMark size={BOOT_MARK_PX} draw waits bare startedMs={startedMs} />
    </div>
  );
}

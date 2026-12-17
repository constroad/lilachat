import { useEffect } from 'react';
import { TriangleAlert } from 'lucide-react';
import { hasUnsavedWork, useRefusedText } from './unsavedWork';

/**
 * What the browser did not keep and is not sent yet, said while there is time, and the browser's own
 * question before closing (José 16/12). On a phone nothing can ask when the app is swiped away: the band is the warning.
 */
export function UnsavedBand() {
  const text = useRefusedText();
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (hasUnsavedWork()) event.preventDefault();
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, []);
  if (!text) return null;
  return (
    <p role="alert" data-testid="aviso-sin-guardar" className="flex shrink-0 items-center justify-center gap-2 bg-on-surface px-4 py-1.5 text-[13px] leading-5 text-surface">
      <TriangleAlert size={15} className="shrink-0" aria-hidden />
      <span>No cierres Obrix: falta enviar {text} y este navegador no pudo guardarlo.</span>
    </p>
  );
}

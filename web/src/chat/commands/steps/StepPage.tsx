import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { useBackCloses } from '../../../pwa/useBackCloses';

type PageProps = { testId: string; title: string; /** 0 to 1; without it the header has no bar. */ progress?: number; onBack: () => void; /** How many pages back to leave it, for the phone's Back. */ depth?: number; onClose: () => void; footer?: ReactNode; /** No header: the closing screen. */ bare?: boolean; /** What is on screen: a new question starts at its top. */ at?: string; children: ReactNode };

/** The page of a form by steps (José 16/12, prototype v13): the whole window on a phone, a card in the middle on a computer. A turned phone is wide but low: the whole window too. */
export function StepPage(props: PageProps) {
  useBackCloses(props.depth ?? 1, props.onBack);
  const { onClose, at } = props;
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [at]);
  return createPortal(
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-background sm:bg-black/40 sm:p-4 [@media(max-height:480px)]:!p-0">
      <div role="dialog" aria-modal="true" aria-label={props.title} data-testid={props.testId} className="flex h-full w-full flex-col overflow-hidden bg-background pt-[env(safe-area-inset-top)] text-on-surface sm:h-[min(860px,92vh)] sm:max-w-[560px] sm:rounded-[30px] sm:pt-2 sm:shadow-2xl dark:sm:ring-1 dark:sm:ring-outline/20 [@media(max-height:480px)]:!h-full [@media(max-height:480px)]:!max-w-none [@media(max-height:480px)]:!rounded-none">
        {props.bare ? null : (
          <header className="flex min-h-[60px] shrink-0 items-center px-2">
            <button type="button" data-testid="btn-paso-atras" aria-label="Volver" onClick={props.onBack} className="grid h-12 w-12 shrink-0 place-items-center rounded-full hover:bg-surface"><ArrowLeft size={26} /></button>
            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-[16px] font-bold">{props.title}</p>
              {props.progress === undefined ? null : (
                <div data-testid="avance-formulario" role="progressbar" aria-label="Avance" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(props.progress * 100)} className="mx-auto mt-1.5 h-1.5 w-[120px] overflow-hidden rounded-full bg-outline/20">
                  <div className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${props.progress * 100}%` }} />
                </div>
              )}
            </div>
            <button type="button" data-testid="btn-cerrar-formulario" aria-label="Cerrar" onClick={onClose} className="grid h-12 w-12 shrink-0 place-items-center rounded-full hover:bg-surface"><X size={26} /></button>
          </header>
        )}
        {/* A turned phone has no room for what is fixed: there the button goes at the end of the scroll. */}
        <div ref={body} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="flex flex-1 flex-col gap-3 px-4 pb-4">{props.children}</div>
          {props.footer ? <div className="sticky bottom-0 bg-background px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2 [@media(max-height:480px)]:static">{props.footer}</div> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

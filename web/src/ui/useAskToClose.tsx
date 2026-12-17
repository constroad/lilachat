import { useCallback, useEffect, useId, useRef } from 'react';
import { markSafe, markUnsaved } from '../local/unsavedWork';
import { useConfirm } from './useConfirm';

/** While it holds something written, neither «Recargar» nor closing the page drops it without asking (José 17/12). */
export function useHeldForm(changed: boolean): void {
  const key = `form:${useId()}`;
  useEffect(() => {
    if (!changed) return undefined;
    markUnsaved(key, 'form', 'saving');
    return () => markSafe(key);
  }, [key, changed]);
}

/** Leaving a form with something written asks first. `askToClose` is stable: `Overlay` listens to Escape with it. */
export function useAskToClose(form: { changed: boolean; saving: boolean }, onClose: () => void) {
  const { ask, dialog } = useConfirm();
  useHeldForm(form.changed);
  const now = useRef({ form, onClose });
  now.current = { form, onClose };
  const askToClose = useCallback(() => {
    if (now.current.form.saving) return;
    if (!now.current.form.changed) return now.current.onClose();
    void ask({ title: '¿Descartar lo que escribiste?', text: 'Lo que escribiste se pierde.', confirmLabel: 'Descartar' }).then((sure) => {
      if (sure) now.current.onClose();
    });
  }, [ask]);
  return { askToClose, dialog };
}

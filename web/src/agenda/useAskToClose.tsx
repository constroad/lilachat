import { useCallback, useRef } from 'react';
import { useConfirm } from '../ui/useConfirm';

/** Leaving a form with something written asks first. `askToClose` is stable: `Overlay` listens to Escape with it. */
export function useAskToClose(form: { changed: boolean; saving: boolean }, onClose: () => void) {
  const { ask, dialog } = useConfirm();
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

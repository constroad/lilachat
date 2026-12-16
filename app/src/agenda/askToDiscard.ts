import { Alert } from '../ui/ask/alert';

/**
 * Leaving a form, by its arrow or Android's back (which also comes when the keyboard is put away):
 * with something written it asks first.
 */
export function askToDiscard(form: { changed: boolean; saving: boolean }, onClose: () => void): void {
  if (form.saving) return;
  if (!form.changed) return onClose();
  Alert.alert('¿Descartar lo que escribiste?', undefined, [
    { text: 'Seguir', style: 'cancel' },
    { text: 'Descartar', style: 'destructive', onPress: onClose },
  ]);
}

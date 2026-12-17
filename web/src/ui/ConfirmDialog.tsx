import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackCloses } from '../pwa/useBackCloses';

type Props = {
  title: string;
  /** What happens and what does not, in one or two sentences. */
  text: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** While the action runs: the buttons wait, so a double click acts once. */
  busy?: boolean;
};

/**
 * The card every question and notice of the web shares (José 16/12: the prototype's round, floating card).
 * It sits over any `Overlay`, and its Escape closes only it: the form under it stays open.
 */
export function QuestionCard(props: { title: string; text?: string; onDismiss: () => void; children: ReactNode }) {
  useBackCloses(true, props.onDismiss);
  const { onDismiss } = props;
  useEffect(() => {
    // Capture on the window runs before the Overlay's listener, and stopping it there keeps the form open.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onDismiss();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onDismiss]);

  return createPortal(
    <div data-testid="fondo-confirmacion" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-2.5 sm:items-center sm:p-4" onClick={(event) => {
      // A portal's click still reaches the React parents: the sheet or form under it must not close too.
      event.stopPropagation();
      onDismiss();
    }}>
      <div role="alertdialog" aria-modal="true" aria-label={props.title} onClick={(event) => event.stopPropagation()} className="mb-[env(safe-area-inset-bottom)] w-full max-w-sm rounded-[30px] bg-surface p-5 pt-6 text-on-surface shadow-2xl">
        <h2 className="text-lg font-extrabold tracking-tight">{props.title}</h2>
        {props.text ? <p className="mt-2 text-sm leading-6 text-on-surface-variant">{props.text}</p> : null}
        <div className="mt-5 flex gap-2">{props.children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** The app's own question before something that cannot be undone (José 27/11: the browser's `window.confirm` froze the tab). */
export function ConfirmDialog(props: Props) {
  return (
    <QuestionCard title={props.title} text={props.text} onDismiss={props.onCancel}>
      <button type="button" data-testid="btn-cancelar-confirmacion" disabled={props.busy} onClick={props.onCancel} className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-surface-variant text-sm font-semibold hover:opacity-90 disabled:opacity-60">
        Cancelar
      </button>
      <button type="button" data-testid="btn-confirmar" disabled={props.busy} onClick={props.onConfirm} autoFocus className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-error text-sm font-semibold text-background disabled:opacity-60">
        {props.confirmLabel}
      </button>
    </QuestionCard>
  );
}
